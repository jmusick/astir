// Remembers the main window's size, place and maximized state on this device and restores them at
// the next launch (D76). It's a native feature like the tray: nothing here is synced, and the
// quick-add box keeps its own fixed size and centering.
//
// Tauri's window-state plugin was the obvious choice, but it restores physical pixels (so a new
// scale setting changes how big the window looks), lets Windows place a window whose screen is
// gone, and writes only on a clean exit. This keeps the size in logical pixels, fits a lost window
// onto the primary screen, and saves shortly after every move or resize so a crash, a forced
// update or a shutdown keeps it.
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        mpsc::{self, Sender},
        Arc, Mutex,
    },
    thread,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Monitor, PhysicalPosition, PhysicalSize, Runtime, WebviewWindow};

const WINDOW: &str = "main";
const FILE: &str = "window-state.json";
/// The window's minimum size in `tauri.conf.json`, in logical pixels.
const MIN_WIDTH: f64 = 360.0;
const MIN_HEIGHT: f64 = 480.0;
/// How long moving and resizing must pause before the placement is written.
const QUIET: Duration = Duration::from_millis(500);
/// How far below the window's top edge to look for a screen: a point in the title bar, which is
/// what has to be visible for the window to be dragged back.
const TITLE_BAR: f64 = 8.0;
/// Where Windows moves a minimized window.
const PARKED: i32 = -32000;

/// Where the main window was the last time it was neither minimized nor maximized, and whether it
/// was maximized on top of that.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
struct Placement {
    /// The outer top-left corner, in physical desktop pixels.
    x: i32,
    y: i32,
    /// The inner size in logical pixels, so the window looks the same size at any scale.
    width: f64,
    height: f64,
    maximized: bool,
}

/// A screen's work area (without the taskbar), in physical pixels, and its scale.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Screen {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    scale: f64,
}

impl Screen {
    fn of(monitor: &Monitor) -> Self {
        let area = monitor.work_area();
        Self {
            x: area.position.x,
            y: area.position.y,
            width: area.size.width,
            height: area.size.height,
            scale: monitor.scale_factor(),
        }
    }

    fn contains(&self, x: i32, y: i32) -> bool {
        x >= self.x && y >= self.y && x < self.x + self.width as i32 && y < self.y + self.height as i32
    }
}

/// The outer top-left corner and inner size to give the window, in physical pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Bounds {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

/// Works out where a saved placement goes on the screens there are now. If its title bar is on a
/// screen, it goes back where it was, at that screen's scale; otherwise it's centered on the
/// primary screen. Either way it's shrunk to fit its screen if it has to be. `frame` is the
/// border and title bar around the inner size, in logical pixels.
fn fit(saved: Placement, screens: &[Screen], primary: Option<Screen>, frame: (f64, f64)) -> Option<Bounds> {
    let home = screens.iter().copied().find(|screen| {
        let width = saved.width * screen.scale;
        let probe_x = saved.x + (width / 2.0).round() as i32;
        let probe_y = saved.y + (TITLE_BAR * screen.scale).round() as i32;
        screen.contains(probe_x, probe_y)
    });
    let screen = home.or(primary).or_else(|| screens.first().copied())?;

    let frame_width = frame.0 * screen.scale;
    let frame_height = frame.1 * screen.scale;
    let room_width = (screen.width as f64 - frame_width).max(1.0);
    let room_height = (screen.height as f64 - frame_height).max(1.0);
    let wanted_width = saved.width.max(MIN_WIDTH) * screen.scale;
    let wanted_height = saved.height.max(MIN_HEIGHT) * screen.scale;
    let width = wanted_width.min(room_width);
    let height = wanted_height.min(room_height);
    let shrunk = width < wanted_width || height < wanted_height;

    // What's left of the work area once the whole window is in it.
    let spare_width = (room_width - width).round().max(0.0) as i32;
    let spare_height = (room_height - height).round().max(0.0) as i32;
    let (x, y) = match home {
        Some(_) if !shrunk => (saved.x, saved.y),
        // Too big for its screen now: keep it as close to where it was as fits.
        Some(_) => (
            saved.x.clamp(screen.x, screen.x + spare_width),
            saved.y.clamp(screen.y, screen.y + spare_height),
        ),
        None => (screen.x + spare_width / 2, screen.y + spare_height / 2),
    };
    Some(Bounds { x, y, width: width.round() as u32, height: height.round() as u32 })
}

/// The window's placement now, or `None` while it's minimized (Windows parks a minimized window
/// far off screen). A maximized window keeps the size and place it will restore to.
fn capture<R: Runtime>(window: &WebviewWindow<R>, previous: Option<Placement>) -> Option<Placement> {
    if window.is_minimized().ok()? {
        return None;
    }
    if window.is_maximized().ok()? {
        return previous.map(|placement| Placement { maximized: true, ..placement });
    }
    let scale = window.scale_factor().ok()?;
    let position = window.outer_position().ok()?;
    let size = window.inner_size().ok()?;
    // Windows parks a minimized window at -32000, which can show for a moment around a restore.
    if size.width == 0 || size.height == 0 || position.x <= PARKED || position.y <= PARKED {
        return None;
    }
    Some(Placement {
        x: position.x,
        y: position.y,
        width: size.width as f64 / scale,
        height: size.height as f64 / scale,
        maximized: false,
    })
}

fn read(path: &Path) -> Option<Placement> {
    let saved: Placement = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
    let usable = |value: f64| value.is_finite() && value > 0.0;
    (usable(saved.width) && usable(saved.height)).then_some(saved)
}

/// Writes through a temporary file, so a crash mid-write leaves the last placement whole.
fn write(path: &Path, placement: &Placement) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, serde_json::to_vec_pretty(placement)?)?;
    fs::rename(temporary, path)
}

/// What the writer thread and Quit share.
struct Saved {
    path: PathBuf,
    latest: Mutex<Option<Placement>>,
    /// Held while writing, so Quit and the writer thread never share the file.
    writing: Mutex<()>,
}

impl Saved {
    /// Reads the window's placement and, if it moved or `always`, writes it. Never holds a lock
    /// while asking the window, since that waits on the main thread, which Quit runs on.
    fn save<R: Runtime>(&self, app: &AppHandle<R>, always: bool) {
        let previous = *self.latest.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let now = app.get_webview_window(WINDOW).and_then(|window| capture(&window, previous));
        let placement = match (now, previous) {
            (Some(now), _) if always || Some(now) != previous => now,
            (None, Some(previous)) if always => previous,
            _ => return,
        };
        *self.latest.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(placement);
        let _guard = self.writing.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let _ = write(&self.path, &placement);
    }
}

/// Pings the writer thread when the main window moves, resizes or changes scale.
struct Changes(Sender<()>);

/// Restores the main window from the last launch's placement, before it's first shown, and starts
/// keeping track of it. The first launch on a device keeps the size in `tauri.conf.json`.
pub fn init<R: Runtime>(app: &AppHandle<R>) {
    let (Some(window), Ok(dir)) = (app.get_webview_window(WINDOW), app.path().app_config_dir()) else {
        return;
    };
    let path = dir.join(FILE);
    let restored = read(&path).filter(|saved| place(&window, *saved).is_ok());
    let latest = restored.or_else(|| capture(&window, None));
    let saved = Arc::new(Saved { path, latest: Mutex::new(latest), writing: Mutex::new(()) });

    // The window is read only once it has been still for a moment. Read at each event, a
    // maximize would be caught halfway, moved to the screen's corner but not yet flagged as
    // maximized, and a restore from minimized while still parked off screen.
    let (changes, pending) = mpsc::channel::<()>();
    let (writer, handle) = (saved.clone(), app.clone());
    thread::spawn(move || {
        while pending.recv().is_ok() {
            while pending.recv_timeout(QUIET).is_ok() {}
            writer.save(&handle, false);
        }
    });

    app.manage(saved);
    app.manage(Changes(changes));
}

fn place<R: Runtime>(window: &WebviewWindow<R>, saved: Placement) -> tauri::Result<()> {
    let screens: Vec<Screen> = window.available_monitors()?.iter().map(Screen::of).collect();
    let primary = window.primary_monitor()?.as_ref().map(Screen::of);
    let scale = window.scale_factor()?;
    let (outer, inner) = (window.outer_size()?, window.inner_size()?);
    let frame = (
        outer.width.saturating_sub(inner.width) as f64 / scale,
        outer.height.saturating_sub(inner.height) as f64 / scale,
    );
    let Some(bounds) = fit(saved, &screens, primary, frame) else {
        return Ok(());
    };
    // Position first, so the size is set on the screen whose scale it was worked out for.
    window.set_position(PhysicalPosition::new(bounds.x, bounds.y))?;
    window.set_size(PhysicalSize::new(bounds.width, bounds.height))?;
    if saved.maximized {
        // A hidden window only remembers this; it opens maximized when it's shown.
        window.maximize()?;
    }
    Ok(())
}

/// Notes that the main window moved, resized or changed scale. Its placement is saved once it has
/// been still for a moment.
pub fn changed<R: Runtime>(app: &AppHandle<R>) {
    if let Some(changes) = app.try_state::<Changes>() {
        let _ = changes.0.send(());
    }
}

/// Saves the placement straight away, for Quit.
pub fn save_now<R: Runtime>(app: &AppHandle<R>) {
    if let Some(saved) = app.try_state::<Arc<Saved>>() {
        saved.save(app, true);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FRAME: (f64, f64) = (16.0, 39.0);

    fn screen(x: i32, y: i32, width: u32, height: u32, scale: f64) -> Screen {
        Screen { x, y, width, height, scale }
    }

    fn placement(x: i32, y: i32, width: f64, height: f64) -> Placement {
        Placement { x, y, width, height, maximized: false }
    }

    #[test]
    fn goes_back_where_it_was() {
        let main = screen(0, 0, 1920, 1032, 1.0);
        let bounds = fit(placement(1200, 20, 440.0, 900.0), &[main], Some(main), FRAME);
        assert_eq!(bounds, Some(Bounds { x: 1200, y: 20, width: 440, height: 900 }));
    }

    #[test]
    fn keeps_its_apparent_size_at_a_new_scale() {
        let main = screen(0, 0, 2560, 1400, 1.5);
        let bounds = fit(placement(100, 50, 440.0, 800.0), &[main], Some(main), FRAME);
        assert_eq!(bounds, Some(Bounds { x: 100, y: 50, width: 660, height: 1200 }));
    }

    #[test]
    fn uses_the_scale_of_the_screen_it_was_on() {
        let left = screen(0, 0, 1920, 1032, 1.0);
        let right = screen(1920, 0, 3840, 2080, 2.0);
        let bounds = fit(placement(2400, 100, 440.0, 900.0), &[left, right], Some(left), FRAME);
        assert_eq!(bounds, Some(Bounds { x: 2400, y: 100, width: 880, height: 1800 }));
    }

    #[test]
    fn moves_to_the_primary_screen_when_its_screen_is_gone() {
        let main = screen(0, 0, 1920, 1032, 1.0);
        let bounds = fit(placement(2400, 100, 440.0, 900.0), &[main], Some(main), FRAME).unwrap();
        assert_eq!((bounds.width, bounds.height), (440, 900));
        assert_eq!((bounds.x, bounds.y), ((1920 - 440 - 16) / 2, (1032 - 900 - 39) / 2));
    }

    #[test]
    fn counts_as_lost_when_only_its_bottom_is_on_screen() {
        let main = screen(0, 0, 1920, 1032, 1.0);
        let bounds = fit(placement(100, -600, 440.0, 900.0), &[main], Some(main), FRAME).unwrap();
        assert!(bounds.y >= 0);
    }

    #[test]
    fn shrinks_to_fit_a_smaller_primary_screen() {
        let small = screen(0, 0, 1280, 680, 1.0);
        let bounds = fit(placement(3000, 100, 440.0, 1000.0), &[small], Some(small), FRAME).unwrap();
        assert_eq!(bounds.height, 680 - 39);
        assert_eq!(bounds.y, 0);
        assert_eq!(bounds.width, 440);
    }

    #[test]
    fn shrinks_on_its_own_screen_when_the_resolution_drops() {
        let small = screen(0, 0, 1280, 680, 1.0);
        let bounds = fit(placement(900, 30, 440.0, 1000.0), &[small], Some(small), FRAME).unwrap();
        assert_eq!(bounds.height, 680 - 39);
        assert_eq!(bounds.y, 0);
        // It would run off the right edge where it was, so it moves left just enough.
        assert_eq!(bounds.x, 1280 - 440 - 16);
    }

    #[test]
    fn never_goes_below_the_minimum_size() {
        let main = screen(0, 0, 1920, 1032, 1.0);
        let bounds = fit(placement(10, 10, 100.0, 100.0), &[main], Some(main), FRAME).unwrap();
        assert_eq!((bounds.width, bounds.height), (360, 480));
    }

    #[test]
    fn reads_back_what_it_wrote() {
        let path = std::env::temp_dir().join(format!("astir-window-state-{}.json", std::process::id()));
        let saved = Placement { maximized: true, ..placement(-1200, 40, 512.5, 900.0) };
        write(&path, &saved).unwrap();
        assert_eq!(read(&path), Some(saved));
        fs::write(&path, b"{not json").unwrap();
        assert_eq!(read(&path), None);
        let _ = fs::remove_file(path);
    }
}

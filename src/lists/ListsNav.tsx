import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { cleanTitle, TITLE_MAX } from '../sync/daily';
import type { ListSummary } from '../sync/lists';
import { historyHref, listHref, todayHref } from '../route';
import type { Route } from '../route';
import Icon from '../ui/Icon';

interface Props {
  route: Route;
  lists: ListSummary[];
  /** Items left in Today, for its count. */
  todayLeft: number;
  onCreate: (title: string) => void;
}

const current = (here: boolean) => here ? { 'aria-current': 'page' as const } : {};

function ListLink({ summary, here, onClick }: { summary: ListSummary; here: boolean; onClick?: () => void }) {
  const { list, open } = summary;
  return <a href={listHref(list.id)} {...current(here)} onClick={onClick}>
    <Icon name="list" /><span className="list-name">{list.data!.title}</span>{open > 0 && <span className="count" aria-label={`, ${open} open`}>{open}</span>}
  </a>;
}

/**
 * Today, every named list and History, each list with how much is left (D7, D8), on one row that
 * never wraps or scrolls. Today always shows, then as many lists as fit, the open one first; the
 * rest are under More. History and New list are icon buttons at the row's end.
 */
export default function ListsNav({ route, lists, todayLeft, onCreate }: Props) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const plus = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = cleanTitle(title);
    if ('error' in result) { setError(result.error); return; }
    setError(''); setTitle(''); setAdding(false);
    onCreate(result.title);
  }
  function stopAdding() {
    setAdding(false); setTitle(''); setError('');
    plus.current?.focus();
  }

  const openList = route.screen === 'list' ? route.listId : null;

  // Which lists fit, worked out from a hidden copy of every link, before paint and on every resize.
  const row = useRef<HTMLUListElement>(null);
  const measure = useRef<HTMLUListElement>(null);
  const [shown, setShown] = useState<string[] | null>(null);
  const fit = useCallback(() => {
    const main = row.current, copies = measure.current;
    if (!main || !copies) return;
    const gap = parseFloat(getComputedStyle(main).columnGap) || 0;
    const today = (main.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
    const widths = lists.map((_, i) => (copies.children[i] as HTMLElement).offsetWidth + gap);
    const more = (copies.children[lists.length] as HTMLElement).offsetWidth + gap;
    let room = main.clientWidth - today;
    let ids: string[];
    if (widths.reduce((sum, width) => sum + width, 0) <= room) ids = lists.map(({ list }) => list.id);
    else {
      room -= more;
      ids = [];
      // The open list comes first, then the others in their order until one doesn't fit.
      const order = lists.map((_, i) => i).sort((a, b) => Number(lists[b].list.id === openList) - Number(lists[a].list.id === openList));
      for (const i of order) {
        if (widths[i] > room) { if (lists[i].list.id === openList) continue; break; }
        room -= widths[i];
        ids.push(lists[i].list.id);
      }
    }
    setShown((was) => was && was.join() === ids.join() ? was : ids);
  }, [lists, openList]);
  useLayoutEffect(() => {
    fit();
    const observer = new ResizeObserver(fit);
    if (row.current) observer.observe(row.current);
    void document.fonts?.ready.then(fit);
    return () => observer.disconnect();
  }, [fit, todayLeft]);

  const visible = shown ? lists.filter(({ list }) => shown.includes(list.id)) : lists;
  const hidden = shown ? lists.filter(({ list }) => !shown.includes(list.id)) : [];

  // The menu is a popover: it closes on Escape or a click outside. It opens under its button.
  const moreButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  function place() {
    const button = moreButton.current, box = menu.current;
    if (!button || !box) return;
    const at = button.getBoundingClientRect();
    box.style.top = `${at.bottom + 4}px`;
    box.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - box.offsetWidth - 8))}px`;
  }
  const closeMenu = () => menu.current?.hidePopover();

  return <nav className="views" aria-label="Today, your lists and History">
    <div className="views-row">
      <ul className="views-main" ref={row}>
        <li><a href={todayHref} {...current(route.screen === 'today')}><Icon name="today" />Today{todayLeft > 0 && <span className="count" aria-label={`, ${todayLeft} left`}>{todayLeft}</span>}</a></li>
        {visible.map((summary) => <li key={summary.list.id}><ListLink summary={summary} here={summary.list.id === openList} /></li>)}
        {hidden.length > 0 && <li>
          <button type="button" className="quiet more-lists" ref={moreButton} popoverTarget={menuId} aria-label={`${hidden.length} more lists`}>
            More<Icon name="down" />
          </button>
          <div popover="auto" id={menuId} className="more-menu" ref={menu} onToggle={place}>
            <ul>{hidden.map((summary) => <li key={summary.list.id}><ListLink summary={summary} here={false} onClick={closeMenu} /></li>)}</ul>
          </div>
        </li>}
      </ul>
      <div className="views-tools">
        <a href={historyHref()} {...current(route.screen === 'history')} aria-label="History" title="History"><Icon name="history" /></a>
        <button type="button" className="quiet" ref={plus} aria-label="New list" title="New list" aria-expanded={adding}
          onClick={() => adding ? stopAdding() : setAdding(true)}><Icon name="plus" /></button>
      </div>
    </div>
    {adding && <form className="new-list" onSubmit={submit} aria-label="New list">
      <input aria-label="List name" placeholder="Work, Groceries…" value={title} maxLength={TITLE_MAX} autoFocus
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') stopAdding(); }} />
      <button type="submit">Add</button>
    </form>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {/* Hidden copies of every list link and the More button, measured to decide what fits. */}
    <ul className="views-measure" ref={measure} aria-hidden="true" inert>
      {lists.map((summary) => <li key={summary.list.id}><ListLink summary={summary} here={false} /></li>)}
      <li><button type="button" className="quiet more-lists" tabIndex={-1}>More<Icon name="down" /></button></li>
    </ul>
  </nav>;
}

import type { MouseEvent } from 'react';
import { openInBrowser } from '../platform/appSignIn';
import { isApp } from '../platform/platform';

const FIRST_YEAR = 2026;
const COMPANY_URL = 'https://stonedragonmedia.com/';

/** In the app a plain link would load the site in Astir's own window, so it goes to the browser instead. */
function openCompany(event: MouseEvent<HTMLAnchorElement>) {
  if (!isApp) return;
  event.preventDefault();
  void openInBrowser(COMPANY_URL).catch(() => undefined);
}

/** The version (from package.json at build time) and copyright, under every screen but quick-add. */
export default function Footer() {
  const year = new Date().getFullYear();
  const years = year > FIRST_YEAR ? `${FIRST_YEAR}–${year}` : `${FIRST_YEAR}`;
  return <footer className="app-footer">
    <span>Astir v{__APP_VERSION__}</span>
    <span>© {years} <a href={COMPANY_URL} target="_blank" rel="noopener" onClick={openCompany}>Stone Dragon Media, LLC</a></span>
  </footer>;
}

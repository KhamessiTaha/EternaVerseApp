// src/components/UpdateNotice.jsx - "a newer EternaVerse is out".
//
// Browser: every deploy publishes /version.json (scripts/appVersion.js). An
// open tab re-reads it every 10 minutes and whenever it comes back into view;
// if a newer version is live, it offers a reload. Never forced - a reload
// mid-containment would be worse than an old build.
//
// Desktop: the bundled game can't change under the player, so instead the
// shell's own version is checked against the latest EternaVerseDesktop
// release on GitHub, once at launch and every 6 hours, and the notice links
// to its download page.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_VERSION, APP_COMMIT, IS_DEV_SERVER, desktopInfo, isNewerVersion, isUpdateAvailable, versionLabel, updateNoticeSpot } from '../version';

// In the header band's empty middle: below it is the game's top-centre HUD
// column (the spectrum of what you know), which it must never cover. On the
// main menu the top belongs to the Eye's ring of Wonders, so it sits above
// the menu's own version line instead.
const SPOT_CLASS = {
  header: 'top-2.5 left-1/2 -translate-x-1/2',
  menu: 'bottom-24 right-16',
};
import { DESKTOP_RELEASES_API as DESKTOP_RELEASES } from '../download';

const WEB_POLL_MS = 10 * 60 * 1000;
const DESKTOP_POLL_MS = 6 * 60 * 60 * 1000;

async function checkWeb() {
  const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) return null;
  const deployed = await res.json();
  return isUpdateAvailable(deployed, { version: APP_VERSION, commit: APP_COMMIT })
    ? { kind: 'web', version: deployed.version }
    : null;
}

async function checkDesktop(current) {
  const res = await fetch(DESKTOP_RELEASES, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) return null;
  const rel = await res.json();
  return isNewerVersion(rel.tag_name, current)
    ? { kind: 'desktop', version: String(rel.tag_name).replace(/^v/, ''), url: rel.html_url }
    : null;
}

export const UpdateNotice = () => {
  const [update, setUpdate] = useState(null);
  const [dismissed, setDismissed] = useState(null);
  const spot = updateNoticeSpot(useLocation().pathname);

  useEffect(() => {
    if (IS_DEV_SERVER) return undefined;
    const desktop = desktopInfo();
    let cancelled = false;
    const run = () => {
      const check = desktop?.appVersion ? checkDesktop(desktop.appVersion) : desktop ? Promise.resolve(null) : checkWeb();
      check.then((u) => { if (!cancelled && u) setUpdate(u); }).catch(() => { /* offline: try later */ });
    };
    run();
    const timer = setInterval(run, desktop ? DESKTOP_POLL_MS : WEB_POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible' && !desktop) run(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (!update || dismissed === update.version) return null;

  return (
    <div role="status" className={`fixed ${SPOT_CLASS[spot]} z-[70] flex items-center gap-4 font-cond text-[15px] bg-ground border-l-2 border-sodium pl-4 pr-3 py-2.5`}>
      <span className="text-star">
        <span className="text-sodium">EternaVerse {versionLabel(update.version)}</span>
        {update.kind === 'desktop' ? ' is out for desktop' : ' is out'}
      </span>
      {update.kind === 'desktop' ? (
        <a
          href={update.url}
          target="_blank"
          rel="noreferrer"
          className="rounded font-medium text-space bg-star hover:bg-star/90 px-3 py-1 transition-colors"
        >
          Download
        </a>
      ) : (
        <button
          onClick={() => window.location.reload()}
          className="rounded font-medium text-space bg-star hover:bg-star/90 px-3 py-1 transition-colors"
        >
          Reload
        </button>
      )}
      <button
        onClick={() => setDismissed(update.version)}
        className="text-star-3 hover:text-star"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
};

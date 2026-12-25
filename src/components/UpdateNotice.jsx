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
import { APP_VERSION, APP_COMMIT, IS_DEV_SERVER, desktopInfo, isNewerVersion, isUpdateAvailable, versionLabel } from '../version';

const WEB_POLL_MS = 10 * 60 * 1000;
const DESKTOP_POLL_MS = 6 * 60 * 60 * 1000;
const DESKTOP_RELEASES = 'https://api.github.com/repos/KhamessiTaha/EternaVerseDesktop/releases/latest';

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
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-4 font-mono text-[11px] tracking-wider bg-void-raised/95 backdrop-blur-sm border border-accent/50 px-4 py-2.5 shadow-[0_0_30px_#dfa73f22]">
      <span className="text-ink">
        <span className="text-accent">EternaVerse {versionLabel(update.version)}</span>
        {update.kind === 'desktop' ? ' is out for desktop' : ' is out'}
      </span>
      {update.kind === 'desktop' ? (
        <a
          href={update.url}
          target="_blank"
          rel="noreferrer"
          className="text-void bg-accent hover:bg-ink px-2.5 py-1 transition-colors"
        >
          DOWNLOAD
        </a>
      ) : (
        <button
          onClick={() => window.location.reload()}
          className="text-void bg-accent hover:bg-ink px-2.5 py-1 transition-colors"
        >
          RELOAD
        </button>
      )}
      <button
        onClick={() => setDismissed(update.version)}
        className="text-ink-faint hover:text-ink"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
};

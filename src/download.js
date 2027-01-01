// src/download.js - where the website sends people who want the desktop game.
//
// The installer lives on the EternaVerseDesktop GitHub releases. The home
// page asks the releases API for the latest one and links straight to its
// .exe; if the API can't be reached (offline, rate-limited), the link still
// works because it falls back to the latest-release page.

export const DESKTOP_RELEASES_API = "https://api.github.com/repos/KhamessiTaha/EternaVerseDesktop/releases/latest";
export const DESKTOP_RELEASES_PAGE = "https://github.com/KhamessiTaha/EternaVerseDesktop/releases/latest";

/** The installer to link to, from a GitHub "latest release" response. */
export function installerFromRelease(rel) {
  const tag = rel && typeof rel === "object" ? rel.tag_name : null;
  if (!tag) return { version: null, url: DESKTOP_RELEASES_PAGE, sizeMb: null };
  const exe = (Array.isArray(rel.assets) ? rel.assets : []).find((a) => /\.exe$/i.test(String(a?.name || "")));
  return {
    version: String(tag).replace(/^v/, ""),
    url: exe?.browser_download_url || rel.html_url || DESKTOP_RELEASES_PAGE,
    sizeMb: exe?.size ? Math.round(exe.size / (1024 * 1024)) : null,
  };
}

/** The small line under the download button. */
export function installerNote({ version, sizeMb }) {
  return ["Windows installer", version && `v${version}`, sizeMb && `${sizeMb} MB`].filter(Boolean).join(", ");
}

/** Ask GitHub for the latest installer; never throws. */
export async function fetchInstaller(fetchImpl = fetch) {
  try {
    const res = await fetchImpl(DESKTOP_RELEASES_API, { headers: { Accept: "application/vnd.github+json" } });
    return installerFromRelease(res.ok ? await res.json() : null);
  } catch {
    return installerFromRelease(null);
  }
}

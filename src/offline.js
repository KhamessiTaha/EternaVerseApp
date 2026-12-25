// src/offline.js - the desktop edition's single local profile.
//
// The desktop shell runs the backend on the player's own machine and says so
// through its preload (window.eternaverseDesktop.offline). There is then
// exactly one account - the one whose saves live on this PC - so there is
// nothing to log in to or out of: the game signs into it on launch and
// quietly again if a token is ever refused. The website never takes this path.
import axios from "axios";
import { desktopInfo } from "./version";

export const IS_OFFLINE = !!desktopInfo()?.offline;

/** Sign in to the local profile, creating it on first launch. */
export async function localSignIn() {
  const res = await axios.post(`${import.meta.env.VITE_API_URL}/auth/local`);
  return res.data;
}

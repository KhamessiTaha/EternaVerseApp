// src/components/menu/menuActions.js - beginning a universe, with the one
// failure that isn't an error: another tab (or a retry) got there first. Then
// the menu just reloads into the universe that exists.
export async function beginUniverse({ create, reload, payload }) {
  try {
    const universe = await create(payload);
    return { ok: true, universe };
  } catch (err) {
    const status = err?.response?.status;
    if (status === 409) {
      await reload();
      return { ok: false, reason: "exists" };
    }
    if (status === 400) {
      return { ok: false, reason: "invalid", message: err.response.data?.error || "That didn't work." };
    }
    return { ok: false, reason: "error", message: "Couldn't begin the universe. Try again." };
  }
}

// src/components/game/curator/marks.js
//
// Where things are on the player's screen, so the Eye can look at them and its
// beam can reach them. The camera's worldView is in world units (zoom already
// in its size); the canvas rect is in viewport px. Off-screen targets get a
// bearing from the viewport centre instead, so the Eye can glance toward them
// (it never beams at something you can't see).

/** @returns {{on:true,x:number,y:number}|{on:false,ang:number,dist:number}|null} */
export function projectMark(world, view, rect) {
  if (!world || !view || !rect || !view.width || !view.height) return null;
  const sx = rect.width / view.width, sy = rect.height / view.height;
  const x = rect.left + (world.x - view.x) * sx;
  const y = rect.top + (world.y - view.y) * sy;
  const on = world.x >= view.x && world.x <= view.x + view.width && world.y >= view.y && world.y <= view.y + view.height;
  if (on) return { on: true, x, y };
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const ang = Math.atan2(y - cy, x - cx);
  const dist = Math.hypot(world.x - (view.x + view.width / 2), world.y - (view.y + view.height / 2));
  return { on: false, ang, dist };
}

/** The closest notable to the pointer within maxPx (viewport px), or null. */
export function nearestNotable(pointer, notables, maxPx = 120) {
  if (!pointer || !notables?.length) return null;
  let best = null, bestD = maxPx;
  for (const n of notables) {
    const d = Math.hypot(n.x - pointer.x, n.y - pointer.y);
    if (d <= bestD) { best = n; bestD = d; }
  }
  return best;
}

/**
 * A notable place to beam at: the found Wonder on screen nearest the ship,
 * else your people's world if it's on screen, else null.
 */
export function pickPlace({ wonders, people, ship } = {}) {
  const on = (wonders || []).filter((w) => w?.on);
  if (on.length) {
    if (!ship?.on) return on[0];
    return on.reduce((a, b) => (Math.hypot(b.x - ship.x, b.y - ship.y) < Math.hypot(a.x - ship.x, a.y - ship.y) ? b : a));
  }
  return people?.on ? people : null;
}

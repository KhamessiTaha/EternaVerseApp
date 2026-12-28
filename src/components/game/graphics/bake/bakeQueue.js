// Pending bakes, keyed so a chunk unloading can withdraw its own, handed out
// nearest-first. A linear scan: the queue holds at most a few hundred items
// and pops a handful per frame.
export function createBakeQueue() {
  const items = new Map();
  return {
    add(key, item) {
      items.set(key, item);
    },
    remove(key) {
      items.delete(key);
    },
    has(key) {
      return items.has(key);
    },
    size() {
      return items.size;
    },
    popNearest(x, y) {
      let bestKey = null;
      let best = Infinity;
      for (const [key, item] of items) {
        const d = (item.x - x) ** 2 + (item.y - y) ** 2;
        if (d < best) {
          best = d;
          bestKey = key;
        }
      }
      if (bestKey === null) return null;
      const item = items.get(bestKey);
      items.delete(bestKey);
      return item;
    },
  };
}

// Bookkeeping for baked textures. Each key has a pin count (how many live
// images show it). Only unpinned keys can be evicted, least recently
// unpinned first, and only while the cache holds more than `capacity`.
// Pinned textures are never evicted, even over capacity: they are on screen.
export function createTextureCache({ capacity, onEvict }) {
  const pins = new Map(); // key -> pin count
  const free = new Set(); // unpinned keys, in the order they were freed

  return {
    has(key) {
      return pins.has(key);
    },
    add(key) {
      if (pins.has(key)) {
        this.pin(key);
        return;
      }
      pins.set(key, 1);
    },
    pin(key) {
      if (!pins.has(key)) return;
      pins.set(key, pins.get(key) + 1);
      free.delete(key);
    },
    unpin(key) {
      const count = pins.get(key);
      if (!count) return;
      pins.set(key, count - 1);
      if (count - 1 === 0) {
        free.delete(key);
        free.add(key);
      }
    },
    evictOverflow() {
      let evicted = 0;
      for (const key of free) {
        if (pins.size <= capacity) break;
        free.delete(key);
        pins.delete(key);
        evicted++;
        onEvict?.(key);
      }
      return evicted;
    },
    size() {
      return pins.size;
    },
  };
}

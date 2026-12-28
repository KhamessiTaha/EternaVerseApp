// Gives every star, galaxy and planet in view its own baked look. ChunkSystem
// hands each rendered object to `request`; the object shows its static
// texture at once, and `update` bakes the nearest pending ones within a small
// per-frame budget, then swaps the bake onto the existing image at the same
// on-screen size. Bakes are cached by key with a pin per live image, so
// coming back to a place costs nothing, and only off-screen textures are
// ever evicted.
//
// No Phaser import on purpose (testable in node): NORMAL blend is 0.
import { bakeFamily, bakeSize, bakeKey, scaleForTexture } from "./bakePolicy.js";
import { createBakeQueue } from "./bakeQueue.js";
import { createTextureCache } from "./textureCache.js";
import { planetLook } from "../remix/planetLook.js";
import { galaxyLook } from "../remix/galaxyLook.js";
import { starLook } from "../remix/starLook.js";

export const BAKE_BUDGET_MS = 2;
export const CACHE_CAPACITY = 96;
// A game already struggling gets no extra work: bakes wait until it recovers.
export const MIN_FPS_TO_BAKE = 30;
const NORMAL_BLEND = 0;

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

function lookFor(family, descriptor, phase) {
  if (family === "planet") return planetLook(descriptor);
  if (family === "star") return starLook(descriptor);
  return galaxyLook(descriptor, phase);
}

export class ObjectBaker {
  constructor(scene, baker) {
    this.scene = scene;
    this.baker = baker;
    this.quality = null;
    this.live = new Set();
    this.queue = createBakeQueue();
    this.baked = new Set(); // texture keys this baker added to the scene
    this.cache = createTextureCache({
      capacity: CACHE_CAPACITY,
      onEvict: (key) => {
        this.baked.delete(key);
        if (scene.textures.exists(key)) scene.textures.remove(key);
      },
    });
  }

  get enabled() {
    return !!this.baker && this.quality !== null && this.quality !== "low";
  }

  pending() {
    return this.queue.size();
  }

  request(entry) {
    if (!this.baker || !entry?.image) return;
    const img = entry.image;
    entry.bake = {
      staticKey: img.texture.key,
      staticWidth: img.width,
      scaleX: img.scaleX,
      scaleY: img.scaleY,
      tint: img.isTinted ? img.tintTopLeft : null,
      blendMode: img.blendMode,
      key: null,
      pinned: null,
    };
    this.live.add(entry);
    this._enqueue(entry);
  }

  release(entry) {
    if (!this.baker || !entry?.bake) return;
    this._withdraw(entry);
    if (entry.bake.pinned) this.cache.unpin(entry.bake.pinned);
    entry.bake.pinned = null;
    this.live.delete(entry);
  }

  update() {
    if (!this.baker) return;
    try {
      this._bakeSome();
    } catch (err) {
      // A GPU that fails mid-game must not take the game with it: go back to
      // the static textures for good.
      console.warn("Object bakes switched off:", err?.message ?? err);
      this.destroy();
    }
  }

  _bakeSome() {
    const fps = this.scene.game?.loop?.actualFps;
    const struggling = typeof fps === "number" && fps < MIN_FPS_TO_BAKE;
    if (this.enabled && !struggling && this.queue.size() > 0) {
      const start = now();
      const { x = 0, y = 0 } = this.scene.player ?? {};
      while (this.queue.size() > 0 && now() - start < BAKE_BUDGET_MS) {
        const item = this.queue.popNearest(x, y);
        if (!this.live.has(item.entry) || !item.entry.image?.active) continue;
        if (!item.look) item.look = lookFor(item.family, item.entry.descriptor, item.phase);
        if (!item.look || this.baker.failed(item.look)) continue;
        if (!this.baker.ready(item.look)) {
          // Its source images are still loading: try again next frame.
          this.queue.add(item.key, item);
          break;
        }
        if (!this.scene.textures.exists(item.key)) {
          const canvas = this.baker.bake(item.look, item.size);
          if (!canvas) continue;
          // addImage, not addCanvas: a CanvasTexture reads every pixel back
          // from the GPU (getImageData), measured at ~43 ms a bake in-game;
          // addImage uploads the canvas straight to a GL texture.
          this.scene.textures.addImage(item.key, canvas);
          this.baked.add(item.key);
        }
        if (this.cache.has(item.key)) this.cache.pin(item.key);
        else this.cache.add(item.key);
        this._swap(item.entry, item.key);
      }
    }
    this.cache.evictOverflow();
  }

  setQuality(quality) {
    if (quality === this.quality) return;
    this.quality = quality;
    if (!this.baker) return;
    this.queue = createBakeQueue();
    for (const entry of this.live) {
      this._revert(entry);
      this._enqueue(entry);
    }
    this.cache.evictOverflow();
  }

  destroy() {
    if (!this.baker) return;
    for (const entry of this.live) this._revert(entry);
    this.live.clear();
    this.queue = createBakeQueue();
    for (const key of this.baked) {
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    }
    this.baked.clear();
    this.baker.destroy();
    this.baker = null;
  }

  _phase() {
    return this.scene.universe?.currentState?.cosmicPhase ?? "stellar_peak";
  }

  _enqueue(entry) {
    if (!this.enabled) return;
    const { descriptor } = entry;
    const family = bakeFamily(descriptor, this.quality);
    if (!family) return;
    const size = bakeSize(this.quality);
    const phase = this._phase();
    const key = bakeKey(descriptor, family, size, phase);
    entry.bake.key = key;
    if (this.cache.has(key) && this.scene.textures.exists(key)) {
      this.cache.pin(key);
      this._swap(entry, key);
      return;
    }
    this.queue.add(key, { entry, key, family, size, phase, look: null, x: descriptor.x, y: descriptor.y });
  }

  _withdraw(entry) {
    const key = entry.bake?.key;
    if (key && this.queue.has(key)) this.queue.remove(key);
  }

  _swap(entry, key) {
    const img = entry.image;
    const s = entry.bake;
    if (!img?.active) return;
    img.setTexture(key);
    img.setScale(
      scaleForTexture(s.scaleX, s.staticWidth, img.width),
      scaleForTexture(s.scaleY, s.staticWidth, img.width),
    );
    img.clearTint();
    img.setBlendMode(NORMAL_BLEND);
    s.pinned = key;
  }

  _revert(entry) {
    const s = entry.bake;
    if (!s) return;
    this._withdraw(entry);
    if (!s.pinned) return;
    const img = entry.image;
    if (img?.active) {
      img.setTexture(s.staticKey);
      img.setScale(s.scaleX, s.scaleY);
      if (s.tint !== null) img.setTint(s.tint);
      else img.clearTint();
      img.setBlendMode(s.blendMode);
    }
    this.cache.unpin(s.pinned);
    s.pinned = null;
  }
}

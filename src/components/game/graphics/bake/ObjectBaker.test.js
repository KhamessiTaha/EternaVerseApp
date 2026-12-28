import { test } from "node:test";
import assert from "node:assert/strict";
import { ObjectBaker, CACHE_CAPACITY } from "./ObjectBaker.js";

const NORMAL = 0;
const ADD = 1;

function fakeScene() {
  const textures = new Map([["evtex:planet:terran", 128], ["evtex:star", 256], ["evtex:galaxy:spiral:0", 256]]);
  return {
    player: { x: 0, y: 0 },
    universe: { currentState: { cosmicPhase: "stellar_peak" } },
    textures: {
      exists: (k) => textures.has(k),
      // addImage, not addCanvas: Phaser's CanvasTexture reads every pixel back
      // from the GPU (getImageData) - measured at ~43 ms a bake in the game.
      addImage: (k, canvas) => textures.set(k, canvas.width),
      remove: (k) => textures.delete(k),
      widthOf: (k) => textures.get(k),
      keys: () => [...textures.keys()],
    },
  };
}

function fakeImage(scene, key, { scaleX = 0.8, scaleY = 0.8, tint = null, blendMode = NORMAL } = {}) {
  return {
    active: true, texture: { key }, width: scene.textures.widthOf(key), scaleX, scaleY,
    isTinted: tint !== null, tintTopLeft: tint ?? 0xffffff, blendMode,
    setTexture(k) { this.texture = { key: k }; this.width = scene.textures.widthOf(k); return this; },
    setScale(x, y = x) { this.scaleX = x; this.scaleY = y; return this; },
    setTint(t) { this.isTinted = true; this.tintTopLeft = t; return this; },
    clearTint() { this.isTinted = false; this.tintTopLeft = 0xffffff; return this; },
    setBlendMode(m) { this.blendMode = m; return this; },
  };
}

function fakeBaker() {
  const calls = [];
  return {
    calls,
    ready: () => true,
    failed: () => false,
    bake: (look, size) => { calls.push(look.family); return { width: size }; },
    destroy() { this.destroyed = true; },
  };
}

const planet = (scene, i, x = 100) => ({
  descriptor: { id: `p:${i}`, category: "planet", objectClass: "terran", x, y: 0, rotation: 0 },
  image: fakeImage(scene, "evtex:planet:terran"),
});
const star = (scene, i) => ({
  descriptor: { id: `s:${i}`, category: "star", objectClass: "G", x: 50, y: 0, rotation: 0 },
  image: fakeImage(scene, "evtex:star", { scaleX: 1, scaleY: 1, tint: 0xffe6b0, blendMode: ADD }),
});

test("a baked texture replaces the static one at the same on-screen size", () => {
  const scene = fakeScene();
  const ob = new ObjectBaker(scene, fakeBaker());
  ob.setQuality("high");
  const e = planet(scene, 1);
  ob.request(e);
  ob.update();
  assert.equal(e.image.texture.key, "bake:planet:p:1:256");
  assert.equal(e.image.width * e.image.scaleX, 128 * 0.8);
  assert.equal(e.image.width * e.image.scaleY, 128 * 0.8);
});

test("a baked star drops the tint and additive blend it no longer needs", () => {
  const scene = fakeScene();
  const ob = new ObjectBaker(scene, fakeBaker());
  ob.setQuality("medium");
  const e = star(scene, 1);
  ob.request(e);
  ob.update();
  assert.equal(e.image.texture.key, "bake:star:s:1:128");
  assert.equal(e.image.isTinted, false);
  assert.equal(e.image.blendMode, NORMAL);
});

test("an object released while queued never gets a bake", () => {
  const scene = fakeScene();
  const baker = fakeBaker();
  const ob = new ObjectBaker(scene, baker);
  ob.setQuality("high");
  const e = planet(scene, 1);
  ob.request(e);
  ob.release(e);
  ob.update();
  assert.equal(baker.calls.length, 0);
  assert.equal(e.image.texture.key, "evtex:planet:terran");
});

test("a released object's texture becomes evictable, and is reused while cached", () => {
  const scene = fakeScene();
  const baker = fakeBaker();
  const ob = new ObjectBaker(scene, baker);
  ob.setQuality("high");
  const first = planet(scene, 1);
  ob.request(first);
  ob.update();
  ob.release(first);
  const again = planet(scene, 1);
  ob.request(again);
  assert.equal(again.image.texture.key, "bake:planet:p:1:256", "cached bake reused at once");
  assert.equal(baker.calls.length, 1);

  // Fill well past capacity, then release everything: the cache trims itself.
  const many = Array.from({ length: CACHE_CAPACITY + 20 }, (_, i) => planet(scene, i + 10, i));
  many.forEach((m) => ob.request(m));
  for (let i = 0; i < 400 && ob.pending() > 0; i++) ob.update();
  many.forEach((m) => ob.release(m));
  ob.release(again);
  ob.update();
  const baked = scene.textures.keys().filter((k) => k.startsWith("bake:"));
  assert.equal(baked.length, CACHE_CAPACITY);
});

test("switching to low quality puts every static texture back and stops baking", () => {
  const scene = fakeScene();
  const baker = fakeBaker();
  const ob = new ObjectBaker(scene, baker);
  ob.setQuality("high");
  const s = star(scene, 1);
  const p = planet(scene, 2);
  const queued = planet(scene, 3, 5000);
  ob.request(s);
  ob.request(p);
  ob.update();
  ob.request(queued);
  ob.setQuality("low");
  for (const e of [s, p]) assert.ok(e.image.texture.key.startsWith("evtex:"));
  assert.equal(s.image.scaleX, 1);
  assert.equal(s.image.tintTopLeft, 0xffe6b0);
  assert.equal(s.image.blendMode, ADD);
  assert.equal(p.image.scaleX, 0.8);
  const before = baker.calls.length;
  ob.update();
  assert.equal(baker.calls.length, before);
  assert.equal(queued.image.texture.key, "evtex:planet:terran");
});

test("changing bake size rebakes at the new size", () => {
  const scene = fakeScene();
  const ob = new ObjectBaker(scene, fakeBaker());
  ob.setQuality("high");
  const p = planet(scene, 1);
  ob.request(p);
  ob.update();
  ob.setQuality("medium");
  ob.update();
  assert.equal(p.image.texture.key, "bake:planet:p:1:128");
  assert.equal(p.image.width * p.image.scaleX, 128 * 0.8);
});

test("re-applying the same quality changes nothing", () => {
  const scene = fakeScene();
  const baker = fakeBaker();
  const ob = new ObjectBaker(scene, baker);
  ob.setQuality("high");
  const p = planet(scene, 1);
  ob.request(p);
  ob.update();
  ob.setQuality("high");
  ob.update();
  assert.equal(baker.calls.length, 1);
  assert.equal(p.image.texture.key, "bake:planet:p:1:256");
});

test("without WebGL2 every call is a harmless no-op", () => {
  const scene = fakeScene();
  const ob = new ObjectBaker(scene, null);
  ob.setQuality("high");
  const p = planet(scene, 1);
  ob.request(p);
  ob.update();
  ob.release(p);
  ob.destroy();
  assert.equal(p.image.texture.key, "evtex:planet:terran");
});

test("a source that can never load is dropped instead of blocking the queue", () => {
  const scene = fakeScene();
  const baker = fakeBaker();
  baker.failed = (look) => look.family === "planet";
  baker.ready = (look) => look.family !== "planet";
  const ob = new ObjectBaker(scene, baker);
  ob.setQuality("high");
  const p = planet(scene, 1);
  const s = star(scene, 2);
  ob.request(p);
  ob.request(s);
  for (let i = 0; i < 3; i++) ob.update();
  assert.equal(p.image.texture.key, "evtex:planet:terran");
  assert.equal(s.image.texture.key, "bake:star:s:2:256");
});

test("baking waits while the game is already under 30 FPS", () => {
  const scene = fakeScene();
  scene.game = { loop: { actualFps: 24 } };
  const baker = fakeBaker();
  const ob = new ObjectBaker(scene, baker);
  ob.setQuality("high");
  const p = planet(scene, 1);
  ob.request(p);
  ob.update();
  assert.equal(baker.calls.length, 0);
  assert.equal(p.image.texture.key, "evtex:planet:terran");

  scene.game.loop.actualFps = 58;
  ob.update();
  assert.equal(p.image.texture.key, "bake:planet:p:1:256");
});

test("a bake that throws switches baking off and puts every static texture back", () => {
  const scene = fakeScene();
  const baker = fakeBaker();
  const ob = new ObjectBaker(scene, baker);
  ob.setQuality("high");
  const s = star(scene, 1);
  ob.request(s);
  ob.update();
  assert.equal(s.image.texture.key, "bake:star:s:1:256");

  baker.bake = () => { throw new Error("GPU gone"); };
  const p = planet(scene, 2);
  ob.request(p);
  const warn = console.warn;
  console.warn = () => {};
  try { ob.update(); } finally { console.warn = warn; }
  assert.equal(p.image.texture.key, "evtex:planet:terran");
  assert.equal(s.image.texture.key, "evtex:star");
  assert.equal(s.image.blendMode, ADD);
  assert.equal(baker.destroyed, true);
  ob.update(); // and stays a no-op afterwards
});

test("destroy removes every baked texture and the baker", () => {
  const scene = fakeScene();
  const baker = fakeBaker();
  const ob = new ObjectBaker(scene, baker);
  ob.setQuality("high");
  const p = planet(scene, 1);
  ob.request(p);
  ob.update();
  ob.release(p);
  ob.destroy();
  assert.equal(scene.textures.keys().filter((k) => k.startsWith("bake:")).length, 0);
  assert.equal(baker.destroyed, true);
});

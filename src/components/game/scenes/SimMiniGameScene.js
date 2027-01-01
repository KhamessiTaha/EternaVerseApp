// src/components/game/scenes/SimMiniGameScene.js
//
// The host for every anomaly minigame. Each game is a pure module
// (minigames/games/*.js: create(severity, env, rand) -> { update, draw, ... })
// that draws with Canvas2D at a 1280x720 logical size. This scene owns
// everything around it: one shared canvas texture fitted to the window, input,
// sound, the header, the meter, the ready card, and the hand-off to
// MiniGameScene.finishGame (grading, best scores, the result card).
// Spec: docs/superpowers/specs/2027-01-01-anomalies-design.md
//
// The canvas texture is redrawn and refresh()ed every frame. refresh() only
// re-uploads the source (no pixel readback), so this is cheap.
import { MiniGameScene } from './MiniGameScene.js';
import { playSfx } from '../audio.js';
import { getSettings } from '../settings.js';
import { W, H, C, SERIF, txt } from '../minigames/kit.js';
import { fitLogical, stepDt, toLogical, sfxKey, READY_S, READY_SKIP_S, END_HOLD_S } from '../minigames/hostMath.js';

const TEXTURE_KEY = 'mg-sim';
const CAPTURED = 'SPACE,UP,DOWN,LEFT,RIGHT';

export class SimMiniGameScene extends MiniGameScene {
  constructor(sceneKey, game) {
    super(sceneKey);
    this.def = game;
  }

  create() {
    super.create();
    const cam = this.cameras.main;

    this.tex = this.textures.exists(TEXTURE_KEY)
      ? this.textures.get(TEXTURE_KEY)
      : this.textures.createCanvas(TEXTURE_KEY, Math.max(1, cam.width), Math.max(1, cam.height));
    this.tex.setSize(Math.max(1, cam.width), Math.max(1, cam.height));
    this.ctx = this.tex.getContext();
    this.img = this.add.image(0, 0, TEXTURE_KEY).setOrigin(0, 0).setDepth(0);
    this.img.setSizeToFrame();
    this.fit = fitLogical(cam.width, cam.height);

    this._onResize = (size) => {
      const w = Math.max(1, Math.floor(size.width));
      const h = Math.max(1, Math.floor(size.height));
      this.tex.setSize(w, h);
      this.img.setSizeToFrame();
      this.fit = fitLogical(w, h);
    };
    this.scale.on('resize', this._onResize);

    // ---- input, in logical coordinates ----
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: W / 2, y: H / 2 };
    this.moved = false;
    this.down = false;
    this.clickQ = [];
    this.wheelAcc = 0;
    this.input.keyboard.addCapture(CAPTURED);
    this._onKeyDown = (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this.input.keyboard.on('keydown', this._onKeyDown);
    this.input.keyboard.on('keyup', this._onKeyUp);
    this._onBlur = () => { this.keys.clear(); this.down = false; };
    this.game.events.on('blur', this._onBlur);
    this.input.on('pointermove', (p) => { Object.assign(this.mouse, toLogical(p.x, p.y, this.fit)); this.moved = true; });
    this.input.on('pointerdown', (p) => {
      const at = toLogical(p.x, p.y, this.fit);
      Object.assign(this.mouse, at);
      this.clickQ.push(at);
      this.down = true;
    });
    this.input.on('pointerup', () => { this.down = false; });
    this.input.on('wheel', (p, over, dx, dy) => {
      this.wheelAcc += Math.sign(dy) * Math.min(60, Math.abs(dy));
    });

    this.shakeAmt = 0;
    const env = {
      held: (c) => this.keys.has(c),
      tapped: (c) => this.pressed.has(c),
      mouse: this.mouse,
      mouseMoved: () => this.moved,
      pointerDown: () => this.down,
      clicks: () => this.clickQ.splice(0),
      wheel: () => { const w = this.wheelAcc; this.wheelAcc = 0; return w; },
      sfx: (name, arg) => { const key = sfxKey(name); if (key) playSfx(key, arg); },
      shake: (a) => { if (getSettings().cameraShake) this.shakeAmt = Math.max(this.shakeAmt, a); },
    };

    this.severity = Math.max(1, Math.min(5, Math.floor(this.anomaly?.severity || 1)));
    this.g = this.def.create(this.severity, env, Math.random);
    this.phase = 'ready';
    this.readyT = 0;
    this.endT = 0;
    this.finished = false;
    this.prevMeter = this.g.meter;
    this.drainFlash = 0;
    playSfx('mgReady');

    this.events.once('shutdown', () => this._teardown());
  }

  _teardown() {
    this.scale.off('resize', this._onResize);
    this.game.events.off('blur', this._onBlur);
    this.input.keyboard.off('keydown', this._onKeyDown);
    this.input.keyboard.off('keyup', this._onKeyUp);
    this.input.keyboard.removeCapture(CAPTURED);
    this.input.off('pointermove');
    this.input.off('pointerdown');
    this.input.off('pointerup');
    this.input.off('wheel');
  }

  update(time, delta) {
    if (!this.g) return;
    const dt = stepDt(delta);

    if (this.phase === 'ready') {
      this.readyT += dt;
      // Any key or click skips the ready card; input during it never reaches the game.
      if (this.readyT > READY_SKIP_S && (this.pressed.size || this.clickQ.length)) this.readyT = READY_S;
      if (this.readyT >= READY_S) {
        this.phase = 'play';
        this.clickQ.length = 0;
        this.wheelAcc = 0;
        this.pressed.clear();
        playSfx('mgGo');
      }
    } else if (this.g.state === 'play') {
      this.g.update(dt);
      if (this.g.meter < this.prevMeter - 0.02) this.drainFlash = 1;
      this.prevMeter = this.g.meter;
    } else if (!this.finished) {
      this.endT += dt;
      if (this.endT > END_HOLD_S) this._finish();
    }

    this._draw(time / 1000, dt);
    this.pressed.clear();
    this.moved = false;
  }

  _finish() {
    this.finished = true;
    const won = this.g.state === 'won';
    const accuracy = won ? this.g.accuracy() : 0;
    this.finishGame({
      status: won ? 'success' : 'failed',
      accuracy,
      score: Math.round(accuracy * this.severity),
      statLines: this.g.stats().map(([label, value]) => ({ label, value })),
      flavorText: won ? this.g.flavorWin : this.g.reason,
      themeColor: parseInt(this.def.color.slice(1), 16),
    });
  }

  _draw(t, dt) {
    const ctx = this.ctx;
    const { s, ox, oy } = this.fit;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.void;
    ctx.fillRect(0, 0, this.tex.width, this.tex.height);
    ctx.setTransform(s, 0, 0, s, ox, oy);

    ctx.save();
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 30);
    if (this.shakeAmt > 0) ctx.translate((Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt);
    this.g.draw(ctx, t);
    ctx.restore();

    this._drawHeader(ctx);
    this._drawMeter(ctx, dt);
    if (this.phase === 'ready') this._drawReady(ctx);
    this.tex.refresh();
  }

  _drawHeader(ctx) {
    const game = this.def;
    txt(ctx, game.title, W / 2, 40, { font: SERIF, size: 30, color: game.color });
    ctx.fillStyle = game.color;
    ctx.fillRect(W / 2 - 50, 60, 100, 1.5);
    txt(ctx, game.controls, W / 2, 82, { size: 15, color: C.sodium });
    txt(ctx, `Severity ${this.severity}`, 40, 40, { size: 15, color: C.star3, align: 'left' });
    txt(ctx, 'Esc to abort', W - 40, 40, { size: 15, color: C.star3, align: 'right' });
  }

  _drawMeter(ctx, dt) {
    const g = this.g;
    const mw = 440, mx = W / 2 - mw / 2, my = H - 34;
    this.drainFlash = Math.max(0, this.drainFlash - dt * 2.5);
    ctx.fillStyle = C.line2;
    ctx.fillRect(mx, my, mw, 5);
    if (this.drainFlash > 0) {
      ctx.fillStyle = `rgba(242,100,94,${0.35 * this.drainFlash})`;
      ctx.fillRect(mx - 4, my - 4, mw + 8, 13);
    }
    const m = Math.max(0, Math.min(1, g.meter));
    const mc = m > 0.66 ? C.oiii : m > 0.25 ? this.def.color : C.halpha;
    ctx.fillStyle = mc;
    ctx.fillRect(mx, my, mw * m, 5);
    // A soft light rides the tip of the bar.
    const tx = mx + mw * m;
    const tg = ctx.createRadialGradient(tx, my + 2.5, 0, tx, my + 2.5, 16);
    tg.addColorStop(0, `${mc}aa`);
    tg.addColorStop(1, `${mc}00`);
    ctx.fillStyle = tg;
    ctx.fillRect(tx - 16, my - 14, 32, 33);
    txt(ctx, g.meterLabel, mx - 14, my + 2, { size: 15, color: C.star2, align: 'right' });
    txt(ctx, `${Math.round(m * 100)}%`, mx + mw + 14, my + 2, { size: 15, color: C.star, align: 'left' });
  }

  _drawReady(ctx) {
    const game = this.def;
    const k = this.readyT / READY_S;
    const fade = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
    ctx.fillStyle = `rgba(5,6,11,${0.78 * fade})`;
    ctx.fillRect(0, 0, W, H);
    const cy = H / 2;
    txt(ctx, game.title, W / 2, cy - 60, { font: SERIF, size: 46, color: game.color, alpha: fade });
    txt(ctx, `Severity ${this.severity}`, W / 2, cy - 16, { size: 16, color: C.star3, alpha: fade });
    txt(ctx, game.controls, W / 2, cy + 26, { size: 18, color: C.sodium, alpha: fade });
    txt(ctx, game.goal, W / 2, cy + 62, { font: SERIF, size: 19, italic: true, color: C.star2, alpha: fade });
    ctx.fillStyle = `rgba(238,232,218,${0.25 * fade})`;
    ctx.fillRect(W / 2 - 80, cy + 104, 160, 1.5);
    ctx.fillStyle = game.color;
    ctx.globalAlpha = fade;
    ctx.fillRect(W / 2 - 80, cy + 104, 160 * Math.min(1, k / 0.8), 1.5);
    ctx.globalAlpha = 1;
    txt(ctx, 'Any key to start now', W / 2, cy + 128, { size: 14, color: C.star3, alpha: fade });
  }
}

// One Phaser scene class per game, so each keeps its own key (best scores,
// the dev panel) while sharing the host.
export function makeSimScene(sceneKey, game) {
  return class extends SimMiniGameScene {
    constructor() {
      super(sceneKey, game);
    }
  };
}

export default SimMiniGameScene;

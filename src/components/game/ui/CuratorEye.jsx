// src/components/game/ui/CuratorEye.jsx
//
// The Curator's Eye on screen: one canvas, one animation loop. The loop moves
// the Eye (curator/eyeMotion.js), plays the current line letter by letter
// (curator/speech.js), decides where it looks, and draws it and its beam
// (curator/eyeRender.js). It also answers being poked (a click) and being
// stared at (the pointer resting on it). The state lives in the overlay's
// "brain" (curator/director.js), so hiding the Eye behind a menu loses
// nothing: it picks up exactly where it was.
import { useEffect, useRef } from 'react';
import { stepEye, applyAct, pickWanderTarget } from '../curator/eyeMotion.js';
import { drawEye, drawBeam, edgePoint } from '../curator/eyeRender.js';
import { stepSpeech } from '../curator/speech.js';
import { applyEffects, liveBeamMark, settleMood, feel } from '../curator/director.js';
import { irisState, pokeReply } from '../curator/mind.js';
import { STARED, REMEMBERED } from '../curator/lines.js';
import { openAskMenu, narrateNow, hasCuratorFlag, setCuratorFlag, getCuratorAnswer, lineBeat, lineSpoken } from '../narrator.js';
import { playSfx } from '../audio.js';
import { tickVoice, voiceLevel, isCuratorSpeaking } from '../curator/voice.js';
import { CuratorBeam } from './CuratorBeam';
import { session, wakeUp } from './curatorSession';

const CANVAS = 260;                 // CSS px; the effects spill past the slot
const SLOT_W = 140, SLOT_H = 150;
const ANCHOR = { x: CANVAS / 2, y: CANVAS / 2 + 6 };
const POKE_WINDOW_MS = 2500;
const NO_IRIS = [0, 0, 0, 0];

const springing = (eye) => {
  for (const k in eye.vel) if (Math.abs(eye.vel[k]) > 0.01) return true;
  return false;
};

export function CuratorEye({ brain, worldRef, reduced, textRef, caretRef, onTypingDone }) {
  const canvasRef = useRef(null);
  const beamRef = useRef(null);
  const doneRef = useRef(onTypingDone);
  doneRef.current = onTypingDone;
  const pointer = useRef({ x: -1e4, y: -1e4, at: -1e9, inSlot: false, stareSince: 0, stareMood: false });
  const pokes = useRef({ n: 0, at: -1e9 });

  useEffect(() => {
    const onMove = (e) => { const p = pointer.current; p.x = e.clientX; p.y = e.clientY; p.at = performance.now(); };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = CANVAS * dpr;
    canvas.height = CANVAS * dpr;
    let raf = 0, last = performance.now(), lastDraw = -1e9, rect = null, rectAt = -1e9;
    let beamDrawn = false, shownKey = null, doneId = null;

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const eye = brain.eye, sp = brain.speech;
      const typing = !!brain.active && (sp.stage === 'anticipate' || sp.stage === 'type');
      const busy = typing || brain.beam || eye.roll >= 0 || eye.dizzy >= 0 || eye.sweep >= 0
        || eye.jolt > 0.01 || eye.squeeze > 0.01 || Math.abs(eye.stretch) > 0.01 || eye.blinkPh >= 0 || springing(eye);
      if (!busy && now - lastDraw < 33) return; // calm: 30 fps is plenty
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now; lastDraw = now;

      if (!rect || now - rectAt > 500) {
        const r = canvas.getBoundingClientRect();
        rect = { left: r.left, top: r.top };
        rectAt = now;
      }
      const world = worldRef.current;
      const marks = world?.marks || {};
      const view = { w: window.innerWidth, h: window.innerHeight };
      const local = (q) => ({ x: q.x - rect.left, y: q.y - rect.top });
      const markAt = (m) => (!m ? null : m.on ? local(m) : Number.isFinite(m.ang) ? local(edgePoint(m.ang, view)) : null);
      const p = pointer.current;

      // Where it looks: what it's showing you, what it's watching, you (if
      // you're right on it), the option you're considering, or around.
      const beamMark = liveBeamMark(brain, marks);
      const focusAt = brain.focus && eye.t < brain.focus.until ? markAt(marks[brain.focus.key]) : null;
      let target = beamMark ? markAt(beamMark) : null;
      if (!target && focusAt) target = focusAt;
      if (!target && p.inSlot) target = local(p);
      if (!target && brain.hoverOpt?.isConnected) {
        const r = brain.hoverOpt.getBoundingClientRect();
        target = local({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }
      if (!target) target = local(pickWanderTarget(eye, marks, { x: p.x, y: p.y, movedAgo: (now - p.at) / 1000 }, view));

      stepEye(eye, dt, {
        anchor: ANCHOR, view, gazeTarget: target, calm: !!beamMark || !!focusAt || p.inSlot,
        iris: world ? irisState(world).lit : NO_IRIS, reduced,
      });

      // The line, letter by letter or following George's voice (only while
      // this loop runs, so a pause freezes it mid-word).
      if (brain.active && sp.stage !== 'idle') {
        const voiced = !!brain.voiceNow;
        if (voiced) tickVoice();
        const out = stepSpeech(sp, dt, eye, { now: voiced ? brain.voiceNow() : undefined });
        if (out.effects.length) applyEffects(brain, out.effects, { marks, play: playSfx, reduced });
        // The mouth: how loud he is while he speaks, else the letter typed.
        if (voiced && isCuratorSpeaking()) eye.talkT = voiceLevel();
        else if (out.typed) eye.talkT = out.talk;
        const key = `${sp.id}:${out.shown.length}`;
        if (textRef.current && key !== shownKey) { textRef.current.textContent = out.shown; shownKey = key; }
        if (caretRef.current) caretRef.current.style.display = out.stage === 'done' ? 'none' : '';
        if (out.beat && brain.lineId != null) lineBeat(brain.lineId);
        if (out.stage === 'done' && doneId !== sp.id) {
          doneId = sp.id;
          doneRef.current?.(brain.active);
          if (brain.lineId != null) lineSpoken(brain.lineId);
        }
      }
      settleMood(brain, world);

      // Being stared at: curious after 3 s; after 6 s, once, it says so.
      if (p.inSlot) {
        const held = (now - p.stareSince) / 1000;
        if (held > 3 && !p.stareMood && !brain.active && eye.m !== 'sleepy') {
          p.stareMood = true;
          feel(brain, 'curious');
          brain.holdUntil = Math.max(brain.holdUntil, eye.t + 3);
        }
        if (held > 6 && !session.stared && !brain.active) {
          session.stared = true;
          narrateNow(getCuratorAnswer('watched') === 0 ? REMEMBERED.watched[0] : STARED);
        }
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawEye(ctx, eye, { anchor: ANCHOR, age: world?.age ?? 0.5, reduced });

      if (beamMark && brain.beam) {
        const bctx = beamRef.current?.begin();
        if (bctx) {
          drawBeam(bctx, { mark: beamMark, t0: brain.beam.t0, dur: brain.beam.dur }, eye,
            { anchor: { x: rect.left + ANCHOR.x, y: rect.top + ANCHOR.y }, view, reduced });
          beamDrawn = true;
        }
      } else if (beamDrawn) {
        beamRef.current?.clear();
        beamDrawn = false;
      }
    };
    raf = requestAnimationFrame(frame);
    const onResize = () => { rectAt = -1e9; };
    window.addEventListener('resize', onResize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); };
  }, [brain, worldRef, reduced, textRef, caretRef]);

  // A poke: it flinches and chirps; the first opens the menu, then it has
  // opinions (narrator's pokeReply). A sleepy Eye just wakes up.
  const onPoke = () => {
    const eye = brain.eye, now = performance.now(), pk = pokes.current, p = pointer.current;
    pk.n = now - pk.at < POKE_WINDOW_MS ? pk.n + 1 : 1;
    pk.at = now;
    p.stareSince = now; p.stareMood = false;
    applyAct(eye, 'flinch', { reduced });
    if (!reduced) eye.stretchV += 4.2 * 0.6;
    playSfx('curatorChirp', { up: pk.n % 2 === 1 });
    if (eye.m === 'sleepy') { wakeUp(brain, { reduced }); return; }
    const r = pokeReply(pk.n, { poked7Before: hasCuratorFlag('poked7') });
    if (r.openMenu) openAskMenu();
    if (r.line) narrateNow(r.line);
    if (r.act) { const sfx = applyAct(eye, r.act, { reduced }); if (sfx) playSfx(sfx, sfx === 'curatorChirp' ? { up: true } : undefined); }
    if (r.setFlag) setCuratorFlag(r.setFlag);
  };

  return (
    <>
      <button
        type="button"
        data-curator-eye=""
        aria-label="Talk to the Curator"
        onClick={onPoke}
        // A click must not leave it focused: Space (the ability) would poke it again.
        onMouseDown={(e) => e.preventDefault()}
        onPointerEnter={() => { const p = pointer.current; p.inSlot = true; p.stareSince = performance.now(); p.stareMood = false; }}
        onPointerLeave={() => { pointer.current.inSlot = false; }}
        className="relative shrink-0 pointer-events-auto cursor-pointer bg-transparent border-0 p-0 rounded-full"
        style={{ width: SLOT_W, height: SLOT_H }}
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{
            position: 'absolute', width: CANVAS, height: CANVAS, pointerEvents: 'none',
            left: (SLOT_W - CANVAS) / 2, top: (SLOT_H - CANVAS) / 2,
          }}
        />
      </button>
      <CuratorBeam ref={beamRef} />
    </>
  );
}

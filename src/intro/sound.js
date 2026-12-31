// src/intro/sound.js - the launch intro's score, generated with WebAudio.
//
// No files: a drone through an opening filter, a thump at the first star,
// glass notes as the light fans out, a shimmer, one bell per line as it
// ignites (E4, A4, C#5, E5), an A major pad under the name, a breath of air
// as the lines converge, and one low bell at the last light that rings on
// into the dashboard. Times follow the intro's timeline, from the call.
import { T, EMISSION } from "./timeline.js";

function impulse(ac, seconds, decay) {
  const len = Math.round(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

/**
 * Start the score now. `gain` scales the approved mix (see introGain).
 * Returns { fadeOut(seconds), stop() }, or null when there is nothing to
 * play: zero volume, no WebAudio, or no audio device.
 */
export function startIntroSound({ gain }) {
  if (!(gain > 0)) return null;
  const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  let ac;
  try {
    ac = new AC();
    const now = ac.currentTime + 0.05;
    const out = ac.createGain(); out.gain.value = 0.0001; out.connect(ac.destination);
    out.gain.setValueAtTime(0.0001, now); out.gain.exponentialRampToValueAtTime(0.75 * gain, now + 0.6);
    const verb = ac.createConvolver(); verb.buffer = impulse(ac, 4.5, 2.6);
    const wet = ac.createGain(); wet.gain.value = 0.55; verb.connect(wet); wet.connect(out);
    const dry = ac.createGain(); dry.gain.value = 0.7; dry.connect(out);
    const send = (node, amount) => { const s = ac.createGain(); s.gain.value = amount; node.connect(s); s.connect(verb); };

    const env = (g, start, attack, hold, release, level) => {
      g.gain.setValueAtTime(0, now + start);
      g.gain.linearRampToValueAtTime(level, now + start + attack);
      g.gain.setValueAtTime(level, now + start + attack + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + attack + hold + release);
    };
    const osc = (type, freq, start, stop, detune = 0) => {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
      o.start(now + start); o.stop(now + stop); return o;
    };

    // The drone: A1 and E2 through a low-pass that opens with the light.
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(90, now); lp.frequency.exponentialRampToValueAtTime(1100, now + 4.2);
    lp.frequency.exponentialRampToValueAtTime(420, now + 9.5);
    const dg = ac.createGain(); dg.gain.value = 0; lp.connect(dg); dg.connect(dry); send(dg, 0.5);
    env(dg, 0.3, 2.6, 4.6, 3.0, 0.16);
    for (const [f, d] of [[55, -6], [55, 6], [82.41, 0], [110, -3]]) osc("sawtooth", f, 0.3, 11, d).connect(lp);

    // The first star: one deep, soft thump, felt more than heard.
    const th = ac.createGain(); th.gain.value = 0; th.connect(dry); send(th, 0.6);
    const thAt = T.flare[0] + 0.15;
    th.gain.setValueAtTime(0, now + thAt);
    th.gain.linearRampToValueAtTime(0.32, now + thAt + 0.02);
    th.gain.exponentialRampToValueAtTime(0.0001, now + thAt + 1.6);
    const tho = osc("sine", 92, thAt, thAt + 1.7);
    tho.frequency.setValueAtTime(92, now + thAt); tho.frequency.exponentialRampToValueAtTime(38, now + thAt + 0.7);
    tho.connect(th);

    // The colours fanning out: a quiet run of glass notes, low to high.
    [880, 987.77, 1108.73, 1318.51, 1479.98, 1760, 2217.46].forEach((f, i) => {
      const at = T.disperse[0] + 0.15 + i * 0.13;
      const gg = ac.createGain(); gg.gain.value = 0; gg.connect(dry); send(gg, 1.8);
      gg.gain.setValueAtTime(0, now + at);
      gg.gain.linearRampToValueAtTime(0.022 * (1 - i * 0.07), now + at + 0.004);
      gg.gain.exponentialRampToValueAtTime(0.0001, now + at + 2.2);
      for (const [m, a] of [[1, 1], [2.76, 0.18]]) {
        const o = osc("sine", f * m, at, at + 2.3); const pg = ac.createGain(); pg.gain.value = a;
        o.connect(pg); pg.connect(gg);
      }
    });

    // The shimmer as the light disperses: high, quiet, mostly room.
    const sh = ac.createGain(); sh.gain.value = 0; sh.connect(dry); send(sh, 1.6);
    env(sh, 2.0, 1.2, 1.4, 2.6, 0.025);
    for (const f of [1760, 2637, 3520]) {
      const o = osc("sine", f, 2.0, 8.5);
      const trem = ac.createGain(); trem.gain.value = 0.5;
      const lfo = osc("sine", 5 + Math.random() * 2, 2.0, 8.5); const lg = ac.createGain(); lg.gain.value = 0.5;
      lfo.connect(lg); lg.connect(trem.gain); o.connect(trem); trem.connect(sh);
    }

    // A bell for each line as it catches fire: E4, A4, C#5, E5.
    for (const em of EMISSION) {
      const bg = ac.createGain(); bg.gain.value = 0; bg.connect(dry); send(bg, 1.1);
      bg.gain.setValueAtTime(0, now + em.at);
      bg.gain.linearRampToValueAtTime(0.09, now + em.at + 0.006);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + em.at + 3.4);
      for (const [m, a] of [[1, 1], [2.0, 0.35], [3.01, 0.12], [4.2, 0.05]]) {
        const o = osc("sine", em.note * m, em.at, em.at + 3.5); const pg = ac.createGain(); pg.gain.value = a;
        o.connect(pg); pg.connect(bg);
      }
    }

    // The name: a low swell and an A major chord that resolves under it.
    const pad = ac.createGain(); pad.gain.value = 0; pad.connect(dry); send(pad, 0.9);
    env(pad, T.title[0], 1.4, 2.4, 3.0, 0.05);
    for (const f of [110, 220, 277.18, 329.63, 440]) {
      const pl = ac.createBiquadFilter(); pl.type = "lowpass"; pl.frequency.value = 1400;
      osc("triangle", f, T.title[0], 12, -4).connect(pl); osc("triangle", f, T.title[0], 12, 4).connect(pl);
      pl.connect(pad);
    }
    const sub = ac.createGain(); sub.gain.value = 0; sub.connect(dry);
    env(sub, T.title[0], 0.9, 1.2, 2.5, 0.12);
    osc("sine", 55, T.title[0], 9.5).connect(sub);

    // The lines closing in: a breath of air that rises, cut short where they meet.
    const meetAt = T.converge[1];
    const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noise = ac.createBufferSource(); noise.buffer = nb;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(300, now + T.converge[0]);
    bp.frequency.exponentialRampToValueAtTime(2600, now + meetAt);
    const ng = ac.createGain(); ng.gain.value = 0;
    ng.gain.setValueAtTime(0.0001, now + T.converge[0]);
    ng.gain.exponentialRampToValueAtTime(0.06, now + meetAt - 0.02);
    ng.gain.linearRampToValueAtTime(0, now + meetAt + 0.05);
    noise.connect(bp); bp.connect(ng); ng.connect(dry); send(ng, 0.8);
    noise.start(now + T.converge[0]); noise.stop(now + meetAt + 0.2);

    // The last light: one low bell, A3 with its fifth, ringing on into the room.
    const lb = ac.createGain(); lb.gain.value = 0; lb.connect(dry); send(lb, 1.4);
    lb.gain.setValueAtTime(0, now + meetAt);
    lb.gain.linearRampToValueAtTime(0.11, now + meetAt + 0.008);
    lb.gain.exponentialRampToValueAtTime(0.0001, now + meetAt + 5);
    for (const [f, a] of [[220, 1], [330, 0.3], [440, 0.25], [662, 0.08], [924, 0.04]]) {
      const o = osc("sine", f, meetAt, meetAt + 5.2); const pg = ac.createGain(); pg.gain.value = a;
      o.connect(pg); pg.connect(lb);
    }
    const ls = ac.createGain(); ls.gain.value = 0; ls.connect(dry);
    env(ls, meetAt, 0.02, 0.2, 2.2, 0.1);
    osc("sine", 55, meetAt, meetAt + 3).connect(ls);

    let closed = false;
    const fadeOut = (seconds) => {
      if (closed) return;
      closed = true;
      const at = ac.currentTime;
      out.gain.cancelScheduledValues(at);
      out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), at);
      out.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      setTimeout(() => { ac.close().catch(() => {}); }, seconds * 1000 + 300);
    };
    return { fadeOut, stop: () => fadeOut(0.1) };
  } catch {
    try { ac?.close(); } catch { /* already gone */ }
    return null;
  }
}

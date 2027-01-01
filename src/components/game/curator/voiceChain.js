/**
 * The Curator's "Void" treatment, copied from the audition the owner picked:
 * a shaped voice, three wandering chorus taps, a long synthetic hall and a
 * tuned comb that hums under it like a hull. Moods lean on the mix.
 */

export const SHAPE = {
  highpass: 85,
  chest: { freq: 220, q: 0.8, gain: 2.5 },
  presence: { freq: 3200, q: 0.9, gain: 2 },
  air: { freq: 9000, gain: 4 },
};
/** [base delay s, LFO Hz, pan] per tap. */
export const CHORUS_TAPS = [[0.017, 0.21, -0.8], [0.024, 0.33, 0.8], [0.031, 0.27, 0]];
export const CHORUS_MOD = 0.0035;
export const VERB = { predelay: 0.035, seconds: 4.2, decay: 2.6 };
export const COMB = { delay: 1 / 98, feedback: 0.72, lowpass: 1400 };
export const VOID = { dry: 0.92, chorus: 0.34, wet: 0.5, comb: 0.11 };
// A mood leans on the treatment: grief echoes longer, a warning comes forward.
export const MOOD_FX = {
  warning: { dry: 1.12, wet: 0.65, comb: 1.6 },
  wistful: { wet: 1.3 },
  awe: { wet: 1.35, chorus: 1.2 },
  fond: { wet: 1.1 },
  laughing: { chorus: 1.2 },
};
export const COMPRESSOR = { threshold: -18, ratio: 3, attack: 0.005, release: 0.2 };
export const OUTPUT_GAIN = 1.1;
const GLIDE = 0.25;

/** The bus gains for a mood: the Void mix, leaned by MOOD_FX. */
export function moodGains(mood) {
  const m = MOOD_FX[mood] || {};
  return {
    dry: VOID.dry * (m.dry ?? 1),
    chorus: VOID.chorus * (m.chorus ?? 1),
    wet: VOID.wet * (m.wet ?? 1),
    comb: VOID.comb * (m.comb ?? 1),
  };
}

function impulse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // Sparse early reflections, then a dense, darkening tail.
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < ctx.sampleRate * 0.02 ? 0.3 : 1);
    }
  }
  return ir;
}

function biquad(ctx, type, freq, q, gain) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  if (q != null) f.Q.value = q;
  if (gain != null) f.gain.value = gain;
  return f;
}

/**
 * Builds the chain into `out`. Sources connect to `input`; `analyser` taps the
 * voice before any effect, for the Eye's mouth.
 */
export function buildVoiceChain(ctx, out) {
  const input = ctx.createGain();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  input.connect(analyser);

  const hp = biquad(ctx, "highpass", SHAPE.highpass);
  const chest = biquad(ctx, "peaking", SHAPE.chest.freq, SHAPE.chest.q, SHAPE.chest.gain);
  const pres = biquad(ctx, "peaking", SHAPE.presence.freq, SHAPE.presence.q, SHAPE.presence.gain);
  const air = biquad(ctx, "highshelf", SHAPE.air.freq, null, SHAPE.air.gain);
  input.connect(hp); hp.connect(chest); chest.connect(pres); pres.connect(air);
  const shaped = air;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = COMPRESSOR.threshold;
  comp.ratio.value = COMPRESSOR.ratio;
  comp.attack.value = COMPRESSOR.attack;
  comp.release.value = COMPRESSOR.release;
  const gain = ctx.createGain();
  gain.gain.value = OUTPUT_GAIN;
  comp.connect(gain); gain.connect(out);

  const g = VOID;
  const dry = ctx.createGain(); dry.gain.value = g.dry;
  shaped.connect(dry); dry.connect(comp);

  const chorus = ctx.createGain(); chorus.gain.value = g.chorus;
  chorus.connect(comp);
  for (const [base, f, pan] of CHORUS_TAPS) {
    const d = ctx.createDelay(0.1); d.delayTime.value = base;
    const lfo = ctx.createOscillator(); lfo.frequency.value = f;
    const depth = ctx.createGain(); depth.gain.value = CHORUS_MOD;
    lfo.connect(depth); depth.connect(d.delayTime); lfo.start();
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    shaped.connect(d); d.connect(p); p.connect(chorus);
  }

  const wet = ctx.createGain(); wet.gain.value = g.wet;
  const pre = ctx.createDelay(0.2); pre.delayTime.value = VERB.predelay;
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, VERB.seconds, VERB.decay);
  shaped.connect(pre); pre.connect(verb); verb.connect(wet); wet.connect(comp);

  const comb = ctx.createGain(); comb.gain.value = g.comb;
  const cd = ctx.createDelay(0.05); cd.delayTime.value = COMB.delay;
  const fb = ctx.createGain(); fb.gain.value = COMB.feedback;
  const lp = biquad(ctx, "lowpass", COMB.lowpass);
  shaped.connect(cd); cd.connect(lp); lp.connect(fb); fb.connect(cd); lp.connect(comb);
  comb.connect(comp);

  const buses = { dry, chorus, wet, comb };
  return {
    input,
    analyser,
    setMood(mood) {
      const t = ctx.currentTime;
      const to = moodGains(mood);
      for (const k of Object.keys(buses)) buses[k].gain.setTargetAtTime(to[k], t, GLIDE);
    },
  };
}

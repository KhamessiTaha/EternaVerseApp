// scripts/voice/bake.mjs  (npm run bake:voice)
//
// Renders George's voice for every fixed chunk the Curator can say
// (src/components/game/curator/voiceCatalog.js) into public/voice/<key>.ogg,
// and writes public/voice/manifest.json { key: seconds }. Resumable: keys
// already in the manifest with their file on disk are skipped, and the
// manifest is saved as it goes. Files whose keys left the catalog are deleted.
//
// Dev-only. The model (kokoro-js) lives in this folder's own package so the
// app's lockfile and CI never pull it:  npm install --prefix scripts/voice

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { KokoroTTS } from "kokoro-js";
import { catalogChunks } from "../../src/components/game/curator/voiceCatalog.js";
import { VOICE_ID, VOICE_DEPTH, rateFor, spellsOut } from "../../src/components/game/curator/spoken.js";
import { muxOggOpus } from "./ogg.mjs";
import { launchEncoder } from "./chrome.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "../../public/voice");
const MANIFEST = join(OUT, "manifest.json");
const RATE = 24000;
const SILENCE = 0.004;
const KEEP_BEFORE = Math.round(RATE * 0.01);
const KEEP_AFTER = Math.round(RATE * 0.02);
const MAX_DRIFT_S = 0.03;

const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(0);

// Every piece to render, once per key.
const todo = new Map();
for (const c of catalogChunks()) {
  if (c.dynamic || !c.key) continue;
  const piece = c.pieces[0];
  if (piece.text && spellsOut(piece.text)) throw new Error(`${c.id}: "${piece.text}" would be spelled out letter by letter`);
  if (!todo.has(c.key)) todo.set(c.key, { piece, mood: c.mood, id: c.id });
}

mkdirSync(OUT, { recursive: true });
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
const save = () => {
  const sorted = Object.fromEntries(Object.keys(manifest).sort().map((k) => [k, manifest[k]]));
  writeFileSync(MANIFEST, JSON.stringify(sorted, null, 0) + "\n");
};

// Stale files and entries first.
let removed = 0;
for (const k of Object.keys(manifest)) if (!todo.has(k)) { delete manifest[k]; removed++; }
for (const f of readdirSync(OUT)) {
  if (f.endsWith(".ogg") && !todo.has(f.slice(0, -4))) { unlinkSync(join(OUT, f)); removed++; }
}

const missing = [...todo.entries()].filter(([k]) => !(manifest[k] > 0 && existsSync(join(OUT, `${k}.ogg`))));
console.log(`voice bake: ${todo.size} pieces in the catalog, ${missing.length} to render, ${removed} stale removed`);

function trim(a) {
  let s = 0, e = a.length;
  while (s < e && Math.abs(a[s]) < SILENCE) s++;
  while (e > s && Math.abs(a[e - 1]) < SILENCE) e--;
  return a.slice(Math.max(0, s - KEEP_BEFORE), Math.min(a.length, e + KEEP_AFTER));
}

if (missing.length) {
  const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
  const enc = await launchEncoder();
  try {
    let done = 0;
    for (const [key, { piece, mood, id }] of missing) {
      const rate = piece.rate ?? rateFor(mood);
      const opts = { voice: VOICE_ID, speed: rate / VOICE_DEPTH };
      const out = piece.ipa
        ? await tts.generate_from_ids(tts.tokenizer(piece.ipa, { truncation: true }).input_ids, opts)
        : await tts.generate(piece.text, opts);
      const clip = trim(out.audio);
      if (!clip.length) throw new Error(`${id}: the model returned silence for ${JSON.stringify(piece)}`);
      const { packets, preSkip, samples48 } = await enc.encodeOpus(clip);
      const ogg = muxOggOpus(packets, { preSkip, inputRate: RATE, endSamples: samples48 });
      const seconds = clip.length / RATE;
      const decoded = await enc.decodedDuration(ogg);
      if (Math.abs(decoded - seconds) > MAX_DRIFT_S) throw new Error(`${id}: decoded ${decoded.toFixed(3)} s, rendered ${seconds.toFixed(3)} s`);
      writeFileSync(join(OUT, `${key}.ogg`), ogg);
      manifest[key] = Math.round(seconds * 10000) / 10000;
      done++;
      if (done % 25 === 0 || done === missing.length) {
        save();
        const per = (Date.now() - t0) / 1000 / done;
        console.log(`${done}/${missing.length}  ${secs()} s  ~${Math.round(per * (missing.length - done) / 60)} min left`);
      }
    }
  } finally {
    enc.close();
  }
}

save();
const files = readdirSync(OUT).filter((f) => f.endsWith(".ogg"));
const bytes = files.reduce((s, f) => s + statSync(join(OUT, f)).size, 0);
const audioS = Object.values(manifest).reduce((s, v) => s + v, 0);
console.log(`voice bake done: ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB, ${(audioS / 60).toFixed(1)} min of audio, ${secs()} s`);
process.exit(0);

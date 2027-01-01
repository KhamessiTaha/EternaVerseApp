// scripts/voice/chrome.mjs
//
// Opus encoding through headless Chrome's WebCodecs: no encoder executable
// is needed (this machine blocks unsigned ones). One Chrome, one page, driven
// over the DevTools protocol; the page resamples 24 kHz PCM to 48 kHz, hands
// it to AudioEncoder, and can decode a finished .ogg back to check its length.

import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Installed in the page once.
const PAGE_CODE = `
window.__b64ToBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
window.__bytesToB64 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
window.__encode = async (b64) => {
  const f32 = new Float32Array(window.__b64ToBytes(b64).buffer);
  const off = new OfflineAudioContext(1, Math.ceil(f32.length * 2), 48000);
  const buf = off.createBuffer(1, f32.length, 24000);
  buf.copyToChannel(f32, 0);
  const src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const packets = [];
  let description = null;
  let failure = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); packets.push(window.__bytesToB64(b));
      if (meta?.decoderConfig?.description) description = new Uint8Array(meta.decoderConfig.description);
    },
    error: (e) => { failure = String(e); },
  });
  enc.configure({ codec: "opus", sampleRate: 48000, numberOfChannels: 1, bitrate: 32000 });
  enc.encode(new AudioData({ format: "f32", sampleRate: 48000, numberOfFrames: pcm.length, numberOfChannels: 1, timestamp: 0, data: pcm }));
  await enc.flush();
  enc.close();
  if (failure) throw new Error(failure);
  const head = description && String.fromCharCode(...description.slice(0, 8)) === "OpusHead";
  const preSkip = head ? description[10] | (description[11] << 8) : 312;
  return JSON.stringify({ packets, preSkip, samples48: pcm.length });
};
window.__duration = async (b64) => {
  const ctx = new OfflineAudioContext(1, 1, 48000);
  const audio = await ctx.decodeAudioData(window.__b64ToBytes(b64).buffer);
  return audio.duration;
};
"ready"`;

/** Start Chrome; returns { encodeOpus, decodedDuration, close }. */
export async function launchEncoder() {
  // WebCodecs needs a secure context: a page from 127.0.0.1 is one, about:blank isn't.
  const server = createServer((req, res) => { res.writeHead(200, { "content-type": "text/html" }); res.end("<!doctype html><title>voice bake</title>"); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const pageUrl = `http://127.0.0.1:${server.address().port}/`;
  const profile = mkdtempSync(join(tmpdir(), "ev-voice-chrome-"));
  const port = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
  const close = () => {
    try { proc.kill(); } catch { /* gone */ }
    server.close();
    setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch { /* locked */ } }, 500);
  };
  try {
    let target = null;
    for (let i = 0; i < 40 && !target; i++) {
      await wait(500);
      try { target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json(); } catch { /* starting */ }
    }
    if (!target) throw new Error(`Chrome did not start (${CHROME}); set CHROME_PATH`);
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener("open", r, { once: true }); ws.addEventListener("error", j, { once: true }); });
    let id = 0;
    const pending = new Map();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    });
    const call = (method, params = {}) => new Promise((res) => {
      const my = ++id;
      pending.set(my, res);
      ws.send(JSON.stringify({ id: my, method, params }));
    });
    const js = async (expression) => {
      const m = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || m.result.exceptionDetails.text);
      return m.result?.result?.value;
    };
    await call("Page.enable");
    await call("Page.navigate", { url: pageUrl });
    for (let i = 0; i < 40 && (await js("document.readyState")) !== "complete"; i++) await wait(100);
    if ((await js(PAGE_CODE)) !== "ready") throw new Error("the encoder page did not load");
    if (!(await js("typeof AudioEncoder === 'function' && isSecureContext"))) throw new Error("WebCodecs AudioEncoder is unavailable in this Chrome");

    return {
      /** @param {Float32Array} pcm24k @returns {Promise<{ packets: Uint8Array[], preSkip: number, samples48: number }>} */
      async encodeOpus(pcm24k) {
        const b64 = Buffer.from(pcm24k.buffer, pcm24k.byteOffset, pcm24k.byteLength).toString("base64");
        const out = JSON.parse(await js(`window.__encode(${JSON.stringify(b64)})`));
        return { packets: out.packets.map((p) => new Uint8Array(Buffer.from(p, "base64"))), preSkip: out.preSkip, samples48: out.samples48 };
      },
      /** Decode an .ogg in the page; its length in seconds. */
      async decodedDuration(bytes) {
        return js(`window.__duration(${JSON.stringify(Buffer.from(bytes).toString("base64"))})`);
      },
      close() { try { ws.close(); } catch { /* closed */ } close(); },
    };
  } catch (err) {
    close();
    throw err;
  }
}

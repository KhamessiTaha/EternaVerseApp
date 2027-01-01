// Ogg Opus muxing (RFC 7845): run with node --test scripts/voice/ogg.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { muxOggOpus, oggCrc } from "./ogg.mjs";

// Split a stream into pages: [{ start, length, headerType, granule, segments }].
function pages(buf) {
  const out = [];
  let at = 0;
  while (at < buf.length) {
    assert.equal(String.fromCharCode(...buf.slice(at, at + 4)), "OggS", `page at ${at}`);
    const nSeg = buf[at + 26];
    const lacing = buf.slice(at + 27, at + 27 + nSeg);
    const body = lacing.reduce((a, b) => a + b, 0);
    const length = 27 + nSeg + body;
    const view = new DataView(buf.buffer, buf.byteOffset + at, length);
    out.push({
      start: at, length, headerType: buf[at + 5],
      granule: view.getBigInt64(6, true), crc: view.getUint32(22, true),
      body: buf.slice(at + 27 + nSeg, at + length),
    });
    at += length;
  }
  return out;
}

const packets = [new Uint8Array([0xfc, 1, 2]), new Uint8Array([0xfc, 3])];

test("an Ogg Opus stream has OpusHead, OpusTags and valid page CRCs", () => {
  const out = muxOggOpus(packets, { preSkip: 312, inputRate: 24000 });
  assert.equal(String.fromCharCode(...out.slice(0, 4)), "OggS");
  const ps = pages(out);
  assert.ok(ps.length >= 3);
  assert.equal(String.fromCharCode(...ps[0].body.slice(0, 8)), "OpusHead");
  assert.equal(ps[0].body[8], 1);                                   // version
  assert.equal(ps[0].body[9], 1);                                   // mono
  assert.equal(ps[0].body[10] | (ps[0].body[11] << 8), 312);        // pre-skip
  assert.equal(new DataView(ps[0].body.buffer, ps[0].body.byteOffset).getUint32(12, true), 24000);
  assert.equal(ps[0].headerType & 2, 2);                            // beginning of stream
  assert.equal(String.fromCharCode(...ps[1].body.slice(0, 8)), "OpusTags");
  for (const p of ps) {
    const copy = out.slice(p.start, p.start + p.length);
    copy.fill(0, 22, 26);
    assert.equal(oggCrc(copy), p.crc);
  }
});

test("granules count 48 kHz samples and the last page ends the stream", () => {
  // 0xfc: config 31 (CELT FB 20 ms), code 0 - one 20 ms frame = 960 samples.
  const out = muxOggOpus(packets, { preSkip: 312, inputRate: 24000 });
  const ps = pages(out);
  const last = ps[ps.length - 1];
  assert.equal(last.granule, 1920n);
  assert.equal(last.headerType & 4, 4);
});

test("the CRC is the Ogg one", () => {
  assert.equal(oggCrc(new Uint8Array(0)), 0);
  assert.equal(oggCrc(new TextEncoder().encode("123456789")), 0x89a1897f);
});

test("the last granule marks the real end, so the padding is trimmed", () => {
  const out = muxOggOpus(packets, { preSkip: 312, inputRate: 24000, endSamples: 1500 });
  const ps = pages(out);
  assert.equal(ps[ps.length - 1].granule, 1812n);
});
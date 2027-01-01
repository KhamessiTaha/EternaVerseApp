// scripts/voice/ogg.mjs
//
// A small Ogg muxer for Opus packets (RFC 7845), so the bake can write .ogg
// files from WebCodecs' raw Opus output without an encoder executable.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

/** Ogg's CRC-32: polynomial 0x04C11DB7, not reflected, initial value 0. */
export function oggCrc(bytes) {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
  return crc >>> 0;
}

// Samples at 48 kHz in one Opus packet, from its TOC byte (RFC 6716 §3.1).
export function packetSamples(packet) {
  const toc = packet[0];
  const config = toc >> 3;
  let frameMs;
  if (config < 12) frameMs = [10, 20, 40, 60][config & 3];
  else if (config < 16) frameMs = [10, 20][config & 1];
  else frameMs = [2.5, 5, 10, 20][config & 3];
  const code = toc & 3;
  const frames = code === 0 ? 1 : code === 3 ? (packet[1] & 0x3f) : 2;
  return Math.round(frameMs * 48) * frames;
}

function page({ headerType, granule, serial, seq, packets }) {
  const lacing = [];
  for (const p of packets) {
    let n = p.length;
    while (n >= 255) { lacing.push(255); n -= 255; }
    lacing.push(n);
  }
  const bodyLen = packets.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(27 + lacing.length + bodyLen);
  const v = new DataView(out.buffer);
  out.set([0x4f, 0x67, 0x67, 0x53], 0); // "OggS"
  out[4] = 0;
  out[5] = headerType;
  v.setBigInt64(6, BigInt(granule), true);
  v.setUint32(14, serial, true);
  v.setUint32(18, seq, true);
  out[26] = lacing.length;
  out.set(lacing, 27);
  let at = 27 + lacing.length;
  for (const p of packets) { out.set(p, at); at += p.length; }
  v.setUint32(22, oggCrc(out), true);
  return out;
}

function opusHead(preSkip, inputRate) {
  const b = new Uint8Array(19);
  const v = new DataView(b.buffer);
  b.set(new TextEncoder().encode("OpusHead"), 0);
  b[8] = 1;                          // version
  b[9] = 1;                          // channels
  v.setUint16(10, preSkip, true);
  v.setUint32(12, inputRate, true);
  v.setInt16(16, 0, true);           // output gain
  b[18] = 0;                         // channel mapping family
  return b;
}

function opusTags(vendor) {
  const enc = new TextEncoder().encode(vendor);
  const b = new Uint8Array(8 + 4 + enc.length + 4);
  const v = new DataView(b.buffer);
  b.set(new TextEncoder().encode("OpusTags"), 0);
  v.setUint32(8, enc.length, true);
  b.set(enc, 12);
  v.setUint32(12 + enc.length, 0, true); // no comments
  return b;
}

/**
 * @param {Uint8Array[]} packets raw Opus packets, in order
 * @param {{ preSkip: number, inputRate?: number, serial?: number, endSamples?: number }} opts
 *   endSamples: the real audio's length at 48 kHz; the last page's granule is
 *   set to preSkip + endSamples so decoders drop the encoder's padding.
 * @returns {Uint8Array} the .ogg file
 */
export function muxOggOpus(packets, { preSkip, inputRate = 24000, serial = 0x45564f43, endSamples }) {
  const pages = [];
  let seq = 0;
  pages.push(page({ headerType: 2, granule: 0, serial, seq: seq++, packets: [opusHead(preSkip, inputRate)] }));
  pages.push(page({ headerType: 0, granule: 0, serial, seq: seq++, packets: [opusTags("eternaverse")] }));
  // Audio: about a second per page (50 packets of 20 ms), well under 255 segments.
  let granule = 0;
  const PER_PAGE = 50;
  for (let i = 0; i < packets.length; i += PER_PAGE) {
    const group = packets.slice(i, i + PER_PAGE);
    for (const p of group) granule += packetSamples(p);
    const last = i + PER_PAGE >= packets.length;
    if (last && endSamples != null) granule = Math.min(granule, preSkip + endSamples);
    pages.push(page({ headerType: last ? 4 : 0, granule, serial, seq: seq++, packets: group }));
  }
  if (!packets.length) pages.push(page({ headerType: 4, granule: 0, serial, seq: seq++, packets: [] }));
  const total = pages.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of pages) { out.set(p, at); at += p.length; }
  return out;
}

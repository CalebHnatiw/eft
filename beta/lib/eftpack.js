// eftpack.js: fast loader for maps packed by pack_map.mjs (format "eft-pack-1").
// - every file downloads at once (no waiting for one before the next)
// - shapes are meshopt-compressed binary, gzipped; decoded here with the browser's own gzip and meshopt
// - files are saved in the visitor's browser (Cache Storage), so later visits load from their own computer
// - file names carry a content hash: a changed map gets new names, old copies are cleaned up automatically
import { MeshoptDecoder } from './meshopt_decoder.module.js';

const CACHE = 'eft-maps-v1';
let cacheP = null;
const getCache = () => (cacheP ??= ('caches' in self ? caches.open(CACHE).catch(() => null) : Promise.resolve(null)));

export async function loadManifest(base) {
  const r = await fetch(base + 'pack.json', { cache: 'no-cache' });   // small, always checked for a newer map
  if (!r.ok) throw new Error('pack.json ' + r.status);
  const m = await r.json();
  if (m.format !== 'eft-pack-1') throw new Error('unknown pack format ' + m.format);
  prune(base, m);
  return m;
}

// drop saved files of this map that the current manifest no longer uses (older versions)
async function prune(base, m) {
  const c = await getCache(); if (!c) return;
  const keep = new Set();
  if (m.terrain) keep.add(m.terrain.file);
  for (const lv of Object.values(m.levels)) { keep.add(lv.inst.file); for (const p of lv.parts) keep.add(p.file); }
  const prefix = new URL(base, location.href).href;
  for (const req of await c.keys()) {
    if (req.url.startsWith(prefix) && !keep.has(req.url.slice(prefix.length))) c.delete(req);
  }
}

// progress across every file of a load: say(text) gets "Loading map… x / y MB" (downloaded bytes, not unpacked)
export function progress(say, label = 'Loading map') {
  let got = 0, total = 0, saved = 0;
  // say's second argument is the share done, 0 to 1, for a percent bar
  const show = () => say(`${label}… ${(got / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB${saved && saved === total ? ' (saved copy)' : ''}`, total ? got / total : 0);
  return {
    expect(bytes) { total += bytes; show(); return n => { got += n; show(); }; },
    fromCache(bytes) { saved += bytes; },
  };
}

// one packed file: from the visitor's saved copy if there is one, else downloaded (and saved for next time)
export async function fetchBin(url, onBytes, prog) {
  const c = await getCache();
  let res = c ? await c.match(url).catch(() => null) : null;
  const hit = !!res;
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(url + ' ' + res.status);
    if (c) c.put(url, res.clone()).catch(() => {});
  }
  let n = 0;
  const counted = res.body.pipeThrough(new TransformStream({ transform(ch, ctl) { n += ch.byteLength; onBytes?.(ch.byteLength); ctl.enqueue(ch); } }));
  const out = await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (hit) prog?.fromCache(n);
  return out;
}

function unpack(buf) {
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'EFT1') throw new Error('not an EFT pack file');
  const hl = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  return { header, at: 8 + hl };
}

// start every download of one quality level now; returns promises the viewer awaits in order
export function startLevel(m, base, ratio, prog) {
  const lv = m.levels[ratio];
  if (!lv) throw new Error('no level ' + ratio);
  const get = f => fetchBin(base + f.file, prog.expect(f.bytes), prog);
  return { lv, inst: get(lv.inst), parts: lv.parts.map(get) };
}

export function decodeInst(buf, n) {
  const { header, at } = unpack(buf);
  return { ids: new Uint32Array(buf, at, header.n), M: new Float32Array(buf, at + header.n * 4, header.n * 12), veg: header.veg || [], lists: header.lists || {} };
}

// one shapes part -> [{g, lo, sc, nv, ni, ns, P (Uint16, stride 4), C (Uint8, stride 4), vo, I (Uint32)}]
export async function decodePart(buf) {
  await MeshoptDecoder.ready;
  const { header: h, at } = unpack(buf);
  const src = new Uint8Array(buf, at);
  const P = new Uint16Array(h.nv * 4), C = new Uint8Array(h.nv * 4);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(P.buffer), h.nv, 8, src.subarray(0, h.pl));
  MeshoptDecoder.decodeVertexBuffer(C, h.nv, 4, src.subarray(h.pl, h.pl + h.cl));
  let o = h.pl + h.cl, vo = 0;
  const geos = h.meta.map((mt, j) => {
    const [l0, l1, l2, s0, s1, s2, nv, ni, ns, il, tri] = mt;
    const I = new Uint32Array(ni);
    (tri ? MeshoptDecoder.decodeIndexBuffer : MeshoptDecoder.decodeIndexSequence)(new Uint8Array(I.buffer), ni, 4, src.subarray(o, o + il));
    const g = { g: h.g0 + j, lo: [l0, l1, l2], sc: [s0, s1, s2], nv, ni, ns, P, C, vo, I };
    o += il; vo += nv;
    return g;
  });
  return geos;
}

// let the page draw a frame between heavy steps
export const breathe = () => new Promise(r => setTimeout(r, 16));

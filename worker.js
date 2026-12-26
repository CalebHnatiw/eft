// Only runs for calebhnatiw.com/eft/desktop-app/api/*. Everything else on the site is plain files.
// mail: sends the letters our server signed. download: hands the app to people with a signed link. put: a new version, with a signed upload ticket.
const SERVER = 'https://wcloorugituisrqyuesh.supabase.co/functions/v1/raidmap';
const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), enc = new TextEncoder();
const say = (t, c) => new Response(t, { status: c, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
let key = null;
async function open(t, kind, env) { // what a signed ticket says, or null when it isn't ours, is for something else or ran out
  try { if (!key) { const r = await fetch(env.SERVER || SERVER, { method: 'POST', body: '{"do":"status"}' }); if (!r.ok) throw new Error('server ' + r.status); key = await crypto.subtle.importKey('raw', un((await r.json()).public_key), 'Ed25519', false, ['verify']); }
    const [b, s] = String(t).split('.'); if (!(await crypto.subtle.verify('Ed25519', key, un(s), enc.encode(b)))) return null; const d = JSON.parse(new TextDecoder().decode(un(b))); return d.k === kind && d.exp > Date.now() / 1000 ? d : null;
  } catch (e) { console.error(e); return null; } }
async function mail(req, env) { const d = await open(await req.text(), 'mail', env); if (!d) return say('no', 403);
  try { await env.EMAIL.send({ to: d.to, from: { email: 'raidmap@calebhnatiw.com', name: 'RaidMap 3D' }, subject: d.subject, html: d.html, text: d.text }); return say('ok', 200); } catch (e) { console.error('mail', e.code, e.message); return say(e.code || 'failed', 502); } }
const META = v => `app/${v}/meta`, PART = (v, i) => `app/${v}/${i}`, okV = v => /^\d+\.\d+\.\d+$/.test(v);
async function put(req, env, q) { const d = await open(q.get('t'), 'put', env), v = d && d.v; if (!d || !okV(v)) return say('no', 403);
  if (q.has('meta')) { const m = await req.json(); if (!(m.size > 0 && m.parts > 0 && m.part > 0 && /^[\w. -]+$/.test(m.name))) return say('bad', 400); await env.FILES.put(META(v), JSON.stringify(m)); return say('ok', 200); }
  const i = Number(q.get('part')); if (!Number.isInteger(i) || i < 0 || i > 99) return say('bad', 400); await env.FILES.put(PART(v, i), req.body); return say('ok', 200); }
async function download(req, env, q, ctx) { const d = await open(q.get('t'), 'get', env); if (!d || !okV(d.v)) return say('This download link has run out. Go back to your account page and press Download again.', 403);
  const m = await env.FILES.get(META(d.v), 'json'); if (!m) return say("This version isn't here anymore. Go back to your account page and press Download again.", 404);
  let a = 0, z = m.size - 1, part = false; const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || ''); if (r) { a = +r[1]; if (r[2]) z = Math.min(z, +r[2]); if (a > z) return new Response(null, { status: 416, headers: { 'content-range': 'bytes */' + m.size } }); part = true; }
  const h = { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${m.name}"`, 'content-length': String(z - a + 1), 'accept-ranges': 'bytes', 'cache-control': 'private, no-store', etag: `"${m.sha256}"`, ...(part ? { 'content-range': `bytes ${a}-${z}/${m.size}` } : {}) };
  if (req.method === 'HEAD') return new Response(null, { status: part ? 206 : 200, headers: h });
  const { readable, writable } = new FixedLengthStream(z - a + 1);
  ctx.waitUntil((async () => { try { for (let i = Math.floor(a / m.part); i <= Math.floor(z / m.part); i++) { const from = i * m.part, len = Math.min(m.part, m.size - from), s = Math.max(0, a - from), e = Math.min(len, z - from + 1);
      if (s === 0 && e === len) { const b = await env.FILES.get(PART(d.v, i), 'stream'); if (!b) throw new Error('part ' + i + ' is missing'); await b.pipeTo(writable, { preventClose: true }); }
      else { const b = await env.FILES.get(PART(d.v, i), 'arrayBuffer'); if (!b) throw new Error('part ' + i + ' is missing'); const w = writable.getWriter(); await w.write(new Uint8Array(b, s, e - s)); w.releaseLock(); } } await writable.close();
    } catch (e) { console.error('download', e.message); await writable.abort(e).catch(() => {}); } })());
  return new Response(readable, { status: part ? 206 : 200, headers: h }); }
export default { async fetch(req, env, ctx) { const u = new URL(req.url), p = u.pathname.replace(/^\/eft\/desktop-app\/api\//, '');
  if (p === 'mail' && req.method === 'POST') return mail(req, env); if (p === 'put' && req.method === 'PUT') return put(req, env, u.searchParams);
  if (p === 'download' && /^(GET|HEAD)$/.test(req.method)) return download(req, env, u.searchParams, ctx); return u.pathname.startsWith('/eft/desktop-app/api/') ? say('Not found', 404) : env.ASSETS.fetch(req); } };

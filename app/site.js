'use strict';
const API = 'https://wcloorugituisrqyuesh.supabase.co/functions/v1/raidmap', $ = id => document.getElementById(id);
const mem = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
let token = mem.get('raidmapSession');
async function ask(what, more) { let r; try { r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify({ do: what, ...more }) }); } catch (e) { throw new Error("Couldn't reach our server. Check your internet and try again."); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again in a minute.'), { code: r.status }); return j; }
const money = c => '$' + (c % 100 ? (c / 100).toFixed(2) : c / 100);
{ const root = document.documentElement, b = $('dark'), set = v => { root.classList.toggle('dk', v); b.textContent = v ? 'Light' : 'Dark'; b.setAttribute('aria-pressed', v); }; set(mem.get('eft3dDark') === '1'); b.onclick = () => { const v = !root.classList.contains('dk'); set(v); mem.set('eft3dDark', v ? '1' : '0'); }; }

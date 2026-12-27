// Plateline server: serves the app and stores one profile per account. No dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import https from 'node:https';

const PORT = Number(process.env.PORT ?? 80);
const DATA = process.env.DATA_DIR ?? '/data';
const PUBLIC = process.env.PUBLIC_DIR ?? path.resolve('public');
const ALLOW_SIGNUP = process.env.PLATELINE_ALLOW_SIGNUP === '1';
fs.mkdirSync(path.join(DATA, 'users'), { recursive: true });

const usersFile = path.join(DATA, 'users.json');
const readUsers = () => { try { return JSON.parse(fs.readFileSync(usersFile, 'utf8')); } catch { return {}; } };
const writeAtomic = (file, text) => { const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); };
const secretFile = path.join(DATA, 'secret');
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const SECRET = fs.readFileSync(secretFile, 'utf8').trim();

const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; manifest-src 'self'; worker-src 'self' blob:; font-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const BASE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()', 'Cross-Origin-Resource-Policy': 'same-origin' };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.ico': 'image/x-icon' };

const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const sign = (user) => { const exp = Date.now() + 90 * 864e5; const body = `${Buffer.from(user).toString('base64url')}.${exp}`; return `${body}.${crypto.createHmac('sha256', SECRET).update(body).digest('base64url')}`; };
function verify(token) {
  const [u, exp, sig] = String(token ?? '').split('.');
  if (!u || !exp || !sig) return null;
  const want = crypto.createHmac('sha256', SECRET).update(`${u}.${exp}`).digest('base64url');
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  return Number(exp) > Date.now() ? Buffer.from(u, 'base64url').toString() : null;
}
const fileFor = (user) => path.join(DATA, 'users', `${crypto.createHash('sha256').update(user).digest('hex')}.json`);

/** Before the first write of a day, keep yesterday's copy. The last 14 are kept, in DATA/backups. */
const BACKUPS = path.join(DATA, 'backups');
function backup(file) {
  try {
    if (!fs.existsSync(file)) return;
    fs.mkdirSync(BACKUPS, { recursive: true });
    const stem = path.basename(file, '.json');
    const today = path.join(BACKUPS, `${stem}.${new Date().toISOString().slice(0, 10)}.json`);
    if (fs.existsSync(today)) return;
    fs.copyFileSync(file, today);
    for (const old of fs.readdirSync(BACKUPS).filter((n) => n.startsWith(`${stem}.`)).sort().slice(0, -14)) fs.unlinkSync(path.join(BACKUPS, old));
  } catch (e) { console.error('backup failed', e.message); }
}


// ---- passkeys (WebAuthn), verified with node:crypto only ----
const b64u = (b) => Buffer.from(b).toString('base64url');
const mkChallenge = () => { const body = `${crypto.randomBytes(24).toString('base64url')}.${Date.now() + 5 * 60e3}`; return `${body}.${crypto.createHmac('sha256', SECRET).update(`pk${body}`).digest('base64url')}`; };
const okChallenge = (c) => { const [n, exp, sig] = String(c ?? '').split('.'); if (!n || !exp || !sig) return false; const want = crypto.createHmac('sha256', SECRET).update(`pk${n}.${exp}`).digest('base64url'); return sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want)) && Number(exp) > Date.now(); };
const hostOf = (req) => String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim();
const rpIdOf = (req) => hostOf(req).replace(/:\d+$/, '');
function checkClient(req, clientDataB64, type) {
  const cd = JSON.parse(Buffer.from(clientDataB64, 'base64url').toString('utf8'));
  const host = hostOf(req);
  const origins = [`https://${host}`, ...(rpIdOf(req) === 'localhost' ? [`http://${host}`] : [])];
  return cd.type === type && okChallenge(Buffer.from(String(cd.challenge), 'base64url').toString()) && origins.includes(cd.origin);
}

const fails = new Map(); // ip -> [timestamps]
setInterval(() => { for (const [k, v] of fails) if (!v.some((t) => Date.now() - t < 15 * 60e3)) fails.delete(k); }, 10 * 60e3).unref();
const tooMany = (ip) => (fails.get(ip) ?? []).filter((t) => Date.now() - t < 15 * 60e3).length >= 10;
const fail = (ip) => fails.set(ip, [...(fails.get(ip) ?? []).filter((t) => Date.now() - t < 15 * 60e3), Date.now()]);

function body(req, limit) {
  return new Promise((resolve, reject) => {
    let n = 0; const parts = [];
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('too large')); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}
const json = (res, code, obj) => { res.writeHead(code, { ...BASE, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

async function api(req, res, url) {
  // Only Cloudflare's own header is trusted for the client address; X-Forwarded-For can be forged by anyone who reaches the port.
  const ip = String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress).trim();
  if (url.pathname === '/api/auth' && req.method === 'POST') {
    if (tooMany(ip)) return json(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
    let d; try { d = JSON.parse(await body(req, 4096)); } catch { return json(res, 400, { error: 'Bad request' }); }
    const name = String(d.username ?? '').trim().toLowerCase();
    const pw = String(d.password ?? '');
    if (!/^[a-z0-9._-]{2,32}$/.test(name)) return json(res, 400, { error: 'Username: 2 to 32 letters, numbers, . _ -' });
    const users = readUsers();
    if (d.create) {
      if (users[name]) return json(res, 409, { error: 'That username is taken' });
      if (Object.keys(users).length > 0 && !ALLOW_SIGNUP) return json(res, 403, { error: 'Sign-up is closed. Sign in with your account.' });
      if (pw.length < 8) return json(res, 400, { error: 'Password: at least 8 characters' });
      const salt = crypto.randomBytes(16).toString('hex');
      users[name] = { salt, hash: hash(pw, salt) };
      writeAtomic(usersFile, JSON.stringify(users));
      return json(res, 200, { token: sign(name), username: name });
    }
    const u = users[name];
    const ok = u && crypto.timingSafeEqual(Buffer.from(hash(pw, u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
    if (!ok) { fail(ip); return json(res, 401, { error: 'Wrong username or password' }); }
    return json(res, 200, { token: sign(name), username: name });
  }

  if (url.pathname.startsWith('/api/pk/') && req.method === 'POST') {
    let d; try { d = JSON.parse(await body(req, 16384)); } catch { return json(res, 400, { error: 'Bad request' }); }
    const authed = verify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
    if (url.pathname === '/api/pk/reg-options') {
      if (!authed) return json(res, 401, { error: 'Sign in again' });
      const mine = readUsers()[authed]?.passkeys ?? [];
      return json(res, 200, { challenge: mkChallenge(), rpId: rpIdOf(req), user: { id: b64u(authed), name: authed }, exclude: mine.map((k) => k.id) });
    }
    if (url.pathname === '/api/pk/reg-verify') {
      if (!authed) return json(res, 401, { error: 'Sign in again' });
      try {
        if (!checkClient(req, d.clientDataJSON, 'webauthn.create')) throw new Error('origin');
        const key = crypto.createPublicKey({ key: Buffer.from(d.publicKey, 'base64url'), format: 'der', type: 'spki' });
        if (!['ec', 'rsa'].includes(key.asymmetricKeyType)) throw new Error('key');
        const users = readUsers();
        (users[authed].passkeys ??= []).push({ id: d.id, publicKey: d.publicKey, name: String(d.label ?? 'Passkey').slice(0, 40), added: Date.now() });
        writeAtomic(usersFile, JSON.stringify(users));
        return json(res, 200, { ok: true });
      } catch { return json(res, 400, { error: 'Could not add that passkey. Use the https address.' }); }
    }
    if (url.pathname === '/api/pk/login-options') return json(res, 200, { challenge: mkChallenge(), rpId: rpIdOf(req) });
    if (url.pathname === '/api/pk/login') {
      if (tooMany(ip)) return json(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
      try {
        const users = readUsers();
        const name = Object.keys(users).find((n) => (users[n].passkeys ?? []).some((k) => k.id === d.id));
        if (!name) throw new Error('unknown');
        const cred = users[name].passkeys.find((k) => k.id === d.id);
        if (!checkClient(req, d.clientDataJSON, 'webauthn.get')) throw new Error('client');
        const ad = Buffer.from(d.authenticatorData, 'base64url');
        if (!ad.subarray(0, 32).equals(crypto.createHash('sha256').update(rpIdOf(req)).digest()) || !(ad[32] & 1) || !(ad[32] & 4)) throw new Error('rp');
        const signed = Buffer.concat([ad, crypto.createHash('sha256').update(Buffer.from(d.clientDataJSON, 'base64url')).digest()]);
        const key = crypto.createPublicKey({ key: Buffer.from(cred.publicKey, 'base64url'), format: 'der', type: 'spki' });
        if (!crypto.verify('sha256', signed, key, Buffer.from(d.signature, 'base64url'))) throw new Error('sig');
        return json(res, 200, { token: sign(name), username: name });
      } catch { fail(ip); return json(res, 401, { error: 'Passkey sign-in failed' }); }
    }
  }
  // Routines the owner keeps on their own server (DATA/routines.json), for signed-in users only: never in the app itself.
  if (url.pathname === '/api/routines' && req.method === 'GET') {
    if (!verify((req.headers.authorization ?? '').replace(/^Bearer /, ''))) return json(res, 401, { error: 'Sign in again' });
    try { return json(res, 200, JSON.parse(fs.readFileSync(path.join(DATA, 'routines.json'), 'utf8'))); }
    catch { return json(res, 200, null); }
  }
  if (url.pathname === '/api/data') {
    const user = verify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
    if (!user) return json(res, 401, { error: 'Sign in again' });
    const f = fileFor(user);
    if (req.method === 'GET') { let txt = 'null'; try { txt = fs.readFileSync(f, 'utf8'); } catch { /* no data yet */ } res.writeHead(200, { ...BASE, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(txt); }
    if (req.method === 'PUT') {
      let d; try { d = JSON.parse(await body(req, 2e6)); } catch { return json(res, 400, { error: 'Bad data' }); }
      if (typeof d?.at !== 'number' || typeof d?.profile !== 'object') return json(res, 400, { error: 'Bad data' });
      backup(f);
      writeAtomic(f, JSON.stringify({ at: d.at, profile: d.profile }));
      return json(res, 200, { ok: true });
    }
  }
  return json(res, 404, { error: 'Not found' });
}

// Exercise photos for the guide: fetched from GitHub the first time they are opened, then kept in DATA/media.
// Only these two fixed URL shapes are ever requested, so this cannot be used as a general proxy.
const MEDIA = [
  { re: /^\/media\/f\/([A-Za-z0-9_()-]{1,80})\/([01])\.jpg$/, from: (m) => `/yuhonas/free-exercise-db/main/exercises/${m[1]}/${m[2]}.jpg`, type: 'image/jpeg', name: (m) => `f_${m[1]}_${m[2]}.jpg` },
  { re: /^\/media\/h\/([A-Za-z0-9_-]{1,40})\.gif$/, from: (m) => `/hasaneyldrm/exercises-dataset/main/videos/${m[1]}.gif`, type: 'image/gif', name: (m) => `h_${m[1]}.gif` },
];
const mediaDir = path.join(DATA, 'media');
function fetchRaw(p) {
  return new Promise((resolve, reject) => {
    const r = https.get({ host: 'raw.githubusercontent.com', path: p, timeout: 15000, headers: { 'User-Agent': 'plateline' } }, (up) => {
      if (up.statusCode !== 200) { up.resume(); return reject(new Error(String(up.statusCode))); }
      const chunks = []; let n = 0;
      up.on('data', (c) => { n += c.length; if (n > 3e6) { r.destroy(); reject(new Error('big')); } else chunks.push(c); });
      up.on('end', () => resolve(Buffer.concat(chunks)));
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', reject);
  });
}
async function media(req, res, pathname) {
  for (const d of MEDIA) {
    const m = pathname.match(d.re);
    if (!m) continue;
    const file = path.join(mediaDir, d.name(m));
    let buf;
    try { buf = fs.readFileSync(file); } catch {
      try {
        buf = await fetchRaw(d.from(m));
        fs.mkdirSync(mediaDir, { recursive: true });
        writeAtomic(file, buf);
      } catch { res.writeHead(404, BASE); return res.end(); }
    }
    res.writeHead(200, { ...BASE, 'Content-Type': d.type, 'Cache-Control': 'public, max-age=2592000, immutable' });
    return res.end(req.method === 'HEAD' ? undefined : buf);
  }
  res.writeHead(404, BASE); return res.end();
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (req.headers['x-forwarded-proto'] === 'https') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    if (url.pathname.startsWith('/media/')) return await media(req, res, url.pathname);
    let rel = decodeURIComponent(url.pathname);
    let file = path.join(PUBLIC, rel);
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
    const ext = path.extname(file);
    const headers = { ...BASE, 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': ['.html', '.webmanifest'].includes(ext) || file.endsWith('sw.js') ? 'no-cache' : file.startsWith(path.join(PUBLIC, 'assets') + path.sep) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400' };
    if (ext === '.html') headers['Content-Security-Policy'] = CSP;
    if (file.endsWith('sw.js')) headers['Content-Security-Policy'] = "default-src 'none'; connect-src 'self'";
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(file));
  } catch (e) { if (!res.headersSent) json(res, 500, { error: 'Server error' }); else res.end(); }
}).listen(PORT, () => console.log(`Plateline on :${PORT}, data in ${DATA}`));

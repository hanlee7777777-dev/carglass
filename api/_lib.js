// 카글라스 관리자 공통: 로그인 확인, 데이터베이스 연결 (제이주현과 별도 데이터베이스)
const crypto = require('crypto');

const COOKIE = 'kg_admin';
const MAX_AGE = 60 * 60 * 24 * 30; // 30일

function signKey() { return 'kg:' + (process.env.ADMIN_PASSWORD || ''); }
function sign(v) { return crypto.createHmac('sha256', signKey()).update(v).digest('base64url'); }
function makeToken() { const exp = String(Date.now() + MAX_AGE * 1000); return exp + '.' + sign(exp); }
function okToken(t) {
  if (!t || !process.env.ADMIN_PASSWORD) return false;
  const [exp, sig] = String(t).split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = sign(exp);
  return good.length === sig.length && crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig));
}
function readCookie(req, name) {
  const m = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
}
function isAuthed(req) { return okToken(readCookie(req, COOKIE)); }
function setLogin(res) { res.setHeader('Set-Cookie', `${COOKIE}=${makeToken()}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Strict`); }
function clearLogin(res) { res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`); }
function passwordOk(p) {
  const a = Buffer.from(String(p || '')), b = Buffer.from(process.env.ADMIN_PASSWORD || '');
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

// 데이터베이스 주소는 Vercel 환경변수에서만 읽음 (코드에 쓰지 않음)
function dbUrl() {
  const e = process.env;
  if (e.DATABASE_URL) return e.DATABASE_URL;
  if (e.POSTGRES_URL) return e.POSTGRES_URL;
  const k = Object.keys(e).find(k => /DATABASE_URL$/.test(k) && !/UNPOOLED/.test(k)) || Object.keys(e).find(k => /POSTGRES_URL$/.test(k));
  return k ? e[k] : '';
}
let _sql = null;
async function db() {
  if (_sql) return _sql;
  const url = dbUrl();
  if (!url) throw new Error('데이터베이스가 연결되지 않았어요 (Vercel Storage 확인)');
  const { neon } = await import('@neondatabase/serverless');
  const s = neon(url);
  _sql = (text, params = []) => (s.query ? s.query(text, params) : s(text, params));
  return _sql;
}

let _ready = false;
async function ensureTables() {
  if (_ready) return;
  const q = await db();
  await q(`CREATE TABLE IF NOT EXISTS kg_pageviews (id BIGSERIAL PRIMARY KEY, ts TIMESTAMPTZ NOT NULL DEFAULT now(), day DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Seoul')::date, path TEXT NOT NULL, title TEXT, ref TEXT, mobile BOOLEAN, uniq BOOLEAN NOT NULL DEFAULT false, prev TEXT, vid TEXT, sid TEXT, dur_ms INTEGER)`);
  await q(`ALTER TABLE kg_pageviews ADD COLUMN IF NOT EXISTS dev TEXT`);
  await q(`ALTER TABLE kg_pageviews ADD COLUMN IF NOT EXISTS lang TEXT`);
  await q(`ALTER TABLE kg_pageviews ADD COLUMN IF NOT EXISTS country TEXT`);
  await q(`ALTER TABLE kg_pageviews ADD COLUMN IF NOT EXISTS region TEXT`);
  await q(`ALTER TABLE kg_pageviews ADD COLUMN IF NOT EXISTS city TEXT`);
  await q(`ALTER TABLE kg_pageviews ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ`);
  await q(`ALTER TABLE kg_pageviews ALTER COLUMN last_seen SET DEFAULT now()`);
  await q(`CREATE INDEX IF NOT EXISTS kg_pageviews_seen ON kg_pageviews(last_seen)`);
  await q(`CREATE INDEX IF NOT EXISTS kg_pageviews_day ON kg_pageviews(day)`);
  await q(`CREATE INDEX IF NOT EXISTS kg_pageviews_vid ON kg_pageviews(vid)`);
  await q(`CREATE TABLE IF NOT EXISTS kg_clicks (id BIGSERIAL PRIMARY KEY, ts TIMESTAMPTZ NOT NULL DEFAULT now(), day DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Seoul')::date, path TEXT, title TEXT, kind TEXT NOT NULL, sid TEXT)`);
  await q(`CREATE INDEX IF NOT EXISTS kg_clicks_day ON kg_clicks(day)`);
  // 지금 접속 중: 기기(브라우저)마다 한 줄 · 나간 시각(left_at) 기록 · 10분 지나면 지움 · IP 저장 안 함
  await q(`CREATE TABLE IF NOT EXISTS kg_live (did TEXT PRIMARY KEY, vid TEXT, path TEXT, title TEXT, lang TEXT, country TEXT, dev TEXT, last_seen TIMESTAMPTZ NOT NULL DEFAULT now(), left_at TIMESTAMPTZ)`);
  await q(`ALTER TABLE kg_live ADD COLUMN IF NOT EXISTS rv SMALLINT`);  // 0=처음, 1=전에 왔던 사람, 2=오늘 다시 온 사람
  _ready = true;
}

function noStore(res) { res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); }

module.exports = { isAuthed, setLogin, clearLogin, passwordOk, db, ensureTables, noStore };

// 카글라스 홈페이지 방문 기록(공개). IP 등 개인정보는 저장하지 않고 숫자 집계용 정보만 남김
const { db, ensureTables } = require('./_lib');

const BOT = /bot|crawl|spider|slurp|yeti|daum|bingpreview|preview|facebookexternalhit|headless|lighthouse|pingdom|monitor|inspection|mediapartners|curl|wget|python|axios|node-fetch|go-http|java\//i;
const KINDS = ['tel', 'sms', 'kakao', 'form_sms', 'form_kakao'];

function refGroup(r) {
  if (!r) return '직접 방문';
  let h = '';
  try { h = new URL(r).hostname.toLowerCase(); } catch (e) { return '기타'; }
  if (!h) return '직접 방문';
  if (h.endsWith('car700.co.kr') || h.endsWith('.vercel.app')) return null; // 사이트 안 이동
  if (/blog\.naver/.test(h)) return '네이버 블로그';
  if (/cafe\.naver/.test(h)) return '네이버 카페';
  if (/(map|place)\.naver|naver\.me/.test(h)) return '네이버 지도·플레이스';
  if (/(^|\.)search\.naver/.test(h)) return '네이버 검색';
  if (/ader\.naver|adcr\.naver|searchad|nstore\.naver/.test(h)) return '네이버 광고';
  if (/kin\.naver/.test(h)) return '네이버 지식iN';
  if (/news\.naver/.test(h)) return '네이버 뉴스';
  if (/(^|\.)in\.naver/.test(h)) return '네이버 인플루언서';
  if (/smartstore\.naver|shopping\.naver/.test(h)) return '네이버 쇼핑';
  if (/^(m|www)\.naver\.com$|^naver\.com$/.test(h)) return '네이버 메인';
  if (/naver/.test(h)) return '네이버 기타 (' + h.replace(/^www\./, '').slice(0, 30) + ')';
  if (/google/.test(h)) return '구글';
  if (/daum|kakao/.test(h)) return '카카오/다음';
  if (/instagram|ig\.me/.test(h)) return '인스타그램';
  if (/facebook|fb\.|messenger/.test(h)) return '페이스북';
  if (/youtube|youtu\.be/.test(h)) return '유튜브';
  if (/bing/.test(h)) return '빙';
  if (/chatgpt|openai/.test(h)) return 'ChatGPT';
  if (/tiktok/.test(h)) return '틱톡';
  if (/threads/.test(h)) return '스레드';
  return h.replace(/^www\./, '').slice(0, 60);
}
function cleanPath(p) {
  let s = String(p || '/').split('?')[0].split('#')[0].slice(0, 120) || '/';
  s = s.replace(/\.html$/, '').replace(/\/index$/, '/');
  return s;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 204; return res.end(); }
  try {
    const ua = String(req.headers['user-agent'] || '');
    if (!ua || BOT.test(ua)) { res.statusCode = 204; return res.end(); }
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    if (!b || typeof b !== 'object') b = {};
    const idv = v => /^[a-z0-9]{6,24}$/.test(String(v || '')) ? String(v) : null;
    const title = b.ti ? String(b.ti).replace(/\s+/g, ' ').trim().slice(0, 80) : null;
    // 기기 종류: m=휴대폰, t=태블릿, p=PC (아이패드는 브라우저가 화면 터치 여부로 알려줌)
    let dev = ['m', 't', 'p'].includes(b.d) ? b.d : '';
    if (!dev) dev = /ipad|tablet|kindle|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua)) ? 't' : /mobi|iphone|ipod|android/i.test(ua) ? 'm' : 'p';
    // 사이트 언어(국기 버튼으로 고른 언어)와 나라(Vercel이 알려주는 2글자 코드만 · IP는 저장 안 함)
    const lang = ['ko', 'en', 'zh-CN', 'zh-TW', 'vi', 'th', 'ja'].includes(String(b.l)) ? String(b.l) : 'ko';
    const country = (String(req.headers['x-vercel-ip-country'] || '').toUpperCase().match(/^[A-Z]{2}$/) || [null])[0];
    const did = idv(b.did) || idv(b.sid);
    const rv = [0, 1, 2].includes(b.rv) ? b.rv : null;  // 0·1·2일 때만 저장
    // 지금 접속 중 표에 '보는 중'으로 기록 (나갔다가 다시 오면 나간 시각을 지우고 접속 중으로 되돌림)
    const live = async (q, vid, path) => {
      if (!did || !vid) return;
      await q(`INSERT INTO kg_live(did, vid, path, title, lang, country, dev, rv, last_seen, left_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8, now(), NULL)
        ON CONFLICT (did) DO UPDATE SET vid = $2, path = $3, title = $4, lang = $5, country = COALESCE($6, kg_live.country), dev = $7, rv = COALESCE($8, kg_live.rv), last_seen = now(), left_at = NULL`, [did, vid, path, title, lang, country, dev, rv]);
      if (Math.random() < 0.05) await q(`DELETE FROM kg_live WHERE COALESCE(left_at, last_seen) < now() - interval '30 minutes'`);
    };
    if (b.t === 'dur' || b.t === 'hb') {
      const vid = idv(b.vid), ms = Math.max(0, Math.min(3600000, parseInt(b.ms, 10) || 0));
      if (vid) {
        await ensureTables(); const q = await db();
        if (ms) await q(`UPDATE kg_pageviews SET dur_ms = GREATEST(COALESCE(dur_ms,0), $2) WHERE vid = $1 AND ts > now() - interval '1 day'`, [vid, ms]);
        if (b.t === 'hb') { const hp = cleanPath(b.p); if (hp.startsWith('/') && !/^\/(admin|api)/.test(hp)) await live(q, vid, hp); }
        // 나감 신호: 지금 보고 있는 화면(vid)이 같을 때만 '나간 사람'으로 (다른 페이지로 옮긴 경우는 무시)
        else if (b.gone && did) await q(`UPDATE kg_live SET left_at = now() WHERE did = $1 AND vid = $2 AND left_at IS NULL`, [did, vid]);
      }
      res.statusCode = 204; return res.end();
    }
    if (b.t === 'click') {
      const kind = KINDS.indexOf(String(b.k)) >= 0 ? String(b.k) : null;
      const cp = cleanPath(b.p);
      if (kind && cp.startsWith('/') && !/^\/(admin|api)/.test(cp)) { await ensureTables(); const q = await db(); await q(`INSERT INTO kg_clicks(path, title, kind, sid) VALUES($1,$2,$3,$4)`, [cp, title, kind, idv(b.sid)]); }
      res.statusCode = 204; return res.end();
    }
    const path = cleanPath(b.p);
    if (!path.startsWith('/') || /^\/(admin|api)/.test(path)) { res.statusCode = 204; return res.end(); }
    const s = String(b.s || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
    let ref = b.i ? null : (s ? ('링크 ' + s) : refGroup(String(b.r || '').slice(0, 300)));
    // 네이버 앱 안에서 연 경우 주소 정보가 안 넘어오는 때가 많아서, 앱 표시로 구분
    if (ref === '직접 방문' && /NAVER\(inapp|whale\/.*mobile.*naver/i.test(ua)) ref = '네이버 앱 (경로 정보 없음)';
    let prev = null;
    if (b.i) prev = cleanPath(b.pv);
    else if (ref === null) { try { prev = cleanPath(new URL(String(b.r)).pathname); } catch (e) {} }
    if (prev === path || (prev && /^\/(admin|api)/.test(prev))) prev = null;
    const mobile = dev === 'm';
    // 지역(시·도 코드)과 도시 이름 — Vercel이 인터넷 회선 위치로 추정한 값 · IP는 저장 안 함
    const region = (String(req.headers['x-vercel-ip-country-region'] || '').toUpperCase().match(/^[A-Z0-9]{1,3}$/) || [null])[0];
    let city = null; try { city = decodeURIComponent(String(req.headers['x-vercel-ip-city'] || '')).replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 40) || null; } catch (e) {}
    await ensureTables();
    const q = await db();
    await q(`INSERT INTO kg_pageviews(path, title, ref, mobile, dev, lang, country, region, city, uniq, prev, vid, sid) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`, [path, title, ref, mobile, dev, lang, country, region, city, !!b.u, prev, idv(b.vid), idv(b.sid)]);
    await live(q, idv(b.vid), path);
  } catch (e) { /* 방문 기록 실패는 무시 */ }
  res.statusCode = 204; res.end();
};

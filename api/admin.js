// 카글라스 관리자 API — 방문자 분석만
const L = require('./_lib');

const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);

async function stats(q, b) {
  const from = day(b.from), to = day(b.to);
  if (!from || !to) throw new Error('기간이 올바르지 않아요');
  const P = [from, to], W = `day >= $1::date AND day < $2::date`;
  const [tot] = await q(`SELECT COUNT(*)::int AS views, COUNT(*) FILTER (WHERE uniq)::int AS visitors, COUNT(*) FILTER (WHERE uniq AND (dev = 'm' OR (dev IS NULL AND mobile)))::int AS mobile, COUNT(*) FILTER (WHERE uniq AND dev = 't')::int AS tablet, COUNT(*) FILTER (WHERE uniq AND dev IS NULL)::int AS legacy FROM kg_pageviews WHERE ${W}`, P);
  const days = await q(`SELECT day::text AS day, COUNT(*)::int AS views, COUNT(*) FILTER (WHERE uniq)::int AS visitors FROM kg_pageviews WHERE ${W} GROUP BY day ORDER BY day`, P);
  const hours = await q(`SELECT EXTRACT(HOUR FROM ts AT TIME ZONE 'Asia/Seoul')::int AS h, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE uniq)::int AS v FROM kg_pageviews WHERE ${W} GROUP BY 1 ORDER BY 1`, P);
  const chours = await q(`SELECT EXTRACT(HOUR FROM ts AT TIME ZONE 'Asia/Seoul')::int AS h, COUNT(*)::int AS n FROM kg_clicks WHERE ${W} GROUP BY 1 ORDER BY 1`, P);
  const pages = await q(`SELECT path, MAX(title) AS title, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE ref IS NOT NULL)::int AS entry,
      ROUND(AVG(LEAST(dur_ms, 1800000)) FILTER (WHERE dur_ms IS NOT NULL))::int AS avg_ms
    FROM kg_pageviews WHERE ${W} GROUP BY path ORDER BY n DESC LIMIT 15`, P);
  const refs = await q(`SELECT ref AS k, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND ref IS NOT NULL GROUP BY ref ORDER BY n DESC LIMIT 12`, P);
  const entries = await q(`SELECT path, MAX(title) AS title, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND ref IS NOT NULL GROUP BY path ORDER BY n DESC LIMIT 10`, P);
  const clicks = await q(`SELECT kind AS k, COUNT(*)::int AS n FROM kg_clicks WHERE ${W} GROUP BY kind`, P);
  const clickPages = await q(`SELECT path, MAX(title) AS title, kind AS k, COUNT(*)::int AS n FROM kg_clicks WHERE ${W} GROUP BY path, kind ORDER BY n DESC LIMIT 60`, P);
  const [sess] = await q(`SELECT COUNT(*)::int AS sessions, ROUND(AVG(t))::int AS avg_ms, ROUND(AVG(c),1)::float AS avg_pages FROM (SELECT sid, SUM(LEAST(COALESCE(dur_ms,0),1800000)) AS t, COUNT(*) AS c FROM kg_pageviews WHERE ${W} AND sid IS NOT NULL GROUP BY sid) x`, P);
  const [ct] = await q(`SELECT COUNT(DISTINCT sid)::int AS n FROM kg_clicks WHERE ${W} AND sid IS NOT NULL`, P);
  return { ...tot, days, hours, chours, pages, refs, entries, clicks, clickPages, sess, contact: ct.n };
}

module.exports = async (req, res) => {
  L.noStore(res);
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const b = typeof req.body === 'object' && req.body ? req.body : (() => { try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; } })();
  try {
    if (b.action === 'login') {
      if (!process.env.ADMIN_PASSWORD) return res.status(400).json({ error: 'Vercel에 ADMIN_PASSWORD가 등록되지 않았어요' });
      if (!L.passwordOk(b.password)) { await new Promise(r => setTimeout(r, 800)); return res.status(401).json({ error: '비밀번호가 맞지 않아요' }); }
      L.setLogin(res); return res.json({ ok: true });
    }
    if (b.action === 'logout') { L.clearLogin(res); return res.json({ ok: true }); }
    if (!L.isAuthed(req)) return res.status(401).json({ error: 'login' });
    if (b.action === 'me') return res.json({ ok: true });
    if (b.action === 'stats') { await L.ensureTables(); const q = await L.db(); return res.json({ data: await stats(q, b) }); }
    return res.status(400).json({ error: '알 수 없는 요청' });
  } catch (e) {
    return res.status(400).json({ error: e.message || '오류가 발생했어요' });
  }
};

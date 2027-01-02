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
  const pages = await q(`WITH v AS (SELECT path, title, ref, sid, dur_ms, ROW_NUMBER() OVER (PARTITION BY sid ORDER BY ts DESC, id DESC) AS rn FROM kg_pageviews WHERE ${W})
    SELECT path, MAX(title) AS title, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE ref IS NOT NULL)::int AS entry, COUNT(*) FILTER (WHERE ref IS NULL)::int AS inner,
      COUNT(*) FILTER (WHERE sid IS NOT NULL)::int AS tracked, COUNT(*) FILTER (WHERE sid IS NOT NULL AND rn = 1)::int AS exits,
      ROUND(AVG(LEAST(dur_ms, 1800000)) FILTER (WHERE dur_ms IS NOT NULL))::int AS avg_ms
    FROM v GROUP BY path ORDER BY n DESC LIMIT 15`, P);
  const flows = await q(`SELECT f.prev, f.path, f.title, f.n, (SELECT title FROM kg_pageviews t WHERE t.path = f.prev AND t.title IS NOT NULL ORDER BY t.id DESC LIMIT 1) AS ptitle
    FROM (SELECT prev, path, MAX(title) AS title, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND prev IS NOT NULL GROUP BY prev, path ORDER BY n DESC LIMIT 15) f ORDER BY f.n DESC`, P);
  const countries = await q(`SELECT country AS k, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND uniq AND country IS NOT NULL GROUP BY 1 ORDER BY n DESC LIMIT 10`, P);
  const regions = await q(`SELECT region AS k, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND uniq AND country = 'KR' AND region IS NOT NULL GROUP BY 1 ORDER BY n DESC LIMIT 17`, P);
  const cities = await q(`SELECT region AS r, city AS k, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND uniq AND country = 'KR' AND city IS NOT NULL GROUP BY 1, 2 ORDER BY n DESC LIMIT 15`, P);
  const langs = await q(`SELECT lang AS k, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND lang IS NOT NULL GROUP BY 1 ORDER BY n DESC`, P);
  const [fl] = await q(`SELECT COUNT(DISTINCT sid)::int AS n FROM kg_pageviews WHERE ${W} AND lang IS NOT NULL AND lang <> 'ko'`, P);
  const refs = await q(`SELECT ref AS k, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND ref IS NOT NULL GROUP BY ref ORDER BY n DESC LIMIT 12`, P);
  const entries = await q(`SELECT path, MAX(title) AS title, COUNT(*)::int AS n FROM kg_pageviews WHERE ${W} AND ref IS NOT NULL GROUP BY path ORDER BY n DESC LIMIT 10`, P);
  const clicks = await q(`SELECT kind AS k, COUNT(*)::int AS n FROM kg_clicks WHERE ${W} GROUP BY kind`, P);
  const clickPages = await q(`SELECT path, MAX(title) AS title, kind AS k, COUNT(*)::int AS n FROM kg_clicks WHERE ${W} GROUP BY path, kind ORDER BY n DESC LIMIT 60`, P);
  const [sess] = await q(`SELECT COUNT(*)::int AS sessions, ROUND(AVG(t))::int AS avg_ms, ROUND(AVG(c),1)::float AS avg_pages FROM (SELECT sid, SUM(LEAST(COALESCE(dur_ms,0),1800000)) AS t, COUNT(*) AS c FROM kg_pageviews WHERE ${W} AND sid IS NOT NULL GROUP BY sid) x`, P);
  const [ct] = await q(`SELECT COUNT(DISTINCT sid)::int AS n FROM kg_clicks WHERE ${W} AND sid IS NOT NULL`, P);
  return { ...tot, foreign: fl.n, flows, countries, regions, cities, langs, days, hours, chours, pages, refs, entries, clicks, clickPages, sess, contact: ct.n };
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
    if (b.action === 'live') {
      await L.ensureTables(); const q = await L.db();
      await q(`DELETE FROM kg_live WHERE COALESCE(left_at, last_seen) < now() - interval '30 minutes'`);
      // 접속 중 = 나감 신호 없고 100초 안에 소식 있음 · 방금 나감 = 나간 지 20분 안 (신호 없이 100초 지나면 마지막 소식 시각에 나간 것으로)
      const rows = await q(`SELECT path, title, lang, country, dev, rv,
          (left_at IS NULL AND last_seen > now() - interval '100 seconds') AS here,
          EXTRACT(EPOCH FROM now() - COALESCE(left_at, last_seen))::int AS ago
        FROM kg_live WHERE COALESCE(left_at, last_seen) > now() - interval '20 minutes' OR (left_at IS NULL AND last_seen > now() - interval '100 seconds')
        ORDER BY COALESCE(left_at, last_seen) DESC`);
      return res.json({ data: { live: rows.filter(r => r.here), left: rows.filter(r => !r.here) } });
    }
    if (b.action === 'stats') { await L.ensureTables(); const q = await L.db(); return res.json({ data: await stats(q, b) }); }
    return res.status(400).json({ error: '알 수 없는 요청' });
  } catch (e) {
    return res.status(400).json({ error: e.message || '오류가 발생했어요' });
  }
};

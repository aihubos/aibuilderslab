import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(process.env.VISITS_DB || '/data/visits.sqlite');
const origin = process.env.SITE_ORIGIN || 'https://aibuilderslab.kr';
const route = '/api/home-visits';
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA busy_timeout=3000;
  CREATE TABLE IF NOT EXISTS daily(day TEXT PRIMARY KEY, visitors INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS current_day(visitor TEXT PRIMARY KEY, day TEXT NOT NULL);
  CREATE TRIGGER IF NOT EXISTS count_unique AFTER INSERT ON current_day BEGIN
    INSERT INTO daily(day, visitors) VALUES(NEW.day, 1)
      ON CONFLICT(day) DO UPDATE SET visitors = visitors + 1;
  END;
`);
const discard = db.prepare('DELETE FROM current_day WHERE day < ?');
const insert = db.prepare('INSERT OR IGNORE INTO current_day(visitor,day) VALUES(?,?)');
const totals = db.prepare(`SELECT COALESCE(SUM(visitors),0) AS total,
    COALESCE(MAX(CASE WHEN day=? THEN visitors END),0) AS today FROM daily`);
const kst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
let lastDay = '';
function counters(token, expectedDay) {
  const day = kst();
  if (lastDay !== day) {
    discard.run(day);
    lastDay = day;
  }
  // A tab may open just before midnight and submit the previous day's ID.
  if (token && expectedDay === day) insert.run(token,day);
  return { day, ...totals.get(day) };
}
counters();
setInterval(() => { if (lastDay !== kst()) counters(); },60000).unref();

const server = createServer(async (req,res) => {
  function reply(status, data) {
    res.writeHead(status,{'Cache-Control':'private, no-store','Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(data));
  }
  try {
    if (req.url !== route) return reply(404,{});
    if (req.method === 'GET') return reply(200,counters());
    if (req.method !== 'POST') return reply(405,{});
    if (req.headers.origin !== origin || req.headers['x-visit'] !== 'home') return reply(403,{});
    let token = '';
    for await (const chunk of req) {
      token += chunk;
      if (token.length > 36) return reply(400,{});
    }
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token)) return reply(400,{});
    return reply(200,counters(token,req.headers['x-visit-day']));
  } catch {
    reply(503,{});
  }
});
server.listen(Number(process.env.PORT || 4392),process.env.HOST || '127.0.0.1');

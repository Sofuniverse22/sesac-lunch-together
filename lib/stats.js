// 이용 기록: 기기마다 하루에 행동별로 한 번만 센다.
// 키 lunch:{방}:stats:{날짜}, 칸 "{행동}:{기기 해시}". 닉네임·가게·채팅 내용은 넣지 않는다.
import { createHash } from 'node:crypto';
import { hsetMany, hkeysMany } from './store.js';

export const EVENTS = ['visit', 'open', 'join', 'match', 'say', 'review', 'spin', 'fav'];
export const KEEP_DAYS = 180;
const DAY = 86400000;
const statsKey = (room, date) => `lunch:${room}:stats:${date}`;
const deviceId = token => createHash('sha256').update(`lunch-stats:${token}`).digest('hex').slice(0, 16);

// marks: [[행동, 기기 토큰], ...]. 기록에 실패해도 앱 기능은 그대로 돌아가게 한다.
export async function record(room, date, marks) {
  // 미리보기 배포에서 눌러 본 것이 운영 기록에 섞이지 않게 함
  if (process.env.VERCEL_ENV === 'preview' && room !== 'test-check') return;
  try {
    const fields = [...new Set(marks.map(([ev, token]) => `${ev}:${deviceId(token)}`))];
    await hsetMany(statsKey(room, date), fields, '1', KEEP_DAYS * 86400);
  } catch (err) { console.error('stats', err); }
}

// 날짜별 칸 목록 [{date, fields}] (오래된 날부터) → 최근 days일 요약
export function summarize(all, days) {
  const parsed = all.map(({ date, fields }) => {
    const sets = Object.fromEntries(EVENTS.map(e => [e, new Set()]));
    for (const f of fields) { const [ev, id] = f.split(':'); sets[ev]?.add(id); }
    return { date, sets };
  });
  const first = parsed.findIndex(d => d.sets.visit.size);
  const empty = { since: null, days: [], total: null };
  if (first < 0) return empty;
  const start = Math.max(first, parsed.length - days);
  const seen = new Set();                                          // 이전 날에 온 적 있는 기기
  const union = Object.fromEntries(EVENTS.map(e => [e, new Set()])); // 기간 안에 한 번이라도 한 기기
  const visitDays = new Map();
  const out = [];
  parsed.forEach(({ date, sets }, i) => {
    if (i >= start) {
      const row = { date };
      for (const e of EVENTS) { row[e] = sets[e].size; for (const id of sets[e]) union[e].add(id); }
      row.back = [...sets.visit].filter(id => seen.has(id)).length;
      out.push(row);
      for (const id of sets.visit) visitDays.set(id, (visitDays.get(id) || 0) + 1);
    }
    for (const id of sets.visit) seen.add(id);
  });
  const total = Object.fromEntries(EVENTS.map(e => [e, union[e].size]));
  total.back = [...visitDays.values()].filter(n => n >= 2).length;
  return { since: parsed[first].date, days: out, total };
}

export async function readStats(room, today, days) {
  const end = Date.parse(today);
  const dates = Array.from({ length: KEEP_DAYS }, (_, i) => new Date(end - (KEEP_DAYS - 1 - i) * DAY).toISOString().slice(0, 10));
  const lists = await hkeysMany(dates.map(d => statsKey(room, d)));
  return summarize(dates.map((date, i) => ({ date, fields: lists[i] })), days);
}

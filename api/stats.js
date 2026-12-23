// GET /api/stats?room=sesac-yangcheon&days=28   이용 기록 요약 (운영자만)
// 환경 변수 STATS_KEY와 같은 값을 (encodeURIComponent로 감싸) x-stats-key 헤더로 보내야 한다. 사람 수만 돌려주고 기기 해시는 돌려주지 않는다.
import { createHash, timingSafeEqual } from 'node:crypto';
import { readStats } from '../lib/stats.js';

const ROOM_RE = /^[a-z0-9-]{3,24}$/;
const PERIODS = new Set([7, 28, 90, 180]);
const hash = s => createHash('sha256').update(String(s)).digest();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET만 돼요.' });
  const secret = process.env.STATS_KEY;
  if (!secret) return res.status(503).json({ error: '아직 열쇠가 없어요. Vercel 환경 변수에 STATS_KEY를 넣고 다시 배포해 주세요.' });
  if (!timingSafeEqual(hash(req.headers['x-stats-key'] || ''), hash(encodeURIComponent(secret)))) return res.status(401).json({ error: '열쇠가 맞지 않아요.' });
  const room = String(req.query?.room || '').toLowerCase();
  const days = Number(req.query?.days || 28);
  if (!ROOM_RE.test(room) || !PERIODS.has(days)) return res.status(400).json({ error: '방 이름이나 기간을 다시 확인해 주세요.' });
  try {
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    return res.status(200).json({ room, period: days, ...(await readStats(room, today, days)) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: '저장소에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.' });
  }
}

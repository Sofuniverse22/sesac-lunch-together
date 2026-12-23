// GET  /api/board?room=sesac3          오늘의 점심 모임 현황
// POST /api/board  {room, action, ...}  join | leave | price | naver
import { hgetall, hset, hdel, storeKind } from '../lib/store.js';
import { PLACE_IDS } from '../lib/places.js';

const ROOM_RE = /^[a-z0-9-]{3,24}$/;
const TWO_DAYS = 60 * 60 * 48;
const NINETY_DAYS = 60 * 60 * 24 * 90;
const ONE_YEAR = 60 * 60 * 24 * 365;
const NAVER_KEY = 'lunch:naver'; // 가게별 네이버 플레이스 번호 (방과 상관없이 공유)

// 한국 시간 기준 오늘 날짜 (YYYY-MM-DD)
function todayKST() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
const cleanTime = s => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(s)) ? String(s) : '');

async function readBoard(room) {
  const date = todayKST();
  const raw = await hgetall(`lunch:${room}:${date}`);
  const entries = Object.values(raw).map(v => {
    try {
      const e = JSON.parse(v);
      return { name: e.name, placeId: e.placeId, time: e.time, at: e.at }; // 토큰은 돌려주지 않음
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => a.at - b.at);
  const rawPrices = await hgetall(`lunch:${room}:prices`);
  const prices = {};
  for (const [id, v] of Object.entries(rawPrices)) {
    try { const p = JSON.parse(v); prices[id] = { price: p.price, by: p.by, at: p.at }; } catch {}
  }
  const rawNaver = await hgetall(NAVER_KEY);
  const naver = {};
  for (const [id, v] of Object.entries(rawNaver)) {
    try { const n = JSON.parse(v); if (/^\d{5,12}$/.test(n.id)) naver[id] = { id: n.id, by: n.by }; } catch {}
  }
  return { room, date, entries, prices, naver, store: storeKind };
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const q = req.method === 'GET' ? (req.query || {}) : await readJson(req);
    const room = String(q.room || '').toLowerCase();
    if (!ROOM_RE.test(room)) return res.status(400).json({ error: '방 이름은 영문 소문자·숫자·하이픈 3~24자예요.' });

    if (req.method === 'GET') return res.status(200).json(await readBoard(room));
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET 또는 POST만 돼요.' });

    const token = String(q.token || '');
    if (!/^[a-zA-Z0-9-]{16,64}$/.test(token)) return res.status(400).json({ error: '기기 정보가 없어요. 새로고침해 주세요.' });
    const key = `lunch:${room}:${todayKST()}`;

    if (q.action === 'join') {
      const name = cleanName(q.name);
      if (!name) return res.status(400).json({ error: '닉네임을 적어 주세요.' });
      if (!PLACE_IDS.has(q.placeId)) return res.status(400).json({ error: '목록에 없는 가게예요.' });
      const current = await hgetall(key);
      const taken = Object.entries(current).find(([t, v]) => { try { return t !== token && JSON.parse(v).name === name; } catch { return false; } });
      if (taken) return res.status(409).json({ error: '오늘 이미 같은 닉네임이 있어요. 다른 닉네임을 써 주세요.' });
      await hset(key, token, JSON.stringify({ name, placeId: q.placeId, time: cleanTime(q.time), at: Date.now() }), TWO_DAYS);
    } else if (q.action === 'leave') {
      await hdel(key, token);
    } else if (q.action === 'price') {
      if (!PLACE_IDS.has(q.placeId)) return res.status(400).json({ error: '목록에 없는 가게예요.' });
      const price = Math.round(Number(q.price));
      const name = cleanName(q.name) || '익명';
      if (!(price >= 1000 && price <= 100000)) return res.status(400).json({ error: '가격은 1,000원에서 100,000원 사이로 적어 주세요.' });
      await hset(`lunch:${room}:prices`, q.placeId, JSON.stringify({ price, by: name, at: Date.now() }), NINETY_DAYS);
    } else if (q.action === 'naver') {
      if (!PLACE_IDS.has(q.placeId)) return res.status(400).json({ error: '목록에 없는 가게예요.' });
      const id = String(q.naverId || '');
      if (!/^\d{5,12}$/.test(id)) return res.status(400).json({ error: '네이버 지도 가게 주소를 다시 확인해 주세요.' });
      await hset(NAVER_KEY, q.placeId, JSON.stringify({ id, by: cleanName(q.name) || '익명', at: Date.now() }), ONE_YEAR);
    } else {
      return res.status(400).json({ error: '알 수 없는 요청이에요.' });
    }
    return res.status(200).json(await readBoard(room));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: '저장소에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.' });
  }
}

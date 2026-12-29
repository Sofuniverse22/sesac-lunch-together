// GET  /api/board?room=sesac3          오늘의 점심 모임 현황
// POST /api/board  {room, action, ...}  join | leave | review | unreview | price | naver
//                                       chat | say | unsay  (모임 채팅: 같은 가게에 가는 사람만)
//                                       track  (이용 기록: 방문, 가게 보기, 룰렛, 즐겨찾기)
import { randomUUID } from 'node:crypto';
import { hget, hgetall, hset, hdel, hlen, storeKind } from '../lib/store.js';
import { PLACE_IDS } from '../lib/places.js';
import { PHOTO_KEY, PHOTO_MAX, isPhoto } from '../lib/photo.js';
import { record } from '../lib/stats.js';

const ROOM_RE = /^[a-z0-9-]{3,24}$/;
const TWO_DAYS = 60 * 60 * 48;
const NINETY_DAYS = 60 * 60 * 24 * 90;
const ONE_YEAR = 60 * 60 * 24 * 365;
const REVIEW_MAX_PER_PLACE = 30;
const CHAT_MAX = 200; // 모임 하나에 하루 최대 메시지 수
const TRACKABLE = new Set(['visit', 'open', 'spin', 'fav']); // 화면에서 보내는 이용 기록. 나머지는 서버가 직접 남김
const TASTES = new Set(['good', 'ok', 'meh']);
const NAVER_KEY = 'lunch:naver'; // 가게별 네이버 플레이스 번호 (방과 상관없이 공유)

// 한국 시간 기준 오늘 날짜 (YYYY-MM-DD)
function todayKST() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
const cleanText = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const cleanTime = s => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(s)) ? String(s) : '');

async function readBoard(room, token = '') {
  const date = todayKST();
  const raw = await hgetall(`lunch:${room}:${date}`);
  const entries = Object.entries(raw).map(([t, v]) => {
    try {
      const e = JSON.parse(v);
      return { name: e.name, placeId: e.placeId, time: e.time, at: e.at, ...(token && t === token && { mine: true }) }; // 토큰은 돌려주지 않고 내 것인지만 알려 줌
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
  // 한줄평: 기기마다 가게당 하나 (토큰은 돌려주지 않음)
  const rawReviews = await hgetall(`lunch:${room}:reviews`);
  const reviews = {};
  for (const v of Object.values(rawReviews)) {
    try {
      const r = JSON.parse(v);
      (reviews[r.placeId] ||= []).push({ name: r.name, menu: r.menu, price: r.price, taste: r.taste, text: r.text, at: r.at, ...(r.photo && { photo: r.photo }) }); // photo는 번호만. 사진은 /api/photo에서 받음
    } catch {}
  }
  for (const list of Object.values(reviews)) list.sort((a, b) => b.at - a.at);
  // 모임 채팅 메시지 수 (내용은 모임 사람에게만)
  const chat = {};
  for (const id of new Set(entries.map(e => e.placeId))) {
    const n = await hlen(`lunch:${room}:${date}:chat:${id}`);
    if (n) chat[id] = n;
  }
  return { room, date, entries, prices, reviews, chat, naver, store: storeKind };
}

// 모임 채팅: 오늘 이 가게에 가기로 한 기기만 읽고 쓸 수 있어요
async function readChat(room, placeId, token) {
  const date = todayKST();
  const raw = await hgetall(`lunch:${room}:${date}:chat:${placeId}`);
  const messages = Object.values(raw).map(v => {
    try { const m = JSON.parse(v); return { id: m.id, name: m.name, text: m.text, at: m.at, mine: m.token === token }; } catch { return null; }
  }).filter(Boolean).sort((a, b) => a.at - b.at);
  return { placeId, date, messages };
}

const photoOf = v => { try { return JSON.parse(v).photo || ''; } catch { return ''; } };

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

    if (req.method === 'GET') return res.status(200).json(await readBoard(room, String(req.headers?.['x-lunch-token'] || '')));
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET 또는 POST만 돼요.' });

    const token = String(q.token || '');
    if (!/^[a-zA-Z0-9-]{16,64}$/.test(token)) return res.status(400).json({ error: '기기 정보가 없어요. 새로고침해 주세요.' });
    const key = `lunch:${room}:${todayKST()}`;
    // 이용 기록: 측정에서 뺀 기기는 남기지 않음. 어떤 행동이든 방문으로도 셈
    const nostat = q.nostat === true;
    const count = async (...marks) => { if (!nostat) await record(room, todayKST(), [['visit', token], ...marks]); };

    if (q.action === 'track') {
      if (!TRACKABLE.has(q.event)) return res.status(400).json({ error: '알 수 없는 기록이에요.' });
      await count([q.event, token]);
      return res.status(200).json({ ok: true });
    }

    if (q.action === 'join') {
      const name = cleanName(q.name);
      if (!name) return res.status(400).json({ error: '닉네임을 적어 주세요.' });
      if (!PLACE_IDS.has(q.placeId)) return res.status(400).json({ error: '목록에 없는 가게예요.' });
      const current = await hgetall(key);
      const taken = Object.entries(current).find(([t, v]) => { try { return t !== token && JSON.parse(v).name === name; } catch { return false; } });
      if (taken) return res.status(409).json({ error: '오늘 이미 같은 닉네임이 있어요. 다른 닉네임을 써 주세요.' });
      await hset(key, token, JSON.stringify({ name, placeId: q.placeId, time: cleanTime(q.time), at: Date.now(), ...(nostat && { nostat }) }), TWO_DAYS);
      // 같은 가게에 이미 가기로 한 사람이 있으면 양쪽 다 "2명 이상 모임"으로 셈
      const mates = Object.entries(current).filter(([t, v]) => { try { const e = JSON.parse(v); return t !== token && e.placeId === q.placeId && !e.nostat; } catch { return false; } }).map(([t]) => t);
      await count(['open', token], ['join', token], ...(mates.length ? [['match', token], ...mates.map(t => ['match', t])] : []));
    } else if (q.action === 'leave') {
      await hdel(key, token);
    } else if (q.action === 'chat' || q.action === 'say' || q.action === 'unsay') {
      if (!PLACE_IDS.has(q.placeId)) return res.status(400).json({ error: '목록에 없는 가게예요.' });
      const today = await hgetall(key);
      let me = null; try { me = today[token] ? JSON.parse(today[token]) : null; } catch {}
      if (!me || me.placeId !== q.placeId) return res.status(403).json({ error: '이 가게에 가기로 한 사람만 채팅할 수 있어요.' });
      const ckey = `lunch:${room}:${todayKST()}:chat:${q.placeId}`;
      if (q.action === 'say') {
        const text = cleanText(q.text, 200);
        if (!text) return res.status(400).json({ error: '보낼 말을 적어 주세요.' });
        if ((await hlen(ckey)) >= CHAT_MAX) return res.status(429).json({ error: '오늘 이 모임 채팅이 가득 찼어요.' });
        const at = Date.now(), id = at.toString(36) + Math.random().toString(36).slice(2, 7);
        await hset(ckey, id, JSON.stringify({ id, token, name: me.name, text, at }), TWO_DAYS);
        await count(['say', token]);
      } else if (q.action === 'unsay') {
        const id = String(q.id || '');
        const all = await hgetall(ckey);
        let m = null; try { m = all[id] ? JSON.parse(all[id]) : null; } catch {}
        if (m && m.token === token) await hdel(ckey, id);
      }
      return res.status(200).json(await readChat(room, q.placeId, token));
    } else if (q.action === 'review') {
      if (!PLACE_IDS.has(q.placeId)) return res.status(400).json({ error: '목록에 없는 가게예요.' });
      const menu = cleanText(q.menu, 20);
      const text = cleanText(q.text, 60);
      const taste = TASTES.has(q.taste) ? q.taste : '';
      const hasPrice = q.price !== undefined && q.price !== null && q.price !== '';
      const price = hasPrice ? Math.round(Number(q.price)) : null;
      if (!menu) return res.status(400).json({ error: '먹은 메뉴를 적어 주세요.' });
      if (!taste) return res.status(400).json({ error: '맛이 어땠는지 골라 주세요.' });
      if (hasPrice && !(price >= 1000 && price <= 100000)) return res.status(400).json({ error: '가격은 1,000원에서 100,000원 사이로 적어 주세요.' });
      if (q.photo && !isPhoto(q.photo)) return res.status(400).json({ error: '이 사진은 올릴 수 없어요. 다른 사진으로 해 주세요.' });
      const rkey = `lunch:${room}:reviews`;
      const field = `${q.placeId}:${token}`;
      const all = await hgetall(rkey);
      const others = Object.entries(all).filter(([f]) => f.startsWith(q.placeId + ':') && f !== field)
        .map(([f, v]) => { try { return [f, JSON.parse(v).at]; } catch { return [f, 0]; } })
        .sort((a, b) => b[1] - a[1]);
      // 사진: 새로 보내면 바꾸고, 빈 글자를 보내면 빼고, 아예 없으면 전에 올린 것을 그대로 둠
      const oldPhoto = all[field] ? photoOf(all[field]) : '';
      let photo = q.photo === undefined ? oldPhoto : '';
      if (q.photo) {
        if (!oldPhoto && (await hlen(PHOTO_KEY)) >= PHOTO_MAX) return res.status(429).json({ error: '사진 자리가 가득 찼어요. 사진을 빼고 저장해 주세요.' });
        photo = randomUUID();
        await hset(PHOTO_KEY, photo, q.photo, ONE_YEAR);
      }
      for (const [f] of others.slice(REVIEW_MAX_PER_PLACE - 1)) { // 오래된 것부터 정리
        await hdel(rkey, f);
        if (photoOf(all[f])) await hdel(PHOTO_KEY, photoOf(all[f]));
      }
      await hset(rkey, field, JSON.stringify({ placeId: q.placeId, name: cleanName(q.name) || '익명', menu, price, taste, text, at: Date.now(), ...(photo && { photo }) }), ONE_YEAR);
      if (oldPhoto && oldPhoto !== photo) await hdel(PHOTO_KEY, oldPhoto);
      await count(['open', token], ['review', token]);
    } else if (q.action === 'unreview') {
      if (!PLACE_IDS.has(q.placeId)) return res.status(400).json({ error: '목록에 없는 가게예요.' });
      const rkey = `lunch:${room}:reviews`, field = `${q.placeId}:${token}`, old = await hget(rkey, field);
      await hdel(rkey, field);
      if (old && photoOf(old)) await hdel(PHOTO_KEY, photoOf(old));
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
    return res.status(200).json(await readBoard(room, token));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: '저장소에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.' });
  }
}

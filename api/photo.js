// GET /api/photo?id=...   한줄평 사진 한 장. 현황(/api/board)에는 번호만 싣고, 사진은 볼 때만 따로 받음
import { hget } from '../lib/store.js';
import { PHOTO_KEY, PHOTO_ID_RE } from '../lib/photo.js';

export default async function handler(req, res) {
  const fail = (code, error) => { res.setHeader('Cache-Control', 'no-store'); return res.status(code).json({ error }); };
  try {
    if (req.method !== 'GET') return fail(405, 'GET만 돼요.');
    const id = String(req.query?.id || '');
    if (!PHOTO_ID_RE.test(id)) return fail(400, '사진 번호가 잘못됐어요.');
    const data = await hget(PHOTO_KEY, id);
    if (!data) return fail(404, '지워진 사진이에요.');
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // 같은 사진을 볼 때마다 저장소를 읽지 않게 1시간 담아 둠. 그래서 지운 사진도 주소를 아는 사람에게는 최대 1시간 남을 수 있음
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    res.statusCode = 200;
    return res.end(Buffer.from(data, 'base64'));
  } catch (err) {
    console.error(err);
    return fail(500, '사진을 불러오지 못했어요.');
  }
}

// 저장소: Vercel에 Upstash Redis를 연결하면 그 환경 변수를 쓰고,
// 없으면 메모리에 저장한다(로컬 시험용, 서버가 꺼지면 사라짐).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const storeKind = URL_ && TOKEN ? 'redis' : 'memory';

async function redis(cmd) {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

const mem = globalThis.__lunchMem || (globalThis.__lunchMem = new Map());

export async function hgetall(key) {
  if (storeKind === 'redis') {
    const flat = (await redis(['HGETALL', key])) || [];
    const out = {};
    for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1];
    return out;
  }
  return Object.fromEntries(mem.get(key) || []);
}

export async function hset(key, field, value, ttlSec) {
  if (storeKind === 'redis') {
    await redis(['HSET', key, field, value]);
    if (ttlSec) await redis(['EXPIRE', key, String(ttlSec)]);
    return;
  }
  if (!mem.has(key)) mem.set(key, new Map());
  mem.get(key).set(field, value);
}

export async function hdel(key, field) {
  if (storeKind === 'redis') return redis(['HDEL', key, field]);
  mem.get(key)?.delete(field);
}

export async function hlen(key) {
  if (storeKind === 'redis') return Number(await redis(['HLEN', key])) || 0;
  return mem.get(key)?.size || 0;
}

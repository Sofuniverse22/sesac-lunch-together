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

export async function hget(key, field) {
  if (storeKind === 'redis') return redis(['HGET', key, field]);
  return mem.get(key)?.get(field) ?? null;
}

export async function hdel(key, field) {
  if (storeKind === 'redis') return redis(['HDEL', key, field]);
  mem.get(key)?.delete(field);
}

export async function hlen(key) {
  if (storeKind === 'redis') return Number(await redis(['HLEN', key])) || 0;
  return mem.get(key)?.size || 0;
}

// 여러 칸을 명령 한 번으로 저장 (이용 기록용)
export async function hsetMany(key, fields, value, ttlSec) {
  if (!fields.length) return;
  if (storeKind === 'redis') {
    await redis(['HSET', key, ...fields.flatMap(f => [f, value])]);
    if (ttlSec) await redis(['EXPIRE', key, String(ttlSec)]);
    return;
  }
  if (!mem.has(key)) mem.set(key, new Map());
  for (const f of fields) mem.get(key).set(f, value);
}

// 여러 키의 칸 이름을 요청 한 번으로 읽기 (키마다 명령 1개로 계산됨)
export async function hkeysMany(keys) {
  if (storeKind === 'redis') {
    const res = await fetch(`${URL_.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(keys.map(k => ['HKEYS', k])),
    });
    if (!res.ok) throw new Error(`redis ${res.status}`);
    return (await res.json()).map(r => { if (r.error) throw new Error(r.error); return r.result || []; });
  }
  return keys.map(k => [...(mem.get(k)?.keys() || [])]);
}

// 서비스 스크린샷을 자동으로 찍어 docs/screenshots/ 에 저장해요.
// 사용: npx playwright install chromium (처음 한 번) → npm run shots
// 로컬 시험 서버를 메모리 저장으로 띄우고, shots.config.mjs의 시연용 데이터를 넣은 뒤 휴대폰 크기로 찍어요.
// 운영 서버와 실제 기록은 건드리지 않아요.
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import config from '../shots.config.mjs';

const PORT = 3456, BASE = `http://localhost:${PORT}`, OUT = 'docs/screenshots';
const env = { ...process.env, PORT: String(PORT) };
for (const k of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) delete env[k];
// 찍는 시각과 상관없이 늘 점심 무렵(config.clock, 한국 시간)으로 보이게 서버와 화면의 시계를 함께 옮겨요.
const kst = new Date(Date.now() + 9 * 3600 * 1000), [hh, mm] = (config.clock || '12:05').split(':').map(Number);
const shift = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), hh, mm) - kst.getTime();
const clockJs = `{ const D = Date, now = D.now.bind(D); globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(now() + ${shift}); } static now() { return now() + ${shift}; } }; }`;
const server = spawn('node', ['--import', 'data:text/javascript,' + encodeURIComponent(clockJs), 'dev-server.js'], { env, stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch {} };
process.on('exit', stop);

async function waitUp() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(BASE)).ok) return; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('시험 서버가 뜨지 않았어요');
}
const api = async (path, body) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${path} ${r.status} ${await r.text()}`);
  return r.json();
};

try {
  await waitUp();
  if (config.seed) await config.seed(api);
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: config.motion ? 'no-preference' : 'reduce',
  });
  await ctx.addInitScript(clockJs);
  if (config.storage) await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, config.storage);
  for (const scene of config.scenes) {
    const page = await ctx.newPage();
    await page.goto(BASE + (scene.path || '/'), { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await page.evaluate(() => document.fonts.ready);
    if (scene.run) await scene.run(page);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${scene.name}.png` });
    console.log(`찍음: ${OUT}/${scene.name}.png`);
    await page.close();
  }
  await browser.close();
} finally { stop(); }

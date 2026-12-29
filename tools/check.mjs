// 두 사람이 함께 쓰는 흐름을 로컬 서버와 실제 브라우저로 확인해요: npm test
// 메모리 저장으로만 돌아서 운영 기록은 건드리지 않아요.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const PLACES = JSON.parse(readFileSync(new URL('../places.json', import.meta.url)));

const PORT = 3457, BASE = `http://localhost:${PORT}`;
const env = { ...process.env, PORT: String(PORT) };
for (const k of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) delete env[k];
const server = spawn('node', ['dev-server.js'], { env, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }

const browser = await chromium.launch();
const errors = [];
const visit = async (path = '/', { name, width = 390 } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.abort());
  // 글자로 심은 값은 첫 방문에만 넣어 앱이 저장한 값을 덮지 않음
  if (name) await ctx.addInitScript(n => { if (!localStorage.getItem('lt-prefs')) localStorage.setItem('lt-prefs', JSON.stringify({ name: n, time: '12:30', walk: 12 })); }, name);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + path);
  await page.waitForSelector('#list [data-open]');
  return page;
};
const ok = [], step = async (label, fn) => { await fn(); ok.push(label); console.log('✓', label); };
const seen = (p, sel) => p.locator(sel).waitFor({ state: 'visible', timeout: 5000 });
const join = async (p, id) => { await p.click(`#list [data-open="${id}"]`); await p.click('#sJoin'); };

let a, b;
await step('처음 온 사람도 닉네임 없이 가게를 바로 보고, 아무도 안 가는 가게는 가게 정보가 먼저 나옴', async () => {
  const p = await visit('/?place=p08'); await seen(p, '#sheetBg');
  assert.equal(await p.locator('#nameBg').isVisible(), false); assert.equal(await p.textContent('#sName'), '정칼국수');
  assert.match(await p.getAttribute('#sMap', 'href'), /^https:\/\/map\.naver\.com\//);
  const y = async s => (await p.locator(s).boundingBox()).y; assert.ok(await y('#sInfo') < await y('#sCrew'));
  assert.equal((await (await fetch(`${BASE}/api/board?room=sesac-yangcheon`)).json()).entries.length, 0); // 보기만 하면 남들에게 안 보임
  await p.context().close();
});
await step('처음 같이 갈 때 닉네임을 정하고 바로 이어서 자리를 잡음. 닫으면 참여하지 않음', async () => {
  const p = await visit('/?room=test-check'); await join(p, 'p01'); await seen(p, '#nameChar svg');
  await p.click('#nameClose'); assert.equal(await p.locator('#mybar').isVisible(), false);
  await p.click('#sJoin'); await p.fill('#nameInput', '처음온김밥'); await p.click('#nameOk'); await seen(p, '#doneBg');
  await p.click('#doneClose'); await p.click('#mybar [data-open]');
  const y = async s => (await p.locator(s).boundingBox()).y; assert.ok(await y('#sCrew') < await y('#sInfo'));
  await p.click('#sheetClose'); await p.click('#mybar [data-act=leave]'); await p.context().close();
});
await step('첫 사람이 자리를 잡으면 축하 화면이 뜸', async () => {
  a = await visit('/', { name: '상냥한치즈김밥' });
  await join(a, 'p01'); await seen(a, '#doneBg');
  assert.match(await a.textContent('#doneTitle'), /첫 자리/); await a.click('#doneClose');
});
await step('닉네임이 겹친 두 번째 사람은 남의 자리가 내 것으로 보이지 않고, 새 이름을 권함', async () => {
  b = await visit('/', { name: '상냥한치즈김밥' });
  assert.equal(await b.locator('#mybar').isVisible(), false);
  await join(b, 'p01'); await seen(b, '#nameBg');
  await b.fill('#nameInput', '배고픈떡볶이'); await b.click('#nameOk');
  await b.click('#sJoin'); await seen(b, '#doneBg');
  assert.match(await b.textContent('#doneTitle'), /2명/);
});
await step('두 사람이 채팅을 주고받음', async () => {
  await b.click('#doneBg [data-act="chat"]'); await seen(b, '#chatBg');
  await b.click('[data-act="say"] >> nth=0'); await b.waitForSelector('#cList >> text=1층 로비에서 만나요');
  await a.reload(); await a.waitForSelector('#mybar [data-act="chat"]'); await a.click('#mybar [data-act="chat"]');
  await a.waitForSelector('#cList >> text=1층 로비에서 만나요');
  await a.fill('#chatInput', '좋아요 <b>지금</b> 갈게요'); await a.press('#chatInput', 'Enter');
  await b.waitForSelector('#cList >> text=갈게요', { timeout: 6000 });
  assert.equal(await b.locator('#cList b').count(), 0);
  await a.click('#chatClose'); await b.click('#chatClose');
});
await step('닉네임을 바꾸면 모임의 이름도 바뀜', async () => {
  await a.click('#meChip'); await a.fill('#nameInput', '우리반장'); await a.click('#nameOk');
  await a.waitForSelector('#nameBg', { state: 'hidden' }); await a.click('[role=tab][data-tab=today]');
  assert.match(await a.textContent('#groups'), /우리반장/);
});
await step('서버 응답에 기기 토큰이 없음', async () => {
  const token = await a.evaluate(() => JSON.parse(localStorage.getItem('lt-token')));
  const t = await (await fetch(`${BASE}/api/board?room=sesac-yangcheon`, { headers: { 'x-lunch-token': token } })).text();
  assert.ok(!t.includes(token)); assert.equal(JSON.parse(t).entries.filter(e => e.mine).length, 1);
});
await step('룰렛은 후보 8곳을 돌려 하나를 크게 보여 주고, 누르면 그 가게가 열림', async () => {
  await a.click('[role=tab][data-tab=spin]'); assert.equal(await a.locator('#wheel text').count(), 8);
  await a.focus('#spinBtn'); await a.keyboard.press('Enter'); await seen(a, '#winBg');
  await a.keyboard.press('Escape'); await a.waitForSelector('#winBg', { state: 'hidden' });
  await a.click('#spinBtn'); await seen(a, '#winBg');
  const name = await a.textContent('#winName'); await a.click('#winGo'); await seen(a, '#sheetBg');
  assert.equal(await a.textContent('#sName'), name); await a.click('#sheetClose');
});
await step('움직임을 켠 기기에서 꾹 눌렀다 놓으면 바늘이 가리킨 가게가 당첨됨', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await ctx.route('**/cdn.jsdelivr.net/**', r => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('lt-prefs', JSON.stringify({ name: '신난핫도그', time: '12:30', walk: 12, tab: 'spin' })));
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(BASE); await p.waitForSelector('#wheel text');
  const box = await p.locator('#spinBtn').boundingBox();
  await p.mouse.move(box.x + 60, box.y + 20); await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.up();
  await p.locator('#winBg').waitFor({ state: 'visible', timeout: 12000 });
  // 바늘 바로 아래에 온 칸의 이름이 당첨된 가게인지 화면 각도로 다시 계산
  const [deg, texts, won] = await p.evaluate(() => [parseFloat(document.querySelector('#wheel').style.transform.slice(7)), [...document.querySelectorAll('#wheel text')].map(t => t.textContent), document.querySelector('#winName').textContent]);
  const seg = 360 / texts.length, hit = texts[Math.floor((((-deg % 360) + 360) % 360) / seg)];
  assert.ok(won.startsWith(hit.replace('…', '')), `${won} / ${hit}`);
  await p.click('#winAgain'); await p.click('#soundBtn'); await p.reload(); await p.waitForSelector('#wheel text');
  assert.equal(await p.getAttribute('#soundBtn', 'aria-pressed'), 'false'); await ctx.close();
});
await step('조건에 맞는 가게가 없으면 조건을 풀 수 있음', async () => {
  await a.click('[role=tab][data-tab=find]'); await a.fill('#q', '없는가게'); await a.click('[data-act=reset]');
  assert.equal(await a.textContent('#count'), `${PLACES.length}곳`);
});
await step('연결이 끊기면 알려 주고, 이어지면 사라짐', async () => {
  const wake = () => a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await a.context().setOffline(true); await wake(); await seen(a, '#banner'); assert.match(await a.textContent('#banner'), /끊겼어요/);
  await a.context().setOffline(false); await wake(); await a.waitForSelector('#banner', { state: 'hidden' });
});
await step('처음부터 서버에 못 닿으면 미리보기로 넘어가지 않고 끊김을 알림', async () => {
  const ctx = await browser.newContext(); await ctx.route('**/api/**', r => r.abort()); const p = await ctx.newPage();
  await p.goto(BASE); await p.waitForFunction(() => /끊겼어요/.test(document.querySelector('#banner').textContent)); await ctx.close();
});
await step('취소하면 자리가 빔', async () => {
  await a.click('#mybar [data-act=leave]'); await a.waitForSelector('#mybar', { state: 'hidden' });
});
await step('뒤로 가기는 앱을 나가지 않고 맨 위 창부터 하나씩 닫음. X로 닫아도 기록이 남지 않음', async () => {
  const p = await visit('/?room=test-check'); const url = p.url(), hidden = s => p.waitForSelector(s, { state: 'hidden' });
  await p.click('#list [data-open="p01"]'); await p.click('#sJoin'); await seen(p, '#nameBg');
  await p.evaluate(() => history.back()); await hidden('#nameBg'); assert.ok(await p.locator('#sheetBg').isVisible());
  await p.waitForFunction(() => history.state?.layer); await p.evaluate(() => history.back()); await hidden('#sheetBg'); assert.equal(p.url(), url);
  await p.click('#list [data-open="p01"]'); await p.waitForFunction(() => history.state?.layer);
  assert.ok(await p.evaluate(() => document.querySelector('nav').inert)); // 뒤 화면은 못 누름
  await p.click('#sheetClose'); await p.waitForFunction(() => !history.state?.layer); assert.equal(await p.evaluate(() => document.querySelector('nav').inert), false);
  await p.click('#list [data-open="p02"]'); await p.waitForFunction(() => history.state?.layer); await p.reload(); await p.waitForSelector('#list [data-open]');
  await p.waitForFunction(() => !history.state?.layer); await p.context().close();
});
await step('두 번 눌러도 한 번만 보내고, 취소와 한줄평 삭제는 되돌릴 수 있음', async () => {
  const p = await visit('/?room=test-check', { name: '두번누른김밥' }); let posts = 0;
  await p.route('**/api/board', async r => { if (r.request().postDataJSON()?.action === 'join') { posts++; await new Promise(f => setTimeout(f, 300)); } await r.continue(); });
  await p.click('#list [data-open="p01"]'); await p.evaluate(() => { document.querySelector('#sJoin').click(); document.querySelector('#sJoin').click(); });
  await seen(p, '#doneBg'); assert.equal(posts, 1); await p.click('#doneClose');
  await p.click('#mybar [data-act=leave]'); await p.waitForSelector('#mybar', { state: 'hidden' });
  await p.click('#toast button'); await seen(p, '#mybar'); await p.click('#mybar [data-act=leave]'); await p.waitForSelector('#mybar', { state: 'hidden' });
  await p.click('#list [data-open="p03"]'); await p.click('#sRevToggle'); await p.fill('#sRevMenu', '시험 메뉴'); await p.fill('#sRevPrice', '9000'); await p.click('[data-taste=ok]'); await p.click('#sRevForm [type=submit]');
  await p.waitForSelector('#sRevList >> text=시험 메뉴'); await p.click('#sRevToggle'); await p.click('#sRevDelete'); await p.waitForSelector('#sRevList >> text=시험 메뉴', { state: 'detached' });
  await p.click('#toast button'); await p.waitForSelector('#sRevList >> text=시험 메뉴'); assert.match(await p.textContent('#sRevToggle'), /고치기/);
  await p.context().close();
});
await step('보내다 끊기면 우리말로 알리고, 쓰던 채팅은 그대로 둠', async () => {
  const p = await visit('/?room=test-check', { name: '끊긴라멘' }); await join(p, 'p04'); await p.click('#doneBg [data-act=chat]');
  await p.waitForSelector('#cList >> text=같이 가는 사람끼리만'); await p.fill('#chatInput', '쓰던 말');
  await p.context().setOffline(true); await p.waitForTimeout(4000); assert.ok(await p.locator('#chatBg').isVisible());
  await p.press('#chatInput', 'Enter'); await p.waitForFunction(() => /서버에 닿지 못했어요/.test(document.querySelector('#toast').textContent));
  assert.equal(await p.inputValue('#chatInput'), '쓰던 말'); await p.context().close();
});
await step('별을 누르면 즐겨찾기에 담기고, 모아 보기와 룰렛에 쓰이고, 새로고침해도 남음', async () => {
  const p = await visit('/?room=test-check', { name: '별담은국밥' }); const ids = () => p.locator('#list [data-open]').evaluateAll(l => l.map(b => b.dataset.open).sort());
  await p.click('#favChip'); await p.waitForSelector('#list >> text=아직 즐겨찾기한 가게가 없어요'); await p.click('[data-act=allplaces]');
  await p.click('#list [data-fav="p02"]'); assert.equal(await p.locator('#sheetBg').isVisible(), false); // 별만 눌리고 상세는 안 열림
  await p.click('#list [data-open="p05"]'); await p.click('#sFav [data-fav]'); await p.click('#sheetClose');
  await p.reload(); await p.waitForSelector('#list [data-open]'); await p.click('#favChip'); assert.deepEqual(await ids(), ['p02', 'p05']);
  assert.equal(await p.locator('#wheel text').count(), 2);
  await p.click('#list [data-fav="p02"]'); assert.deepEqual(await ids(), ['p05']); await p.click('#toast button'); assert.deepEqual(await ids(), ['p02', 'p05']);
  await p.context().close();
});
await step('긴 목록은 40곳씩 보여 주고, 이름으로 찾으면 고른 거리보다 멀어도 나옴', async () => {
  const p = await visit('/?room=test-check'); const shown = () => p.locator('#list [data-open]').count(), pho = PLACES.find(x => /247/.test(x.name));
  assert.equal(await shown(), 40); await p.click('#listMore'); assert.ok(await shown() > 40);
  await p.click('#cats button:has-text("아시안")'); assert.ok(await shown() <= 40); await p.click('#cats button:has-text("전체")'); assert.equal(await shown(), 40);
  await p.click('#walkChip'); await p.fill('#walk', '2'); await p.fill('#q', '247'); await p.click(`#list [data-open="${pho.id}"]`); assert.equal(await p.textContent('#sName'), pho.name);
  await p.context().close();
});
await step('새 가게에 NEW가 붙고, 새 소식은 전에 온 사람에게만 닫을 때까지 보임', async () => {
  const fresh = PLACES.filter(x => x.added).length, p = await visit('/?room=test-check'); assert.equal(await p.locator('#news').isVisible(), false); // 처음 온 사람
  const day = readFileSync(new URL('../app.js', import.meta.url), 'utf8').match(/NEWS = \{ id: '([\d-]+)'/)[1]; await p.clock.setFixedTime(new Date(`${day}T03:00:00Z`));
  await p.evaluate(() => localStorage.removeItem('lt-news')); await p.reload(); await p.waitForSelector('#list [data-open]'); await seen(p, '#news');
  await p.click('#newsGo'); assert.equal(await p.locator('#news').isVisible(), false); assert.equal(await p.textContent('#count'), `${fresh}곳`);
  assert.equal(await p.locator('#list .newtag').count(), await p.locator('#list [data-open]').count());
  await p.reload(); await p.waitForSelector('#list [data-open]'); assert.equal(await p.locator('#news').isVisible(), false); assert.equal(await p.textContent('#count'), `${PLACES.length}곳`);
  await p.clock.setFixedTime(new Date(Date.parse(day) + 20 * 86400000)); await p.reload(); await p.waitForSelector('#list [data-open]'); // 기간이 지나면 사라짐
  assert.equal(await p.locator('#newChip').isVisible(), false); assert.equal(await p.locator('#list .newtag').count(), 0); await p.context().close();
});
await step('한줄평에 사진을 올리고, 크게 보고, 고치고, 지울 수 있음. 현황에는 번호만 실림', async () => {
  const p = await visit('/?room=test-check', { name: '사진찍은우동' }), feed = () => fetch(`${BASE}/api/board?room=test-check`).then(r => r.json()).then(d => (d.reviews.p06 || [])[0]);
  const post = photo => fetch(`${BASE}/api/board`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room: 'test-check', token: 'photo-check-token-0001', action: 'review', placeId: 'p09', menu: '시험', taste: 'ok', photo }) });
  const big = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const g = c.getContext('2d'); for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${i * 7 % 360} 70% 60%)`; g.fillRect(i * 61 % 2400, i * 97 % 1800, 90, 90); } return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await p.click('#list [data-open="p06"]'); await p.click('#sRevToggle'); await p.fill('#sRevMenu', '사진 메뉴'); await p.click('[data-taste=good]');
  await p.setInputFiles('#sRevPhoto', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('사진 아님') }); await p.waitForSelector('#toast.show >> text=열 수 없어요');
  await p.setInputFiles('#sRevPhoto', { name: 'a.png', mimeType: 'image/png', buffer: big }); await seen(p, '#sRevPhotoBox'); await p.click('#sRevForm [type=submit]');
  await seen(p, '#sRevList [data-photo]'); const first = (await feed()).photo; assert.match(first, /^[a-f0-9-]{36}$/);
  const img = await fetch(`${BASE}/api/photo?id=${first}`), bytes = Buffer.from(await img.arrayBuffer());
  assert.equal(img.headers.get('content-type'), 'image/jpeg'); assert.ok(bytes.length < 130000); assert.ok(!bytes.includes('Exif'));
  await p.click('#sRevList [data-photo]'); await seen(p, '#photoBg'); await p.waitForFunction(() => document.querySelector('#photoImg').naturalWidth === 960);
  await p.goBack(); await p.waitForSelector('#photoBg', { state: 'hidden' }); assert.ok(await p.isVisible('#sheetBg')); // 뒤로 가기는 사진만 닫음
  await p.click('#sRevToggle'); await p.fill('#sRevMenu', '고친 메뉴'); await p.click('#sRevForm [type=submit]'); await p.waitForSelector('#sRevList >> text=고친 메뉴'); assert.equal((await feed()).photo, first); // 글만 고치면 사진은 그대로
  await p.click('#sRevToggle'); await p.click('#sRevDelete'); await p.waitForSelector('#sRevList [data-photo]', { state: 'detached' }); assert.equal((await fetch(`${BASE}/api/photo?id=${first}`)).status, 404); // 한줄평을 지우면 사진도 지워짐
  await p.click('#toast button'); await seen(p, '#sRevList [data-photo]'); const back = (await feed()).photo; assert.equal((await fetch(`${BASE}/api/photo?id=${back}`)).status, 200);
  await p.click('#sRevToggle'); await p.click('#sRevPhotoRemove'); await p.click('#sRevForm [type=submit]'); await p.waitForSelector('#sRevList [data-photo]', { state: 'detached' });
  assert.equal((await feed()).photo, undefined); assert.equal((await fetch(`${BASE}/api/photo?id=${back}`)).status, 404);
  const exif = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 40]), Buffer.from('Exif\0\0'), Buffer.alloc(300)]).toString('base64');
  for (const bad of [Buffer.from('<svg onload=alert(1)>'.repeat(20)).toString('base64'), exif, bytes.toString('base64').repeat(3), 5]) assert.equal((await post(bad)).status, 400);
  await p.context().close();
});
await step('한줄평 많은 순으로 볼 수 있고, 수가 같으면 가까운 가게가 먼저 나옴', async () => {
  const add = (placeId, n) => fetch(`${BASE}/api/board`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room: 'sort-check', token: `sort-check-token-000${n}`, action: 'review', placeId, menu: '시험', taste: 'ok' }) });
  await add('p98', 1); await add('p98', 2); await add('p22', 1); await add('p08', 1);
  const p = await visit('/?room=sort-check'); await p.selectOption('#sort', 'review');
  const ids = await p.locator('#list [data-open]').evaluateAll(els => els.slice(0, 4).map(e => e.dataset.open));
  assert.deepEqual(ids.slice(0, 3), ['p98', 'p08', 'p22']); assert.equal(PLACES.find(x => x.id === ids[3]).walk, 1);
  await p.reload(); await p.waitForSelector('#list [data-open]'); assert.equal(await p.inputValue('#sort'), 'review'); await p.context().close();
});
await step('화면 폭 320~1280에서 옆으로 넘치지 않음', async () => {
  for (const width of [320, 360, 430, 1280]) {
    const p = await visit('/', { name: '깜짝놀란오므라이스', width });
    for (const t of ['find', 'today', 'spin']) {
      await p.click(`[role=tab][data-tab=${t}]`);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} ${t}`);
    }
    await p.context().close();
  }
});
assert.deepEqual(errors, []);
await browser.close(); server.kill();
console.log(`모두 통과 (${ok.length}개)`);

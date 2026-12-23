{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS = ['전체','한식','중식','일식','양식','분식·간편','버거·샐러드'];
const COLORS = ['#2563eb','#ffffff','#60a5fa','#eff6ff','#1d4ed8','#dbeafe'];
const INK = c => (c === '#2563eb' || c === '#1d4ed8') ? '#ffffff' : '#1e3a8a';
const VOUCHER = 10000;
const TIMES = (() => { const t = []; for (let m = 11 * 60 + 30; m <= 13 * 60 + 30; m += 10) t.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')); return t; })();
const ADJ = ['배고픈','졸린','신난','느긋한','부지런한','수줍은','용감한','다정한','엉뚱한','바쁜','행복한','씩씩한','조용한','명랑한','든든한','배부른','궁금한','날쌘','상냥한','설레는'];
const NOUN = ['수달','판다','고양이','강아지','다람쥐','펭귄','햄스터','코알라','부엉이','고래','여우','토끼','거북이','알파카','오리','고슴도치','너구리','미어캣','두더지','물개'];
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const randomName = (not) => { let n; do { n = pickOne(ADJ) + ' ' + pickOne(NOUN); } while (n === not); return n; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 방, 기기, 내 설정 */
const room = (new URLSearchParams(location.search).get('room') || 'sesac-yangcheon').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'sesac-yangcheon';
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let token = ls.get('lt-token', '');
if (!token) { token = crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36); ls.set('lt-token', token); }
const prefs = Object.assign({ name: '', time: '12:30', walk: 10, cat: '전체', cheap: false, sort: 'near', tab: 'find' }, ls.get('lt-prefs', {}));
const savePrefs = () => ls.set('lt-prefs', prefs);
let firstVisit = false;
if (!prefs.name) { prefs.name = randomName(); firstVisit = true; savePrefs(); }

let places = [];
let board = { entries: [], prices: {}, date: '' };
let mode = 'server'; // server | preview
let query = '';
let dupName = false;
let serverOk = false; // 서버가 한 번이라도 답하면 미리보기로 넘어가지 않음

/* 미리보기: 서버가 없을 때 이 브라우저 안에서만 저장 */
const todayKST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const preview = {
  load() { const d = ls.get('lt-preview', null), date = todayKST(); return d && d.date === date ? d : { date, entries: {}, prices: (d && d.prices) || {} }; },
  view(d) { return { room, date: d.date, entries: Object.values(d.entries).sort((a, b) => a.at - b.at), prices: d.prices, store: 'preview' }; },
  async get() { return this.view(this.load()); },
  async post(b) {
    const d = this.load();
    if (b.action === 'join') {
      if (Object.entries(d.entries).some(([t, e]) => t !== token && e.name === b.name)) throw new Error('오늘 이미 같은 닉네임이 있어요. 다른 닉네임을 써 주세요.');
      d.entries[token] = { name: b.name, placeId: b.placeId, time: b.time, at: Date.now() };
    }
    if (b.action === 'leave') delete d.entries[token];
    if (b.action === 'price') d.prices[b.placeId] = { price: Math.round(b.price), by: b.name || '익명', at: Date.now() };
    ls.set('lt-preview', d);
    return this.view(d);
  },
};

async function api(method, body) {
  if (mode === 'preview') return method === 'GET' ? preview.get() : preview.post(body);
  const res = await fetch(method === 'GET' ? `/api/board?room=${encodeURIComponent(room)}` : '/api/board',
    method === 'GET' ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, token, ...body }) });
  const data = await res.json().catch(() => null);
  if (!data) throw Object.assign(new Error('no api'), { noApi: true });
  if (!res.ok) throw Object.assign(new Error(data.error || '요청을 처리하지 못했어요.'), { server: true });
  serverOk = true;
  return data;
}

function setBanner(t) { $('banner').hidden = !t; $('banner').textContent = t || ''; }
function storeBanner() {
  if (mode === 'preview') setBanner('미리보기 모드예요. 기록은 이 브라우저에만 저장되고, 배포하면 동기들과 함께 보여요.');
  else if (board.store === 'memory') setBanner('저장소가 아직 연결되지 않아 서버가 다시 켜지면 기록이 사라질 수 있어요.');
  else setBanner('');
}
let toastTimer;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400); }

async function refresh() {
  try { board = await api('GET'); }
  catch (e) {
    if (!e.server && !serverOk) { mode = 'preview'; board = await preview.get(); }
    else toast(e.server ? e.message : '연결이 잠시 끊겼어요. 곧 다시 불러올게요');
  }
  storeBanner(); render();
}
async function send(body, okText) {
  try { board = await api('POST', body); if (okText) toast(okText); }
  catch (e) { dupName = /닉네임/.test(e.message); toast(e.message); return false; }
  storeBanner(); render(); return true;
}

/* 계산 */
const placeById = id => places.find(p => p.id === id);
const priceOf = id => board.prices?.[id]?.price ?? null;
const myEntry = () => prefs.name ? board.entries.find(e => e.name === prefs.name) : null;
const goingTo = id => board.entries.filter(e => e.placeId === id);
function filtered() {
  const q = query.trim().toLowerCase();
  const list = places.filter(p => p.walk <= prefs.walk
    && (prefs.cat === '전체' || p.cat === prefs.cat)
    && (!prefs.cheap || (priceOf(p.id) != null && priceOf(p.id) <= VOUCHER))
    && (!q || p.name.toLowerCase().includes(q)));
  const hot = id => goingTo(id).length;
  if (prefs.sort === 'hot') list.sort((a, b) => hot(b.id) - hot(a.id) || a.walk - b.walk);
  else if (prefs.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  else list.sort((a, b) => a.walk - b.walk || a.name.localeCompare(b.name, 'ko'));
  return list;
}
function groups() {
  const g = new Map();
  for (const e of board.entries) { if (!placeById(e.placeId)) continue; (g.get(e.placeId) || g.set(e.placeId, []).get(e.placeId)).push(e); }
  return [...g.entries()].sort((a, b) => b[1].length - a[1].length || a[1][0].at - b[1][0].at);
}
function priceTag(id) {
  const n = priceOf(id);
  if (n == null) return '';
  return n > VOUCHER ? `<span class="tag over">${n.toLocaleString()}원 · ${(n - VOUCHER).toLocaleString()}원 더 내요</span>` : `<span class="tag ok">${n.toLocaleString()}원 · 식권으로 해결</span>`;
}
const searchName = p => '양천구 ' + p.name;
const naverUrl = p => 'https://map.naver.com/p/search/' + encodeURIComponent(searchName(p));
const kakaoUrl = p => 'https://map.kakao.com/?q=' + encodeURIComponent(searchName(p));

/* 화면 */
function render() {
  const me = myEntry();
  $('meChip').textContent = prefs.name;
  $('date').textContent = board.date ? board.date.slice(5).replace('-', '월 ') + '일' : '';
  $('walkv').textContent = prefs.walk;

  const list = filtered();
  $('count').textContent = `${list.length}곳 · 가게를 누르면 리뷰와 출발 시간을 볼 수 있어요`;
  $('list').innerHTML = list.map(p => {
    const n = goingTo(p.id).length, chosen = me && me.placeId === p.id;
    return `<li><button type="button" class="card${chosen ? ' chosen' : ''}" data-open="${esc(p.id)}">
      <span class="nm">${esc(p.name)}</span>
      <span class="go">${chosen ? '내 선택' : n ? n + '명 가요' : ''}</span>
      <span class="tags"><span class="tag">${esc(p.cat)}</span><span class="tag">도보 약 ${p.walk}분</span>${priceTag(p.id)}</span>
    </button></li>`;
  }).join('') || `<li class="empty"><p><b>조건에 맞는 가게가 없어요.</b></p><p class="muted">검색어나 조건을 바꿔 보세요.</p></li>`;

  const gs = groups();
  $('tabCount').textContent = board.entries.length ? `(${board.entries.length})` : '';
  $('noGroups').hidden = gs.length > 0;
  $('groups').innerHTML = gs.map(([id, ents]) => {
    const p = placeById(id), joined = me && me.placeId === id;
    const times = [...new Set(ents.map(e => e.time).filter(Boolean))].sort();
    return `<li class="group">
      <button type="button" class="nm" data-open="${esc(id)}">${esc(p.name)}</button><span class="cnt">${ents.length}명</span>
      <p class="muted">${esc(p.cat)} · 도보 약 ${p.walk}분${times.length ? ' · ' + times.map(esc).join(', ') + ' 출발' : ''}</p>
      <div class="people">${ents.map(e => `<span class="${e.name === prefs.name ? 'me' : ''}">${esc(e.name)}${e.time ? ' ' + esc(e.time) : ''}</span>`).join('')}</div>
      <div class="acts">${joined ? '<span class="muted"><b>나도 이 모임에 있어요</b></span>' : `<button type="button" data-open="${esc(id)}">나도 갈래요</button>`}</div>
    </li>`;
  }).join('');

  const bar = $('mybar');
  if (me && placeById(me.placeId)) {
    const p = placeById(me.placeId), with_ = goingTo(me.placeId).length - 1;
    bar.innerHTML = `<span class="txt"><b>${esc(p.name)}</b>${me.time ? ' · ' + esc(me.time) + ' 출발' : ''}${with_ > 0 ? ` · ${with_}명과 함께` : ' · 아직 혼자예요'}</span>
      <span class="acts"><button type="button" data-open="${esc(p.id)}">바꾸기</button><button type="button" data-act="leave">취소</button></span>`;
  } else {
    bar.innerHTML = `<span class="txt">${esc(prefs.name)}님, 오늘은 어디 갈까요?</span>
      <span class="acts"><button type="button" class="primary" data-act="gospin">룰렛 돌리기</button></span>`;
  }
  drawWheel();
  if (openId) fillSheet(openId);
}

function renderCats() {
  $('cats').innerHTML = CATS.map(c => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${prefs.cat === c}">${esc(c)}</button>`).join('');
}
function setTab(t) {
  prefs.tab = t; savePrefs();
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('[data-panel]').forEach(s => s.classList.toggle('on', s.dataset.panel === t));
  if (t === 'spin') requestAnimationFrame(drawWheel);
}

/* 상세 창 */
let openId = null, sheetTime = prefs.time, lastFocus = null;
function fillSheet(id) {
  const p = placeById(id); if (!p) return;
  const me = myEntry(), mine = me && me.placeId === id, ents = goingTo(id);
  $('sBadges').innerHTML = `<span class="tag">${esc(p.cat)}</span><span class="tag">도보 약 ${p.walk}분</span>${priceTag(id)}`;
  $('sName').textContent = p.name;
  $('sAddr').textContent = '서울 ' + p.addr;
  $('sPeople').innerHTML = ents.length ? ents.map(e => `<span class="${e.name === prefs.name ? 'me' : ''}">${esc(e.name)}${e.time ? ' ' + esc(e.time) : ''}</span>`).join('') : '<span class="muted bg-transparent p-0">아직 없어요. 첫 번째로 가 보세요.</span>';
  $('sTimes').innerHTML = TIMES.map(t => `<button type="button" data-time="${t}" aria-pressed="${t === sheetTime}">${t}</button>`).join('');
  const join = $('sJoin');
  join.classList.toggle('leave', !!(mine && me.time === sheetTime));
  join.textContent = mine ? (me.time === sheetTime ? '여기 가는 중 · 취소하기' : `${sheetTime} 출발로 바꾸기`) : (me ? '이 가게로 바꾸기' : '여기로 갈래요');
  join.dataset.mode = mine && me.time === sheetTime ? 'leave' : 'join';
  $('sNaver').href = naverUrl(p);
  $('sKakao').href = kakaoUrl(p);
  const pr = board.prices?.[id];
  $('sPriceNow').textContent = pr ? `${pr.by}님이 남긴 메모: ${pr.price.toLocaleString()}원` : '아직 메모가 없어요. 대표 메뉴 가격을 남기면 다른 동기에게도 보여요.';
}
function openSheet(id) {
  openId = id; lastFocus = document.activeElement;
  const me = myEntry(); sheetTime = me && me.placeId === id && me.time ? me.time : prefs.time;
  $('sPrice').value = '';
  fillSheet(id);
  $('sheetBg').hidden = false; document.body.style.overflow = 'hidden';
  $('sheetClose').focus();
}
function closeSheet() {
  $('sheetBg').hidden = true; document.body.style.overflow = ''; openId = null;
  lastFocus?.focus?.();
}

/* 닉네임: 처음엔 랜덤으로 정하고, 언제든 바꿀 수 있음 */
function openName(suggest) {
  $('nameInput').value = suggest || prefs.name; $('nameBg').hidden = false; $('nameInput').focus(); $('nameInput').select();
}
const closeName = () => { $('nameBg').hidden = true; };
$('reroll').addEventListener('click', () => { $('nameInput').value = randomName($('nameInput').value); });
$('nameClose').addEventListener('click', closeName);
$('nameBg').addEventListener('click', e => { if (e.target === $('nameBg')) closeName(); });
$('nameForm').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('nameInput').value.replace(/[<>]/g, '').trim().slice(0, 12);
  if (!v) { $('nameInput').focus(); return; }
  if (v === prefs.name) { closeName(); return; }
  const was = myEntry(), old = prefs.name;
  prefs.name = v; savePrefs();
  if (was) {
    const ok = await send({ action: 'join', name: v, placeId: was.placeId, time: was.time });
    if (!ok) { prefs.name = old; savePrefs(); render(); return; } // 같은 닉네임이 있으면 그대로 둠
  }
  closeName(); toast(`이제 ${v}님이에요`); render();
});

/* 클릭 */
document.addEventListener('click', e => {
  const b = e.target.closest('button, [data-open]'); if (!b) return;
  if (b.dataset.open) return openSheet(b.dataset.open);
  if (b.dataset.tab) return setTab(b.dataset.tab);
  if (b.dataset.cat) { prefs.cat = b.dataset.cat; savePrefs(); renderCats(); render(); return; }
  if (b.dataset.time) { sheetTime = b.dataset.time; prefs.time = sheetTime; savePrefs(); fillSheet(openId); return; }
  const act = b.dataset.act;
  if (act === 'leave') send({ action: 'leave' }, '오늘 선택을 취소했어요');
    if (act === 'gospin') { setTab('spin'); document.querySelector('[data-panel="spin"]').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
});
$('sheetClose').addEventListener('click', closeSheet);
$('sheetBg').addEventListener('click', e => { if (e.target === $('sheetBg')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('nameBg').hidden) closeName(); else if (!$('sheetBg').hidden) closeSheet(); } });
$('sJoin').addEventListener('click', async () => {
  const p = placeById(openId);
  if ($('sJoin').dataset.mode === 'leave') { if (await send({ action: 'leave' }, '오늘 선택을 취소했어요')) closeSheet(); return; }
  if (await send({ action: 'join', name: prefs.name, placeId: openId, time: sheetTime }, `${p.name}, ${sheetTime} 출발로 정했어요`)) closeSheet();
  else if (dupName) openName(randomName(prefs.name));
});
$('sPriceForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = Number($('sPrice').value);
  if (!(v >= 1000 && v <= 100000)) { toast('가격은 1,000원에서 100,000원 사이로 적어 주세요'); return; }
  send({ action: 'price', placeId: openId, price: v, name: prefs.name }, '가격 메모를 남겼어요').then(ok => { if (ok) $('sPrice').value = ''; });
});
$('meChip').addEventListener('click', () => openName());
$('share').addEventListener('click', () => {
  const url = location.origin + location.pathname + '?room=' + encodeURIComponent(room);
  navigator.clipboard.writeText(url).then(() => toast('방 링크를 복사했어요. 단톡방에 붙여 넣으세요')).catch(() => toast('복사가 막혔어요. 주소창의 링크를 공유해 주세요'));
});
$('q').addEventListener('input', e => { query = e.target.value; render(); });
$('sort').addEventListener('change', e => { prefs.sort = e.target.value; savePrefs(); render(); });
$('walk').addEventListener('input', e => { prefs.walk = +e.target.value; savePrefs(); render(); });
$('cheap').addEventListener('change', e => { prefs.cheap = e.target.checked; savePrefs(); render(); });

/* 룰렛 */
const cv = $('wheel'), ctx = cv.getContext('2d');
let angle = 0, spinning = false;
function drawWheel() {
  const r = cv.clientWidth, dpr = devicePixelRatio || 1;
  if (!r) return;
  if (cv.width !== Math.round(r * dpr)) cv.width = cv.height = Math.round(r * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r, r);
  const p = filtered(), c = r / 2, rad = c - 6;
  ctx.beginPath(); ctx.arc(c, c, rad + 4, 0, Math.PI * 2); ctx.fillStyle = '#1e40af'; ctx.fill();
  if (p.length) {
    const seg = Math.PI * 2 / p.length, fs = Math.max(9, Math.min(15, r / 26, seg * rad * 0.55));
    p.forEach((it, i) => {
      const a0 = angle + i * seg - Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, rad, a0, a0 + seg); ctx.closePath();
      ctx.fillStyle = COLORS[i % COLORS.length]; ctx.fill();
      ctx.save(); ctx.translate(c, c); ctx.rotate(a0 + seg / 2);
      ctx.fillStyle = INK(COLORS[i % COLORS.length]); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + fs + 'px "Noto Sans KR", sans-serif';
      let t = it.name; while (ctx.measureText(t).width > rad - r * 0.14 && t.length > 2) t = t.slice(0, -2) + '…';
      ctx.fillText(t, rad - 10, 0); ctx.restore();
    });
  }
  ctx.beginPath(); ctx.arc(c, c, r * 0.08, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#1e40af'; ctx.stroke();
}
const wheelObserver = new ResizeObserver(drawWheel); wheelObserver.observe(cv);
$('spinBtn').addEventListener('click', () => {
  const p = filtered(); if (spinning || !p.length) { if (!p.length) toast('조건에 맞는 가게가 없어요'); return; }
  spinning = true; $('spinBtn').disabled = true; $('pick').textContent = '두구두구…';
  const seg = Math.PI * 2 / p.length, idx = Math.floor(Math.random() * p.length);
  const target = -(idx * seg + seg / 2) + (Math.random() - 0.5) * seg * 0.7;
  let delta = target - (angle % (Math.PI * 2)); while (delta < 0) delta += Math.PI * 2;
  const total = delta + Math.PI * 2 * (reduce ? 0 : 5), start = angle, dur = reduce ? 1 : 3200, t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    angle = start + total * (1 - (1 - k) ** 4); drawWheel();
    if (k < 1) return requestAnimationFrame(step);
    spinning = false; $('spinBtn').disabled = false;
    const it = p[idx];
    $('pick').innerHTML = `<b>${esc(it.name)}</b> · 도보 약 ${it.walk}분<br><button type="button" data-open="${esc(it.id)}">가게 보기</button>`;
  };
  requestAnimationFrame(step);
});

/* 시작 */
async function start() {
  $('walk').value = prefs.walk; $('cheap').checked = prefs.cheap; $('sort').value = prefs.sort;
  renderCats(); setTab(prefs.tab || 'find');
  try { places = await (await fetch('places.json')).json(); } catch { setBanner('가게 목록을 불러오지 못했어요. 새로고침해 주세요.'); }
  await refresh();
  if (firstVisit) toast(`닉네임은 ${prefs.name}(으)로 정했어요. 위에서 바꿀 수 있어요`);
  setInterval(() => { if (document.visibilityState === 'visible' && mode === 'server') refresh(); }, 10000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && mode === 'server') refresh(); });
}
start();
}

{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS = ['한식','중식','일식','양식','분식·간편','버거·샐러드'];
const COLORS = ['#ffc83d','#ffffff','#ff8a5b','#ffe7a3','#f4b6a6','#fff3d6'];
const VOUCHER = 10000;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 방, 기기, 내 설정 */
const params = new URLSearchParams(location.search);
const room = (params.get('room') || 'sesac-yangcheon').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'sesac-yangcheon';
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let token = ls.get('lt-token', '');
if (!token) { token = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); ls.set('lt-token', token); }
const prefs = Object.assign({ name: '', time: '12:30', walk: 10, cats: [], cheap: false }, ls.get('lt-prefs', {}));
const savePrefs = () => ls.set('lt-prefs', prefs);

let places = [];
let board = { entries: [], prices: {}, date: '' };
let mode = 'server'; // server | preview

/* 서버가 없을 때(미리보기) 이 브라우저 안에서만 저장하는 가짜 서버 */
const todayKST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const preview = {
  load() {
    const d = ls.get('lt-preview', null);
    const date = todayKST();
    const data = d && d.date === date ? d : { date, entries: {}, prices: (d && d.prices) || {} };
    return data;
  },
  view(data) {
    return { room, date: data.date, entries: Object.values(data.entries).sort((a, b) => a.at - b.at), prices: data.prices, store: 'preview' };
  },
  async get() { return this.view(this.load()); },
  async post(body) {
    const data = this.load();
    if (body.action === 'join') {
      const dup = Object.entries(data.entries).find(([t, e]) => t !== token && e.name === body.name);
      if (dup) throw new Error('오늘 이미 같은 닉네임이 있어요. 다른 닉네임을 써 주세요.');
      data.entries[token] = { name: body.name, placeId: body.placeId, time: body.time, at: Date.now() };
    }
    if (body.action === 'leave') delete data.entries[token];
    if (body.action === 'price') data.prices[body.placeId] = { price: Math.round(body.price), by: body.name || '익명', at: Date.now() };
    ls.set('lt-preview', data);
    return this.view(data);
  },
};

async function api(method, body) {
  if (mode === 'preview') return method === 'GET' ? preview.get() : preview.post(body);
  const opt = method === 'GET' ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, token, ...body }) };
  const res = await fetch(method === 'GET' ? `/api/board?room=${encodeURIComponent(room)}` : '/api/board', opt);
  const data = await res.json().catch(() => null);
  if (!data) throw Object.assign(new Error('no api'), { noApi: true });
  if (!res.ok) throw new Error(data.error || '요청을 처리하지 못했어요.');
  return data;
}

function setBanner(text) { $('banner').hidden = !text; $('banner').textContent = text || ''; }

async function refresh() {
  try {
    board = await api('GET');
    if (mode === 'server' && board.store === 'memory') setBanner('저장소가 아직 연결되지 않아 서버를 다시 켜면 기록이 사라져요. README의 저장소 연결 단계를 확인해 주세요.');
  } catch (e) {
    if (e.noApi || e instanceof TypeError) {
      mode = 'preview';
      setBanner('미리보기 모드예요. 지금 기록은 이 브라우저에만 저장되고, 배포하면 동기들과 함께 보여요.');
      board = await preview.get();
    } else setBanner(e.message);
  }
  render();
}

async function send(body) {
  try {
    board = await api('POST', body);
    if (mode === 'server') setBanner(board.store === 'memory' ? '저장소가 아직 연결되지 않아 서버를 다시 켜면 기록이 사라져요.' : '');
  } catch (e) { setBanner(e.message); }
  render();
}

/* 계산 */
const placeById = id => places.find(p => p.id === id);
const priceOf = id => board.prices?.[id]?.price ?? null;
const myEntry = () => prefs.name ? board.entries.find(e => e.name === prefs.name) : null; // 닉네임은 하루에 한 명만 쓸 수 있음
function filtered() {
  return places.filter(p => p.walk <= prefs.walk
    && (!prefs.cats.length || prefs.cats.includes(p.cat))
    && (!prefs.cheap || (priceOf(p.id) != null && priceOf(p.id) <= VOUCHER)));
}
function groups() {
  const g = new Map();
  for (const e of board.entries) {
    if (!placeById(e.placeId)) continue;
    if (!g.has(e.placeId)) g.set(e.placeId, []);
    g.get(e.placeId).push(e);
  }
  return [...g.entries()].sort((a, b) => b[1].length - a[1].length || a[1][0].at - b[1][0].at);
}
const priceText = id => {
  const n = priceOf(id);
  if (n == null) return '';
  return n > VOUCHER ? `대표 메뉴 ${n.toLocaleString()}원 <span class="over">+${(n - VOUCHER).toLocaleString()}원</span>` : `대표 메뉴 ${n.toLocaleString()}원, 식권으로 해결`;
};
const mapUrl = p => 'https://map.kakao.com/?q=' + encodeURIComponent('서울 ' + p.addr + ' ' + p.name);

/* 화면 */
function render() {
  $('date').textContent = board.date ? board.date.replace(/-/g, '.') + ' 기준' : '';
  const me = myEntry();
  const mine = $('mine');
  if (me && placeById(me.placeId)) {
    const p = placeById(me.placeId);
    mine.hidden = false;
    mine.innerHTML = `<span>${esc(prefs.name)}님은 <b>${esc(p.name)}</b>${me.time ? ` · ${esc(me.time)} 출발` : ''}</span><button type="button" data-act="leave">취소</button>`;
  } else mine.hidden = true;

  const gs = groups();
  $('noGroups').hidden = gs.length > 0;
  $('groups').innerHTML = gs.map(([id, list]) => {
    const p = placeById(id);
    const times = [...new Set(list.map(e => e.time).filter(Boolean))].sort();
    const joined = me && me.placeId === id;
    return `<li>
      <span class="nm">${esc(p.name)}</span><span class="cnt">${list.length}명</span>
      <span class="muted" style="grid-column:1/-1">${esc(p.cat)} · 도보 약 ${p.walk}분${times.length ? ' · ' + times.map(esc).join(', ') + ' 출발' : ''}${priceOf(id) != null ? ' · ' + priceText(id) : ''}</span>
      <span class="people">${list.map(e => `<span class="${e.name === prefs.name ? 'me' : ''}">${esc(e.name)}</span>`).join('')}</span>
      <span class="row" style="grid-column:1/-1">${joined ? '<span class="going">함께 가요</span>' : `<button type="button" data-act="join" data-id="${esc(id)}">나도 갈래요</button>`}
        <a class="muted" href="${esc(mapUrl(p))}" target="_blank" rel="noopener">지도</a></span>
    </li>`;
  }).join('');

  const counts = new Map(gs.map(([id, l]) => [id, l.length]));
  const list = filtered();
  $('count').textContent = `${list.length}곳`;
  $('walkv').textContent = prefs.walk;
  $('list').innerHTML = list.map(p => {
    const n = counts.get(p.id) || 0;
    const joined = me && me.placeId === p.id;
    return `<li data-id="${esc(p.id)}">
      <span class="nm">${esc(p.name)}</span>
      ${joined ? '<span class="going">선택함</span>' : `<button type="button" data-act="join" data-id="${esc(p.id)}">여기 갈래요</button>`}
      <span class="meta">
        <span>${esc(p.cat)} · 도보 약 ${p.walk}분</span>
        ${n ? `<span class="going">${n}명 가요</span>` : ''}
        ${priceOf(p.id) != null ? `<span>${priceText(p.id)}</span>` : ''}
        <a href="${esc(mapUrl(p))}" target="_blank" rel="noopener">지도</a>
        <span class="pricebox"><input type="number" inputmode="numeric" min="1000" max="100000" step="500" placeholder="가격 메모" aria-label="${esc(p.name)} 대표 메뉴 가격"><button type="button" class="ghost" data-act="price" data-id="${esc(p.id)}">저장</button></span>
      </span>
    </li>`;
  }).join('') || '<li class="muted">조건에 맞는 가게가 없어요. 조건을 넓혀 주세요.</li>';
  drawWheel();
}

function renderCats() {
  $('cats').innerHTML = CATS.map(c => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${prefs.cats.includes(c)}">${esc(c)}</button>`).join('');
}

/* 이벤트 */
function needName() {
  prefs.name = $('name').value.trim().slice(0, 12);
  savePrefs();
  if (!prefs.name) { setBanner('닉네임을 먼저 적어 주세요.'); $('name').focus(); return false; }
  return true;
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'join' && needName()) send({ action: 'join', name: prefs.name, placeId: b.dataset.id, time: prefs.time });
  if (act === 'leave') send({ action: 'leave' });
  if (act === 'price') {
    const input = b.parentElement.querySelector('input');
    const v = Number(input.value);
    if (!(v >= 1000 && v <= 100000)) { setBanner('가격은 1,000원에서 100,000원 사이로 적어 주세요.'); return; }
    send({ action: 'price', placeId: b.dataset.id, price: v, name: prefs.name });
  }
  if (b.dataset.cat) {
    const c = b.dataset.cat;
    prefs.cats = prefs.cats.includes(c) ? prefs.cats.filter(x => x !== c) : [...prefs.cats, c];
    b.setAttribute('aria-pressed', prefs.cats.includes(c));
    savePrefs(); render();
  }
});
$('name').addEventListener('change', () => { prefs.name = $('name').value.trim().slice(0, 12); savePrefs(); render(); });
$('time').addEventListener('change', e => { prefs.time = e.target.value; savePrefs(); });
$('walk').addEventListener('input', e => { prefs.walk = +e.target.value; savePrefs(); render(); });
$('cheap').addEventListener('change', e => { prefs.cheap = e.target.checked; savePrefs(); render(); });

/* 룰렛 */
const cv = $('wheel'), ctx = cv.getContext('2d');
let angle = 0, spinning = false, lastPick = null;
function drawWheel() {
  const r = cv.clientWidth, dpr = devicePixelRatio || 1;
  if (!r) return;
  if (cv.width !== Math.round(r * dpr)) cv.width = cv.height = Math.round(r * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r, r);
  const p = filtered(), c = r / 2, rad = c - 6;
  ctx.beginPath(); ctx.arc(c, c, rad + 4, 0, Math.PI * 2); ctx.fillStyle = '#1d1310'; ctx.fill();
  if (p.length) {
    const seg = Math.PI * 2 / p.length, fs = Math.max(9, Math.min(15, r / 26, seg * rad * 0.55));
    p.forEach((it, i) => {
      const a0 = angle + i * seg - Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, rad, a0, a0 + seg); ctx.closePath();
      ctx.fillStyle = COLORS[i % COLORS.length]; ctx.fill();
      ctx.save(); ctx.translate(c, c); ctx.rotate(a0 + seg / 2);
      ctx.fillStyle = '#1d1310'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + fs + 'px "Noto Sans KR", sans-serif';
      let t = it.name; while (ctx.measureText(t).width > rad - r * 0.14 && t.length > 2) t = t.slice(0, -2) + '…';
      ctx.fillText(t, rad - 10, 0); ctx.restore();
    });
  }
  ctx.beginPath(); ctx.arc(c, c, r * 0.08, 0, Math.PI * 2); ctx.fillStyle = '#e8452c'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#1d1310'; ctx.stroke();
}
const wheelObserver = new ResizeObserver(drawWheel); wheelObserver.observe(cv);
$('spin').addEventListener('click', () => {
  const p = filtered(); if (spinning || !p.length) return;
  spinning = true; $('spin').disabled = true; $('pick').textContent = '두구두구…';
  const seg = Math.PI * 2 / p.length, idx = Math.floor(Math.random() * p.length);
  const target = -(idx * seg + seg / 2) + (Math.random() - 0.5) * seg * 0.7;
  let delta = target - (angle % (Math.PI * 2)); while (delta < 0) delta += Math.PI * 2;
  const total = delta + Math.PI * 2 * (reduce ? 0 : 5), start = angle, dur = reduce ? 1 : 3200, t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    angle = start + total * (1 - (1 - k) ** 4); drawWheel();
    if (k < 1) return requestAnimationFrame(step);
    spinning = false; $('spin').disabled = false; lastPick = p[idx];
    $('pick').innerHTML = `${esc(lastPick.name)} · 도보 약 ${lastPick.walk}분 <button type="button" data-act="join" data-id="${esc(lastPick.id)}">여기 갈래요</button>`;
  };
  requestAnimationFrame(step);
});

/* 시작 */
function fillTimes() {
  const ts = [];
  for (let m = 11 * 60 + 30; m <= 13 * 60 + 30; m += 10) ts.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  $('time').innerHTML = ts.map(t => `<option ${t === prefs.time ? 'selected' : ''}>${t}</option>`).join('');
}
async function start() {
  $('roomName').textContent = room;
  $('name').value = prefs.name; $('walk').value = prefs.walk; $('cheap').checked = prefs.cheap;
  fillTimes(); renderCats();
  try { places = await (await fetch('places.json')).json(); } catch { setBanner('가게 목록을 불러오지 못했어요.'); }
  await refresh();
  setInterval(() => { if (document.visibilityState === 'visible' && mode === 'server') refresh(); }, 10000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && mode === 'server') refresh(); });
}
start();
}

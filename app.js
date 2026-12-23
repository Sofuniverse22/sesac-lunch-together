{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS = ['전체','한식','중식','일식','양식','분식·간편','버거·샐러드'];
const COLORS = ['#3182f6','#e8f3ff','#1b64da','#ffffff','#64a8ff','#d6e9ff'];
const INK = c => ['#3182f6','#1b64da','#64a8ff'].includes(c) ? '#ffffff' : '#1b64da';
// 캠퍼스 설정: 새 캠퍼스는 여기에 한 줄 추가하고 가게 목록 파일을 만들면 돼요.
const CAMPUSES = [
  { id: 'yangcheon', name: '양천캠퍼스', area: '양천구청', places: 'places.json', voucher: 10000, room: 'sesac-yangcheon', ready: true },
];
const CAMPUS = CAMPUSES.find(c => c.ready) || CAMPUSES[0];
const VOUCHER = CAMPUS.voucher;
const EMOJI = {'한식':'🍚','중식':'🥟','일식':'🍣','양식':'🍝','분식·간편':'🍙','버거·샐러드':'🍔'};
const AVC = ['#3182f6','#1b64da','#4b96fb','#2a6fdb','#5aa2ff','#1957c2'];
function avatar(name, cls = 'size-8 text-[13px]') {
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  const ch = String(name).trim()[0] || '?';
  return `<span class="grid ${cls} shrink-0 place-items-center rounded-full font-bold text-white ring-2 ring-white" style="background:${AVC[h % AVC.length]}">${esc(ch)}</span>`;
}
const chevron = '<svg class="size-5 shrink-0 text-[#c4cad1]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const TIMES = (() => { const t = []; for (let m = 11 * 60 + 30; m <= 13 * 60 + 30; m += 10) t.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')); return t; })();
const ADJ = ['상냥한','춤추는','유쾌한','졸린','수줍은','서핑하는','쇼핑하는','달리는','근엄한','고독한','진지한','배고픈','신난','느긋한','용감한','엉뚱한','산책하는','노래하는','꾸벅이는','씩씩한','반짝이는','설레는','낮잠자는','굉장한','춤추던','명랑한','뒹구는','깜짝놀란'];
const FOOD = ['치즈김밥','김치찌개','계란말이','떡볶이','탕수육','된장찌개','마라샹궈','볶음밥','칼국수','순두부','비빔밥','돈까스','제육볶음','쌀국수','짜장면','짬뽕','군만두','우동','라멘','냉면','오므라이스','부대찌개','치킨무','주먹밥','핫도그','샐러드','햄버거','순대','소룡포','잔치국수'];
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const randomName = (not) => { let n; do { n = pickOne(ADJ) + pickOne(FOOD); } while (n === not); return n; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 방, 기기, 내 설정 */
const room = (new URLSearchParams(location.search).get('room') || CAMPUS.room).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || CAMPUS.room;
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let token = ls.get('lt-token', '');
if (!token) { token = crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36); ls.set('lt-token', token); }
const nostat = ls.get('lt-nostat', false) === true; // 통계 화면(stats.html)에서 이 기기를 측정에서 뺐는지
const prefs = Object.assign({ name: '', time: '12:30', walk: 10, cat: '전체', cheap: false, sort: 'near', tab: 'find' }, ls.get('lt-prefs', {}));
const savePrefs = () => ls.set('lt-prefs', prefs);
let firstVisit = false;
if (!prefs.name) { prefs.name = randomName(); firstVisit = true; savePrefs(); }

let places = [];
let board = { entries: [], prices: {}, reviews: {}, chat: {}, naver: {}, date: '' };
let mode = 'server'; // server | preview
let query = '';
let dupName = false;
let serverOk = false; // 서버가 한 번이라도 답하면 미리보기로 넘어가지 않음

/* 미리보기: 서버가 없을 때 이 브라우저 안에서만 저장 */
const todayKST = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const preview = {
  load() { const d = ls.get('lt-preview', null), date = todayKST(); return d && d.date === date ? { naver: {}, reviews: {}, chat: {}, ...d } : { date, entries: {}, chat: {}, prices: (d && d.prices) || {}, reviews: (d && d.reviews) || {}, naver: (d && d.naver) || {} }; },
  view(d) { return { room, date: d.date, entries: Object.values(d.entries).sort((a, b) => a.at - b.at), prices: d.prices, reviews: Object.fromEntries(Object.entries(d.reviews).map(([k, r]) => [k, [r]])), chat: Object.fromEntries(Object.entries(d.chat).map(([k, v]) => [k, v.length]).filter(([, n]) => n)), naver: d.naver, store: 'preview' }; },
  async get() { return this.view(this.load()); },
  async post(b) {
    const d = this.load();
    if (b.action === 'join') {
      if (Object.entries(d.entries).some(([t, e]) => t !== token && e.name === b.name)) throw new Error('오늘 이미 같은 닉네임이 있어요. 다른 닉네임을 써 주세요.');
      d.entries[token] = { name: b.name, placeId: b.placeId, time: b.time, at: Date.now() };
    }
    if (b.action === 'leave') { const was = d.entries[token]; delete d.entries[token]; if (was && !Object.values(d.entries).some(e => e.placeId === was.placeId)) delete d.chat[was.placeId]; }
    if (b.action === 'review') {
      if (!b.menu || !b.taste) throw new Error(!b.menu ? '먹은 메뉴를 적어 주세요.' : '맛이 어땠는지 골라 주세요.');
      d.reviews[b.placeId] = { name: b.name || '익명', menu: b.menu, price: b.price == null ? null : Math.round(b.price), taste: b.taste, text: b.text || '', at: Date.now() };
    }
    if (b.action === 'unreview') delete d.reviews[b.placeId];
    if (b.action === 'chat' || b.action === 'say' || b.action === 'unsay') {
      if (d.entries[token]?.placeId !== b.placeId) throw new Error('이 가게에 가기로 한 사람만 채팅할 수 있어요.');
      const list = d.chat[b.placeId] ||= [];
      if (b.action === 'say') list.push({ id: Date.now().toString(36), name: d.entries[token].name, text: String(b.text).slice(0, 200), at: Date.now(), mine: true });
      if (b.action === 'unsay') d.chat[b.placeId] = list.filter(m => m.id !== b.id);
      ls.set('lt-preview', d);
      return { placeId: b.placeId, date: d.date, messages: d.chat[b.placeId] };
    }
    if (b.action === 'price') d.prices[b.placeId] = { price: Math.round(b.price), by: b.name || '익명', at: Date.now() };
    if (b.action === 'naver') d.naver[b.placeId] = { id: b.naverId, by: b.name || '익명' };
    ls.set('lt-preview', d);
    return this.view(d);
  },
};

async function api(method, body) {
  if (mode === 'preview') return method === 'GET' ? preview.get() : preview.post(body);
  const res = await fetch(method === 'GET' ? `/api/board?room=${encodeURIComponent(room)}` : '/api/board',
    method === 'GET' ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, token, nostat, ...body }) });
  const data = await res.json().catch(() => null);
  if (!data) throw Object.assign(new Error('no api'), { noApi: true });
  if (!res.ok) throw Object.assign(new Error(data.error || '요청을 처리하지 못했어요.'), { server: true });
  serverOk = true;
  return data;
}

/* 이용 기록: 기기마다 하루에 행동별로 한 번만 보냄. 실패해도 화면에는 알리지 않음 */
async function track(event) {
  if (mode !== 'server' || nostat) return;
  const day = `${room}:${todayKST()}`, saved = ls.get('lt-tracked', null);
  const done = saved?.day === day ? saved.done : [];
  if (done.includes(event)) return;
  ls.set('lt-tracked', { day, done: [...done, event] });
  try { await api('POST', { action: 'track', event }); }
  catch { const now = ls.get('lt-tracked', null); if (now?.day === day) ls.set('lt-tracked', { day, done: now.done.filter(e => e !== event) }); }
}

function setBanner(t) { $('banner').hidden = !t; $('banner').textContent = t || ''; }
function storeBanner() {
  setBanner('');
}
let toastTimer;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400); }

let lastBoard = '';
async function refresh() {
  try { board = await api('GET'); }
  catch (e) {
    if (!e.server && !serverOk) { mode = 'preview'; board = await preview.get(); }
    else toast(e.server ? e.message : '연결이 잠시 끊겼어요. 곧 다시 불러올게요');
  }
  if (serverOk && document.visibilityState === 'visible') track('visit');
  const sig = JSON.stringify(board) + (prefs.name || '');
  if (sig === lastBoard) return; // 바뀐 게 없으면 다시 그리지 않음 (누르던 버튼이 사라지지 않게)
  lastBoard = sig;
  storeBanner(); render();
}
async function send(body, okText) {
  try { board = await api('POST', body); if (okText) toast(okText); }
  catch (e) { dupName = /닉네임/.test(e.message); toast(e.message); return false; }
  storeBanner(); render(); return true;
}

/* 계산 */
const placeById = id => places.find(p => p.id === id);
const reviewsOf = id => board.reviews?.[id] || [];
// 가격: 가장 최근 한줄평에 적힌 가격, 없으면 예전 가격 메모
const priceOf = id => reviewsOf(id).find(r => r.price)?.price ?? board.prices?.[id]?.price ?? null;
const myReviews = ls.get('lt-my-reviews', {}); // 가게 번호 → 내가 남긴 한줄평 시각
const myReviewOf = id => reviewsOf(id).find(r => r.at === myReviews[id]) || null;
// 모임 채팅: 안 읽은 메시지 표시는 이 기기에서 마지막으로 본 개수로 판단
const chatSeen = ls.get('lt-chat-seen', {});
const chatKey = id => `${board.date}:${id}`;
function chatNew() { const me = myEntry(); if (!me) return false; return (board.chat?.[me.placeId] || 0) > (chatSeen[chatKey(me.placeId)] || 0); }
const TASTE = { good: ['😋', '맛있어요'], ok: ['🙂', '괜찮아요'], meh: ['😐', '아쉬워요'] };
function ago(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return '방금'; if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24); return d < 30 ? `${d}일 전` : `${Math.floor(d / 30)}달 전`;
}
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
  return n > VOUCHER
    ? `<span class="font-semibold text-[#f04452]">${n.toLocaleString()}원 · ${(n - VOUCHER).toLocaleString()}원 추가</span>`
    : `<span class="font-semibold text-brand">${n.toLocaleString()}원 · 식권 OK</span>`;
}
const dot = '<span class="text-[#d1d6db]" aria-hidden="true">·</span>';
// 네이버 지도 장소 검색어는 상호명만 사용. 네이버 지도가 지도 중심(내 위치)을 기준으로 근처 가게를 먼저 보여 줘요.
const searchName = p => p.name;
const naverIdOf = id => board.naver?.[id]?.id || null;
// 네이버 플레이스 번호가 연결된 가게는 그 가게 페이지로 바로, 아니면 상호명 검색
const naverUrl = p => naverIdOf(p.id) ? `https://map.naver.com/p/entry/place/${naverIdOf(p.id)}` : 'https://map.naver.com/p/search/' + encodeURIComponent(searchName(p));
// 붙여 넣은 네이버 지도 주소에서 가게 번호만 꺼냄 (주소 그대로는 저장하지 않음)
function parseNaverId(text) {
  const t = String(text || '').trim();
  if (/^\d{5,12}$/.test(t)) return t;
  let u; try { u = new URL(t); } catch { return null; }
  if (!/(^|\.)naver\.com$/.test(u.hostname)) return null;
  const m = (u.pathname + '/' + decodeURIComponent(u.search)).match(/\/(?:place|restaurant|cafe)\/(\d{5,12})(?=\D|$)/);
  return m ? m[1] : null;
}

/* 화면 */
function render() {
  const me = myEntry();
  $('meChip').innerHTML = avatar(prefs.name, 'size-8 text-[13px]') + `<span class="max-w-[9em] truncate">${esc(prefs.name)}</span>`;
  $('date').textContent = board.date ? board.date.slice(5).replace('-', '월 ').replace(/^0/, '') + '일' : '';
  $('walkv').textContent = prefs.walk;

  const list = filtered();
  $('count').textContent = `걸어서 ${prefs.walk}분 안에 ${list.length}곳이 있어요`;
  $('list').innerHTML = list.map(p => {
    const n = goingTo(p.id).length, chosen = me && me.placeId === p.id, pt = priceTag(p.id);
    const goers = goingTo(p.id);
    const stack = `<span class="flex shrink-0 -space-x-2">${goers.slice(0, 3).map(e => avatar(e.name, 'size-7 text-[11px]')).join('')}</span>`;
    const right = chosen ? `<span class="flex shrink-0 flex-col items-end gap-1">${stack}<span class="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">내 선택</span></span>`
      : n ? stack : chevron;
    const who = n ? `<span class="mt-1 block truncate text-[13px] font-semibold text-brand">${goers.slice(0, 2).map(e => esc(e.name)).join(', ')}${n > 2 ? ` 외 ${n - 2}명` : ''} 가요</span>` : '';
    return `<li><button type="button" class="card flex w-full cursor-pointer items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[#f9fafb] active:bg-canvas${chosen ? ' bg-brand-soft/50' : ''}" data-open="${esc(p.id)}">
      <span class="grid size-12 shrink-0 place-items-center rounded-2xl bg-canvas text-[26px]" aria-hidden="true">${EMOJI[p.cat] || '🍴'}</span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[16px] font-semibold">${esc(p.name)}</span>
        <span class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-mute">${esc(p.cat)} ${dot} 도보 ${p.walk}분${pt ? ' ' + dot + ' ' + pt : ''}${reviewsOf(p.id).length ? ` ${dot} 한줄평 ${reviewsOf(p.id).length}` : ''}</span>${who}
      </span>${right}
    </button></li>`;
  }).join('') || `<li class="px-6 py-12 text-center"><p class="text-[16px] font-bold">조건에 맞는 가게가 없어요</p><p class="mt-1 text-[14px] text-sub">검색어나 조건을 바꿔 보세요.</p></li>`;

  const gs = groups();
  $('tabCount').textContent = board.entries.length ? board.entries.length : '';
  $('noGroups').hidden = gs.length > 0;
  $('groups').innerHTML = gs.map(([id, ents]) => {
    const p = placeById(id), joined = me && me.placeId === id;
    const times = [...new Set(ents.map(e => e.time).filter(Boolean))].sort();
    const names = ents.map(e => e.name);
    const who = names.length <= 2 ? names.map(esc).join(', ') : `${esc(names[0])}, ${esc(names[1])} 외 ${names.length - 2}명`;
    return `<li class="rounded-3xl bg-white p-5">
      <button type="button" data-open="${esc(id)}" class="flex w-full cursor-pointer items-center gap-3.5 text-left">
        <span class="grid size-12 shrink-0 place-items-center rounded-2xl bg-canvas text-[26px]" aria-hidden="true">${EMOJI[p.cat] || '🍴'}</span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-[17px] font-bold">${esc(p.name)}</span>
          <span class="mt-0.5 block text-[13px] text-mute">${esc(p.cat)} · 도보 ${p.walk}분</span>
        </span>
        <span class="text-right"><span class="block text-[22px] leading-none font-bold text-brand">${ents.length}</span><span class="text-[12px] text-mute">명</span></span>
      </button>
      <div class="mt-4 flex items-center gap-2.5">
        <span class="flex -space-x-2">${ents.slice(0, 5).map(e => avatar(e.name, 'size-7 text-[11px]')).join('')}</span>
        <span class="min-w-0 truncate text-[14px] text-sub">${who}</span>
      </div>
      ${times.length ? `<div class="mt-3 flex flex-wrap gap-1.5">${times.map(t => `<span class="rounded-lg bg-canvas px-2 py-1 text-[12px] font-semibold text-sub">${esc(t)} 출발</span>`).join('')}</div>` : ''}
      ${joined ? `<button type="button" data-act="chat" class="btn-brand relative mt-4 h-12 w-full text-[15px]${chatNew() ? ' newdot' : ''}">모임 채팅${board.chat?.[id] ? ` ${board.chat[id]}` : ''}</button>`
        : `<button type="button" data-open="${esc(id)}" class="btn-soft mt-4 h-12 w-full text-[15px]">나도 갈래요</button>`}
    </li>`;
  }).join('');

  const bar = $('mybar');
  if (me && placeById(me.placeId)) {
    const p = placeById(me.placeId), with_ = goingTo(me.placeId).length - 1;
    bar.hidden = false;
    bar.innerHTML = `<div class="flex items-center gap-3 rounded-[22px] bg-ink py-2.5 pr-2.5 pl-4 text-white shadow-[0_8px_24px_rgba(0,0,0,.18)]">
      <span class="text-[22px]" aria-hidden="true">${EMOJI[p.cat] || '🍴'}</span>
      <button type="button" data-open="${esc(p.id)}" class="min-w-0 flex-1 cursor-pointer text-left">
        <span class="block truncate text-[15px] font-bold">${esc(p.name)}</span>
        <span class="block text-[12px] text-white/60">${me.time ? esc(me.time) + ' 출발 · ' : ''}${with_ > 0 ? `${with_}명과 함께` : '아직 혼자예요'}</span>
      </button>
      <button type="button" data-act="chat" class="btn relative h-10 bg-brand px-3.5 text-[13px] text-white hover:bg-brand-dark${chatNew() ? ' newdot' : ''}">채팅</button>
      <button type="button" data-act="leave" class="btn h-10 bg-white/10 px-3.5 text-[13px] text-white hover:bg-white/20">취소</button>
    </div>`;
  } else {
    bar.hidden = true; bar.innerHTML = '';
  }
  drawWheel();
  if (openId) fillSheet(openId);
}

function renderCats() {
  $('cats').innerHTML = CATS.map(c => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${prefs.cat === c}">${c === '전체' ? '전체' : (EMOJI[c] || '') + ' ' + esc(c)}</button>`).join('');
}
function setTab(t) {
  prefs.tab = t; savePrefs();
  document.querySelectorAll('[role=tab][data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  scrollTo({ top: 0 });
  document.querySelectorAll('[data-panel]').forEach(s => s.classList.toggle('on', s.dataset.panel === t));
  if (t === 'spin') requestAnimationFrame(drawWheel);
}

/* 상세 창 */
let openId = null, sheetTime = prefs.time, lastFocus = null;
function fillSheet(id) {
  const p = placeById(id); if (!p) return;
  const me = myEntry(), mine = me && me.placeId === id, ents = goingTo(id);
  $('sEmoji').textContent = EMOJI[p.cat] || '🍴';
  $('sBadges').innerHTML = `<span>${esc(p.cat)}</span> ${dot} <span>도보 약 ${p.walk}분</span>${priceTag(id) ? ' ' + dot + ' ' + priceTag(id) : ''}`;
  $('sName').textContent = p.name;
  $('sAddr').innerHTML = '<svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7.5 7.5 0 0 1 7.5 7.5c0 5.2-6.1 11.4-6.8 12.1a1 1 0 0 1-1.4 0C10.6 20.9 4.5 14.7 4.5 9.5A7.5 7.5 0 0 1 12 2Zm0 4.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8Z"/></svg>' + esc('서울 ' + p.addr);
  $('sPeople').innerHTML = ents.length ? ents.map(e => `<span class="me-${e.name === prefs.name} inline-flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-[14px] font-medium ${e.name === prefs.name ? 'bg-brand-soft text-brand' : 'bg-canvas text-sub'}">${avatar(e.name, 'size-6 text-[10px]')}${esc(e.name)}${e.time ? ` <span class="text-mute">${esc(e.time)}</span>` : ''}</span>`).join('') : '<p class="text-[14px] text-mute">아직 없어요. 첫 번째로 가 보세요.</p>';
  $('sChat').hidden = !mine;
  if (mine) { $('sChat').textContent = `모임 채팅방 열기${board.chat?.[id] ? ` · ${board.chat[id]}` : ''}`; $('sChat').classList.toggle('newdot', chatNew()); }
  $('sTimes').innerHTML = TIMES.map(t => `<button type="button" data-time="${t}" aria-pressed="${t === sheetTime}">${t}</button>`).join('');
  const join = $('sJoin');
  join.classList.toggle('leave', !!(mine && me.time === sheetTime));
  join.textContent = mine ? (me.time === sheetTime ? '여기 가는 중 · 취소하기' : `${sheetTime} 출발로 바꾸기`) : (me ? '이 가게로 바꾸기' : '여기로 갈래요');
  join.dataset.mode = mine && me.time === sheetTime ? 'leave' : 'join';
  $('sNaver').href = naverUrl(p);
  const nv = board.naver?.[id];
  $('sQuery').textContent = nv ? `가게 페이지로 바로 열어요 · ${nv.by}님이 연결` : `"${searchName(p)}" 검색`;
  $('sLinkToggle').textContent = nv ? '다른 가게 페이지로 바꾸기' : '정확한 가게 페이지 연결하기';
  fillReviews(id);
}
let revAll = false, revTaste = '';
function fillReviews(id) {
  const list = reviewsOf(id), mine = myReviewOf(id);
  $('sRevCount').textContent = list.length ? list.length : '';
  const cnt = k => list.filter(r => r.taste === k).length;
  $('sRevSummary').textContent = list.length
    ? Object.keys(TASTE).filter(k => cnt(k)).map(k => `${TASTE[k][1]} ${cnt(k)}`).join(' · ')
    : '아직 한줄평이 없어요. 먹은 메뉴와 가격, 맛을 남기면 다른 동기에게도 보여요.';
  if ($('sRevForm').hidden) $('sRevToggle').textContent = mine ? '내 한줄평 고치기' : '한줄평 남기기';
  const shown = revAll ? list : list.slice(0, 3);
  $('sRevList').innerHTML = shown.map(r => {
    const me = r === mine, t = TASTE[r.taste] || TASTE.ok;
    const price = r.price ? ` <span class="${r.price > VOUCHER ? 'text-[#f04452]' : 'text-brand'} font-semibold">${r.price.toLocaleString()}원</span>` : '';
    return `<li class="rounded-2xl ${me ? 'bg-brand-soft/60' : 'bg-canvas'} p-3.5">
      <div class="flex items-center gap-2">${avatar(r.name, 'size-6 text-[10px]')}<span class="text-[14px] font-semibold">${esc(r.name)}${me ? ' <span class="text-brand">(나)</span>' : ''}</span><span class="ml-auto text-xs text-mute">${ago(r.at)}</span></div>
      <p class="mt-2 text-[15px]"><span aria-hidden="true">${t[0]}</span> <span class="font-semibold">${esc(r.menu)}</span>${price} <span class="text-[13px] text-sub">· ${t[1]}</span></p>
      ${r.text ? `<p class="mt-1 text-[14px] leading-relaxed text-sub">${esc(r.text)}</p>` : ''}
    </li>`;
  }).join('');
  $('sRevMore').hidden = list.length <= 3;
  $('sRevMore').textContent = revAll ? '접기' : `한줄평 ${list.length - 3}개 더 보기`;
}
function setTaste(t) { revTaste = t; $('sRevTaste').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.taste === t))); }
function openRevForm(open) {
  const f = $('sRevForm'); f.hidden = !open;
  if (open) {
    const mine = myReviewOf(openId);
    $('sRevMenu').value = mine?.menu || ''; $('sRevPrice').value = mine?.price || ''; $('sRevText').value = mine?.text || '';
    setTaste(mine?.taste || ''); $('sRevDelete').hidden = !mine;
    $('sRevToggle').textContent = '닫기'; $('sRevMenu').focus();
  } else fillReviews(openId);
}
function openSheet(id) {
  openId = id; lastFocus = document.activeElement; track('open');
  const me = myEntry(); sheetTime = me && me.placeId === id && me.time ? me.time : prefs.time;
  revAll = false; $('sRevForm').hidden = true; $('sLinkInput').value = ''; $('sLinkForm').hidden = true;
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
  if (act === 'chat') openChat();
    if (act === 'gospin') { setTab('spin'); document.querySelector('[data-panel="spin"]').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
});
$('sheetClose').addEventListener('click', closeSheet);
$('sheetBg').addEventListener('click', e => { if (e.target === $('sheetBg')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('chatBg').hidden) closeChat(); else if (!$('campusBg').hidden) closeCampus(); else if (!$('nameBg').hidden) closeName(); else if (!$('sheetBg').hidden) closeSheet(); } });
$('sJoin').addEventListener('click', async () => {
  const p = placeById(openId);
  if ($('sJoin').dataset.mode === 'leave') { if (await send({ action: 'leave' }, '오늘 선택을 취소했어요')) closeSheet(); return; }
  if (await send({ action: 'join', name: prefs.name, placeId: openId, time: sheetTime }, `${p.name}, ${sheetTime} 출발로 정했어요`)) closeSheet();
  else if (dupName) openName(randomName(prefs.name));
});
/* 캠퍼스 선택 (지금은 양천캠퍼스만) */
$('campusBtn').textContent = `SeSAC ${CAMPUS.name}`;
$('campusList').innerHTML = CAMPUSES.map(c => `<li class="flex items-center gap-3 px-4 py-4"><span class="grid size-10 place-items-center rounded-xl bg-brand-soft text-[15px] font-bold text-brand" aria-hidden="true">${esc(c.name[0])}</span><span class="min-w-0 flex-1"><span class="block text-[16px] font-semibold">SeSAC ${esc(c.name)}</span><span class="block text-[13px] text-mute">${esc(c.area)} 근처 · 식권 ${(c.voucher / 10000)}만원</span></span>${c.id === CAMPUS.id ? '<span class="rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-white">이용 중</span>' : ''}</li>`).join('')
  + '<li class="flex items-center gap-3 px-4 py-4 opacity-60"><span class="grid size-10 place-items-center rounded-xl bg-canvas text-[18px] text-mute" aria-hidden="true">+</span><span class="min-w-0 flex-1"><span class="block text-[16px] font-semibold">다른 캠퍼스</span><span class="block text-[13px] text-mute">우리 캠퍼스 근처 가게도 곧 추가할게요</span></span><span class="rounded-full bg-canvas px-2.5 py-1 text-xs font-bold text-sub">업데이트 예정</span></li>';
const closeCampus = () => { $('campusBg').hidden = true; };
$('campusBtn').addEventListener('click', () => { $('campusBg').hidden = false; $('campusClose').focus(); });
$('campusClose').addEventListener('click', closeCampus);
$('campusBg').addEventListener('click', e => { if (e.target === $('campusBg')) closeCampus(); });
$('sLinkToggle').addEventListener('click', () => { const f = $('sLinkForm'); f.hidden = !f.hidden; if (!f.hidden) $('sLinkInput').focus(); });
$('sLinkForm').addEventListener('submit', e => {
  e.preventDefault();
  const raw = $('sLinkInput').value;
  if (/naver\.me\//.test(raw)) { toast('짧은 공유 주소 말고, 네이버 지도 주소창의 전체 주소를 붙여 주세요'); return; }
  const nid = parseNaverId(raw);
  if (!nid) { toast('네이버 지도에서 가게를 열고 주소창 주소를 붙여 주세요'); return; }
  send({ action: 'naver', placeId: openId, naverId: nid, name: prefs.name }, '이제 이 가게 페이지로 바로 열려요').then(ok => { if (ok) { $('sLinkInput').value = ''; $('sLinkForm').hidden = true; } });
});
$('sRevToggle').addEventListener('click', () => openRevForm($('sRevForm').hidden));
$('sRevMore').addEventListener('click', () => { revAll = !revAll; fillReviews(openId); });
$('sRevTaste').addEventListener('click', e => { const b = e.target.closest('[data-taste]'); if (b) setTaste(b.dataset.taste); });
$('sRevForm').addEventListener('submit', e => {
  e.preventDefault();
  const menu = $('sRevMenu').value.trim(), text = $('sRevText').value.trim(), pv = $('sRevPrice').value;
  const price = pv === '' ? null : Number(pv);
  if (!menu) { toast('먹은 메뉴를 적어 주세요'); $('sRevMenu').focus(); return; }
  if (!revTaste) { toast('맛이 어땠는지 골라 주세요'); return; }
  if (price != null && !(price >= 1000 && price <= 100000)) { toast('가격은 1,000원에서 100,000원 사이로 적어 주세요'); return; }
  const id = openId;
  send({ action: 'review', placeId: id, menu, price, taste: revTaste, text, name: prefs.name }, '한줄평을 남겼어요').then(ok => {
    if (!ok) return;
    const mineNow = reviewsOf(id).filter(r => r.name === prefs.name && r.menu === menu).sort((a, b) => b.at - a.at)[0];
    if (mineNow) { myReviews[id] = mineNow.at; ls.set('lt-my-reviews', myReviews); }
    if (openId === id) openRevForm(false);
  });
});
$('sRevDelete').addEventListener('click', () => {
  const id = openId;
  send({ action: 'unreview', placeId: id }, '한줄평을 지웠어요').then(ok => {
    if (!ok) return;
    delete myReviews[id]; ls.set('lt-my-reviews', myReviews);
    if (openId === id) openRevForm(false);
  });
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

/* 모임 채팅 */
let chatId = null, chatTimer = null, chatLast = null;
async function chatApi(body) {
  if (mode === 'preview') return preview.post(body);
  const res = await fetch('/api/board', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, token, nostat, ...body }) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || '채팅을 불러오지 못했어요.');
  return data;
}
function timeOf(t) { const d = new Date(t + 9 * 3600 * 1000); return d.toISOString().slice(11, 16); } // 한국 시간
function renderChat(data) {
  const msgs = data.messages || [];
  chatSeen[chatKey(chatId)] = msgs.length; ls.set('lt-chat-seen', chatSeen);
  if (board.chat) { if (msgs.length) board.chat[chatId] = msgs.length; else delete board.chat[chatId]; }
  const sig = msgs.map(m => m.id).join(',');
  if (sig === chatLast) return; chatLast = sig;
  const list = $('cList'), atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  list.innerHTML = msgs.length ? msgs.map((m, i) => {
    const prev = msgs[i - 1], cont = prev && prev.name === m.name && !prev.mine === !m.mine && m.at - prev.at < 120000;
    if (m.mine) return `<li class="flex items-end justify-end gap-1.5${cont ? ' !mt-0.5' : ''}"><button type="button" data-unsay="${esc(m.id)}" class="cursor-pointer text-[11px] text-mute hover:text-[#f04452]" aria-label="내 메시지 지우기">${timeOf(m.at)} · 지우기</button><p class="max-w-[75%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-[15px] leading-snug break-words text-white">${esc(m.text)}</p></li>`;
    return `<li class="flex items-end gap-2${cont ? ' !mt-0.5' : ''}">${cont ? '<span class="size-7 shrink-0"></span>' : avatar(m.name, 'size-7 text-[11px] shrink-0')}<div class="max-w-[75%]">${cont ? '' : `<p class="mb-0.5 text-[12px] font-semibold text-sub">${esc(m.name)}</p>`}<p class="rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-[15px] leading-snug break-words">${esc(m.text)}</p></div><span class="text-[11px] text-mute">${timeOf(m.at)}</span></li>`;
  }).join('') : '<li class="py-10 text-center text-[14px] leading-relaxed text-mute">같이 가는 사람끼리만 보이는 채팅방이에요.<br>만날 곳과 시간을 정해 보세요. 내일이면 사라져요.</li>';
  if (atBottom || !data._polled) list.scrollTop = list.scrollHeight;
}
function fillChatHead() {
  const p = placeById(chatId), ents = goingTo(chatId);
  if (!p) return;
  const times = [...new Set(ents.map(e => e.time).filter(Boolean))].sort();
  $('cEmoji').textContent = EMOJI[p.cat] || '🍴';
  $('cName').textContent = p.name;
  $('cSub').textContent = `${ents.length}명${times.length ? ' · ' + times.join(', ') + ' 출발' : ''}`;
  $('cMembers').innerHTML = ents.map(e => `<span class="inline-flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-[13px] font-medium ${e.name === prefs.name ? 'bg-brand-soft text-brand' : 'bg-canvas text-sub'}">${avatar(e.name, 'size-6 text-[10px]')}${esc(e.name)}</span>`).join('');
}
async function pollChat(first) {
  if (!chatId) return;
  try { const d = await chatApi({ action: 'chat', placeId: chatId }); d._polled = !first; renderChat(d); }
  catch (e) { toast(e.message); closeChat(); }
}
function openChat() {
  const me = myEntry(); if (!me) return;
  chatId = me.placeId; chatLast = null;
  fillChatHead();
  $('cList').innerHTML = '<li class="py-10 text-center text-[14px] text-mute">불러오는 중…</li>';
  $('chatBg').hidden = false; document.body.style.overflow = 'hidden';
  pollChat(true);
  clearInterval(chatTimer);
  chatTimer = setInterval(() => { if (document.visibilityState === 'visible') { pollChat(false); fillChatHead(); } }, 3500);
  setTimeout(() => $('chatInput').focus(), 50);
}
function closeChat() {
  clearInterval(chatTimer); chatTimer = null; chatId = null;
  $('chatBg').hidden = true;
  if ($('sheetBg').hidden) document.body.style.overflow = '';
  render(); refresh();
}
$('chatClose').addEventListener('click', closeChat);
$('chatBg').addEventListener('click', e => { if (e.target === $('chatBg')) closeChat(); });
$('chatForm').addEventListener('submit', async e => {
  e.preventDefault();
  const text = $('chatInput').value.trim(); if (!text || !chatId) return;
  $('chatInput').value = '';
  try { renderChat(await chatApi({ action: 'say', placeId: chatId, text })); $('cList').scrollTop = $('cList').scrollHeight; }
  catch (err) { $('chatInput').value = text; toast(err.message); }
});
$('cList').addEventListener('click', async e => {
  const b = e.target.closest('[data-unsay]'); if (!b) return;
  try { chatLast = null; renderChat(await chatApi({ action: 'unsay', placeId: chatId, id: b.dataset.unsay })); } catch (err) { toast(err.message); }
});

/* 룰렛 */
const cv = $('wheel'), ctx = cv.getContext('2d');
let angle = 0, spinning = false;
function drawWheel() {
  const r = Math.min(cv.clientWidth, cv.clientHeight || cv.clientWidth), dpr = devicePixelRatio || 1;
  if (!r) return;
  const px = Math.round(r * dpr); if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r, r);
  const p = filtered(), c = r / 2, rad = c - 6;
  ctx.beginPath(); ctx.arc(c, c, rad + 4, 0, Math.PI * 2); ctx.fillStyle = '#e5e8eb'; ctx.fill();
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
  ctx.lineWidth = 5; ctx.strokeStyle = '#191f28'; ctx.stroke();
}
const wheelObserver = new ResizeObserver(drawWheel); wheelObserver.observe(cv);
$('spinBtn').addEventListener('click', () => {
  const p = filtered(); if (spinning || !p.length) { if (!p.length) toast('조건에 맞는 가게가 없어요'); return; }
  track('spin'); spinning = true; $('spinBtn').disabled = true; $('pick').textContent = '두구두구…';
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
    $('pick').innerHTML = `<button type="button" data-open="${esc(it.id)}" class="mx-auto flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-brand-soft p-3 text-left"><span class="grid size-11 place-items-center rounded-xl bg-white text-2xl" aria-hidden="true">${EMOJI[it.cat] || '🍴'}</span><span class="min-w-0 flex-1"><span class="block truncate text-[16px] font-bold text-ink">${esc(it.name)}</span><span class="block text-[13px] font-medium text-brand">도보 약 ${it.walk}분 · 눌러서 가게 보기</span></span>${chevron}</button>`;
  };
  requestAnimationFrame(step);
});

/* 시작 */
async function start() {
  $('walk').value = prefs.walk; $('cheap').checked = prefs.cheap; $('sort').value = prefs.sort;
  renderCats(); setTab(prefs.tab || 'find');
  try { places = await (await fetch(CAMPUS.places)).json(); } catch { setBanner('가게 목록을 불러오지 못했어요. 새로고침해 주세요.'); }
  await refresh();
  if (firstVisit) toast(`닉네임은 ${prefs.name}(으)로 정했어요. 위에서 바꿀 수 있어요`);
  setInterval(() => { if (document.visibilityState === 'visible' && mode === 'server') refresh(); }, 10000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && mode === 'server') refresh(); });
}
start();
}

{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS = ['전체','한식','중식','일식','양식','분식·간편','버거·샐러드'];
// 캠퍼스 설정: 새 캠퍼스는 여기에 한 줄 추가하고 가게 목록 파일을 만들면 돼요.
const CAMPUSES = [
  { id: 'yangcheon', name: '양천캠퍼스', area: '양천구청', places: 'places.json', voucher: 10000, room: 'sesac-yangcheon', ready: true },
];
const CAMPUS = CAMPUSES.find(c => c.ready) || CAMPUSES[0];
const VOUCHER = CAMPUS.voucher;
// 그림은 characters.js. 가게 그림은 상호로 알 수 있을 때만 places.json의 art로 정하고, 아니면 종류별 기본 그림을 써요.
const Lunch = globalThis.Lunch;
const CAT_ART = { '한식': '밥', '중식': '짜장면', '일식': '우동', '양식': '파스타', '분식·간편': '치즈김밥', '버거·샐러드': '햄버거' };
const dishOf = p => Lunch.dish(p.art || CAT_ART[p.cat]);
const tile = (p, cls = 'size-12 rounded-2xl p-1.5') => `<span class="grid ${cls} shrink-0 place-items-center bg-canvas" aria-hidden="true">${dishOf(p)}</span>`;
function avatar(name, cls = 'size-8') {
  return `<span class="block ${cls} shrink-0 overflow-hidden rounded-full ring-2 ring-white" style="background:${Lunch.bg(name)}">${Lunch.face(name)}</span>`;
}
/* 밥상: 가는 사람이 캐릭터로 둘러앉은 그림. seat는 빈자리(누르면 그 가게를 엶) */
const SEATS = 5;
const CUP = '<svg viewBox="0 0 24 26"><path d="M4 5L6 23C6 25 18 25 18 23L20 5Z" fill="#cfe6fb"/><ellipse cx="12" cy="5" rx="8" ry="2.6" fill="#eaf5ff" stroke="#a9cdf0"/></svg>';
const SPOON = '<svg viewBox="0 0 40 24" fill="none" stroke-linecap="round"><path d="M4 8H34M4 13H34" stroke="#c98f5a" stroke-width="2.4"/><path d="M14 19H34" stroke="#a9b8ca" stroke-width="2.4"/><ellipse cx="10" cy="19" rx="6" ry="3.4" fill="#c5d0de"/></svg>';
function tableScene(ents, { place = null, dishes = place ? [place] : [], seat = '', empty = 0, cls = '' } = {}) {
  const list = [...ents].sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0)), room_ = seat || empty ? SEATS - 1 : SEATS;
  const shown = list.slice(0, room_), more = list.length - shown.length;
  if (shown.length > 2 && shown[0].mine) shown.splice(Math.floor(shown.length / 2), 0, shown.shift()); // 나는 가운데 자리
  const n = shown.length + (seat ? 1 : 0) + empty;
  const hole = '<span class="hole"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></span>';
  return `<div class="scene n${Math.min(n, 5)} ${cls}">
    <div class="seats">${shown.map((e, i) => `<span class="seat" style="--i:${i}">${e.mine ? '<b class="metag">나</b>' : ''}${e.mascot ? Lunch.mascot(e.mascot) : Lunch.full(e.name)}</span>`).join('')}${seat ? `<button type="button" class="seat" data-open="${esc(seat)}" aria-label="빈자리에 앉기">${hole}</button>` : ''}${Array(empty).fill('<span class="seat" aria-hidden="true">' + hole + '</span>').join('')}</div>
    <div class="sang" aria-hidden="true"><i></i><span class="side">${CUP}</span><span class="dishes">${dishes.slice(0, 3).map(p => `<span class="dish">${dishOf(p)}</span>`).join('')}</span><span class="side wide">${SPOON}</span></div>
    ${more > 0 ? `<span class="more">+${more}명</span>` : ''}
  </div>`;
}
const chevron = '<svg class="size-5 shrink-0 text-[#c4cad1]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const TIMES = (() => { const t = []; for (let m = 11 * 60 + 30; m <= 13 * 60 + 30; m += 10) t.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')); return t; })();
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const randomName = (not) => { let n; do { n = pickOne(Lunch.moods) + pickOne(Lunch.foods); } while (n === not); return n; };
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
  view(d) { return { room, date: d.date, entries: Object.entries(d.entries).map(([t, e]) => ({ ...e, mine: t === token })).sort((a, b) => a.at - b.at), prices: d.prices, reviews: Object.fromEntries(Object.entries(d.reviews).map(([k, r]) => [k, [r]])), chat: Object.fromEntries(Object.entries(d.chat).map(([k, v]) => [k, v.length]).filter(([, n]) => n)), naver: d.naver, store: 'preview' }; },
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
    method === 'GET' ? { headers: { 'x-lunch-token': token } } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, token, nostat, ...body }) });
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
let offline = false;
function storeBanner() {
  setBanner(offline ? '연결이 끊겼어요. 다시 이어지면 바로 불러올게요.' : mode === 'preview' ? '미리보기예요. 고른 내용은 이 기기에만 저장돼요.' : '');
}
let toastTimer;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400); }

let lastBoard = '', ready = false;
async function refresh() {
  try { board = await api('GET'); offline = false; }
  catch (e) {
    // 서버가 아예 없는 곳(파일만 연 경우)에서만 미리보기로. 인터넷이 끊긴 것은 연결 끊김으로 알려요.
    if (e.noApi && !serverOk) { mode = 'preview'; board = await preview.get(); }
    else offline = true;
  }
  ready = true;
  if (serverOk && document.visibilityState === 'visible') track('visit');
  const sig = JSON.stringify(board) + (prefs.name || '') + offline + nowMin();
  if (sig === lastBoard) return; // 바뀐 게 없으면 다시 그리지 않음 (누르던 버튼이 사라지지 않게)
  lastBoard = sig;
  storeBanner(); render();
}
async function send(body, okText) {
  try { board = await api('POST', body); if (okText) toast(okText); }
  catch (e) { dupName = /닉네임/.test(e.message); toast(e.message); return false; }
  offline = false; storeBanner(); render(); return true;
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
const myEntry = () => board.entries.find(e => e.mine) || null;
// 한국 시간으로 지금 몇 분인지, 출발까지 얼마나 남았는지
const nowMin = () => { const d = new Date(Date.now() + 9 * 3600 * 1000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3);
const isPast = t => nowMin() <= toMin(TIMES[TIMES.length - 1]) && toMin(t) < nowMin(); // 점심시간이 다 지나면 막지 않음
function leftText(t) {
  if (!t) return '';
  const m = toMin(t) - nowMin();
  return m > 90 ? '' : m > 0 ? `${m}분 뒤 출발` : m > -10 ? '지금 출발할 시간' : '출발했어요';
}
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
  $('meChip').innerHTML = avatar(me?.name || prefs.name) + `<span class="max-w-[9em] truncate">${esc(me?.name || prefs.name)}</span>`;
  $('date').textContent = board.date ? new Date(board.date + 'T00:00:00Z').toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' }) : '';
  $('walkv').textContent = prefs.walk;
  $('walkChip').firstElementChild.textContent = `걸어서 ${prefs.walk}분`;
  $('cheap').setAttribute('aria-pressed', prefs.cheap);

  // 첫 화면 위쪽 밥상
  const gs = groups(), total = gs.reduce((a, g) => a + g[1].length, 0);
  $('heroSub').textContent = !ready ? '오늘 모임을 불러오고 있어요' : total ? `지금 ${total}명이 ${gs.length}곳에 모이고 있어요` : '첫 자리를 비워 뒀어요. 가게를 골라 앉아 보세요';
  $('heroScene').innerHTML = total ? tableScene(gs.flatMap(g => g[1]), { dishes: gs.map(g => placeById(g[0])) }) : tableScene([{ mascot: '상냥한' }], { empty: 2 });

  const list = filtered();
  $('count').textContent = places.length ? `${list.length}곳` : '';
  $('list').innerHTML = !places.length ? (placesFail
    ? '<li class="px-6 py-12 text-center"><p class="text-[16px] font-bold">가게 목록을 못 불러왔어요</p><p class="mt-1 text-[14px] text-sub">인터넷 연결을 확인하고 다시 눌러 주세요.</p><button type="button" data-act="reload" class="btn-soft mt-4 h-11 px-5 text-[15px]">다시 불러오기</button></li>'
    : '<li class="flex items-center gap-3.5 px-4 py-3.5"><span class="skel size-12 rounded-2xl"></span><span class="flex-1"><span class="skel block h-4 w-2/5 rounded-md"></span><span class="skel mt-2 block h-3 w-1/4 rounded-md"></span></span></li>'.repeat(5))
  : list.map(p => {
    const goers = goingTo(p.id), n = goers.length, chosen = me && me.placeId === p.id, pt = priceTag(p.id);
    const stack = `<span class="flex shrink-0 -space-x-2.5">${goers.slice(0, 3).map(e => avatar(e.name, 'size-9')).join('')}</span>`;
    const right = chosen ? `<span class="flex shrink-0 flex-col items-end gap-1">${stack}<span class="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">내 선택</span></span>`
      : n ? stack : chevron;
    const who = n ? `<span class="mt-1 block truncate text-[13px] font-semibold text-brand">${esc(goers[0].name)}${n > 1 ? ` 외 ${n - 1}명` : ''} 가요</span>` : '';
    return `<li><button type="button" class="card flex w-full cursor-pointer items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[#f9fafb] active:bg-canvas${chosen ? ' bg-brand-soft/50' : ''}" data-open="${esc(p.id)}">
      ${tile(p)}
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[16px] font-semibold">${esc(p.name)}</span>
        <span class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-mute">${esc(p.cat)} ${dot} 도보 ${p.walk}분${pt ? ' ' + dot + ' ' + pt : ''}${reviewsOf(p.id).length ? ` ${dot} 한줄평 ${reviewsOf(p.id).length}` : ''}</span>${who}
      </span>${right}
    </button></li>`;
  }).join('') || `<li class="px-6 py-10 text-center"><span class="mx-auto block size-24">${Lunch.mascot('깜짝놀란')}</span><p class="mt-2 text-[16px] font-bold">조건에 맞는 가게가 없어요</p><p class="mt-1 text-[14px] text-sub">걷는 시간을 늘리거나 조건을 풀어 보세요.</p><button type="button" data-act="reset" class="btn-soft mt-4 h-11 px-5 text-[15px]">조건 모두 풀기</button></li>`;

  $('tabCount').textContent = total || '';
  $('todaySub').textContent = total ? `${total}명이 ${gs.length}곳에 모이고 있어요.` : '같은 가게를 고른 동기끼리 한 상에 앉아요.';
  $('noGroups').hidden = gs.length > 0 || !ready;
  $('groups').innerHTML = gs.map(([id, ents]) => {
    const p = placeById(id), joined = me && me.placeId === id;
    const times = [...new Set(ents.map(e => e.time).filter(Boolean))].sort();
    const names = ents.map(e => e.name);
    const who = names.length <= 2 ? names.map(esc).join(', ') : `${esc(names[0])}, ${esc(names[1])} 외 ${names.length - 2}명`;
    return `<li class="overflow-hidden rounded-3xl bg-white">
      ${tableScene(ents, { place: p, seat: joined ? '' : id })}
      <div class="px-5 pt-4 pb-5">
        <button type="button" data-open="${esc(id)}" class="flex w-full cursor-pointer items-start gap-3 text-left">
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[18px] font-bold">${esc(p.name)}</span>
            <span class="mt-0.5 block text-[13px] text-mute">${esc(p.cat)} · 도보 ${p.walk}분</span>
          </span>
          <span class="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-[14px] font-bold text-brand">${ents.length}명</span>
        </button>
        <p class="mt-2.5 truncate text-[14px] text-sub">${who}</p>
        ${times.length ? `<div class="mt-2.5 flex flex-wrap gap-1.5">${times.map(t => `<span class="rounded-lg bg-canvas px-2 py-1 text-[12px] font-semibold text-sub">${esc(t)}${leftText(t) ? ` · ${leftText(t)}` : ' 출발'}</span>`).join('')}</div>` : ''}
        ${joined ? `<div class="mt-4 flex gap-2"><button type="button" data-act="chat" class="btn-brand relative h-12 flex-1 text-[15px]${chatNew() ? ' newdot' : ''}">모임 채팅${board.chat?.[id] ? ` ${board.chat[id]}` : ''}</button><button type="button" data-act="invite" class="btn-soft h-12 flex-1 text-[15px]">같이 가자고 하기</button></div>`
        : `<button type="button" data-open="${esc(id)}" class="btn-soft mt-4 h-12 w-full text-[15px]">나도 갈래요</button>`}
      </div>
    </li>`;
  }).join('');

  const bar = $('mybar');
  if (me && placeById(me.placeId)) {
    const p = placeById(me.placeId), with_ = goingTo(me.placeId).length - 1;
    bar.hidden = false;
    bar.innerHTML = `<div class="flex items-center gap-2.5 rounded-[22px] bg-ink py-2.5 pr-2.5 pl-3 text-white shadow-[0_8px_24px_rgba(0,0,0,.18)]">
      ${avatar(me.name, 'size-10')}
      <button type="button" data-open="${esc(p.id)}" class="min-w-0 flex-1 cursor-pointer text-left">
        <span class="block truncate text-[15px] font-bold">${esc(p.name)}</span>
        <span class="block truncate text-[12px] text-white/70">${me.time ? esc(leftText(me.time) || me.time + ' 출발') + ' · ' : ''}${with_ > 0 ? `${with_}명과 함께` : '아직 혼자예요'}</span>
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
  $('cats').innerHTML = CATS.map(c => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${prefs.cat === c}">${c === '전체' ? '전체' : `<span class="size-6" aria-hidden="true">${Lunch.dish(CAT_ART[c])}</span>${esc(c)}`}</button>`).join('');
}
function setTab(t) {
  prefs.tab = t; savePrefs();
  document.querySelectorAll('[role=tab][data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  scrollTo({ top: 0 });
  document.querySelectorAll('[data-panel]').forEach(s => s.classList.toggle('on', s.dataset.panel === t));
}

/* 상세 창 */
let openId = null, sheetTime = prefs.time, lastFocus = null;
function fillSheet(id) {
  const p = placeById(id); if (!p) return;
  const me = myEntry(), mine = me && me.placeId === id, ents = goingTo(id);
  $('sDish').innerHTML = dishOf(p);
  $('sBadges').innerHTML = `<span>${esc(p.cat)}</span> ${dot} <span>도보 약 ${p.walk}분</span>${priceTag(id) ? ' ' + dot + ' ' + priceTag(id) : ''}`;
  $('sName').textContent = p.name;
  $('sAddr').innerHTML = '<svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7.5 7.5 0 0 1 7.5 7.5c0 5.2-6.1 11.4-6.8 12.1a1 1 0 0 1-1.4 0C10.6 20.9 4.5 14.7 4.5 9.5A7.5 7.5 0 0 1 12 2Zm0 4.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8Z"/></svg>' + esc('서울 ' + p.addr);
  $('sScene').innerHTML = ents.length ? tableScene(ents, { place: p, empty: mine ? 0 : 1, cls: 'rounded-2xl' }) : tableScene([], { place: p, empty: 3, cls: 'rounded-2xl' });
  $('sPeople').innerHTML = ents.length ? ents.map(e => `<span class="inline-flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-[14px] font-medium ${e.mine ? 'bg-brand-soft text-brand' : 'bg-canvas text-sub'}">${avatar(e.name, 'size-7')}${esc(e.name)}${e.time ? ` <span class="text-mute">${esc(e.time)}</span>` : ''}</span>`).join('') : '<p class="text-[14px] text-mute">아직 빈자리뿐이에요. 첫 번째로 앉아 보세요.</p>';
  $('sChat').hidden = !mine;
  if (mine) { $('sChat').textContent = `모임 채팅방 열기${board.chat?.[id] ? ` · ${board.chat[id]}` : ''}`; $('sChat').classList.toggle('newdot', chatNew()); }
  $('sTimes').innerHTML = TIMES.map(t => `<button type="button" data-time="${t}" aria-pressed="${t === sheetTime}"${isPast(t) && t !== sheetTime ? ' disabled' : ''}>${t}</button>`).join('');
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
      <div class="flex items-center gap-2">${avatar(r.name, 'size-7')}<span class="text-[14px] font-semibold">${esc(r.name)}${me ? ' <span class="text-brand">(나)</span>' : ''}</span><span class="ml-auto text-xs text-mute">${ago(r.at)}</span></div>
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
  const me = myEntry(); sheetTime = me && me.placeId === id && me.time ? me.time : isPast(prefs.time) ? TIMES.find(t => !isPast(t)) : prefs.time;
  revAll = false; $('sRevForm').hidden = true; $('sLinkInput').value = ''; $('sLinkForm').hidden = true;
  fillSheet(id);
  $('sheetBg').hidden = false; document.body.style.overflow = 'hidden';
  $('sheetClose').focus();
}
function closeSheet() {
  $('sheetBg').hidden = true; document.body.style.overflow = ''; openId = null;
  lastFocus?.focus?.();
}

let waitingPlace = null; // 공유 링크로 처음 온 사람: 닉네임을 본 다음 그 가게를 엶
/* 닉네임: 처음엔 랜덤으로 정하고, 언제든 바꿀 수 있음 */
const showNameChar = () => { const v = $('nameInput').value.trim(); $('nameChar').innerHTML = v ? Lunch.full(v, 'pop') : Lunch.mascot('배고픈', 'pop'); $('nameChar').style.background = v ? Lunch.bg(v) : '#5aa5ff'; };
function openName(suggest, welcome = false) {
  $('nameInput').value = suggest || prefs.name; $('nameBg').hidden = false;
  $('nTitle').textContent = welcome ? '반가워요! 오늘부터 이 이름이에요' : '닉네임 바꾸기';
  $('nSub').textContent = welcome ? '가게를 고르면 이 캐릭터로 동기들과 한 상에 앉아요. 마음에 들 때까지 다시 뽑아 보세요.' : '이름대로 캐릭터가 바뀌어요. 같은 날 같은 닉네임은 한 명만 쓸 수 있어요.';
  $('nameOk').textContent = welcome ? '이대로 시작하기' : '이 닉네임으로 할게요';
  showNameChar();
  if (welcome) $('nameOk').focus(); else { $('nameInput').focus(); $('nameInput').select(); }
}
const closeName = () => { $('nameBg').hidden = true; if (waitingPlace) { const id = waitingPlace; waitingPlace = null; openSheet(id); } };
$('reroll').addEventListener('click', () => { $('nameInput').value = randomName($('nameInput').value); showNameChar(); });
$('nameInput').addEventListener('input', showNameChar);
$('nameClose').addEventListener('click', closeName);
$('nameBg').addEventListener('click', e => { if (e.target === $('nameBg')) closeName(); });
$('nameForm').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('nameInput').value.replace(/[<>]/g, '').trim().slice(0, 12);
  if (!v) { $('nameInput').focus(); return; }
  const was = myEntry();
  if (v === prefs.name && (!was || was.name === v)) { closeName(); return; }
  const old = prefs.name;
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
  if (act === 'chat') { closeDone(); openChat(); }
  if (act === 'invite') invite();
  if (act === 'reload') loadPlaces().then(refresh).then(render);
  if (act === 'reset') { Object.assign(prefs, { cat: '전체', walk: 12, cheap: false }); query = ''; $('q').value = ''; $('walk').value = 12; savePrefs(); renderCats(); render(); }
  if (act === 'say') { $('chatInput').value = b.textContent; $('chatForm').requestSubmit(); }
});
$('sheetClose').addEventListener('click', closeSheet);
$('sheetBg').addEventListener('click', e => { if (e.target === $('sheetBg')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('chatBg').hidden) closeChat(); else if (!$('doneBg').hidden) closeDone(); else if (!$('campusBg').hidden) closeCampus(); else if (!$('nameBg').hidden) closeName(); else if (!$('sheetBg').hidden) closeSheet(); } });
$('sJoin').addEventListener('click', async () => {
  const p = placeById(openId);
  if ($('sJoin').dataset.mode === 'leave') { if (await send({ action: 'leave' }, '오늘 선택을 취소했어요')) closeSheet(); return; }
  const before = myEntry(), moved = before?.placeId !== p.id; // 시간만 바꾸면 짧게 알리고, 새로 앉으면 축하 화면
  if (await send({ action: 'join', name: before?.name || prefs.name, placeId: openId, time: sheetTime }, moved ? '' : `${sheetTime} 출발로 바꿨어요`)) { closeSheet(); if (moved) openDone(); }
  else if (dupName) openName(randomName(prefs.name));
});
/* 자리 잡은 뒤: 한 상에 앉은 모습과 단톡방 알리기 */
const CONFETTI = ['#3182f6', '#ffc21f', '#ff7a59', '#4cba6a', '#8b6cf0', '#ff8fa8'];
function openDone() {
  const me = myEntry(), p = me && placeById(me.placeId); if (!p) return;
  const n = goingTo(p.id).length;
  $('doneScene').innerHTML = tableScene(goingTo(p.id), { place: p, empty: n < 4 ? 1 : 0, cls: 'big' });
  $('doneTitle').textContent = n > 1 ? `${n}명이 한 상에 앉았어요!` : '첫 자리를 잡았어요!';
  $('donePlace').textContent = p.name;
  $('doneTime').textContent = `${me.time} 출발${leftText(me.time) && toMin(me.time) > nowMin() ? ` · ${toMin(me.time) - nowMin()}분 남음` : ''}`;
  $('doneTip').textContent = n > 1 ? '어디서 만날지 채팅으로 정해 보세요.' : '단톡방에 알리면 같이 갈 사람을 찾기 쉬워요.';
  $('confetti').innerHTML = Array.from({ length: 26 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${CONFETTI[i % CONFETTI.length]};animation-delay:${Math.random() * 700}ms;--r:${(i * 67) % 360}deg;--x:${((i * 29) % 60) - 30}px"></i>`).join('');
  $('doneBg').hidden = false; document.body.style.overflow = 'hidden'; $('doneInvite').focus({ preventScroll: true });
}
function closeDone() { if ($('doneBg').hidden) return; $('doneBg').hidden = true; $('confetti').innerHTML = ''; document.body.style.overflow = ''; }
$('doneClose').addEventListener('click', closeDone);
$('doneBg').addEventListener('click', e => { if (e.target === $('doneBg')) closeDone(); });
async function invite() {
  const me = myEntry(), p = me && placeById(me.placeId); if (!p) return;
  const url = `${location.origin}${location.pathname}?${room === CAMPUS.room ? '' : `room=${encodeURIComponent(room)}&`}place=${encodeURIComponent(p.id)}`;
  const n = goingTo(p.id).length, text = `오늘 점심 같이 가요!\n${p.name} · ${me.time} 출발 · 지금 ${n}명`;
  if (navigator.share) { try { await navigator.share({ title: '같이 점심', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('초대 문구를 복사했어요. 단톡방에 붙여 넣으세요'); }
  catch { toast('복사가 막혔어요. 위쪽 링크 버튼을 써 주세요'); }
}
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
$('cheap').addEventListener('click', () => { prefs.cheap = !prefs.cheap; savePrefs(); render(); });
$('walkChip').addEventListener('click', () => { const open = $('walkBox').hidden; $('walkBox').hidden = !open; $('walkChip').setAttribute('aria-expanded', open); });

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
    return `<li class="flex items-end gap-2${cont ? ' !mt-0.5' : ''}">${cont ? '<span class="size-9 shrink-0"></span>' : avatar(m.name, 'size-9')}<div class="max-w-[75%]">${cont ? '' : `<p class="mb-0.5 text-[12px] font-semibold text-sub">${esc(m.name)}</p>`}<p class="rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-[15px] leading-snug break-words">${esc(m.text)}</p></div><span class="text-[11px] text-mute">${timeOf(m.at)}</span></li>`;
  }).join('') : `<li class="py-6 text-center text-[14px] leading-relaxed text-sub"><span class="mx-auto mb-3 block size-28 rounded-full bg-brand-soft">${Lunch.mascot('노래하는')}</span>같이 가는 사람끼리만 보이는 채팅방이에요.<br>만날 곳과 시간을 정해 보세요. 내일이면 사라져요.</li>`;
  if (atBottom || !data._polled) list.scrollTop = list.scrollHeight;
}
function fillChatHead() {
  const p = placeById(chatId), ents = goingTo(chatId);
  if (!p) return;
  const times = [...new Set(ents.map(e => e.time).filter(Boolean))].sort();
  $('cDish').innerHTML = dishOf(p);
  $('cName').textContent = p.name;
  $('cSub').textContent = `${ents.length}명${times.length ? ' · ' + times.join(', ') + ' 출발' : ''}`;
  $('cMembers').innerHTML = ents.map(e => `<span class="inline-flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-[13px] font-medium ${e.mine ? 'bg-brand-soft text-brand' : 'bg-canvas text-sub'}">${avatar(e.name, 'size-7')}${esc(e.name)}</span>`).join('');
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

/* 룰렛: 조건에 맞는 가게 중 후보 8곳만 올려서 이름과 그림이 읽히게 함 */
const WHEEL_MAX = 8, WEDGE = ['#3182f6', '#ffffff', '#8cc0ff', '#ffffff', '#1b64da', '#ffffff', '#64a8ff', '#ffffff'];
let cands = [], candSig = '', angle = 0, spinning = false;
const shortName = n => { const t = n.replace(/\(.*\)/, '').replace(/\s?(양천구청|목동중앙|목동8단지|오목교|목동|신정)점$/, '').trim(); return t.length > 7 ? t.slice(0, 6) + '…' : t; };
function pickCands() {
  const a = filtered();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  cands = a.slice(0, WHEEL_MAX); angle = 0; $('pick').innerHTML = ''; paintWheel();
}
function drawWheel() { // 조건이 바뀌었을 때만 후보를 다시 뽑음
  if (spinning) return;
  const sig = filtered().map(p => p.id).sort().join();
  if (sig === candSig) return;
  candSig = sig; pickCands();
}
function paintWheel() {
  const n = cands.length, seg = 360 / (n || 1), at = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return `${(150 + r * Math.cos(a)).toFixed(2)} ${(150 + r * Math.sin(a)).toFixed(2)}`; };
  const w = $('wheel');
  w.style.transition = 'none'; w.style.transform = `rotate(${angle}deg)`;
  w.innerHTML = n ? `<svg viewBox="0 0 300 300" aria-hidden="true"><circle cx="150" cy="150" r="149" fill="#1b64da"/>${cands.map((p, i) => {
    const c = n % 2 && i === n - 1 ? '#d6e9ff' : WEDGE[i % WEDGE.length], dark = c === '#3182f6' || c === '#1b64da';
    const shape = n === 1 ? `<circle cx="150" cy="150" r="142" fill="${c}"/>` : `<path d="M150 150L${at(i * seg, 142)}A142 142 0 ${seg > 180 ? 1 : 0} 1 ${at((i + 1) * seg, 142)}Z" fill="${c}"/>`;
    return `${shape}<g transform="rotate(${(i + .5) * seg} 150 150)"><text x="150" y="30" text-anchor="middle" font-size="13" font-weight="700" fill="${dark ? '#fff' : '#191f28'}">${esc(shortName(p.name))}</text>${dishOf(p).replace('<svg ', '<svg x="127" y="38" width="46" height="46" ')}</g>`;
  }).join('')}${Array.from({ length: 24 }, (_, i) => `<circle cx="${at(i * 15, 145.5).split(' ')[0]}" cy="${at(i * 15, 145.5).split(' ')[1]}" r="1.8" fill="#fff"/>`).join('')}</svg>` : '';
  $('spinBtn').disabled = !n; $('candNote').textContent = n ? `조건에 맞는 ${filtered().length}곳 중 ${n}곳이 후보예요` : '조건에 맞는 가게가 없어요. 가게 찾기에서 조건을 풀어 주세요.';
  $('reCands').hidden = filtered().length <= WHEEL_MAX;
}
$('reCands').addEventListener('click', () => { if (!spinning) pickCands(); });
$('spinBtn').addEventListener('click', () => {
  const n = cands.length; if (spinning || !n) return;
  track('spin'); spinning = true; $('spinBtn').disabled = true; $('reCands').disabled = true; $('pick').innerHTML = '<p class="py-5 text-center text-[17px] font-bold">두구두구…</p>';
  $('hub').innerHTML = Lunch.mascot('깜짝놀란');
  const seg = 360 / n, idx = Math.floor(Math.random() * n), stop = -(idx + .5) * seg + (Math.random() - .5) * seg * .6;
  const turn = ((stop - angle) % 360 + 360) % 360 + (reduce ? 0 : 360 * 5), w = $('wheel'), ms = reduce ? 0 : 3400;
  angle += turn;
  w.getBoundingClientRect(); w.style.transition = ms ? `transform ${ms}ms cubic-bezier(.12,.72,.12,1)` : 'none'; w.style.transform = `rotate(${angle}deg)`;
  setTimeout(() => {
    spinning = false; $('spinBtn').disabled = false; $('reCands').disabled = false; $('spinBtn').textContent = '한 번 더 돌리기';
    $('hub').innerHTML = Lunch.mascot('신난');
    const it = cands[idx];
    $('pick').innerHTML = `<button type="button" data-open="${esc(it.id)}" class="popin flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-brand-soft p-3 text-left">${tile(it, 'size-16 rounded-2xl p-1.5 !bg-white')}<span class="min-w-0 flex-1"><span class="block text-[12px] font-bold text-brand">오늘은 여기!</span><span class="block truncate text-[17px] font-bold text-ink">${esc(it.name)}</span><span class="block text-[13px] text-sub">${esc(it.cat)} · 도보 ${it.walk}분${goingTo(it.id).length ? ` · ${goingTo(it.id).length}명 가요` : ''}</span></span>${chevron}</button>`;
  }, ms + 60);
});

/* 시작 */
let placesFail = false;
async function loadPlaces() {
  try { const r = await fetch(CAMPUS.places); if (!r.ok) throw 0; places = await r.json(); placesFail = false; } catch { placesFail = true; }
}
async function start() {
  $('walk').value = prefs.walk; $('sort').value = prefs.sort;
  $('logo').innerHTML = Lunch.logo(); $('hub').innerHTML = Lunch.mascot('상냥한'); $('noScene').innerHTML = tableScene([{ mascot: '배고픈' }], { empty: 2 });
  renderCats(); setTab(prefs.tab || 'find'); render();
  await loadPlaces();
  render();
  await refresh(); render();
  // 공유 링크(?place=가게)로 오면 그 가게를 바로 엶
  const linked = new URLSearchParams(location.search).get('place');
  const target = linked && placeById(linked) ? linked : null;
  if (firstVisit) { waitingPlace = target; openName(prefs.name, true); } else if (target) openSheet(target);
  setInterval(() => { if (document.visibilityState === 'visible' && mode === 'server') refresh(); }, 10000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && mode === 'server') refresh(); });
}
start();
}

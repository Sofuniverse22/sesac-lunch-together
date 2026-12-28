{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const room = (new URLSearchParams(location.search).get('room') || 'sesac-yangcheon').toLowerCase();
const COLS = [['visit', '방문'], ['back', '다시 옴'], ['open', '가게 보기'], ['join', '참여'], ['match', '2명 이상'], ['say', '채팅'], ['review', '한줄평'], ['spin', '룰렛'], ['fav', '즐겨찾기']];
let key = ls.get('lt-stats-key', ''), days = 28, data = null, asked = 0;
$('home').href = './?room=' + encodeURIComponent(room);

const pct = (n, all) => all ? `${Math.round(n / all * 100)}%` : '-';
const md = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
function say(t) { $('msg').hidden = !t; $('msg').textContent = t || ''; }

async function load() {
  $('periods').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.days === days)));
  $('keyForm').hidden = !!key; $('body').hidden = !key;
  if (!key) return;
  const mine = ++asked; // 기간을 빨리 바꾸면 마지막 요청만 보여 줌
  let res, d;
  try { res = await fetch(`/api/stats?room=${encodeURIComponent(room)}&days=${days}`, { headers: { 'x-stats-key': encodeURIComponent(key) } }); d = await res.json(); }
  catch { if (mine === asked) say('연결하지 못했어요. 잠시 뒤 다시 해 주세요.'); return; }
  if (mine !== asked) return;
  if (!res.ok) {
    say(d.error || '기록을 불러오지 못했어요.');
    $('result').hidden = true;
    if (res.status === 401) { key = ''; ls.set('lt-stats-key', ''); $('keyForm').hidden = false; $('body').hidden = true; }
    return;
  }
  data = d; draw();
}

function draw() {
  const { total: t, days: rows, since } = data;
  $('sub').textContent = since ? `${room} 방 · ${md(since)}부터 측정` : `${room} 방`;
  $('result').hidden = !t;
  say(t ? '' : '아직 쌓인 기록이 없어요. 누군가 앱을 열면 여기에 보여요.');
  if (!t) return;
  $('funnel').innerHTML = [['visit', '방문'], ['open', '가게 보기'], ['join', '참여'], ['match', '2명 이상 모임']].map(([k, label]) =>
    `<li><div class="flex items-baseline justify-between text-[14px]"><span class="font-semibold">${label}</span><span class="tabular-nums"><b>${t[k]}</b>${k === 'visit' ? '' : ` <span class="text-sub">(${pct(t[k], t.visit)})</span>`}</span></div>
    <div class="mt-1.5 h-2.5 rounded-r-[4px] bg-canvas"><div class="h-full rounded-r-[4px] bg-brand" style="width:${t.visit ? t[k] / t.visit * 100 : 0}%"></div></div></li>`).join('');
  $('others').innerHTML = [['back', '서로 다른 날 2일 이상 방문'], ['say', '채팅 보냄'], ['review', '한줄평 남김'], ['spin', '룰렛 돌림'], ['fav', '가게 즐겨찾기함']].map(([k, label]) =>
    `<div class="flex items-baseline justify-between py-2.5 text-[14px]"><dt>${label}</dt><dd class="tabular-nums"><b>${t[k]}</b> <span class="text-sub">(${pct(t[k], t.visit)})</span></dd></div>`).join('');

  const max = Math.max(1, ...rows.map(r => r.visit));
  $('max').textContent = `최대 ${max}`;
  $('chart').innerHTML = rows.map((r, i) => `<button type="button" data-i="${i}" aria-label="${md(r.date)} 방문 ${r.visit}" class="group flex h-full max-w-8 min-w-0 flex-1 cursor-pointer items-end"><span class="block w-full rounded-t-[4px] bg-brand group-hover:bg-brand-dark group-focus-visible:bg-brand-dark" style="height:${r.visit / max * 100}%"></span></button>`).join('');
  $('from').textContent = md(rows[0].date); $('to').textContent = rows.length > 1 ? md(rows.at(-1).date) : '';
  tip(rows.length - 1);

  $('thead').innerHTML = `<tr><th class="py-2 pr-3 text-left font-semibold">날짜</th>${COLS.map(([, l]) => `<th class="px-2 py-2 font-semibold">${l}</th>`).join('')}</tr>`;
  $('tbody').innerHTML = [...rows].reverse().map(r => `<tr><th class="py-2 pr-3 text-left font-medium">${esc(r.date.slice(5))}</th>${COLS.map(([k]) => `<td class="px-2 py-2">${r[k]}</td>`).join('')}</tr>`).join('');
}
function tip(i) { const r = data?.days[i]; if (r) $('tip').textContent = `${md(r.date)}: 방문 ${r.visit}, 그중 전에 온 적 있는 기기 ${r.back}`; }

const onBar = e => { const b = e.target.closest('[data-i]'); if (b) tip(+b.dataset.i); };
for (const ev of ['pointerover', 'focusin', 'click']) $('chart').addEventListener(ev, onBar);
$('periods').addEventListener('click', e => { const b = e.target.closest('[data-days]'); if (b) { days = +b.dataset.days; load(); } });
$('keyForm').addEventListener('submit', e => { e.preventDefault(); key = $('keyInput').value.trim(); $('keyInput').value = ''; ls.set('lt-stats-key', key); say(''); load(); });
$('forget').addEventListener('click', () => { key = ''; ls.set('lt-stats-key', ''); say(''); load(); });
$('nostat').checked = ls.get('lt-nostat', false) === true;
$('nostat').addEventListener('change', e => ls.set('lt-nostat', e.target.checked));
$('csv').addEventListener('click', () => {
  const lines = [['날짜', ...COLS.map(c => c[1])], ...data.days.map(r => [r.date, ...COLS.map(([k]) => r[k])])];
  const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.join(',')).join('\n')], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `lunch-stats-${room.replace(/[^a-z0-9-]/g, '')}-${days}d.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
load();
}

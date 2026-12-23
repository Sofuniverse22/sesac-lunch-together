// 스크린샷용 시연 데이터와 장면. 닉네임과 채팅은 모두 지어낸 시연용이에요.
// 실제 가게에 대한 평가(한줄평)는 넣지 않아요.
const ROOM = 'sesac-yangcheon';
const ME = 'demo-token-me-000000001';
const people = [
  { token: ME, name: '상냥한치즈김밥', placeId: 'p01', time: '12:30' },
  { token: 'demo-token-000000000002', name: '배고픈떡볶이', placeId: 'p01', time: '12:30' },
  { token: 'demo-token-000000000003', name: '수줍은돈가스', placeId: 'p01', time: '12:30' },
  { token: 'demo-token-000000000004', name: '씩씩한쌀국수', placeId: 'p03', time: '12:10' },
  { token: 'demo-token-000000000005', name: '느긋한비빔밥', placeId: 'p07', time: '12:40' },
];

export default {
  storage: { 'lt-token': ME, 'lt-prefs': { name: '상냥한치즈김밥', time: '12:30', walk: 10, cat: '전체', cheap: false, sort: 'near', tab: 'find' } },
  async seed(api) {
    for (const p of people) await api('/api/board', { room: ROOM, action: 'join', ...p });
    await api('/api/board', { room: ROOM, token: people[1].token, action: 'say', placeId: 'p01', text: '12시 반에 1층 로비에서 만나요' });
    await api('/api/board', { room: ROOM, token: ME, action: 'say', placeId: 'p01', text: '좋아요, 저 먼저 내려가 있을게요' });
    await api('/api/board', { room: ROOM, token: people[2].token, action: 'say', placeId: 'p01', text: '저도 바로 갈게요!' });
  },
  scenes: [
    { name: '1-home', run: async page => { await page.click('[role="tab"][data-tab="find"]'); } },
    { name: '2-detail', run: async page => { await page.click('#list [data-open="p01"]'); } },
    { name: '3-chat', run: async page => { await page.click('#list [data-open="p01"]'); await page.waitForTimeout(400); await page.click('#sChat'); await page.waitForTimeout(800); } },
    { name: '4-today', run: async page => { await page.click('[role="tab"][data-tab="today"]'); } },
  ],
};

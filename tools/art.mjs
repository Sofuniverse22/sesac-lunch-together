// 캐릭터로 앱 아이콘과 카톡 미리보기 그림을 다시 만들어요: node tools/art.mjs
import { chromium } from 'playwright';
await import('../characters.js');
const { Lunch } = globalThis;
const browser = await chromium.launch(), page = await browser.newPage();
const shot = async (html, w, h, path, scale = 1) => {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"><style>*{animation:none!important;box-sizing:border-box}body{margin:0;font-family:"Pretendard Variable";word-break:keep-all}</style>${html}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path });
};
for (const s of [180, 192, 512]) await shot(`<div style="width:${s}px;height:${s}px;background:#3182f6;padding:${s * .1}px">${Lunch.logo()}</div>`, s, s, `icon-${s}.png`);
const crew = ['배고픈떡볶이', '상냥한치즈김밥', '신난핫도그', '느긋한비빔밥', '수줍은소룡포'];
await shot(`<div style="position:relative;width:1200px;height:630px;overflow:hidden;background:linear-gradient(#2f7ff4,#1f6be4);color:#fff;text-align:center">
  <h1 style="margin:52px 0 0;font-size:112px;line-height:1.1;letter-spacing:-.03em">오늘 점심</h1>
  <p style="margin:14px 0 0;font-size:38px;font-weight:600">혼자든 같이든, 오늘은 뭐 먹을까요?</p>
  <div style="position:absolute;left:0;right:0;bottom:58px;display:flex;justify-content:center">${crew.map(n => `<div style="width:285px;margin:0 -28px">${Lunch.full(n)}</div>`).join('')}</div>
  <div style="position:absolute;left:-10%;right:-10%;top:508px;height:420px;border-radius:50%;background:#fff"></div>
  <div style="position:absolute;left:0;right:0;bottom:6px;display:flex;justify-content:center;gap:34px">${['떡볶이', '계란말이', '짜장면', '유부초밥'].map(d => `<div style="width:92px">${Lunch.dish(d)}</div>`).join('')}</div>
</div>`, 1200, 630, 'og.png');
await browser.close();

// HTML로 그리는 장면: 휴대폰·링크 공유(모바일 화면과 og:image), 엔딩 카드, 썸네일.
// 파비콘 그림은 overlays.mjs의 FAVICON_JS(M3 앱 tab.js의 draw()와 같은 방식)로 그린다.
import { readFileSync } from 'node:fs';
import { BASE_CSS, FAVICON_JS, OUT_W, OUT_H } from './overlays.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;


const doc = (css, body, js = '') => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${BASE_CSS}
html,body{background:#efebe3}
${css}</style></head><body>${body}<script>${FAVICON_JS}${js}</script></body></html>`;

// 휴대폰 + 링크 공유 장면. a: assets.json, shownUrl: 화면에 보일 주소
export function mobileScene({ mobilePng, ogPng, a, shownUrl, duration }) {
  const screenW = 406, screenH = 860;
  const imgH = Math.round((a.mobileHeightCss / 390) * screenW);
  const maxScroll = Math.max(0, imgH - screenH);
  const target = Math.min(maxScroll, Math.round(screenH * 0.62));
  const host = shownUrl.replace(/^https?:\/\//, '').split('/')[0];
  const css = `
.bg{position:absolute;inset:0;background:radial-gradient(1200px 700px at 30% 40%,#f7f4ee 0%,#efebe3 60%,#e6e0d4 100%)}
.stage{position:absolute;inset:0;transform-origin:55% 45%;animation:drift ${duration}s linear both}
@keyframes drift{from{transform:scale(1)}to{transform:scale(1.045)}}
.phone{position:absolute;left:330px;top:70px;width:${screenW + 28}px;height:${screenH + 28}px;border-radius:66px;background:#141416;padding:14px;
  box-shadow:0 40px 90px rgba(40,30,10,.28),0 0 0 2px #2a2a2e inset;animation:up .7s cubic-bezier(.2,.8,.2,1) both}
.screen{width:${screenW}px;height:${screenH}px;border-radius:52px;overflow:hidden;background:#fff;position:relative}
.screen img{position:absolute;left:0;top:0;width:${screenW}px;height:${imgH}px}
.notch{position:absolute;left:50%;top:22px;width:120px;height:34px;margin-left:-60px;border-radius:20px;background:#141416;z-index:2}
.chat{position:absolute;left:900px;top:190px;width:700px}
.who{font-size:26px;font-weight:600;color:#77736b;margin:0 0 12px 8px;animation:fade .4s 2.6s both}
.bubble{display:inline-block;max-width:700px;padding:20px 26px;border-radius:30px 30px 30px 10px;background:#fff;color:#141416;font-size:30px;font-weight:600;
  box-shadow:0 10px 30px rgba(40,30,10,.12);animation:pop .45s 2.7s cubic-bezier(.2,.9,.3,1.25) both}
.link{display:block;margin-top:8px;font-size:25px;font-weight:500;color:#2347b5;word-break:break-all}
.card{margin-top:18px;width:620px;border-radius:26px;overflow:hidden;background:#fff;box-shadow:0 22px 60px rgba(40,30,10,.22);animation:pop .5s 3.4s cubic-bezier(.2,.9,.3,1.2) both}
.card img{display:block;width:620px;height:${Math.round((620 * 630) / 1200)}px}
.card .t{padding:20px 26px 6px;font-size:30px;font-weight:700;color:#141416}
.card .d{padding:0 26px;font-size:23px;font-weight:500;color:#55555c;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.card .h{padding:12px 26px 22px;font-size:22px;font-weight:600;color:#8a8a92}
@keyframes up{from{transform:translateY(60px);opacity:0}to{transform:none;opacity:1}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes pop{from{transform:translateY(24px) scale(.96);opacity:0}to{transform:none;opacity:1}}
`;
  const body = `<div class="bg"></div><div class="stage">
<div class="phone"><div class="screen"><div class="notch"></div><img id="shot" src="${dataUrl(mobilePng)}"></div></div>
<div class="chat"><div class="who">팀 채팅방에 링크 보내기</div>
<div class="bubble">이번 주 우리 AI 추천 순위<span class="link">${esc(shownUrl)}</span></div>
<div class="card"><img src="${dataUrl(ogPng)}"><div class="t">${esc(a.ogTitle)}</div><div class="d">${esc(a.ogDescription)}</div><div class="h">${esc(host)}</div></div></div></div>`;
  // 화면 안 스크롤: 0.9초 머문 뒤 ${target}px까지 부드럽게 내려간다.
  const js = `window.seek = function (t) { var u = Math.max(0, Math.min(1, (t - 0.9) / 2.6)); u = u * u * u * (u * (u * 6 - 15) + 10); document.getElementById('shot').style.transform = 'translateY(' + (-${target} * u) + 'px)'; };`;
  return doc(css, body, js);
}

// 엔딩 카드
export function endScene({ title, tagline, url, repo, source, note, icons }) {
  const css = `
html,body{background:#141416}
.wrap{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;animation:drift 6s linear both}
@keyframes drift{from{transform:scale(1)}to{transform:scale(1.035)}}
.icons{display:flex;gap:26px;margin-bottom:44px}
.icons img{width:96px;height:96px;image-rendering:pixelated;border-radius:6px;box-shadow:0 14px 36px rgba(0,0,0,.45);animation:flip .6s cubic-bezier(.2,.9,.3,1.2) both}
.icons img:nth-child(2){animation-delay:.12s}.icons img:nth-child(3){animation-delay:.24s}
h1{font-size:104px;font-weight:800;letter-spacing:-.03em;line-height:1.05;animation:rise .6s .2s both}
.tag{margin-top:22px;font-size:34px;font-weight:500;color:#c9c9cf;animation:rise .6s .35s both}
.url{margin-top:56px;font-size:48px;font-weight:700;color:#ffd447;animation:rise .6s .55s both}
.repo{margin-top:16px;font-size:30px;font-weight:500;color:#c9c9cf;animation:rise .6s .65s both}
.src{margin-top:40px;font-size:30px;font-weight:600;color:#fff;animation:rise .6s .8s both}
.note{margin-top:12px;font-size:24px;font-weight:500;color:#8a8a92;animation:rise .6s .9s both}
@keyframes rise{from{transform:translateY(26px);opacity:0}to{transform:none;opacity:1}}
@keyframes flip{from{transform:rotateX(90deg);opacity:0}to{transform:none;opacity:1}}
`;
  const body = `<div class="wrap"><div class="icons">${icons.map((i) => `<img data-rank="${i.rank}" data-dir="${i.dir}">`).join('')}</div>
<h1>${esc(title)}</h1><div class="tag">${esc(tagline)}</div><div class="url">${esc(url)}</div><div class="repo">${esc(repo)}</div>
<div class="src">${esc(source)}</div><div class="note">${esc(note)}</div></div>`;
  return doc(css, body);
}

// 썸네일 1280×720: 실제 탭 줄 확대 화면 + 큰 제목
export function thumbScene({ tabPng, headline, sub, badge }) {
  const css = `
html,body{width:1280px;height:720px;background:#efebe3}
.bg{position:absolute;inset:0;background:radial-gradient(900px 500px at 50% 30%,#f9f6f0 0%,#efebe3 65%,#e2dbcd 100%)}
.tabs{position:absolute;left:70px;top:64px;width:1140px;border-radius:26px;overflow:hidden;box-shadow:0 30px 70px rgba(40,30,10,.3)}
.tabs img{display:block;width:1140px}
h1{position:absolute;left:70px;right:70px;top:410px;font-size:92px;font-weight:900;letter-spacing:-.035em;line-height:1.08;color:#141416}
h1 span{color:#c8371d}
.sub{position:absolute;left:74px;top:600px;font-size:36px;font-weight:700;color:#55555c}
.badge{position:absolute;right:36px;top:24px;padding:8px 18px;border-radius:10px;background:rgba(214,32,32,.92);color:#fff;font-size:26px;font-weight:800}
`;
  const body = `<div class="bg"></div><div class="tabs"><img src="${dataUrl(tabPng)}"></div><h1>${headline}</h1><div class="sub">${esc(sub)}</div>${badge ? `<div class="badge">${esc(badge)}</div>` : ''}`;
  return doc(css, body);
}

export const SCENE_SIZE = { w: OUT_W, h: OUT_H };

// 사람이 쓰는 것처럼 보이는 입력. 페이지에는 CDP 마우스·키 이벤트를 실제로 보내고(호버·클릭·입력이 실제로 일어남),
// 같은 좌표를 타임라인에 남겨 편집 단계가 부드러운 커서를 그린다. 난수는 시드를 고정해 매번 같은 움직임을 낸다.
export function rng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 최소 저크(minimum-jerk) 곡선: 손으로 마우스를 옮길 때의 속도 모양(천천히 출발 → 빠르게 → 천천히 멈춤)
const mj = (u) => u * u * u * (10 - 15 * u + 6 * u * u);

export function createHuman(page, timeline, { seed = 7 } = {}) {
  const rand = rng(seed);
  const pos = { x: null, y: null };
  const log = (e) => timeline.push({ t: performance.now(), ...e });
  const send = (params) => page.send('Input.dispatchMouseEvent', params);

  return {
    pos,
    place(x, y) {
      pos.x = x;
      pos.y = y;
      log({ type: 'cursor', x, y, appear: true });
    },
    // 현재 위치에서 (x, y)까지 살짝 휜 경로로 옮긴다. 시간은 거리에 따라 0.35~0.9초.
    async moveTo(x, y, { ms } = {}) {
      if (pos.x == null) this.place(x + 260, y + 180);
      const x0 = pos.x;
      const y0 = pos.y;
      const dist = Math.hypot(x - x0, y - y0);
      const dur = ms ?? Math.min(900, 330 + 150 * Math.log2(1 + dist / 40));
      // 진행 방향에 수직으로 거리의 4~9%만큼 휘게 한다.
      const bend = (rand() < 0.5 ? -1 : 1) * dist * (0.04 + rand() * 0.05);
      const nx = -(y - y0) / (dist || 1);
      const ny = (x - x0) / (dist || 1);
      const cx = (x0 + x) / 2 + nx * bend;
      const cy = (y0 + y) / 2 + ny * bend;
      const start = performance.now();
      for (;;) {
        const u = Math.min(1, (performance.now() - start) / dur);
        const e = mj(u);
        const px = (1 - e) * (1 - e) * x0 + 2 * (1 - e) * e * cx + e * e * x;
        const py = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * cy + e * e * y;
        pos.x = px;
        pos.y = py;
        log({ type: 'cursor', x: px, y: py });
        await send({ type: 'mouseMoved', x: px, y: py, button: 'none' });
        if (u >= 1) break;
        await sleep(14);
      }
    },
    // modifiers: 2 = Ctrl(링크를 뒤쪽 새 탭으로 연다)
    async click({ hold = 70 + Math.round(rand() * 40), modifiers = 0 } = {}) {
      log({ type: 'click', x: pos.x, y: pos.y, modifiers });
      await send({ type: 'mousePressed', x: pos.x, y: pos.y, button: 'left', buttons: 1, clickCount: 1, modifiers });
      await sleep(hold);
      await send({ type: 'mouseReleased', x: pos.x, y: pos.y, button: 'left', buttons: 0, clickCount: 1, modifiers });
    },
    // 한 글자씩 입력(한글 음절 단위). 글자 사이 간격 90~190ms, 띄어쓰기 앞뒤는 조금 더 쉰다.
    async type(text) {
      for (const ch of text) {
        log({ type: 'key', ch });
        await page.send('Input.insertText', { text: ch });
        await sleep(90 + rand() * 100 + (ch === ' ' ? 80 : 0));
      }
    },
    async key(key, code, vk) {
      log({ type: 'key', ch: key });
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, text: key === 'Enter' ? '\r' : undefined });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    },
    // 휠로 dy(CSS px)만큼 내린다. 한 번에 100px씩, 사람이 휠을 굴리는 간격으로 보낸다(Chrome이 부드럽게 스크롤).
    async wheel(dy) {
      const step = Math.sign(dy) * 100;
      let left = dy;
      log({ type: 'scroll', dy });
      while (Math.abs(left) > 0.5) {
        const d = Math.abs(left) < 100 ? left : step;
        await send({ type: 'mouseWheel', x: pos.x, y: pos.y, deltaX: 0, deltaY: d });
        left -= d;
        await sleep(55 + rand() * 30);
      }
    },
  };
}

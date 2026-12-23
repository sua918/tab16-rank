// 창 없는 헤드리스 Chrome. 화면·포커스와 무관하게 자막·카드 PNG를 그리고, 모바일 화면을 찍는 데 쓴다.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { connectPipe, pageSession } from './cdp.mjs';
import { CHROME } from './chrome.mjs';

export async function launchHeadless() {
  const profile = mkdtempSync(path.join(os.tmpdir(), 'tab16-headless-'));
  const proc = spawn(
    CHROME,
    ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--lang=ko', '--force-color-profile=srgb', 'about:blank'],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  );
  const cdp = connectPipe(proc.stdio[3], proc.stdio[4]);
  await cdp.send('Browser.getVersion');
  const newPage = async ({ width, height, dpr = 1, mobile = false, transparent = false }) => {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const p = pageSession(cdp, sessionId, targetId);
    await p.send('Page.enable');
    await p.send('Runtime.enable');
    await p.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
    if (mobile) await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (transparent) await p.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    return {
      ...p,
      async goto(url, timeoutMs = 20000) {
        const loaded = p.waitFor('Page.loadEventFired', () => true, timeoutMs);
        await p.send('Page.navigate', { url });
        await loaded;
        await p.evaluate('document.fonts.ready.then(() => true)');
      },
      async setHtml(html) {
        const { frameTree } = await p.send('Page.getFrameTree');
        await p.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
        await p.evaluate('document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))');
      },
      // clip: CSS 픽셀 영역. 없으면 보이는 영역 전체.
      async png(clip, beyond = false) {
        const r = await p.send('Page.captureScreenshot', { format: 'png', clip: clip && { ...clip, scale: 1 }, captureBeyondViewport: beyond, fromSurface: true });
        return Buffer.from(r.data, 'base64');
      },
      close: () => cdp.send('Target.closeTarget', { targetId }).catch(() => {}),
    };
  };
  return {
    newPage,
    // 프로세스가 끝날 때까지 기다린다(바로 process.exit하면 Windows의 Node가 파이프 정리 중 중단될 수 있다).
    async close() {
      try {
        await cdp.send('Browser.close');
      } catch {}
      await new Promise((r) => {
        if (proc.exitCode != null) return r();
        const t = setTimeout(() => {
          try {
            proc.kill();
          } catch {}
          r();
        }, 3000);
        proc.once('exit', () => {
          clearTimeout(t);
          r();
        });
      });
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {}
    },
  };
}

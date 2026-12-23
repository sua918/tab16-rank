// 녹화용 실제 Chrome 실행. 깨끗한 임시 프로필(북마크·다른 탭·로그인·알림 없음)로 띄우고, 창을 모든 모니터 밖으로 옮겨
// 사용자 화면과 포커스를 가져가지 않게 한다. 조작은 CDP(파이프)로만 하고, 탭 고정은 임시 프로필에만 로드한 확장이 한다.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectPipe, pageSession } from './cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function win(...args) {
  return execFileSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', path.join(here, 'win.ps1'), ...args.map(String)], { encoding: 'utf8' }).trim();
}
const parseWin = (line) => {
  const [hwnd, pid, cls, rect, title, vis, kind] = line.split('\t');
  const [x, y, w, h] = rect.split(',').map(Number);
  return { hwnd, pid: Number(pid), cls, x, y, w, h, title, visible: vis !== 'hidden', tool: kind === 'tool' };
};

// 첫 실행 안내·번역·비밀번호 저장·알림 같은 거품 창이 뜨지 않게 프로필 기본값을 미리 쓴다.
function seedProfile(dir) {
  mkdirSync(path.join(dir, 'Default'), { recursive: true });
  const prefs = {
    browser: { has_seen_welcome_page: true, check_default_browser: false },
    bookmark_bar: { show_on_all_tabs: false },
    translate: { enabled: false },
    credentials_enable_service: false,
    autofill: { profile_enabled: false, credit_card_enabled: false },
    profile: { password_manager_enabled: false, default_content_setting_values: { notifications: 2, geolocation: 2 } },
    intl: { accept_languages: 'ko,en' },
    search: { suggest_enabled: false },
  };
  writeFileSync(path.join(dir, 'Default', 'Preferences'), JSON.stringify(prefs));
  writeFileSync(path.join(dir, 'First Run'), '');
}

export async function launchChrome({ profileDir, dsf = 2, extensionDir = path.join(here, '..', 'ext'), startUrl = 'about:blank' }) {
  if (!existsSync(CHROME)) throw new Error(`Chrome이 없습니다: ${CHROME}`);
  seedProfile(profileDir);
  // 모든 모니터의 왼쪽 바깥. --window-position은 DIP 단위라 배율로 나눈다.
  const [vx] = win('vscreen').split(',').map(Number);
  const offX = vx - 4200;
  const args = [
    `--user-data-dir=${profileDir}`,
    '--remote-debugging-pipe',
    '--enable-unsafe-extension-debugging',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--disable-notifications',
    '--deny-permission-prompts',
    `--force-device-scale-factor=${dsf}`,
    `--window-position=${Math.round(offX / dsf)},0`,
    '--window-size=3000,2000',
    // 화면 밖·가려진 창도 계속 그리고 타이머를 늦추지 않게 한다.
    '--disable-features=CalculateNativeWinOcclusion,Translate,MediaRouter',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--lang=ko',
    startUrl,
  ];
  // 숨긴 상태로 실행해 시작할 때 포커스를 가져가지 않게 하고(windowsHide → SW_HIDE), 화면 밖으로 옮긴 뒤
  // 활성화하지 않고 보이게 한다. 사용자가 오래 입력하지 않으면 Windows가 다른 프로그램의 포커스 요청을 허용하므로,
  // 녹화하는 동안 guard가 이 Chrome 창이 포커스를 가져가는지 감시해 바로 직전 창에 돌려준다.
  const proc = spawn(CHROME, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const guard = spawn('pwsh', ['-NoProfile', '-NonInteractive', '-File', path.join(here, 'win.ps1'), 'guard', String(proc.pid)], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  const guardLog = [];
  guard.stdout.on('data', (d) => guardLog.push(...String(d).trim().split('\n')));
  const cdp = connectPipe(proc.stdio[3], proc.stdio[4]);
  const version = await cdp.send('Browser.getVersion');
  await cdp.send('Target.setDiscoverTargets', { discover: true });

  let w = null;
  for (let i = 0; i < 80 && !w; i++) {
    await sleep(150);
    const line = win('findall', proc.pid).split('\n').filter(Boolean).map(parseWin).find((x) => x.cls === 'Chrome_WidgetWin_1' && / - Chrome$/.test(x.title));
    if (line) w = line;
  }
  if (!w) throw new Error('Chrome 창을 찾지 못했습니다');
  w = parseWin(win('move', w.hwnd, `r${offX},0,${w.w || 1940},${w.h || 1100}`));
  // 창이 어느 모니터와도 겹치지 않는지 확인한 뒤에만 보이게 한다(사용자 화면 보호).
  const [sx, sy, sw, sh] = win('vscreen').split(',').map(Number);
  const onScreen = (r) => r.x < sx + sw && r.x + r.w > sx && r.y < sy + sh && r.y + r.h > sy;
  if (onScreen(w)) {
    proc.kill();
    guard.kill();
    throw new Error(`창을 화면 밖으로 옮기지 못했습니다: ${JSON.stringify(w)}`);
  }
  // 작업 표시줄·Alt+Tab에 녹화 창이 나오면 사용자가 눌러 화면 밖 창으로 포커스가 옮겨 갈 수 있으므로 도구 창으로 바꾼다.
  w = parseWin(win('toolwindow', w.hwnd));
  // Chrome이 자기 첫 ShowWindow를 늦게 부르면(시작 정보의 SW_HIDE가 적용됨) 보이게 한 창이 다시 숨는다.
  // 연속 세 번 보이는 상태가 확인될 때까지 다시 보이게 한다. 숨은 창은 녹화 프레임이 들어오지 않는다.
  let seen = 0;
  for (let i = 0; i < 30 && seen < 3; i++) {
    if (!w.visible) {
      w = parseWin(win('shownoactivate', w.hwnd));
      seen = 0;
    } else seen++;
    await sleep(250);
    w = parseWin(win('info', w.hwnd));
    if (onScreen(w)) {
      proc.kill();
      guard.kill();
      throw new Error(`창이 화면 안으로 들어왔습니다: ${JSON.stringify(w)}`);
    }
  }
  if (!w.visible) {
    proc.kill();
    guard.kill();
    throw new Error('Chrome 창을 보이게 하지 못했습니다');
  }
  if (!w.tool) console.warn('[chrome] 녹화 창이 작업 표시줄에 보일 수 있습니다(도구 창 설정이 풀림)');
  win('paintactive', w.hwnd);

  // 탭 고정에 쓰는 확장. 툴바에 확장 아이콘이 보이지 않도록 고정할 때만 로드하고 바로 제거한다.
  let extId = null;
  const loadExt = async () => (extId = (await cdp.send('Extensions.loadUnpacked', { path: path.resolve(extensionDir) })).id);
  const unloadExt = async () => {
    if (!extId) return;
    await cdp.send('Extensions.uninstall', { id: extId }).catch(() => {});
    extId = null;
  };

  const attach = async (targetId) => {
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const p = pageSession(cdp, sessionId, targetId);
    await p.send('Page.enable');
    await p.send('Runtime.enable');
    // 창이 포커스를 갖지 않아도 입력 칸 커서·포커스 표시가 실제와 같게 보이도록 한다.
    await p.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    return p;
  };
  const targets = async () => (await cdp.send('Target.getTargets')).targetInfos;
  const extEval = async (expression) => {
    const loadedHere = !extId;
    if (loadedHere) await loadExt();
    let sw = (await targets()).find((t) => t.type === 'service_worker' && t.url.includes(extId));
    for (let i = 0; i < 20 && !sw; i++) {
      await sleep(200);
      sw = (await targets()).find((t) => t.type === 'service_worker' && t.url.includes(extId));
    }
    if (!sw) throw new Error('확장 서비스 워커를 찾지 못했습니다');
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: sw.targetId, flatten: true });
    const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    await cdp.send('Target.detachFromTarget', { sessionId }).catch(() => {});
    if (loadedHere) await unloadExt();
    if (r.exceptionDetails) throw new Error(`확장 호출 실패: ${r.exceptionDetails.exception?.description}`);
    return r.result.value;
  };

  return {
    proc,
    cdp,
    version: version.product,
    window: w,
    guardLog,
    paintActive: () => win('paintactive', w.hwnd),
    refreshWindow: () => (w = parseWin(win('info', w.hwnd))),
    targets,
    attach,
    pages: async () => (await targets()).filter((t) => t.type === 'page'),
    pin: (urlPart) => extEval(`pinByUrl(${JSON.stringify(urlPart)})`),
    activate: (urlPart) => extEval(`activateByUrl(${JSON.stringify(urlPart)})`),
    listTabs: () => extEval('listTabs()'),
    async close() {
      try {
        await cdp.send('Browser.close');
      } catch {}
      await sleep(500);
      for (const p of [proc, guard]) {
        try {
          p.kill();
        } catch {}
      }
    },
  };
}

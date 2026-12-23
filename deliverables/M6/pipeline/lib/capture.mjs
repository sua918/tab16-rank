// 창 하나만 녹화한다(Windows Graphics Capture, ffmpeg gfxcapture). 화면 밖·가려진 창도 그대로 찍히고 마우스 커서는 넣지 않는다.
// 창 내용이 바뀔 때만 프레임이 들어오므로(VFR) 편집 단계에서 고정 프레임레이트로 바꾼다.
import { spawn } from 'node:child_process';

export function startCapture({ hwnd, out, fps = 60 }) {
  const args = [
    '-hide_banner',
    '-loglevel', 'info',
    '-y',
    '-filter_complex', `gfxcapture=hwnd=${hwnd}:capture_cursor=0:max_framerate=${fps},hwdownload,format=bgra`,
    '-fps_mode', 'passthrough',
    // 글자 가장자리 색이 번지지 않게 4:4:4로, 거의 무손실(CRF 6)로 저장한다. 중간 파일이라 용량보다 화질을 우선한다.
    // 화면이 멈춰 있으면 프레임이 드물게 오므로 인코더가 프레임을 붙잡아 두지 않게 zerolatency로 둔다.
    '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-crf', '6', '-pix_fmt', 'yuv444p',
    out,
  ];
  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let log = '';
  let started = null;
  const firstFrame = new Promise((resolve, reject) => {
    proc.stderr.on('data', (d) => {
      log += d;
      if (!started && /frame=\s*[1-9]\d*/.test(log)) {
        started = performance.now();
        resolve(started);
      }
    });
    proc.on('exit', (code) => {
      if (!started) reject(new Error(`녹화가 시작되지 않았습니다(ffmpeg ${code}):\n${log.slice(-1500)}`));
    });
    // 창이 숨어 있으면 프레임이 하나도 오지 않는다. 오래 기다리지 않고 실패로 알린다.
    setTimeout(() => {
      if (started) return;
      proc.kill();
      reject(new Error('8초 동안 녹화 프레임이 들어오지 않았습니다(창이 숨어 있거나 최소화됨)'));
    }, 8000);
  });
  return {
    proc,
    firstFrame,
    log: () => log,
    // 멈춘 화면에서는 캡처 스레드가 다음 프레임을 기다리느라 종료 요청('q')을 처리하지 못한다.
    // poke(화면을 조금 바꾸는 함수)를 주면 ffmpeg가 끝날 때까지 0.15초마다 불러 프레임을 만든다.
    stop: (poke) =>
      new Promise((resolve) => {
        if (proc.exitCode != null) return resolve(proc.exitCode);
        let done = false;
        const killer = setTimeout(() => proc.kill(), 15000);
        proc.on('exit', (code) => {
          done = true;
          clearTimeout(killer);
          resolve(code);
        });
        try {
          proc.stdin.write('q');
        } catch {
          proc.kill();
        }
        (async () => {
          while (poke && !done) {
            await poke().catch(() => {});
            await new Promise((r) => setTimeout(r, 150));
          }
        })();
      }),
  };
}

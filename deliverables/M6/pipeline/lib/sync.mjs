// 녹화(capture.mkv)에서 동기화 표시 프레임을 찾는다. 시작 표시는 페이지 바탕 자홍색(#ff00ff), 끝 표시는 청록색 덮개(#00ffff).
// 페이지 보기 영역 가운데 작은 사각형의 평균 색(YUV)을 프레임마다 읽어 판정한다.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export function frameColors(capture, viewport) {
  // 보기 영역 안, 캘리브레이션 사각형을 피한 오른쪽 아래 구역
  const w = 200, h = 120;
  const x = viewport.x + viewport.w * 2 - w - 80;
  const y = viewport.y + viewport.h * 2 - h - 80;
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-f', 'lavfi', '-i', `movie=${path.basename(capture)},crop=${w}:${h}:${x}:${y},signalstats`,
      '-show_entries', 'frame=pts_time:frame_tags=lavfi.signalstats.YAVG,lavfi.signalstats.UAVG,lavfi.signalstats.VAVG', '-of', 'csv=p=0'],
    { cwd: path.dirname(capture), encoding: 'utf8', maxBuffer: 64 << 20 },
  );
  return out.trim().split(/\r?\n/).map((l) => {
    const [t, y2, u, v] = l.split(',').map(Number);
    return { t, y: y2, u, v };
  });
}

const isMagenta = (f) => f.u > 180 && f.v > 180;
const isCyan = (f) => f.v < 60 && f.u > 140;

// { start: 자홍색이 처음 보인 녹화 시각(초), end: 청록색이 처음 보인 녹화 시각(초) }
export function findSync(capture, viewport) {
  const frames = frameColors(capture, viewport);
  const s = frames.find(isMagenta);
  if (!s) throw new Error(`시작 동기화 프레임(자홍색)을 찾지 못했습니다: ${capture}`);
  const e = frames.find((f) => f.t > s.t && isCyan(f));
  return { start: s.t, end: e ? e.t : null, frames: frames.length };
}

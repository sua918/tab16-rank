// 레퍼런스 영상 분석. 회사 사이트가 직접 제공하는 영상 파일을 ffmpeg로 스트리밍해서 읽고(파일로 저장하지 않음),
// 길이·해상도·컷 시각·평균 컷 길이·소리 크기와 확인용 접촉 시트(1초 간격)·첫 3초 프레임을 만든다.
// 접촉 시트는 분석용으로 임시 폴더에만 두고 저장소에 넣지 않는다(남의 영상 프레임이므로).
// 사용: node deliverables/M6/research/analyze-video.mjs <영상 URL> <이름> <출력 폴더(임시)> [컷 기준 0.3]
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [url, name, outRoot, thr = '0.3'] = process.argv.slice(2);
if (!url || !name || !outRoot) {
  console.error('사용: node analyze-video.mjs <영상 URL> <이름> <출력 폴더> [컷 기준]');
  process.exit(1);
}
const out = path.join(outRoot, name);
mkdirSync(out, { recursive: true });

const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height,avg_frame_rate,channels', '-of', 'json', url], { encoding: 'utf8' }));
const v = probe.streams.find((s) => s.codec_type === 'video');
const a = probe.streams.find((s) => s.codec_type === 'audio');
const duration = Number(probe.format.duration);
const [fn, fd] = v.avg_frame_rate.split('/').map(Number);

// 한 번 스트리밍하면서 컷 검출, 1초 간격 접촉 시트, 첫 3초(0.25초 간격) 프레임을 함께 만든다.
const cols = 8;
const rows = Math.ceil(duration / cols) || 1;
const cutsFile = path.join(out, 'cuts.txt').replace(/\\/g, '/');
const graph = [
  '[0:v]split=3[a][b][c]',
  `[a]scale=480:-2,select='gt(scene,${thr})',metadata=print:file='${cutsFile.replace(/:/g, '\\:')}',nullsink`,
  `[b]fps=1,scale=320:-2,drawtext=fontfile='C\\:/Windows/Fonts/consola.ttf':text='%{pts\\:hms}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6,tile=${cols}x${rows}:padding=4:color=white[sheet]`,
  `[c]trim=0:3.25,setpts=PTS-STARTPTS,fps=4,scale=360:-2,drawtext=fontfile='C\\:/Windows/Fonts/consola.ttf':text='%{pts\\:hms}':x=6:y=6:fontsize=14:fontcolor=white:box=1:boxcolor=black@0.6,tile=7x2:padding=4:color=white[first]`,
].join(';');
const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', url, '-filter_complex', graph, '-map', '[sheet]', '-frames:v', '1', path.join(out, 'sheet.png'), '-map', '[first]', '-frames:v', '1', path.join(out, 'first3.png')], { encoding: 'utf8' });
if (r.status !== 0) console.error(r.stderr.slice(-2000));

let cuts = [];
try {
  cuts = [...readFileSync(path.join(out, 'cuts.txt'), 'utf8').matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
} catch {}
const bounds = [0, ...cuts, duration];
const shots = bounds.slice(1).map((t, i) => t - bounds[i]).filter((d) => d > 0.05);
const sorted = [...shots].sort((x, y) => x - y);
const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;

let loud = null;
if (a) {
  const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', url, '-vn', '-af', 'ebur128=peak=true,silencedetect=n=-45dB:d=0.6', '-f', 'null', '-'], { encoding: 'utf8' });
  const I = e.stderr.match(/I:\s+(-?[\d.]+) LUFS/g)?.at(-1);
  const peak = e.stderr.match(/Peak:\s+(-?[\d.]+) dBFS/g)?.at(-1);
  const silences = [...e.stderr.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  loud = { integrated: I && Number(I.match(/-?[\d.]+/)[0]), truePeak: peak && Number(peak.match(/-?[\d.]+/)[0]), silences };
}

const report = {
  name,
  url,
  duration: Number(duration.toFixed(2)),
  sizeMB: Number((Number(probe.format.size) / 1048576).toFixed(1)),
  video: `${v.codec_name} ${v.width}x${v.height} ${(fn / fd).toFixed(2)}fps`,
  audio: a ? `${a.codec_name} ${a.channels}ch` : '없음',
  cutThreshold: Number(thr),
  cuts: cuts.map((t) => Number(t.toFixed(2))),
  shots: shots.length,
  shotSeconds: { median: Number(median.toFixed(2)), mean: Number((duration / (shots.length || 1)).toFixed(2)), min: Number((sorted[0] || 0).toFixed(2)), max: Number((sorted.at(-1) || 0).toFixed(2)) },
  loudness: loud,
};
writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));

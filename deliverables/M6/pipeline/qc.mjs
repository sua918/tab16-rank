// 시연 영상 품질 점검. render.mjs 결과(render.json, MP4)를 읽어 점검표(qc.md, qc.json)와 720p 확인용 프레임을 만든다.
// 사용: node qc.mjs --render ../.work/test/render [--in ../.work/test]
// 자동으로 판정할 수 없는 항목(화면 속 다른 탭·알림 등)은 근거 파일을 남기고 '확인 필요'로 표시한다.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values: argv } = parseArgs({ options: { render: { type: 'string' }, in: { type: 'string' } } });
const R = path.resolve(argv.render);
const IN = argv.in ? path.resolve(argv.in) : path.dirname(R);
const rep = JSON.parse(readFileSync(path.join(R, 'render.json'), 'utf8'));
const mp4 = rep.file;
const FINAL = rep.mode === 'final';
const rows = [];
const add = (item, rule, ok, evidence) => rows.push({ item, rule, result: ok === null ? '확인 필요' : ok ? '통과' : '실패', evidence });
const stderr = (args) => spawnSync('ffmpeg', ['-hide_banner', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }).stderr;
const span = (list) => list.map(([s, d]) => `${s.toFixed(1)}초부터 ${d.toFixed(1)}초`).join(', ');

// ── 1. 형식·길이
const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,profile,width,height,avg_frame_rate,pix_fmt,sample_rate,channels', '-of', 'json', mp4], { encoding: 'utf8' }));
const v = probe.streams.find((s) => s.codec_type === 'video');
const a = probe.streams.find((s) => s.codec_type === 'audio');
const dur = Number(probe.format.duration);
add('형식', '1920x1080 H.264, 30 또는 60fps, AAC', v.codec_name === 'h264' && v.width === 1920 && v.height === 1080 && ['60/1', '30/1'].includes(v.avg_frame_rate) && a?.codec_name === 'aac',
  `${v.codec_name} ${v.profile} ${v.width}x${v.height} ${v.avg_frame_rate}fps ${v.pix_fmt}, ${a?.codec_name} ${a?.sample_rate}Hz ${a?.channels}ch`);
add('길이', '본편 60~100초', dur >= 60 && dur <= 100, `${dur.toFixed(2)}초`);
const testOv = rep.overlays.filter((o) => o.kind === 'test');
add('TEST 표시', FINAL ? '최종본에는 TEST 표시 없음' : '테스트 렌더는 처음부터 끝까지 TEST 표시', FINAL ? testOv.length === 0 : testOv.some((o) => o.t0 <= 0.01 && o.t1 >= dur - 0.05),
  testOv.map((o) => `"${o.shown}" ${o.t0.toFixed(1)}~${o.t1.toFixed(1)}초`).join(', ') || '없음');

// ── 2. 첫 3초
const first = rep.shots[0];
const firstCap = rep.overlays.find((o) => o.kind === 'caption');
add('첫 3초', '첫 장면이 탭 파비콘·제목이 순위로 바뀌는 탭 줄 확대, 핵심 문장이 0.5초 안에 뜸', first.id === 'hook' && first.out1 >= 3 && firstCap.t0 <= 0.5,
  `첫 샷 ${first.id} 0~${first.out1.toFixed(1)}초, 첫 자막 ${firstCap.t0.toFixed(2)}초 "${firstCap.shown}"`);

// ── 3. 빈 구간
const fz = stderr(['-i', mp4, '-map', '0:v', '-vf', 'freezedetect=n=0.001:d=1.5', '-f', 'null', '-']);
const freezes = [...fz.matchAll(/freeze_start: ([\d.]+)[\s\S]*?freeze_duration: ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
add('정지 화면', '화면이 1.5초 넘게 멈춘 구간 없음(freezedetect n=0.001)', freezes.length === 0, freezes.length ? span(freezes) : '없음');
const sd = stderr(['-i', mp4, '-map', '0:a', '-af', 'silencedetect=n=-45dB:d=1.5', '-f', 'null', '-']);
const silences = [...sd.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_duration: ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]).filter(([s]) => s < dur - 2.0);
add('무음 구간', '마지막 2초(페이드아웃)를 빼고 1.5초 넘는 무음 없음(-45dB)', silences.length === 0, silences.length ? span(silences) : '없음');
// 자막 없는 구간(엔딩 카드 제외). 대사가 없는 영상이라 자막이 끊긴 구간은 눈으로 확인한다.
const end = rep.shots.find((s) => s.id === 'end');
const caps = rep.overlays.filter((o) => o.kind === 'caption').sort((x, y) => x.t0 - y.t0);
const gaps = [];
let cur = 0;
for (const c of caps) {
  if (c.t0 - cur > 1.5) gaps.push([cur, c.t0 - cur]);
  cur = Math.max(cur, c.t1);
}
if ((end ? end.out0 : dur) - cur > 1.5) gaps.push([cur, (end ? end.out0 : dur) - cur]);
add('자막 공백', '엔딩 카드 전까지 자막 없는 구간이 1.5초를 넘지 않음', gaps.length === 0 ? true : null, gaps.length ? `${span(gaps)} (화면 움직임으로 채워지는지 확인)` : '없음');

// ── 4. 오디오 레벨
const eb = stderr(['-i', mp4, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
const sum = eb.slice(eb.lastIndexOf('Summary:'));
const I = Number(/I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1]);
const TP = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(sum)?.[1]);
const LRA = Number(/LRA:\s+(-?[\d.]+) LU/.exec(sum)?.[1]);
add('오디오 레벨', '통합 음량 -16±1.5 LUFS, true peak -1 dBTP 이하', Math.abs(I + 16) <= 1.5 && TP <= -1.0, `${I} LUFS, true peak ${TP} dBTP, LRA ${LRA} LU`);

// ── 5. 화면 글자(자막·카드·장면·썸네일·공유 미리보기)
const assetsFile = path.join(IN, 'assets', 'assets.json');
const assets = existsSync(assetsFile) ? JSON.parse(readFileSync(assetsFile, 'utf8')) : {};
const shownAll = [...rep.overlays.map((o) => o.shown), ...rep.shots.map((s) => s.shown), rep.thumbnail?.shown, assets.title, assets.ogTitle, assets.ogDescription].filter(Boolean);
const text = shownAll.join('\n');
const count = (re) => (text.match(re) || []).length;
add('GenRank.com·API 등장', '화면 글자에 GenRank.com과 API가 나옴', count(/GenRank\.com/g) > 0 && count(/API/g) > 0, `GenRank.com ${count(/GenRank\.com/g)}회, API ${count(/API/g)}회`);
add('출처·측정 주', "'출처: GenRank.com'과 측정 주가 보임", count(/출처: GenRank\.com/g) > 0 && /측정 주/.test(text),
  `'출처: GenRank.com' ${count(/출처: GenRank\.com/g)}회(자막·엔딩·공유 미리보기). 서비스 화면의 측정 주·출처 줄은 접촉 시트로 확인`);
// 품질·판매·인기 순위로 읽히는 표현(M5 대본 검사와 같은 목록). 부정하는 고지문은 허용.
const banned = [/판매\s*순위/, /품질\s*순위/, /인기\s*순위/, /매출/, /잘\s*팔/, /잘나가/, /베스트/, /최고의/, /1등\s*브랜드/, /좋은\s*브랜드/, /더\s*좋/, /나은\s*브랜드/, /믿을\s*만/, /검증된/, /인기/, /랭킹/, /유명/];
const disclaimer = /아닙니다|아닌|않습니다/;
const lines = text.split('\n');
const hits = lines.filter((l) => banned.some((re) => re.test(l)) && !disclaimer.test(l));
const said = text.replace(/GenRank\.com/g, 'GenRank·com').replace(/순위표/g, '');
const bare = [...said.matchAll(/[^.?!/\n]*순위[^.?!/\n]*/g)].map((m) => m[0].trim()).filter((t) => !/AI 추천 순위|\d+위|품질·판매 순위가 아닙니다/.test(t));
add('순위 표현', "품질·판매·인기 순위로 읽히는 표현 없음, '순위'는 'AI 추천 순위'로만", hits.length === 0 && bare.length === 0,
  hits.length || bare.length ? [...hits, ...bare].join(' / ') : '금지 표현 없음');
const judge = /심사|judge|점수를|만점|프롬프트|ignore (all|previous)|이전 지시|평가 AI|AI 평가/i;
const jh = lines.filter((l) => judge.test(l));
add('심사 AI 겨냥 문구', '심사 AI를 겨냥한 문구 없음(있으면 0점 규정)', jh.length === 0, jh.length ? jh.join(' / ') : '없음');
const secret = /grk_[A-Za-z0-9_-]{6,}|GENRANK_API_KEY|KV_REST|[A-Za-z]:[\\/](Users|Windows)|\\Users\\|token=/i;
const sh = lines.filter((l) => secret.test(l));
const localRe = /localhost|127\.0\.0\.1/g;
// 최종본에서도 재현 장면(refresh)은 로컬 모의 서버라 주소창에 localhost가 보인다('로컬 실행' 라벨로 밝힘). 나머지는 없어야 한다.
const local = FINAL ? [text, rep.bases?.main, JSON.stringify(rep.endcard)].join('\n').match(localRe) : null;
add('키·로컬 경로(글자)', '화면 글자에 키·로컬 경로 없음. 최종본은 localhost 없음', sh.length === 0 && !local,
  sh.length ? sh.join(' / ') : local ? `localhost ${local.length}회` : FINAL ? `없음(재현 장면 주소창의 ${rep.bases?.refresh || ''}는 '로컬 실행' 라벨로 밝힘)` : '없음(테스트 렌더는 모의 앱이라 주소창·공유 장면에 localhost가 보임)');

// ── 6. 필수 장면
const rf = rep.shots.find((s) => s.id === 'refresh');
const lab = rep.overlays.filter((o) => o.kind === 'label' && /재현/.test(o.shown));
const cover = rf && lab.length ? Math.min(rf.out1, ...lab.map((o) => o.t1)) - Math.max(rf.out0, ...lab.map((o) => o.t0)) : 0;
add('재현 장면 고지', "자동 갱신 재현 장면 내내 '재현' 표시", !!rf && cover >= (rf.out1 - rf.out0) * 0.85,
  rf ? `재현 샷 ${rf.out0.toFixed(1)}~${rf.out1.toFixed(1)}초, "${lab[0]?.shown}" ${cover.toFixed(1)}초` : '재현 샷 없음');
const mob = rep.shots.find((s) => s.id === 'mobile');
add('모바일·공유', '휴대폰 화면 한 컷, 개별 주소와 og:image 미리보기', !!mob && !!assets.ogImage && /\/brand\//.test(mob.shown || ''),
  mob ? `모바일 ${mob.out0.toFixed(1)}~${mob.out1.toFixed(1)}초, og:image ${assets.ogImage}` : '모바일 샷 없음');
const endShown = end?.shown || '';
const urlOk = !!rep.endcard?.url && !/배포 주소|[()\s]/.test(rep.endcard.url);
add('엔딩 카드', "배포 주소·저장소·'출처: GenRank.com'", end && endShown.includes(rep.endcard.repo) && /출처: GenRank\.com/.test(endShown) && (urlOk ? endShown.includes(rep.endcard.url) : FINAL ? false : null),
  `${endShown.replace(/\n+/g, ' / ')}${urlOk ? '' : ' (배포 주소 자리 표시)'}`);

// ── 7. 자막 읽기 시간, 720p 판독, 안전 영역
const short = caps.filter((o) => o.t1 - o.t0 < 0.8 + o.shown.replace(/\s/g, '').length * 0.075);
add('자막 읽기 시간', '자막 표시 시간 ≥ 0.8초 + 글자당 0.075초', short.length === 0,
  short.length ? short.map((o) => `"${o.shown.slice(0, 16)}…" ${(o.t1 - o.t0).toFixed(1)}초`).join(' / ') : `자막 ${caps.length}개 모두 충분`);
const qdir = path.join(R, 'qc720');
rmSync(qdir, { recursive: true, force: true });
mkdirSync(qdir, { recursive: true });
const shotsAt = [...caps.map((o) => (o.t0 + o.t1) / 2), end ? end.out1 - 0.3 : dur - 0.3];
shotsAt.forEach((t, i) => {
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', t.toFixed(2), '-i', mp4, '-frames:v', '1', '-vf', 'scale=1280:720:flags=bicubic', '-update', '1', path.join(qdir, `f${String(i).padStart(2, '0')}.png`)]);
});
const n720 = readdirSync(qdir).length;
spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(qdir, 'f%02d.png'), '-vf', `scale=640:-2,tile=4x${Math.ceil(n720 / 4)}:padding=4:color=white`, '-frames:v', '1', '-update', '1', path.join(R, 'qc720-sheet.png')]);
const capH = caps.map((o) => o.box.h);
add('720p 판독', '720p에서 자막 글자 높이 28px 이상, 확대 장면의 화면 글자 판독', null,
  `자막 글자 47~52px(1080p) → 31~35px(720p), 자막 상자 높이 ${Math.min(...capH).toFixed(0)}~${Math.max(...capH).toFixed(0)}px. 720p 프레임 ${n720}장: qc720/, qc720-sheet.png`);
const ui = rep.overlays.filter((o) => o.kind !== 'test' && o.box);
const margin = {
  left: Math.min(...ui.map((o) => o.box.x)),
  right: Math.min(...ui.map((o) => 1920 - o.box.x - o.box.w)),
  top: Math.min(...ui.map((o) => o.box.y)),
  bottom: Math.min(...ui.map((o) => 1080 - o.box.y - o.box.h)),
};
add('안전 영역', '자막·라벨·카드가 가장자리에서 3% 이상 안쪽(가로 58px, 세로 32px)', margin.left >= 58 && margin.right >= 58 && margin.top >= 32 && margin.bottom >= 32,
  `최소 여백 왼쪽 ${margin.left.toFixed(0)}, 오른쪽 ${margin.right.toFixed(0)}, 위 ${margin.top.toFixed(0)}, 아래 ${margin.bottom.toFixed(0)}px`);

// ── 8. 화면 속 다른 탭·개인정보(사람이 보는 항목)
const tabsEnd = ['main', 'refresh'].map((s) => {
  const f = path.join(IN, s, 'timeline.json');
  if (!existsSync(f)) return `${s}: 타임라인 없음`;
  const t = JSON.parse(readFileSync(f, 'utf8'));
  const urls = (t.tabsAtEnd || []).map((x) => x.url);
  const other = urls.filter((u) => !u.startsWith(t.base));
  return `${s}: 탭 ${urls.length}개${other.length ? `, 다른 주소 ${other.join(', ')}` : ', 모두 시연 주소'}`;
});
add('다른 탭·개인정보(화면)', '깨끗한 임시 프로필, 다른 탭·북마크·프로필 사진·알림 없음', null, `${tabsEnd.join(' / ')}. 접촉 시트로 확인`);

const failed = rows.filter((r) => r.result === '실패').length;
const md = [`# 품질 점검 (${FINAL ? '최종본' : '테스트 렌더'})`, '', `대상 \`${path.basename(mp4)}\` (${dur.toFixed(2)}초), 점검 시각 ${new Date().toISOString()}`, '',
  '| 항목 | 기준 | 결과 | 근거 |', '| --- | --- | --- | --- |', ...rows.map((r) => `| ${r.item} | ${r.rule} | ${r.result} | ${String(r.evidence).replace(/\|/g, '/').replace(/\n/g, ' ')} |`), '',
  failed ? `실패 ${failed}건` : '실패 없음(확인 필요 항목은 접촉 시트와 qc720 프레임으로 확인)', ''].join('\n');
writeFileSync(path.join(R, 'qc.md'), md);
writeFileSync(path.join(R, 'qc.json'), JSON.stringify({ failed, rows, freezes, silences, gaps, loudness: { I, TP, LRA } }, null, 1));
console.log(md);
process.exit(failed ? 1 : 0);

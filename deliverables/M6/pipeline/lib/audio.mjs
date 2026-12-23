// 배경음과 효과음을 코드로 합성한다(외부 음원 없음). 결과는 48kHz 스테레오 16비트 WAV.
// 배경음: 96BPM, C장조 Cmaj7–Am7–Fmaj7–G6 반복. 패드·전자 피아노 아르페지오·베이스·부드러운 드럼.
// 효과음: 클릭(click), 파비콘이 바뀌는 순간의 작은 종소리(tick), 장면 전환 바람 소리(whoosh).
// loadAudio: 합성 배경음 대신 CC0 등 재사용이 허용된 음원 파일을 쓸 때(설정 music.file).
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const SR = 48000;
const TAU = Math.PI * 2;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 간단한 Schroeder 리버브(콤 4개 + 올패스 2개)
function reverb(input, { room = 0.82, damp = 0.35, wet = 0.28, spread = 23 } = {}) {
  const combs = [1557, 1617, 1491, 1422].map((d) => ({ d, buf: new Float32Array(d), i: 0, f: 0 }));
  const aps = [556, 441].map((d) => ({ d, buf: new Float32Array(d), i: 0 }));
  const out = new Float32Array(input.length);
  const run = (sp) => {
    combs.forEach((c) => ((c.buf = new Float32Array(c.d + sp)), (c.i = 0), (c.f = 0)));
    aps.forEach((a) => ((a.buf = new Float32Array(a.d + sp)), (a.i = 0)));
    const o = new Float32Array(input.length);
    for (let n = 0; n < input.length; n++) {
      const x = input[n] * 0.015;
      let y = 0;
      for (const c of combs) {
        const v = c.buf[c.i];
        c.f = v * (1 - damp) + c.f * damp;
        c.buf[c.i] = x + c.f * room;
        c.i = (c.i + 1) % c.buf.length;
        y += v;
      }
      for (const a of aps) {
        const v = a.buf[a.i];
        a.buf[a.i] = y + v * 0.5;
        a.i = (a.i + 1) % a.buf.length;
        y = v - y * 0.5;
      }
      o[n] = y;
    }
    return o;
  };
  const l = run(0), r = run(spread);
  for (let n = 0; n < input.length; n++) out[n] = 0;
  return { l: l.map((v) => v * wet * 30), r: r.map((v) => v * wet * 30) };
}

// sections: [{ t, drums: bool, bass: bool, arp: bool, pad: bool }] 시각 순. end: 마지막 화음을 길게 끌며 사라지기 시작할 시각
export function renderMusic(duration, { sections = [{ t: 0, drums: true, bass: true, arp: true, pad: true }], fadeOutAt = duration - 2.5, seed = 3 } = {}) {
  const N = Math.ceil(duration * SR);
  const L = new Float32Array(N), R = new Float32Array(N), send = new Float32Array(N);
  const bpm = 96, beat = 60 / bpm, bar = beat * 4;
  const chords = [
    [48, [60, 64, 67, 71]], // Cmaj7
    [45, [57, 60, 64, 67]], // Am7
    [41, [57, 60, 64, 65]], // Fmaj7 (A C E F)
    [43, [59, 62, 64, 67]], // G6 (B D E G)
  ];
  const sec = (t) => {
    let s = sections[0];
    for (const x of sections) if (t >= x.t) s = x;
    return s;
  };
  const rand = rng(seed);
  const add = (n, l, r, s = 0) => {
    if (n < 0 || n >= N) return;
    L[n] += l;
    R[n] += r;
    send[n] += s;
  };
  const bars = Math.ceil(duration / bar) + 1;
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    const [root, tones] = chords[b % 4];
    const s = sec(t0 + 0.01);
    // 패드: 화음 구성음, 느린 어택, 다음 마디와 겹치게 길게
    if (s.pad) {
      for (const [k, m] of tones.entries()) {
        const f = midi(m - 12);
        const dur = bar + 0.8;
        const pan = (k / 3 - 0.5) * 0.6;
        for (let i = 0; i < dur * SR; i++) {
          const t = i / SR;
          const env = Math.min(1, t / 0.7) * Math.min(1, (dur - t) / 0.8);
          const v = (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2.003 * t) + 0.12 * Math.sin(TAU * f * 3.01 * t)) * env * 0.022;
          add(Math.floor((t0 + t) * SR), v * (1 - pan), v * (1 + pan), v * 0.8);
        }
      }
    }
    // 전자 피아노 아르페지오(8분음표). FM으로 종 같은 소리
    if (s.arp) {
      const pattern = [0, 1, 2, 3, 2, 1, 2, 3];
      for (let k = 0; k < 8; k++) {
        const ts = t0 + k * (beat / 2);
        if (!sec(ts).arp) continue;
        const f = midi(tones[pattern[k]] + (k === 3 || k === 7 ? 12 : 0));
        const vel = (k % 2 === 0 ? 1 : 0.72) * (0.92 + rand() * 0.12);
        const pan = k % 2 ? 0.28 : -0.28;
        const dur = 1.1;
        for (let i = 0; i < dur * SR; i++) {
          const t = i / SR;
          const idx = 1.3 * Math.exp(-t / 0.22);
          const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.42);
          const v = Math.sin(TAU * f * t + idx * Math.sin(TAU * f * t)) * env * 0.05 * vel;
          add(Math.floor((ts + t) * SR), v * (1 - pan), v * (1 + pan), v * 1.2);
        }
      }
    }
    // 베이스: 1, 3박(마지막 마디 반은 8분 당김음)
    if (s.bass) {
      for (const [k, len] of [[0, 1.8], [2, 1.4], [3.5, 0.45]]) {
        const ts = t0 + k * beat;
        if (!sec(ts).bass) continue;
        const f = midi(root - 12 + (k === 3.5 ? 7 : 0));
        for (let i = 0; i < len * beat * SR; i++) {
          const t = i / SR;
          const env = Math.min(1, t / 0.006) * (0.55 + 0.45 * Math.exp(-t / 0.18)) * Math.min(1, (len * beat - t) / 0.05);
          const v = (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * f * 2 * t)) * env * 0.12;
          add(Math.floor((ts + t) * SR), v, v, 0);
        }
      }
    }
    // 드럼: 킥(1,3), 박수(2,4), 하이햇(8분 뒷박)
    for (let k = 0; k < 8; k++) {
      const ts = t0 + k * (beat / 2);
      if (!sec(ts).drums) continue;
      if (k === 0 || k === 4) {
        for (let i = 0; i < 0.35 * SR; i++) {
          const t = i / SR;
          const f = 45 + 75 * Math.exp(-t / 0.03);
          const v = Math.sin(TAU * f * t) * Math.exp(-t / 0.16) * 0.3;
          add(Math.floor((ts + t) * SR), v, v, 0);
        }
      }
      if (k === 2 || k === 6) {
        let lp = 0;
        for (let i = 0; i < 0.25 * SR; i++) {
          const t = i / SR;
          const nz = rand() * 2 - 1;
          lp += (nz - lp) * 0.35;
          const v = (nz - lp) * Math.exp(-t / 0.06) * 0.07;
          add(Math.floor((ts + t) * SR), v * 0.9, v * 1.1, v * 0.6);
        }
      }
      if (k % 2 === 1) {
        let prev = 0;
        for (let i = 0; i < 0.06 * SR; i++) {
          const t = i / SR;
          const nz = rand() * 2 - 1;
          const hp = nz - prev;
          prev = nz;
          const v = hp * Math.exp(-t / 0.018) * 0.022;
          add(Math.floor((ts + t) * SR), v * 1.1, v * 0.9, 0);
        }
      }
    }
  }
  const rv = reverb(send);
  for (let n = 0; n < N; n++) {
    const t = n / SR;
    const fade = t < fadeOutAt ? 1 : Math.max(0, 1 - (t - fadeOutAt) / (duration - fadeOutAt));
    const fin = Math.min(1, t / 0.4);
    L[n] = Math.tanh((L[n] + rv.l[n]) * 1.1) * fade * fin;
    R[n] = Math.tanh((R[n] + rv.r[n]) * 1.1) * fade * fin;
  }
  return { L, R };
}

// 음원 파일을 48kHz 스테레오로 읽어 길이를 맞춘다. 합성 배경음과 비슷한 크기(-20 LUFS)로 맞춘 뒤
// 처음 0.4초 페이드인, fadeOutAt부터 끝까지 페이드아웃한다.
export function loadAudio(file, duration, { fadeOutAt = duration - 2.5 } = {}) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-af', 'loudnorm=I=-20:TP=-3:LRA=11', '-ac', '2', '-ar', String(SR), '-f', 'f32le', 'pipe:1'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`음원을 읽지 못했습니다(${file}): ${r.stderr}`);
  const pcm = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
  const N = Math.ceil(duration * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  for (let n = 0; n < N && n * 2 + 1 < pcm.length; n++) {
    const t = n / SR;
    const g = Math.min(1, t / 0.4) * (t < fadeOutAt ? 1 : Math.max(0, 1 - (t - fadeOutAt) / (duration - fadeOutAt)));
    L[n] = pcm[n * 2] * g;
    R[n] = pcm[n * 2 + 1] * g;
  }
  return { L, R };
}

// 효과음을 더한다. events: [{ t, type: 'click'|'tick'|'whoosh', gain }]
export function addSfx({ L, R }, events, seed = 11) {
  const N = L.length;
  const rand = rng(seed);
  const put = (n, l, r) => {
    if (n >= 0 && n < N) {
      L[n] += l;
      R[n] += r;
    }
  };
  for (const e of events) {
    const n0 = Math.floor(e.t * SR);
    const g = e.gain ?? 1;
    if (e.type === 'click') {
      let lp = 0;
      for (let i = 0; i < 0.05 * SR; i++) {
        const t = i / SR;
        const nz = rand() * 2 - 1;
        lp += (nz - lp) * 0.5;
        const v = ((nz - lp) * Math.exp(-t / 0.004) * 0.5 + Math.sin(TAU * 1900 * t) * Math.exp(-t / 0.006) * 0.25 + Math.sin(TAU * 160 * t) * Math.exp(-t / 0.012) * 0.3) * g * 0.55;
        put(n0 + i, v, v);
      }
    } else if (e.type === 'tick') {
      for (let i = 0; i < 0.6 * SR; i++) {
        const t = i / SR;
        const v = (Math.sin(TAU * 1318.5 * t) * 0.6 + Math.sin(TAU * 1975.5 * t) * 0.35 + Math.sin(TAU * 2637 * t) * 0.12) * Math.min(1, t / 0.002) * Math.exp(-t / 0.18) * 0.16 * g;
        put(n0 + i, v * 0.9, v * 1.1);
      }
    } else if (e.type === 'whoosh') {
      let a = 0, b = 0;
      const dur = 0.5;
      for (let i = 0; i < dur * SR; i++) {
        const t = i / SR;
        const u = t / dur;
        const nz = rand() * 2 - 1;
        const k = 0.02 + 0.18 * Math.sin(Math.PI * u);
        a += (nz - a) * k;
        b += (a - b) * k;
        const env = Math.sin(Math.PI * u) ** 2;
        const v = (a - b) * env * 0.35 * g;
        put(n0 + i, v * (1 - u * 0.6), v * (0.4 + u * 0.6));
      }
    }
  }
}

export function writeWav(file, { L, R }) {
  const N = L.length;
  const buf = Buffer.alloc(44 + N * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + N * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(N * 4, 40);
  for (let n = 0; n < N; n++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[n])) * 32767), 44 + n * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[n])) * 32767), 46 + n * 4);
  }
  writeFileSync(file, buf);
}

export function silence(duration) {
  const N = Math.ceil(duration * SR);
  return { L: new Float32Array(N), R: new Float32Array(N) };
}

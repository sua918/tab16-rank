// 응답 저장소. KV(Upstash Redis REST, Vercel Marketplace의 Upstash 연동이 넣어 주는 환경 변수)가 있으면 KV에,
// 없으면 로컬 파일(data/kv)에 JSON으로 저장한다. 값은 모두 JSON 직렬화한 문자열 하나로 둔다.
// REST 형식: POST <URL>, 본문 ["SET","key","value"], 헤더 Authorization: Bearer <토큰>, 응답 { result } (https://upstash.com/docs/redis/features/restapi)
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const PREFIX = 'tab16:';

function remote() {
  const env = process.env;
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

export function kvKind() {
  return remote() ? 'kv' : 'file';
}

async function command(args) {
  const r = remote();
  const res = await fetch(r.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${r.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(3000),
  });
  const body = await res.json().catch(() => null);
  // 토큰이 들어갈 수 있는 원문 대신 상태 코드만 남긴다.
  if (!res.ok || !body || body.error) throw new Error(`KV 요청 실패(HTTP ${res.status})`);
  return body.result;
}

function dataDir() {
  // Vercel 함수는 /tmp 외에는 쓰기 불가
  return path.resolve(process.env.DATA_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), 'tab16') : './data'));
}

// encodeURIComponent 결과에는 경로 구분자가 없으므로 저장 폴더 밖으로 나갈 수 없다.
export function fileOf(key) {
  return path.join(dataDir(), 'kv', `${encodeURIComponent(key)}.json`);
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2));
  await rename(tmp, file);
}

export async function kvGet(key) {
  if (remote()) {
    const raw = await command(['GET', PREFIX + key]);
    return raw == null ? null : JSON.parse(raw);
  }
  return readJson(fileOf(key));
}

export async function kvSet(key, value) {
  if (remote()) return command(['SET', PREFIX + key, JSON.stringify(value)]);
  return writeJson(fileOf(key), value);
}

// sitemap에 넣을 주소 목록(열린 적 있는 브랜드·카테고리 주소)
export async function kvAdd(setKey, member) {
  if (remote()) return command(['SADD', PREFIX + setKey, member]);
  const list = (await readJson(fileOf(setKey))) || [];
  if (!list.includes(member)) await writeJson(fileOf(setKey), [...list, member].slice(-5000));
}

export async function kvMembers(setKey) {
  if (remote()) return (await command(['SMEMBERS', PREFIX + setKey])) || [];
  return (await readJson(fileOf(setKey))) || [];
}

// 녹화 스크립트가 CDP(Runtime.evaluate)로 부르는 함수. 사용자가 탭 이름을 오른쪽 클릭해 '탭 고정'을 누르는 것과
// 같은 결과(chrome.tabs.update pinned)를 낸다. 녹화용 임시 프로필에만 로드한다.
const find = async (part) => (await chrome.tabs.query({})).find((t) => (t.url || t.pendingUrl || '').includes(part));
self.pinByUrl = async (part, pinned = true) => {
  const t = await find(part);
  if (!t) return { ok: false, reason: `탭 없음: ${part}` };
  await chrome.tabs.update(t.id, { pinned });
  return { ok: true, id: t.id };
};
self.activateByUrl = async (part) => {
  const t = await find(part);
  if (!t) return { ok: false, reason: `탭 없음: ${part}` };
  await chrome.tabs.update(t.id, { active: true });
  return { ok: true, id: t.id };
};
self.listTabs = async () =>
  (await chrome.tabs.query({})).map((t) => ({ id: t.id, index: t.index, url: t.url || t.pendingUrl, title: t.title, pinned: t.pinned, active: t.active }));

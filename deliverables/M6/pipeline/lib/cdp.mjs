// Chrome DevTools Protocol 최소 클라이언트. --remote-debugging-pipe(파일 디스크립터 3·4)로 붙는다.
// 의존성 없이 메시지(JSON + '\0')를 주고받고, flatten 세션(sessionId)으로 탭과 확장 서비스 워커를 함께 다룬다.
export function connectPipe(writable, readable) {
  let id = 0;
  let buf = '';
  const pending = new Map();
  const listeners = new Set();
  readable.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    let i;
    while ((i = buf.indexOf('\0')) >= 0) {
      const msg = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      if (msg.id != null && pending.has(msg.id)) {
        const { resolve, reject, method } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of listeners) fn(msg);
      }
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const m = { id: ++id, method, params };
      if (sessionId) m.sessionId = sessionId;
      pending.set(m.id, { resolve, reject, method });
      writable.write(JSON.stringify(m) + '\0');
    });
  // 이벤트 하나를 기다린다. pred가 참을 돌려주는 첫 이벤트의 params를 준다.
  const waitFor = (method, pred = () => true, timeoutMs = 15000, sessionId) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        listeners.delete(fn);
        reject(new Error(`timeout waiting for ${method}`));
      }, timeoutMs);
      const fn = (msg) => {
        if (msg.method !== method) return;
        if (sessionId && msg.sessionId !== sessionId) return;
        if (!pred(msg.params, msg)) return;
        clearTimeout(timer);
        listeners.delete(fn);
        resolve(msg.params);
      };
      listeners.add(fn);
    });
  const on = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };
  return { send, waitFor, on };
}

// 한 탭(page 타깃)에 붙은 세션을 다루기 쉽게 감싼다.
export function pageSession(cdp, sessionId, targetId) {
  const s = (method, params) => cdp.send(method, params, sessionId);
  return {
    sessionId,
    targetId,
    send: s,
    waitFor: (method, pred, timeoutMs) => cdp.waitFor(method, pred, timeoutMs, sessionId),
    async evaluate(expression) {
      const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`evaluate: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
      return r.result.value;
    },
  };
}

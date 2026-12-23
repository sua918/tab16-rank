// 브라우저로 나가는 유일한 스크립트. API 호출이나 키는 여기에 없다.
// 1) 서버가 HTML에 실어 준 순위와 방향으로 16×16 파비콘을 캔버스에 그린다.
// 2) 열어 둔 탭은 정해진 간격마다 이 서비스의 /tab/...json(저장된 응답)을 확인해, 측정 주나 순위가 바뀌면
//    새로 고침 없이 파비콘·탭 제목·본문을 바꾼다.
// 3) '옆 브랜드도 탭으로 고정' 버튼(누를 때마다 한 탭씩), 검색 중 표시.
(function () {
  var COLORS = { up: '#c8371d', down: '#2347b5', same: '#4a4a50', none: '#4a4a50' };

  function draw(rank, dir) {
    var canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = COLORS[dir] || COLORS.none;
    ctx.fillRect(0, 0, 16, 16);
    // 색을 구분하기 어려운 경우를 위해 상승은 위쪽, 하락은 아래쪽에 밝은 띠를 둔다.
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    if (dir === 'up') ctx.fillRect(0, 0, 16, 2);
    if (dir === 'down') ctx.fillRect(0, 14, 16, 2);
    var text = rank > 999 ? '999' : String(rank);
    var size = text.length === 1 ? 13 : text.length === 2 ? 11 : 8;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + size + 'px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 8, dir === 'up' ? 9.5 : dir === 'down' ? 7.5 : 8.5);
    return canvas.toDataURL('image/png');
  }

  function setIcon(rank, dir) {
    var url = draw(rank, dir);
    var link = document.querySelector('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/png';
    link.sizes = '16x16';
    link.href = url;
    ['tab16-small', 'tab16-big'].forEach(function (id) {
      var img = document.getElementById(id);
      if (img) img.src = url;
    });
    document.documentElement.setAttribute('data-tab16', rank + ':' + dir);
  }

  var el = document.getElementById('tab16-data');
  var data = el ? JSON.parse(el.textContent) : null;
  if (data) setIcon(data.rank, data.dir);

  function readData(doc) {
    var node = doc.getElementById('tab16-data');
    return node ? JSON.parse(node.textContent) : null;
  }

  // 본문을 같은 주소의 새 HTML로 바꾼다(서버가 저장된 응답으로 SSR한 결과).
  function swapBody(next) {
    return fetch(location.href, { headers: { accept: 'text/html' }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (html) {
        if (!html) return;
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var main = doc.querySelector('main');
        var nd = readData(doc);
        if (!main || !nd) return;
        document.querySelector('main').innerHTML = main.innerHTML;
        var desc = doc.querySelector('meta[name="description"]');
        var mine = document.querySelector('meta[name="description"]');
        if (desc && mine) mine.setAttribute('content', desc.getAttribute('content'));
        el.textContent = JSON.stringify(nd);
        setIcon(nd.rank, nd.dir);
      })
      .catch(function () {})
      .then(function () {
        var fresh = document.getElementById('tab16-fresh');
        if (fresh) {
          fresh.textContent = next.week !== data.week
            ? '새 측정 주(' + next.week + ')가 나와 파비콘과 제목을 바꿨습니다. 새로 고침하지 않아도 됩니다.'
            : 'GenRank.com 응답이 바뀌어 파비콘과 제목을 바꿨습니다.';
          fresh.hidden = false;
        }
        data = next;
      });
  }

  function check() {
    if (!data || !data.poll) return;
    fetch(data.poll, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (next) {
        if (!next || (next.week === data.week && next.rank === data.rank && next.title === data.title)) return;
        // 제목과 파비콘은 바로 바꾸고, 본문은 이어서 바꾼다.
        document.title = next.title;
        var strip = document.getElementById('tab16-strip');
        if (strip) strip.textContent = next.title;
        setIcon(next.rank, next.dir);
        return swapBody(next);
      })
      .catch(function () {});
  }

  if (data && data.poll && data.every > 0) {
    setInterval(check, data.every);
    // 잠들었던 탭이 다시 보이면 바로 한 번 확인한다(브라우저가 숨은 탭의 타이머를 늦추기 때문).
    var lastVisible = Date.now();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && Date.now() - lastVisible > data.every) check();
      lastVisible = Date.now();
    });
  }

  // 옆 브랜드 탭 열기. 브라우저는 클릭 한 번에 스크립트가 여는 새 창을 하나만 허용해서, 한 번에 두 탭을 열면
  // 두 번째가 팝업 차단된다. 그래서 버튼은 target=_blank 링크로 두고(사용자가 누른 링크는 차단 대상이 아니다),
  // 누를 때마다 링크 주소를 다음 브랜드 탭으로 바꾼다. 문구는 '나머지 탭 열기'로 바꿨다가 다 열면 처음으로 돌린다.
  function openNext(ev) {
    var btn = ev.target.closest && ev.target.closest('a[data-open-tabs]');
    if (!btn || ev.defaultPrevented) return;
    var urls = JSON.parse(btn.getAttribute('data-open-tabs'));
    var names = JSON.parse(btn.getAttribute('data-open-names') || '[]');
    if (!btn.hasAttribute('data-label')) btn.setAttribute('data-label', btn.textContent);
    var i = Number(btn.getAttribute('data-next')) || 0; // 이번에 열 탭
    var n = (i + 1) % urls.length; // 다음에 열 탭
    // 링크의 기본 동작(새 탭 열기)은 이 처리가 끝난 뒤 그때의 href로 진행되므로, 다음 주소는 그 뒤에 넣는다.
    btn.setAttribute('href', urls[i]);
    btn.setAttribute('data-next', String(n));
    btn.textContent = n ? '나머지 탭 열기 · ' + names[n] : btn.getAttribute('data-label');
    setTimeout(function () {
      btn.setAttribute('href', urls[n]);
    }, 0);
    var note = document.getElementById('tab16-opened');
    if (note) {
      note.textContent = n
        ? names[i] + ' 탭을 열었습니다. 한 번 더 누르면 ' + names[n] + ' 탭을 엽니다.'
        : urls.length > 1 ? '위·아래 브랜드 탭 ' + urls.length + '개를 모두 열었습니다.' : names[i] + ' 탭을 열었습니다.';
      note.hidden = false;
    }
  }
  document.addEventListener('click', function (ev) {
    if (ev.button === 0) openNext(ev);
  });
  // 가운데 버튼 클릭(뒤쪽 탭으로 열기)은 click이 아니라 auxclick으로 온다.
  document.addEventListener('auxclick', function (ev) {
    if (ev.button === 1) openNext(ev);
  });

  document.addEventListener('submit', function (ev) {
    var form = ev.target;
    var label = form.getAttribute && form.getAttribute('data-busy');
    var btn = form.querySelector('button');
    if (label && btn) {
      btn.textContent = label;
      btn.disabled = true;
    }
  });
  // 뒤로 가기로 돌아왔을 때 '찾는 중' 상태가 남지 않게 한다.
  window.addEventListener('pageshow', function (ev) {
    if (!ev.persisted) return;
    Array.prototype.forEach.call(document.querySelectorAll('form[data-busy] button'), function (b) {
      b.disabled = false;
      b.textContent = '탭 만들기';
    });
  });
})();

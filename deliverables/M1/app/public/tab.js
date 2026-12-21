// 서버가 HTML에 실어 준 순위와 방향으로 16×16 파비콘을 캔버스에 그린다. API 호출이나 키는 여기에 없다.
(function () {
  var el = document.getElementById('tab16-data');
  if (!el) return;
  var data = JSON.parse(el.textContent);
  var colors = { up: '#d92d20', down: '#1d4ed8', same: '#3f3f46', none: '#3f3f46' };

  var canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  var ctx = canvas.getContext('2d');
  ctx.fillStyle = colors[data.dir] || colors.none;
  ctx.fillRect(0, 0, 16, 16);

  // 색을 구분하기 어려운 경우를 위해 상승은 위쪽, 하락은 아래쪽에 밝은 띠를 둔다.
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  if (data.dir === 'up') ctx.fillRect(0, 0, 16, 2);
  if (data.dir === 'down') ctx.fillRect(0, 14, 16, 2);

  var text = data.rank > 999 ? '999' : String(data.rank);
  var size = text.length === 1 ? 13 : text.length === 2 ? 11 : 8;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold ' + size + 'px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  var y = data.dir === 'up' ? 9.5 : data.dir === 'down' ? 7.5 : 8.5;
  ctx.fillText(text, 8, y);

  var url = canvas.toDataURL('image/png');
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
})();

// ご当地の一覧の「持ってる」のチェック（ブラウザの中だけで動く。build.mjs がご当地の一覧のページに入れる）
// 保存するのは、見ている端末の localStorage の ot-gotouchi-<作品>（キティは ot-gotouchi-kitty）に、県の id（ローマ字）をカンマでつないだものだけ。
// ご当地スヌーピーは読みものの道具と同じ ot-gotouchi-snoopy・同じ形なので、どちらで付けても両方に出る。いまの一覧にない県の印も消さない。
// 楽天のデータは保存しない。サイトや楽天には何も送らない。保存できないブラウザではチェックを出さない。
(function () {
  var m = document.querySelector('[data-gk]');
  if (!m) return;
  var KEY = m.getAttribute('data-gk');
  if (!/^ot-gotouchi-[a-z0-9-]+$/.test(KEY)) return;
  var S;
  try {
    S = window.localStorage;
    S.setItem('ot-t', '1');
    S.removeItem('ot-t');
  } catch (e) {
    return;
  }
  var got = {};
  try {
    var v = S.getItem(KEY);
    if (v) v.split(',').forEach(function (p) { if (/^[a-z]+$/.test(p)) got[p] = 1; });
  } catch (e) {}
  var bs = [].slice.call(document.querySelectorAll('.gpk[data-p]'));
  // 「持ってない県だけ」：「持ってる」の県がこのページに1つ以上あるときだけ出す。押すとその県の節と目次のリンクをかくす（押したかどうかは残さない）
  var gm = document.querySelector('.gmo'),
    gb = gm && gm.querySelector('button'),
    ga = document.querySelector('.gmo-all'),
    only = false;
  var narrow = function () {
    if (!gb) return;
    var secs = [].slice.call(document.querySelectorAll('section.gp[id^="p-"]')),
      left = 0;
    var has = secs.some(function (s) { return got[s.id.slice(2)]; });
    gm.hidden = !has;
    if (!has) only = false;
    gb.setAttribute('aria-pressed', String(only));
    secs.forEach(function (s) {
      s.hidden = only && !!got[s.id.slice(2)];
      if (!s.hidden) left++;
    });
    secs.forEach(function (s) {
      var a = s.parentNode;
      a.hidden = !a.querySelector('section.gp:not([hidden])');
    });
    [].forEach.call(document.querySelectorAll('.gtoc a[href^="#p-"]'), function (a) {
      a.parentNode.hidden = only && !!got[a.getAttribute('href').slice(3)];
    });
    [].forEach.call(document.querySelectorAll('.gtoc > *'), function (r) {
      if (r.querySelector('a[href^="#p-"]')) r.hidden = !r.querySelector('li:not([hidden]) a[href^="#p-"]');
    });
    if (ga) ga.hidden = !(only && !left);
  };
  if (gb)
    gb.addEventListener('click', function () {
      only = !only;
      narrow();
    });
  // 「持ってる県を画像で保存」（#149）：47都道府県を地方の行に並べ、「持ってる」の県（いまの一覧にない県も）をペンの丸で囲んだ 1080×1350 の PNG を描く
  // 題は build.mjs の data-gt、県の並びはページに埋めた gkpref（県の id と名前だけ）。数は書かない。商品の画像・キャラの絵は入れない
  // 送れる端末は共有（ファイル）、だめならダウンロード。localStorage は読むだけで、どこにも送らない（src/bingo.js の画像で保存と同じ作り）
  var PREFS = [];
  try {
    PREFS = JSON.parse((document.getElementById('gkpref') || {}).textContent || '[]');
    if (!Array.isArray(PREFS)) PREFS = [];
  } catch (e) { PREFS = []; }
  var sv = document.querySelector('.gsv'), cvt = document.createElement('canvas');
  if (!sv || !PREFS.length || !(cvt.getContext && cvt.toDataURL && window.Blob && window.atob)) sv = null;
  var C = { ink: '#4E3657', sub: '#7E6A86', berry: '#B23F78', pink: '#FBD3E2', lav: '#E3D9FB', dash: '#D9C6DE' };
  var paint = function () {
    var W = 1080, H = 1350, cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    var x = cv.getContext('2d');
    if (!x) return null;
    var ff = (window.getComputedStyle && getComputedStyle(document.body).fontFamily) || 'sans-serif';
    var font = function (px, b) { x.font = (b ? '700 ' : '400 ') + px + 'px ' + ff; };
    var fit = function (t, px, b, max) { font(px, b); while (px > 18 && x.measureText(t).width > max) font(px -= 2, b); };
    var rr = function (l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); };
    for (var i = 0; i * 36 < W; i++) { x.fillStyle = i % 2 ? C.lav : C.pink; x.fillRect(i * 36, 0, 36, H); }
    x.fillStyle = '#fff';
    rr(44, 44, W - 88, H - 88, 18);
    x.fill();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    var title = sv.getAttribute('data-gt') || '';
    x.fillStyle = C.ink;
    fit(title, 54, 1, W - 200);
    x.fillText(title, W / 2, 150);
    x.fillStyle = C.berry;
    x.fillRect(W / 2 - 40, 200, 80, 6);
    var S = 88, G = 12, T = 262, R = 142;
    PREFS.forEach(function (row, n) {
      var l0 = (W - (row.length * S + (row.length - 1) * G)) / 2, t = T + n * R;
      row.forEach(function (q, k) {
        var l = l0 + k * (S + G), has = !!got[q[0]];
        x.fillStyle = '#fff';
        rr(l, t, S, S, 12);
        x.fill();
        x.setLineDash([8, 6]);
        x.strokeStyle = C.dash;
        x.lineWidth = 3;
        x.stroke();
        x.setLineDash([]);
        x.fillStyle = has ? C.ink : C.sub;
        fit(q[1], 28, has ? 1 : 0, S - 14);
        x.fillText(q[1], l + S / 2, t + S / 2);
        if (!has) return;
        x.strokeStyle = C.berry;
        x.lineCap = 'round';
        x.lineWidth = 4;
        x.beginPath();
        if (x.ellipse) x.ellipse(l + S / 2, t + S / 2, S * 0.58, S * 0.56, -0.12, 0.25, Math.PI * 2 + 0.55);
        else x.arc(l + S / 2, t + S / 2, S * 0.57, 0.25, Math.PI * 2 + 0.55);
        x.stroke();
      });
    });
    x.fillStyle = C.ink;
    font(38, 1);
    x.fillText('推しグッズ入荷手帳', W / 2, 1172);
    x.fillStyle = C.sub;
    font(28, 0);
    x.fillText('nyuka-techo.com', W / 2, 1226);
    return cv;
  };
  if (sv)
    sv.querySelector('button').addEventListener('click', function () {
      try {
        var v = S.getItem(KEY);
        got = {};
        if (v) v.split(',').forEach(function (p) { if (/^[a-z]+$/.test(p)) got[p] = 1; });
      } catch (e) {}
      var cv = paint();
      if (!cv) return;
      var name = 'oshi-gotouchi-' + KEY.slice(12) + '.png';
      var u = cv.toDataURL('image/png'), bin = atob(u.split(',')[1]), a = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      var blob = new Blob([a], { type: 'image/png' });
      var down = function () {
        var l = document.createElement('a'), h = URL.createObjectURL(blob);
        l.href = h;
        l.download = name;
        document.body.appendChild(l);
        l.click();
        l.remove();
        setTimeout(function () { URL.revokeObjectURL(h); }, 4e4);
      };
      var f = null;
      try { f = new File([blob], name, { type: 'image/png' }); } catch (e) {}
      if (f && navigator.canShare && navigator.share && navigator.canShare({ files: [f] })) {
        navigator.share({ files: [f] }).catch(function (e) { if (!e || e.name !== 'AbortError') down(); });
      } else down();
    });
  var draw = function () {
    bs.forEach(function (b) { b.setAttribute('aria-pressed', String(!!got[b.getAttribute('data-p')])); });
    [].forEach.call(document.querySelectorAll('.gtoc a[href^="#p-"]'), function (a) {
      if (got[a.getAttribute('href').slice(3)]) a.setAttribute('data-got', '');
      else a.removeAttribute('data-got');
    });
    // 見つけた記録の表：「持ってる」の県の名前にも同じペンの丸（いまの一覧に商品がない県も。行はかくさない）
    [].forEach.call(document.querySelectorAll('#kiroku tr[data-p]'), function (r) {
      if (got[r.getAttribute('data-p')]) r.setAttribute('data-got', '');
      else r.removeAttribute('data-got');
    });
    narrow();
    if (sv) sv.hidden = !PREFS.some(function (r) { return r.some(function (q) { return got[q[0]]; }); });
  };
  var save = function () {
    var a = [];
    for (var k in got) a.push(k);
    try {
      if (a.length) S.setItem(KEY, a.join(','));
      else S.removeItem(KEY);
    } catch (e) {}
  };
  bs.forEach(function (b) {
    b.hidden = false;
    b.addEventListener('click', function () {
      // 押す前に読みなおす（ほかのタブや読みものの道具で付けた県を消さない）
      try {
        var v = S.getItem(KEY);
        got = {};
        if (v) v.split(',').forEach(function (p) { if (/^[a-z]+$/.test(p)) got[p] = 1; });
      } catch (e) {}
      var p = b.getAttribute('data-p');
      if (got[p]) delete got[p];
      else got[p] = 1;
      save();
      draw();
    });
  });
  draw();
})();

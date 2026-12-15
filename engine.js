/* ============================================================
   MNHR-engine — engine.js Beta 1.0.0
   Auto-detect đa frame + Hệ thống Biến (Events)
   ============================================================ */
window.MNHR = (function () {
'use strict';

/* ============================================================
   MINI RUNTIME — self-contained (embedded verbatim in export)
   ============================================================ */
function MiniRuntime() {
  let VW = 640, VH = 360;
  function viewDims(aw, ah) {   // tỉ lệ khung game aw:ah → kích thước thế giới (cạnh ngắn = 360)
    let r = (+aw > 0 && +ah > 0) ? aw / ah : 16 / 9;
    r = Math.max(0.25, Math.min(4, r));
    return r >= 1 ? { vw: Math.round(360 * r), vh: 360 } : { vw: 360, vh: Math.round(360 / r) };
  }
  function setView(w, h) { if (isFinite(+w) && isFinite(+h) && w >= 90 && h >= 90 && w <= 1440 && h <= 1440) { VW = Math.round(w); VH = Math.round(h); } else { VW = 640; VH = 360; } }
  const BASE_SPEED = 2.6, BASE_JUMP = 9.2, BASE_GRAVITY = 0.55;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /* ---------- UI: nút điều khiển (hình dạng, kích thước, ảnh, phím) ---------- */
  const UI_SHAPES = ['circle', 'rect', 'round'];
  const UI_MAIN = ['left', 'right', 'jump', 'down', 'fire'];
  const UI_MAIN_DEF = {
    left:  { key: 'ArrowLeft',  glyph: '◀', color: '#7c5cff' },
    right: { key: 'ArrowRight', glyph: '▶', color: '#7c5cff' },
    jump:  { key: ' ',          glyph: '▲', color: '#3ddc84' },
    down:  { key: 'ArrowDown',  glyph: '▼', color: '#7c5cff' },
    fire:  { key: 'Fire',       glyph: 'F', color: '#ff7b5a' }
  };
  const SCR_ACTIONS = ['start', 'restart', 'menu'];
  function normMedia(m) {   // ảnh tĩnh (1 frame) hoặc animation (nhiều frame + FPS)
    if (!m || !Array.isArray(m.frames)) return null;
    const fr = m.frames.filter(f => f && typeof f.url === 'string' && f.url).map(f => ({ url: f.url, img: f.img || null }));
    return fr.length ? { frames: fr, fps: Math.max(0.1, Math.min(60, +m.fps || 8)), loop: m.loop !== false } : null;
  }
  function defaultScreens() { return { menu: { enabled: false, bg: null, music: [], objects: [] }, over: { enabled: false, delay: 1, bg: null, music: [], objects: [] } }; }
  function normMusicList(a) {   // nhạc phát khi ở màn hình Menu / Game Over
    return (Array.isArray(a) ? a : []).filter(t => t && typeof t.url === 'string' && t.url).map((t, i) => ({ id: String(t.id || ('m' + i)), name: String(t.name || 'Nhạc'), url: t.url,
      volume: Math.max(0, Math.min(1, t.volume != null && isFinite(+t.volume) ? +t.volume : 0.8)), loop: t.loop === 'count' ? 'count' : 'infinite', loopCount: Math.max(1, Math.round(+t.loopCount || 1)),
      fadeIn: Math.max(0, +t.fadeIn || 0), fadeOut: Math.max(0, +t.fadeOut || 0) }));
  }
  function normScrBlock(b, i) {   // "khối" đặt trên màn hình Menu / Game Over (thuộc tính như khối thường, trừ vật lý)
    const n = (v, d) => isFinite(+v) && v !== null && v !== '' ? +v : d;
    const media = (a) => normMedia(a) || { frames: [], fps: Math.max(0.1, Math.min(60, +(a && a.fps) || 8)), loop: !a || a.loop !== false };
    const o = { id: String(b.id || ('o' + i)), type: 'block', kind: 'block', name: String(b.name || 'Khối'),
      x: n(b.x, VW / 2), y: n(b.y, VH / 2), w: b.w > 0 ? +b.w : 100, h: b.h > 0 ? +b.h : 60, solid: false, hazard: false, hazardDmg: 0, hitboxes: [],
      isText: !!b.isText, txt: b.txt ? JSON.parse(JSON.stringify(b.txt)) : null, animations: { default: media(b.animations && b.animations.default) },
      tex: {}, techAnim: b.techAnim ? JSON.parse(JSON.stringify(b.techAnim)) : null, _animFrame: 0 };
    if (b.sizePct > 0) o.sizePct = +b.sizePct;
    for (const k of ['all', 'top', 'bottom', 'left', 'right']) { const e = b.tex && b.tex[k]; o.tex[k] = (e && typeof e.url === 'string' && e.url) ? { url: e.url, img: e.img || null } : null; }
    return o;
  }
  function normScreens(S) {
    S = (S && typeof S === 'object') ? S : {};
    const num = (v, d) => isFinite(+v) && v !== null && v !== '' ? +v : d, out = {};
    for (const k of ['menu', 'over']) {
      const o = S[k] || {};
      out[k] = { enabled: !!o.enabled, bg: normMedia(o.bg), music: normMusicList(o.music), objects: (Array.isArray(o.objects) ? o.objects : []).map((b, i) => {
        if (b && b.type === 'block') return normScrBlock(b, i);
        const isBtn = !!b && b.type === 'button';
        const r = { id: String((b && b.id) || ('o' + i)), type: isBtn ? 'button' : 'image', x: num(b && b.x, VW / 2), y: num(b && b.y, VH / 2),
          w: b && b.w > 0 ? +b.w : (isBtn ? 150 : 100), h: b && b.h > 0 ? +b.h : (isBtn ? 46 : 100) };
        if (isBtn) Object.assign(r, { shape: UI_SHAPES.indexOf(b.shape) >= 0 ? b.shape : 'round', label: b.label != null ? String(b.label) : 'Nút',
          action: SCR_ACTIONS.indexOf(b.action) >= 0 ? b.action : 'start', size: Math.max(6, Math.min(120, +b.size || 18)),
          color: /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#ffffff', fontId: b.fontId ? String(b.fontId) : '', labelOnImg: !!b.labelOnImg,
          imgs: { up: normMedia(b.imgs && b.imgs.up), down: normMedia(b.imgs && b.imgs.down) } });
        else r.media = normMedia(b && b.media);
        return r;
      }) };
      if (k === 'over') out[k].delay = Math.max(0, Math.min(30, o.delay != null && isFinite(+o.delay) ? +o.delay : 1));
    }
    return out;
  }
  function screenFrames(ui) {   // mọi frame ảnh của các màn hình (để nạp / tách file)
    const out = [], S = ui && ui.screens; if (!S) return out;
    for (const k of ['menu', 'over']) {
      const sc = S[k]; if (!sc) continue;
      if (sc.bg) out.push(...sc.bg.frames);
      for (const o of sc.objects || []) {
        if (o.media) out.push(...o.media.frames);
        if (o.imgs) { if (o.imgs.up) out.push(...o.imgs.up.frames); if (o.imgs.down) out.push(...o.imgs.down.frames); }
        if (o.type === 'block') { for (const a in (o.animations || {})) out.push(...o.animations[a].frames); for (const q in (o.tex || {})) if (o.tex[q]) out.push(o.tex[q]); }
      }
    }
    return out;
  }
  function defaultUI() {
    const B = (x, y, d, key, show) => ({ x, y, w: d, h: d, shape: 'circle', key, show: show !== false, imgs: { up: null, down: null } });
    return {
      mode: 'arrows',
      layout: {
        left:  B(42, VH - 46, 52, 'ArrowLeft'),
        right: B(106, VH - 46, 52, 'ArrowRight'),
        down:  B(170, VH - 46, 48, 'ArrowDown', false),
        fire:  B(VW - 104, VH - 46, 48, 'Fire'),
        jump:  B(VW - 46, VH - 46, 56, ' '),
        joyBase: { x: 90, y: VH - 80, r: 56 },
        joyKnob: { x: 90, y: VH - 80, r: 24 }
      },
      buttons: [],
      screens: defaultScreens()
    };
  }
  /* Chuẩn hoá UI (dự án cũ: nút chính {x,y,r} → w,h; bỏ Main Menu; thêm nút ↓) */
  function normalizeUI(ui) {
    const D = defaultUI();
    ui = (ui && typeof ui === 'object') ? ui : {};
    ui.mode = ui.mode === 'joystick' ? 'joystick' : 'arrows';
    const L = ui.layout = (ui.layout && typeof ui.layout === 'object') ? ui.layout : {};
    const num = (v, d) => isFinite(+v) && v !== null && v !== '' ? +v : d;
    const imgs = (m) => {
      const one = (e) => (e && typeof e.url === 'string' && e.url) ? { url: e.url, img: e.img || null } : null;
      return { up: one(m && m.up), down: one(m && m.down) };
    };
    for (const k of ['joyBase', 'joyKnob']) L[k] = Object.assign({}, D.layout[k], L[k]);
    for (const k of UI_MAIN) {
      const o = L[k] || {}, d = D.layout[k];
      const w = o.w > 0 ? +o.w : (o.r > 0 ? o.r * 2 : d.w), h = o.h > 0 ? +o.h : (o.r > 0 ? o.r * 2 : d.h);
      L[k] = { x: num(o.x, d.x), y: num(o.y, d.y), w, h, shape: UI_SHAPES.indexOf(o.shape) >= 0 ? o.shape : 'circle',
        key: (typeof o.key === 'string' && o.key) ? o.key : d.key, show: o.show == null ? d.show : !!o.show, imgs: imgs(o.imgs) };
    }
    ui.buttons = (Array.isArray(ui.buttons) ? ui.buttons : []).map((b, i) => ({
      id: String((b && b.id) || ('b' + i)), label: b && b.label != null ? String(b.label) : 'Nút',
      key: (b && typeof b.key === 'string' && b.key) ? b.key : 'Fire',
      x: num(b && b.x, VW / 2), y: num(b && b.y, 60), w: b && b.w > 0 ? +b.w : 70, h: b && b.h > 0 ? +b.h : 40,
      shape: (b && UI_SHAPES.indexOf(b.shape) >= 0) ? b.shape : 'round', show: !b || b.show !== false, imgs: imgs(b && b.imgs) }));
    ui.screens = normScreens(ui.screens);
    delete ui.mainMenu;   // Main Menu cũ đã bỏ (màn hình chờ mới nằm trong ui.screens)
    return ui;
  }

  /* ---------- HITBOXES ---------- */
  function frameOf(it) {
    const A = it.animations; if (!A) return null;
    const an = it.kind === 'sprite' ? (A[it._state] || A.idle) : ((it._customAnim && A[it._customAnim.key] && A[it._customAnim.key].frames && A[it._customAnim.key].frames.length) ? A[it._customAnim.key] : A.default);
    if (!an || !an.frames || !an.frames.length) return null;
    return an.frames[(it._animFrame || 0) % an.frames.length] || null;
  }
  function cleanList(L) {   // hitbox hỏng (NaN / kích thước <= 0) không được làm nhân vật xuyên map
    for (let i = 0; i < L.length; i++) {
      const h = L[i];
      if (!isFinite(h.ox) || !isFinite(h.oy) || !(h.w > 0) || !(h.h > 0)) {
        return L.map(b => ({ ox: +b.ox || 0, oy: +b.oy || 0, w: Math.max(1, +b.w || 1), h: Math.max(1, +b.h || 1) }));
      }
    }
    return L;
  }
  function hbList(it) {
    const f = frameOf(it);
    if (f && f.hitboxes && f.hitboxes.length) return cleanList(f.hitboxes);
    return (it.hitboxes && it.hitboxes.length) ? cleanList(it.hitboxes) : null;
  }
  function faceOf(it) { return it.kind === 'sprite' && it._facing < 0 ? -1 : 1; }
  function scOf(it) { return (it.kind === 'sprite' && it._scaleBuff && it._scaleBuff.mult > 0) ? it._scaleBuff.mult : 1; }
  function getHitboxes(it) {
    if (it.kind === 'block' && it._xf) return blockBoxes(it, it._xf);
    const L = hbList(it);
    if (!L) return [getBounds(it)];
    const fx = faceOf(it), sc = scOf(it);
    return L.map(h => ({ x: it.x + h.ox * fx * sc - h.w * sc / 2, y: it.y + h.oy * sc - h.h * sc / 2, w: h.w * sc, h: h.h * sc }));
  }
  function getBounds(it) {
    if (it.kind === 'block' && it._xf) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const b of blockBoxes(it, it._xf)) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    const fx = faceOf(it), sc = scOf(it);
    const L = hbList(it);
    if (L) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const h of L) {
        const x1 = it.x + h.ox * fx * sc - h.w * sc / 2, y1 = it.y + h.oy * sc - h.h * sc / 2;
        if (x1 < minX) minX = x1;
        if (y1 < minY) minY = y1;
        if (x1 + h.w * sc > maxX) maxX = x1 + h.w * sc;
        if (y1 + h.h * sc > maxY) maxY = y1 + h.h * sc;
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    if (it.kind === 'sprite' && it.hb) {
      return { x: it.x + it.hb.ox * fx * sc - it.hb.hw * sc, y: it.y + it.hb.oy * sc - it.hb.hh * sc, w: it.hb.hw * 2 * sc, h: it.hb.hh * 2 * sc };
    }
    return { x: it.x - it.w * sc / 2, y: it.y - it.h * sc / 2, w: it.w * sc, h: it.h * sc };
  }
  /* ---------- HÌNH HỌC: hộp có thể xoay (poly = 4 đỉnh) ---------- */
  function polyOf(b) { return b.poly || [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]; }
  function makeRotBox(cx, cy, w, h, rot) {
    if (!rot) return { x: cx - w / 2, y: cy - h / 2, w, h };
    const c = Math.cos(rot), sn = Math.sin(rot), hw = w / 2, hh = h / 2;
    const poly = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(p => [cx + p[0] * c - p[1] * sn, cy + p[0] * sn + p[1] * c]);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, poly };
  }
  function projPoly(p, ax, ay) {
    let mn = Infinity, mx = -Infinity;
    for (const q of p) { const d = q[0] * ax + q[1] * ay; if (d < mn) mn = d; if (d > mx) mx = d; }
    return [mn, mx];
  }
  function axesOf(p) {
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
      out.push([ey / l, -ex / l]);
    }
    return out;
  }
  /* Vector nhỏ nhất đẩy A ra khỏi B (null nếu không chồng nhau) */
  function satMTV(A, B) {
    const pa = polyOf(A), pb = polyOf(B);
    let best = Infinity, nx = 0, ny = 0;
    const axes = axesOf(pa).concat(axesOf(pb));
    for (let i = 0; i < axes.length; i++) {
      const ax = axes[i][0], ay = axes[i][1];
      const ra = projPoly(pa, ax, ay), rb = projPoly(pb, ax, ay);
      const o1 = ra[1] - rb[0], o2 = rb[1] - ra[0];
      if (o1 <= 1e-9 || o2 <= 1e-9) return null;
      const o = Math.min(o1, o2);
      if (o < best) { best = o; if (o1 < o2) { nx = -ax; ny = -ay; } else { nx = ax; ny = ay; } }
    }
    return { nx, ny, depth: best };
  }
  function pointInBox(px, py, b) {
    if (!b.poly) return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
    const p = b.poly; let sign = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[(i + 1) % p.length];
      const cr = (c[0] - a[0]) * (py - a[1]) - (c[1] - a[1]) * (px - a[0]);
      if (cr !== 0) { const sg = cr > 0 ? 1 : -1; if (sign === 0) sign = sg; else if (sg !== sign) return false; }
    }
    return true;
  }
  function hullOf(pts) {
    pts = pts.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }
  /* Quãng đường tối thiểu đẩy A ngược hướng chuyển động (dirSign trên trục axis) để hết chồng B — dùng khi có hộp xoay */
  function axisPush(a, b, axis, dirSign) {
    const pa = polyOf(a), pb = polyOf(b), pts = [];
    for (const q of pb) for (const r of pa) pts.push([q[0] - r[0], q[1] - r[1]]);
    const H = hullOf(pts), ux = axis === 'x' ? -dirSign : 0, uy = axis === 'y' ? -dirSign : 0;
    let best = null;
    for (let i = 0; i < H.length; i++) {
      const p = H[i], q = H[(i + 1) % H.length], ex = q[0] - p[0], ey = q[1] - p[1];
      const den = ux * ey - uy * ex; if (Math.abs(den) < 1e-12) continue;
      const t = (p[0] * ey - p[1] * ex) / den, sp = (p[0] * uy - p[1] * ux) / den;
      if (t > 1e-9 && sp >= -1e-9 && sp <= 1 + 1e-9 && (best === null || t < best)) best = t;
    }
    return best === null ? 0 : best;
  }
  /* Hộp của khối sau animation kỹ thuật: dịch / phóng to / xoay quanh ĐIỂM NEO (T.px, T.py) */
  function blockBoxes(it, T) {
    const px = it.x + (T.px || 0), py = it.y + (T.py || 0);
    const sx = T.hs === false ? 1 : T.sx, sy = T.hs === false ? 1 : T.sy, rot = T.hr === false ? 0 : T.rot;
    const c = Math.cos(rot), sn = Math.sin(rot);
    const L = hbList(it);
    const rects = (L && L.length) ? L : [{ ox: 0, oy: 0, w: it.w, h: it.h }];
    return rects.map(h => {
      const lx = (it.x + h.ox - px) * sx, ly = (it.y + h.oy - py) * sy;
      return makeRotBox(px + T.dx + lx * c - ly * sn, py + T.dy + lx * sn + ly * c, h.w * sx, h.h * sy, rot);
    });
  }
  function aabb(a, b) {
    if (a.poly || b.poly) return satMTV(a, b) !== null;
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  }
  function anyHitboxOverlap(boxesA, boxesB) {
    for (let i = 0; i < boxesA.length; i++) {
      const a = boxesA[i];
      for (let j = 0; j < boxesB.length; j++) if (aabb(a, boxesB[j])) return { a, b: boxesB[j] };
    }
    return null;
  }
  function deepestHitboxPair(boxesA, boxesB, axis, dirSign) {
    let best = null, bestDepth = 0;
    for (let i = 0; i < boxesA.length; i++) {
      const a = boxesA[i];
      for (let j = 0; j < boxesB.length; j++) {
        const b = boxesB[j];
        if (!aabb(a, b)) continue;
        let depth;
        if (a.poly || b.poly) depth = axisPush(a, b, axis, dirSign);
        else if (axis === 'x') depth = dirSign > 0 ? (a.x + a.w) - b.x : (b.x + b.w) - a.x;
        else depth = dirSign > 0 ? (a.y + a.h) - b.y : (b.y + b.h) - a.y;
        if (depth > bestDepth) { bestDepth = depth; best = { a, b }; }
      }
    }
    return best ? { pair: best, depth: bestDepth } : null;
  }

  /* ---------- AN TOÀN / THÂN VA CHẠM ---------- */
  function safeDraw(ctx, img, ...a) {
    if (!img || img.complete === false || img.naturalWidth === 0) return false;
    try { ctx.drawImage(img, ...a); return true; } catch (e) { return false; }
  }
  /* Hộp va chạm địa hình: KHÔNG phụ thuộc frame/animation → hết kẹt khi đổi frame (hitbox theo frame chỉ dùng cho sát thương/chạm) */
  /* Hitbox va chạm của nhân vật: dùng đúng hitbox đã tạo (hitbox riêng của frame nếu có, không thì hitbox chung), neo chân chống lún/nổi */
  function bodyBoxes(it) {
    if (it.kind !== 'sprite') return getHitboxes(it);
    const fx = faceOf(it), sc = scOf(it);
    const def = (it.hitboxes && it.hitboxes.length) ? cleanList(it.hitboxes) : null;
    const area = (a) => a.reduce((t, h) => t + h.w * h.h, 0);
    let L = hbList(it);
    if (L && def && L !== def && area(L) < 4) L = def;   // hitbox frame suy biến (gần như rỗng) → dùng mặc định
    if (L) {
      let dy = 0;   // neo "chân": đáy hitbox frame trùng đáy hitbox mặc định
      const bot = (a) => a.reduce((m, h) => Math.max(m, h.oy + h.h / 2), -Infinity);
      if (L !== def) {
        if (def) dy = bot(def) - bot(L);
        else if (it.hb) dy = (it.hb.oy + it.hb.hh) - bot(L);
      }
      return L.map(h => ({ x: it.x + h.ox * fx * sc - h.w * sc / 2, y: it.y + (h.oy + dy) * sc - h.h * sc / 2, w: h.w * sc, h: h.h * sc }));
    }
    if (it.hb) return [{ x: it.x + it.hb.ox * fx * sc - it.hb.hw * sc, y: it.y + it.hb.oy * sc - it.hb.hh * sc, w: it.hb.hw * 2 * sc, h: it.hb.hh * 2 * sc }];
    return [{ x: it.x - it.w * sc / 2, y: it.y - it.h * sc / 2, w: it.w * sc, h: it.h * sc }];
  }
  /* Đẩy nhân vật ra khỏi khối đặc theo trục nông nhất (lật hướng, đổi frame khối, spawn trong khối) */
  function depenetrate(state, it) {
    for (let iter = 0; iter < 4; iter++) {
      const mine = bodyBoxes(it);
      let fixed = false;
      for (let i = 0; i < state.items.length && !fixed; i++) {
        const o = state.items[i];
        if (o === it || o.kind !== 'block' || !o.solid || o._dead) continue;
        const ob = getHitboxes(o);
        for (let a = 0; a < mine.length && !fixed; a++) {
          for (let b = 0; b < ob.length; b++) {
            const A = mine[a], B = ob[b];
            if (!aabb(A, B)) continue;
            if (A.poly || B.poly) {   // hộp xoay: đẩy theo vector nhỏ nhất (SAT)
              const m = satMTV(A, B);
              if (m) {
                const dd = Math.min(m.depth, 32);
                it.x += m.nx * dd; it.y += m.ny * dd;
                if (m.ny < -0.3) { it._onGround = true; it._dpGround = true; if (it._vy > 0) it._vy = 0; }
                else if (m.ny > 0.3 && it._vy < 0) it._vy = 0;
                if (m.nx * it._vx < 0) it._vx = 0;
              }
              fixed = true; break;
            }
            const px = Math.min(A.x + A.w - B.x, B.x + B.w - A.x);
            const py = Math.min(A.y + A.h - B.y, B.y + B.h - A.y);
            if (px < py) {
              const s = (A.x + A.w / 2 < B.x + B.w / 2) ? -1 : 1;
              it.x += s * Math.min(px, 32);
              if (it._vx * s < 0) it._vx = 0;
            } else {
              const s = (A.y + A.h / 2 < B.y + B.h / 2) ? -1 : 1;
              it.y += s * Math.min(py, 32);
              if (s < 0) { it._onGround = true; if (it._vy > 0) it._vy = 0; }
              else if (it._vy < 0) it._vy = 0;
            }
            fixed = true; break;
          }
        }
      }
      if (!fixed) return;
    }
  }
  function killY(state) {
    let m = VH;
    for (const o of state.items) if (o.kind === 'block' && !o._dead) m = Math.max(m, o.y + o.h / 2);
    return m + 500;
  }
  function uiKeyOf(state, ref) {   // phím hiện tại của 1 nút trong UI Editor (nút chính: left/right/jump/down/fire, hoặc id nút tuỳ chỉnh)
    const ui = state.ui; if (!ui) return null;
    const l = ui.layout && ui.layout[ref]; if (l && l.key) return l.key;
    const b = (ui.buttons || []).find(x => x.id === ref); return b ? b.key : null;
  }
  function respawnItem(it) {
    it.x = isFinite(it._spawnX) ? it._spawnX : VW / 2;
    it.y = isFinite(it._spawnY) ? it._spawnY : 0;
    it._vx = 0; it._vy = 0; it._kx = 0; it._ky = 0; it._freeze = 0;
  }

  /* ---------- BIẾN / ĐIỀU KIỆN ---------- */
  function getVar(state, it, name) {
    switch (name) {
      case 'hp': return it.hp;
      case 'maxHp': return it.maxHp;
      case 'hpPercent': return it.maxHp ? it.hp / it.maxHp * 100 : 0;
      case 'x': return it.x;
      case 'y': return it.y;
      case 'time': return state.time || 0;
    }
    const v = state.vars ? state.vars[name] : undefined;
    return v === undefined ? 0 : v;
  }
  function cmpVals(a, op, b) {
    const na = typeof a === 'number' ? a : parseFloat(a), nb = typeof b === 'number' ? b : parseFloat(b);
    const num = isFinite(na) && isFinite(nb);
    const x = num ? na : String(a), y = num ? nb : String(b);
    switch (op) {
      case '!=': return x !== y;
      case '>': return x > y;
      case '<': return x < y;
      case '>=': return x >= y;
      case '<=': return x <= y;
      default: return x === y;
    }
  }
  function condPass(state, it, c) {
    if (!c || !c.var) return true;
    const rhs = (typeof c.value === 'string' && c.value.charAt(0) === '$') ? getVar(state, it, c.value.slice(1)) : c.value;
    return cmpVals(getVar(state, it, c.var), c.op || '==', rhs);
  }
  function initVars(defs) {
    const v = {};
    (defs || []).forEach(d => {
      if (!d || !d.name) return;
      const s = String(d.value != null ? d.value : '0').trim();
      v[d.name] = /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : s;
    });
    return v;
  }
  /* tham số "$tên" = giá trị biến lúc chạy; text có thể chứa {tênBiến} */
  function resolveParams(state, it, params) {
    const out = {};
    for (const k in (params || {})) {
      let v = params[k];
      if (typeof v === 'string') {
        if (k === 'text') {
          v = v.replace(/\{([^}]+)\}/g, (m, n) => {
            const x = getVar(state, it, n.trim());
            return typeof x === 'number' ? String(Math.round(x * 100) / 100) : String(x);
          });
        } else if (v.charAt(0) === '$') {
          const x = getVar(state, it, v.slice(1));
          v = typeof x === 'number' ? x : (isFinite(parseFloat(x)) ? parseFloat(x) : 0);
        }
      }
      out[k] = v;
    }
    return out;
  }
  function evPass(state, it, ev) {
    const m = it._evMeta || (it._evMeta = {});
    const s = m[ev.id] || (m[ev.id] = { n: 0, cd: 0 });
    if (ev.once && s.n > 0) return false;
    if (s.cd > 0) return false;
    if (ev.cond && !condPass(state, it, ev.cond)) return false;
    if (ev.chance != null && ev.chance < 100 && Math.random() * 100 >= ev.chance) return false;
    s.n++; s.cd = ev.cooldown > 0 ? ev.cooldown : 0;
    return true;
  }
  function nearPlayer(state, it, dist) {
    for (let j = 0; j < state.items.length; j++) {
      const o = state.items[j];
      if (o === it || o.kind !== 'sprite' || o.control !== 'player' || o._dead) continue;
      const dx = o.x - it.x, dy = o.y - it.y;
      if (dx * dx + dy * dy <= dist * dist) return true;
    }
    return false;
  }

  /* ---------- EVENTS ---------- */
  function ensureEventState(state, it) {
    if (!it._pendingActions) it._pendingActions = [];
    if (!it._everyTimers) it._everyTimers = {};
    if (!it._keyState) it._keyState = {};
    if (!it._idleFired) it._idleFired = {};
    if (!it._touchSet) it._touchSet = new Set();
    if (!it._varState) it._varState = {};
    if (!it._nearEv) it._nearEv = {};
    if (!it._evMeta) it._evMeta = {};
  }
  function scheduleEventAction(state, it, ev) {
    if (!evPass(state, it, ev)) return;
    if (!it._pendingActions) it._pendingActions = [];
    if (it._pendingActions.length > 200) return;   // chống tràn hàng đợi
    it._pendingActions.push({
      action: ev.action,
      actionParams: ev.actionParams || {},
      timeLeft: Math.max(0, ev.delay || 0)
    });
  }
  function fireEvent(state, it, triggerKey) {
    if (!it.events || !it.events.length) return;
    for (let i = 0; i < it.events.length; i++) {
      if (it.events[i].trigger === triggerKey) scheduleEventAction(state, it, it.events[i]);
    }
  }
  function updateTimedEvents(state, it, dt) {
    if (!it.events || !it.events.length) return;
    ensureEventState(state, it);
    for (const k in it._evMeta) if (it._evMeta[k].cd > 0) it._evMeta[k].cd -= dt;
    for (let i = 0; i < it.events.length; i++) {
      const ev = it.events[i];
      const tp = ev.triggerParams || {};
      if (ev.trigger === 'onEvery') {
        const interval = Math.max(0.05, tp.interval != null ? tp.interval : 1);
        it._everyTimers[ev.id] = (it._everyTimers[ev.id] || 0) + dt;
        if (it._everyTimers[ev.id] >= interval) {
          it._everyTimers[ev.id] -= interval;
          scheduleEventAction(state, it, ev);
        }
      } else if (ev.trigger === 'onKeyPress' || ev.trigger === 'onUIButton') {
        const ub = ev.trigger === 'onUIButton' ? (((state.ui && state.ui.buttons) || []).find(b => b.id === tp.button) || null) : null;
        const k = ev.trigger === 'onUIButton' ? (ub && ub.key) : (tp.ref ? (uiKeyOf(state, tp.ref) || tp.key) : tp.key), mode = tp.mode || 'press';
        const was = !!it._keyState[ev.id];
        const now = !!(k && state.keys[k]);
        if (mode === 'release') { if (!now && was) scheduleEventAction(state, it, ev); }
        else if (mode === 'hold') {
          if (now) {
            const t = (it._everyTimers[ev.id] || 0) + dt, r = Math.max(0.05, tp.repeat || 0.2);
            if (!was || t >= r) { scheduleEventAction(state, it, ev); it._everyTimers[ev.id] = 0; }
            else it._everyTimers[ev.id] = t;
          }
        } else if (now && !was) scheduleEventAction(state, it, ev);
        it._keyState[ev.id] = now;
      } else if (ev.trigger === 'onHpBelow') {
        const thr = (tp.percent != null ? tp.percent : 50) / 100 * it.maxHp;
        const prev = it._prevHp != null ? it._prevHp : it.hp;
        if (it.hp <= thr && prev > thr) scheduleEventAction(state, it, ev);
      } else if (ev.trigger === 'onIdle') {
        const secs = tp.seconds != null ? tp.seconds : 2;
        if (it._state === 'idle' && (it._idleTime || 0) >= secs) {
          if (!it._idleFired[ev.id]) { it._idleFired[ev.id] = true; scheduleEventAction(state, it, ev); }
        } else if (it._state !== 'idle') {
          it._idleFired[ev.id] = false;
        }
      } else if (ev.trigger === 'onNearPlayer') {
        const near = nearPlayer(state, it, tp.distance != null ? tp.distance : 100);
        if (near && !it._nearEv[ev.id]) scheduleEventAction(state, it, ev);
        it._nearEv[ev.id] = near;
      } else if (ev.trigger === 'onVar') {
        const ok = condPass(state, it, { var: tp.name, op: tp.op, value: tp.value });
        if (ok && !it._varState[ev.id]) scheduleEventAction(state, it, ev);
        it._varState[ev.id] = ok;
      }
    }
    it._prevHp = it.hp;
  }
  function updatePendingActions(state, it, dt) {
    if (!it._pendingActions || !it._pendingActions.length) return;
    for (let i = it._pendingActions.length - 1; i >= 0; i--) {
      const p = it._pendingActions[i];
      p.timeLeft -= dt;
      if (p.timeLeft <= 0) {
        executeAction(state, it, p.action, p.actionParams);
        it._pendingActions.splice(i, 1);
      }
    }
  }
  /* ---------- MỤC TIÊU / TÍN HIỆU GIỮA CÁC NHÂN VẬT ---------- */
  function findTarget(state, it, t) {
    if (!t || t === 'self') return it;
    if (t === '__player') return state.items.find(o => o.kind === 'sprite' && o.control === 'player') || null;
    return state.items.find(o => o.id === t) || state.items.find(o => o.name === t) || null;
  }
  /* Nhóm: group:player = NV (người chơi) · group:bot = Bot · group:npc = NPC đứng yên · group:all = tất cả */
  function inGroup(o, g) {
    if (o.kind !== 'sprite') return false;
    if (g === 'group:all') return true;
    if (g === 'group:player') return o.control === 'player';
    if (g === 'group:bot') return o.control === 'bot';
    if (g === 'group:npc') return o.control === 'none';
    return false;
  }
  function targetList(state, it, t) {
    if (typeof t === 'string' && t.indexOf('group:') === 0) return state.items.filter(o => inGroup(o, t));
    const o = findTarget(state, it, t);
    return o ? [o] : [];
  }
  function sendSignal(state, from, name, to) {
    if (!name) return;
    const ca = state.camAnim;
    if (ca && ca.enabled && ca.trigger && ca.trigger.type === 'signal' && ca.trigger.name === name && (!to || to === 'all' || to === 'group:all')) startCam(state);
    for (const o of state.items) {
      if (o.kind === 'block' && o.techAnim && o.techAnim.enabled && o.techAnim.trigger && o.techAnim.trigger.type === 'signal' && o.techAnim.trigger.name === name) {
        if (!to || to === 'all' || to === 'group:all' || to === o.id) startTech(state, o);
        continue;
      }
      if (o.kind !== 'sprite' || !o.events) continue;
      if (to && to !== 'all' && targetList(state, from, to).indexOf(o) < 0) continue;
      for (const ev of o.events) {
        if (ev.trigger !== 'onSignal') continue;
        const tp = ev.triggerParams || {};
        if (tp.name !== name) continue;
        if (tp.from && tp.from !== 'any' && targetList(state, o, tp.from).indexOf(from) < 0) continue;
        scheduleEventAction(state, o, ev);
      }
    }
  }
  /* ============================================================
     ANIMATION KỸ THUẬT (chỉ dành cho khối)
     ============================================================ */
  const TA_DEFAULT = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, sc: 1, alpha: 1 };
  function bezier(x1, y1, x2, y2, t) {
    if (t <= 0) return 0; if (t >= 1) return 1;
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = (u) => ((ax * u + bx) * u + cx) * u, dX = (u) => (3 * ax * u + 2 * bx) * u + cx;
    let u = t;
    for (let i = 0; i < 8; i++) { const e = X(u) - t; if (Math.abs(e) < 1e-6) break; const d = dX(u); if (Math.abs(d) < 1e-6) break; u -= e / d; }
    if (!(u >= 0 && u <= 1) || Math.abs(X(u) - t) > 1e-4) {
      let lo = 0, hi = 1; u = t;
      for (let i = 0; i < 30; i++) { if (X(u) < t) lo = u; else hi = u; u = (lo + hi) / 2; }
    }
    return ((ay * u + by) * u + cy) * u;
  }
  function easeFn(st, u) {
    u = Math.max(0, Math.min(1, u));
    switch (st.ease) {
      case 'in': return u * u;                                   // nhanh dần
      case 'out': return 1 - (1 - u) * (1 - u);                  // chậm dần
      case 'inout': return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      case 'back': { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); }
      case 'bounce': {
        const n = 7.5625, d = 2.75;
        if (u < 1 / d) return n * u * u;
        if (u < 2 / d) { u -= 1.5 / d; return n * u * u + 0.75; }
        if (u < 2.5 / d) { u -= 2.25 / d; return n * u * u + 0.9375; }
        u -= 2.625 / d; return n * u * u + 0.984375;
      }
      case 'elastic': { if (u === 0 || u === 1) return u; return Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * (2 * Math.PI) / 3) + 1; }
      case 'bezier': { const b = st.bez || [0.25, 0.1, 0.25, 1]; return bezier(b[0], b[1], b[2], b[3], u); }
      default: return u;                                          // đều
    }
  }
  function ruleDur(r, it) {   // độ dài của hành động (để "kết thúc" có nghĩa)
    const p = r.params || {};
    if (r.action === 'shake') return Math.max(0, +p.dur || 0.5);
    if (r.action === 'sound') return Math.max(0, +p.duration || 0.2);
    if (r.action === 'setProps') return Math.max(0, +p.dur || 0);
    if (r.action === 'customAnim' && it && it.animations) {
      const an = it.animations['custom:' + (p.name || '')];
      return an && an.frames && an.frames.length ? an.frames.length / Math.max(1, an.fps || 8) : 0;
    }
    return 0;
  }
  /* Lặp TỪNG BƯỚC (ta.repMode === 'step'): mỗi bước có rep = once | loop | pingpong và rn = số lần */
  function stepEff(ta, st) {   // thời gian thật của bước (đã nhân số lần lặp)
    const d = Math.max(0, st.dur || 0);
    if (!ta || ta.repMode !== 'step') return d;
    const n = Math.max(1, Math.round(st.rn || 1));
    return st.rep === 'loop' ? d * n : st.rep === 'pingpong' ? d * 2 * n : d;
  }
  function loopOf(ta) { return ta.repMode === 'step' ? 'none' : (ta.repeat || 'none'); }   // kiểu lặp cả chuỗi (kiểu mới thì cả chuỗi chạy 1 lần)
  function propEntry(ta, st, S, p) { return { st, S, dur: Math.max(0, st.dur || 0), eff: stepEff(ta, st), rep: ta.repMode === 'step' ? (st.rep || 'once') : 'once', p }; }
  /* Thời điểm chạy của từng hành động: bám vào bước hoặc vào hành động khác (r.after = {kind:'rule', ref}) */
  function techRuleTimes(ta, S, it) {
    const byId = {}, T = {}, vis = {};
    let cyc = false;
    (ta.rules || []).forEach(r => { byId[r.id] = r; });
    const timeOf = (r) => {
      if (T[r.id] !== undefined) return T[r.id];
      if (vis[r.id]) { cyc = true; return 0; }
      vis[r.id] = true;
      let t = null;
      const a = r.after;
      if (a && a.kind === 'rule' && byId[a.ref] && a.ref !== r.id) {
        const q = byId[a.ref], tq = timeOf(q);
        if (tq != null) t = tq + (r.when === 'end' ? ruleDur(q, it) : 0);
      } else {
        const st = (ta.steps || []).find(x => x.id === r.step);
        if (st && S[st.id] != null) t = S[st.id] + (r.when === 'end' ? stepEff(ta, st) : 0);
      }
      vis[r.id] = false;
      T[r.id] = t == null ? null : t + Math.max(0, r.delay || 0);
      return T[r.id];
    };
    (ta.rules || []).forEach(timeOf);
    return { T, cyc };
  }
  /* Thời điểm bắt đầu tuyệt đối của từng bước (tính từ lúc kích hoạt chuỗi) */
  function techSchedule(ta, it) {
    const steps = ta.steps || [], S = {}, byId = {}, vis = {};
    steps.forEach(st => { byId[st.id] = st; });
    let cyc = false;
    const start = (st) => {
      if (S[st.id] != null) return S[st.id];
      if (vis[st.id]) { cyc = true; return 0; }
      vis[st.id] = true;
      const a = st.after || { ref: 'start', mode: 'end', delay: 0 };
      let t = 0;
      if (a.ref && a.ref !== 'start' && a.ref !== st.id && byId[a.ref]) {
        const r = byId[a.ref];
        t = start(r) + (a.mode === 'start' ? 0 : stepEff(ta, r));
      }
      t += Math.max(0, a.delay || 0);
      vis[st.id] = false; S[st.id] = t;
      return t;
    };
    steps.forEach(start);
    let total = 0;
    steps.forEach(st => { total = Math.max(total, S[st.id] + stepEff(ta, st)); });
    const rt = techRuleTimes(ta, S, it);
    (ta.rules || []).forEach(r => { const t = rt.T[r.id]; if (t != null) total = Math.max(total, t + ruleDur(r, it)); });
    return { S, total, cyc: cyc || rt.cyc, R: rt.T };
  }
  function propAt(list, n, t, base) {
    let v = base;
    for (let k = 0; k < n; k++) {
      const q = list[k];
      if (t < q.S) break;
      const from = q.p.from == null ? propAt(list, k, q.S, base) : +q.p.from;
      const to = +q.p.to, loc = t - q.S;
      if (q.dur <= 0) v = to;
      else if (loc >= q.eff) v = q.rep === 'pingpong' ? from : to;   // ping-pong xong thì về giá trị đầu
      else {
        let u = loc / q.dur;
        if (q.rep === 'loop') u = (loc % q.dur) / q.dur;
        else if (q.rep === 'pingpong') { const c = loc % (2 * q.dur); u = c < q.dur ? c / q.dur : 2 - c / q.dur; }
        v = from + (to - from) * easeFn(q.st, u);
      }
    }
    return v;
  }
  function evalTech(it, ta, t, sched) {
    sched = sched || techSchedule(ta);
    const rel = ta.space !== 'abs', out = {};
    for (const key in TA_DEFAULT) {
      const list = (ta.steps || []).filter(st => st.props && st.props[key] && st.props[key].on)
        .map(st => propEntry(ta, st, sched.S[st.id], st.props[key]))
        .sort((a, b) => a.S - b.S);
      let base = TA_DEFAULT[key];
      if (!rel && key === 'x') base = it.x;
      if (!rel && key === 'y') base = it.y;
      out[key] = list.length ? propAt(list, list.length, t, base) : base;
    }
    const og = ta.origin || { x: 0, y: 0 };
    return {
      dx: rel ? out.x : out.x - it.x, dy: rel ? out.y : out.y - it.y,
      rot: out.rot * Math.PI / 180,
      sx: Math.max(0.01, out.sx * out.sc), sy: Math.max(0.01, out.sy * out.sc),
      alpha: Math.max(0, Math.min(1, out.alpha)),
      px: (+og.x || 0) / 100 * it.w / 2, py: (+og.y || 0) / 100 * it.h / 2,   // điểm neo (lệch so với tâm khối)
      hs: ta.hitScale !== false, hr: ta.hitRot !== false
    };
  }
  /* ---------- ĐỔI THUỘC TÍNH NV/KHỐI KHÁC (hành động của Animation Kỹ Thuật) ---------- */
  const AI_PROPS = [['chaseSpeed', 'Tốc độ đuổi (x)'], ['reaction', 'Độ trễ phản ứng (s)'], ['attackRange', 'Tầm tấn công'], ['attackCd', 'Hồi chiêu thêm (s)'],
    ['aggression', 'Độ hung hăng (%)'], ['keepDist', 'Giữ khoảng cách'], ['fleeHp', 'Bỏ chạy khi HP dưới (%)'], ['loseTime', 'Thời gian mất dấu (s)'],
    ['alertRadius', 'Bán kính báo động'], ['patrolWait', 'Chờ ở cuối đường (s)'], ['jumpChance', 'Nhảy qua vật cản (%)']];
  const PROP_POS = ['Vị trí & kích thước', [['x', 'X', 'num'], ['y', 'Y', 'num'], ['w', 'Rộng (W)', 'num', 4], ['h', 'Cao (H)', 'num', 4]]];
  const PROP_DEFS = {
    sprite: [
      PROP_POS,
      ['Chuyển động & Camera', [['control', 'Kiểu điều khiển', 'sel', [['player', 'Người chơi'], ['bot', 'Bot / NPC'], ['none', 'Đứng yên']]],
        ['noPush', 'Không thể bị đẩy', 'bool'], ['camera', 'Camera theo', 'bool']]],
      ['Bot AI', [['botRange', 'Tầm phát hiện', 'num', 20], ['botPatrol', 'Phạm vi tuần', 'num', 10]]
        .concat(AI_PROPS.map(a => ['ai.' + a[0], a[1], 'num'])).concat([['ai.turnOnWall', 'Quay đầu khi gặp tường', 'bool'], ['ai.edgeSafe', 'Tránh rơi mép', 'bool']])],
      ['Bắn đạn', [['shoot.enabled', 'Bật bắn đạn', 'bool'],
        ['shoot.dir', 'Hướng bắn', 'sel', [['forward', 'Theo nhân vật'], ['up', 'Lên trên'], ['down', 'Xuống dưới'], ['diagUp', 'Chéo lên'], ['diagDown', 'Chéo xuống']]],
        ['shoot.offsetX', 'Lệch X', 'num'], ['shoot.offsetY', 'Lệch Y', 'num'], ['shoot.delay', 'Độ trễ (s)', 'num', 0], ['shoot.cooldown', 'Hồi chiêu (s)', 'num', 0.02],
        ['shoot.speed', 'Tốc độ đạn', 'num', 0.5], ['shoot.damage', 'Sát thương', 'num', 0], ['shoot.bulletW', 'Đạn rộng', 'num', 2], ['shoot.bulletH', 'Đạn cao', 'num', 2],
        ['shoot.useGravity', 'Trọng lực đạn', 'bool'], ['shoot.bulletGravity', 'Hệ số trọng lực đạn', 'num', 0]]],
      ['Vật lý', [['speed', 'Tốc độ', 'num', 0], ['jumpPower', 'Độ cao nhảy', 'num', 0], ['gravity', 'Trọng lực', 'num', 0]]],
      ['Máu & Hiển thị', [['maxHp', 'HP tối đa', 'num', 1], ['hp', 'HP hiện tại', 'num', 0], ['hpMode', 'Kiểu HP', 'sel', [['default', 'Mặc định'], ['bar', 'Thanh HP trên đầu'], ['fixed', 'Thanh HP cố định tại 1 điểm']]],
        ['iframe', 'Bất tử (s)', 'num', 0]]]
    ],
    block: [
      PROP_POS,
      ['Thuộc tính', [['solid', 'Rắn (đất/tường)', 'bool'], ['hazard', 'Gây sát thương', 'bool'], ['hazardDmg', 'Sát thương khối gây ra', 'num', 0], ['visible', 'Hiển thị', 'bool']]]
    ]
  };
  function propDef(kind, key) {
    const gs = PROP_DEFS[kind] || [];
    for (const g of gs) for (const d of g[1]) if (d[0] === key) return d;
    return null;
  }
  function getProp(it, key) {
    if (key === 'visible') return !it._hidden;
    const i = key.indexOf('.');
    if (i > 0) {
      const g = key.slice(0, i), k = key.slice(i + 1);
      if (g === 'ai') return aiOf(it)[k];
      const v = it[g] && it[g][k]; if (v != null) return v; const d = propDef(it.kind, key); return d && d[2] === 'bool' ? false : 0;
    }
    return it[key];
  }
  function setProp(state, it, key, v) {
    if (key === 'visible') { it._hidden = !v; return; }
    const d = propDef(it.kind, key);
    if (d && d[2] === 'num') { if (!isFinite(v)) return; if (d[3] != null) v = Math.max(d[3], v); }
    const i = key.indexOf('.');
    if (i > 0) {
      const g = key.slice(0, i), k = key.slice(i + 1);
      if (!it[g] || typeof it[g] !== 'object') it[g] = {};
      if (g === 'ai' && typeof v === 'number') v = clampAI(k, v);
      it[g][k] = v; return;
    }
    switch (key) {
      case 'w': case 'h':
        it[key] = v;
        if (it.kind === 'sprite' && it.hb && !(it.hitboxes && it.hitboxes.length)) { if (key === 'w') it.hb.hw = v / 2; else it.hb.hh = v / 2; }
        break;
      case 'maxHp': it.maxHp = v; it.hp = Math.min(it.hp, it.maxHp); break;
      case 'hp':
        it.hp = clamp(v, 0, it.maxHp);
        if (it.hp <= 0 && !it._dead) { it._dead = true; fireEvent(state, it, 'onDeath'); }
        break;
      case 'camera':
        it.camera = !!v;
        if (v) for (const o of state.items) if (o !== it && o.kind === 'sprite') o.camera = false;
        break;
      case 'botRange': it.botRange = Math.max(20, v); break;
      case 'botPatrol': it.botPatrol = Math.max(10, v); break;
      default: it[key] = v;
    }
  }
  function runSetProps(state, b, p) {
    const t = state.items.find(i => i.id === p.target && i !== b);
    if (!t || !p.props) return;
    const dur = Math.max(0, +p.dur || 0);
    for (const key in p.props) {
      const q = p.props[key], d = propDef(t.kind, key);
      if (!q || !q.on || !d) continue;
      const cur = getProp(t, key);
      if (d[2] === 'num') {
        const x = +q.value; if (!isFinite(x)) continue;
        const to = q.mode === 'add' ? cur + x : q.mode === 'mul' ? cur * x : x;
        if (dur > 0) {   // số: đổi mượt dần trong "dur" giây
          const L = state._propTweens || (state._propTweens = []);
          for (let i = L.length - 1; i >= 0; i--) if (L[i].it === t && L[i].key === key) L.splice(i, 1);
          L.push({ it: t, key, from: cur, to, e: 0, dur });
        } else setProp(state, t, key, to);
      } else if (d[2] === 'bool') setProp(state, t, key, q.value === 'toggle' ? !cur : q.value !== 'off');
      else setProp(state, t, key, q.value);
    }
  }
  function updatePropTweens(state, dt) {
    const L = state._propTweens; if (!L || !L.length) return;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i]; q.e += dt;
      const u = Math.min(1, q.e / q.dur);
      setProp(state, q.it, q.key, q.from + (q.to - q.from) * u);
      if (u >= 1) L.splice(i, 1);
    }
  }
  function applyFlag(cur, v) { return v === 'on' ? true : v === 'off' ? false : !cur; }
  function runTechAction(state, b, r) {
    if (!b) { runCamAction(state, r); return; }   // chuỗi của Camera
    const p = r.params || {};
    switch (r.action) {
      case 'shake': executeAction(state, b, 'shakeScreen', { intensity: Math.max(0, +p.level || 1) * 2, duration: p.dur != null ? +p.dur : 0.5 }); break;
      case 'customAnim': {
        if (p.mode === 'stop') { b._customAnim = null; break; }
        const an = b.animations && b.animations['custom:' + (p.name || '')];
        if (!an || !an.frames.length) break;
        b._customAnim = { key: 'custom:' + p.name, loop: p.mode === 'loop', t: an.frames.length / Math.max(1, an.fps || 8) };
        b._animFrame = 0; b._animTime = 0;
        break;
      }
      case 'signal': sendSignal(state, b, String(p.name || ''), p.to || 'all'); break;
      case 'solid': b.solid = applyFlag(b.solid, p.value); break;
      case 'hazard': b.hazard = applyFlag(b.hazard, p.value); break;
      case 'visible': b._hidden = !applyFlag(!b._hidden, p.value); break;
      case 'var': executeAction(state, b, 'setVar', { name: p.name, mode: p.mode || 'set', value: p.value }); break;
      case 'sound': executeAction(state, b, 'playSound', p); break;
      case 'startBlock': { const o = state.items.find(i => i.id === p.target && i.kind === 'block'); if (o) startTech(state, o); break; }
      case 'setProps': runSetProps(state, b, p); break;
      case 'stopAnim': if (b._ta) b._ta.running = false; break;
    }
  }
  function techRules(state, b, ta, sched, a, z) {   // chạy các hành động có thời điểm trong (a, z]
    for (const r of (ta.rules || [])) {
      const tau = sched.R ? sched.R[r.id] : null;
      if (tau != null && tau > a && tau <= z) runTechAction(state, b, r);
    }
  }
  /* ---------- ANIMATION CAMERA (1 chuỗi duy nhất: state.camAnim) ---------- */
  const CAM_DEFAULT = { x: 0, y: 0, zoom: 1, rot: 0, fade: 0, letter: 0, shake: 0 };
  function evalCam(ta, t, sched, nat) {   // nat = vị trí camera đang bám (sau khi làm mượt)
    const rel = ta.space !== 'abs', out = {};
    for (const key in CAM_DEFAULT) {
      const list = (ta.steps || []).filter(st => st.props && st.props[key] && st.props[key].on)
        .map(st => propEntry(ta, st, sched.S[st.id], st.props[key])).sort((a, b) => a.S - b.S);
      let base = CAM_DEFAULT[key];
      if (!rel && key === 'x') base = nat.x;
      if (!rel && key === 'y') base = nat.y;
      out[key] = list.length ? propAt(list, list.length, t, base) : base;
    }
    return { abs: !rel, dx: out.x, dy: out.y, ax: out.x, ay: out.y, zoom: clamp(out.zoom, 0.05, 20), rot: out.rot,
      fade: clamp(out.fade, 0, 1), letter: clamp(out.letter, 0, 0.5), shake: Math.max(0, out.shake), fadeColor: ta.fadeColor || '#000000' };
  }
  function camState(state) {
    return state._camR || (state._camR = { running: false, e: 0, prevT: -1e-9, cycle: 0, used: false, init: false, prevKey: false, prevCond: false, sched: null, clock: 0 });
  }
  function startCam(state) {
    const ta = state.camAnim;
    if (!ta || !ta.enabled || !ta.steps || !ta.steps.length) return;
    const R = camState(state);
    if (R.running && ta.retrigger !== 'restart') return;
    if (ta.once && R.used) return;
    R.used = true; R.running = true; R.e = 0; R.prevT = -1e-9; R.cycle = 0; R.sched = techSchedule(ta, null);
  }
  function runCamAction(state, r) {
    const p = r.params || {}, it = state.camera;
    switch (r.action) {
      case 'shake': executeAction(state, it, 'shakeScreen', { intensity: Math.max(0, +p.level || 1) * 2, duration: p.dur != null ? +p.dur : 0.5 }); break;
      case 'signal': sendSignal(state, it, String(p.name || ''), p.to || 'all'); break;
      case 'var': executeAction(state, it, 'setVar', { name: p.name, mode: p.mode || 'set', value: p.value }); break;
      case 'sound': executeAction(state, it, 'playSound', p); break;
      case 'startBlock': { const o = state.items.find(i => i.id === p.target && i.kind === 'block'); if (o) startTech(state, o); break; }
      case 'setProps': runSetProps(state, null, p); break;
      case 'stopAnim': camState(state).running = false; break;
      case 'camFollow': state._camFollow = applyFlag(state._camFollow !== false, p.value); break;
      case 'camTarget': {
        const o = state.items.find(i => i.id === p.target && i.kind === 'sprite');
        for (const s of state.items) if (s.kind === 'sprite') s.camera = (s === o);
        break;
      }
      case 'camSmooth': state._camK = Math.max(0.05, +p.value || 1); break;
      case 'camBounds': state._camBounds = p.mode === 'off' ? null : { x1: +p.x1 || 0, y1: +p.y1 || 0, x2: +p.x2 || 0, y2: +p.y2 || 0 }; break;
    }
  }
  function updateCamAnim(state, dt) {
    const ta = state.camAnim;
    if (!ta || !ta.enabled || !ta.steps || !ta.steps.length) return;
    const R = camState(state), tg = ta.trigger || { type: 'start' };
    let fire = false;
    if (tg.type === 'start') {
      R.clock += dt;
      if (!R.init && R.clock >= Math.max(0, +tg.delay || 0)) { R.init = true; fire = true; }
    } else if (tg.type === 'button') {
      const ub = ((state.ui && state.ui.buttons) || []).find(x => x.id === tg.button);
      const down = !!(ub && state.keys && state.keys[ub.key]);
      if (down && !R.prevKey) fire = true;
      R.prevKey = down;
    } else if (tg.type === 'var') {
      const ok = condPass(state, state.camera, tg.cond);
      if (ok && !R.prevCond) fire = true;
      R.prevCond = ok;
    }
    if (fire) startCam(state);
    if (!R.running) return;
    const sched = R.sched, T = Math.max(0.0001, sched.total), lp = loopOf(ta), cnt = Math.max(0, Math.round(ta.count || 0));
    R.e += dt;
    let t, ft, cyc = 0, finished = false;
    if (lp === 'none') { t = Math.min(R.e, T); ft = t; finished = R.e >= T; }
    else {
      const period = lp === 'pingpong' ? 2 * T : T;
      cyc = Math.floor(R.e / period);
      if (cnt > 0 && cyc >= cnt) { finished = true; cyc = cnt - 1; t = lp === 'pingpong' ? 0 : T; ft = lp === 'pingpong' ? null : T; }
      else { const u = R.e - cyc * period; if (lp === 'pingpong' && u > T) { t = 2 * T - u; ft = null; } else { t = u; ft = u; } }
    }
    state._camFx = evalCam(ta, t, sched, { x: state.camera.x, y: state.camera.y });
    if (cyc !== R.cycle) { techRules(state, null, ta, sched, R.prevT, T); R.prevT = -1e-9; R.cycle = cyc; }
    if (ft != null) { techRules(state, null, ta, sched, R.prevT, ft); R.prevT = ft; }
    else { techRules(state, null, ta, sched, R.prevT, T); R.prevT = T; }
    if (finished) { techRules(state, null, ta, sched, R.prevT, T); R.running = false; }
  }
  function techState(b) {
    return b._ta || (b._ta = { running: false, e: 0, prevT: -1e-9, cycle: 0, used: false, init: false, prevTouch: false, prevKey: false, prevCond: false, sched: null });
  }
  function startTech(state, b) {
    const ta = b.techAnim;
    if (!ta || !ta.enabled || !ta.steps || !ta.steps.length) return;
    const R = techState(b);
    if (R.running && ta.retrigger !== 'restart') return;
    if (ta.once && R.used) return;
    R.used = true; R.running = true; R.e = 0; R.prevT = -1e-9; R.cycle = 0; R.sched = techSchedule(ta, b);
  }
  function updateTechAnims(state, dt) {
    updatePropTweens(state, dt);
    for (const b of state.items) {
      if (b.kind !== 'block' || !b.techAnim || !b.techAnim.enabled || !b.techAnim.steps || !b.techAnim.steps.length) continue;
      const ta = b.techAnim, R = techState(b), tg = ta.trigger || { type: 'start' };
      let fire = false;
      if (tg.type === 'start') {   // có thể trễ N giây kể từ khi bấm chạy game
        R.clock = (R.clock || 0) + dt;
        if (!R.init && R.clock >= Math.max(0, +tg.delay || 0)) { R.init = true; fire = true; }
      }
      else if (tg.type === 'touch' && state._inScr) {   // khối trên màn hình Menu / Game Over: kích hoạt khi bấm vào khối
        if (b._tap) { b._tap = false; fire = true; }
      }
      else if (tg.type === 'touch' && state.watch) {
        if (state.watch.id === b.id && !R.init) { R.init = true; fire = true; }
      }
      else if (tg.type === 'touch') {
        const bb = getHitboxes(b).map(x => ({ x: x.x - 3, y: x.y - 3, w: x.w + 6, h: x.h + 6, poly: x.poly }));
        let touching = false;
        for (const s of state.items) if (s.kind === 'sprite' && s.control === 'player' && !s._dead && anyHitboxOverlap(bodyBoxes(s), bb)) { touching = true; break; }
        if (touching && !R.prevTouch) fire = true;
        R.prevTouch = touching;
      } else if (tg.type === 'button') {
        const ub = ((state.ui && state.ui.buttons) || []).find(x => x.id === tg.button);
        const down = !!(ub && state.keys && state.keys[ub.key]);
        if (down && !R.prevKey) fire = true;
        R.prevKey = down;
      } else if (tg.type === 'var') {
        const ok = condPass(state, b, tg.cond);
        if (ok && !R.prevCond) fire = true;
        R.prevCond = ok;
      }
      if (fire) startTech(state, b);
      if (!R.running) continue;
      const sched = R.sched, T = Math.max(0.0001, sched.total), lp = loopOf(ta), cnt = Math.max(0, Math.round(ta.count || 0));
      R.e += dt;
      let t, ft, cyc = 0, finished = false;
      if (lp === 'none') { t = Math.min(R.e, T); ft = t; finished = R.e >= T; }
      else {
        const period = lp === 'pingpong' ? 2 * T : T;
        cyc = Math.floor(R.e / period);
        if (cnt > 0 && cyc >= cnt) { finished = true; cyc = cnt - 1; t = lp === 'pingpong' ? 0 : T; ft = lp === 'pingpong' ? null : T; }
        else { const u = R.e - cyc * period; if (lp === 'pingpong' && u > T) { t = 2 * T - u; ft = null; } else { t = u; ft = u; } }
      }
      const old = getHitboxes(b), oldXf = b._xf;
      const xf = evalTech(b, ta, t, sched);
      b._xf = xf;
      if (cyc !== R.cycle) { techRules(state, b, ta, sched, R.prevT, T); R.prevT = -1e-9; R.cycle = cyc; }
      if (ft != null) { techRules(state, b, ta, sched, R.prevT, ft); R.prevT = ft; }
      else { techRules(state, b, ta, sched, R.prevT, T); R.prevT = T; }
      if (finished) { techRules(state, b, ta, sched, R.prevT, T); R.running = false; }
      // chở nhân vật đứng trên khối đặc (tắt được bằng ta.carry), kể cả khi khối đang xoay
      if (b.solid && ta.carry !== false) {
        const dRot = xf.hr === false ? 0 : xf.rot - (oldXf ? oldXf.rot : 0);
        const ddx = xf.dx - (oldXf ? oldXf.dx : 0), ddy = xf.dy - (oldXf ? oldXf.dy : 0);
        if (ddx || ddy || dRot) {
          const ocx = b.x + (xf.px || 0) + (oldXf ? oldXf.dx : 0), ocy = b.y + (xf.py || 0) + (oldXf ? oldXf.dy : 0), ncx = b.x + (xf.px || 0) + xf.dx, ncy = b.y + (xf.py || 0) + xf.dy;
          const cd = Math.cos(dRot), sd = Math.sin(dRot);
          for (const s of state.items) {
            if (s.kind !== 'sprite' || s._dead || !s._onGround) continue;
            const sb = bodyBoxes(s);
            if (anyHitboxOverlap(sb, old)) continue;
            const low = sb.map(q => ({ x: q.x, y: q.y + 3, w: q.w, h: q.h }));
            if (!anyHitboxOverlap(low, old)) continue;
            const rx = s.x - ocx, ry = s.y - ocy;
            s.x = ncx + rx * cd - ry * sd; s.y = ncy + rx * sd + ry * cd;
          }
        }
      }
    }
  }

  /* ============================================================
     BƯỚC THỜI GIAN CỐ ĐỊNH (60Hz) + nội suy hình ảnh
     ============================================================ */
  const FIXED_DT = 1 / 60, MAX_STEPS = 5;
  let LOWFX = false;
  function ffRun(state) {   // chạy tiếp phần "tua tới giây N" (mỗi khung ~12ms, không đứng hình)
    const f = state._ff; if (!f) return;
    const t0 = performance.now(); let stop = !state._stepFn;
    while (!stop && state.time < f.to - 1e-6 && performance.now() - t0 < 12) {
      for (let i = 0; i < 60 && state.time < f.to - 1e-6; i++) {
        if (!worldRuns(state) || state._req) { stop = true; break; }
        state._stepFn(FIXED_DT);
      }
    }
    if (stop || state.time >= f.to - 1e-6) { state._ff = null; state._mute = f.mute0; state._acc = 0; }
  }
  function drawFF(ctx, state, W, H) {
    const f = state._ff; if (!f) return;
    const p = Math.max(0, Math.min(1, (state.time - f.from) / Math.max(1e-6, f.to - f.from)));
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H - 34, W, 34);
    ctx.fillStyle = '#c9a55e'; ctx.fillRect(0, H - 6, W * p, 6);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Đang tua tới giây ' + (Math.round((f.to - (+state._t0 || 0)) * 10) / 10) + '…  ' + Math.floor(p * 100) + '%', W / 2, H - 18);
    ctx.restore();
  }
  function runFixed(state, rawDt, stepFn) {
    state._stepFn = stepFn;
    rawDt = Math.max(0, rawDt || 0);
    if (state.opts && state.opts.fixedStep === false) { stepFn(Math.min(0.05, rawDt)); state._alpha = 1; return 1; }   // chế độ tương thích (cách cũ)
    state._ft = state._ft ? state._ft * 0.9 + Math.min(0.25, rawDt) * 0.1 : Math.min(0.25, rawDt);   // thời gian khung trung bình
    if (rawDt > 0.9 * FIXED_DT && rawDt < 1.1 * FIXED_DT) rawDt = FIXED_DT;   // màn hình ~60Hz: bỏ nhiễu nhỏ
    state._acc = (state._acc || 0) + Math.min(0.25, rawDt);
    let n = 0;
    while (state._acc >= FIXED_DT - 1e-9 && n < MAX_STEPS) { stepFn(FIXED_DT); state._acc -= FIXED_DT; n++; }
    if (state._acc >= FIXED_DT) state._acc = 0;   // quá tải: bỏ phần dư để game chậm lại thay vì xoắn
    if (state._acc < 0) state._acc = 0;
    // ~60Hz: vẽ đúng trạng thái hiện tại (không trễ). Tốc độ khác: nội suy giữa 2 bước để mượt
    state._alpha = Math.abs(state._ft - FIXED_DT) < 0.12 * FIXED_DT ? 1 : Math.min(1, state._acc / FIXED_DT);
    return n;
  }
  function snapshotPrev(state) {
    for (const it of state.items) { it._px = it.x; it._py = it.y; it._pxf = it._xf; }
    for (const p of state.projectiles) { p._px = p.x; p._py = p.y; }
    if (state.camera) { state._pcx = state.camera.x; state._pcy = state.camera.y; }
    state._pfx = state._camFx ? Object.assign({}, state._camFx) : null;
  }
  function lerpXf(a, b, t) {
    return { dx: a.dx + (b.dx - a.dx) * t, dy: a.dy + (b.dy - a.dy) * t, rot: a.rot + (b.rot - a.rot) * t,
      sx: a.sx + (b.sx - a.sx) * t, sy: a.sy + (b.sy - a.sy) * t, alpha: a.alpha + (b.alpha - a.alpha) * t, px: b.px, py: b.py, hs: b.hs, hr: b.hr };
  }
  /* Vẽ ở thời điểm giữa 2 bước logic → mượt trên màn hình 90/120/144Hz */
  function renderInterp(ctx, state, opts, alpha) {
    if (!(alpha >= 0 && alpha < 1) || (state.opts && state.opts.fixedStep === false)) { render(ctx, state, opts); return; }
    const sv = [], ps = [], cam = state.camera;
    for (const it of state.items) {
      if (it._px === undefined) continue;
      if (Math.abs(it.x - it._px) > 120 || Math.abs(it.y - it._py) > 120) continue;   // dịch chuyển tức thời: không nội suy
      sv.push([it, it.x, it.y, it._xf]);
      it.x = it._px + (it.x - it._px) * alpha; it.y = it._py + (it.y - it._py) * alpha;
      if (it.kind === 'block' && it._xf && it._pxf) it._xf = lerpXf(it._pxf, it._xf, alpha);
    }
    for (const p of state.projectiles) {
      if (p._px === undefined) continue;
      ps.push([p, p.x, p.y]); p.x = p._px + (p.x - p._px) * alpha; p.y = p._py + (p.y - p._py) * alpha;
    }
    let cx = 0, cy = 0, camOk = false;
    if (cam && state._pcx !== undefined && Math.abs(cam.x - state._pcx) < 200 && Math.abs(cam.y - state._pcy) < 200) {
      cx = cam.x; cy = cam.y; camOk = true;
      cam.x = state._pcx + (cx - state._pcx) * alpha; cam.y = state._pcy + (cy - state._pcy) * alpha;
    }
    let fxOk = false;
    if (state._camFx && state._pfx) {
      const a = state._pfx, b = state._camFx, Lx = {};
      for (const k in b) Lx[k] = (typeof b[k] === 'number' && typeof a[k] === 'number') ? a[k] + (b[k] - a[k]) * alpha : b[k];
      state._camFxR = Lx; fxOk = true;
    }
    try { render(ctx, state, opts); }
    finally {
      if (fxOk) state._camFxR = null;
      for (const e of sv) { e[0].x = e[1]; e[0].y = e[2]; e[0]._xf = e[3]; }
      for (const e of ps) { e[0].x = e[1]; e[0].y = e[2]; }
      if (camOk) { cam.x = cx; cam.y = cy; }
    }
  }
  function drawFps(ctx, state, raw) {
    if (raw > 0) state._fps = state._fps ? state._fps * 0.9 + (1 / raw) * 0.1 : 1 / raw;
    ctx.save(); ctx.font = 'bold 11px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(4, 4, 62, 16);
    ctx.fillStyle = '#7fbf63'; ctx.fillText(Math.round(state._fps || 0) + ' FPS', 8, 12);
    ctx.restore();
  }

  /* ---------- NHẠC NỀN: giờ theo đồng hồ thật + Web Audio (lặp liền mạch), dự phòng thẻ audio ---------- */
  function createBGM(tracks, clockFn) {
    const rs = [];
    (tracks || []).forEach(t => { if (t && t.url) rs.push({ t, a: null, web: null, buf: undefined, mode: null, st: 'idle', wait: 0, time: 0, plays: 0, fo: 0, foMax: 0, blocked: false, endAt: 0 }); });
    const clk = clockFn || (() => (typeof performance !== 'undefined' && performance.now) ? performance.now() / 1000 : Date.now() / 1000);
    let last = clk();
    const base = r => Math.max(0, Math.min(1, r.t.volume != null ? r.t.volume : 0.8));
    const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;
    let ac = null;
    function loadBuf(r) {
      if (r.buf !== undefined) return;
      if (!AC || typeof fetch !== 'function' || r.t.url.length > 12e6) { r.buf = false; return; }
      try {
        if (!ac) ac = new AC();
        r.buf = null;
        fetch(r.t.url).then(x => x.arrayBuffer())
          .then(ab => new Promise((res, rej) => { const q = ac.decodeAudioData(ab, res, rej); if (q && q.then) q.then(res, rej); }))
          .then(b => { r.buf = b; }).catch(() => { r.buf = false; });
      } catch (e) { r.buf = false; }
    }
    rs.forEach(loadBuf);
    const audioOf = (r) => {
      if (!r.a) {
        if (typeof Audio === 'undefined') return null;
        const a = new Audio(); a.preload = 'auto'; a.src = r.t.url;
        a.addEventListener('ended', () => {
          if (r.st !== 'playing' || r.mode !== 'html') return;
          r.plays++;
          if (r.t.loop !== 'infinite' && r.plays >= Math.max(1, r.t.loopCount || 1)) { r.st = 'done'; return; }
          try { a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
        });
        r.a = a;
      }
      return r.a;
    };
    const webStart = (r) => {
      const c = ac, s = c.createBufferSource(), g = c.createGain(), v = base(r), t0 = c.currentTime;
      s.buffer = r.buf; s.loop = true; s.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(r.t.fadeIn > 0 ? 0 : v, t0);
      if (r.t.fadeIn > 0) g.gain.linearRampToValueAtTime(v, t0 + r.t.fadeIn);
      r.web = { s, g, len: 0 }; r.mode = 'web'; r.st = 'playing'; r.endAt = 0;
      if (r.t.loop !== 'infinite') {
        const len = r.buf.duration * Math.max(1, r.t.loopCount || 1);
        r.web.len = len; s.stop(t0 + len); r.endAt = clk() + len;
      }
      s.start(t0);
      if (c.state !== 'running') { r.blocked = true; try { c.resume().then(() => { r.blocked = false; if (r.web && r.web.len) r.endAt = clk() + r.web.len; }).catch(() => {}); } catch (e) {} }
    };
    const begin = (r) => {
      r.time = 0; r.plays = 0; r.blocked = false; r.fo = 0;
      if (ac && r.buf) { webStart(r); return; }
      const a = audioOf(r);
      if (!a) { r.st = 'done'; return; }
      r.mode = 'html'; r.st = 'playing';
      a.loop = r.t.loop === 'infinite';
      try { a.currentTime = 0; } catch (e) {}
      a.volume = r.t.fadeIn > 0 ? 0 : base(r);
      const p = a.play(); if (p && p.catch) p.catch(() => { r.blocked = true; });
    };
    const end = (r) => {
      r.st = 'done';
      if (r.web) { try { r.web.s.stop(); } catch (e) {} try { r.web.s.disconnect(); r.web.g.disconnect(); } catch (e) {} r.web = null; }
      if (r.a) { try { r.a.pause(); } catch (e) {} }
      r.mode = null;
    };
    const halt = (r) => {
      if (r.st === 'wait') { r.st = 'done'; return; }
      if (r.st !== 'playing') return;
      if (r.t.fadeOut > 0) {
        r.fo = r.foMax = r.t.fadeOut; r.st = 'fading';
        if (r.web) { const g = r.web.g.gain, tt = ac.currentTime; try { g.cancelScheduledValues(tt); g.setValueAtTime(g.value, tt); g.linearRampToValueAtTime(0, tt + r.t.fadeOut); } catch (e) {} }
      } else end(r);
    };
    return {
      trigger(name) {
        for (const r of rs) if ((name === 'start' && r.t.stopMode === 'onPlay') || (name === 'death' && r.t.stopMode === 'onDeath')) halt(r);
        for (const r of rs) if (r.t.startOn === name && (r.st === 'idle' || r.st === 'done')) {
          r.wait = Math.max(0, r.t.delay || 0); r.st = 'wait'; if (r.wait <= 0) begin(r);
        }
      },
      update() {
        const tNow = clk(), d = Math.max(0, tNow - last); last = tNow;   // đồng hồ thật, không phụ thuộc số khung hình
        for (const r of rs) {
          if (r.st === 'wait') { r.wait -= d; if (r.wait <= 0) begin(r); }
          else if (r.st === 'playing' || r.st === 'fading') {
            r.time += d;
            if (r.mode === 'web' && r.st === 'playing' && r.endAt && !r.blocked && tNow >= r.endAt) { end(r); continue; }
            if (r.st === 'playing' && r.t.stopMode === 'afterSec' && r.time >= Math.max(0.1, r.t.stopAfter || 30)) halt(r);
            let v = base(r);
            if (r.t.fadeIn > 0 && r.time < r.t.fadeIn) v *= r.time / r.t.fadeIn;
            if (r.st === 'fading') { r.fo -= d; if (r.fo <= 0) { end(r); continue; } v *= r.fo / r.foMax; }
            if (r.mode === 'html' && r.a) r.a.volume = Math.max(0, Math.min(1, v));
          }
        }
      },
      unlock() {
        if (ac && ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
        for (const r of rs) if (r.blocked && r.mode === 'html' && r.a && (r.st === 'playing' || r.st === 'fading')) { const p = r.a.play(); if (p && p.then) p.then(() => { r.blocked = false; }).catch(() => {}); }
      },
      stopAll() { for (const r of rs) { end(r); r.st = 'idle'; } }
    };
  }
  function updateBGM(state, dt) {
    const c = state.bgmCtl; if (!c) return;
    let dead = false;
    for (const it of state.items) if (it.kind === 'sprite' && it.control === 'player' && it._dead) { dead = true; break; }
    if (dead && !state._bgmDead) c.trigger('death');
    state._bgmDead = dead;
    c.update();
  }

  function executeAction(state, it, action, params) {
    params = resolveParams(state, it, params);
    switch (action) {
      case 'shakeScreen':
        state.shakeScreen = {
          intensity: Math.max(0, params.intensity != null ? params.intensity : 8),
          timeLeft: Math.max(0, params.duration != null ? params.duration : 0.5),
          duration: Math.max(0.001, params.duration != null ? params.duration : 0.5)
        };
        break;
      case 'changeHp': {
        let amt = Number(params.amount); if (!isFinite(amt)) amt = 0;
        if (params.mode === 'percent') amt = it.maxHp * amt / 100;
        if (amt < 0) damage(state, it, -amt);
        else it.hp = Math.min(it.maxHp, it.hp + amt);
        break;
      }
      case 'teleport':
        if (isFinite(+params.dx)) it.x += +params.dx;
        if (isFinite(+params.dy)) it.y += +params.dy;
        break;
      case 'setPos':
        if (params.x != null && isFinite(+params.x)) it.x = +params.x;
        if (params.y != null && isFinite(+params.y)) it.y = +params.y;
        break;
      case 'spawnBullet':
        if (it.shoot && it.shoot.enabled) {
          const n = clamp(Math.round(params.count || 1), 1, 12), sp = (params.spread || 0) * Math.PI / 180;
          for (let k = 0; k < n; k++) spawnBullet(state, it, it._facing || 1, n > 1 ? (k - (n - 1) / 2) * (sp / (n - 1)) : 0);
        }
        break;
      case 'setInvuln':
        it._invuln = Math.max(it._invuln || 0, params.seconds != null ? params.seconds : 1);
        break;
      case 'destroySelf':
        it._dead = true; if (it.kind === 'sprite') it.hp = 0;
        break;
      case 'changeControl':
        it.control = params.mode || it.control;
        break;
      case 'showText':
        state.floatingTexts.push({
          x: it.x, y: it.y - it.h / 2,
          text: params.text != null ? String(params.text) : '!',
          color: params.color || '#ffd166',
          life: params.duration != null ? params.duration : 1.5,
          totalLife: params.duration != null ? params.duration : 1.5,
          vy: -40
        });
        break;
      case 'spawnParticles': {
        let count = Math.max(1, params.count != null ? params.count : 12);
        if (state.opts && state.opts.lowFx) count = Math.min(count, 6);   // giảm hiệu ứng
        for (let i = 0; i < count; i++) {
          if (state.opts && state.opts.lowFx && state.particles.length > 120) break;
          state.particles.push({
            x: it.x, y: it.y,
            vx: (Math.random() - 0.5) * 200,
            vy: (Math.random() - 0.5) * 200 - 40,
            life: params.life != null ? params.life : 0.8,
            totalLife: params.life != null ? params.life : 0.8,
            color: params.color || '#ffb86b',
            size: params.size != null ? params.size : 4
          });
        }
        break;
      }
      case 'flash':
        it._flash = {
          color: params.color || '#ffffff',
          timeLeft: params.duration != null ? params.duration : 0.3,
          duration: params.duration != null ? params.duration : 0.3
        };
        break;
      case 'playSound':
        if (state._mute) break;   // đang tua nhanh (preview theo giây): không phát tiếng
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            const audio = state._ac || (state._ac = new AC());
            if (audio.state === 'suspended' && audio.resume) audio.resume();
            const osc = audio.createOscillator();
            const gain = audio.createGain();
            osc.type = params.wave || 'sine';
            osc.frequency.value = params.frequency != null ? params.frequency : 440;
            osc.connect(gain); gain.connect(audio.destination);
            const dur = params.duration != null ? params.duration : 0.2;
            gain.gain.setValueAtTime(0.12, audio.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
            osc.start();
            osc.stop(audio.currentTime + dur);
          }
        } catch (e) {}
        break;
      case 'setSpeed':
        it._speedBuff = {
          mult: params.multiplier != null ? params.multiplier : 2,
          timeLeft: params.duration != null ? params.duration : 3
        };
        break;
      case 'setGravity':
        it._gravityBuff = {
          mult: params.multiplier != null ? params.multiplier : 0,
          timeLeft: params.duration != null ? params.duration : 3
        };
        break;
      case 'setScale':
        it._scaleBuff = {
          mult: params.multiplier != null ? params.multiplier : 1.5,
          timeLeft: params.duration != null ? params.duration : 3
        };
        break;
      case 'playAnim': {
        for (const tg of targetList(state, it, params.target)) {
          if (tg.kind !== 'sprite') continue;
          if (params.mode === 'stop') { tg._customAnim = null; continue; }
          const an = tg.animations && tg.animations['custom:' + String(params.anim || '')];
          if (!an || !an.frames.length) continue;
          tg._customAnim = { key: 'custom:' + String(params.anim || ''), loop: params.mode === 'loop', lock: !!params.lock, t: an.frames.length / Math.max(1, an.fps || 8) };
          tg._animFrame = 0; tg._animTime = 0;
        }
        break;
      }
      case 'sendSignal':
        sendSignal(state, it, String(params.name || ''), params.to || 'all');
        break;
      case 'setBotAI': {
        const v = Number(params.value), k = params.key;
        for (const tg of targetList(state, it, params.target)) {
          if (tg.kind !== 'sprite') continue;
          if (k === 'botRange' || k === 'botPatrol') {
            if (isFinite(v)) { const cur = tg[k] != null ? tg[k] : (k === 'botRange' ? 150 : 80); tg[k] = clampAI(k, params.mode === 'add' ? cur + v : v); }
            continue;
          }
          if (!(k in AI_DEF)) continue;
          if (!tg.ai) tg.ai = {};
          const cur = tg.ai[k] != null ? tg.ai[k] : AI_DEF[k];
          if (typeof AI_DEF[k] === 'boolean') tg.ai[k] = params.mode === 'toggle' ? !cur : v > 0;
          else if (isFinite(v)) tg.ai[k] = clampAI(k, params.mode === 'add' ? cur + v : v);
        }
        break;
      }
      case 'setVar': {
        const name = String(params.name || '').trim();
        if (!name) break;
        const vars = state.vars || (state.vars = {});
        const cur = parseFloat(vars[name]), cn = isFinite(cur) ? cur : 0;
        const n = parseFloat(params.value), mode = params.mode || 'set';
        if (mode === 'toggle') vars[name] = cn ? 0 : 1;
        else if (mode === 'rand') vars[name] = Math.floor(Math.random() * (isFinite(n) ? n : 1));
        else if (isFinite(n)) vars[name] = mode === 'add' ? cn + n : mode === 'sub' ? cn - n : mode === 'mul' ? cn * n : n;
        else vars[name] = params.value;
        break;
      }
      case 'setHp': {
        const v = Number(params.amount);
        if (isFinite(v)) it.hp = clamp(v, 0, it.maxHp);
        if (it.hp <= 0 && !it._dead) { it._dead = true; fireEvent(state, it, 'onDeath'); }
        break;
      }
      case 'respawn':
        respawnItem(it);
        break;
      case 'forceJump':
        for (const tg of targetList(state, it, params.target || 'self')) {
          if (tg.kind !== 'sprite' || tg._dead) continue;
          tg._vy = -BASE_JUMP * (tg.jumpPower || 1) * (params.power != null ? +params.power : 1);
          tg._onGround = false; tg._jumping = false;
        }
        break;
      case 'launch':   // hất / đẩy: vx, vy tính bằng px/giây (vy âm = lên); vx nhân theo hướng nhìn nếu bật "theo hướng nhìn"
        for (const tg of targetList(state, it, params.target || 'self')) {
          if (tg.kind !== 'sprite' || tg._dead) continue;
          const f = params.byFacing ? (tg._facing || 1) : 1, vx = (+params.vx || 0) / 60 * f, vy = (+params.vy || 0) / 60;
          tg._kx = vx;
          if (vy) { tg._ky = vy; tg._vy = vy; tg._onGround = false; tg._jumping = false; }
        }
        break;
      case 'flipFacing':
        for (const tg of targetList(state, it, params.target || 'self')) {
          if (tg.kind !== 'sprite') continue;
          tg._facing = params.mode === 'left' ? -1 : params.mode === 'right' ? 1 : -(tg._facing || 1);
        }
        break;
      case 'setVisible':
        for (const tg of targetList(state, it, params.target || 'self')) {
          if (tg.kind !== 'sprite') continue;
          const m = params.mode || 'hide', d = +params.duration > 0 ? +params.duration : 0;
          tg._hidden = m === 'toggle' ? !tg._hidden : m === 'hide';
          tg._hideT = m === 'toggle' ? 0 : d; tg._hideRev = !tg._hidden;   // hết N giây thì trả về trạng thái ngược lại
        }
        break;
      case 'freeze':   // đứng yên: không đi / nhảy / bắn / AI trong N giây (vẫn chịu trọng lực và bị hất)
        for (const tg of targetList(state, it, params.target || 'self')) {
          if (tg.kind !== 'sprite') continue;
          tg._freeze = Math.max(tg._freeze || 0, +params.seconds > 0 ? +params.seconds : 0);
        }
        break;
      case 'startBlockAnim': {
        const bl = state.items.find(o => o.kind === 'block' && o.id === params.block);
        if (bl) startTech(state, bl);
        break;
      }
      case 'startCamAnim':
        startCam(state);
        break;
      case 'setProps': {
        const pp = Object.assign({}, params);
        if (!pp.target || pp.target === 'self') pp.target = it.id;
        runSetProps(state, null, pp);
        break;
      }
      case 'skipTo': {   // tua nhanh game tới giây N (tính từ lúc bấm Chạy) hoặc thêm N giây rồi chạy tiếp
        if (state.sim || state._ff) break;
        const n = Math.max(0, Math.min(3600, +params.seconds || 0)), to = params.mode === 'add' ? state.time + n : (+state._t0 || 0) + n;
        if (to > state.time + 1e-6) { state._ff = { from: state.time, to, mute0: !!state._mute }; state._mute = true; }
        break;
      }
      case 'endGame': {
        if (params.mode === 'restart') { state._req = 'restart'; break; }
        const S = state.ui && state.ui.screens;
        if (S && S.over && S.over.enabled && !state.watch) { state.screen = 'over'; state._scrT = 0; state._scrDown = null; }
        else for (const o of state.items) if (o.kind === 'sprite' && o.control === 'player' && !o._dead) { o.hp = 0; o._dead = true; fireEvent(state, o, 'onDeath'); }
        break;
      }
      case 'setCameraTarget':
        for (let i = 0; i < state.items.length; i++) {
          const o = state.items[i];
          if (o.kind === 'sprite') o.camera = (o === it);
        }
        break;
    }
  }

  function updateParticles(state, dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }
  function updateFloatingTexts(state, dt) {
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const f = state.floatingTexts[i];
      f.y += f.vy * dt;
      f.life -= dt;
      if (f.life <= 0) state.floatingTexts.splice(i, 1);
    }
  }
  function updateShake(state, dt) {
    if (state.shakeScreen && state.shakeScreen.timeLeft > 0) {
      state.shakeScreen.timeLeft -= dt;
      if (state.shakeScreen.timeLeft < 0) state.shakeScreen.timeLeft = 0;
    }
  }

  /* ---------- DAMAGE ---------- */
  function damage(state, it, amount) {
    if (it._invuln > 0 || it._dead) return;
    it.hp = Math.max(0, it.hp - amount);
    it._invuln = it.iframe;
    if (state) fireEvent(state, it, 'onHurt');
    if (it.hp <= 0) {
      it._dead = true;
      if (state) fireEvent(state, it, 'onDeath');
    }
  }

  /* ---------- PHÍM ĐIỀU KHIỂN ---------- */
  const KEYS_L = ['ArrowLeft', 'a', 'A'], KEYS_R = ['ArrowRight', 'd', 'D'], KEYS_U = ['ArrowUp', 'w', 'W', ' '],
        KEYS_D = ['ArrowDown', 's', 'S'], KEYS_F = ['Fire', 'x', 'X', 'f', 'F'];
  function anyKey(keys, list, extra) {
    for (let i = 0; i < list.length; i++) if (keys[list[i]]) return true;
    return !!(extra && (keys[extra] || (extra.length === 1 && (keys[extra.toLowerCase()] || keys[extra.toUpperCase()]))));
  }

  function pushSprites(state, it) {
    if (it._dead || !(it.hitboxes && it.hitboxes.length)) return;
    const isPlayer = it.control === 'player';
    const mine = bodyBoxes(it);
    for (let i = 0; i < state.items.length; i++) {
      const o = state.items[i];
      if (o === it || o.kind !== 'sprite' || o._dead || o.noPush) continue;
      if (!isPlayer && o.control === 'player') continue;   // bot/NPC không đẩy được người chơi
      const ob = bodyBoxes(o);
      if (!anyHitboxOverlap(mine, ob)) continue;
      let dir = o.x > it.x ? 1 : (o.x < it.x ? -1 : (state.items.indexOf(o) > state.items.indexOf(it) ? 1 : -1));
      const d = deepestHitboxPair(mine, ob, 'x', dir);
      const before = o.x;
      o.x += dir * Math.min(d ? d.depth : 1, isPlayer ? 3 : 1.5);
      depenetrate(state, o);
      if (!isFinite(o.x)) o.x = before;
    }
  }

  /* Đi xuống dốc của khối xoay: bám sát mặt dốc (không bị coi là đang rơi) */
  function snapSlope(state, it) {
    let best = null;
    for (const o of state.items) {
      if (o === it || o.kind !== 'block' || !o.solid || o._dead) continue;
      const ob = getHitboxes(o);
      if (!ob.some(q => q.poly)) continue;
      const moved = bodyBoxes(it).map(b => ({ x: b.x, y: b.y + 10, w: b.w, h: b.h, poly: b.poly }));
      if (!anyHitboxOverlap(moved, ob)) continue;
      const d = deepestHitboxPair(moved, ob, 'y', 1);
      if (!d) continue;
      const shift = 10 - d.depth;
      if (shift > 0.01 && shift <= 10 && (best === null || shift < best)) best = shift;
    }
    if (best !== null) { it.y += best; it._vy = 0; it._onGround = true; }
  }
  function resolveCollisions(state, it, axis) {
    let mine = bodyBoxes(it);
    for (let i = 0; i < state.items.length; i++) {
      const other = state.items[i];
      if (other === it || other.kind !== 'block' || other._dead) continue;
      const ob = getHitboxes(other);
      if (other.hazard && it.hp > 0) {   // khối vừa rắn vừa gây sát thương (gai trên nền): chạm mép cũng bị dính (nới 2px)
        const hb = getHitboxes(it), hz = other.solid ? hb.map(q => q.poly ? q : { x: q.x - 2, y: q.y - 2, w: q.w + 4, h: q.h + 4 }) : hb;
        if (anyHitboxOverlap(hz, ob)) damage(state, it, other.hazardDmg != null ? other.hazardDmg : 10);
      }
      if (!other.solid || !anyHitboxOverlap(mine, ob)) continue;
      if (axis === 'x') {
        const slope = it._onGround && ob.some(q => q.poly);   // leo dốc nhẹ của khối xoay: nâng lên thay vì chặn ngang
        if (it._vx > 0) {
          const d = deepestHitboxPair(mine, ob, 'x', 1);
          const up = slope ? deepestHitboxPair(mine, ob, 'y', 1) : null;
          if (up && up.depth <= Math.abs(it._vx) * 1.2 + 0.5) { it.y -= up.depth; mine = bodyBoxes(it); continue; }
          if (d) it.x -= Math.min(d.depth, 24);
          it._vx = 0;
        } else if (it._vx < 0) {
          const d = deepestHitboxPair(mine, ob, 'x', -1);
          const up = slope ? deepestHitboxPair(mine, ob, 'y', 1) : null;
          if (up && up.depth <= Math.abs(it._vx) * 1.2 + 0.5) { it.y -= up.depth; mine = bodyBoxes(it); continue; }
          if (d) it.x += Math.min(d.depth, 24);
          it._vx = 0;
        }
      } else {
        if (it._vy > 0) {
          const d = deepestHitboxPair(mine, ob, 'y', 1);
          if (d) it.y -= Math.min(d.depth, 24);
          it._vy = 0; it._onGround = true;
        } else if (it._vy < 0) {
          const d = deepestHitboxPair(mine, ob, 'y', -1);
          if (d) it.y += Math.min(d.depth, 24);
          it._vy = 0;
        }
      }
      mine = bodyBoxes(it);
    }
    if (axis === 'x' && it._onGround && it._vy >= 0 && it._vx !== 0) snapSlope(state, it);
  }

  /* ---------- BULLETS ---------- */
  function bulletDir(dir, f) {
    switch (dir) {
      case 'up': return { dx: 0, dy: -1 };
      case 'down': return { dx: 0, dy: 1 };
      case 'diagUp': return { dx: f * 0.7071, dy: -0.7071 };
      case 'diagDown': return { dx: f * 0.7071, dy: 0.7071 };
      default: return { dx: f, dy: 0 };
    }
  }
  function spawnBullet(state, it, facing, rot) {
    const s = it.shoot;
    if (!s || !s.enabled) return;
    const d = bulletDir(s.dir, facing), spd = s.speed || 8;
    if (rot) { const c = Math.cos(rot * facing), sn = Math.sin(rot * facing), nx = d.dx * c - d.dy * sn; d.dy = d.dx * sn + d.dy * c; d.dx = nx; }
    const w = s.bulletW || 14, h = s.bulletH || 14;
    const ang = Math.atan2(d.dy, Math.abs(d.dx));
    const ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang));
    const an = it.animations && it.animations.bullet;
    state.projectiles.push({
      x: it.x + (s.offsetX || 0) * facing,
      y: it.y + (s.offsetY || 0),
      vx: d.dx * spd, vy: d.dy * spd,
      w, h, cw: w * ca + h * sa, ch: w * sa + h * ca, ang,
      damage: s.damage || 10,
      owner: it.id, anim: (an && an.frames && an.frames.length) ? an : null, t: 0,
      life: 5, facing: d.dx < -0.001 ? -1 : (d.dx > 0.001 ? 1 : facing),
      useGravity: !!s.useGravity,
      bulletGravity: s.bulletGravity != null ? s.bulletGravity : 5
    });
  }
  function tryShoot(state, it) {
    if (!it.shoot || !it.shoot.enabled) return;
    if (it._shootCd > 0) return;
    it._shootCd = it.shoot.cooldown || 0.3;
    const delay = it.shoot.delay || 0;
    if (delay > 0) {
      if (!it._pendingShots) it._pendingShots = [];
      it._pendingShots.push({ t: delay, facing: it._facing });
    } else spawnBullet(state, it, it._facing);
    if (it.animations && it.animations.shoot && it.animations.shoot.frames.length) {
      it._shootAnimTime = 0.3;
    }
    fireEvent(state, it, 'onShoot');
  }
  function updatePendingShots(state, it, dt) {
    if (!it._pendingShots || !it._pendingShots.length) return;
    for (let i = it._pendingShots.length - 1; i >= 0; i--) {
      const p = it._pendingShots[i];
      p.t -= dt;
      if (p.t <= 0) { spawnBullet(state, it, p.facing); it._pendingShots.splice(i, 1); }
    }
  }

  const AI_DEF = { chaseSpeed: 0.7, reaction: 0, attackRange: 0, attackCd: 0, aggression: 100, keepDist: 50,
    fleeHp: 0, loseTime: 0, alertRadius: 0, patrolWait: 0, jumpChance: 0, turnOnWall: false, edgeSafe: false };
  const AI_RANGE = { botRange: [0, 3000], botPatrol: [0, 3000], chaseSpeed: [0.1, 5], reaction: [0, 10], attackRange: [0, 2000], attackCd: [0, 30],
    aggression: [0, 100], keepDist: [0, 1000], fleeHp: [0, 100], loseTime: [0, 60], alertRadius: [0, 2000], patrolWait: [0, 60], jumpChance: [0, 100] };
  function clampAI(k, v) { const r = AI_RANGE[k]; return r ? Math.max(r[0], Math.min(r[1], v)) : v; }
  function aiOf(it) { const a = it.ai || {}, o = {}; for (const k in AI_DEF) o[k] = a[k] != null ? a[k] : AI_DEF[k]; return o; }
  function groundAhead(state, it, dir) {
    let x0 = Infinity, x1 = -Infinity, bot = -Infinity;
    for (const b of bodyBoxes(it)) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.w); bot = Math.max(bot, b.y + b.h); }
    const px = dir > 0 ? x1 + 4 : x0 - 4, py = bot + 6;
    for (const o of state.items) {
      if (o.kind !== 'block' || !o.solid || o._dead) continue;
      for (const h of getHitboxes(o)) if (pointInBox(px, py, h)) return true;
    }
    return false;
  }
  function alertNearby(state, it, r) {
    for (const o of state.items) {
      if (o === it || o.kind !== 'sprite' || o.control !== 'bot' || o._dead) continue;
      if (Math.abs(o.x - it.x) <= r && Math.abs(o.y - it.y) <= r) o._alertT = 3;
    }
  }
  function updateBotAI(state, it, dt) {
    it._flyY = 0;
    const grav = it._gravityBuff ? it._gravityBuff.mult : (isFinite(it.gravity) ? it.gravity : 1), fly = grav <= 0.0001;
    if (it._patrolOrigin === undefined) { it._patrolOrigin = it.x; it._patrolDir = 1; }
    const ai = aiOf(it);
    const range = it.botRange != null ? it.botRange : 150;
    const patrolRange = it.botPatrol != null ? it.botPatrol : 80;
    const blocked = it._aiLastX !== undefined && Math.abs(it.x - it._aiLastX) < 0.05 && Math.abs(it._aiWant || 0) > 0.2 && it._onGround;
    it._aiLastX = it.x;
    let target = null, minDist = Infinity;
    for (let i = 0; i < state.items.length; i++) {
      const o = state.items[i];
      if (o === it || o.kind !== 'sprite') continue;
      if (o.control !== 'player' || o._dead) continue;
      const dx = o.x - it.x, dy = o.y - it.y;
      const d = Math.sqrt(dx*dx + dy*dy);
      if (d < minDist) { minDist = d; target = o; }
    }
    const seen = !!(target && minDist <= range);
    if (seen) { it._loseT = ai.loseTime; if (ai.alertRadius > 0) alertNearby(state, it, ai.alertRadius); }
    else if (it._loseT > 0) it._loseT -= dt;
    if (it._alertT > 0) it._alertT -= dt;
    const engaged = !!target && (seen || it._loseT > 0 || it._alertT > 0);
    if (engaged && !it._engaged && ai.reaction > 0) it._reactT = ai.reaction;
    it._engaged = engaged;
    if (engaged) {
      it._facing = target.x > it.x ? 1 : -1;
      if (it._reactT > 0) { it._reactT -= dt; it._vx = 0; it._aiWant = 0; return; }
      const hpPct = it.maxHp > 0 ? (it.hp / it.maxHp) * 100 : 100;
      if (ai.fleeHp > 0 && hpPct < ai.fleeHp) {
        it._facing = -it._facing;
        it._vx = it._facing * (BASE_SPEED * it.speed * ai.chaseSpeed);
      } else {
        const atk = ai.attackRange > 0 ? ai.attackRange : range;
        if (it.shoot && it.shoot.enabled && minDist <= atk && Math.random() * 100 < ai.aggression) {
          const before = it._shootCd;
          tryShoot(state, it);
          if (!(before > 0) && ai.attackCd > 0) it._shootCd += ai.attackCd;
        }
        if (minDist > range * 0.65)      it._vx = it._facing * (BASE_SPEED * it.speed * ai.chaseSpeed);
        else if (minDist < ai.keepDist)  it._vx = -it._facing * (BASE_SPEED * it.speed * 0.5);
        else                              it._vx = 0;
      }
      if (fly) {   // bot bay: đuổi / bỏ chạy / giữ khoảng cách cả theo chiều dọc
        const ny = Math.max(-1, Math.min(1, (target.y - it.y) / 30)), spd = BASE_SPEED * it.speed;
        if (ai.fleeHp > 0 && hpPct < ai.fleeHp) it._flyY = -ny * spd * ai.chaseSpeed;
        else if (minDist > range * 0.65) it._flyY = ny * spd * ai.chaseSpeed;
        else if (minDist < ai.keepDist) it._flyY = -ny * spd * 0.5;
      }
    } else if (patrolRange <= 0) {
      it._vx = 0;   // phạm vi tuần = 0 → đứng yên (không tuần tra)
    } else if (it._waitT > 0) {
      it._waitT -= dt; it._vx = 0;
    } else {
      if (it.x > it._patrolOrigin + patrolRange && it._patrolDir !== -1) { it._patrolDir = -1; it._waitT = ai.patrolWait; }
      else if (it.x < it._patrolOrigin - patrolRange && it._patrolDir !== 1) { it._patrolDir = 1; it._waitT = ai.patrolWait; }
      else if (ai.turnOnWall && blocked) { it._patrolDir = -it._patrolDir; it._waitT = ai.patrolWait; }
      it._facing = it._patrolDir;
      it._vx = it._waitT > 0 ? 0 : it._patrolDir * (BASE_SPEED * it.speed * 0.6);
    }
    if (ai.edgeSafe && it._onGround && it._vx !== 0 && !groundAhead(state, it, it._vx > 0 ? 1 : -1)) {
      it._vx = 0;
      if (!engaged) it._patrolDir = -it._patrolDir;
    }
    if (ai.jumpChance > 0 && blocked && it._onGround) {
      it._aiJumpT = (it._aiJumpT || 0) - dt;
      if (it._aiJumpT <= 0) { it._aiJumpT = 0.4; if (Math.random() * 100 < ai.jumpChance) it._vy = -BASE_JUMP * it.jumpPower; }
    }
    it._aiWant = it._vx;   // vận tốc bot MUỐN đi (để nhận biết bị chặn bởi tường)
  }

  function stepAnimation(it, dt) {
    const anim = (it.animations && (it.animations[it._state] || it.animations.idle)) || null;
    if (!anim || !anim.frames || !anim.frames.length) { it._animFrame = 0; return; }
    const fps = anim.fps || 8;
    it._animTime = (it._animTime || 0) + dt;
    const frameDur = 1 / fps;
    while (it._animTime >= frameDur) {
      it._animTime -= frameDur;
      it._animFrame = (it._animFrame || 0) + 1;
      if (it._animFrame >= anim.frames.length) {
        if (anim.loop === false) { it._animFrame = anim.frames.length - 1; break; }
        it._animFrame = 0;
      }
    }
  }
  function currentFrameImage(it, stateKey) {
    if (!it.animations) return null;
    const anim = it.animations[stateKey || it._state] || it.animations.idle;
    if (!anim || !anim.frames || !anim.frames.length) return null;
    const idx = (it._animFrame || 0) % anim.frames.length;
    const f = anim.frames[idx];
    return f && f.img ? f.img : null;
  }

  function updateItem(state, it, dt, keys) {
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    if (it._shootCd > 0) it._shootCd -= dt;
    if (it._shootAnimTime > 0) it._shootAnimTime -= dt;

    // onStart (one shot)
    if (it._spawnX == null) { it._spawnX = it.x; it._spawnY = it.y; }
    if (!it._startFired) {
      it._startFired = true;
      fireEvent(state, it, 'onStart');
    }

    ensureEventState(state, it);
    updateTimedEvents(state, it, dt);
    updatePendingActions(state, it, dt);
    updatePendingShots(state, it, dt);

    if (it._flash) {
      it._flash.timeLeft -= dt;
      if (it._flash.timeLeft <= 0) it._flash = null;
    }
    if (it._speedBuff)   { it._speedBuff.timeLeft   -= dt; if (it._speedBuff.timeLeft   <= 0) it._speedBuff = null; }
    if (it._gravityBuff) { it._gravityBuff.timeLeft -= dt; if (it._gravityBuff.timeLeft <= 0) it._gravityBuff = null; }
    if (it._scaleBuff)   { it._scaleBuff.timeLeft   -= dt; if (it._scaleBuff.timeLeft   <= 0) it._scaleBuff = null; }
    if (it._turnTime > 0) it._turnTime -= dt;
    if (it._hideT > 0) { it._hideT -= dt; if (it._hideT <= 0) { it._hidden = !!it._hideRev; it._hideT = 0; } }
    if (it._customAnim && !it._customAnim.loop) { it._customAnim.t -= dt; if (it._customAnim.t <= 0) it._customAnim = null; }

    if (it._dead) { it._vx = 0; it._vy = 0; stepAnimation(it, dt); return; }
    if (it._invuln > 0) { it._invuln -= dt; if (it._invuln < 0) it._invuln = 0; }

    const speedMult = it._speedBuff ? it._speedBuff.mult : 1;
    const gravMult  = it._gravityBuff ? it._gravityBuff.mult : (isFinite(it.gravity) ? it.gravity : 1);
    const flying = (it.control === 'player' || it.control === 'bot') && gravMult <= 0.0001;   // trọng lực = 0 → bay tự do 4 hướng

    const frozen = it._freeze > 0; if (frozen) { it._freeze -= dt; keys = {}; }
    let moveX = 0, moveY = 0, jump = false, fire = false;
    if (it.control === 'player') {
      if (anyKey(keys, KEYS_L)) moveX -= 1;
      if (anyKey(keys, KEYS_R)) moveX += 1;
      if (anyKey(keys, KEYS_U)) { if (flying) moveY -= 1; else jump = true; }
      if (flying && anyKey(keys, KEYS_D)) moveY += 1;
      if (anyKey(keys, KEYS_F)) fire = true;
      if (keys['_joy_active']) {
        const jx = keys['_joy_x'] || 0, jy = keys['_joy_y'] || 0;
        if (jx < -0.28) moveX = -1;
        else if (jx > 0.28) moveX = 1;
        else moveX = jx * 1.2;
        if (flying) { if (jy < -0.28) moveY = -1; else if (jy > 0.28) moveY = 1; else moveY = jy * 1.2; }
        else if (jy < -0.65 && it._onGround) jump = true;
      }
      if (flying && moveX !== 0 && moveY !== 0) { moveX *= 0.7071; moveY *= 0.7071; }   // đi chéo không nhanh hơn
      if (fire) tryShoot(state, it);
      if (jump && it._onGround && !(it._customAnim && it._customAnim.lock)) {   // animation khoá di chuyển cũng khoá nhảy
        it._vy = -BASE_JUMP * it.jumpPower;
        it._onGround = false;
        it._jumping = true;
        fireEvent(state, it, 'onJump');
      }
      if (it.jumpCut && it._jumping) {   // tuỳ chọn: đang bay lên mà thả nút nhảy → thôi bay lên, rơi luôn
        const jumpHeld = !flying && (anyKey(keys, KEYS_U) || (keys['_joy_active'] && (keys['_joy_y'] || 0) < -0.65));
        if (it._onGround || it._vy >= 0) it._jumping = false;
        else if (!jumpHeld) { it._vy = 0; it._jumping = false; }
      }
      if (moveX !== 0) {
        const nf = moveX > 0 ? 1 : -1, tn = it.animations && it.animations.turn;
        if (nf !== it._facing) {
          if (it._turnTime > 0) it._turnTime = 0;   // đổi hướng lại giữa chừng → huỷ animation lật (tránh vẽ sai hướng)
          else if (state.opts && state.opts.turnAnim && it._onGround && tn && tn.frames.length) {
            it._turnFrom = it._facing; it._turnTime = tn.frames.length / Math.max(1, tn.fps || 8);
          }
        }
        it._facing = nf;
      }
      it._vx = moveX * BASE_SPEED * it.speed * speedMult;
      it._flyY = moveY * BASE_SPEED * it.speed * speedMult;
    } else if (it.control === 'bot') {
      if (frozen) { it._vx = 0; it._flyY = 0; } else updateBotAI(state, it, dt);
    } else { it._vx = 0; it._flyY = 0; }

    if (it._customAnim && it._customAnim.lock) it._vx = 0;   // animation tuỳ chỉnh khoá di chuyển
    if (it._kx) { it._vx += it._kx; it._kx *= Math.pow(0.9, dt * 60); if (Math.abs(it._kx) < 0.05) it._kx = 0; }   // lực hất ngang (giảm dần)
    if (it._ky) { it._flyY = (it._flyY || 0) + it._ky; it._ky *= Math.pow(0.9, dt * 60); if (Math.abs(it._ky) < 0.05) it._ky = 0; }
    const wasOnGround = it._onGround;
    if (flying) it._vy = (it._customAnim && it._customAnim.lock) ? 0 : (it._flyY || 0);
    else if (gravMult > 0) it._vy += BASE_GRAVITY * gravMult * dt * 60;
    else { it._vy *= 0.85; if (Math.abs(it._vy) < 0.02) it._vy = 0; }
    if (!isFinite(it._vx)) it._vx = 0;
    if (!isFinite(it._vy)) it._vy = 0;
    it._vy = clamp(it._vy, -30, 25);
    it._dpGround = false;
    depenetrate(state, it);   // hướng nhìn vừa đổi / frame khối đổi → thoát khỏi khối trước khi di chuyển
    // chia nhỏ bước di chuyển để không xuyên khối mỏng
    const steps = clamp(Math.ceil(Math.max(Math.abs(it._vx), Math.abs(it._vy)) * dt * 60 / 6), 1, 12);
    let grounded = false;
    for (let s = 0; s < steps; s++) {
      it.x += it._vx * dt * 60 / steps;
      resolveCollisions(state, it, 'x');
      it._onGround = false;
      it.y += it._vy * dt * 60 / steps;
      resolveCollisions(state, it, 'y');
      if (it._onGround) grounded = true;
    }
    it._onGround = grounded || !!it._dpGround;   // được khối xoay/di chuyển nâng lên cũng tính là đang đứng
    depenetrate(state, it);
    pushSprites(state, it);
    if (it._onGround === false && grounded) it._onGround = true;
    it.x = clamp(it.x, -5000, 5000);
    if (!isFinite(it.x) || !isFinite(it.y) || (it.y > VH + 500 && it.y > killY(state))) respawnItem(it);
    if (!wasOnGround && it._onGround) fireEvent(state, it, 'onLand');

    // Determine state
    let st = 'idle';
    if (it.hp <= 0) st = 'die';
    else if (it._customAnim && it.animations[it._customAnim.key] && it.animations[it._customAnim.key].frames.length) st = it._customAnim.key;
    else if (it._shootAnimTime > 0 && it.animations.shoot && it.animations.shoot.frames.length) st = 'shoot';
    else if (it._invuln > 0 && it.animations.hurt && it.animations.hurt.frames.length) st = 'hurt';
    else if (it._turnTime > 0 && it.animations.turn && it.animations.turn.frames.length) st = 'turn';
    else if (!it._onGround && !flying) st = 'jump';
    else if (Math.abs(it._vx) > 0.15 || (flying && Math.abs(it._vy) > 0.15)) st = 'run';

    if (it._prevState !== st) {
      it._animFrame = 0; it._animTime = 0;
      if (st === 'run' && it._prevState !== 'run') fireEvent(state, it, 'onRun');
      it._prevState = st;
    }
    it._state = st;

    // Idle time tracking
    if (st === 'idle') it._idleTime = (it._idleTime || 0) + dt;
    else it._idleTime = 0;

    // onHitBlock / onHitSprite — edge detection
    if (it.events && it.events.length) {
      const currentTouching = new Set();
      const myBoxes = getHitboxes(it);
      for (let j = 0; j < state.items.length; j++) {
        const o = state.items[j];
        if (o === it || o._dead) continue;
        const oBoxes = getHitboxes(o);
        if (!anyHitboxOverlap(myBoxes, oBoxes)) continue;
        currentTouching.add(o.id);
        if (!it._touchSet.has(o.id)) {
          fireEvent(state, it, o.kind === 'block' ? 'onHitBlock' : 'onHitSprite');
        }
      }
      it._touchSet = currentTouching;
    }

    stepAnimation(it, dt);
  }

  function updateBlock(it, dt) {
    if (it.isText && it._twT != null) it._twT += dt;
    if (it._customAnim && !it._customAnim.loop) {
      it._customAnim.t -= dt;
      if (it._customAnim.t <= 0) { it._customAnim = null; it._animFrame = 0; it._animTime = 0; }
    }
    const anim = it.animations && it.animations[it._customAnim ? it._customAnim.key : 'default'];
    if (!anim || !anim.frames || !anim.frames.length) return;
    const fps = anim.fps || 8;
    it._animTime = (it._animTime || 0) + dt;
    const frameDur = 1 / fps;
    while (it._animTime >= frameDur) {
      it._animTime -= frameDur;
      it._animFrame = (it._animFrame || 0) + 1;
      if (it._animFrame >= anim.frames.length) {
        if (anim.loop === false) { it._animFrame = anim.frames.length - 1; break; }
        it._animFrame = 0;
      }
    }
  }

  function updateProjectiles(state, dt) {
    const cam = state.camera || { x: VW / 2, y: VH / 2 };
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      if (p.useGravity) p.vy += BASE_GRAVITY * p.bulletGravity * dt * 60 * 0.5;
      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      p.life -= dt; p.t = (p.t || 0) + dt;
      if (p.life <= 0 || Math.abs(p.x - cam.x) > 1400 || Math.abs(p.y - cam.y) > 1400) {
        state.projectiles.splice(i, 1); continue;
      }
      const cw = p.cw || p.w, ch = p.ch || p.h;
      const pb = { x: p.x - cw / 2, y: p.y - ch / 2, w: cw, h: ch };
      let hit = false;
      for (let j = 0; j < state.items.length; j++) {
        const other = state.items[j];
        if (other.kind === 'block' && !other._dead) {
          const boxes = getHitboxes(other);
          for (let k = 0; k < boxes.length; k++) if (aabb(pb, boxes[k])) { hit = true; break; }
        } else if (other.kind === 'sprite' && other.id !== p.owner && !other._dead) {
          const boxes = getHitboxes(other);
          for (let k = 0; k < boxes.length; k++) {
            if (aabb(pb, boxes[k])) { damage(state, other, p.damage); hit = true; break; }
          }
        }
        if (hit) break;
      }
      if (hit) state.projectiles.splice(i, 1);
    }
  }

  function updateCamera(state, dt) {
    let target = null;
    for (let i = 0; i < state.items.length; i++) {
      const it = state.items[i];
      if (it.kind === 'sprite' && it.camera && !it._dead) { target = it; break; }
    }
    const tx = target ? target.x : VW / 2;
    const ty = target ? target.y : VH / 2;
    const k = (1 - Math.pow(0.001, dt)) * (state._camK || 1);
    if (state._camFollow !== false) {
      state.camera.x += (tx - state.camera.x) * Math.min(1, k * 1.6);
      state.camera.y += (ty - state.camera.y) * Math.min(1, k * 1.6);
    }
    const B = state._camBounds;   // giới hạn vùng nhìn của camera
    if (B) {
      const lx = B.x1 + VW / 2, hx = B.x2 - VW / 2, ly = B.y1 + VH / 2, hy = B.y2 - VH / 2;
      state.camera.x = lx > hx ? (B.x1 + B.x2) / 2 : clamp(state.camera.x, lx, hx);
      state.camera.y = ly > hy ? (B.y1 + B.y2) / 2 : clamp(state.camera.y, ly, hy);
    }
  }

  /* ---------- DRAW ---------- */
  function drawGrid(ctx, cx, cy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.045)'; ctx.lineWidth = 1;
    const sX = Math.floor((cx - VW/2) / 40) * 40;
    const eX = Math.ceil((cx + VW/2) / 40) * 40;
    const sY = Math.floor((cy - VH/2) / 40) * 40;
    const eY = Math.ceil((cy + VH/2) / 40) * 40;
    for (let x = sX; x <= eX; x += 40) { ctx.beginPath(); ctx.moveTo(x, sY); ctx.lineTo(x, eY); ctx.stroke(); }
    for (let y = sY; y <= eY; y += 40) { ctx.beginPath(); ctx.moveTo(sX, y); ctx.lineTo(eX, y); ctx.stroke(); }
    ctx.restore();
  }
  function drawSprite(ctx, it) {
    const flicker = it._invuln > 0 && Math.floor(it._invuln * 14) % 2 === 0;
    ctx.save();
    if (flicker) ctx.globalAlpha = 0.35;
    const img = currentFrameImage(it);
    const sc = it._scaleBuff ? it._scaleBuff.mult : 1;
    const dw = it.w * sc, dh = it.h * sc;
    if (img) {
      ctx.translate(it.x, it.y);
      ctx.scale(((it._state === 'turn' && it._turnFrom) ? it._turnFrom : it._facing) < 0 ? -1 : 1, 1);
      safeDraw(ctx, img, -dw / 2, -dh / 2, dw, dh);
    } else {
      ctx.fillStyle = it._dead ? '#5c2130' : (it.control === 'bot' ? '#ff5a6e' : '#7c5cff');
      ctx.fillRect(it.x - dw / 2, it.y - dh / 2, dw, dh);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText((it.name || '').slice(0, 9), it.x, it.y);
    }
    // Flash overlay
    if (it._flash) {
      const a = Math.min(1, it._flash.timeLeft / Math.max(0.001, it._flash.duration));
      ctx.globalAlpha = a;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = it._flash.color;
      ctx.fillRect(it.x - dw / 2, it.y - dh / 2, dw, dh);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
  const HPB_DEF = { x: null, y: null, w: 52, h: 6, auto: true, color: '#3ddc84', lost: '#2a1420', numPos: 'none', gap: 6, fontId: '', size: 12, numColor: '#ffffff', fmt: '{cur}/{max}' };
  function hpBarGeom(it) {   // hình chữ nhật thanh máu: trên đầu (mặc định) hoặc cố định tại 1 điểm trong thế giới
    const c = Object.assign({}, HPB_DEF, it.hpBar || {});
    if (it.hpMode === 'fixed') {
      const cx = c.x != null ? c.x : it.x, cy = c.y != null ? c.y : it.y - it.h / 2 - 40;
      return { x: cx - c.w / 2, y: cy - c.h / 2, w: c.w, h: c.h };
    }
    return { x: it.x - c.w / 2, y: it.y - it.h / 2 - 14, w: c.w, h: c.h };
  }
  function drawHPBar(ctx, it) {
    const c = Object.assign({}, HPB_DEF, it.hpBar || {}), g = hpBarGeom(it);
    const pct = Math.max(0, Math.min(1, it.hp / Math.max(1, it.maxHp)));
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(g.x - 2, g.y - 2, g.w + 4, g.h + 4);
    ctx.fillStyle = c.lost; ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.fillStyle = c.auto ? (pct > 0.5 ? '#3ddc84' : pct > 0.25 ? '#ffb86b' : '#ff5a6e') : c.color;
    ctx.fillRect(g.x, g.y, g.w * pct, g.h);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(g.x + 0.5, g.y + 0.5, g.w - 1, g.h - 1);
    if (c.numPos === 'center' || c.numPos === 'right' || c.numPos === 'left') {
      const txt = String(c.fmt == null ? '{cur}/{max}' : c.fmt).replace(/\{cur\}/g, String(Math.max(0, Math.ceil(it.hp))))
        .replace(/\{max\}/g, String(Math.round(it.maxHp))).replace(/\{pct\}/g, String(Math.round(pct * 100)));
      ctx.font = Math.max(4, +c.size || 12) + 'px ' + (c.fontId ? '"mnhr_' + c.fontId + '",' : '') + 'system-ui,sans-serif';
      ctx.textBaseline = 'middle';
      const cy = g.y + g.h / 2, gap = Math.max(0, +c.gap || 0);
      let x;
      if (c.numPos === 'center') { ctx.textAlign = 'center'; x = g.x + g.w / 2; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.strokeText(txt, x, cy); }
      else if (c.numPos === 'right') { ctx.textAlign = 'left'; x = g.x + g.w + 2 + gap; }
      else { ctx.textAlign = 'right'; x = g.x - 2 - gap; }
      ctx.fillStyle = c.numColor; ctx.fillText(txt, x, cy);
    }
    ctx.restore();
  }
  function fontCss(it) { const t = it.txt || {}; return Math.max(4, +t.size || 24) + 'px ' + (t.fontId ? '"mnhr_' + t.fontId + '",' : '') + 'system-ui,sans-serif'; }
  function wrapLines(str, lc) {   // ngắt dòng theo số chữ tối đa trong 1 dòng (ưu tiên ngắt ở dấu cách)
    const out = [];
    for (const para of String(str).split('\n')) {
      if (!(lc > 0)) { out.push(para); continue; }
      let cur = '';
      for (const word of para.split(' ')) {
        let w = word;
        while (w.length > lc) { if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, lc)); w = w.slice(lc); }
        if (!cur) cur = w; else if ((cur + ' ' + w).length <= lc) cur += ' ' + w; else { out.push(cur); cur = w; }
      }
      out.push(cur);
    }
    return out.length ? out : [''];
  }
  function textLayout(ctx, it) {
    const t = it.txt || {};
    const lines = wrapLines(t.content == null ? '' : t.content, Math.max(0, Math.round(+t.lineChars || 0)));
    ctx.save(); ctx.font = fontCss(it);
    const widths = lines.map(l => ctx.measureText(l).width);
    ctx.restore();
    const lh = Math.round(Math.max(4, +t.size || 24) * 1.25);
    let w = 1; for (const x of widths) if (x > w) w = x;
    return { lines, widths, lh, w, h: lh * lines.length };
  }
  function drawTextItem(ctx, it, cx, cy) {   // vẽ chữ, tâm tại (cx, cy); chạy chữ khi it._twT != null
    const t = it.txt || {}, L = textLayout(ctx, it);
    ctx.save();
    ctx.font = fontCss(it); ctx.fillStyle = t.color || '#ffffff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const left = cx - it.w / 2, top = cy - L.h / 2;
    let remain = (it._twT != null && +t.speed > 0) ? Math.floor(it._twT * t.speed) : Infinity;
    for (let i = 0; i < L.lines.length; i++) {
      const line = L.lines[i];
      const part = remain >= line.length ? line : line.slice(0, Math.max(0, remain));
      remain -= line.length;
      const x = t.align === 'left' ? left : t.align === 'right' ? left + it.w - L.widths[i] : cx - L.widths[i] / 2;
      if (part) ctx.fillText(part, x, top + L.lh * i + L.lh / 2);
      if (remain <= 0) break;
    }
    ctx.restore();
  }
  function drawBlock(ctx, it, editor) {
    if (it._hidden) return;
    const T = it._xf;
    if (!T) { drawBlockBase(ctx, it, editor); return; }
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, T.alpha));
    const pvx = it.x + (T.px || 0), pvy = it.y + (T.py || 0);
    ctx.translate(pvx + T.dx, pvy + T.dy); ctx.rotate(T.rot); ctx.scale(T.sx, T.sy); ctx.translate(-pvx, -pvy);
    drawBlockBase(ctx, it, editor);
    ctx.restore();
  }
  function drawBlockBase(ctx, it, editor) {
    if (it.isText) { drawTextItem(ctx, it, it.x, it.y); if (editor) drawBlockEditorOverlay(ctx, it); return; }
    const anim = it.animations && it.animations[it._customAnim ? it._customAnim.key : 'default'];
    if (anim && anim.frames && anim.frames.length) {
      const idx = (it._animFrame || 0) % anim.frames.length;
      const f = anim.frames[idx];
      if (f && f.img) {
        safeDraw(ctx, f.img, it.x - it.w/2, it.y - it.h/2, it.w, it.h);
        if (editor) drawBlockEditorOverlay(ctx, it);
        return;
      }
    }
    const hasTex = it.tex && (it.tex.all || it.tex.top || it.tex.bottom || it.tex.left || it.tex.right);
    if (hasTex) {
      ctx.save();
      ctx.beginPath(); ctx.rect(it.x - it.w/2, it.y - it.h/2, it.w, it.h); ctx.clip();
      if (it.tex.all && it.tex.all.img) {
        safeDraw(ctx, it.tex.all.img, it.x - it.w/2, it.y - it.h/2, it.w, it.h);
      } else {
        const x0 = it.x - it.w/2, y0 = it.y - it.h/2;
        const parts = [
          ['top', x0, y0, it.w, it.h/2],
          ['bottom', x0, y0 + it.h/2, it.w, it.h/2],
          ['left', x0, y0, it.w/2, it.h],
          ['right', x0 + it.w/2, y0, it.w/2, it.h]
        ];
        for (const [k, x, y, w, h] of parts) {
          const t = it.tex[k];
          if (t && t.img) safeDraw(ctx, t.img, x, y, w, h);
          else { ctx.fillStyle = 'rgba(40,46,60,.85)'; ctx.fillRect(x, y, w, h); }
        }
      }
      ctx.restore();
    } else if (editor) {
      ctx.save();
      ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5;
      ctx.strokeStyle = it.hazard ? 'rgba(255,90,110,.75)' : 'rgba(124,92,255,.55)';
      ctx.fillStyle = it.hazard ? 'rgba(255,90,110,.06)' : 'rgba(124,92,255,.06)';
      ctx.fillRect(it.x - it.w/2, it.y - it.h/2, it.w, it.h);
      ctx.strokeRect(it.x - it.w/2, it.y - it.h/2, it.w, it.h);
      ctx.restore();
    }
    if (editor) drawBlockEditorOverlay(ctx, it);
  }
  function drawBlockEditorOverlay(ctx, it) {
    ctx.save();
    ctx.strokeStyle = it.hazard ? 'rgba(255,90,110,.9)' : 'rgba(124,92,255,.75)';
    ctx.lineWidth = 1.5; ctx.setLineDash([]);
    ctx.strokeRect(it.x - it.w/2, it.y - it.h/2, it.w, it.h);
    ctx.restore();
  }
  function drawProjectile(ctx, p) {
    ctx.save();
    let img = null;
    if (p.anim) {
      const fr = p.anim.frames;
      let i = Math.floor((p.t || 0) * (p.anim.fps || 8));
      i = p.anim.loop === false ? Math.min(i, fr.length - 1) : i % fr.length;
      img = fr[i] && fr[i].img;
    }
    if (img) {
      ctx.translate(p.x, p.y);
      if (p.facing < 0) ctx.scale(-1, 1);
      if (p.ang) ctx.rotate(p.ang);
      safeDraw(ctx, img, -p.w / 2, -p.h / 2, p.w, p.h);
    } else {
      ctx.fillStyle = '#ffb86b';
      ctx.shadowColor = '#ffb86b'; ctx.shadowBlur = LOWFX ? 0 : 8;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.w / 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function drawParticle(ctx, p) {
    const a = Math.max(0, p.life / Math.max(0.001, p.totalLife));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function drawFloatingText(ctx, f) {
    const a = Math.max(0, f.life / Math.max(0.001, f.totalLife));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(f.text, f.x + 1, f.y + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function btnPath(ctx, b) {
    ctx.beginPath();
    if (b.shape === 'circle') ctx.ellipse(b.x, b.y, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
    else if (b.shape === 'rect') ctx.rect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
    else roundRect(ctx, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, Math.min(10, b.w / 2, b.h / 2));
  }
  function hitBtn(b, p, pad) {
    if (!b) return false;
    const hw = b.w / 2 + (pad || 0), hh = b.h / 2 + (pad || 0), dx = p.x - b.x, dy = p.y - b.y;
    if (b.shape === 'circle') return (dx * dx) / (hw * hw) + (dy * dy) / (hh * hh) <= 1;
    return Math.abs(dx) <= hw && Math.abs(dy) <= hh;
  }
  function btnImg(b, active) {   // chưa có ảnh của trạng thái này thì dùng ảnh còn lại
    const m = b.imgs; if (!m) return null;
    const e = active ? (m.down || m.up) : (m.up || m.down);
    return (e && e.img && e.img.naturalWidth > 0) ? e.img : null;
  }
  function drawBtnImg(ctx, b, im) {   // giữ tỉ lệ ảnh, vừa khung w×h của nút
    const k = Math.min(b.w / im.naturalWidth, b.h / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
    ctx.drawImage(im, b.x - w / 2, b.y - h / 2, w, h);
  }
  function drawBtn(ctx, b, active, label, fillOn, px) {
    if (!b || b.show === false) return;
    const im = btnImg(b, active);
    ctx.save();
    if (im) drawBtnImg(ctx, b, im);
    else {
      btnPath(ctx, b);
      ctx.fillStyle = active ? fillOn : 'rgba(255,255,255,.12)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#e6e9ef';
      ctx.font = 'bold ' + px + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, b.x, b.y + 1);
    }
    ctx.restore();
  }

  function drawUI(ctx, state) {
    const ui = state.ui || defaultUI();
    if (!state.playing) return;
    const L = ui.layout, K = state.keys || {};
    const main = (k) => { const b = L[k], d = UI_MAIN_DEF[k]; if (b) drawBtn(ctx, b, K[b.key], d.glyph, d.color + 'cc', 18); };
    if (ui.mode === 'joystick') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(L.joyBase.x, L.joyBase.y, L.joyBase.r, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 2; ctx.stroke();
      const jx = K['_joy_x'] || 0, jy = K['_joy_y'] || 0;
      const kx = L.joyBase.x + jx * (L.joyBase.r - L.joyKnob.r);
      const ky = L.joyBase.y + jy * (L.joyBase.r - L.joyKnob.r);
      ctx.beginPath();
      ctx.arc(kx, ky, L.joyKnob.r, 0, Math.PI*2);
      ctx.fillStyle = K['_joy_active'] ? 'rgba(124,92,255,.85)' : 'rgba(124,92,255,.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
      main('jump'); main('fire'); main('down');
    } else {
      main('left'); main('right'); main('fire'); main('jump'); main('down');
    }
    if (ui.buttons && ui.buttons.length) {
      for (const b of ui.buttons) drawBtn(ctx, b, K[b.key], b.label || b.key, 'rgba(124,92,255,.75)', 13);
    }
  }

  function hitUIButton(p, ui) {
    ui = ui || defaultUI();
    const L = ui.layout;
    const hit = (k) => { const b = L[k]; return (b && b.show !== false && hitBtn(b, p)) ? b.key : null; };
    let k;
    if (ui.mode === 'joystick') {
      if ((k = hit('jump'))) return k;
      if ((k = hit('down'))) return k;
      if ((k = hit('fire'))) return k;
      const dx = p.x - L.joyBase.x, dy = p.y - L.joyBase.y;
      if (dx*dx + dy*dy <= L.joyBase.r * L.joyBase.r) return '__joy__';
    } else {
      if ((k = hit('left'))) return k;
      if ((k = hit('right'))) return k;
      if ((k = hit('jump'))) return k;
      if ((k = hit('down'))) return k;
      if ((k = hit('fire'))) return k;
    }
    if (ui.buttons) {
      for (const b of ui.buttons) if (b.show !== false && hitBtn(b, p)) return b.key;
    }
    return null;
  }

  function mediaImg(m, t) {
    if (!m || !m.frames || !m.frames.length) return null;
    const n = m.frames.length; let i = Math.floor(Math.max(0, t) * (m.fps || 8));
    i = m.loop === false ? Math.min(i, n - 1) : i % n;
    const f = m.frames[i];
    return (f && f.img && f.img.naturalWidth > 0) ? f.img : null;
  }
  function drawScrBlock(ctx, o, t) {   // khối trên màn hình: animation ảnh + Animation Kỹ Thuật chạy từ lúc màn hình hiện
    if (o._live) { drawBlock(ctx, o, false); return; }   // đang chạy game: trạng thái (xf, frame, chạy chữ, ẩn/hiện...) do scrLogic cập nhật
    const an = o.animations && o.animations.default;
    if (an && an.frames && an.frames.length) { const n = an.frames.length, i = Math.floor(Math.max(0, t) * (an.fps || 8)); o._animFrame = an.loop === false ? Math.min(i, n - 1) : i % n; }
    if (o.isText) o._twT = (o.txt && +o.txt.speed > 0) ? Math.max(0, t) : null;
    o._xf = null;
    const ta = o.techAnim;
    if (ta && ta.enabled && ta.steps && ta.steps.length) {
      const sc = techSchedule(ta, o), T = Math.max(0.0001, sc.total), dl = (ta.trigger && ta.trigger.type === 'start') ? Math.max(0, +ta.trigger.delay || 0) : 0, e = t - dl;
      if (e >= 0) {
        const lp = loopOf(ta), cnt = Math.max(0, Math.round(ta.count || 0)); let tt;
        if (lp === 'none') tt = Math.min(e, T);
        else { const per = lp === 'pingpong' ? 2 * T : T, cyc = Math.floor(e / per); if (cnt > 0 && cyc >= cnt) tt = lp === 'pingpong' ? 0 : T; else { const u = e - cyc * per; tt = (lp === 'pingpong' && u > T) ? 2 * T - u : u; } }
        o._xf = evalTech(o, ta, tt, sc);
      }
    }
    drawBlock(ctx, o, false);
  }
  function drawScreen(ctx, scr, t, pressedId, dim) {   // nền (phủ kín, giữ tỉ lệ ảnh) + các vật thể / nút
    if (!scr) return;
    ctx.save();
    if (dim) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, VW, VH); }
    const bg = mediaImg(scr.bg, t);
    if (bg) {
      const k = Math.max(VW / bg.naturalWidth, VH / bg.naturalHeight), w = bg.naturalWidth * k, h = bg.naturalHeight * k;
      ctx.drawImage(bg, (VW - w) / 2, (VH - h) / 2, w, h);
    }
    for (const o of scr.objects || []) {
      if (o.type === 'button') {
        const pressed = pressedId === o.id, m = pressed ? (o.imgs.down || o.imgs.up) : (o.imgs.up || o.imgs.down), im = mediaImg(m, t);
        const lbl = () => {
          ctx.fillStyle = o.color || '#ffffff';
          ctx.font = 'bold ' + (o.size || 18) + 'px ' + (o.fontId ? '"mnhr_' + o.fontId + '",' : '') + 'system-ui,sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(o.label || '', o.x, o.y + 1);
        };
        if (im) { drawBtnImg(ctx, o, im); if (o.labelOnImg && o.label) lbl(); }
        else {
          btnPath(ctx, o);
          ctx.fillStyle = pressed ? 'rgba(124,92,255,.85)' : 'rgba(255,255,255,.16)'; ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
          lbl();
        }
      } else if (o.type === 'block') {
        drawScrBlock(ctx, o, t);
      } else {
        const im = mediaImg(o.media, t);
        if (im) drawBtnImg(ctx, o, im);
      }
    }
    ctx.restore();
  }
  function screenOn(state) { return state.screen === 'menu' || state.screen === 'over'; }
  function worldRuns(state) { return !screenOn(state); }
  function initialScreen(ui, skipMenu) { return (!skipMenu && ui && ui.screens && ui.screens.menu.enabled) ? 'menu' : 'play'; }
  /* ----- khối trên màn hình Menu / Game Over chạy cùng bộ máy với khối trong game (kích hoạt, hành động, tín hiệu, đổi thuộc tính, animation tuỳ chỉnh...) ----- */
  const SCR_P = ['x', 'y', 'w', 'h', 'solid', 'hazard', 'hazardDmg'];
  function scrBlocks(scr) { return ((scr && scr.objects) || []).filter(o => o.type === 'block'); }
  function scrRestore(b) { if (b._p0) for (const k of SCR_P) b[k] = b._p0[k]; }
  function scrClear(b) { b._ta = null; b._xf = null; b._hidden = false; b._customAnim = null; b._animFrame = 0; b._animTime = 0; b._tap = false; b._live = false; b._twT = null; }
  function scrEnter(state, k) {
    const bl = scrBlocks(state.ui.screens[k]);
    for (const b of bl) {
      if (!b._p0) { b._p0 = {}; for (const q of SCR_P) b._p0[q] = b[q]; }
      scrRestore(b); scrClear(b); b._live = true;
      if (b.isText && b.txt && +b.txt.speed > 0) b._twT = 0;
    }
    state._scrTw = []; state._scrK = k;
  }
  function scrLeave(state) {
    const k = state._scrK; state._scrK = null;
    if (k && state.ui && state.ui.screens && state.ui.screens[k]) for (const b of scrBlocks(state.ui.screens[k])) { b._live = false; b._xf = null; b._tap = false; }
  }
  function scrDone(state) {   // hết phiên chơi: trả khối trên màn hình về đúng lúc thiết kế
    const S = state.ui && state.ui.screens; state._scrK = null; state._scrTw = [];
    if (!S) return;
    for (const k of ['menu', 'over']) for (const b of scrBlocks(S[k])) { scrRestore(b); scrClear(b); delete b._p0; if (b.isText) b._twT = null; }
  }
  function scrLogic(state, raw) {
    const k = screenOn(state) ? state.screen : null;
    if (state._scrK && state._scrK !== k) scrLeave(state);
    if (!k) return;
    if (state._scrK !== k) scrEnter(state, k);
    const bl = scrBlocks(state.ui.screens[k]), dt = Math.min(0.05, Math.max(0, raw || 0));
    const real = state.items, realTw = state._propTweens;
    state.items = bl; state._propTweens = state._scrTw; state._inScr = true;   // bộ máy chỉ thấy các khối của màn hình này; thế giới game đứng yên
    try { updateTechAnims(state, dt); for (const b of bl) updateBlock(b, dt); updateShake(state, dt); }
    finally { state._scrTw = state._propTweens; state.items = real; state._propTweens = realTw; state._inScr = false; }
  }
  function scrShake(ctx, state) {
    const sh = state.shakeScreen;
    if (sh && sh.timeLeft > 0) { const k = sh.timeLeft / Math.max(0.001, sh.duration); ctx.translate((Math.random() - 0.5) * 2 * sh.intensity * k, (Math.random() - 0.5) * 2 * sh.intensity * k); }
  }
  function updateScreens(state, raw) {   // đồng hồ màn hình + chuyển sang Game Over khi NV chính chết
    const S = state.ui && state.ui.screens; if (!S || state.watch) return;
    state._scrT = (state._scrT || 0) + raw;
    if (state.screen === 'play' && S.over.enabled) {
      let dead = false;
      for (const it of state.items) if (it.kind === 'sprite' && it.control === 'player' && it._dead) { dead = true; break; }
      if (dead) {
        state._overT = (state._overT || 0) + raw;
        if (state._overT >= (S.over.delay != null ? S.over.delay : 1)) { state.screen = 'over'; state._scrT = 0; state._scrDown = null; }
      } else state._overT = 0;
    }
    scrLogic(state, raw);
    if (!state._mute) screenMusicTick(state);
  }
  function screenMusicTick(state) {   // phát nhạc của màn hình đang hiện, dừng (fade out) khi rời màn hình
    const S = state.ui.screens, M = state._sm || (state._sm = { cur: null, c: {} });
    const want = state.screen === 'menu' ? 'menu' : state.screen === 'over' ? 'over' : null;
    if (want !== M.cur) {
      if (M.cur && M.c[M.cur]) M.c[M.cur].trigger('start');   // nhạc màn hình có stopMode 'onPlay' → fade out rồi dừng
      M.cur = want;
      if (want && S[want].enabled && S[want].music && S[want].music.length) {
        if (M.c[want]) M.c[want].stopAll();
        M.c[want] = createBGM(S[want].music.map(t => Object.assign({}, t, { startOn: 'screen', delay: 0, stopMode: 'onPlay' })));
        M.c[want].trigger('screen');
      }
    }
    for (const k in M.c) M.c[k].update();
  }
  function unlockScreenMusic(state) { const M = state._sm; if (M) for (const k in M.c) M.c[k].unlock(); }
  function stopScreenMusic(state) { const M = state._sm; if (M) for (const k in M.c) M.c[k].stopAll(); state._sm = null; }
  function screenPointer(state, kind, p) {   // 'down' / 'up' → trả về hành động cần máy chủ làm ('restart' | 'menu') hoặc 'start'
    const scr = state.screen === 'menu' ? state.ui.screens.menu : (state.screen === 'over' ? state.ui.screens.over : null);
    if (!scr) return null;
    const hit = () => { for (let i = scr.objects.length - 1; i >= 0; i--) { const o = scr.objects[i]; if (o.type === 'button' && hitBtn(o, p)) return o; } return null; };
    if (kind === 'down') {
      for (let i = scr.objects.length - 1; i >= 0; i--) {   // bấm vào khối (trên cùng) → kích hoạt "Khi bấm vào khối"
        const o = scr.objects[i]; if (o.type !== 'block' || !o._live || o._hidden) continue;
        const bb = getBounds(o); if (p.x >= bb.x && p.x <= bb.x + bb.w && p.y >= bb.y && p.y <= bb.y + bb.h) { o._tap = true; break; }
      }
      const o = hit(); state._scrDown = o ? o.id : null; return null;
    }
    const id = state._scrDown; state._scrDown = null;
    if (!id) return null;
    const o = hit(); if (!o || o.id !== id) return null;
    let act = o.action;
    if (state.screen === 'menu') act = 'start'; else if (act === 'start') act = 'restart';
    if (act === 'start') { state.screen = 'play'; state._scrT = 0; state._overT = 0; if (state.bgmCtl) state.bgmCtl.trigger('start'); }
    return act;
  }

  function render(ctx, state, opts) {
    LOWFX = !!(state.opts && state.opts.lowFx);
    opts = opts || {};
    const editor = !!opts.editor;
    const cam = (editor && state.editCam) ? state.editCam : (state.camera || { x: VW/2, y: VH/2 });

    ctx.clearRect(0, 0, VW, VH);
    ctx.fillStyle = '#0e1116';
    ctx.fillRect(0, 0, VW, VH);
    if (!editor && state.screen === 'menu' && state.ui && state.ui.screens) { ctx.save(); scrShake(ctx, state); drawScreen(ctx, state.ui.screens.menu, state._scrT || 0, state._scrDown, false); ctx.restore(); return; }

    // Screen shake
    ctx.save();
    const shake = state.shakeScreen;
    if (!editor && shake && shake.timeLeft > 0) {
      const k = shake.timeLeft / Math.max(0.001, shake.duration);
      const dx = (Math.random() - 0.5) * 2 * shake.intensity * k;
      const dy = (Math.random() - 0.5) * 2 * shake.intensity * k;
      ctx.translate(dx, dy);
    }
    const fx = (!editor && (state._camFxR || state._camFx)) || null;
    if (fx) {
      if (fx.shake > 0) ctx.translate((Math.random() - 0.5) * 2 * fx.shake, (Math.random() - 0.5) * 2 * fx.shake);
      ctx.translate(VW / 2, VH / 2);
      if (fx.rot) ctx.rotate(fx.rot * Math.PI / 180);
      if (fx.zoom !== 1) ctx.scale(fx.zoom, fx.zoom);
      ctx.translate(-(fx.abs ? fx.ax : cam.x + fx.dx), -(fx.abs ? fx.ay : cam.y + fx.dy));
    } else ctx.translate(VW/2 - cam.x, VH/2 - cam.y);
    if (editor) drawGrid(ctx, cam.x, cam.y);

    for (const it of state.items) {   // thứ tự trong danh sách thẻ = thứ tự vẽ (cuối cùng nằm trên cùng), mọi loại đều đè lên nhau được
      if (it.kind === 'block') { if (!it._dead) drawBlock(ctx, it, editor); }
      else if (it.kind === 'sprite' && !state.watch) {
        drawSprite(ctx, it);
        if ((it.hpMode === 'bar' || it.hpMode === 'fixed') && !it._dead) drawHPBar(ctx, it);
      }
    }
    for (const p of state.projectiles) drawProjectile(ctx, p);
    if (!editor && state.particles) for (const p of state.particles) drawParticle(ctx, p);
    if (!editor && state.floatingTexts) for (const f of state.floatingTexts) drawFloatingText(ctx, f);

    if (editor && state.selectedId) {
      const sel = state.items.find(i => i.id === state.selectedId);
      if (sel) {
        const b = getBounds(sel);
        ctx.save();
        ctx.strokeStyle = '#7c5cff'; ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
        if (sel.hitboxes && sel.hitboxes.length) {
          const boxes = getHitboxes(sel);
          ctx.strokeStyle = 'rgba(61,220,132,.95)';
          ctx.fillStyle = 'rgba(61,220,132,.12)';
          ctx.setLineDash([]); ctx.lineWidth = 1.5;
          for (const hb of boxes) {
            ctx.fillRect(hb.x, hb.y, hb.w, hb.h);
            ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
          }
        } else if (sel.kind === 'sprite') {
          ctx.strokeStyle = 'rgba(61,220,132,.95)';
          ctx.setLineDash([]); ctx.lineWidth = 1.5;
          ctx.strokeRect(b.x, b.y, b.w, b.h);
        }
        if (sel.kind === 'sprite' && sel.hpMode === 'fixed') {
          const hg = hpBarGeom(sel);
          ctx.strokeStyle = 'rgba(255,200,80,.9)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
          ctx.strokeRect(hg.x - 6, hg.y - 6, hg.w + 12, hg.h + 12); ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(255,200,80,.9)'; ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
          ctx.fillText('HP (kéo để dời)', hg.x + hg.w / 2, hg.y - 8);
        }
        if (sel.kind === 'sprite' && sel.camera) {
          ctx.fillStyle = 'rgba(255,200,80,.9)';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('CAM', sel.x, sel.y - sel.h/2 - 24);
        }
        if (sel.kind === 'sprite' && sel.control === 'bot') {
          const r = sel.botRange != null ? sel.botRange : 150;
          ctx.strokeStyle = 'rgba(255,90,110,.4)';
          ctx.setLineDash([4, 6]);
          ctx.beginPath(); ctx.arc(sel.x, sel.y, r, 0, Math.PI*2); ctx.stroke();
        }
        if (sel.kind === 'sprite' && sel.shoot && sel.shoot.enabled) {
          ctx.fillStyle = '#ffb86b';
          ctx.beginPath();
          ctx.arc(sel.x + (sel.shoot.offsetX||0), sel.y + (sel.shoot.offsetY||0), 4, 0, Math.PI*2);
          ctx.fill();
        }
        if (sel.kind === 'sprite' && sel.events && sel.events.length) {
          // small badge to indicate events
          ctx.fillStyle = 'rgba(255,184,107,.9)';
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('EV ' + sel.events.length, sel.x, sel.y - sel.h/2 - 40);
        }
        ctx.restore();
      }
    }
    ctx.restore();

    if (fx) {
      if (fx.letter > 0) { const hb = Math.round(VH * fx.letter); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, hb); ctx.fillRect(0, VH - hb, VW, hb); }
      if (fx.fade > 0) { ctx.save(); ctx.globalAlpha = fx.fade; ctx.fillStyle = fx.fadeColor || '#000'; ctx.fillRect(0, 0, VW, VH); ctx.restore(); }
    }
    if (!editor && state.screen === 'over' && state.ui && state.ui.screens) { ctx.save(); scrShake(ctx, state); drawScreen(ctx, state.ui.screens.over, state._scrT || 0, state._scrDown, true); ctx.restore(); return; }
    if (!editor || opts.forceUIDraw) drawUI(ctx, state);
  }

  return {
    get VW() { return VW; }, get VH() { return VH; }, viewDims, setView,
    BASE_SPEED, BASE_JUMP, BASE_GRAVITY,
    getProp, PROP_DEFS, evalCam, updateCamAnim, stepEff, loopOf,
    defaultUI, normalizeUI, defaultScreens, screenFrames, unlockScreenMusic, stopScreenMusic, drawScreen, screenOn, worldRuns, initialScreen, updateScreens, screenPointer, scrDone, UI_MAIN, UI_MAIN_DEF, btnPath, hitBtn, btnImg, drawBtnImg,
    getBounds, getHitboxes, aabb, damage,
    resolveCollisions, updateItem, updateBlock,
    updateProjectiles, updateCamera,
    updateParticles, updateFloatingTexts, updateShake,
    render, drawUI, hitUIButton, spawnBullet, tryShoot,
    fireEvent, executeAction, frameOf, initVars, bodyBoxes, respawnItem, AI_DEF, clampAI, createBGM, updateBGM, runFixed, ffRun, drawFF, snapshotPrev, renderInterp, drawFps, FIXED_DT, updateTechAnims, evalTech, techSchedule, hpBarGeom, textLayout, drawTextItem, wrapLines, startTech, blockBoxes, satMTV, makeRotBox, axisPush, easeFn
  };
}

/* ============================================================
   STORAGE: OPFS -> IndexedDB -> localStorage   +   PROJECTS
   ============================================================ */
const Store = (function () {
  let impl = null;
  function opfs() {
    let dir = null;
    const D = async () => dir || (dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('mnhr-projects', { create: true }));
    return {
      name: 'OPFS',
      get: async (k) => {
        const d = await D();
        try { return await (await (await d.getFileHandle(k)).getFile()).text(); }
        catch (e) { if (e && e.name === 'NotFoundError') return null; throw e; }
      },
      set: async (k, s) => {
        const fh = await (await D()).getFileHandle(k, { create: true });
        const w = await fh.createWritable();
        try { await w.write(s); await w.close(); }
        catch (e) { try { await w.abort(); } catch (_) {} throw e; }
        if ((await fh.getFile()).size !== new Blob([s]).size) throw new Error('Ghi thiếu dữ liệu');
      },
      del: async (k) => { try { await (await D()).removeEntry(k); } catch (e) { if (!e || e.name !== 'NotFoundError') throw e; } }
    };
  }
  function idb() {
    let P = null;
    const open = () => P || (P = new Promise((res, rej) => {
      const r = indexedDB.open('mnhr', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
      const t = db.transaction('kv', mode), q = fn(t.objectStore('kv'));
      t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error);
    }));
    return {
      name: 'IndexedDB',
      get: async (k) => { const v = await run('readonly', s => s.get(k)); return v == null ? null : v; },
      set: (k, s) => run('readwrite', st => st.put(s, k)),
      del: (k) => run('readwrite', s => s.delete(k))
    };
  }
  function ls() {
    return {
      name: 'localStorage',
      get: async (k) => localStorage.getItem('mnhr:' + k),
      set: async (k, s) => { localStorage.setItem('mnhr:' + k, s); },
      del: async (k) => { localStorage.removeItem('mnhr:' + k); }
    };
  }
  async function init() {
    const cands = [];
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.getDirectory) cands.push(opfs);
    if (typeof indexedDB !== 'undefined') cands.push(idb);
    cands.push(ls);
    for (const mk of cands) {
      try {
        const b = mk();
        await b.set('__probe', 'ok');
        if ((await b.get('__probe')) !== 'ok') throw new Error('probe');
        await b.del('__probe');
        impl = b; break;
      } catch (e) { console.warn('storage backend failed:', e); }
    }
    if (!impl) impl = ls();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (_) {}
    return impl.name;
  }
  return { init, name: () => impl ? impl.name : '?', get: k => impl.get(k), set: (k, s) => impl.set(k, s), del: k => impl.del(k) };
})();

const Projects = (function () {
  const LEGACY = 'mnhr_projects_v2';
  let idx = { projects: [], currentId: null };
  const pkey = id => 'p_' + id + '.json';
  const saveIndex = () => Store.set('index.json', JSON.stringify(idx));
  function emptyScene() {
    const VW = 640, VH = 360;
    return {
      vw: VW, vh: VH,
      items: [{
        kind: 'block', id: 'ground', name: 'Mặt đất',
        x: VW/2, y: VH - 16, w: VW, h: 32,
        solid: true, hazard: false,
        tex: { all: null, top: null, bottom: null, left: null, right: null },
        hitboxes: [],
        animations: { default: { frames: [], fps: 8, loop: true } }
      }],
      ui: MiniRuntime().defaultUI()
    };
  }
  async function init() {
    const raw = await Store.get('index.json');
    if (raw) { try { idx = JSON.parse(raw); } catch (e) { idx = null; } }
    if (!idx || !Array.isArray(idx.projects)) idx = { projects: [], currentId: null };
    if (!raw) {
      try {
        const old = JSON.parse(localStorage.getItem(LEGACY) || 'null');
        if (old && old.projects && old.projects.length) {
          for (const p of old.projects) {
            const s = JSON.stringify(p.data || emptyScene());
            await Store.set(pkey(p.id), s);
            idx.projects.push({ id: p.id, name: p.name, updatedAt: p.updatedAt || Date.now(), size: s.length });
          }
          idx.currentId = old.currentId || idx.projects[0].id;
          await saveIndex();
        }
      } catch (e) { console.warn('legacy migrate fail', e); }
    }
  }
  return {
    init, empty: emptyScene,
    list: () => idx.projects,
    meta: (id) => idx.projects.find(p => p.id === id),
    currentId: () => idx.currentId,
    setCurrent: async (id) => { idx.currentId = id; try { await saveIndex(); } catch (e) {} },
    read: async (id) => { const raw = await Store.get(pkey(id)); return raw ? JSON.parse(raw) : null; },
    create: async (name, data) => {
      const id = 'p' + Date.now() + Math.random().toString(36).slice(2, 6);
      const s = JSON.stringify(data || emptyScene());
      await Store.set(pkey(id), s);
      const m = { id, name: name || 'Dự án mới', updatedAt: Date.now(), size: s.length };
      idx.projects.unshift(m); idx.currentId = id;
      await saveIndex();
      return m;
    },
    save: async (id, data) => {
      const m = idx.projects.find(x => x.id === id);
      if (!m) throw new Error('Không tìm thấy dự án');
      const s = JSON.stringify(data);
      await Store.set(pkey(id), s);
      m.updatedAt = Date.now(); m.size = s.length;
      await saveIndex();
      return s.length;
    },
    remove: async (id) => {
      idx.projects = idx.projects.filter(p => p.id !== id);
      if (idx.currentId === id) idx.currentId = idx.projects[0] ? idx.projects[0].id : null;
      await saveIndex();
      try { await Store.del(pkey(id)); } catch (e) {}
    }
  };
})();

/* ============================================================
   EDITOR
   ============================================================ */
const RT = MiniRuntime();
let VW = RT.VW, VH = RT.VH;
const uid = () => 'x' + Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

let canvas, ctx, imgCache;
let saveTimer = null;

const State = {
  items: [], selectedId: null, playing: false,
  keys: {}, time: 0,
  drag: null, panMode: false, panStart: null,
  pointerToBtn: new Map(),
  joystick: { active: false, pointerId: null },
  camera: { x: VW/2, y: VH/2 },
  editCam: { x: VW/2, y: VH/2 },
  projectiles: [],
  particles: [],
  floatingTexts: [],
  shakeScreen: { intensity: 0, timeLeft: 0, duration: 0.001 },
  currentProjectId: null,
  aspect: { w: 16, h: 9 },
  tab: 'scene',
  ui: RT.defaultUI(),
  camAnim: null,
  uiSelected: null, uiDrag: null, uiScreen: 'hud', screen: null,
  fullscreen: false, dirty: false,
  varDefs: [], vars: {}, fonts: [],
  res: { scale: 1, pixel: false },
  opts: { turnAnim: true, fixedStep: true, lowFx: false, showFps: false }, music: { tracks: [] }, bgmCtl: null
};

function safeParse(text) {   // JSON.parse bỏ khoá "__proto__" (chặn dữ liệu độc trong file nhập)
  return JSON.parse(text, (k, v) => k === '__proto__' ? undefined : v);
}
function toast(msg, kind, ms) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show ' + (kind || '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.className = ''; }, ms || 2200);
}

/* ============================================================
   FILE PICKING
   ============================================================ */
function pickFiles(opts) {
  opts = opts || {};
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = opts.accept || 'image/*';
    input.multiple = !!opts.multiple || !!opts.directory;
    if (opts.directory) input.webkitdirectory = true;
    input.style.cssText = 'position:fixed;left:-10000px;top:0;';
    document.body.appendChild(input);
    let settled = false;
    const finish = (files) => {
      if (settled) return;
      settled = true;
      try { document.body.removeChild(input); } catch (_) {}
      resolve(files || []);
    };
    input.addEventListener('change', () => finish(Array.from(input.files || [])));
    input.addEventListener('cancel', () => finish([]));
    const onFocus = () => {   // trình duyệt cũ không có sự kiện 'cancel': chờ lâu (file nặng, điện thoại chép file chậm) rồi mới coi là huỷ
      window.removeEventListener('focus', onFocus);
      let waited = 0;
      const poll = setInterval(() => {
        if (settled) { clearInterval(poll); return; }
        waited += 500;
        if (input.files && input.files.length) { clearInterval(poll); finish(Array.from(input.files)); }
        else if (waited >= 120000) { clearInterval(poll); finish([]); }
      }, 500);
    };
    window.addEventListener('focus', onFocus);
    input.click();
  });
}
function readAsDataURL(file) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => resolve(null);
    r.readAsDataURL(file);
  });
}
function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = document.createElement('img');
    img.style.cssText = 'position:absolute;width:1px;height:1px;';
    imgCache.appendChild(img);
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/* ============================================================
   IMPORT HELPERS
   ============================================================ */
function findOwner(id) {   // khối thường hoặc khối đặt trên màn hình Menu / Game Over
  const it = State.items.find(i => i.id === id); if (it) return it;
  for (const k of ['menu', 'over']) { const o = State.ui && State.ui.screens && State.ui.screens[k].objects.find(x => x.type === 'block' && x.id === id); if (o) return o; }
  return null;
}
async function importBlockTexture(item, key) {
  const files = await pickFiles({ accept: 'image/*' });
  if (!files.length) return;
  const url = await readAsDataURL(files[0]);
  const img = await loadImage(url);
  if (!img) { toast('Không tải được ảnh', 'err'); return; }
  item.tex[key] = { url, img };
  renderInspector(); renderLayers(); scheduleSave();
  toast('Đã import texture', 'ok');
}
async function importAnimFrames(ctx2) {
  const files = await pickFiles({ accept: 'image/*' });
  if (!files.length) return;
  const item = findOwner(ctx2.itemId);
  if (!item) { toast('Không tìm thấy item', 'err'); return; }
  const anim = item.animations[ctx2.key];
  if (!anim) { toast('Animation không tồn tại', 'err'); return; }
  const url = await readAsDataURL(files[0]);
  if (!url) { toast('Không đọc được file', 'err'); return; }
  const img = await loadImage(url);
  if (!img) { toast('Không tải được ảnh', 'err'); return; }
  anim.frames.push({ url, img });
  renderAnimFrames(); renderInspector(); renderLayers(); scheduleSave();
  toast('Đã thêm 1 frame', 'ok');
}
const IMG_RE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
async function unzipImages(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Không phải file ZIP hợp lệ');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [], dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (!IMG_RE.test(name) || name.split('/').some(sg => sg.startsWith('.') || sg === '__MACOSX')) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    let data = buf.subarray(start, start + csize);
    if (method === 8) {
      if (typeof DecompressionStream === 'undefined') throw new Error('Trình duyệt không giải nén được ZIP này — hãy dùng thư mục hoặc nén kiểu Store');
      data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    } else if (method !== 0) continue;
    const ext = name.split('.').pop().toLowerCase();
    out.push({ name, blob: new Blob([data], { type: (ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : 'image/' + ext }) });
  }
  return out;
}
async function importAnimBulk(kind) {
  if (!animCtx) return;
  const item = findOwner(animCtx.itemId);
  const anim = item && item.animations[animCtx.key];
  if (!anim) { toast('Animation không tồn tại', 'err'); return; }
  let files = [];
  try {
    if (kind === 'zip') {
      const f = await pickFiles({ accept: '.zip,application/zip,application/x-zip-compressed,*/*' });
      if (!f.length) return;
      toast('Đang giải nén…', 'ok', 1500);
      files = await unzipImages(f[0]);
    } else {
      const f = await pickFiles({ accept: 'image/*', directory: true });
      files = f.filter(x => IMG_RE.test(x.name) || (x.type || '').indexOf('image/') === 0).map(x => ({ name: x.webkitRelativePath || x.name, blob: x }));
    }
  } catch (e) { toast('Import thất bại: ' + ((e && e.message) || e), 'err', 5000); return; }
  if (!files.length) { toast('Không tìm thấy ảnh nào', 'err'); return; }
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  let n = 0;
  for (const f of files) {
    const url = await readAsDataURL(f.blob);
    const img = url ? await loadImage(url) : null;
    if (!img) continue;
    anim.frames.push({ url, img }); n++;
  }
  renderAnimFrames(); renderInspector(); renderLayers(); scheduleSave();
  toast('Đã thêm ' + n + '/' + files.length + ' frame (theo thứ tự tên file)', 'ok', 3500);
}
let sheetCtx = { file: null, url: null, img: null };
async function importSpritesheetFile() {
  const files = await pickFiles({ accept: 'image/*' });
  if (!files.length) return;
  const url = await readAsDataURL(files[0]);
  const img = await loadImage(url);
  if (!img) { toast('Không tải được ảnh', 'err'); return; }
  sheetCtx = { file: files[0], url, img };
  document.getElementById('sheetPanel').style.display = 'block';
  const preview = document.getElementById('sheetPreview');
  preview.innerHTML = '';
  const pi = document.createElement('img');
  pi.src = url;
  preview.appendChild(pi);
  document.getElementById('sheetW').value = img.naturalWidth;
  document.getElementById('sheetH').value = img.naturalHeight;
  document.getElementById('sheetX').value = 0;
  document.getElementById('sheetY').value = 0;
  document.getElementById('sheetPad').value = 0;
  document.getElementById('sheetMax').value = 0;
}
async function doSliceSheet() {
  if (!sheetCtx.img || !animCtx) { toast('Chưa chọn ảnh', 'err'); return; }
  const fw = Math.max(1, parseInt(document.getElementById('sheetW').value, 10) || 64);
  const fh = Math.max(1, parseInt(document.getElementById('sheetH').value, 10) || 64);
  const ox = parseInt(document.getElementById('sheetX').value, 10) || 0;
  const oy = parseInt(document.getElementById('sheetY').value, 10) || 0;
  const pad = parseInt(document.getElementById('sheetPad').value, 10) || 0;
  const maxFrames = parseInt(document.getElementById('sheetMax').value, 10) || 0;
  const item = findOwner(animCtx.itemId);
  if (!item) return;
  const anim = item.animations[animCtx.key];
  if (!anim) return;
  const img = sheetCtx.img;
  const cols = Math.floor((img.naturalWidth  - ox + pad) / (fw + pad));
  const rows = Math.floor((img.naturalHeight - oy + pad) / (fh + pad));
  let made = 0;
  outer:
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (maxFrames > 0 && made >= maxFrames) break outer;
      const sx = ox + x * (fw + pad);
      const sy = oy + y * (fh + pad);
      const c = document.createElement('canvas');
      c.width = fw; c.height = fh;
      c.getContext('2d').drawImage(img, sx, sy, fw, fh, 0, 0, fw, fh);
      const furl = c.toDataURL('image/png');
      const fimg = await loadImage(furl);
      if (fimg) { anim.frames.push({ url: furl, img: fimg }); made++; }
    }
  }
  renderAnimFrames(); renderInspector(); renderLayers(); scheduleSave();
  toast('Đã cắt ' + made + ' frames', 'ok');
  document.getElementById('sheetPanel').style.display = 'none';
  sheetCtx = { file: null, url: null, img: null };
}

/* ============================================================
   HITBOX EDITOR
   ============================================================ */
const hitboxState = {
  itemId: null, W: 0, H: 0, img: null,
  boxes: [], scale: 1, frameSets: new Map(),
  defBoxes: [], cur: null, item: null, targets: [],
  drawing: false, drawStart: null, drawPreview: null
};
let hitboxCanvas, hitboxCtx2;

function collectFrameObjs(item, pred) {   // pred(key) lọc theo tên animation (mặc định: lấy hết, kể cả animation tuỳ chỉnh của khối)
  const out = [], A = item.animations || {};
  const add = (k) => { const a = A[k]; if (a && a.frames && (!pred || pred(k))) for (const f of a.frames) out.push(f); };
  if (item.kind === 'sprite') { for (const k in A) if (k !== 'bullet') add(k); }
  else { add('default'); for (const k in A) if (k.indexOf('custom:') === 0) add(k); }
  return out;
}
function collectAllFrames(item, pred) {
  const imgs = collectFrameObjs(item, pred).map(f => f.img).filter(Boolean);
  if (item.kind === 'block' && item.tex) for (const k in item.tex) if (item.tex[k] && item.tex[k].img) imgs.push(item.tex[k].img);
  return imgs;
}

function openHitboxModal(item) {
  hitboxState.itemId = item.id;
  hitboxState.W = item.w;
  hitboxState.H = item.h;
  hitboxState.img = pickPreviewImage(item);
  hitboxState.frameSets = new Map();
  for (const f of collectFrameObjs(item)) {
    if (f.hitboxes && f.hitboxes.length) hitboxState.frameSets.set(f, f.hitboxes.map(h => ({
      x: h.ox + item.w/2 - h.w/2, y: h.oy + item.h/2 - h.h/2, w: h.w, h: h.h })));
  }
  hitboxState.drawing = false;
  hitboxState.drawStart = null;
  hitboxState.drawPreview = null;

  if (item.hitboxes && item.hitboxes.length) {
    hitboxState.boxes = item.hitboxes.map(h => ({
      x: h.ox + item.w/2 - h.w/2,
      y: h.oy + item.h/2 - h.h/2,
      w: h.w, h: h.h
    }));
  } else if (item.kind === 'sprite' && item.hb) {
    hitboxState.boxes = [{
      x: item.w/2 + item.hb.ox - item.hb.hw,
      y: item.h/2 + item.hb.oy - item.hb.hh,
      w: item.hb.hw * 2, h: item.hb.hh * 2
    }];
  } else {
    hitboxState.boxes = [{ x: 0, y: 0, w: item.w, h: item.h }];
  }

  hitboxState.defBoxes = hitboxState.boxes; hitboxState.cur = null; hitboxState.item = item;
  hbBuildBar(item);
  document.getElementById('hitboxTitle').textContent = 'Hitbox: ' + (item.name || '');
  document.getElementById('hitboxModal').classList.add('show');
  document.getElementById('hitboxAllFrames').checked = true;

  hitboxCanvas = document.getElementById('hitboxCanvas');
  hitboxCtx2 = hitboxCanvas.getContext('2d');

  const maxW = Math.min(640, window.innerWidth - 100);
  const maxH = Math.min(340, window.innerHeight - 340);
  const s = Math.max(1, Math.min(maxW / item.w, maxH / item.h, 12));
  hitboxState.scale = s;

  const cw = Math.max(1, Math.ceil(item.w)), ch = Math.max(1, Math.ceil(item.h));
  hitboxCanvas.width = cw;
  hitboxCanvas.height = ch;
  hitboxCanvas.style.width  = Math.round(cw * s) + 'px';
  hitboxCanvas.style.height = Math.round(ch * s) + 'px';
  hitboxCanvas.style.imageRendering = s >= 4 ? 'pixelated' : 'auto';

  redrawHitboxCanvas();
  renderHitboxList();
  updateHitboxInfo();
}

/* ---- Chọn mục tiêu đang sửa: Mặc định hoặc từng frame ---- */
function hbFrameLabels(item) {
  const out = [];
  const names = { idle: 'Đứng yên', run: 'Chạy', jump: 'Nhảy', hurt: 'Bị đánh', die: 'Chết', shoot: 'Bắn', turn: 'Lật' };
  const add = (key, a) => { if (a && a.frames) a.frames.forEach((f, i) => out.push({ f, label: (names[key] || (key.indexOf('custom:') === 0 ? key.slice(7) : key)) + ' #' + (i + 1) })); };
  if (item.kind === 'sprite') { for (const k in item.animations) if (k !== 'bullet') add(k, item.animations[k]); }
  else { add('default', item.animations && item.animations.default); for (const k in (item.animations || {})) if (k.indexOf('custom:') === 0) add(k, item.animations[k]); }
  return out;
}
function hbBuildBar(item) {
  let bar = document.getElementById('hbTargetBar');
  if (!bar) {
    const wrap = document.getElementById('hitboxWrap');
    bar = document.createElement('div'); bar.id = 'hbTargetBar';
    bar.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:12px;';
    wrap.parentNode.insertBefore(bar, wrap);
  }
  hitboxState.targets = hbFrameLabels(item);
  bar.innerHTML = '';
  const lb = document.createElement('span'); lb.textContent = 'Đang sửa:'; bar.appendChild(lb);
  const sel = document.createElement('select'); sel.id = 'hbTargetSel'; sel.style.maxWidth = '230px';
  sel.onchange = () => { const i = parseInt(sel.value, 10); hbSetTarget(i >= 0 ? hitboxState.targets[i].f : null); };
  bar.appendChild(sel);
  const rm = document.createElement('button'); rm.id = 'hbTargetRm'; rm.className = 'btn'; rm.textContent = 'Bỏ hitbox riêng';
  rm.onclick = () => { if (hitboxState.cur) { hitboxState.frameSets.delete(hitboxState.cur); hbSetTarget(hitboxState.cur); } };
  bar.appendChild(rm);
  const lb2 = document.createElement('span'); lb2.textContent = 'Cách Auto-Detect:'; lb2.style.marginLeft = '8px'; bar.appendChild(lb2);
  const ms = document.createElement('select'); ms.id = 'hbMethodSel';
  [['perframe', 'Mỗi frame riêng'], ['one', 'Một frame tự chọn (dùng chung)'], ['merge', 'Gộp tất cả frame thành 1']].forEach(kv => {
    const o = document.createElement('option'); o.value = kv[0]; o.textContent = kv[1]; ms.appendChild(o);
  });
  ms.value = 'perframe'; bar.appendChild(ms);
  const cks = Object.keys(item.animations || {}).filter(k => k.indexOf('custom:') === 0 && item.animations[k] && item.animations[k].frames && item.animations[k].frames.length);
  if (cks.length) {   // menu: Auto-Detect có tạo hitbox cho Animation tuỳ chỉnh không
    const lb3 = document.createElement('span'); lb3.textContent = 'Animation tùy chỉnh:'; lb3.style.marginLeft = '8px'; bar.appendChild(lb3);
    const cs = document.createElement('select'); cs.id = 'hbCustomSel';
    [['all', 'Tạo cho tất cả'], ['none', 'Không tạo'], ['pick', 'Tự chọn…']].forEach(kv => { const o = document.createElement('option'); o.value = kv[0]; o.textContent = kv[1]; cs.appendChild(o); });
    cs.value = 'all'; bar.appendChild(cs);
    const pk = document.createElement('div'); pk.id = 'hbCustomPick'; pk.style.cssText = 'display:none;flex-basis:100%;gap:10px;flex-wrap:wrap;';
    cks.forEach(k => { const l = document.createElement('label'); l.style.cssText = 'display:flex;align-items:center;gap:4px;cursor:pointer;'; const c = document.createElement('input'); c.type = 'checkbox'; c.value = k; c.checked = true; c.style.accentColor = '#c9a55e'; l.append(c, document.createTextNode(k.slice(7))); pk.appendChild(l); });
    cs.onchange = () => { pk.style.display = cs.value === 'pick' ? 'flex' : 'none'; };
    bar.appendChild(pk);
  }
  const cbx = document.getElementById('hitboxAllFrames');
  if (cbx && cbx.parentNode && cbx.parentNode.style) cbx.parentNode.style.display = 'none';   // thay bằng ô chọn 3 cách
  hbRefreshBar();
}
function hbRefreshBar() {
  const sel = document.getElementById('hbTargetSel'); if (!sel) return;
  sel.innerHTML = '';
  const o0 = document.createElement('option'); o0.value = '-1'; o0.textContent = 'Mặc định (frame chưa có hitbox riêng)'; sel.appendChild(o0);
  hitboxState.targets.forEach((t, i) => {
    const o = document.createElement('option'); o.value = String(i);
    o.textContent = t.label + (hitboxState.frameSets.has(t.f) ? '  ●' : ''); sel.appendChild(o);
  });
  sel.value = String(hitboxState.cur ? hitboxState.targets.findIndex(t => t.f === hitboxState.cur) : -1);
  const rm = document.getElementById('hbTargetRm');
  if (rm) rm.disabled = !(hitboxState.cur && hitboxState.frameSets.has(hitboxState.cur));
}
function hbSetTarget(f) {
  hitboxState.cur = f || null;
  hitboxState.drawing = false; hitboxState.drawPreview = null;
  const base = hitboxState.item ? pickPreviewImage(hitboxState.item) : null;
  if (!f) { hitboxState.boxes = hitboxState.defBoxes; hitboxState.img = base; }
  else {
    hitboxState.boxes = hitboxState.frameSets.has(f) ? hitboxState.frameSets.get(f) : hitboxState.defBoxes.map(b => Object.assign({}, b));
    hitboxState.img = f.img || base;
  }
  hbRefreshBar(); redrawHitboxCanvas(); renderHitboxList(); updateHitboxInfo();
}
function hbCommit() {   // ghi mảng đang sửa vào đúng mục tiêu (mặc định / frame)
  if (hitboxState.cur) hitboxState.frameSets.set(hitboxState.cur, hitboxState.boxes);
  else hitboxState.defBoxes = hitboxState.boxes;
  hbRefreshBar();
}
function hbReplace(arr) { hitboxState.boxes = arr; hbCommit(); }

function pickPreviewImage(item) {
  if (item.kind === 'sprite') {
    const anim = item.animations.idle;
    if (anim && anim.frames.length && anim.frames[0].img) return anim.frames[0].img;
    for (const k in item.animations) {
      const a = item.animations[k];
      if (a && a.frames.length && a.frames[0].img) return a.frames[0].img;
    }
  } else if (item.kind === 'block') {
    const anim = item.animations && item.animations.default;
    if (anim && anim.frames.length && anim.frames[0].img) return anim.frames[0].img;
    if (item.tex.all && item.tex.all.img) return item.tex.all.img;
    if (item.tex.top && item.tex.top.img) return item.tex.top.img;
  }
  return null;
}

function redrawHitboxCanvas() {
  if (!hitboxCtx2) return;
  const W = hitboxState.W, H = hitboxState.H;
  const c = hitboxCtx2;
  c.clearRect(0, 0, W, H);
  if (hitboxState.img) {
    c.drawImage(hitboxState.img, 0, 0, W, H);
  } else {
    c.fillStyle = '#262d3f'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#6d7f99';
    c.font = 'bold 12px system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('(không có ảnh)', W/2, H/2);
  }
  c.save();
  c.strokeStyle = 'rgba(255,255,255,.06)';
  c.lineWidth = 1;
  for (let x = 0; x <= W; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  for (let y = 0; y <= H; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  c.restore();
  c.save();
  for (const b of hitboxState.boxes) {
    c.fillStyle = 'rgba(61,220,132,.22)';
    c.fillRect(b.x, b.y, b.w, b.h);
    c.strokeStyle = '#3ddc84';
    c.lineWidth = 1.5;
    c.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
  }
  if (hitboxState.drawing && hitboxState.drawPreview) {
    const p = hitboxState.drawPreview;
    c.fillStyle = 'rgba(255,184,107,.25)';
    c.fillRect(p.x, p.y, p.w, p.h);
    c.strokeStyle = '#ffb86b';
    c.lineWidth = 1.5; c.setLineDash([4, 3]);
    c.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    c.setLineDash([]);
  }
  c.restore();
}

function renderHitboxList() {
  const el2 = document.getElementById('hitboxList');
  el2.innerHTML = '';
  if (!hitboxState.boxes.length) {
    el2.innerHTML = '<div style="padding:6px;color:#4f5f78;">Chưa có hitbox. Vẽ bằng cách kéo trên ảnh.</div>';
    return;
  }
  hitboxState.boxes.forEach((b, i) => {
    const r = document.createElement('div');
    r.className = 'hb-row';
    r.innerHTML = '<span>#' + (i+1) + '  (x:' + Math.round(b.x) + ', y:' + Math.round(b.y) +
                  ', w:' + Math.round(b.w) + ', h:' + Math.round(b.h) + ')</span>';
    const del = document.createElement('span');
    del.className = 'hb-del';
    del.textContent = '✕';
    del.onclick = () => {
      hitboxState.boxes.splice(i, 1); hbCommit();
      redrawHitboxCanvas(); renderHitboxList(); updateHitboxInfo();
    };
    r.appendChild(del);
    el2.appendChild(r);
  });
}
function updateHitboxInfo() {
  const own = hitboxState.frameSets.size;
  const head = hitboxState.cur ? ('Frame này: ' + (hitboxState.frameSets.has(hitboxState.cur) ? 'hitbox riêng' : 'đang kế thừa mặc định (chưa lưu riêng)')) : 'Mặc định';
  document.getElementById('hitboxInfo').textContent = head + ' · ' + hitboxState.boxes.length + ' vùng' + (own ? ' · ' + own + ' frame có hitbox riêng' : '');
}
function hbPointerPos(e) {
  const r = hitboxCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (hitboxCanvas.width / r.width),
    y: (e.clientY - r.top) * (hitboxCanvas.height / r.height)
  };
}
function hbClamp(p) { return { x: clamp(p.x, 0, hitboxState.W), y: clamp(p.y, 0, hitboxState.H) }; }
function hbPointerDown(e) {
  e.preventDefault();
  const p = hbClamp(hbPointerPos(e));
  hitboxState.drawing = true;
  hitboxState.drawStart = p;
  hitboxState.drawPreview = { x: p.x, y: p.y, w: 0, h: 0 };
  try { hitboxCanvas.setPointerCapture(e.pointerId); } catch (_) {}
}
function hbPointerMove(e) {
  if (!hitboxState.drawing) return;
  const p = hbClamp(hbPointerPos(e));
  const s = hitboxState.drawStart;
  const x = Math.min(s.x, p.x), y = Math.min(s.y, p.y);
  const w = Math.abs(p.x - s.x), h = Math.abs(p.y - s.y);
  hitboxState.drawPreview = { x, y, w, h };
  redrawHitboxCanvas();
}
function hbPointerUp(e) {
  if (!hitboxState.drawing) return;
  hitboxState.drawing = false;
  const p = hitboxState.drawPreview;
  hitboxState.drawPreview = null;
  if (p && p.w >= 2 && p.h >= 2) {
    hitboxState.boxes.push({ x: p.x, y: p.y, w: p.w, h: p.h });
    hbCommit();
    renderHitboxList(); updateHitboxInfo();
  }
  redrawHitboxCanvas();
}

/* ---------- AUTO-DETECT ---------- */
/* Extract solid cells from a given alpha map */
function buildGridFromAlpha(alpha, W, H, cellSize, alphaThreshold) {
  const cols = Math.ceil(W / cellSize);
  const rows = Math.ceil(H / cellSize);
  const grid = [];
  for (let y = 0; y < rows; y++) {
    grid[y] = [];
    for (let x = 0; x < cols; x++) {
      let solid = false;
      const x0 = Math.floor(x * cellSize), y0 = Math.floor(y * cellSize);
      const x1 = Math.min(W, Math.max(x0 + 1, Math.ceil((x + 1) * cellSize))), y1 = Math.min(H, Math.max(y0 + 1, Math.ceil((y + 1) * cellSize)));
      for (let py = y0; py < y1 && !solid; py++) {
        for (let px = x0; px < x1; px++) {
          if (alpha[py * W + px] > alphaThreshold) { solid = true; break; }
        }
      }
      grid[y][x] = solid;
    }
  }
  return { grid, cols, rows };
}
function mergeGridToRects(grid, cols, rows, cellSize, W, H) {
  const used = Array.from({ length: rows }, () => new Array(cols).fill(false));
  const rects = [];
  for (let y = 0; y < rows; y++) {
    let x = 0;
    while (x < cols) {
      if (grid[y][x] && !used[y][x]) {
        let x2 = x;
        while (x2 + 1 < cols && grid[y][x2+1] && !used[y][x2+1]) x2++;
        let y2 = y;
        outer:
        while (y2 + 1 < rows) {
          for (let xx = x; xx <= x2; xx++) {
            if (!grid[y2+1][xx] || used[y2+1][xx]) break outer;
          }
          y2++;
        }
        for (let yy = y; yy <= y2; yy++)
          for (let xx = x; xx <= x2; xx++)
            used[yy][xx] = true;
        rects.push({
          x: x * cellSize, y: y * cellSize,
          w: Math.min((x2 - x + 1) * cellSize, W - x * cellSize),
          h: Math.min((y2 - y + 1) * cellSize, H - y * cellSize)
        });
        x = x2 + 1;
      } else x++;
    }
  }
  return rects;
}

/* W/H của item có thể là số lẻ (độ to/nhỏ %): quét pixel ở kích thước NGUYÊN rồi quy hitbox về kích thước thật */
function hbScaleRects(rects, sx, sy) { return (sx === 1 && sy === 1) ? rects : rects.map(r => ({ x: r.x * sx, y: r.y * sy, w: r.w * sx, h: r.h * sy })); }
function autoDetectHitboxes(image, W0, H0, cellSize, alphaThreshold) {
  const W = Math.max(1, Math.ceil(W0)), H = Math.max(1, Math.ceil(H0));
  const cnv = document.createElement('canvas');
  cnv.width = W; cnv.height = H;
  const c2 = cnv.getContext('2d');
  c2.drawImage(image, 0, 0, W, H);
  let data;
  try { data = c2.getImageData(0, 0, W, H).data; } catch (e) { return null; }
  const alpha = new Uint8ClampedArray(W * H);
  for (let i = 0; i < W * H; i++) alpha[i] = data[i * 4 + 3];
  const { grid, cols, rows } = buildGridFromAlpha(alpha, W, H, cellSize, alphaThreshold);
  return hbScaleRects(mergeGridToRects(grid, cols, rows, cellSize, W, H), W0 / W, H0 / H);
}

/* Mỗi frame một bộ hitbox riêng (Map frame → rects) */
function autoDetectPerFrame(item, W0, H0, cell, thr, pred) {
  const W = Math.max(1, Math.ceil(W0)), H = Math.max(1, Math.ceil(H0));
  const sets = new Map();
  const cnv = document.createElement('canvas'); cnv.width = W; cnv.height = H;
  const c2 = cnv.getContext('2d');
  for (const f of collectFrameObjs(item, pred)) {
    if (!f.img) continue;
    c2.clearRect(0, 0, W, H); c2.drawImage(f.img, 0, 0, W, H);
    let data; try { data = c2.getImageData(0, 0, W, H).data; } catch (e) { return null; }
    const alpha = new Uint8ClampedArray(W * H);
    for (let i = 0; i < W * H; i++) alpha[i] = data[i * 4 + 3];
    const g = buildGridFromAlpha(alpha, W, H, cell, thr);
    sets.set(f, hbScaleRects(mergeGridToRects(g.grid, g.cols, g.rows, cell, W, H), W0 / W, H0 / H));
  }
  return sets;
}
/* Union alpha of ALL frames → hitbox mặc định (dự phòng) */
function autoDetectAllFrames(item, W0, H0, cellSize, alphaThreshold, pred) {
  const W = Math.max(1, Math.ceil(W0)), H = Math.max(1, Math.ceil(H0));
  const allFrames = collectAllFrames(item, pred);
  if (!allFrames.length) return null;
  const cnv = document.createElement('canvas');
  cnv.width = W; cnv.height = H;
  const c2 = cnv.getContext('2d');
  const alpha = new Uint8ClampedArray(W * H);
  for (const img of allFrames) {
    c2.clearRect(0, 0, W, H);
    c2.drawImage(img, 0, 0, W, H);
    let data;
    try { data = c2.getImageData(0, 0, W, H).data; } catch (e) { return null; }
    for (let i = 0; i < W * H; i++) {
      const a = data[i * 4 + 3];
      if (a > alpha[i]) alpha[i] = a;
    }
  }
  const { grid, cols, rows } = buildGridFromAlpha(alpha, W, H, cellSize, alphaThreshold);
  return hbScaleRects(mergeGridToRects(grid, cols, rows, cellSize, W, H), W0 / W, H0 / H);
}

function hbAutoDetect() {
  if (!hitboxState.itemId) { toast('Không có item', 'err'); return; }
  const item = State.items.find(i => i.id === hitboxState.itemId);
  if (!item) { toast('Không tìm thấy item', 'err'); return; }
  let cellSize = parseFloat(document.getElementById('hitboxCell').value);
  if (!isFinite(cellSize) || cellSize <= 0) cellSize = 16;
  cellSize = clamp(cellSize, 0.25, 128);
  if (cellSize < 1) {
    if (!confirm('Việc đặt Cell Size dưới 1 sẽ không làm HitBox chính xác hơn bao nhiêu nhưng có thể tiềm ẩn rủi ro lỗi engine.\nVẫn tiếp tục?')) return;
    if ((hitboxState.W / cellSize) * (hitboxState.H / cellSize) > 1500000) { toast('Cell Size quá nhỏ so với kích thước ảnh, hãy tăng lên', 'err', 4000); return; }
  }
  const alphaThr = clamp(parseInt(document.getElementById('hitboxAlpha').value, 10) || 10, 0, 255);
  const allFrames = document.getElementById('hitboxAllFrames').checked;

  const msel = document.getElementById('hbMethodSel');
  const method = (msel && msel.value) || 'perframe';
  // Animation tuỳ chỉnh: tất cả / không / tự chọn (animation bị loại giữ nguyên hitbox hiện có)
  const cm = (document.getElementById('hbCustomSel') || {}).value || 'all';
  const picks = new Set(Array.from(document.querySelectorAll('#hbCustomPick input:checked')).map(x => x.value));
  const pred = (k) => k.indexOf('custom:') !== 0 || cm === 'all' || (cm === 'pick' && picks.has(k));
  const skipped = new Set(collectFrameObjs(item, (k) => !pred(k)));
  const dropN = Array.from(hitboxState.frameSets.keys()).filter(f => !skipped.has(f)).length;
  let rects;
  if (method === 'perframe' || method === 'merge') {
    rects = autoDetectAllFrames(item, hitboxState.W, hitboxState.H, cellSize, alphaThr, pred);
    if (rects === null) { toast('Không có frame nào để nhận diện', 'err'); return; }
    if (!rects.length) { toast('Không tìm thấy vùng đặc', 'err'); return; }
    if (method === 'perframe') {
      const ns = autoDetectPerFrame(item, hitboxState.W, hitboxState.H, cellSize, alphaThr, pred) || new Map();
      const made = ns.size;
      for (const kv of hitboxState.frameSets) if (skipped.has(kv[0])) ns.set(kv[0], kv[1]);
      hitboxState.frameSets = ns;
      toast('Auto-detect: mỗi frame một hitbox riêng (' + made + ' frame' + (skipped.size ? ', bỏ qua ' + skipped.size + ' frame animation tuỳ chỉnh' : '') + ')', 'ok', 3200);
    } else {
      if (dropN && !confirm('Hitbox riêng của ' + dropN + ' frame sẽ bị xoá và dùng 1 hitbox chung. Tiếp tục?')) return;
      for (const f of Array.from(hitboxState.frameSets.keys())) if (!skipped.has(f)) hitboxState.frameSets.delete(f);
      toast('Auto-detect: gộp tất cả frame thành 1 hitbox (' + rects.length + ' vùng)', 'ok', 3200);
    }
    hitboxState.defBoxes = rects;   // hitbox chung = phần gộp mọi frame
    hbSetTarget(null);
    return;
  }
  // 'one': một frame tự chọn → dùng chung cho mọi frame
  if (!hitboxState.img) { toast('Không có ảnh', 'err'); return; }
  rects = autoDetectHitboxes(hitboxState.img, hitboxState.W, hitboxState.H, cellSize, alphaThr);
  if (rects === null) { toast('Không đọc được pixel', 'err'); return; }
  if (!rects.length) { toast('Không tìm thấy vùng đặc', 'err'); return; }
  if (dropN && !confirm('Hitbox riêng của ' + dropN + ' frame sẽ bị xoá và dùng 1 hitbox chung. Tiếp tục?')) return;
  for (const f of Array.from(hitboxState.frameSets.keys())) if (!skipped.has(f)) hitboxState.frameSets.delete(f);
  hitboxState.defBoxes = rects;
  toast('Auto-detect: dùng frame ' + (hitboxState.cur ? 'đang chọn' : 'đầu tiên') + ' làm hitbox chung (' + rects.length + ' vùng)', 'ok', 3200);
  hbSetTarget(null);
}

function saveHitbox() {
  const item = State.items.find(i => i.id === hitboxState.itemId);
  if (!item) { closeHitboxModal(); return; }
  const W = hitboxState.W, H = hitboxState.H;
  item.hitboxes = hitboxState.defBoxes.map(b => ({
    ox: b.x + b.w/2 - W/2,
    oy: b.y + b.h/2 - H/2,
    w: b.w, h: b.h
  }));
  for (const f of collectFrameObjs(item)) {
    const bx = hitboxState.frameSets.get(f);
    if (bx && bx.length) f.hitboxes = bx.map(b => ({ ox: b.x + b.w/2 - W/2, oy: b.y + b.h/2 - H/2, w: b.w, h: b.h }));
    else delete f.hitboxes;
  }
  renderInspector(); renderLayers(); scheduleSave();
  const own = collectFrameObjs(item).filter(f => f.hitboxes && f.hitboxes.length).length;
  toast('Đã lưu ' + item.hitboxes.length + ' hitbox mặc định' + (own ? ' · ' + own + ' frame có hitbox riêng' : '') +
    '', 'ok', 4500);
  closeHitboxModal();
}
function closeHitboxModal() {
  document.getElementById('hitboxModal').classList.remove('show');
  hitboxState.itemId = null;
  hitboxState.img = null;
  hitboxState.boxes = []; hitboxState.defBoxes = []; hitboxState.cur = null; hitboxState.item = null; hitboxState.targets = [];
  hitboxState.frameSets = new Map();
  hitboxState.drawing = false;
  hitboxState.drawPreview = null;
}

/* ============================================================
   FACTORIES
   ============================================================ */
function countPrefix(items, kind, prefix) {
  let max = 0;
  for (const it of items) {
    if (it.kind !== kind) continue;
    const m = new RegExp(prefix + '\\s+(\\d+)\\s*$').exec(it.name || '');
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return max;
}
const emptyAnim = () => ({ frames: [], fps: 8, loop: true });
const mkFrame = f => ({ url: f.url, img: null, hitboxes: (f.hitboxes || []).map(h => ({
  ox: h.ox || 0, oy: h.oy || 0, w: Math.max(1, h.w || 1), h: Math.max(1, h.h || 1) })) });

function makeSprite(o) {
  const w = 64, h = 64;
  const name = 'Nhân vật ' + (countPrefix(State.items, 'sprite', 'Nhân vật') + 1);
  return Object.assign({
    id: uid(), kind: 'sprite', name,
    x: VW/2, y: VH/2 - 40, w, h,
    hb: { ox: 0, oy: 0, hw: w/2, hh: h/2 },
    hitboxes: [],
    events: [],
    control: 'player', camera: false, hpMode: 'default',
    animations: {
      idle: emptyAnim(), run: emptyAnim(), jump: emptyAnim(),
      hurt: emptyAnim(), die: emptyAnim(), shoot: emptyAnim(), bullet: emptyAnim(), turn: emptyAnim()
    },
    shoot: {
      enabled: false, dir: 'forward',
      offsetX: 0, offsetY: 0, delay: 0, cooldown: 0.3, damage: 10,
      speed: 8, bulletW: 14, bulletH: 14,
      useGravity: false, bulletGravity: 5
    },
    botRange: 150, botPatrol: 80, noPush: false, ai: {},
    speed: 1, jumpPower: 1, gravity: 1, jumpCut: false,
    hp: 92, maxHp: 92, iframe: 1,
    _vx: 0, _vy: 0, _onGround: false, _facing: 1,
    _state: 'idle', _invuln: 0, _dead: false, _shootCd: 0, _shootAnimTime: 0,
    _pendingShots: [], _animFrame: 0, _animTime: 0, _prevState: 'idle',
    _pendingActions: [], _everyTimers: {}, _keyState: {},
    _idleFired: {}, _touchSet: new Set(),
    _flash: null, _speedBuff: null, _gravityBuff: null, _scaleBuff: null,
    _startFired: false, _prevHp: null, _idleTime: 0, _nearPlayer: false
  }, o || {});
}
function makeBot(o) {
  const base = makeSprite(o || {});
  base.name = 'Bot ' + (countPrefix(State.items, 'sprite', 'Bot') + 1);
  base.control = 'bot';
  base.shoot.enabled = true;
  base.shoot.cooldown = 0.8;
  base.shoot.speed = 6;
  return base;
}
function makeBlock(o) {
  const name = 'Khối ' + (countPrefix(State.items, 'block', 'Khối') + 1);
  return Object.assign({
    id: uid(), kind: 'block', name,
    x: VW/2, y: VH - 30, w: 96, h: 32,
    solid: true, hazard: false, hazardDmg: 10,
    tex: { all: null, top: null, bottom: null, left: null, right: null },
    hitboxes: [],
    animations: { default: emptyAnim() },
    _animFrame: 0, _animTime: 0
  }, o || {});
}

/* ============================================================
   CANVAS SIZING
   ============================================================ */
function resizeCanvas() {
  const wrap = document.getElementById('stageWrap');
  const aw = Math.max(120, wrap.clientWidth - 24);
  const ah = Math.max(120, wrap.clientHeight - 24);
  const s = Math.min(aw / VW, ah / VH);
  canvas.width = VW; canvas.height = VH;
  canvas.style.width  = Math.floor(VW * s) + 'px';
  canvas.style.height = Math.floor(VH * s) + 'px';
}
function toStage(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return { x: (cx - r.left) * (VW / r.width), y: (cy - r.top) * (VH / r.height) };
}
function toWorld(sx, sy) {
  const cam = State.playing ? State.camera : State.editCam;
  return { x: sx - VW/2 + cam.x, y: sy - VH/2 + cam.y };
}

/* ============================================================
   ANIMATION MODAL
   ============================================================ */
let animCtx = null;

function openAnimModal(item, key, label) {
  animCtx = { itemId: item.id, key };
  const anim = item.animations[key];
  if (!anim) return;
  document.getElementById('animTitle').textContent = 'Animation: ' + label;
  document.getElementById('animFps').value = anim.fps || 8;
  document.getElementById('animLoop').checked = anim.loop !== false;
  renderAnimFrames();
  document.getElementById('sheetPanel').style.display = 'none';
  sheetCtx = { file: null, url: null, img: null };
  document.getElementById('animModal').classList.add('show');
}
function renderAnimFrames() {
  if (!animCtx) return;
  const item = findOwner(animCtx.itemId);
  if (!item) return;
  const anim = item.animations[animCtx.key];
  const wrap = document.getElementById('animFrames');
  wrap.innerHTML = '';
  if (!anim.frames.length) {
    const e = document.createElement('div');
    e.className = 'empty-frame';
    e.textContent = 'Chưa có frame. Nhấn "Thêm frame" hoặc "Spritesheet".';
    wrap.appendChild(e);
    return;
  }
  frameToolsEnsure(wrap);
  anim.frames.forEach((f, i) => {
    const el = document.createElement('div');
    el.className = 'frame';
    el.dataset.i = i;
    const img = document.createElement('img');
    img.src = f.url; img.draggable = false;
    el.appendChild(img);
    const num = document.createElement('div');
    num.className = 'fnum';
    num.textContent = i + 1;
    el.appendChild(num);
    const del = document.createElement('div');
    del.className = 'fdel';
    del.textContent = '×';
    del.onclick = () => {
      anim.frames.splice(i, 1);
      renderAnimFrames(); renderInspector(); renderLayers(); scheduleSave();
    };
    el.appendChild(del);
    frameBind(el, i, anim, wrap);
    wrap.appendChild(el);
  });
}
function frameClone(f) { const c = Object.assign({}, f); if (f.hitboxes) c.hitboxes = f.hitboxes.map(h => Object.assign({}, h)); return c; }
function frameToolsEnsure(wrap) {   // nút bật chế độ kéo đổi thứ tự frame
  let bar = document.getElementById('animFrameTools');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'animFrameTools';
    bar.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:11px;color:#ada798;';
    const b = document.createElement('button'); b.className = 'btn'; b.id = 'animReorderBtn';
    b.onclick = () => { animCtx.reorder = !animCtx.reorder; frameToolsSync(); renderAnimFrames(); };
    const h = document.createElement('div'); h.className = 'ev-hint'; h.id = 'animFrameHint'; h.style.cssText = 'flex:1;min-width:180px;margin:0;';
    bar.append(b, h); wrap.parentNode.insertBefore(bar, wrap);
  }
  frameToolsSync();
}
function frameToolsSync() {
  const on = !!(animCtx && animCtx.reorder), b = document.getElementById('animReorderBtn'), h = document.getElementById('animFrameHint');
  if (b) { b.textContent = '⇅ Kéo đổi thứ tự: ' + (on ? 'BẬT' : 'tắt'); b.classList.toggle('accent', on); }
  if (h) h.textContent = on ? 'Đang bật: nhấn giữ rồi kéo một thẻ để đổi vị trí. Tắt đi để nhấn giữ thẻ = sao chép frame.' : 'Nhấn giữ một thẻ frame (~0,6 giây) để sao chép ngay cạnh nó.';
}
function frameBind(card, i, anim, wrap) {
  card.style.cssText += ';user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:' + (animCtx.reorder ? 'none' : 'manipulation') + ';';
  card.oncontextmenu = (e) => e.preventDefault();
  card.addEventListener('pointerdown', (e) => {
    if (e.target.classList && e.target.classList.contains('fdel')) return;
    const sx = e.clientX, sy = e.clientY, pid = e.pointerId, reorder = !!animCtx.reorder;
    let tm = null, drag = false, ghost = null, ph = null, ended = false, ox = 0, oy = 0;
    const tmv = (te) => { if (drag && te.cancelable) te.preventDefault(); };   // đang kéo thẻ: không cho trang cuộn theo ngón tay
    const cleanup = () => {
      clearTimeout(tm); ended = true;
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('touchmove', tmv);
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
    };
    const lift = (x, y) => {   // giống thanh thẻ dưới preview: thẻ bay theo tay, chỗ trống (khung nét đứt) mở ra tại vị trí thả
      drag = true;
      const r = card.getBoundingClientRect();
      ghost = card.cloneNode(true);
      ghost.style.cssText += ';position:fixed;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;pointer-events:none;z-index:99999;opacity:.92;transform:scale(1.12);box-shadow:0 8px 22px rgba(0,0,0,.65);';
      document.body.appendChild(ghost);
      ph = document.createElement('div'); ph.className = 'frame'; ph.style.cssText += ';border:2px dashed #c9a55e;background:rgba(201,165,94,.12);';
      wrap.insertBefore(ph, card); card.style.display = 'none';   // thẻ gốc chỉ ẩn, không gỡ khỏi DOM (không làm đứt chuỗi cảm ứng)
      ox = x - r.left; oy = y - r.top;
      try { if (navigator.vibrate) navigator.vibrate(15); } catch (_) {}
    };
    const mv = (ev) => {
      if (ended || ev.pointerId !== pid) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!reorder) { if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(tm); return; }
      if (!drag) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; lift(sx, sy); }
      ghost.style.left = (ev.clientX - ox) + 'px'; ghost.style.top = (ev.clientY - oy) + 'px';
      let best = null, bd = 1e9;
      for (const c of wrap.children) {
        if (c === card || c === ph || !c.classList.contains('frame')) continue;
        const r = c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const d = Math.hypot(ev.clientX - cx, (ev.clientY - cy) * 1.5);
        if (d < bd) { bd = d; best = { c, r }; }
      }
      if (best && bd < 90) wrap.insertBefore(ph, ev.clientX < best.r.left + best.r.width / 2 ? best.c : best.c.nextSibling);
    };
    const finish = (apply) => {
      const was = drag;
      let order = null;
      if (was && apply) { order = []; for (const c of wrap.children) { if (c === ph) order.push(i); else if (c !== card && c.classList.contains('frame')) order.push(+c.dataset.i); } }
      cleanup();
      if (was) {
        if (order && order.length === anim.frames.length && order.some((v, k) => v !== k)) {
          const old = anim.frames.slice(); for (let k = 0; k < order.length; k++) anim.frames[k] = old[order[k]];
          scheduleSave(); renderInspector(); renderLayers();
        }
        renderAnimFrames();
      }
    };
    const up = () => { if (!ended) finish(true); };
    const cancel = () => { if (!ended) finish(false); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    window.addEventListener('touchmove', tmv, { passive: false });
    if (!reorder) tm = setTimeout(() => {   // nhấn giữ = sao chép frame ngay cạnh
      if (ended) return;
      cleanup();
      anim.frames.splice(i + 1, 0, frameClone(anim.frames[i]));
      renderAnimFrames(); renderInspector(); renderLayers(); scheduleSave();
      toast('Đã sao chép frame ' + (i + 1) + ' → frame ' + (i + 2), 'ok', 1800);
    }, 600);
  });
}

/* ============================================================
   LAYERS
   ============================================================ */
const LayerDrag = { t: null, active: false, id: null, sx: 0, sy: 0, over: null, ended: 0, ghost: null, ph: null, card: null, scr: null, sc: 0, vert: false, dx: 0, dy: 0 };
function layerCleanup() {
  clearInterval(LayerDrag.scr); LayerDrag.scr = null;
  if (LayerDrag.ghost && LayerDrag.ghost.parentNode) LayerDrag.ghost.parentNode.removeChild(LayerDrag.ghost);
  if (LayerDrag.ph && LayerDrag.ph.parentNode) LayerDrag.ph.parentNode.removeChild(LayerDrag.ph);
  if (LayerDrag.card) LayerDrag.card.style.display = '';
  LayerDrag.ghost = LayerDrag.ph = LayerDrag.card = null;
}
function scrEditKey() { return (State.tab === 'ui' && State.uiScreen && State.uiScreen !== 'hud' && State.ui.screens[State.uiScreen]) ? State.uiScreen : null; }
function layerList() { const k = scrEditKey(); return k ? State.ui.screens[k].objects : State.items; }   // mảng đang hiển thị trên thanh thẻ
function layerDragEnd(cancel) {
  clearTimeout(LayerDrag.t); LayerDrag.t = null;
  if (LayerDrag.active) {
    let changed = false;
    if (!cancel && LayerDrag.ph && LayerDrag.ph.parentNode) {
      const box = LayerDrag.ph.parentNode, ids = [];
      for (const c of box.children) {
        if (c === LayerDrag.ph) ids.push(LayerDrag.id);
        else if (c.classList.contains('layer-card') && c !== LayerDrag.card && c.dataset.id) ids.push(c.dataset.id);
      }
      const arr = layerList();
      const next = ids.reverse().map(id => arr.find(i => i.id === id)).filter(Boolean);   // thẻ hiển thị từ trên cùng → dưới cùng
      if (next.length === arr.length && next.some((it, k) => it !== arr[k])) { arr.splice(0, arr.length, ...next); changed = true; }
    }
    layerCleanup();
    LayerDrag.ended = Date.now();
    LayerDrag.active = false; LayerDrag.id = null;
    renderLayers();
    if (changed && scrEditKey()) renderInspector();
    if (changed) { scheduleSave(); toast('Đã đổi thứ tự lớp', 'ok', 1500); }
    return;
  }
  LayerDrag.active = false; LayerDrag.id = null;
}
function layerDragMove(x, y) {
  const g = LayerDrag.ghost, ph = LayerDrag.ph; if (!g || !ph) return;
  g.style.left = (x - LayerDrag.dx) + 'px'; g.style.top = (y - LayerDrag.dy) + 'px';
  const box = ph.parentNode; if (!box) return;
  const cards = Array.from(box.children).filter(c => c.classList.contains('layer-card') && c !== LayerDrag.card && c !== ph);
  if (box.classList.contains('scr-grid')) {   // lưới nhiều hàng: chèn theo thẻ gần con trỏ nhất
    let best = null, bd = Infinity;
    for (const c of cards) { const r = c.getBoundingClientRect(), d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)); if (d < bd) { bd = d; best = c; } }
    let want = null;
    if (best) { const r = best.getBoundingClientRect(); want = x < r.left + r.width / 2 ? best : (cards[cards.indexOf(best) + 1] || null); }
    if (want ? ph.nextSibling !== want : ph !== box.lastChild) box.insertBefore(ph, want || null);
    const se = document.getElementById('inspector'), sr = se.getBoundingClientRect(), edge = 44;
    LayerDrag.sc = y < sr.top + edge ? -10 : y > sr.bottom - edge ? 10 : 0; LayerDrag.vert = true;
    return;
  }
  const vertical = cards.length > 1 && Math.abs(cards[0].getBoundingClientRect().top - cards[1].getBoundingClientRect().top) > 10;
  let before = null;
  for (const c of cards) { const r = c.getBoundingClientRect(), mid = vertical ? (r.top + r.height / 2) : (r.left + r.width / 2); if ((vertical ? y : x) < mid) { before = c; break; } }
  const want = before || box.querySelector('.layer-add');
  if (want ? ph.nextSibling !== want : ph !== box.lastChild) box.insertBefore(ph, want || null);
  const br = box.getBoundingClientRect(), edge = 44;   // sát mép thanh thẻ thì tự cuộn
  LayerDrag.sc = vertical ? (y < br.top + edge ? -10 : y > br.bottom - edge ? 10 : 0) : (x < br.left + edge ? -10 : x > br.right - edge ? 10 : 0);
  LayerDrag.vert = vertical;
}
function bindLayerDrag() {
  window.addEventListener('pointermove', (e) => {
    if (LayerDrag.t && Math.hypot(e.clientX - LayerDrag.sx, e.clientY - LayerDrag.sy) > 10) { clearTimeout(LayerDrag.t); LayerDrag.t = null; }
    if (LayerDrag.active) layerDragMove(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', () => layerDragEnd(false));
  window.addEventListener('pointercancel', () => layerDragEnd(true));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && LayerDrag.active) layerDragEnd(true); });
  window.addEventListener('touchmove', (e) => { if (LayerDrag.active && e.cancelable) e.preventDefault(); }, { passive: false });
}
function layerDragStart(card, id, x, y) {
  const r = card.getBoundingClientRect(), box = card.parentNode; if (!box) return;
  const ghost = card.cloneNode(true);
  ghost.style.cssText += ';position:fixed;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;z-index:99999;pointer-events:none;opacity:.92;box-shadow:0 8px 22px rgba(0,0,0,.6);transform:scale(1.12);margin:0;';
  document.body.appendChild(ghost);
  const ph = document.createElement('div'); ph.className = 'layer-card'; ph.style.cssText = 'flex:0 0 auto;width:' + r.width + 'px;height:' + r.height + 'px;border:2px dashed #c9a55e;background:rgba(201,165,94,.12);box-sizing:border-box;';
  box.insertBefore(ph, card); card.style.display = 'none';   // thẻ gốc ẩn (không gỡ khỏi DOM để chuỗi sự kiện cảm ứng không bị đứt)
  Object.assign(LayerDrag, { active: true, id, ghost, ph, card, dx: x - r.left, dy: y - r.top, sc: 0 });
  const se = box.classList.contains('scr-grid') ? document.getElementById('inspector') : box;   // lưới thẻ trong inspector: cuộn cả bảng
  LayerDrag.scr = setInterval(() => { if (LayerDrag.sc) { if (LayerDrag.vert) se.scrollTop += LayerDrag.sc; else se.scrollLeft += LayerDrag.sc; } }, 30);
  try { if (navigator.vibrate) navigator.vibrate(15); } catch (_) {}
}
function scrThumbUrl(o) {
  const fr = m => (m && m.frames && m.frames[0] && m.frames[0].url) || null;
  if (o.type === 'button') return fr(o.imgs && o.imgs.up);
  if (o.type === 'image') return fr(o.media);
  return fr(o.animations && o.animations.default) || (o.tex && o.tex.all && o.tex.all.url) || null;
}
function scrAddObject(type) {   // thêm vật thể vào màn hình Menu / Game Over đang sửa
  const k = scrEditKey(); if (!k) return;
  const scr = State.ui.screens[k], isOver = k === 'over'; let o;
  if (type === 'button') o = scrBtnDefault(isOver ? 'restart' : 'start', 'Nút', VW / 2, VH / 2);
  else if (type === 'image') o = { id: uid(), type: 'image', x: VW / 2, y: VH / 2 - 60, w: 160, h: 80, media: null };
  else {
    const isText = type === 'text', nb = scr.objects.filter(q => q.type === 'block').length + 1;
    o = { id: uid(), type: 'block', kind: 'block', name: (isText ? 'Text ' : 'Khối ') + nb, x: VW / 2, y: VH / 2, w: 120, h: 60, solid: false, hazard: false, hazardDmg: 0, hitboxes: [],
      tex: { all: null, top: null, bottom: null, left: null, right: null }, animations: { default: emptyAnim() }, techAnim: null, _animFrame: 0 };
    if (isText) { o.isText = true; o.txt = sanitizeTxt({}); refreshTextSize(o); }
  }
  scr.objects.push(o); State.uiSelected = { kind: 'scr', key: o.id, x: o.x, y: o.y }; State._scrScroll = true;
  renderInspector(); scheduleSave();
}
function scrAddMenu(anchor) {   // bảng chọn loại vật thể khi bấm dấu ＋
  const old = document.getElementById('scrAddMenu'); if (old) { old.remove(); return; }
  const m = document.createElement('div'); m.id = 'scrAddMenu';
  const r = anchor.getBoundingClientRect();
  m.style.cssText = 'position:fixed;z-index:3000;display:flex;flex-direction:column;gap:6px;padding:8px;background:#1d1b15;border:1px solid #c9a55e;border-radius:10px;box-shadow:0 8px 22px rgba(0,0,0,.6);left:' + Math.max(6, Math.min(r.left, window.innerWidth - 170)) + 'px;bottom:' + (window.innerHeight - r.top + 8) + 'px;';
  const close = () => { m.remove(); document.removeEventListener('pointerdown', away, true); };
  const away = (e) => { if (!m.contains(e.target) && e.target !== anchor) close(); };
  for (const [t, label] of [['button', '＋ Nút'], ['image', '＋ Ảnh / vật thể'], ['block', '＋ Khối'], ['text', '＋ Text']]) {
    const b = el('button', 'btn' + (t === 'button' ? ' accent' : ''), label); b.style.minWidth = '150px';
    b.onclick = () => { close(); scrAddObject(t); };
    m.appendChild(b);
  }
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
}
function scrCardEl(scr, o, sel, onTap) {   // 1 thẻ vật thể của màn hình Menu / Game Over (thanh dưới + lưới trong inspector)
  const card = document.createElement('div');
  card.className = 'layer-card' + (sel ? ' sel' : ''); card.dataset.id = o.id;
  card.onclick = () => { if (Date.now() - LayerDrag.ended < 350) return; onTap(); };
  card.addEventListener('pointerdown', (e) => {
    if (e.target.classList && e.target.classList.contains('del')) return;
    layerDragEnd(true);
    LayerDrag.sx = e.clientX; LayerDrag.sy = e.clientY;
    LayerDrag.t = setTimeout(() => {
      LayerDrag.t = null; layerDragStart(card, o.id, LayerDrag.sx, LayerDrag.sy);
      toast('Kéo thẻ tới giữa 2 thẻ (chỗ trống mở ra) rồi thả', 'ok', 1800);
    }, 450);
  });
  const thumb = document.createElement('div'); thumb.className = 'thumb';
  const url = scrThumbUrl(o);
  if (url) { const img = document.createElement('img'); img.src = url; thumb.appendChild(img); }
  else thumb.textContent = o.type === 'button' ? 'NÚT' : o.type === 'image' ? 'ẢNH' : (o.isText ? 'Aa' : 'KH');
  card.appendChild(thumb);
  const nm = document.createElement('div'); nm.className = 'nm';
  nm.textContent = o.type === 'button' ? (o.label || 'Nút') : o.type === 'image' ? 'Ảnh' : (o.name || 'Khối');
  card.appendChild(nm);
  const del = document.createElement('div'); del.className = 'del'; del.textContent = '×';
  del.onclick = ev => { ev.stopPropagation(); const j = scr.objects.indexOf(o); if (j >= 0) scr.objects.splice(j, 1); if (sel) State.uiSelected = null; renderInspector(); scheduleSave(); };
  card.appendChild(del);
  return card;
}
function scrSelect(o) { State.uiSelected = { kind: 'scr', key: o.id, x: o.x, y: o.y }; }
function renderScreenLayers(host, k) {
  const scr = State.ui.screens[k];
  for (let i = scr.objects.length - 1; i >= 0; i--) {
    const o = scr.objects[i], sel = !!(State.uiSelected && State.uiSelected.kind === 'scr' && State.uiSelected.key === o.id);
    host.appendChild(scrCardEl(scr, o, sel, () => { scrSelect(o); State._scrScroll = true; document.getElementById('inspector').classList.remove('hidden'); renderInspector(); }));
  }
  const add = document.createElement('div'); add.className = 'layer-add'; add.textContent = '＋';
  add.onclick = () => scrAddMenu(add);
  host.appendChild(add);
}
function renderLayers() {
  const el = document.getElementById('layers');
  el.innerHTML = '';
  const sk = scrEditKey(); State._layersMode = sk || 'items';
  if (sk) { renderScreenLayers(el, sk); return; }
  for (let i = State.items.length - 1; i >= 0; i--) {
    const item = State.items[i];
    const card = document.createElement('div');
    card.className = 'layer-card' + (item.id === State.selectedId ? ' sel' : '');
    card.dataset.id = item.id;
    card.onclick = () => { if (Date.now() - LayerDrag.ended < 350) return; State.tab = 'scene'; selectItem(item.id); };
    card.addEventListener('pointerdown', (e) => {
      if (e.target.classList && e.target.classList.contains('del')) return;
      layerDragEnd(true);
      LayerDrag.sx = e.clientX; LayerDrag.sy = e.clientY;
      LayerDrag.t = setTimeout(() => {
        LayerDrag.t = null; layerDragStart(card, item.id, LayerDrag.sx, LayerDrag.sy);
        toast('Kéo thẻ tới giữa 2 thẻ (chỗ trống mở ra) rồi thả', 'ok', 1800);
      }, 450);
    });
    const thumb = document.createElement('div');
    thumb.className = 'thumb';

    let thumbUrl = null;
    if (item.kind === 'sprite') {
      const idle = item.animations.idle;
      if (idle && idle.frames.length) thumbUrl = idle.frames[0].url;
    } else {
      const anim = item.animations && item.animations.default;
      if (anim && anim.frames.length) thumbUrl = anim.frames[0].url;
      else if (item.tex && item.tex.all) thumbUrl = item.tex.all.url;
    }

    if (thumbUrl) {
      const img = document.createElement('img');
      img.src = thumbUrl;
      thumb.appendChild(img);
    } else {
      thumb.textContent = item.kind === 'sprite'
        ? (item.control === 'bot' ? 'BOT' : 'NV')
        : (item.isText ? 'Aa' : (item.hazard ? '!' : 'KH'));
    }
    card.appendChild(thumb);
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.textContent = item.name;
    card.appendChild(nm);
    if (item.kind === 'sprite' && item.camera) {
      const cam = document.createElement('div'); cam.className = 'cam'; cam.textContent = 'C';
      card.appendChild(cam);
    }
    if (item.kind === 'sprite' && item.control === 'bot') {
      const b = document.createElement('div'); b.className = 'bot'; b.textContent = 'B';
      card.appendChild(b);
    }
    if (item.kind === 'sprite' && item.events && item.events.length) {
      const ev = document.createElement('div'); ev.className = 'ev'; ev.textContent = 'E';
      card.appendChild(ev);
    }
    const del = document.createElement('div');
    del.className = 'del'; del.textContent = '×';
    del.onclick = ev => { ev.stopPropagation(); deleteItem(item.id); };
    card.appendChild(del);
    el.appendChild(card);
  }
  const add = document.createElement('div');
  add.className = 'layer-add'; add.textContent = '＋';
  add.onclick = () => addSprite();
  el.appendChild(add);
}

/* ============================================================
   DOM HELPERS
   ============================================================ */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function row(label, input) {
  const r = el('div', 'row');
  r.appendChild(el('span', null, label));
  r.appendChild(input);
  return r;
}
function numInput(val, cb, step, min, max) {
  const i = el('input', 'inp');
  i.type = 'number'; i.value = val;
  i.step = step != null ? step : 1;
  if (min != null) i.min = min;
  if (max != null) i.max = max;
  i.oninput = () => { let v = parseFloat(i.value); if (isNaN(v)) v = 0; cb(v); scheduleSave(); };
  return i;
}
function textInput(val, cb) {
  const i = el('input', 'inp'); i.type = 'text'; i.value = val || '';
  i.oninput = () => { cb(i.value); scheduleSave(); };
  return i;
}
function colorInput(val, cb) {
  const i = el('input', 'inp'); i.type = 'color'; i.value = val || '#ffffff';
  i.style.padding = '2px'; i.style.height = '28px';
  i.oninput = () => { cb(i.value); scheduleSave(); };
  return i;
}
function selectInput(val, options, cb) {
  const s = el('select', 'inp');
  for (const [v, t] of options) {
    const o = document.createElement('option');
    o.value = v; o.textContent = t;
    if (v === val) o.selected = true;
    s.appendChild(o);
  }
  s.onchange = () => { cb(s.value); scheduleSave(); };
  return s;
}
function checkbox(val, cb) {
  const wrap = el('div');
  const i = el('input'); i.type = 'checkbox'; i.checked = !!val;
  i.style.accentColor = '#7c5cff'; i.style.width = '18px'; i.style.height = '18px';
  i.onchange = () => { cb(i.checked); scheduleSave(); };
  wrap.appendChild(i);
  return wrap;
}
function sectionHeader(txt) { return el('div', 'ins-sub', txt); }

function animSlot(item, key, label) {
  const anim = item.animations[key];
  if (!anim) return el('div');
  const has = anim.frames.length;
  const wrap = el('div', 'anim-slot' + (has ? ' on' : ''));
  wrap.onclick = () => openAnimModal(item, key, label);
  const prev = el('div', 'anim-prev');
  if (has && anim.frames[0].img) {
    const img = document.createElement('img');
    img.src = anim.frames[0].url;
    prev.appendChild(img);
  } else {
    prev.textContent = '—';
    prev.style.color = '#3f4a5e';
    prev.style.fontSize = '16px';
  }
  wrap.appendChild(prev);
  wrap.appendChild(el('div', 'anim-name', label));
  wrap.appendChild(el('div', 'anim-meta', has ? (anim.frames.length + ' f • ' + anim.fps + ' fps') : 'trống'));
  return wrap;
}
function texSlot(item, key) {
  const labels = { all: 'Toàn bộ', top: 'Trên', bottom: 'Dưới', left: 'Trái', right: 'Phải' };
  const wrap = el('div', 'anim-slot' + (item.tex[key] ? ' on' : ''));
  const prev = el('div', 'anim-prev');
  const a = item.tex[key];
  if (a && a.img) {
    const img = document.createElement('img'); img.src = a.url; prev.appendChild(img);
  } else {
    prev.textContent = labels[key];
    prev.style.color = '#3f4a5e'; prev.style.fontSize = '10px'; prev.style.fontWeight = '700';
  }
  wrap.appendChild(prev);
  wrap.appendChild(el('div', 'anim-name', labels[key]));
  const btns = el('div', 'anim-btns');
  const setB = el('button', 'btn-mini', 'Ảnh');
  setB.onclick = (e) => { e.stopPropagation(); importBlockTexture(item, key); };
  btns.appendChild(setB);
  if (a) {
    const clr = el('button', 'btn-mini danger', '✕');
    clr.onclick = (e) => { e.stopPropagation(); item.tex[key] = null; renderInspector(); scheduleSave(); };
    btns.appendChild(clr);
  }
  wrap.appendChild(btns);
  return wrap;
}
/* Chữ hướng dẫn: đóng khung cyan, bo góc (inspector, popup, mô tả). Chế độ sáng tự đảo màu cùng cả bảng */
const HINT_CSS = 'html:not(.hint-off) :is(.ev-hint,.event-card .ev-hint,.modal .hint,.modal-box>p:not([style*="font-weight"])){box-sizing:border-box;display:block;font-size:12px;line-height:1.5;color:#dbdee1;background:#2b2d31;' +
  'border:1px solid rgba(255,255,255,.07);border-left:4px solid #22d3ee;border-radius:4px;padding:8px 12px 10px;margin:8px 0;}' +
  'html:not(.hint-off) :is(.ev-hint,.event-card .ev-hint,.modal .hint)::before{content:"Chỉ dẫn";display:block;font-weight:700;font-size:12px;color:#fff;margin-bottom:3px;}' +
  'html:not(.hint-off) :is(.ev-hint,.modal .hint,.modal-box>p) :is(b,code){color:#fff;}' +
  'html:not(.hint-off) .modal .hint code{background:rgba(0,0,0,.35);border-radius:3px;}' +
  'html.hint-off :is(.ev-hint,.event-card .ev-hint,.modal .hint,.modal-box>p:not([style*="font-weight"])){display:none !important;}';   // tắt = ẩn luôn cả chữ chỉ dẫn
function applyHintEmbed() { document.documentElement.classList.toggle('hint-off', Settings.get().hintEmbed === false); }
function injectHintCss() { if (!document.getElementById('hintStyle')) { const st = document.createElement('style'); st.id = 'hintStyle'; st.textContent = HINT_CSS; (document.head || document.body).appendChild(st); } applyHintEmbed(); }
function hitboxButton(item) {
  const wrap = el('div');
  wrap.style.cssText = 'background:#0d1017;border:1px solid #262d3f;border-radius:9px;padding:8px;margin-top:4px;';
  const info = el('div');
  const n = (item.hitboxes && item.hitboxes.length) || 0;
  info.style.cssText = 'font-size:11px;color:#8fa3c0;margin-bottom:6px;';
  info.textContent = n ? (n + ' vùng hitbox đã vẽ') : 'Mặc định (toàn bộ item)';
  wrap.appendChild(info);
  const btn = el('button', 'btn accent', 'Mở trình chỉnh Hitbox');
  btn.style.width = '100%';
  btn.onclick = () => openHitboxModal(item);
  wrap.appendChild(btn);
  if (n) {
    const rst = el('button', 'btn-mini danger', '↺ Về mặc định');
    rst.style.cssText = 'width:100%;padding:5px;margin-top:5px;font-size:10px;';
    rst.onclick = () => {
      item.hitboxes = [];
      for (const f of collectFrameObjs(item)) delete f.hitboxes;
      renderInspector(); renderLayers(); scheduleSave();
      toast('Đã reset hitbox', 'ok');
    };
    wrap.appendChild(rst);
  }
  return wrap;
}

/* ============================================================
   EVENTS UI (Biến)
   ============================================================ */
const CMP_OPS = [['==', '='], ['!=', '≠'], ['>', '>'], ['<', '<'], ['>=', '≥'], ['<=', '≤']];
const TRIGGERS = [
  ['onStart',       'Bắt đầu game'],
  ['onShoot',       'Bắn đạn'],
  ['onJump',        'Nhảy'],
  ['onLand',        'Chạm đất'],
  ['onRun',         'Bắt đầu chạy'],
  ['onHurt',        'Mất máu'],
  ['onDeath',       'Chết'],
  ['onHpBelow',     'Máu dưới X%'],
  ['onKeyPress',    'Bấm phím'],
  ['onNearPlayer',  'Player lại gần'],
  ['onEvery',       'Định kỳ mỗi N giây'],
  ['onIdle',        'Đứng yên N giây'],
  ['onHitBlock',    'Chạm khối'],
  ['onHitSprite',   'Chạm nhân vật khác'],
  ['onVar',         'Biến thỏa điều kiện'],
  ['onUIButton',    'Nhấn nút UI'],
  ['onSignal',      'Nhận tín hiệu']
];
const ACTIONS = [
  ['shakeScreen',   'Rung màn hình'],
  ['changeHp',      'Đổi máu'],
  ['spawnBullet',   'Bắn đạn'],
  ['teleport',      'Dịch chuyển (dx, dy)'],
  ['setPos',        'Đặt vị trí (x, y)'],
  ['setInvuln',     'Bất tử N giây'],
  ['destroySelf',   'Tự huỷ'],
  ['changeControl', 'Đổi kiểu điều khiển'],
  ['showText',      'Hiện text bay lên'],
  ['spawnParticles','Tạo hạt'],
  ['flash',         'Nhấp nháy màu'],
  ['playSound',     'Phát âm thanh (beep)'],
  ['setSpeed',      'Buff tốc độ (N giây)'],
  ['setGravity',    'Buff trọng lực (N giây)'],
  ['setScale',      'Buff kích thước (N giây)'],
  ['setCameraTarget','Đổi mục tiêu camera'],
  ['setVar',        'Đặt / đổi biến'],
  ['setHp',         'Đặt máu'],
  ['respawn',       'Về vị trí xuất phát'],
  ['playAnim',      'Phát animation tuỳ chỉnh'],
  ['sendSignal',    'Gửi tín hiệu cho nhân vật khác'],
  ['setBotAI',      'Đổi biến Bot AI'],
  ['forceJump',     'Ép nhảy'],
  ['launch',        'Hất / đẩy (vận tốc)'],
  ['flipFacing',    'Quay mặt / đổi hướng nhìn'],
  ['setVisible',    'Ẩn / hiện hình ảnh (có thể N giây)'],
  ['freeze',        'Đóng băng N giây (không đi/nhảy/bắn)'],
  ['startBlockAnim','Chạy animation kỹ thuật của khối'],
  ['startCamAnim',  'Chạy Camera Animation'],
  ['setProps',      'Đổi thuộc tính NV/Khối khác'],
  ['skipTo',        'Tua nhanh tới giây N (kể từ lúc bấm Chạy)'],
  ['endGame',       'Kết thúc game / Làm lại màn']
];
const TRIGGER_PARAM_DEF = {
  onHpBelow: { percent: 50 },
  onKeyPress: { key: 'Fire', ref: 'fire', mode: 'press' },
  onUIButton: { button: '', mode: 'press' },
  onSignal: { name: 'sig1', from: 'any' },
  onVar: { name: 'score', op: '>=', value: '10' },
  onNearPlayer: { distance: 100 },
  onEvery: { interval: 2 },
  onIdle: { seconds: 2 }
};
const ACTION_PARAM_DEF = {
  shakeScreen:    { intensity: 10, duration: 0.5 },
  changeHp:       { amount: -10, mode: 'amount' },
  spawnBullet:    { count: 1, spread: 0 },
  setVar:         { name: 'score', mode: 'add', value: '1' },
  playAnim:       { target: 'self', anim: '', mode: 'once', lock: false },
  sendSignal:     { name: 'sig1', to: 'all' },
  setBotAI:       { target: 'self', key: 'chaseSpeed', mode: 'set', value: 1 },
  setHp:          { amount: 100 },
  teleport:       { dx: 0, dy: -40 },
  setPos:         { x: 320, y: 100 },
  setInvuln:      { seconds: 2 },
  changeControl:  { mode: 'player' },
  showText:       { text: '!', color: '#ffd166', duration: 1.5 },
  spawnParticles: { count: 12, color: '#ffb86b', size: 4, life: 0.8 },
  flash:          { color: '#ffffff', duration: 0.3 },
  playSound:      { frequency: 440, duration: 0.2, wave: 'sine' },
  setSpeed:       { multiplier: 2, duration: 3 },
  setGravity:     { multiplier: 0, duration: 3 },
  setScale:       { multiplier: 1.5, duration: 3 },
  forceJump:      { target: 'self', power: 1 },
  launch:         { target: 'self', vx: 300, vy: -200, byFacing: true },
  flipFacing:     { target: 'self', mode: 'flip' },
  setVisible:     { target: 'self', mode: 'hide', duration: 0 },
  freeze:         { target: 'self', seconds: 1 },
  startBlockAnim: { block: '' },
  setProps:       { target: 'self', dur: 0, props: {} },
  skipTo:         { seconds: 10, mode: 'abs' },
  endGame:        { mode: 'over' }
};

function renderVarsPanel(root) {
  root.appendChild(sectionHeader('Biến toàn cục'));
  State.varDefs.forEach((d, i) => {
    const line = el('div'); line.style.cssText = 'display:flex;gap:4px;margin-bottom:4px;';
    line.appendChild(textInput(d.name, v => { d.name = v.replace(/[^A-Za-z0-9_]/g, ''); }));
    line.appendChild(textInput(String(d.value), v => { d.value = v; }));
    const x = el('button', 'btn-mini danger', '✕');
    x.onclick = () => { State.varDefs.splice(i, 1); renderInspector(); scheduleSave(); };
    line.appendChild(x);
    root.appendChild(line);
  });
  const add = el('button', 'btn', '＋ Thêm biến toàn cục');
  add.style.width = '100%';
  add.onclick = () => { State.varDefs.push({ name: 'var' + (State.varDefs.length + 1), value: '0' }); renderInspector(); scheduleSave(); };
  root.appendChild(add);
  root.appendChild(el('div', 'ev-hint', 'Tên + giá trị ban đầu. Dùng trong Điều kiện, hành động Đặt biến, trigger Biến, và text bay {tênBiến}.'));
}

const AI_LABELS = [['botRange', 'Tầm nhìn'], ['botPatrol', 'Phạm vi tuần'], ['chaseSpeed', 'Tốc độ đuổi'], ['reaction', 'Độ trễ phản ứng'],
  ['attackRange', 'Tầm tấn công'], ['attackCd', 'Hồi chiêu thêm'], ['aggression', 'Độ hung hăng %'], ['keepDist', 'Giữ khoảng cách'],
  ['fleeHp', 'Bỏ chạy khi HP dưới %'], ['loseTime', 'Thời gian mất dấu'], ['alertRadius', 'Bán kính báo động'], ['patrolWait', 'Chờ cuối đường'],
  ['jumpChance', 'Nhảy qua vật cản %'], ['turnOnWall', 'Quay đầu khi gặp tường (0/1)'], ['edgeSafe', 'Tránh rơi mép (0/1)']];
function targetOptions(withSelf) {
  const o = [];
  if (withSelf) o.push(['self', 'Chính nó']);
  o.push(['__player', 'Người chơi (NV đầu tiên)']);
  o.push(['group:all', 'Tất cả nhân vật']);
  o.push(['group:player', 'Tất cả NV (người chơi)']);
  o.push(['group:bot', 'Tất cả Bot (loại "Bot / NPC")']);
  o.push(['group:npc', 'Tất cả nhân vật "Đứng yên"']);
  State.items.filter(i => i.kind === 'sprite').forEach(i => o.push([i.id, i.name]));
  return o;
}
function uiKeyOptions() {   // [giá trị, nhãn, phím hiện tại] của các nút trong UI Editor (nút chính + nút tuỳ chỉnh)
  const L = (State.ui && State.ui.layout) || {}, out = [];
  [['left', 'Trái'], ['right', 'Phải'], ['jump', 'Nhảy'], ['down', 'Xuống'], ['fire', 'Bắn']].forEach(kv => {
    const b = L[kv[0]]; if (!b) return;
    out.push([kv[0], kv[1] + ' (' + keyLabel(b.key) + ')' + (b.show === false ? ' – đang ẩn' : ''), b.key]);
  });
  ((State.ui && State.ui.buttons) || []).forEach(b => out.push([b.id, (b.label || 'Nút') + ' (' + keyLabel(b.key) + ')', b.key]));
  return out;
}
function allCustomAnimNames() {
  const set = new Set();
  State.items.forEach(i => { if (i.kind === 'sprite') Object.keys(i.animations || {}).forEach(k => { if (k.indexOf('custom:') === 0) set.add(k.slice(7)); }); });
  return Array.from(set);
}
function renderEventCard(item, ev, idx) {
  const card = el('div', 'event-card');
  const head = el('div', 'ev-head');
  head.appendChild(el('div', 'ev-num', '#' + (idx + 1)));

  const trigSel = selectInput(ev.trigger, TRIGGERS, v => {
    ev.trigger = v;
    if (!ev.triggerParams) ev.triggerParams = {};
    const def = TRIGGER_PARAM_DEF[v];
    if (def) ev.triggerParams = Object.assign({}, def);
    else ev.triggerParams = {};
    renderInspector(); scheduleSave();
  });
  head.appendChild(trigSel);

  const del = el('button', 'ev-del', '✕');
  del.onclick = () => {
    item.events.splice(idx, 1);
    renderInspector(); renderLayers(); scheduleSave();
  };
  head.appendChild(del);
  card.appendChild(head);

  // Trigger params
  const tp = ev.triggerParams || (ev.triggerParams = {});
  if (ev.trigger === 'onHpBelow') {
    card.appendChild(row('Dưới (%)', numInput(tp.percent != null ? tp.percent : 50,
      v => tp.percent = clamp(v, 0, 100), 1, 0, 100)));
  } else if (ev.trigger === 'onKeyPress') {
    const kopts = uiKeyOptions();   // các nút trong tab UI Editor
    const kmatch = tp.ref ? kopts.find(o => o[0] === tp.ref) : kopts.find(o => o[2] === tp.key);
    card.appendChild(row('Nút', selectInput(kmatch ? kmatch[0] : '__other', kopts.map(o => [o[0], o[1]]).concat([['__other', 'Phím khác… (gõ tên phím)']]), v => {
      if (v === '__other') delete tp.ref;
      else { tp.ref = v; tp.key = kopts.find(o => o[0] === v)[2]; }
      renderInspector(); scheduleSave();
    })));
    if (!kmatch) card.appendChild(row('Phím', textInput(tp.key || '', v => { tp.key = v; delete tp.ref; })));
    card.appendChild(el('div', 'ev-hint', kmatch
      ? 'Chọn theo nút trong tab UI Editor: nếu sau này đổi phím của nút đó thì sự kiện tự theo. (Chọn "Phím khác…" để gõ tên phím như a, b, Enter.)'
      : 'Tên phím: ArrowLeft, ArrowRight, ArrowUp, Fire, a, b, ... Hoặc chọn một nút trong menu "Nút" ở trên.'));
    card.appendChild(row('Kiểu', selectInput(tp.mode || 'press', [['press', 'Vừa nhấn'], ['hold', 'Đang giữ (lặp)'], ['release', 'Vừa nhả']], v => { tp.mode = v; renderInspector(); })));
    if (tp.mode === 'hold') card.appendChild(row('Lặp mỗi (s)', numInput(tp.repeat != null ? tp.repeat : 0.2, v => tp.repeat = Math.max(0.05, v), 0.05, 0.05)));
  } else if (ev.trigger === 'onUIButton') {
    const btns = State.ui.buttons || [];
    if (!btns.length) card.appendChild(el('div', 'ev-hint', 'Chưa có nút tuỳ chỉnh. Tạo ở tab UI, mục "Nút tùy chỉnh".'));
    else {
      if (!btns.some(b => b.id === tp.button)) tp.button = btns[0].id;
      card.appendChild(row('Nút', selectInput(tp.button, btns.map(b => [b.id, (b.label || 'Nút') + ' (' + keyLabel(b.key) + ')']), v => tp.button = v)));
      card.appendChild(row('Kiểu', selectInput(tp.mode || 'press', [['press', 'Vừa nhấn'], ['hold', 'Đang giữ (lặp)'], ['release', 'Vừa nhả']], v => { tp.mode = v; renderInspector(); scheduleSave(); })));
      if (tp.mode === 'hold') card.appendChild(row('Lặp mỗi (s)', numInput(tp.repeat != null ? tp.repeat : 0.2, v => tp.repeat = Math.max(0.05, v), 0.05, 0.05)));
      card.appendChild(el('div', 'ev-hint', 'Mẹo: đặt "Phím" của nút thành tên riêng (vd B1) để không kích hoạt bắn đạn.'));
    }
  } else if (ev.trigger === 'onSignal') {
    card.appendChild(row('Tên tín hiệu', textInput(tp.name || '', v => tp.name = v.replace(/[^A-Za-z0-9_]/g, ''))));
    card.appendChild(row('Từ', selectInput(tp.from || 'any', [['any', 'Bất kỳ ai']].concat(targetOptions(false)), v => tp.from = v)));
    card.appendChild(el('div', 'ev-hint', 'Chạy khi có nhân vật gửi tín hiệu cùng tên (hành động "Gửi tín hiệu").'));
  } else if (ev.trigger === 'onNearPlayer') {
    card.appendChild(row('Khoảng cách', numInput(tp.distance != null ? tp.distance : 100,
      v => tp.distance = Math.max(10, v), 10, 10)));
  } else if (ev.trigger === 'onEvery') {
    card.appendChild(row('Mỗi (giây)', numInput(tp.interval != null ? tp.interval : 2,
      v => tp.interval = Math.max(0.1, v), 0.1, 0.1)));
  } else if (ev.trigger === 'onIdle') {
    card.appendChild(row('Sau (giây)', numInput(tp.seconds != null ? tp.seconds : 2,
      v => tp.seconds = Math.max(0.1, v), 0.1, 0.1)));
  } else if (ev.trigger === 'onVar') {
    card.appendChild(row('Biến', textInput(tp.name || '', v => tp.name = v.trim())));
    card.appendChild(row('So sánh', selectInput(tp.op || '>=', CMP_OPS, v => tp.op = v)));
    card.appendChild(row('Giá trị', textInput(tp.value != null ? String(tp.value) : '0', v => tp.value = v)));
    card.appendChild(el('div', 'ev-hint', 'Chạy 1 lần mỗi khi điều kiện chuyển từ sai sang đúng.'));
  }

  // Delay
  card.appendChild(el('div', 'ev-sub', 'Trễ'));
  card.appendChild(row('Sau (giây)', numInput(ev.delay != null ? ev.delay : 0,
    v => ev.delay = Math.max(0, v), 0.1, 0)));

  card.appendChild(el('div', 'ev-sub', 'Điều kiện & giới hạn'));
  const cd = ev.cond || (ev.cond = { var: '', op: '>=', value: '0' });
  card.appendChild(row('Chỉ khi biến', textInput(cd.var || '', v => cd.var = v.trim())));
  card.appendChild(row('So sánh', selectInput(cd.op || '>=', CMP_OPS, v => cd.op = v)));
  card.appendChild(row('Giá trị', textInput(cd.value != null ? String(cd.value) : '0', v => cd.value = v)));
  card.appendChild(el('div', 'ev-hint', 'Để trống tên biến = luôn chạy. Có sẵn: hp, hpPercent, maxHp, x, y, time. Giá trị có thể là $tênBiến.'));
  card.appendChild(row('Chỉ 1 lần', checkbox(!!ev.once, v => ev.once = v)));
  card.appendChild(row('Hồi chiêu (s)', numInput(ev.cooldown || 0, v => ev.cooldown = Math.max(0, v), 0.1, 0)));
  card.appendChild(row('Xác suất (%)', numInput(ev.chance != null ? ev.chance : 100, v => ev.chance = clamp(v, 0, 100), 5, 0, 100)));

  // Action
  card.appendChild(el('div', 'ev-sub', 'Hành động'));
  const actSel = selectInput(ev.action, ACTIONS, v => {
    ev.action = v;
    const def = ACTION_PARAM_DEF[v];
    ev.actionParams = def ? Object.assign({}, def) : {};
    renderInspector(); scheduleSave();
  });
  card.appendChild(row('Làm', actSel));

  // Action params
  const ap = ev.actionParams || (ev.actionParams = {});
  const r = (label, input) => card.appendChild(row(label, input));

  switch (ev.action) {
    case 'shakeScreen':
      r('Cường độ', numInput(ap.intensity != null ? ap.intensity : 10, v => ap.intensity = Math.max(0, v), 1, 0));
      r('Thời gian (s)', numInput(ap.duration != null ? ap.duration : 0.5, v => ap.duration = Math.max(0.05, v), 0.05, 0.05));
      break;
    case 'changeHp':
      r('Kiểu', selectInput(ap.mode || 'amount', [['amount', 'Số máu'], ['percent', '% máu tối đa']], v => ap.mode = v));
      r('Số lượng', numInput(ap.amount != null ? ap.amount : -10, v => ap.amount = v, 1));
      card.appendChild(el('div', 'ev-hint', 'Số âm = mất máu, số dương = hồi máu.'));
      break;
    case 'teleport':
      r('ΔX', numInput(ap.dx != null ? ap.dx : 0, v => ap.dx = v, 5));
      r('ΔY', numInput(ap.dy != null ? ap.dy : -40, v => ap.dy = v, 5));
      break;
    case 'setPos':
      r('X', numInput(ap.x != null ? ap.x : 320, v => ap.x = v, 10));
      r('Y', numInput(ap.y != null ? ap.y : 100, v => ap.y = v, 10));
      break;
    case 'setInvuln':
      r('Thời gian (s)', numInput(ap.seconds != null ? ap.seconds : 2, v => ap.seconds = Math.max(0, v), 0.5, 0));
      break;
    case 'changeControl':
      r('Kiểu', selectInput(ap.mode || 'player', [
        ['player','Người chơi'], ['bot','Bot / NPC'], ['none','Đứng yên']
      ], v => ap.mode = v));
      break;
    case 'showText':
      r('Text', textInput(ap.text != null ? ap.text : '!', v => ap.text = v));
      r('Màu', colorInput(ap.color || '#ffd166', v => ap.color = v));
      r('Thời gian (s)', numInput(ap.duration != null ? ap.duration : 1.5, v => ap.duration = Math.max(0.1, v), 0.1, 0.1));
      break;
    case 'spawnParticles':
      r('Số hạt', numInput(ap.count != null ? ap.count : 12, v => ap.count = clamp(v, 1, 200), 1, 1, 200));
      r('Màu', colorInput(ap.color || '#ffb86b', v => ap.color = v));
      r('Kích cỡ', numInput(ap.size != null ? ap.size : 4, v => ap.size = Math.max(1, v), 1, 1));
      r('Đời sống (s)', numInput(ap.life != null ? ap.life : 0.8, v => ap.life = Math.max(0.1, v), 0.1, 0.1));
      break;
    case 'flash':
      r('Màu', colorInput(ap.color || '#ffffff', v => ap.color = v));
      r('Thời gian (s)', numInput(ap.duration != null ? ap.duration : 0.3, v => ap.duration = Math.max(0.05, v), 0.05, 0.05));
      break;
    case 'playSound':
      r('Tần số (Hz)', numInput(ap.frequency != null ? ap.frequency : 440, v => ap.frequency = Math.max(20, v), 20, 20));
      r('Thời gian (s)', numInput(ap.duration != null ? ap.duration : 0.2, v => ap.duration = Math.max(0.05, v), 0.05, 0.05));
      r('Dạng sóng', selectInput(ap.wave || 'sine', [
        ['sine','Sine'], ['square','Square'], ['sawtooth','Saw'], ['triangle','Triangle']
      ], v => ap.wave = v));
      break;
    case 'setSpeed':
      r('Hệ số', numInput(ap.multiplier != null ? ap.multiplier : 2, v => ap.multiplier = Math.max(0, v), 0.1, 0));
      r('Thời gian (s)', numInput(ap.duration != null ? ap.duration : 3, v => ap.duration = Math.max(0.1, v), 0.1, 0.1));
      break;
    case 'setGravity':
      r('Hệ số', numInput(ap.multiplier != null ? ap.multiplier : 0, v => ap.multiplier = Math.max(0, v), 0.1, 0));
      r('Thời gian (s)', numInput(ap.duration != null ? ap.duration : 3, v => ap.duration = Math.max(0.1, v), 0.1, 0.1));
      card.appendChild(el('div', 'ev-hint', '0 = bay lơ lửng.'));
      break;
    case 'setScale':
      r('Hệ số', numInput(ap.multiplier != null ? ap.multiplier : 1.5, v => ap.multiplier = Math.max(0.1, v), 0.1, 0.1));
      r('Thời gian (s)', numInput(ap.duration != null ? ap.duration : 3, v => ap.duration = Math.max(0.1, v), 0.1, 0.1));
      break;
    case 'setCameraTarget':
      card.appendChild(el('div', 'ev-hint', 'Đặt nhân vật này làm mục tiêu camera.'));
      break;
    case 'spawnBullet':
      r('Số viên', numInput(ap.count != null ? ap.count : 1, v => ap.count = clamp(Math.round(v), 1, 12), 1, 1, 12));
      r('Góc toả (độ)', numInput(ap.spread != null ? ap.spread : 0, v => ap.spread = clamp(v, 0, 180), 5, 0, 180));
      break;
    case 'playAnim': {
      r('Nhân vật', selectInput(ap.target || 'self', targetOptions(true), v => { ap.target = v; scheduleSave(); }));
      r('Kiểu', selectInput(ap.mode || 'once', [['once', 'Chạy 1 lần'], ['loop', 'Lặp'], ['stop', 'Dừng animation']], v => { ap.mode = v; scheduleSave(); }));
      const names = allCustomAnimNames();
      if (!names.length) card.appendChild(el('div', 'ev-hint', 'Chưa có animation tuỳ chỉnh. Tạo ở Inspector của nhân vật.'));
      else {
        if (!names.includes(ap.anim)) ap.anim = names[0];
        r('Animation', selectInput(ap.anim, names.map(n => [n, n]), v => { ap.anim = v; scheduleSave(); }));
      }
      r('Khoá di chuyển', checkbox(!!ap.lock, v => { ap.lock = v; scheduleSave(); }));
      break;
    }
    case 'sendSignal':
      r('Tên tín hiệu', textInput(ap.name || '', v => ap.name = v.replace(/[^A-Za-z0-9_]/g, '')));
      r('Gửi cho', selectInput(ap.to || 'all', [['all', 'Tất cả']].concat(targetOptions(false)), v => { ap.to = v; scheduleSave(); }));
      card.appendChild(el('div', 'ev-hint', 'Nhân vật nhận cần có trigger "Nhận tín hiệu" cùng tên.'));
      break;
    case 'setBotAI':
      r('Nhân vật', selectInput(ap.target || 'self', targetOptions(true), v => { ap.target = v; scheduleSave(); }));
      r('Biến AI', selectInput(ap.key || 'chaseSpeed', AI_LABELS, v => { ap.key = v; scheduleSave(); }));
      r('Kiểu', selectInput(ap.mode || 'set', [['set', 'Gán ='], ['add', 'Cộng +'], ['toggle', 'Bật/tắt (biến 0/1)']], v => { ap.mode = v; scheduleSave(); }));
      r('Giá trị', numInput(ap.value != null ? ap.value : 1, v => ap.value = v, 0.1));
      break;
    case 'setVar':
      r('Tên biến', textInput(ap.name || '', v => ap.name = v.replace(/[^A-Za-z0-9_]/g, '')));
      r('Kiểu', selectInput(ap.mode || 'add', [['set', 'Gán ='], ['add', 'Cộng +'], ['sub', 'Trừ -'], ['mul', 'Nhân ×'], ['toggle', 'Bật/tắt (0/1)'], ['rand', 'Ngẫu nhiên 0..giá trị']], v => ap.mode = v));
      r('Giá trị', textInput(ap.value != null ? String(ap.value) : '1', v => ap.value = v));
      card.appendChild(el('div', 'ev-hint', 'Giá trị có thể là số, chữ, hoặc $tênBiến khác.'));
      break;
    case 'setHp':
      r('Máu', numInput(ap.amount != null ? ap.amount : 100, v => ap.amount = Math.max(0, v), 5, 0));
      break;
    case 'respawn':
      card.appendChild(el('div', 'ev-hint', 'Đưa về vị trí lúc bấm Chạy.'));
      break;
    case 'forceJump':
      r('Nhân vật', selectInput(ap.target || 'self', targetOptions(true), v => { ap.target = v; scheduleSave(); }));
      r('Lực nhảy ×', numInput(ap.power != null ? ap.power : 1, v => ap.power = Math.max(0, v), 0.1, 0));
      card.appendChild(el('div', 'ev-hint', 'Nhảy ngay dù đang ở trên không (nhân với "Độ cao nhảy" của nhân vật).'));
      break;
    case 'launch':
      r('Nhân vật', selectInput(ap.target || 'self', targetOptions(true), v => { ap.target = v; scheduleSave(); }));
      r('Vận tốc X (px/s)', numInput(ap.vx != null ? ap.vx : 300, v => ap.vx = v, 10));
      r('Vận tốc Y (px/s)', numInput(ap.vy != null ? ap.vy : -200, v => ap.vy = v, 10));
      r('Theo hướng nhìn', checkbox(ap.byFacing !== false, v => { ap.byFacing = v; scheduleSave(); }));
      card.appendChild(el('div', 'ev-hint', 'Y âm = hất lên. Bật "theo hướng nhìn": X dương = về phía nhân vật đang quay mặt. Lực ngang giảm dần.'));
      break;
    case 'flipFacing':
      r('Nhân vật', selectInput(ap.target || 'self', targetOptions(true), v => { ap.target = v; scheduleSave(); }));
      r('Kiểu', selectInput(ap.mode || 'flip', [['flip', 'Đảo hướng'], ['left', 'Quay sang trái'], ['right', 'Quay sang phải']], v => { ap.mode = v; scheduleSave(); }));
      break;
    case 'setVisible':
      r('Nhân vật', selectInput(ap.target || 'self', targetOptions(true), v => { ap.target = v; scheduleSave(); }));
      r('Kiểu', selectInput(ap.mode || 'hide', [['hide', 'Ẩn'], ['show', 'Hiện'], ['toggle', 'Đảo']], v => { ap.mode = v; scheduleSave(); }));
      r('Trong (s)', numInput(ap.duration != null ? ap.duration : 0, v => ap.duration = Math.max(0, v), 0.1, 0));
      card.appendChild(el('div', 'ev-hint', 'Trong = 0: giữ mãi. > 0: hết N giây tự trở lại như cũ. Chỉ ẩn hình ảnh, nhân vật vẫn còn va chạm.'));
      break;
    case 'freeze':
      r('Nhân vật', selectInput(ap.target || 'self', targetOptions(true), v => { ap.target = v; scheduleSave(); }));
      r('Thời gian (s)', numInput(ap.seconds != null ? ap.seconds : 1, v => ap.seconds = Math.max(0, v), 0.1, 0));
      break;
    case 'startBlockAnim': {
      const bl = State.items.filter(x => x.kind === 'block' && x.techAnim && x.techAnim.enabled);
      if (!bl.length) card.appendChild(el('div', 'ev-hint', 'Chưa có khối nào bật Animation Kỹ Thuật.'));
      else { if (!bl.some(b => b.id === ap.block)) ap.block = bl[0].id; r('Khối', selectInput(ap.block, bl.map(b => [b.id, b.name]), v => { ap.block = v; scheduleSave(); })); }
      break;
    }
    case 'skipTo':
      r('Kiểu', selectInput(ap.mode || 'abs', [['abs', 'Tới giây N (từ lúc bấm Chạy)'], ['add', 'Tới N giây sau lúc bấm']], v => { ap.mode = v; scheduleSave(); }));
      r('Giây (N)', numInput(ap.seconds != null ? ap.seconds : 10, v => ap.seconds = Math.max(0, Math.min(3600, v)), 1, 0));
      card.appendChild(el('div', 'ev-hint', 'Game tua nhanh (có thanh tiến độ, không tiếng) tới giây N rồi chạy tiếp. Chỉ tua tiến: nếu đã qua giây N thì không làm gì. Đang tua thì bỏ qua lệnh tua khác.'));
      break;
    case 'startCamAnim':
      card.appendChild(el('div', 'ev-hint', 'Chạy chuỗi Camera Animation (tab Camera). Nếu đang chạy thì theo mục "Nếu kích hoạt lại" của nó.'));
      break;
    case 'setProps': {
      const pool = State.items.filter(x => true).map(x => [x.id, (x.id === item.id ? 'Chính nó: ' : (x.kind === 'sprite' ? 'NV: ' : 'Khối: ')) + x.name]);
      if (ap.target === 'self' || !pool.some(o => o[0] === ap.target)) { ap.target = item.id; if (!ap.props) ap.props = {}; }
      if (!ap.props) ap.props = {};
      if (ap.dur == null) ap.dur = 0;
      const tgt = State.items.find(x => x.id === ap.target);
      r('Đối tượng', selectInput(ap.target, pool, v => { ap.target = v; ap.props = {}; renderInspector(); scheduleSave(); }));
      r('Mượt trong (s)', numInput(ap.dur, v => { ap.dur = Math.max(0, v); }, 0.1, 0));
      card.appendChild(el('div', 'ev-hint', 'Tích ô trước thuộc tính muốn đổi, không tích thì giữ nguyên. Mượt 0 giây = đổi ngay; thuộc tính kiểu số đổi dần nếu > 0.'));
      if (tgt) for (const g of RT.PROP_DEFS[tgt.kind]) {
        const det = document.createElement('details');
        const used = g[1].some(d => ap.props[d[0]] && ap.props[d[0]].on);
        det.open = used;
        const sm = document.createElement('summary'); sm.textContent = g[0] + (used ? ' •' : '');
        sm.style.cssText = 'cursor:pointer;font-size:11px;font-weight:800;color:#c9a55e;margin:6px 0 4px;';
        det.appendChild(sm);
        for (const d of g[1]) det.appendChild(taPropRow(ap, tgt, d));
        card.appendChild(det);
      }
      break;
    }
    case 'endGame':
      r('Kiểu', selectInput(ap.mode || 'over', [['over', 'Game Over'], ['restart', 'Làm lại màn']], v => { ap.mode = v; scheduleSave(); }));
      card.appendChild(el('div', 'ev-hint', 'Game Over: hiện màn hình Game Over nếu đã bật (không thì NV chính chết). Làm lại màn: chạy lại từ đầu, bỏ qua Menu.'));
      break;
    case 'destroySelf':
      card.appendChild(el('div', 'ev-hint', 'Không có tham số.'));
      break;
    default:
      break;
  }

  const defs = ACTION_PARAM_DEF[ev.action] || {};
  const nums = Object.keys(defs).filter(k => typeof defs[k] === 'number');
  if (nums.length) {
    card.appendChild(el('div', 'ev-sub', 'Gắn tham số với biến'));
    nums.forEach(k => {
      card.appendChild(row(k, textInput(typeof ap[k] === 'string' ? ap[k].replace(/^\$/, '') : '', v => {
        v = v.trim();
        ap[k] = v ? '$' + v.replace(/^\$/, '') : defs[k];
      })));
    });
    card.appendChild(el('div', 'ev-hint', 'Gõ tên biến để tham số lấy giá trị biến lúc chạy. Để trống = dùng số đã nhập.'));
  }

  return card;
}

/* ============================================================
   INSPECTOR
   ============================================================ */
function renderInspector() {
  const root = document.getElementById('inspector');
  root.innerHTML = '';

  const tabs = el('div', 'tabs');
  const tScene = el('div', 'tab' + (State.tab === 'scene' ? ' on' : ''), 'Scene');
  const tUI    = el('div', 'tab' + (State.tab === 'ui'    ? ' on' : ''), 'UI');
  tScene.onclick = () => { State.tab = 'scene'; State.uiSelected = null;
    document.getElementById('btnUI').classList.remove('on'); renderInspector(); };
  tUI.onclick    = () => { State.tab = 'ui';    State.selectedId = null;
    document.getElementById('btnUI').classList.add('on');    renderInspector(); };
  const tCam = el('div', 'tab' + (State.tab === 'cam' ? ' on' : ''), 'Camera');
  tCam.onclick = () => { State.tab = 'cam'; State.selectedId = null; State.uiSelected = null;
    document.getElementById('btnUI').classList.remove('on'); renderInspector(); };
  tabs.appendChild(tScene); tabs.appendChild(tUI); tabs.appendChild(tCam);
  root.appendChild(tabs);

  if (!LayerDrag.active && (State.tab === 'ui' || (scrEditKey() || 'items') !== State._layersMode)) renderLayers();   // thanh thẻ đổi theo màn hình đang sửa
  if (State.tab === 'ui') { renderUIInspector(root); return; }
  if (State.tab === 'cam') { renderCamInspector(root); return; }

  const item = State.items.find(i => i.id === State.selectedId);
  if (!item) {
    root.appendChild(el('div', 'empty',
      'Chọn một layer để chỉnh sửa<br>hoặc bấm ＋ để thêm nhân vật / khối<br><br>Bấm tab UI để chỉnh giao diện.'));
    return;
  }
  if (item.kind === 'sprite') renderSpriteInspector(root, item);
  else renderBlockInspector(root, item);
}

function renderSpriteInspector(root, item) {
  const isBot = item.control === 'bot';
  root.appendChild(el('div', 'ins-head', isBot ? 'Bot / NPC' : 'Nhân vật'));

  root.appendChild(row('Tên', textInput(item.name, v => { item.name = v; renderLayers(); })));
  root.appendChild(row('X', numInput(Math.round(item.x), v => item.x = v, 1)));
  root.appendChild(row('Y', numInput(Math.round(item.y), v => item.y = v, 1)));

  sizeSection(root, item, () => {
    const sg = el('div', 'grid4');
    sg.appendChild(row('W', numInput(item.w, v => { const ow = item.w, oh = item.h; item.w = Math.max(4,v); rescaleHitboxes(item, ow, oh); if (!item.hitboxes || !item.hitboxes.length) item.hb.hw = item.w/2; }, 1, 4)));
    sg.appendChild(row('H', numInput(item.h, v => { const ow = item.w, oh = item.h; item.h = Math.max(4,v); rescaleHitboxes(item, ow, oh); if (!item.hitboxes || !item.hitboxes.length) item.hb.hh = item.h/2; }, 1, 4)));
    root.appendChild(sg);
  });

  root.appendChild(sectionHeader('Hitbox'));
  root.appendChild(hitboxButton(item));

  root.appendChild(sectionHeader('Chuyển động & Camera'));
  root.appendChild(row('Kiểu', selectInput(item.control, [
    ['player', 'Người chơi'], ['bot', 'Bot / NPC'], ['none', 'Đứng yên']
  ], v => {
    item.control = v;
    if (v === 'bot' && item.shoot && !item.shoot.enabled) item.shoot.enabled = true;
    renderInspector(); renderLayers();
  })));
  root.appendChild(row('Không thể bị đẩy', checkbox(!!item.noPush, v => { item.noPush = v; scheduleSave(); })));
  root.appendChild(row('Camera theo', checkbox(item.camera, v => {
    item.camera = v;
    if (v) for (const o of State.items) if (o !== item && o.kind === 'sprite') o.camera = false;
    renderLayers();
  })));

  if (isBot) {
    root.appendChild(sectionHeader('Bot AI'));
    root.appendChild(row('Tầm phát hiện', numInput(item.botRange, v => item.botRange = Math.max(20, v), 10, 20)));
    root.appendChild(row('Phạm vi tuần',  numInput(item.botPatrol, v => item.botPatrol = Math.max(10, v), 10, 10)));
    if (!item.ai) item.ai = {};
    const gv = (k) => item.ai[k] != null ? item.ai[k] : RT.AI_DEF[k];
    const aiNum = (k, label, step, min) => root.appendChild(row(label, numInput(gv(k), v => { item.ai[k] = v; scheduleSave(); }, step, min)));
    const aiChk = (k, label) => root.appendChild(row(label, checkbox(!!gv(k), v => { item.ai[k] = v; scheduleSave(); })));
    aiNum('chaseSpeed', 'Tốc độ đuổi (x)', 0.1, 0.1);
    aiNum('reaction', 'Độ trễ phản ứng (s)', 0.1, 0);
    aiNum('attackRange', 'Tầm tấn công (0 = tầm nhìn)', 10, 0);
    aiNum('attackCd', 'Hồi chiêu thêm (s)', 0.1, 0);
    aiNum('aggression', 'Độ hung hăng (%)', 5, 0);
    aiNum('keepDist', 'Giữ khoảng cách', 5, 0);
    aiNum('fleeHp', 'Bỏ chạy khi HP dưới (%)', 5, 0);
    aiNum('loseTime', 'Thời gian mất dấu (s)', 0.5, 0);
    aiNum('alertRadius', 'Bán kính báo động', 20, 0);
    aiNum('patrolWait', 'Chờ ở cuối đường (s)', 0.5, 0);
    aiNum('jumpChance', 'Nhảy qua vật cản (%)', 5, 0);
    aiChk('turnOnWall', 'Quay đầu khi gặp tường');
    aiChk('edgeSafe', 'Tránh rơi khỏi mép');
  }

  root.appendChild(sectionHeader('Animation (frames)'));
  const ag = el('div', 'anim-grid');
  ag.appendChild(animSlot(item, 'idle',  'Đứng yên'));
  ag.appendChild(animSlot(item, 'run',   'Chạy'));
  ag.appendChild(animSlot(item, 'jump',  'Nhảy'));
  ag.appendChild(animSlot(item, 'hurt',  'Mất máu'));
  ag.appendChild(animSlot(item, 'die',   'Chết'));
  if (!item.animations.turn) item.animations.turn = emptyAnim();
  ag.appendChild(animSlot(item, 'shoot', 'Bắn đạn'));
  ag.appendChild(animSlot(item, 'turn', 'Lật (đổi hướng)'));
  root.appendChild(ag);

  root.appendChild(sectionHeader('Animation tuỳ chỉnh'));
  const cg = el('div', 'anim-grid');
  Object.keys(item.animations).filter(k => k.indexOf('custom:') === 0).forEach(k => {
    const w = el('div');
    w.appendChild(animSlot(item, k, k.slice(7)));
    const rm = el('button', 'btn-mini danger', 'Xoá'); rm.style.width = '100%';
    rm.onclick = () => { if (confirm('Xoá animation "' + k.slice(7) + '"?')) { delete item.animations[k]; renderInspector(); scheduleSave(); } };
    w.appendChild(rm); cg.appendChild(w);
  });
  root.appendChild(cg);
  const addCA = el('button', 'btn accent full', '＋ Thêm animation tuỳ chỉnh');
  addCA.onclick = () => {
    const nm = (prompt('Tên animation (chữ, số, _):', 'skill1') || '').replace(/[^A-Za-z0-9_]/g, '');
    if (!nm) return;
    if (item.animations['custom:' + nm]) { toast('Tên đã tồn tại', 'err'); return; }
    item.animations['custom:' + nm] = emptyAnim(); renderInspector(); scheduleSave();
  };
  root.appendChild(addCA);
  root.appendChild(el('div', 'ev-hint', 'Phát bằng Event: hành động "Phát animation tuỳ chỉnh" (kèm trigger "Nhấn nút UI" hoặc "Nhận tín hiệu").'));

  root.appendChild(sectionHeader('Bắn đạn'));
  root.appendChild(row('Bật bắn đạn', checkbox(item.shoot.enabled, v => {
    item.shoot.enabled = v; renderInspector();
  })));
  if (item.shoot.enabled) {
    if (!item.animations.bullet) item.animations.bullet = emptyAnim();
    const bag = el('div', 'anim-grid'); bag.style.marginBottom = '6px';
    bag.appendChild(animSlot(item, 'bullet', 'Ảnh đạn (anim)'));
    root.appendChild(bag);
    root.appendChild(row('Hướng bắn', selectInput(item.shoot.dir || 'forward', [
      ['forward', 'Theo nhân vật'], ['up', 'Lên trên'], ['down', 'Xuống dưới'],
      ['diagUp', 'Chéo lên'], ['diagDown', 'Chéo xuống']
    ], v => item.shoot.dir = v)));
    const og = el('div', 'grid4');
    og.appendChild(row('X', numInput(item.shoot.offsetX, v => item.shoot.offsetX = v, 1)));
    og.appendChild(row('Y', numInput(item.shoot.offsetY, v => item.shoot.offsetY = v, 1)));
    root.appendChild(og);
    root.appendChild(el('div', 'ev-hint', 'Y âm = đạn xuất hiện phía trên nhân vật, Y dương = phía dưới.'));
    root.appendChild(row('Độ trễ (s)', numInput(item.shoot.delay, v => item.shoot.delay = Math.max(0, v), 0.05, 0)));
    root.appendChild(row('Hồi chiêu (s)', numInput(item.shoot.cooldown, v => item.shoot.cooldown = Math.max(0.02, v), 0.05, 0.02)));
    root.appendChild(row('Tốc độ đạn',   numInput(item.shoot.speed, v => item.shoot.speed = Math.max(0.5, v), 0.5, 0.5)));
    root.appendChild(row('Sát thương',   numInput(item.shoot.damage, v => item.shoot.damage = Math.max(0, v), 1, 0)));
    const bg = el('div', 'grid4');
    bg.appendChild(row('W', numInput(item.shoot.bulletW, v => item.shoot.bulletW = Math.max(2, v), 1, 2)));
    bg.appendChild(row('H', numInput(item.shoot.bulletH, v => item.shoot.bulletH = Math.max(2, v), 1, 2)));
    root.appendChild(bg);
    root.appendChild(row('Trọng lực đạn', checkbox(item.shoot.useGravity, v => {
      item.shoot.useGravity = v; renderInspector();
    })));
    if (item.shoot.useGravity) {
      root.appendChild(row('Hệ số (mặc định 5)', numInput(item.shoot.bulletGravity, v => item.shoot.bulletGravity = Math.max(0, v), 0.5, 0)));
    }
  }

  root.appendChild(sectionHeader('Vật lý'));
  root.appendChild(row('Tốc độ',      numInput(item.speed,     v => item.speed     = Math.max(0, v), 0.1, 0)));
  root.appendChild(row('Độ cao nhảy', numInput(item.jumpPower, v => item.jumpPower = Math.max(0, v), 0.1, 0)));
  root.appendChild(row('Trọng lực',   numInput(item.gravity,   v => item.gravity   = Math.max(0, v), 0.1, 0)));
  root.appendChild(row('Thả nút nhảy giữa chừng thì rơi luôn', checkbox(!!item.jumpCut, v => { item.jumpCut = v; })));
  root.appendChild(el('div', 'ev-hint', 'Bật: đang bay lên mà thả nút nhảy thì nhân vật thôi bay lên và rơi xuống ngay (chạm nhẹ = nhảy thấp, giữ lâu = nhảy cao). Chỉ có tác dụng với nhân vật do người chơi điều khiển.'));

  root.appendChild(sectionHeader('Máu & Hiển thị'));
  root.appendChild(row('HP tối đa', numInput(item.maxHp, v => {
    item.maxHp = Math.max(1, v);
    item.hp = Math.min(item.hp, item.maxHp);
  }, 1, 1)));
  root.appendChild(row('Kiểu HP', selectInput(item.hpMode, [
    ['default', 'Mặc định (ẩn)'], ['bar', 'Thanh HP trên đầu'], ['fixed', 'Thanh HP cố định tại 1 điểm']
  ], v => {
    const wasDefault = item.hpMode === 'default';
    item.hpMode = v;
    if (wasDefault || !item.hpBar) item.hpBar = sanitizeHpBar(Object.assign({}, item.hpBar || {}, { auto: false }));   // chọn kiểu thanh máu mới → mặc định màu xanh lá cố định
    if (v === 'fixed' && item.hpBar.x == null) { item.hpBar.x = Math.round(item.x); item.hpBar.y = Math.round(item.y - item.h / 2 - 40); }
    renderInspector();
  })));
  renderHpBarSection(root, item);
  root.appendChild(row('Bất tử (s)', numInput(item.iframe, v => item.iframe = Math.max(0, v), 0.1, 0)));

  /* ============ BIẾN (EVENTS) ============ */
  renderVarsPanel(root);
  root.appendChild(sectionHeader('Biến (Sự kiện → Hành động)'));
  if (!item.events) item.events = [];
  const evList = el('div');
  item.events.forEach((ev, i) => evList.appendChild(renderEventCard(item, ev, i)));
  root.appendChild(evList);

  const addEv = el('button', 'btn accent', '＋ Thêm sự kiện');
  addEv.style.width = '100%'; addEv.style.marginTop = '4px';
  addEv.onclick = () => {
    item.events.push({
      id: uid(),
      trigger: 'onShoot',
      triggerParams: {},
      delay: 0,
      action: 'shakeScreen',
      actionParams: { intensity: 10, duration: 0.5 }
    });
    renderInspector(); renderLayers(); scheduleSave();
  };
  root.appendChild(addEv);

  if (item.events.length) {
    const hint = el('div', 'ev-hint');
    hint.style.marginTop = '8px';
    hint.innerHTML = 'Ví dụ: <b>Bắn đạn</b> → <b>sau 3s</b> → <b>rung màn hình</b>.<br>' +
                     'Biến chỉ chạy khi bấm <b>▶ Chạy</b>.';
    root.appendChild(hint);
  }

  const delRow = el('div'); delRow.style.cssText = 'display:flex;gap:8px;';
  const cpy = el('button', 'btn full', '⧉ Sao chép ' + (isBot ? 'bot' : 'NV'));
  cpy.onclick = () => duplicateItem(item.id);
  const del = el('button', 'btn danger full', 'Xoá ' + (isBot ? 'bot' : 'NV'));
  del.onclick = () => deleteItem(item.id);
  cpy.style.cssText = del.style.cssText = 'flex:1;width:auto;';
  delRow.append(cpy, del);
  root.appendChild(delRow);
}

function nativeSize(it) {   // kích thước gốc của ảnh đầu tiên (idle/default)
  const A = it.animations || {};
  const order = (it.kind === 'sprite' ? ['idle', 'default'] : ['default']).concat(Object.keys(A));
  for (const k of order) { const a = A[k], f = a && a.frames && a.frames[0]; if (f && f.img && f.img.naturalWidth) return { w: f.img.naturalWidth, h: f.img.naturalHeight }; }
  const t = it.tex && it.tex.all; if (t && t.img && t.img.naturalWidth) return { w: t.img.naturalWidth, h: t.img.naturalHeight };
  return null;
}
function rescaleHitboxes(it, ow, oh) {   // đổi W/H → co giãn hitbox (mặc định + riêng từng frame) theo tỉ lệ mới
  if (!(ow > 0) || !(oh > 0) || !(it.w > 0) || !(it.h > 0)) return;
  const kx = it.w / ow, ky = it.h / oh; if (Math.abs(kx - 1) < 1e-9 && Math.abs(ky - 1) < 1e-9) return;
  const sc = a => { if (a) for (const h of a) { h.ox *= kx; h.w *= kx; h.oy *= ky; h.h *= ky; } };
  sc(it.hitboxes);
  for (const f of collectFrameObjs(it)) sc(f.hitboxes);
  if (it.kind === 'sprite' && it.hb && it.hitboxes && it.hitboxes.length) { it.hb.ox *= kx; it.hb.hw *= kx; it.hb.oy *= ky; it.hb.hh *= ky; }
}
function applyUnified(it, recalc) {   // tuỳ chọn dự án: W/H = kích thước gốc ảnh × độ to/nhỏ %
  if (!State.opts.unifiedSize || it.isText || (it.kind !== 'sprite' && it.kind !== 'block')) return;
  const nat = nativeSize(it); if (!nat) return;
  if (recalc || !(it.sizePct > 0)) it.sizePct = Math.max(1, Math.round(it.w / nat.w * 1000) / 10);
  it.w = Math.max(4, nat.w * it.sizePct / 100); it.h = Math.max(4, nat.h * it.sizePct / 100);
  if (it.kind === 'sprite' && it.hb && (!it.hitboxes || !it.hitboxes.length)) { it.hb.hw = it.w / 2; it.hb.hh = it.h / 2; }
}
function sizeSection(root, item, wh) {   // wh(): thêm lưới W/H cũ khi chưa gộp
  root.appendChild(sectionHeader('Kích thước'));
  const nat = State.opts.unifiedSize ? nativeSize(item) : null;
  if (nat) {
    applyUnified(item);
    root.appendChild(row('Độ to/nhỏ (%)', numInput(item.sizePct, v => { const ow = item.w, oh = item.h; item.sizePct = Math.max(1, Math.min(5000, v)); applyUnified(item); rescaleHitboxes(item, ow, oh); }, 5, 1)));
    root.appendChild(el('div', 'ev-hint', 'Ảnh gốc ' + nat.w + '×' + nat.h + ' → đang ' + Math.round(item.w) + '×' + Math.round(item.h) + ' (100% = đúng kích thước ảnh).'));
  } else {
    wh();
    if (State.opts.unifiedSize) root.appendChild(el('div', 'ev-hint', 'Chưa có ảnh nên giữ W/H. Có ảnh rồi sẽ tự chuyển sang độ to/nhỏ (%).'));
  }
}
function renderBlockInspector(root, item, sc) {   // sc = {} khi là khối trên màn hình Menu/Game Over
  root.appendChild(el('div', 'ins-head', item.isText ? 'Text' : 'Khối'));
  root.appendChild(row('Tên', textInput(item.name, v => { item.name = v; renderLayers(); })));
  root.appendChild(row('X', numInput(Math.round(item.x), v => item.x = v, 1)));
  root.appendChild(row('Y', numInput(Math.round(item.y), v => item.y = v, 1)));
  if (item.isText) { root.appendChild(sectionHeader('Kích thước')); root.appendChild(el('div', 'ev-hint', 'Hộp chữ tự vừa khít nội dung: ' + Math.round(item.w) + '×' + Math.round(item.h) + ' (đổi bằng cỡ chữ / font / số chữ mỗi dòng).')); }
  else sizeSection(root, item, () => {
    const sg = el('div', 'grid4');
    sg.appendChild(row('W', numInput(item.w, v => { const ow = item.w, oh = item.h; item.w = Math.max(4, v); rescaleHitboxes(item, ow, oh); }, 1, 4)));
    sg.appendChild(row('H', numInput(item.h, v => { const ow = item.w, oh = item.h; item.h = Math.max(4, v); rescaleHitboxes(item, ow, oh); }, 1, 4)));
    root.appendChild(sg);
  });

  if (!item.isText && !sc) { root.appendChild(sectionHeader('Hitbox'));
  root.appendChild(hitboxButton(item)); }

  if (!sc) {
  root.appendChild(sectionHeader('Thuộc tính'));
  root.appendChild(row('Rắn (đất/tường)', checkbox(item.solid,  v => item.solid  = v)));
  root.appendChild(row('Gây sát thương',  checkbox(item.hazard, v => item.hazard = v)));
  root.appendChild(row('Sát thương khối gây ra', numInput(item.hazardDmg != null ? item.hazardDmg : 10, v => item.hazardDmg = Math.max(0, v), 1, 0)));
  }

  if (item.isText) renderTextSection(root, item); else {
  root.appendChild(sectionHeader('Animation (bầu trời, mây…)'));
  if (!item.animations) item.animations = { default: emptyAnim() };
  if (!item.animations.default) item.animations.default = emptyAnim();
  const ag = el('div', 'anim-grid');
  ag.appendChild(animSlot(item, 'default', 'Animation khối'));
  root.appendChild(ag);

  if (!sc) {
  root.appendChild(sectionHeader('Animation tuỳ chỉnh của khối'));
  const cgb = el('div', 'anim-grid');
  Object.keys(item.animations).filter(k => k.indexOf('custom:') === 0).forEach(k => {
    const w = el('div');
    w.appendChild(animSlot(item, k, k.slice(7)));
    const rm = el('button', 'btn-mini danger', 'Xoá'); rm.style.width = '100%';
    rm.onclick = () => { if (confirm('Xoá animation "' + k.slice(7) + '"?')) { delete item.animations[k]; renderInspector(); scheduleSave(); } };
    w.appendChild(rm); cgb.appendChild(w);
  });
  root.appendChild(cgb);
  const addCB = el('button', 'btn full', '＋ Thêm animation tuỳ chỉnh');
  addCB.onclick = () => {
    const nm = (prompt('Tên animation (chữ, số, _):', 'glow') || '').replace(/[^A-Za-z0-9_]/g, '');
    if (!nm) return;
    if (item.animations['custom:' + nm]) { toast('Tên đã tồn tại', 'err'); return; }
    item.animations['custom:' + nm] = emptyAnim(); renderInspector(); scheduleSave();
  };
  root.appendChild(addCB);
  }

  }

  root.appendChild(sectionHeader('Animation Kỹ Thuật'));
  const tsum = item.techAnim && item.techAnim.steps && item.techAnim.steps.length
    ? (item.techAnim.steps.length + ' bước · ' + RT.techSchedule(item.techAnim, item).total.toFixed(2) + 's · ' + (item.techAnim.enabled ? 'đang bật' : 'đang tắt'))
    : 'Chưa có animation kỹ thuật.';
  root.appendChild(el('div', 'ev-hint', tsum));
  if (sc) root.appendChild(el('div', 'ev-hint', 'Trên màn hình này, khối chạy như khối trong game: kích hoạt (hiện ra / bấm vào khối / tín hiệu / biến), hành động (rung màn, animation tuỳ chỉnh, tín hiệu, hiện/ẩn, biến, âm thanh, đổi thuộc tính, chạy khối khác) đều có tác dụng. Hành động chỉ nhắm được các khối cùng màn hình này; nhân vật và khối của game đứng yên phía sau.'));
  const tbtn = el('button', 'btn accent full', 'Mở Animation Kỹ Thuật');
  tbtn.onclick = () => openTechModal(item);
  root.appendChild(tbtn);

  if (!item.isText) {
  root.appendChild(sectionHeader('Texture tĩnh'));
  const grid = el('div', 'anim-grid');
  ['all', 'top', 'bottom', 'left', 'right'].forEach(k => grid.appendChild(texSlot(item, k)));
  root.appendChild(grid);
  }

  if (!sc) {
  const del = el('button', 'btn danger full', item.isText ? 'Xoá text' : 'Xoá khối');
  del.onclick = () => deleteItem(item.id);
  root.appendChild(del);
  }
}

/* ============================================================
   UI INSPECTOR
   ============================================================ */
function keyLabel(k) {
  const M = { ' ': 'Space', ArrowLeft: '◀', ArrowRight: '▶', ArrowUp: '▲', ArrowDown: '▼', Control: 'Ctrl', Escape: 'Esc', Backspace: '⌫' };
  return M[k] || ((k && k.length === 1) ? k.toUpperCase() : (k || '?'));
}
const KB_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
  ['Shift', 'Control', 'Alt', ' ', 'Enter', 'Escape', 'Tab', 'Backspace'],
  ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'],
  ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']
];
function openKeyPicker(cur, def, cb) {   // bàn phím ảo: chọn phím PC sẽ được ấn thật khi ấn nút
  const old = document.getElementById('keyModal'); if (old) old.remove();
  const m = el('div', 'modal show'); m.id = 'keyModal';
  const box = el('div', 'modal-box'); box.style.maxWidth = '640px';
  box.appendChild(el('h3', null, 'Chọn phím cho nút'));
  box.appendChild(el('p', null, 'Bấm 1 phím trên bàn phím ảo. Trong game, ấn nút này sẽ ấn phím đó thật (thay hẳn chức năng cũ của nút). Hiện tại: ' + keyLabel(cur)));
  const close = () => m.remove();
  const choose = (k) => { close(); cb(k); };
  const mkKey = (k, text) => {
    const b = el('button', 'btn' + (k === cur ? ' primary' : ''), text || keyLabel(k));
    b.style.minWidth = (k.length > 1 && k !== text) || k === ' ' ? '58px' : '38px';
    b.style.padding = '10px 6px';
    b.onclick = () => choose(k);
    return b;
  };
  for (const r of KB_ROWS) {
    const d = el('div'); d.style.cssText = 'display:flex;gap:4px;justify-content:center;flex-wrap:wrap;margin-bottom:4px;';
    for (const k of r) d.appendChild(mkKey(k));
    box.appendChild(d);
  }
  const sp = el('div'); sp.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px;';
  sp.appendChild(mkKey('Fire', 'Fire (nút bắn)'));
  const ci = el('input', 'inp'); ci.type = 'text'; ci.placeholder = 'Tên phím riêng (vd B1)'; ci.style.maxWidth = '170px';
  const cok = el('button', 'btn accent', 'Dùng tên này');
  cok.onclick = () => { const v = ci.value.trim(); if (v) choose(v); };
  sp.appendChild(ci); sp.appendChild(cok);
  box.appendChild(sp);
  const act = el('div', 'modal-actions');
  const bd = el('button', 'btn', 'Mặc định (' + keyLabel(def) + ')'); bd.onclick = () => choose(def);
  const bc = el('button', 'btn', 'Đóng'); bc.onclick = close;
  act.appendChild(bd); act.appendChild(bc); box.appendChild(act);
  m.appendChild(box);
  m.onclick = (e) => { if (e.target === m) close(); };
  document.body.appendChild(m);
}
async function importUIBtnImg(b, st) {
  const files = await pickFiles({ accept: 'image/*' });
  if (!files.length) return;
  const url = await readAsDataURL(files[0]);
  const img = url ? await loadImage(url) : null;
  if (!img) { toast('Không tải được ảnh', 'err'); return; }
  if (!b.imgs) b.imgs = { up: null, down: null };
  b.imgs[st] = { url, img };
  renderInspector(); scheduleSave(); toast('Đã import ảnh nút', 'ok');
}
function uiImgRow(b, st, label) {
  const r = el('div', 'row');
  r.appendChild(el('span', null, label));
  const e = b.imgs && b.imgs[st];
  const pv = el('div', 'anim-prev'); pv.style.cssText += 'flex:0 0 44px;height:32px;';
  if (e && e.url) { const im = el('img'); im.src = e.url; pv.appendChild(im); }
  r.appendChild(pv);
  const imp = el('button', 'btn-mini', e && e.url ? 'Đổi ảnh' : 'Import ảnh');
  imp.onclick = () => importUIBtnImg(b, st);
  r.appendChild(imp);
  if (e && e.url) {
    const del = el('button', 'btn-mini danger', 'Xoá');
    del.onclick = () => { b.imgs[st] = null; renderInspector(); scheduleSave(); };
    r.appendChild(del);
  }
  return r;
}
function uiBtnEditor(root, b, title, defKey, custom) {   // form chung cho nút chính và nút tùy chỉnh
  root.appendChild(sectionHeader(title));
  root.appendChild(row('Hiện nút', checkbox(b.show !== false, v => b.show = v)));
  if (custom) root.appendChild(row('Nhãn', textInput(b.label, v => b.label = v)));
  const kb = el('button', 'btn', 'Phím: ' + keyLabel(b.key)); kb.style.flex = '1';
  kb.onclick = () => openKeyPicker(b.key, defKey, k => { b.key = k; renderInspector(); scheduleSave(); });
  root.appendChild(row('Phím PC', kb));
  const g = el('div', 'grid4'); g.style.gridTemplateColumns = 'minmax(0,1fr) minmax(0,1fr)';
  g.appendChild(row('X', numInput(b.x, v => b.x = v, 2)));
  g.appendChild(row('Y', numInput(b.y, v => b.y = v, 2)));
  g.appendChild(row('W', numInput(b.w, v => b.w = Math.max(16, v), 2, 16)));
  g.appendChild(row('H', numInput(b.h, v => b.h = Math.max(16, v), 2, 16)));
  root.appendChild(g);
  root.appendChild(row('Hình dạng', selectInput(b.shape, [['circle', 'Tròn / Elip'], ['rect', 'Chữ nhật'], ['round', 'Chữ nhật bo góc']], v => b.shape = v)));
  root.appendChild(uiImgRow(b, 'up', 'Chưa ấn'));
  root.appendChild(uiImgRow(b, 'down', 'Đang ấn'));
}
function serializeUI(ui) { return JSON.parse(JSON.stringify(ui, (k, v) => (k === 'img' || (k.length > 1 && k[0] === '_')) ? undefined : v)); }

function camItem() {   // "vật thể" giả đại diện cho camera để dùng lại cửa sổ Animation Kỹ Thuật
  if (!State._camItem) {
    const o = { kind: 'camera', name: 'Camera', x: VW / 2, y: VH / 2, w: VW, h: VH, animations: {} };
    Object.defineProperty(o, 'techAnim', { get: () => State.camAnim, set: v => { State.camAnim = v; }, enumerable: false });
    State._camItem = o;
  }
  return State._camItem;
}
function newCamAnim() { const a = newTechAnim(); a.fadeColor = '#000000'; return a; }
function sanitizeCam(t) {
  const o = sanitizeTech(t); if (!o) return null;
  if (o.trigger.type === 'touch') o.trigger.type = 'start';
  if (!o.fadeColor) o.fadeColor = '#000000';
  return o;
}
function renderCamInspector(root) {
  root.appendChild(el('div', 'ins-head', 'Camera'));
  const ta = State.camAnim;
  const sum = ta && ta.steps && ta.steps.length
    ? (ta.steps.length + ' bước · ' + RT.techSchedule(ta, null).total.toFixed(2) + 's · ' + (ta.enabled ? 'đang bật' : 'đang tắt'))
    : 'Chưa có animation camera.';
  root.appendChild(el('div', 'ev-hint', sum));
  const b = el('button', 'btn accent full', 'Mở Animation Camera');
  b.onclick = () => { if (!State.camAnim) { State.camAnim = newCamAnim(); scheduleSave(); } openTechModal(camItem()); };
  root.appendChild(b);
  root.appendChild(el('div', 'ev-hint', 'Camera chỉ có 1 chuỗi duy nhất: phóng to/thu nhỏ, xoay, dời vị trí, rung, fade màn hình, viền điện ảnh; hành động: bật/tắt bám NV, đổi NV bám, độ mượt bám, giới hạn vùng, tín hiệu, âm thanh, biến… Nút điều khiển (UI) luôn đứng yên.'));
  if (ta) {
    const d = el('button', 'btn danger full', 'Xoá animation camera');
    d.style.marginTop = '8px';
    d.onclick = () => { if (confirm('Xoá toàn bộ animation camera?')) { State.camAnim = null; renderInspector(); scheduleSave(); } };
    root.appendChild(d);
  }
}

async function mediaAddFiles(files, getM, setM) {
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const frames = [];
  for (const f of files) { const url = await readAsDataURL(f.blob || f); const img = url ? await loadImage(url) : null; if (img) frames.push({ url, img }); }
  if (!frames.length) { toast('Không nạp được ảnh nào', 'err'); return; }
  const cur = getM() || { frames: [], fps: 8, loop: true };
  cur.frames = cur.frames.concat(frames); setM(cur);
  renderInspector(); scheduleSave(); toast('Đã thêm ' + frames.length + ' ảnh', 'ok');
}
function mediaEditor(root, label, getM, setM) {   // 1 ảnh = ảnh tĩnh, nhiều ảnh = animation (FPS, lặp)
  const m = getM();
  const r = el('div', 'row'); r.appendChild(el('span', null, label));
  const pv = el('div', 'anim-prev'); pv.style.cssText += 'flex:0 0 44px;height:32px;';
  if (m && m.frames[0] && m.frames[0].url) { const im = el('img'); im.src = m.frames[0].url; pv.appendChild(im); }
  r.appendChild(pv);
  const imp = el('button', 'btn-mini', m ? 'Thêm ảnh' : 'Import ảnh');
  imp.onclick = async () => { const f = await pickFiles({ accept: 'image/*', multiple: true }); if (f.length) mediaAddFiles(f, getM, setM); };
  r.appendChild(imp);
  const zp = el('button', 'btn-mini', 'ZIP');
  zp.onclick = async () => {
    const f = await pickFiles({ accept: '.zip,application/zip,*/*' }); if (!f.length) return;
    try { const fl = await unzipImages(f[0]); if (!fl.length) { toast('ZIP không có ảnh', 'err'); return; } mediaAddFiles(fl, getM, setM); }
    catch (e) { toast('ZIP lỗi: ' + ((e && e.message) || e), 'err', 4000); }
  };
  r.appendChild(zp);
  if (m) { const del = el('button', 'btn-mini danger', 'Xoá'); del.onclick = () => { setM(null); renderInspector(); scheduleSave(); }; r.appendChild(del); }
  root.appendChild(r);
  if (m && m.frames.length > 1) {
    root.appendChild(row('  ' + m.frames.length + ' ảnh · FPS', numInput(m.fps, v => m.fps = Math.max(0.1, Math.min(60, v)), 1, 0.1)));
    root.appendChild(row('  Lặp lại', checkbox(m.loop !== false, v => m.loop = v)));
  }
}
function scrBtnDefault(act, label, x, y) { return { id: uid(), type: 'button', x, y, w: 150, h: 46, shape: 'round', label, action: act, size: 18, color: '#ffffff', fontId: '', labelOnImg: false, imgs: { up: null, down: null } }; }
function renderScreenInspector(root, k) {
  const scr = State.ui.screens[k], isOver = k === 'over';
  root.appendChild(sectionHeader(isOver ? 'Màn hình Game Over' : 'Màn hình chờ (Menu)'));
  root.appendChild(row('Bật màn hình này', checkbox(scr.enabled, v => {
    scr.enabled = v;
    if (v && !scr.objects.length) {
      if (isOver) { scr.objects.push(scrBtnDefault('restart', 'Làm lại', VW / 2 - 90, VH / 2 + 60), scrBtnDefault('menu', 'Về Menu', VW / 2 + 90, VH / 2 + 60)); }
      else scr.objects.push(scrBtnDefault('start', 'Bắt đầu', VW / 2, VH / 2 + 40));
    }
    renderInspector();
  })));
  root.appendChild(el('div', 'ev-hint', isOver ? 'Bật: khi nhân vật chính chết, sau vài giây hiện màn hình này (game dừng lại ở cảnh cuối).' : 'Bật: game mở ra màn hình này trước; bấm nút "Vào game" mới bắt đầu chạy (nhạc nền cũng bắt đầu lúc đó).'));
  if (isOver) root.appendChild(row('Hiện sau khi chết (giây)', numInput(scr.delay, v => scr.delay = Math.max(0, Math.min(30, v)), 0.5, 0)));
  mediaEditor(root, 'Background', () => scr.bg, m => scr.bg = m);
  root.appendChild(el('div', 'ev-hint', 'Background phủ kín màn hình (giữ tỉ lệ ảnh, cắt phần thừa). 1 ảnh = ảnh tĩnh; nhiều ảnh = animation (chỉnh FPS).'));
  if (!scr.music) scr.music = [];
  root.appendChild(sectionHeader('Nhạc của màn hình này (' + scr.music.length + ')'));
  scr.music.forEach((t, i) => {
    const c = el('div'); c.style.cssText = 'border:1px solid #262d3f;padding:6px;margin-bottom:6px;';
    c.appendChild(row('Tên', textInput(t.name, v => { t.name = v; })));
    c.appendChild(row('Âm lượng (%)', numInput(Math.round(t.volume * 100), v => { t.volume = clamp(v, 0, 100) / 100; }, 5, 0, 100)));
    c.appendChild(row('Lặp', selectInput(t.loop, [['infinite', 'Vô hạn'], ['count', 'Số lần']], v => { t.loop = v; renderInspector(); })));
    if (t.loop === 'count') c.appendChild(row('Số lần', numInput(t.loopCount, v => { t.loopCount = Math.max(1, Math.round(v)); }, 1, 1)));
    c.appendChild(row('Fade in (s)', numInput(t.fadeIn, v => { t.fadeIn = Math.max(0, v); }, 0.5, 0)));
    c.appendChild(row('Fade out khi rời màn hình (s)', numInput(t.fadeOut, v => { t.fadeOut = Math.max(0, v); }, 0.5, 0)));
    const bar = el('div'); bar.style.cssText = 'display:flex;gap:6px;margin-top:4px;';
    const pv = el('button', 'btn-mini', 'Nghe thử'); pv.style.flex = '1';
    pv.onclick = () => {
      const same = bgmPrev && bgmPrev.t === t; stopBgmPreview(); if (same) return;
      const a = new Audio(t.url); a.volume = t.volume;
      const p = a.play(); if (p && p.catch) p.catch(() => toast('Không phát được file này', 'err'));
      bgmPrev = { a, t };
    };
    const dl = el('button', 'btn-mini danger', 'Xoá'); dl.style.flex = '1';
    dl.onclick = () => { stopBgmPreview(); scr.music.splice(i, 1); renderInspector(); scheduleSave(); };
    bar.appendChild(pv); bar.appendChild(dl); c.appendChild(bar); root.appendChild(c);
  });
  const addM = el('button', 'btn full', '＋ Thêm nhạc cho màn hình này');
  addM.onclick = async () => {
    const f = await pickFiles({ accept: 'audio/*,.mp3,.ogg,.wav,.m4a' }); if (!f[0]) return;
    if (f[0].size > 12e6 && !confirm('File nhạc lớn (' + fmtSize(f[0].size) + '). Vẫn import?')) return;
    const url = await readAsDataURL(f[0]); if (!url) { toast('Không đọc được file nhạc', 'err'); return; }
    scr.music.push({ id: uid(), name: f[0].name.replace(/\.[^.]+$/, ''), url, volume: 0.8, loop: 'infinite', loopCount: 1, fadeIn: 0, fadeOut: 0.5 });
    renderInspector(); scheduleSave();
  };
  root.appendChild(addM);
  root.appendChild(el('div', 'ev-hint', 'Nhạc phát khi màn hình này hiện ra và tự dừng (fade out) khi rời đi. Lưu ý: trình duyệt chỉ cho phát âm thanh sau khi người chơi chạm màn hình ít nhất 1 lần, nên nhạc Menu có thể chỉ bắt đầu sau cú chạm đầu tiên.'));
  root.appendChild(sectionHeader('Nút & vật thể (' + scr.objects.length + ') — bấm thẻ để mở thuộc tính, nhấn giữ để kéo đổi lớp'));
  const grid = el('div', 'scr-grid'); grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;padding:6px 2px 10px;';
  for (let i = scr.objects.length - 1; i >= 0; i--) {
    const o = scr.objects[i], sel = !!(State.uiSelected && State.uiSelected.kind === 'scr' && State.uiSelected.key === o.id);
    grid.appendChild(scrCardEl(scr, o, sel, () => { if (sel) State.uiSelected = null; else scrSelect(o); renderInspector(); }));   // bấm lại thẻ đang mở = thu gọn
  }
  root.appendChild(grid);
  let anySel = false;
  scr.objects.forEach((o, i) => {
    const sel = State.uiSelected && State.uiSelected.kind === 'scr' && State.uiSelected.key === o.id;
    if (!sel) return;
    anySel = true;
    const card = el('div'); card.style.cssText = 'background:#0d1017;border:1px solid ' + (sel ? '#ffb86b' : '#262d3f') + ';padding:6px;margin-bottom:6px;';
    const hd = el('button', 'btn-mini', '▲ Thu gọn · ' + (o.type === 'button' ? 'Nút: ' + (o.label || '') : o.type === 'block' ? (o.isText ? 'Text: ' : 'Khối: ') + (o.name || '') : 'Ảnh / vật thể ' + (i + 1))); hd.style.cssText += 'width:100%;margin-bottom:4px;text-align:left;';
    hd.onclick = () => { State.uiSelected = null; renderInspector(); };
    card.appendChild(hd);
    if (o.type === 'button') {
      card.appendChild(row('Nhãn', textInput(o.label, v => o.label = v)));
      card.appendChild(row('Khi bấm', selectInput(o.action, isOver ? [['restart', 'Làm lại'], ['menu', 'Về Menu chính']] : [['start', 'Vào game']], v => o.action = v)));
      card.appendChild(row('Hình dạng', selectInput(o.shape, [['circle', 'Tròn / Elip'], ['rect', 'Chữ nhật'], ['round', 'Chữ nhật bo góc']], v => o.shape = v)));
      card.appendChild(row('Cỡ chữ nhãn', numInput(o.size, v => o.size = Math.max(6, Math.min(120, v)), 1, 6)));
      card.appendChild(row('Màu chữ nhãn', colorInput(o.color, v => o.color = v)));
      fontPicker(card, 'Font nhãn', () => o.fontId, id => { o.fontId = id; renderInspector(); });
      card.appendChild(row('Hiện chữ nhãn lên trên ảnh nút', checkbox(!!o.labelOnImg, v => { o.labelOnImg = v; })));
    }
    if (o.type === 'block') { if (sel) renderBlockInspector(card, o, {}); else card.appendChild(el('div', 'ev-hint', 'Chạm tên để mở thuộc tính.')); }
    else {
    const g = el('div', 'grid4'); g.style.gridTemplateColumns = 'minmax(0,1fr) minmax(0,1fr)';
    g.appendChild(row('X', numInput(Math.round(o.x), v => o.x = v, 2)));
    g.appendChild(row('Y', numInput(Math.round(o.y), v => o.y = v, 2)));
    g.appendChild(row('W', numInput(Math.round(o.w), v => o.w = Math.max(8, v), 2, 8)));
    g.appendChild(row('H', numInput(Math.round(o.h), v => o.h = Math.max(8, v), 2, 8)));
    card.appendChild(g);
    if (o.type === 'button') {
      mediaEditor(card, 'Chưa ấn', () => o.imgs.up, m => o.imgs.up = m);
      mediaEditor(card, 'Đang ấn', () => o.imgs.down, m => o.imgs.down = m);
    } else mediaEditor(card, 'Ảnh / Animation', () => o.media, m => o.media = m);
    }
    const bx = el('div'); bx.style.cssText = 'display:flex;gap:6px;margin-top:4px;';
    const mv = (d) => { const j = i + d; if (j < 0 || j >= scr.objects.length) return; const t = scr.objects[i]; scr.objects[i] = scr.objects[j]; scr.objects[j] = t; renderInspector(); scheduleSave(); };
    const up = el('button', 'btn-mini', 'Lên lớp trên'); up.style.flex = '1'; up.onclick = () => mv(1);
    const dn = el('button', 'btn-mini', 'Xuống lớp dưới'); dn.style.flex = '1'; dn.onclick = () => mv(-1);
    const del = el('button', 'btn-mini danger', 'Xoá'); del.style.flex = '1'; del.onclick = () => { scr.objects.splice(i, 1); State.uiSelected = null; renderInspector(); scheduleSave(); };
    bx.appendChild(up); bx.appendChild(dn); bx.appendChild(del); card.appendChild(bx);
    root.appendChild(card);
    if (State._scrScroll) { State._scrScroll = false; setTimeout(() => { try { grid.scrollIntoView({ block: 'start' }); } catch (_) {} }, 0); }
  });
  if (!anySel) root.appendChild(el('div', 'ev-hint', 'Bấm một thẻ (hoặc chạm vật thể trên màn hình) để mở bảng thuộc tính. Thêm Nút / Ảnh / Khối / Text bằng các nút bên dưới hoặc dấu ＋ ở thanh dưới màn hình.'));
  for (const [t, label, cls] of [['button', '＋ Thêm nút', 'btn accent full'], ['image', '＋ Thêm ảnh / vật thể', 'btn full'], ['block', '＋ Thêm khối', 'btn full'], ['text', '＋ Thêm Text', 'btn full']]) {   // nút thêm cũ giữ nguyên (thanh thẻ phía dưới có ＋ làm cùng việc)
    const bt = el('button', cls, label); if (t !== 'button') bt.style.marginTop = '6px'; bt.onclick = () => scrAddObject(t); root.appendChild(bt);
  }
  const rp = el('button', 'btn full', '↻ Chạy lại animation (xem thử)'); rp.style.marginTop = '6px'; rp.onclick = () => { State.uiScrT0 = performance.now(); }; root.appendChild(rp);
  const rs = el('button', 'btn danger full', '↺ Reset màn hình này'); rs.style.marginTop = '6px';
  rs.onclick = () => { if (!confirm('Xoá hết nội dung màn hình này?')) return; State.ui.screens[k] = RT.defaultScreens()[k]; State.uiSelected = null; renderInspector(); scheduleSave(); };
  root.appendChild(rs);
}
function renderUIInspector(root) {
  const ui = State.ui;
  root.appendChild(el('div', 'ins-head', 'Giao diện'));
  root.appendChild(row('Màn hình', selectInput(State.uiScreen || 'hud', [['hud', 'Điều khiển (HUD)'], ['menu', 'Màn hình chờ (Menu)'], ['over', 'Game Over']], v => { State.uiScreen = v; State.uiSelected = null; renderInspector(); })));
  if (State.uiScreen && State.uiScreen !== 'hud') { renderScreenInspector(root, State.uiScreen); return; }
  root.appendChild(sectionHeader('Điều khiển'));
  root.appendChild(row('Kiểu', selectInput(ui.mode, [
    ['arrows', 'Nút mũi tên'], ['joystick', 'Joystick']
  ], v => { ui.mode = v; renderInspector(); })));

  const MAINS = ui.mode === 'arrows'
    ? [['left', 'Nút ◀'], ['right', 'Nút ▶'], ['jump', 'Nút ▲'], ['down', 'Nút ▼'], ['fire', 'Nút Bắn']]
    : [['jump', 'Nút nhảy'], ['down', 'Nút ▼'], ['fire', 'Nút bắn']];
  if (ui.mode === 'joystick') {
    root.appendChild(sectionHeader('Joystick base'));
    const g1 = el('div', 'grid4');
    g1.appendChild(row('X', numInput(ui.layout.joyBase.x, v => ui.layout.joyBase.x = v, 2)));
    g1.appendChild(row('Y', numInput(ui.layout.joyBase.y, v => ui.layout.joyBase.y = v, 2)));
    g1.appendChild(row('R', numInput(ui.layout.joyBase.r, v => ui.layout.joyBase.r = Math.max(20, v), 2, 20)));
    root.appendChild(g1);
    root.appendChild(sectionHeader('Joystick knob'));
    const g2 = el('div', 'grid4');
    g2.appendChild(row('R', numInput(ui.layout.joyKnob.r, v => ui.layout.joyKnob.r = Math.max(8, v), 1, 8)));
    root.appendChild(g2);
  }
  for (const [key, label] of MAINS) uiBtnEditor(root, ui.layout[key], label, RT.UI_MAIN_DEF[key].key, false);

  root.appendChild(sectionHeader('Nút tùy chỉnh'));
  (ui.buttons || []).forEach((b, i) => {
    const item = el('div');
    item.style.cssText = 'background:#0d1017;border:1px solid #262d3f;padding:6px;margin-bottom:6px;';
    uiBtnEditor(item, b, 'Nút ' + (i + 1), 'Fire', true);
    const del = el('button', 'btn-mini danger', 'Xoá');
    del.style.width = '100%'; del.style.padding = '6px';
    del.onclick = () => { ui.buttons.splice(i, 1); renderInspector(); scheduleSave(); };
    item.appendChild(del);
    root.appendChild(item);
  });
  const addB = el('button', 'btn accent full', '＋ Thêm nút tùy chỉnh');
  addB.style.marginTop = '6px';
  addB.onclick = () => {
    ui.buttons.push({ id: uid(), label: 'Nút', key: 'Fire', x: VW/2, y: 60, w: 80, h: 40, shape: 'round', show: true, imgs: { up: null, down: null } });
    renderInspector(); scheduleSave();
  };
  root.appendChild(addB);

  const reset = el('button', 'btn danger full', '↺ Reset UI về mặc định');
  reset.onclick = () => { const sc = State.ui.screens; State.ui = RT.defaultUI(); State.ui.screens = sc; renderInspector(); scheduleSave(); };   // giữ nguyên Menu / Game Over
  root.appendChild(reset);
}

/* ============================================================
   CRUD
   ============================================================ */
function pushItem(it) {   // khối/Text mới mặc định nằm dưới nhân vật/bot (như trước), kéo thẻ để đổi
  if (it.kind === 'block') { const k = State.items.findIndex(x => x.kind === 'sprite'); if (k >= 0) { State.items.splice(k, 0, it); return; } }
  State.items.push(it);
}
function addSprite() {
  const s = makeSprite({});
  State.items.push(s); State.selectedId = s.id; State.tab = 'scene';
  document.getElementById('btnUI').classList.remove('on');
  refreshAll(); scheduleSave(); toast('Đã thêm nhân vật', 'ok');
}
function addBot() {
  const b = makeBot({});
  State.items.push(b); State.selectedId = b.id; State.tab = 'scene';
  document.getElementById('btnUI').classList.remove('on');
  refreshAll(); scheduleSave(); toast('Đã thêm bot', 'ok');
}
const fontLoaded = new Map();   // id -> url đã nạp vào document.fonts
function loadFontFace(f) {
  if (!f || !f.url || fontLoaded.get(f.id) === f.url) return Promise.resolve();
  fontLoaded.set(f.id, f.url);
  try {
    const ff = new FontFace('mnhr_' + f.id, 'url("' + f.url + '")');
    return ff.load().then(() => { document.fonts.add(ff); refreshTextSizes(); }).catch(() => { fontLoaded.delete(f.id); toast('Không nạp được font ' + f.name, 'err', 3500); });
  } catch (e) { fontLoaded.delete(f.id); return Promise.resolve(); }
}
async function importFont(cb) {   // import font .ttf / .otf vào thư viện font của dự án
  const files = await pickFiles({ accept: '.ttf,.otf,font/ttf,font/otf' });
  if (!files.length) return;
  const nm = files[0].name, ext = /\.otf$/i.test(nm) ? 'otf' : (/\.ttf$/i.test(nm) ? 'ttf' : '');
  if (!ext) { toast('Chỉ nhận font .ttf hoặc .otf', 'err', 3500); return; }
  const url = await readAsDataURL(files[0]);
  if (!url) { toast('Không đọc được font', 'err'); return; }
  const f = { id: uid(), name: nm.replace(/\.[^.]+$/, ''), ext, url };
  State.fonts.push(f);
  await loadFontFace(f);
  if (cb) cb(f);
  renderInspector(); scheduleSave(); toast('Đã import font ' + f.name, 'ok');
}
function fontOptions() { return [['', 'Mặc định (hệ thống)']].concat(State.fonts.map(f => [f.id, f.name])); }
function fontPicker(root, label, getId, setId) {   // chọn font + import + xoá (dùng chung cho Text và số HP)
  root.appendChild(row(label, selectInput(getId() || '', fontOptions(), v => { setId(v); scheduleSave(); })));
  const bx = el('div'); bx.style.cssText = 'display:flex;gap:6px;margin:2px 0 6px;';
  const imp = el('button', 'btn-mini', 'Import font (.ttf/.otf)'); imp.style.flex = '1';
  imp.onclick = () => importFont(f => setId(f.id));
  bx.appendChild(imp);
  if (getId() && State.fonts.some(f => f.id === getId())) {
    const del = el('button', 'btn-mini danger', 'Xoá font này');
    del.onclick = () => {
      const id = getId(); if (!confirm('Xoá font này khỏi dự án? Mọi chỗ đang dùng sẽ về font mặc định.')) return;
      State.fonts = State.fonts.filter(f => f.id !== id);
      for (const it of State.items) { if (it.txt && it.txt.fontId === id) it.txt.fontId = ''; if (it.hpBar && it.hpBar.fontId === id) it.hpBar.fontId = ''; }
      refreshTextSizes(); renderInspector(); scheduleSave();
    };
    bx.appendChild(del);
  }
  root.appendChild(bx);
}
let _scratch = null;
function refreshTextSize(it) {   // hộp chữ = vừa khít nội dung (dùng cho va chạm / chọn / Animation Kỹ Thuật)
  if (!it || !it.isText) return;
  _scratch = _scratch || document.createElement('canvas').getContext('2d');
  const L = RT.textLayout(_scratch, it);
  it.w = Math.max(4, Math.ceil(L.w)); it.h = Math.max(4, Math.ceil(L.h));
}
function refreshTextSizes() {
  for (const it of State.items) if (it.isText) refreshTextSize(it);
  for (const k of ['menu', 'over']) for (const o of State.ui.screens[k].objects) if (o.type === 'block' && o.isText) refreshTextSize(o);
}
function sanitizeTxt(t) {
  t = t || {};
  return {
    content: t.content == null ? 'Văn bản' : String(t.content).slice(0, 5000),
    fontId: t.fontId ? String(t.fontId) : '',
    size: Math.max(4, Math.min(400, +t.size || 24)),
    color: /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#ffffff',
    align: ['left', 'center', 'right'].indexOf(t.align) >= 0 ? t.align : 'center',
    lineChars: Math.max(0, Math.min(500, Math.round(+t.lineChars || 0))),
    speed: Math.max(0, Math.min(500, +t.speed || 0))
  };
}
function sanitizeHpBar(h) {
  const legacy = (h == null);   // NV/Bot cũ chưa có cấu hình: giữ kiểu tự đổi màu xanh/cam/đỏ như trước
  h = h || {};
  const col = (v, d) => /^#[0-9a-f]{6}$/i.test(v || '') ? v : d;
  return {
    x: isFinite(+h.x) && h.x != null ? +h.x : null, y: isFinite(+h.y) && h.y != null ? +h.y : null,
    w: Math.max(4, Math.min(2000, +h.w || 52)), h: Math.max(2, Math.min(500, +h.h || 6)),
    auto: legacy ? true : !!h.auto, color: col(h.color, '#3ddc84'), lost: col(h.lost, '#2a1420'),
    numPos: ['center', 'right', 'left'].indexOf(h.numPos) >= 0 ? h.numPos : 'none',
    gap: Math.max(0, Math.min(500, h.gap == null ? 6 : (+h.gap || 0))), fontId: h.fontId ? String(h.fontId) : '',
    size: Math.max(4, Math.min(200, +h.size || 12)), numColor: col(h.numColor, '#ffffff'),
    fmt: h.fmt == null ? '{cur}/{max}' : String(h.fmt).slice(0, 80)
  };
}
function renderHpBarSection(root, item) {   // thanh máu: màu, kích thước, vị trí cố định, số HP
  if (item.hpMode === 'default') { root.appendChild(el('div', 'ev-hint', 'Chọn "Thanh HP trên đầu" hoặc "cố định tại 1 điểm" để chỉnh thanh máu.')); return; }
  const c = item.hpBar = sanitizeHpBar(item.hpBar);
  root.appendChild(sectionHeader('Thanh máu'));
  if (item.hpMode === 'fixed') {
    const g = el('div', 'grid4');
    g.appendChild(row('X', numInput(Math.round(c.x != null ? c.x : item.x), v => c.x = v, 1)));
    g.appendChild(row('Y', numInput(Math.round(c.y != null ? c.y : item.y - item.h / 2 - 40), v => c.y = v, 1)));
    root.appendChild(g);
    root.appendChild(el('div', 'ev-hint', 'Vị trí trong thế giới game (không đi theo nhân vật). Chọn NV/Bot này rồi kéo thanh máu trên màn hình cũng được.'));
  }
  const sg = el('div', 'grid4');
  sg.appendChild(row('Dài', numInput(c.w, v => c.w = Math.max(4, Math.min(2000, v)), 1, 4)));
  sg.appendChild(row('Rộng', numInput(c.h, v => c.h = Math.max(2, Math.min(500, v)), 1, 2)));
  root.appendChild(sg);
  const ckAuto = checkbox(c.auto, v => { c.auto = v; });
  root.appendChild(row('Màu phần máu còn lại', colorInput(c.color, v => { c.color = v; c.auto = false; ckAuto.querySelector('input').checked = false; })));
  root.appendChild(row('Màu phần máu đã mất', colorInput(c.lost, v => c.lost = v)));
  root.appendChild(row('Tự đổi màu theo % máu (xanh/cam/đỏ)', ckAuto));
  root.appendChild(el('div', 'ev-hint', 'Chọn màu "còn lại" thì tự tắt chế độ tự đổi màu. Bật lại ô trên nếu muốn thanh máu đổi xanh → cam → đỏ khi thấp máu.'));
  root.appendChild(sectionHeader('Hiện số HP'));
  root.appendChild(row('Vị trí số', selectInput(c.numPos, [['none', 'Không hiện'], ['center', 'Giữa thanh máu'], ['right', 'Bên phải thanh máu'], ['left', 'Bên trái thanh máu']], v => { c.numPos = v; renderInspector(); })));
  if (c.numPos !== 'none') {
    root.appendChild(row('Cách hiển thị', textInput(c.fmt, v => c.fmt = v.slice(0, 80))));
    root.appendChild(el('div', 'ev-hint', 'Dùng {cur} = HP còn lại, {max} = HP tối đa, {pct} = %. Ví dụ: {cur}/{max} → 50/92 · HP {cur} · {pct}%'));
    if (c.numPos !== 'center') root.appendChild(row('Khoảng cách (px)', numInput(c.gap, v => c.gap = Math.max(0, Math.min(500, v)), 1, 0)));
    root.appendChild(row('Cỡ chữ (px)', numInput(c.size, v => c.size = Math.max(4, Math.min(200, v)), 1, 4)));
    root.appendChild(row('Màu số', colorInput(c.numColor, v => c.numColor = v)));
    fontPicker(root, 'Font số HP', () => c.fontId, id => { c.fontId = id; renderInspector(); });
  }
}
function addText() {
  const n = State.items.filter(i => i.isText).length + 1;
  const b = makeBlock({ name: 'Text ' + n, isText: true, txt: sanitizeTxt({}), solid: false, y: VH / 2 });
  refreshTextSize(b);
  pushItem(b); State.selectedId = b.id; State.tab = 'scene';
  document.getElementById('btnUI').classList.remove('on');
  refreshAll(); scheduleSave(); toast('Đã thêm text', 'ok');
}
function renderTextSection(root, item) {
  const t = item.txt = sanitizeTxt(item.txt);
  root.appendChild(sectionHeader('Nội dung chữ'));
  const ta = el('textarea', 'inp'); ta.rows = 3; ta.value = t.content; ta.style.cssText += 'width:100%;resize:vertical;';
  ta.oninput = () => { t.content = ta.value; refreshTextSize(item); hint.textContent = sizeTxt(); scheduleSave(); };
  root.appendChild(ta);
  const sizeTxt = () => 'Hộp chữ (tự vừa khít): ' + Math.round(item.w) + '×' + Math.round(item.h);
  const hint = el('div', 'ev-hint', sizeTxt());
  const upd = (fn) => (v) => { fn(v); refreshTextSize(item); hint.textContent = sizeTxt(); };
  fontPicker(root, 'Font', () => t.fontId, id => { t.fontId = id; refreshTextSize(item); renderInspector(); });
  root.appendChild(row('Cỡ chữ (px)', numInput(t.size, upd(v => t.size = Math.max(4, Math.min(400, v))), 1, 4)));
  root.appendChild(row('Màu chữ', colorInput(t.color, v => { t.color = v; })));
  root.appendChild(row('Căn lề', selectInput(t.align, [['left', 'Trái'], ['center', 'Giữa'], ['right', 'Phải']], v => { t.align = v; })));
  root.appendChild(row('Số chữ tối đa / dòng', numInput(t.lineChars, upd(v => t.lineChars = Math.max(0, Math.min(500, Math.round(v)))), 1, 0)));
  root.appendChild(el('div', 'ev-hint', '0 = không tự xuống dòng (vẫn xuống dòng khi bạn gõ Enter). Chữ dài sẽ ngắt ở dấu cách gần nhất.'));
  root.appendChild(row('Chạy chữ (chữ/giây)', numInput(t.speed, v => t.speed = Math.max(0, Math.min(500, v)), 1, 0)));
  root.appendChild(el('div', 'ev-hint', '0 = hiện hết chữ ngay. >0 = chữ hiện dần từ lúc bấm Chạy game.'));
  const pv = el('button', 'btn full', '▶ Xem thử chạy chữ'); pv.onclick = () => { item._twT = 0; };
  root.appendChild(pv);
  root.appendChild(hint);
}
function addBlock() {
  const b = makeBlock({});
  pushItem(b); State.selectedId = b.id; State.tab = 'scene';
  document.getElementById('btnUI').classList.remove('on');
  refreshAll(); scheduleSave(); toast('Đã thêm khối', 'ok');
}
function deleteItem(id) {
  const idx = State.items.findIndex(i => i.id === id);
  if (idx < 0) return;
  State.items.splice(idx, 1);
  if (State.selectedId === id) State.selectedId = null;
  refreshAll(); scheduleSave();
}
function selectItem(id) {
  State.selectedId = id; State.uiSelected = null;
  State.tab = 'scene';
  document.getElementById('btnUI').classList.remove('on');
  refreshAll();
}
function refreshAll() { renderLayers(); renderInspector(); }

/* ============================================================
   PLAY / STOP
   ============================================================ */
const SNAP_KEYS = ['x', 'y', 'w', 'h', 'control', 'noPush', 'camera', 'botRange', 'botPatrol', 'speed', 'jumpPower', 'gravity', 'jumpCut', 'hp', 'maxHp', 'hpMode', 'iframe', 'solid', 'hazard', 'hazardDmg', 'sizePct'];
function snapProps(it) {   // chụp thuộc tính lúc thiết kế (hành động "Đổi thuộc tính" sẽ làm đổi chúng khi chạy game)
  const o = { f: {}, ai: JSON.parse(JSON.stringify(it.ai || {})), shoot: it.shoot ? JSON.parse(JSON.stringify(it.shoot)) : null, hb: it.hb ? Object.assign({}, it.hb) : null };
  for (const k of SNAP_KEYS) if (k in it) o.f[k] = it[k];
  return o;
}
function applySnap(it, o) {
  Object.assign(it, o.f);
  if (o.hb && it.hb) Object.assign(it.hb, o.hb);
  for (const g of ['ai', 'shoot']) if (o[g] && it[g]) { for (const k of Object.keys(it[g])) delete it[g][k]; Object.assign(it[g], JSON.parse(JSON.stringify(o[g]))); }
}
function restoreProps(it) { if (it._propSnap) { applySnap(it, it._propSnap); it._propSnap = null; } }
function play(opts) {
  const W = opts && opts.watch ? opts.watch : null;   // chế độ xem game từ Animation Kỹ Thuật
  for (const it of State.items) {
    if (it.kind === 'sprite') {
      it.hp = it.maxHp;
      it._vx = 0; it._vy = 0; it._onGround = false;
      it._invuln = 0; it._dead = false; it._shootCd = 0; it._shootAnimTime = 0;
      it._state = 'idle'; it._prevState = 'idle';
      it._animFrame = 0; it._animTime = 0;
      it._turnTime = 0; it._customAnim = null; it._engaged = false; it._alertT = 0; it._loseT = 0; it._waitT = 0; it._reactT = 0;
      it._facing = 1;
      it._patrolOrigin = undefined; it._patrolDir = 1;
      it._pendingShots = [];
      it._pendingActions = [];
      it._everyTimers = {};
      it._keyState = {};
      it._idleFired = {};
      it._touchSet = new Set();
      it._flash = null;
      it._speedBuff = null; it._gravityBuff = null; it._scaleBuff = null;
      it._kx = 0; it._ky = 0; it._freeze = 0; it._hideT = 0;
      it._startFired = false;
      it._prevHp = null;
      it._idleTime = 0;
      it._nearPlayer = false;
      it._varState = {}; it._evMeta = {}; it._nearEv = {};
      it._spawnX = it.x; it._spawnY = it.y;
    } else if (it.kind === 'block') {
      it._animFrame = 0; it._animTime = 0; it._dead = false;
      if (it.isText) it._twT = 0;
      it._solid0 = it.solid; it._hazard0 = it.hazard; it._xf = null; it._ta = null; it._hidden = false; it._customAnim = null;
    }
  }
  for (const it of State.items) { applyUnified(it); it._propSnap = snapProps(it); }
  State._propTweens = [];
  State.keys = {};
  State.vars = RT.initVars(State.varDefs);
  State.pointerToBtn.clear();
  State.joystick.active = false; State.joystick.pointerId = null;
  State.projectiles = [];
  State.particles = [];
  State.floatingTexts = [];
  State.shakeScreen = { intensity: 0, timeLeft: 0, duration: 0.001 };
  State.camera = { x: VW/2, y: VH/2 };
  State._camR = null; State._camFx = null; State._pfx = null; State._camFollow = true; State._camK = 1; State._camBounds = null;
  if (State.bgmCtl) State.bgmCtl.stopAll();
  State._bgmDead = false;
  State.bgmCtl = (opts && opts.silent) ? null : RT.createBGM(State.music.tracks);
  RT.stopScreenMusic(State);
  State.watch = W ? { id: W.id } : null; State._watchBack = W; State.watchPan = null;
  RT.scrDone(State);   // khối trên Menu/Game Over: bắt đầu phiên chơi từ đúng trạng thái thiết kế
  const pm = (!W && !(opts && opts.noPrev) && Prev.mode !== 'default') ? (opts && opts.silent ? 'at' : Prev.mode) : null;   // preview theo giây: bỏ qua Menu, tính từ lúc vào game
  if (pm) State.time = 0;
  State._t0 = State.time;   // mốc "lúc bấm Chạy" (dùng cho hành động tua tới giây N)
  State.screen = (W || pm || (opts && opts.skipMenu)) ? 'play' : RT.initialScreen(State.ui);   // có Menu thì hiện Menu trước
  State._scrT = 0; State._overT = 0; State._scrDown = null;
  if (State.screen === 'play' && !pm) State.bgmCtl.trigger('start');
  if (W && W.kind === 'block') { State._camFollow = false; State.camera = { x: W.x, y: W.y }; }
  State.playing = true;
  document.getElementById('btnPlay').disabled = true;
  document.getElementById('btnStop').disabled = false;
  document.getElementById('inspector').classList.add('hidden');
  document.getElementById('btnPan').classList.remove('on');
  State.panMode = false;
  document.getElementById('stageWrap').classList.remove('panmode');
  if (pm) startSim(pm, Prev.sec);
}
function stop() {
  abortSim();
  State.playing = false;
  RT.scrDone(State);
  if (State.bgmCtl) { State.bgmCtl.stopAll(); State.bgmCtl = null; }
  RT.stopScreenMusic(State);
  State._propTweens = [];
  State._camR = null; State._camFx = null; State._pfx = null; State._camFollow = true; State._camK = 1; State._camBounds = null;
  for (const it of State.items) {          // trả nhân vật/khối về trạng thái lúc thiết kế
    restoreProps(it);
    if (it.kind === 'sprite') { it._facing = 1; it._state = 'idle'; it._animFrame = 0; it.hp = it.maxHp; it._vx = 0; it._vy = 0; }
    if (it._spawnX != null) { it.x = it._spawnX; it.y = it._spawnY; it._spawnX = null; }
    if (it.kind === 'block') {
      if (it._solid0 != null) { it.solid = it._solid0; it.hazard = it._hazard0; }
      it._twT = null;
      it._solid0 = null; it._hazard0 = null; it._xf = null; it._ta = null; it._hidden = false; it._customAnim = null;
    }
    it._dead = false;
  }
  State.keys = {};
  State.pointerToBtn.clear();
  State.joystick.active = false;
  State.projectiles = [];
  State.particles = [];
  State.floatingTexts = [];
  State.shakeScreen = { intensity: 0, timeLeft: 0, duration: 0.001 };
  document.getElementById('btnPlay').disabled = false;
  document.getElementById('btnStop').disabled = true;
  document.getElementById('inspector').classList.remove('hidden');
  State.watch = null; State.watchPan = null; State.screen = null; State._scrDown = null;
  const back = State._watchBack; State._watchBack = null;
  if (!State._capturing) prevInvalidate();   // 'Xem thử theo giây': về Editor thì hiện lại khung hình ở giây N
  if (back && (back.kind === 'camera' || State.items.indexOf(back) >= 0)) openTechModal(back);   // xem game xong thì quay lại Animation
}

/* ============================================================
   POINTER
   ============================================================ */
function onPointerDown(e) {
  e.preventDefault();
  if (!State.playing) { State.prevShow = false; clearTimeout(State._prevTimer); }   // chạm vào màn hình: về khung sửa
  if (State.playing) {
    if (State.sim || State.frozen) return;
    const p = toStage(e.clientX, e.clientY);
    if (RT.screenOn(State)) { RT.screenPointer(State, 'down', p); try { canvas.setPointerCapture(e.pointerId); } catch(_){} return; }
    const key = RT.hitUIButton(p, State.ui);
    if (key === '__joy__') {
      State.joystick.active = true; State.joystick.pointerId = e.pointerId;
      State.keys['_joy_active'] = true;
      State.keys['_joy_x'] = 0; State.keys['_joy_y'] = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch(_){}
      return;
    }
    if (key) {
      State.pointerToBtn.set(e.pointerId, key);
      State.keys[key] = true;
      try { canvas.setPointerCapture(e.pointerId); } catch(_){}
    } else if (State.watch && State._camFollow === false) {
      State.watchPan = { id: e.pointerId, sx: p.x, sy: p.y, cx: State.camera.x, cy: State.camera.y };
      try { canvas.setPointerCapture(e.pointerId); } catch(_){}
    }
    return;
  }
  if (State.tab === 'cam') State.tab = 'scene';
  if (State.tab === 'ui') {
    const p = toStage(e.clientX, e.clientY);
    const hit = (State.uiScreen && State.uiScreen !== 'hud') ? hitScreenAt(p) : hitUIAt(p);
    if (hit) {
      State.uiSelected = hit;
      State.uiDrag = { kind: hit.kind, key: hit.key, dx: p.x - hit.x, dy: p.y - hit.y };
      try { canvas.setPointerCapture(e.pointerId); } catch(_){}
      renderInspector();
      return;
    }
    State.uiSelected = null; renderInspector();
    return;
  }
  if (State.panMode) {
    State.panStart = { sx: e.clientX, sy: e.clientY, cx: State.editCam.x, cy: State.editCam.y };
    try { canvas.setPointerCapture(e.pointerId); } catch(_){}
    return;
  }
  const p = toStage(e.clientX, e.clientY);
  const w = toWorld(p.x, p.y);
  { const hs = State.items.find(i => i.id === State.selectedId);
    if (hs && hs.kind === 'sprite' && hs.hpMode === 'fixed') {
      const hg = RT.hpBarGeom(hs);
      if (w.x >= hg.x - 8 && w.x <= hg.x + hg.w + 8 && w.y >= hg.y - 8 && w.y <= hg.y + hg.h + 8) {
        State.hpDrag = { id: hs.id, dx: w.x - (hg.x + hg.w / 2), dy: w.y - (hg.y + hg.h / 2) };
        try { canvas.setPointerCapture(e.pointerId); } catch(_){}
        return;
      }
    } }
  for (let i = State.items.length - 1; i >= 0; i--) {
    const item = State.items[i];
    const b = RT.getBounds(item);
    if (w.x >= b.x && w.x <= b.x + b.w && w.y >= b.y && w.y <= b.y + b.h) {
      selectItem(item.id);
      State.drag = { id: item.id, dx: w.x - item.x, dy: w.y - item.y };
      cancelHold();
      State.hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { State.hold = null; State.drag = null; duplicateItem(item.id); }, 650) };
      try { canvas.setPointerCapture(e.pointerId); } catch(_){}
      return;
    }
  }
  selectItem(null);
}
function hitScreenAt(p) {
  const scr = State.ui.screens[State.uiScreen]; if (!scr) return null;
  for (let i = scr.objects.length - 1; i >= 0; i--) {
    const o = scr.objects[i];
    const inside = o.type === 'button' ? RT.hitBtn(o, p, 4) : (Math.abs(p.x - o.x) <= o.w / 2 && Math.abs(p.y - o.y) <= o.h / 2);
    if (inside) return { kind: 'scr', key: o.id, x: o.x, y: o.y };
  }
  return null;
}
function drawScreenEditor() {   // xem trước màn hình chờ / Game Over trong tab UI
  const k = State.uiScreen, scr = State.ui.screens[k]; if (!scr) return;
  ctx.save();
  if (k === 'menu') { ctx.fillStyle = '#0e1116'; ctx.fillRect(0, 0, VW, VH); }
  if (State.uiScrKey !== k) { State.uiScrKey = k; State.uiScrT0 = performance.now(); }
  RT.drawScreen(ctx, scr, Prev.mode === 'at' ? Prev.sec : (performance.now() - (State.uiScrT0 || 0)) / 1000, null, k === 'over');   // 'Xem tại giây N': màn hình hiện đúng ở giây N
  for (const o of scr.objects) {
    const sel = State.uiSelected && State.uiSelected.kind === 'scr' && State.uiSelected.key === o.id;
    ctx.strokeStyle = sel ? '#ffb86b' : 'rgba(124,92,255,.7)'; ctx.lineWidth = sel ? 2.5 : 1.2; ctx.setLineDash(sel ? [] : [4, 3]);
    ctx.strokeRect(o.x - o.w / 2, o.y - o.h / 2, o.w, o.h); ctx.setLineDash([]);
    const hasImg = o.type === 'button' ? !!(o.imgs.up || o.imgs.down) : o.type === 'block' ? !!(o.isText || o.animations.default.frames.length || Object.values(o.tex).some(Boolean)) : !!o.media;
    if (o.type === 'block' && !hasImg) { ctx.fillStyle = 'rgba(61,220,132,.12)'; ctx.fillRect(o.x - o.w / 2, o.y - o.h / 2, o.w, o.h); ctx.fillStyle = '#e6e9ef'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('KHỐI', o.x, o.y); }
    if (o.type === 'image' && !hasImg) { ctx.fillStyle = 'rgba(124,92,255,.15)'; ctx.fillRect(o.x - o.w / 2, o.y - o.h / 2, o.w, o.h); ctx.fillStyle = '#e6e9ef'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ẢNH', o.x, o.y); }
  }
  if (!scr.enabled) { ctx.fillStyle = 'rgba(255,184,107,.95)'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('(màn hình này đang TẮT — bật ở bảng bên phải)', VW / 2, 8); }
  ctx.restore();
}
function hitUIAt(p) {
  const ui = State.ui, L = ui.layout;
  const tryBtn = (key, b) => (b && RT.hitBtn(b, p, 6)) ? { kind: 'layout', key, x: b.x, y: b.y } : null;
  let h;
  if (ui.mode === 'joystick') {
    if ((h = tryBtn('jump', L.jump))) return h;
    if ((h = tryBtn('down', L.down))) return h;
    if ((h = tryBtn('fire', L.fire))) return h;
    const jb = L.joyBase, dx = p.x - jb.x, dy = p.y - jb.y;
    if (dx*dx + dy*dy <= (jb.r + 6)*(jb.r + 6)) return { kind: 'layout', key: 'joyBase', x: jb.x, y: jb.y };
  } else {
    for (const k of ['left', 'right', 'jump', 'down', 'fire']) if ((h = tryBtn(k, L[k]))) return h;
  }
  if (ui.buttons) {
    for (const b of ui.buttons) if (RT.hitBtn(b, p)) return { kind: 'custom', key: b.id, x: b.x, y: b.y };
  }
  return null;
}
function onPointerMove(e) {
  if (State.playing) {
    if (State.sim || State.frozen) return;
    const p = toStage(e.clientX, e.clientY);
    if (State.joystick.active && e.pointerId === State.joystick.pointerId) {
      const L = State.ui.layout.joyBase;
      let dx = p.x - L.x, dy = p.y - L.y;
      const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist > L.r) { dx = dx / dist * L.r; dy = dy / dist * L.r; }
      State.keys['_joy_x'] = dx / L.r;
      State.keys['_joy_y'] = dy / L.r;
      return;
    }
    const wp = State.watchPan;
    if (wp && wp.id === e.pointerId) { State.camera.x = wp.cx - (p.x - wp.sx); State.camera.y = wp.cy - (p.y - wp.sy); return; }
    if (!State.pointerToBtn.has(e.pointerId)) return;
    const key = State.pointerToBtn.get(e.pointerId);
    State.keys[key] = RT.hitUIButton(p, State.ui) === key;
    return;
  }
  if (State.hpDrag) {
    const hs = State.items.find(i => i.id === State.hpDrag.id);
    if (hs && hs.hpBar) { const p = toStage(e.clientX, e.clientY), w = toWorld(p.x, p.y); hs.hpBar.x = Math.round(w.x - State.hpDrag.dx); hs.hpBar.y = Math.round(w.y - State.hpDrag.dy); }
    return;
  }
  if (State.tab === 'ui' && State.uiDrag) {
    const p = toStage(e.clientX, e.clientY);
    const d = State.uiDrag;
    if (d.kind === 'layout') {
      State.ui.layout[d.key].x = p.x - d.dx;
      State.ui.layout[d.key].y = p.y - d.dy;
    } else if (d.kind === 'custom') {
      const b = State.ui.buttons.find(x => x.id === d.key);
      if (b) { b.x = p.x - d.dx; b.y = p.y - d.dy; }
    } else if (d.kind === 'scr') {
      const o = State.ui.screens[State.uiScreen].objects.find(x => x.id === d.key);
      if (o) { o.x = Math.round(p.x - d.dx); o.y = Math.round(p.y - d.dy); }
    }
    return;
  }
  if (State.panMode && State.panStart) {
    const scale = VW / canvas.getBoundingClientRect().width;
    const dx = (e.clientX - State.panStart.sx) * scale;
    const dy = (e.clientY - State.panStart.sy) * scale;
    State.editCam.x = State.panStart.cx - dx;
    State.editCam.y = State.panStart.cy - dy;
    updateCamInfo();
    return;
  }
  if (State.hold && Math.hypot(e.clientX - State.hold.x, e.clientY - State.hold.y) > 10) cancelHold();
  if (!State.drag) return;
  const p = toStage(e.clientX, e.clientY);
  const w = toWorld(p.x, p.y);
  const item = State.items.find(i => i.id === State.drag.id);
  if (!item) return;
  item.x = w.x - State.drag.dx;
  item.y = w.y - State.drag.dy;
}
function onPointerUp(e) {
  if (!State.playing) prevInvalidate();
  if (State.playing) {
    if (State.sim || State.frozen) return;
    if (RT.screenOn(State)) {
      const act = RT.screenPointer(State, 'up', toStage(e.clientX, e.clientY));
      if (act === 'restart') { stop(); play({ skipMenu: true }); } else if (act === 'menu') { stop(); play({ noPrev: true }); }
      return;
    }
    if (State.joystick.active && e.pointerId === State.joystick.pointerId) {
      State.joystick.active = false; State.joystick.pointerId = null;
      State.keys['_joy_active'] = false;
      State.keys['_joy_x'] = 0; State.keys['_joy_y'] = 0;
      return;
    }
    if (State.watchPan && State.watchPan.id === e.pointerId) State.watchPan = null;
    const key = State.pointerToBtn.get(e.pointerId);
    if (key) { State.keys[key] = false; State.pointerToBtn.delete(e.pointerId); }
    return;
  }
  cancelHold();
  if (State.hpDrag) { State.hpDrag = null; renderInspector(); scheduleSave(); return; }
  if (State.uiDrag) { State.uiDrag = null; scheduleSave(); return; }
  if (State.panStart) { State.panStart = null; return; }
  if (State.drag) { State.drag = null; renderInspector(); scheduleSave(); }
}
function onKeyDown(e) {
  if (e.target && e.target.closest && e.target.closest('#prevBar')) return;   // đang gõ số giây
  State.keys[e.key] = true;
  if (State.playing && [' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].indexOf(e.key) >= 0) e.preventDefault();
}
function onKeyUp(e) { if (e.target && e.target.closest && e.target.closest('#prevBar')) return; State.keys[e.key] = false; }
function updateCamInfo() {
  document.getElementById('camInfo').textContent =
    'Camera: ' + Math.round(State.editCam.x) + ', ' + Math.round(State.editCam.y);
}

/* ============================================================
   MAIN LOOP
   ============================================================ */
let lastT = 0;
function stepWorld(dt) {   // 1 bước vật lý 60Hz (dùng chung cho vòng chạy thật và tua nhanh)
  RT.snapshotPrev(State);
  State.time += dt;
  RT.updateTechAnims(State, dt);
  for (const it of State.items) {
    if (it.kind === 'sprite') { if (!State.watch) RT.updateItem(State, it, dt, State.keys); }
    else if (it.kind === 'block') RT.updateBlock(it, dt);
  }
  RT.updateProjectiles(State, dt);
  RT.updateParticles(State, dt);
  RT.updateFloatingTexts(State, dt);
  RT.updateShake(State, dt);
  RT.updateCamera(State, dt);
  RT.updateCamAnim(State, dt);
}
/* ============================================================
   PREVIEW THEO GIÂY (chỉ trong Editor, không ảnh hưởng game xuất ra)
   mode: 'default' | 'at' (xem đúng khung hình ở giây N) | 'from' (tua tới giây N rồi chạy tiếp)
   ============================================================ */
const Prev = { mode: 'default', sec: 5 };
try { const o = JSON.parse(localStorage.getItem('mnhr_prev') || 'null'); if (o) { if (['default', 'at', 'from'].indexOf(o.mode) >= 0) Prev.mode = o.mode; if (isFinite(+o.sec)) Prev.sec = Math.max(0, Math.min(600, +o.sec)); } } catch (e) {}
function prevSave() { try { localStorage.setItem('mnhr_prev', JSON.stringify(Prev)); } catch (e) {} }
function prevRng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function startSim(mode, sec) {
  const steps = Math.max(0, Math.round(Math.max(0, Math.min(600, +sec || 0)) * 60));
  State.sim = { mode, steps, done: 0, rand: Math.random, sec: steps / 60 };
  State.frozen = false;
  State._mute = true;
  State._acc = 0; State.keys = {};
  Math.random = prevRng(20240601);   // cùng một khung hình mỗi lần chạy (ngẫu nhiên được "gieo" cố định trong lúc tua)
  prevStatus();
}
function abortSim() {
  if (State.sim) { Math.random = State.sim.rand; State.sim = null; }
  State.frozen = false; State._mute = false;
  prevStatus();
}
function endSim() {
  const S = State.sim; if (!S) return;
  Math.random = S.rand; State.sim = null;
  State._acc = 0; State._alpha = 1; lastT = 0;
  if (S.mode === 'at') { State.frozen = true; State._mute = true; }
  else { State._mute = false; if (State.screen === 'play' && State.bgmCtl) State.bgmCtl.trigger('start'); }
  prevStatus();
}
function simTick() {
  const S = State.sim, t0 = performance.now();
  try {
    while (S.done < S.steps && performance.now() - t0 < 12) {
      for (let i = 0; i < 120 && S.done < S.steps; i++) {
        RT.updateScreens(State, 1 / 60);
        if (RT.worldRuns(State)) stepWorld(1 / 60);
        S.done++;
      }
    }
  } catch (e) { abortSim(); throw e; }
  State._alpha = 1; RT.render(ctx, State, { editor: false });
  if (S.done >= S.steps) { endSim(); return; }
  const f = S.done / S.steps;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, VH - 34, VW, 34);
  ctx.fillStyle = '#c9a55e'; ctx.fillRect(0, VH - 6, VW * f, 6);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Đang tua tới giây ' + S.sec + '…  ' + Math.floor(f * 100) + '%', VW / 2, VH - 18);
  ctx.restore();
}
function prevInvalidate() {   // có chỉnh sửa / chạm vào màn hình: về khung sửa, rồi chụp lại khung hình giây N sau khi ngừng thao tác
  State.prevShow = false; clearTimeout(State._prevTimer);
  if (Prev.mode === 'default' || State.playing) return;
  State._prevTimer = setTimeout(prevCapture, 450);
}
function prevCapture() {   // chạy thử ngầm tới giây N (không nhạc), chụp khung hình, trả Editor về đúng trạng thái thiết kế
  clearTimeout(State._prevTimer);
  if (Prev.mode === 'default' || State.playing || State._capturing || State.drag || State.uiDrag || State.panStart) return;
  State._capturing = true;
  const panOn = State.panMode, wrap = document.getElementById('stageWrap'), inspHidden = document.getElementById('inspector').classList.contains('hidden');
  try {
    play({ silent: true });
    const S = State.sim;
    if (S) {
      while (S.done < S.steps) { RT.updateScreens(State, 1 / 60); if (RT.worldRuns(State)) stepWorld(1 / 60); S.done++; }
      State._alpha = 1; RT.render(ctx, State, { editor: false });
      const im = State.prevImg && State.prevImg.width === canvas.width && State.prevImg.height === canvas.height ? State.prevImg : document.createElement('canvas');
      im.width = canvas.width; im.height = canvas.height; im.getContext('2d').drawImage(canvas, 0, 0);
      State.prevImg = im; State.prevImgSec = S.sec;
      endSim();
    }
    stop();
    State.prevShow = !!State.prevImg;
  } catch (e) { try { stop(); } catch (_) {} State.prevShow = false; console.error(e); }
  State.panMode = panOn; wrap.classList.toggle('panmode', panOn); document.getElementById('btnPan').classList.toggle('on', panOn);
  if (!inspHidden) document.getElementById('inspector').classList.remove('hidden');
  State._capturing = false;
}
function prevApply() {   // đổi chế độ/số giây
  if (State.watch || State._watchBack) return;
  if (State.playing) {   // đang chạy: chạy lại theo cài đặt mới
    stop(); play();
    return;
  }
  if (Prev.mode === 'default') { State.prevShow = false; clearTimeout(State._prevTimer); } else prevCapture();   // chưa chạy: hiện luôn khung hình giây N trên preview
}
function prevStatus() {
  const st = document.getElementById('prevStat'); if (!st) return;
  st.textContent = State.sim ? '⏩ đang tua…' : State.frozen ? '⏸ đang giữ khung' : '';
}
function buildPrevBar() {
  const wrap = document.getElementById('stageWrap'); if (!wrap || document.getElementById('btnPrev')) return;
  const css = document.createElement('style');
  css.textContent = '#btnPrev{position:absolute;left:6px;top:6px;z-index:7;width:34px;height:34px;display:flex;align-items:center;justify-content:center;background:rgba(20,18,13,.78);border:1px solid #38352c;color:#ada798;font-size:16px;cursor:pointer;padding:0;}'
    + '#btnPrev:hover{background:#2e2c21;}#btnPrev.on{background:#c9a55e;border-color:#c9a55e;color:#1a1408;}#stageWrap:fullscreen #btnPrev{display:none;}#camInfo{left:48px !important;}'
    + '#prevBar{position:absolute;left:6px;top:44px;z-index:8;display:none;flex-direction:column;gap:6px;padding:10px;background:#1d1b15;border:1px solid #4a463a;box-shadow:0 8px 30px rgba(0,0,0,.6);font-size:12px;color:#ada798;width:230px;max-width:calc(100% - 12px);}'
    + '#prevBar.show{display:flex;}#prevBar .pr{display:flex;align-items:center;gap:6px;}'
    + '#prevBar select,#prevBar input{background:#16140f;color:#e6e9ef;border:1px solid #4a463a;font-size:12px;padding:4px 6px;font-family:inherit;}'
    + '#prevBar select{flex:1;}#prevBar input{width:70px;}#prevBar #prevStat{color:#c9a55e;min-height:14px;}#prevBar b{color:#e6e9ef;}#stageWrap:fullscreen #prevBar{display:none;}';
  document.head.appendChild(css);
  const btn = document.createElement('button'); btn.id = 'btnPrev'; btn.textContent = '⏱'; btn.title = 'Xem thử theo giây';
  const bar = document.createElement('div'); bar.id = 'prevBar';
  const ttl = document.createElement('div'); ttl.innerHTML = '<b>Xem thử theo giây</b>';
  const sel = document.createElement('select'); sel.id = 'prevMode';
  [['default', 'Mặc định'], ['at', 'Xem tại giây'], ['from', 'Chạy từ giây']].forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); });
  const r2 = document.createElement('div'); r2.className = 'pr'; r2.id = 'prevRow';
  const num = document.createElement('input'); num.type = 'number'; num.id = 'prevSec'; num.min = '0'; num.max = '600'; num.step = '0.1';
  const un = document.createElement('span'); un.textContent = 'giây (0–600)';
  r2.append(num, un);
  const st = document.createElement('div'); st.id = 'prevStat';
  const hint = document.createElement('div'); hint.className = 'ev-hint';
  hint.innerHTML = 'Chọn chế độ + nhập giây là preview <b>hiện ngay khung hình ở giây đó</b> (không cần bấm Chạy; chạm vào màn hình để sửa tiếp). <b>Xem tại giây:</b> bấm Chạy thì giữ nguyên khung đó. <b>Chạy từ giây:</b> bấm Chạy thì tua tới giây đó rồi chạy tiếp. Giây 0 = lúc vào game (bỏ qua Menu). Chỉ dùng trong Editor, không vào game xuất ra.';
  bar.append(ttl, sel, r2, st, hint);
  wrap.append(btn, bar);
  const sync = () => { sel.value = Prev.mode; num.value = Prev.sec; r2.style.display = Prev.mode !== 'default' ? '' : 'none'; btn.classList.toggle('on', Prev.mode !== 'default'); };
  btn.onclick = (e) => { e.stopPropagation(); bar.classList.toggle('show'); prevStatus(); };
  document.addEventListener('pointerdown', (e) => { if (bar.classList.contains('show') && !bar.contains(e.target) && e.target !== btn) bar.classList.remove('show'); });
  ['pointerdown', 'pointerup', 'pointermove', 'click'].forEach(ev => { bar.addEventListener(ev, e => e.stopPropagation()); btn.addEventListener(ev, e => e.stopPropagation()); });
  sel.onchange = () => { Prev.mode = sel.value; prevSave(); sync(); prevApply(); };
  num.onchange = () => { let v = parseFloat(num.value); if (!isFinite(v)) v = Prev.sec; Prev.sec = Math.max(0, Math.min(600, v)); num.value = Prev.sec; prevSave(); prevApply(); };
  num.onkeydown = (e) => { if (e.key === 'Enter') num.blur(); e.stopPropagation(); };
  sync();
  if (Prev.mode !== 'default') setTimeout(prevCapture, 400);   // mở lại editor: hiện luôn khung hình đã chọn
}
function loop(t) {
  try { loopBody(t); }
  catch (e) { if (!loop._err) { loop._err = 1; console.error(e); toast('Lỗi runtime: ' + ((e && e.message) || e), 'err', 4000); } }
  requestAnimationFrame(loop);
}
function loopBody(t) {
  if (!lastT) lastT = t;
  let raw = (t - lastT) / 1000;
  lastT = t;
  if (raw < 0) raw = 0;
  if (State.playing && State.sim) { simTick(); return; }   // preview theo giây: đang tua nhanh tới giây N
  if (State.playing && State.frozen) { State._alpha = 1; RT.render(ctx, State, { editor: false }); return; }   // "Xem tại giây N": giữ nguyên khung hình
  if (State.playing) RT.updateBGM(State, raw);   // nhạc theo đồng hồ thật

  if (State.playing) {
    RT.updateScreens(State, raw);
    if (RT.worldRuns(State) && !State._ff) RT.runFixed(State, raw, stepWorld);
    RT.ffRun(State);
    if (State._req === 'restart') { State._req = null; stop(); play({ skipMenu: true }); return; }   // hành động "Làm lại màn"
    RT.renderInterp(ctx, State, { editor: false }, State._alpha);
    RT.drawFF(ctx, State, VW, VH);
    if (State.opts && State.opts.showFps) RT.drawFps(ctx, State, raw);
  } else {
    const dt = Math.min(0.05, raw);
    for (const it of State.items) {
      if (it.isText && it._twT != null) { it._twT += dt; const tt = it.txt || {}; if (!(+tt.speed > 0) || it._twT * tt.speed > String(tt.content || '').length + 6) it._twT = null; }
      if (it.kind === 'block' && it.animations && it.animations.default &&
          it.animations.default.frames.length > 1) {
        RT.updateBlock(it, dt);
      }
    }
    if (State.prevShow && State.prevImg && Prev.mode !== 'default' && State.tab !== 'ui') {   // khung hình tại giây N (không cần bấm Chạy)
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(State.prevImg, 0, 0); ctx.restore();
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, 150, 20); ctx.fillStyle = '#c9a55e'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('⏱ Khung hình giây ' + State.prevImgSec + ' – chạm để sửa', 6, 10); ctx.restore();
    } else {
      RT.render(ctx, State, { editor: true });
      if (State.tab === 'ui') drawUIEditorOverlay();
    }
  }
}

function drawUIEditorOverlay() {
  if (State.uiScreen && State.uiScreen !== 'hud') { drawScreenEditor(); return; }
  const ui = State.ui, L = ui.layout;
  ctx.save();
  const mark = (b, sel, label) => {
    ctx.save();
    if (b.show === false) ctx.globalAlpha = 0.45;
    const im = RT.btnImg(b, false);
    if (im) RT.drawBtnImg(ctx, b, im);
    RT.btnPath(ctx, b);
    ctx.fillStyle = im ? 'rgba(124,92,255,.08)' : 'rgba(124,92,255,.2)'; ctx.fill();
    ctx.strokeStyle = sel ? '#ffb86b' : 'rgba(124,92,255,.7)';
    ctx.lineWidth = sel ? 2.5 : 1.5;
    if (b.show === false) ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!im || b.show === false) {
      ctx.fillStyle = '#e6e9ef';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(b.show === false ? label + ' (ẩn)' : label, b.x, b.y);
    }
    ctx.restore();
  };
  const ghost = (key) => {
    const b = L[key]; if (!b) return;
    mark(b, State.uiSelected && State.uiSelected.kind === 'layout' && State.uiSelected.key === key, RT.UI_MAIN_DEF[key].glyph);
  };
  if (ui.mode === 'joystick') {
    const jb = L.joyBase, sel = State.uiSelected && State.uiSelected.kind === 'layout' && State.uiSelected.key === 'joyBase';
    ctx.beginPath(); ctx.arc(jb.x, jb.y, jb.r, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(124,92,255,.2)'; ctx.fill();
    ctx.strokeStyle = sel ? '#ffb86b' : 'rgba(124,92,255,.7)'; ctx.lineWidth = sel ? 2.5 : 1.5; ctx.stroke();
    ctx.fillStyle = '#e6e9ef'; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('JOY', jb.x, jb.y);
    ghost('jump'); ghost('down'); ghost('fire');
  } else {
    ghost('left'); ghost('right'); ghost('jump'); ghost('down'); ghost('fire');
  }
  if (ui.buttons) {
    for (const b of ui.buttons) mark(b, State.uiSelected && State.uiSelected.kind === 'custom' && State.uiSelected.key === b.id, b.label || b.key);
  }
  ctx.restore();
}

/* ============================================================
   SERIALIZE / DESERIALIZE
   ============================================================ */
function makeTrack(o) {
  o = o || {};
  return {
    id: o.id || uid(), name: o.name || 'Nhạc', url: o.url || '',
    volume: o.volume != null ? Math.max(0, Math.min(1, +o.volume || 0)) : 0.8,
    startOn: o.startOn === 'death' ? 'death' : 'start', delay: Math.max(0, +o.delay || 0),
    loop: o.loop === 'count' ? 'count' : 'infinite', loopCount: Math.max(1, Math.round(+o.loopCount || 1)),
    stopMode: o.stopMode || 'never', stopAfter: Math.max(0.1, +o.stopAfter || 30),
    fadeIn: Math.max(0, +o.fadeIn || 0), fadeOut: Math.max(0, +o.fadeOut || 0)
  };
}
function sanitizeAI(a) {
  const o = {};
  if (a && typeof a === 'object') for (const k in RT.AI_DEF) {
    if (a[k] == null) continue;
    o[k] = typeof RT.AI_DEF[k] === 'boolean' ? !!a[k] : (isFinite(+a[k]) ? RT.clampAI(k, +a[k]) : RT.AI_DEF[k]);
  }
  return o;
}
function serializeAnim(anim) {
  if (!anim) return null;
  return {
    frames: anim.frames.map(f => (f.hitboxes && f.hitboxes.length)
      ? { url: f.url, hitboxes: f.hitboxes.map(h => ({ ox: h.ox, oy: h.oy, w: h.w, h: h.h })) }
      : { url: f.url }),
    fps: anim.fps || 8,
    loop: anim.loop !== false
  };
}
function serializeEvents(events) {
  if (!events || !events.length) return [];
  return events.map(ev => ({
    id: ev.id,
    trigger: ev.trigger,
    triggerParams: JSON.parse(JSON.stringify(ev.triggerParams || {})),
    delay: ev.delay != null ? ev.delay : 0,
    action: ev.action,
    actionParams: JSON.parse(JSON.stringify(ev.actionParams || {})),
    cond: ev.cond && ev.cond.var ? { var: ev.cond.var, op: ev.cond.op || '>=', value: ev.cond.value } : undefined,
    once: !!ev.once, cooldown: ev.cooldown || 0, chance: ev.chance != null ? ev.chance : 100
  }));
}
function serialize() {
  const live = State.playing ? State.items.filter(i => i._propSnap).map(i => [i, snapProps(i)]) : [];
  live.forEach(([i]) => applySnap(i, i._propSnap));
  try { return serializeCore(); } finally { live.forEach(([i, o]) => applySnap(i, o)); }
}
function serializeCore() {
  return {
    varDefs: State.varDefs.map(d => ({ name: d.name, value: d.value })),
    fonts: State.fonts.map(f => ({ id: f.id, name: f.name, ext: f.ext, url: f.url })),

    layerMix: true,
    vw: VW, vh: VH, aspect: { w: State.aspect.w, h: State.aspect.h },
    res: { scale: State.res.scale, pixel: !!State.res.pixel },
    opts: { turnAnim: !!State.opts.turnAnim, fixedStep: State.opts.fixedStep !== false, lowFx: !!State.opts.lowFx, showFps: !!State.opts.showFps, unifiedSize: !!State.opts.unifiedSize },
    music: { tracks: State.music.tracks.map(t => Object.assign({}, t)) },
    ui: serializeUI(State.ui),
    camAnim: State.camAnim ? JSON.parse(JSON.stringify(State.camAnim)) : null,
    items: State.items.map(it => {
      if (it.kind === 'sprite') {
        const animations = {};
        for (const k in it.animations) animations[k] = serializeAnim(it.animations[k]);
        return {
          kind: 'sprite', id: it.id, name: it.name,
          x: it.x, y: it.y, w: it.w, h: it.h,
          hb: { ox: it.hb.ox, oy: it.hb.oy, hw: it.hb.hw, hh: it.hb.hh },
          hitboxes: (it.hitboxes || []).map(h => ({ ox: h.ox, oy: h.oy, w: h.w, h: h.h })),
          events: serializeEvents(it.events),
          control: it.control, camera: !!it.camera, hpMode: it.hpMode || 'default', hpBar: sanitizeHpBar(it.hpBar), sizePct: it.sizePct || 0,
          animations,
          shoot: {
            enabled: !!it.shoot.enabled, dir: it.shoot.dir || 'forward',
            offsetX: it.shoot.offsetX || 0, offsetY: it.shoot.offsetY || 0,
            delay: it.shoot.delay || 0,
            cooldown: it.shoot.cooldown != null ? it.shoot.cooldown : 0.3,
            damage: it.shoot.damage != null ? it.shoot.damage : 10,
            speed: it.shoot.speed != null ? it.shoot.speed : 8,
            bulletW: it.shoot.bulletW != null ? it.shoot.bulletW : 14,
            bulletH: it.shoot.bulletH != null ? it.shoot.bulletH : 14,
            useGravity: !!it.shoot.useGravity,
            bulletGravity: it.shoot.bulletGravity != null ? it.shoot.bulletGravity : 5
          },
          botRange: it.botRange != null ? it.botRange : 150,
          botPatrol: it.botPatrol != null ? it.botPatrol : 80,
          noPush: !!it.noPush,
          ai: Object.assign({}, it.ai || {}),
          speed: it.speed, jumpPower: it.jumpPower, gravity: it.gravity, jumpCut: !!it.jumpCut,
          hp: it.hp, maxHp: it.maxHp, iframe: it.iframe
        };
      }
      const tex = {};
      for (const k in it.tex) {
        const a = it.tex[k];
        tex[k] = a ? { url: a.url } : null;
      }
      return {
        kind: 'block', id: it.id, name: it.name,
        x: it.x, y: it.y, w: it.w, h: it.h,
        solid: it._solid0 != null ? it._solid0 : it.solid, hazard: it._hazard0 != null ? it._hazard0 : it.hazard, hazardDmg: it.hazardDmg != null ? it.hazardDmg : 10, sizePct: it.sizePct || 0, isText: !!it.isText, txt: it.isText ? sanitizeTxt(it.txt) : null, tex,
        hitboxes: (it.hitboxes || []).map(h => ({ ox: h.ox, oy: h.oy, w: h.w, h: h.h })),
        animations: (() => {
          const o = {};
          for (const k in (it.animations || {})) o[k] = serializeAnim(it.animations[k]);
          if (!o.default) o.default = serializeAnim(null);
          return o;
        })(),
        techAnim: it.techAnim ? JSON.parse(JSON.stringify(it.techAnim)) : null
      };
    })
  };
}

function sanitizeAspect(data) {
  let w = data && data.aspect ? +data.aspect.w : 0, h = data && data.aspect ? +data.aspect.h : 0;
  if (!(w > 0 && h > 0)) { w = data && +data.vw > 0 ? +data.vw : 16; h = data && +data.vh > 0 ? +data.vh : 9; }
  w = Math.round(w * 100) / 100; h = Math.round(h * 100) / 100;
  if (Math.abs(w / h - 16 / 9) < 0.002) { w = 16; h = 9; }
  const r = w / h; if (!(r >= 0.25 && r <= 4)) { w = 16; h = 9; }
  return { w, h };
}
function applyView(asp) {
  State.aspect = { w: asp.w, h: asp.h };
  const d = RT.viewDims(asp.w, asp.h); RT.setView(d.vw, d.vh); VW = RT.VW; VH = RT.VH;
  State._camItem = null;
  if (canvas) resizeCanvas();
}
function remapUI(ui, ow, oh, nw, nh) {   // đổi tỉ lệ: nút HUD bám cạnh gần nhất, Menu/Game Over giữ bố cục ở giữa
  const dx = nw - ow, dy = nh - oh, L = ui.layout;
  const hud = (o) => { if (!o) return; if (o.x >= ow / 2) o.x = Math.round(o.x + dx); if (o.y >= oh / 2) o.y = Math.round(o.y + dy); };
  for (const k in L) hud(L[k]);
  for (const b of ui.buttons || []) hud(b);
  for (const k of ['menu', 'over']) for (const o of ui.screens[k].objects) { o.x = Math.round(o.x + dx / 2); o.y = Math.round(o.y + dy / 2); }
}
function setAspect(w, h) {   // từ Cài đặt dự án
  if (!(w > 0 && h > 0 && w / h >= 0.25 && w / h <= 4)) { toast('Tỉ lệ phải nằm trong khoảng 1:4 đến 4:1', 'err', 3500); return false; }
  const asp = sanitizeAspect({ aspect: { w, h } }), ow = VW, oh = VH;
  applyView(asp);
  if (ow !== VW || oh !== VH) remapUI(State.ui, ow, oh, VW, VH);
  State.editCam = { x: VW / 2, y: VH / 2 }; if (!State.playing) State.camera = { x: VW / 2, y: VH / 2 };
  prevInvalidate();
  scheduleSave(); return true;
}
function deserialize(data) {
  applyView(sanitizeAspect(data));
  State.res = { scale: Math.max(1, Math.min(4, Math.round(+(data && data.res && data.res.scale) || 1))), pixel: !!(data && data.res && data.res.pixel) };
  State.opts = { turnAnim: !(data && data.opts) || data.opts.turnAnim !== false, fixedStep: !(data && data.opts) || data.opts.fixedStep !== false, lowFx: !!(data && data.opts && data.opts.lowFx), showFps: !!(data && data.opts && data.opts.showFps), unifiedSize: !!(data && data.opts && data.opts.unifiedSize) };
  State.music = { tracks: ((data && data.music && data.music.tracks) || []).map(makeTrack) };
  State.fonts = ((data && data.fonts) || []).filter(f => f && f.id && f.url).map(f => ({ id: String(f.id), name: String(f.name || 'Font'), ext: f.ext === 'otf' ? 'otf' : 'ttf', url: f.url }));
  State.varDefs = ((data && data.varDefs) || []).map(d => ({ name: String(d.name || ''), value: d.value != null ? String(d.value) : '0' }));
  State.items = [];
  State.selectedId = null;
  State.ui = RT.normalizeUI((data && data.ui) ? JSON.parse(JSON.stringify(data.ui)) : null);
  for (const k of ['menu', 'over']) for (const o of State.ui.screens[k].objects) if (o.type === 'block') { o.techAnim = o.techAnim ? sanitizeTech(o.techAnim) : null; if (o.isText) o.txt = sanitizeTxt(o.txt); }
  State.camAnim = (data && data.camAnim) ? sanitizeCam(data.camAnim) : null;
  const items = (data && data.items) || [];

  let pending = 0;
  const doneOne = () => { pending--; if (pending === 0) refreshAll(); };
  const track = (p) => { pending++; Promise.resolve(p).then(doneOne); };
  for (const f of State.fonts) track(loadFontFace(f));
  for (const f of RT.screenFrames(State.ui)) track(loadImage(f.url).then(img => { f.img = img; }));
  for (const ub of Object.values(State.ui.layout).concat(State.ui.buttons)) for (const st of ['up', 'down']) {
    const e = ub && ub.imgs && ub.imgs[st];
    if (e && e.url) track(loadImage(e.url).then(img => { e.img = img; }));
  }

  for (const d of items) {
    if (d.kind === 'sprite') {
      const animations = {};
      const srcAnims = d.animations || {};
      for (const k in srcAnims) {
        const a = srcAnims[k];
        if (!a) { animations[k] = emptyAnim(); continue; }
        animations[k] = {
          frames: (a.frames || []).map(mkFrame),
          fps: a.fps || 8,
          loop: a.loop !== false
        };
      }
      ['idle','run','jump','hurt','die','shoot','bullet','turn'].forEach(k => {
        if (!animations[k]) animations[k] = emptyAnim();
      });

      const sh = d.shoot || {};
      if (sh.url && !animations.bullet.frames.length) animations.bullet.frames.push(mkFrame({ url: sh.url }));
      const shoot = {
        enabled: !!sh.enabled, dir: sh.dir || 'forward',
        offsetX: sh.offsetX || 0, offsetY: sh.offsetY || 0,
        delay: sh.delay || 0,
        cooldown: sh.cooldown != null ? sh.cooldown : 0.3,
        damage: sh.damage != null ? sh.damage : 10,
        speed: sh.speed != null ? sh.speed : 8,
        bulletW: sh.bulletW != null ? sh.bulletW : 14,
        bulletH: sh.bulletH != null ? sh.bulletH : 14,
        useGravity: !!sh.useGravity,
        bulletGravity: sh.bulletGravity != null ? sh.bulletGravity : 5
      };

      const hitboxes = (d.hitboxes || []).map(h => ({
        ox: h.ox || 0, oy: h.oy || 0,
        w: Math.max(1, h.w || 1), h: Math.max(1, h.h || 1)
      }));

      const events = (d.events || []).map(e => ({
        id: e.id || uid(),
        trigger: e.trigger || 'onStart',
        triggerParams: Object.assign({}, e.triggerParams || {}),
        delay: e.delay != null ? e.delay : 0,
        action: e.action || 'shakeScreen',
        actionParams: Object.assign({}, e.actionParams || {}),
        cond: e.cond ? Object.assign({}, e.cond) : undefined,
        once: !!e.once, cooldown: e.cooldown || 0, chance: e.chance != null ? e.chance : 100
      }));

      const sp = makeSprite({
        id: d.id || uid(), name: d.name,
        x: d.x, y: d.y, w: d.w, h: d.h,
        hb: d.hb, hitboxes, events,
        control: d.control,
        camera: !!d.camera, hpMode: ['bar', 'fixed'].indexOf(d.hpMode) >= 0 ? d.hpMode : 'default', hpBar: sanitizeHpBar(d.hpBar), sizePct: +d.sizePct || 0,
        animations, shoot,
        botRange: d.botRange != null ? d.botRange : 150,
        botPatrol: d.botPatrol != null ? d.botPatrol : 80,
        noPush: !!d.noPush,
        ai: sanitizeAI(d.ai),
        speed: d.speed, jumpPower: d.jumpPower, gravity: d.gravity, jumpCut: !!d.jumpCut,
        hp: d.hp, maxHp: d.maxHp || d.hp, iframe: d.iframe
      });
      State.items.push(sp);

      for (const k in animations) {
        const anim = animations[k];
        for (const f of anim.frames) {
          track(loadImage(f.url).then(img => { f.img = img; }));
        }
      }
    } else {
      const tex = {};
      for (const k in d.tex) tex[k] = d.tex[k] ? { url: d.tex[k].url, img: null } : null;
      const hitboxes = (d.hitboxes || []).map(h => ({
        ox: h.ox || 0, oy: h.oy || 0,
        w: Math.max(1, h.w || 1), h: Math.max(1, h.h || 1)
      }));
      const banims = {};
      for (const k in (d.animations || {})) {
        const a = d.animations[k] || {};
        banims[k] = { frames: (a.frames || []).map(mkFrame), fps: a.fps || 8, loop: a.loop !== false };
      }
      if (!banims.default) banims.default = emptyAnim();
      const blockAnim = banims.default;
      const bl = makeBlock({
        id: d.id || uid(), name: d.name,
        x: d.x, y: d.y, w: d.w, h: d.h,
        solid: d.solid, hazard: d.hazard, hazardDmg: d.hazardDmg != null ? Math.max(0, +d.hazardDmg || 0) : 10, sizePct: +d.sizePct || 0, isText: !!d.isText, txt: d.isText ? sanitizeTxt(d.txt) : undefined, tex,
        hitboxes,
        animations: banims
      });
      bl.techAnim = sanitizeTech(d.techAnim);
      State.items.push(bl);

      for (const k in bl.tex) {
        const a = bl.tex[k];
        if (!a) continue;
        track(loadImage(a.url).then(img => { a.img = img; }));
      }
      for (const k in banims) for (const f of banims[k].frames) {
        track(loadImage(f.url).then(img => { f.img = img; }));
      }
    }
  }
  if (!(data && data.layerMix)) {   // dự án cũ: khối luôn nằm dưới NV/bot → giữ nguyên hình ảnh cũ
    const bl = State.items.filter(i => i.kind === 'block'), sp = State.items.filter(i => i.kind !== 'block');
    State.items.splice(0, State.items.length, ...bl, ...sp);
  }
  refreshAll();
  prevInvalidate();
}

/* ============================================================
   LƯU THỦ CÔNG (OPFS / IndexedDB / localStorage)
   ============================================================ */
let saving = false;
function fmtSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
function updateSaveBtn() {
  const b = document.getElementById('btnSave'); if (!b) return;
  b.textContent = saving ? 'Đang lưu…' : (State.dirty ? 'Lưu •' : 'Lưu');
  b.classList.toggle('dirty', !!State.dirty);
}
/* ---------- UNDO / REDO (snapshot, ảnh được tham chiếu để nhẹ bộ nhớ) ---------- */
const Hist = { stack: [], idx: -1, timer: null, busy: false, urls: [], map: new Map() };
function histSnap() {
  return JSON.stringify(serialize(), (k, v) => {
    if (k === 'url' && typeof v === 'string' && v.length > 200) {
      let i = Hist.map.get(v);
      if (i == null) { i = Hist.urls.length; Hist.urls.push(v); Hist.map.set(v, i); }
      return '\u0001' + i;
    }
    return v;
  });
}
function histParse(str) {
  return JSON.parse(str, (k, v) => (typeof v === 'string' && v.charCodeAt(0) === 1) ? Hist.urls[+v.slice(1)] : v);
}
function updateHistBtns() {
  const u = document.getElementById('btnUndo'), r = document.getElementById('btnRedo');
  if (u) u.disabled = Hist.idx <= 0;
  if (r) r.disabled = Hist.idx >= Hist.stack.length - 1;
}
const HIST_MAX_BYTES = 40e6;
function histGC() {   // bỏ ảnh không còn bước Undo nào dùng
  const used = new Set(), re = /\\u0001(\d+)/g;
  for (const t of Hist.stack) { let m; re.lastIndex = 0; while ((m = re.exec(t))) used.add(+m[1]); }
  for (let i = 0; i < Hist.urls.length; i++) {
    if (Hist.urls[i] != null && !used.has(i)) { Hist.map.delete(Hist.urls[i]); Hist.urls[i] = null; }
  }
}
function histPush() {
  Hist.timer = null;
  if (Hist.busy || State.playing) return;
  const snap = histSnap();
  if (Hist.stack[Hist.idx] === snap) return;
  Hist.stack.length = Hist.idx + 1;
  Hist.stack.push(snap);
  let dropped = false, total = 0;
  for (const t of Hist.stack) total += t.length;
  while (Hist.stack.length > 1 && (Hist.stack.length > 60 || total > HIST_MAX_BYTES)) { total -= Hist.stack.shift().length; dropped = true; }
  Hist.idx = Hist.stack.length - 1;
  if (dropped) histGC();
  updateHistBtns();
}
function histReset() { clearTimeout(Hist.timer); Hist.timer = null; Hist.stack = [histSnap()]; Hist.idx = 0; updateHistBtns(); }
function histGo(step) {
  if (State.playing) { toast('Hãy dừng game trước khi Undo/Redo', 'err'); return; }
  if (document.querySelector('.modal.show')) { toast('Hãy đóng cửa sổ đang mở trước khi Undo/Redo', 'err'); return; }
  if (Hist.timer) { clearTimeout(Hist.timer); histPush(); }
  const i = Hist.idx + step;
  if (i < 0 || i >= Hist.stack.length) return;
  Hist.busy = true;
  try {
    const sel = State.selectedId;
    deserialize(histParse(Hist.stack[i]));
    if (sel && State.items.some(x => x.id === sel)) selectItem(sel);
    Hist.idx = i; State.dirty = true; updateSaveBtn();
  } catch (e) { console.error(e); toast('Undo/Redo lỗi: ' + ((e && e.message) || e), 'err'); }
  finally { Hist.busy = false; }
  updateHistBtns();
}
function scheduleSave() {   // đánh dấu "chưa lưu" + ghi lịch sử Undo
  State.dirty = true; updateSaveBtn();
  if (!State.playing && !State._capturing) prevInvalidate();
  if (Hist.busy || State.playing) return;
  clearTimeout(Hist.timer);
  Hist.timer = setTimeout(histPush, 350);
}

/* ---------- COPY item bằng nhấn giữ ---------- */
function cancelHold() { if (State.hold) { clearTimeout(State.hold.t); State.hold = null; } }
function cloneItem(it) {
  const c = {};
  for (const k in it) {
    const v = it[k];
    if (k[0] === '_') continue;
    if (k === 'animations') {
      c.animations = {};
      for (const a in v) c.animations[a] = Object.assign({}, v[a], { frames: v[a].frames.map(f => Object.assign({}, f, { hitboxes: (f.hitboxes || []).map(h => Object.assign({}, h)) })) });
    } else if (k === 'tex') {
      c.tex = {}; for (const t in v) c.tex[t] = v[t] ? Object.assign({}, v[t]) : v[t];
    } else if (k === 'events' || k === 'hitboxes' || k === 'hb' || k === 'shoot' || k === 'ai' || k === 'techAnim' || k === 'txt' || k === 'hpBar') c[k] = JSON.parse(JSON.stringify(v));
    else c[k] = v;
  }
  return c;
}
function duplicateItem(id) {
  const src = State.items.find(i => i.id === id);
  if (!src) return;
  const isPlayer = src.kind === 'sprite' && src.control === 'player';
  if (!confirm('Copy "' + (src.name || 'Item') + '"?' + (isPlayer ? '\nBản sao của nhân vật điều khiển sẽ là Bot đứng yên (không bắn, không camera).' : ''))) return;
  const base = src.kind === 'sprite' ? makeSprite({}) : makeBlock({});
  const c = Object.assign(base, cloneItem(src), { id: uid(), name: (src.name || 'Item') + ' (copy)', x: src.x + 24, y: src.y + 24 });
  if (isPlayer) { c.control = 'bot'; c.camera = false; c.botPatrol = 0; c.botRange = 0; c.shoot.enabled = false; }
  State.items.splice(State.items.indexOf(src) + 1, 0, c);   // bản sao nằm ngay trên bản gốc
  selectItem(c.id);
  scheduleSave();
  toast('Đã copy: ' + c.name, 'ok');
}
async function saveProject(silent) {
  if (!State.currentProjectId || saving) return false;
  saving = true; updateSaveBtn();
  try {
    const size = await Projects.save(State.currentProjectId, serialize());
    State.dirty = false;
    if (!silent) toast('Đã lưu (' + fmtSize(size) + ' · ' + Store.name() + ')', 'ok');
    return true;
  } catch (e) {
    console.error(e);
    toast('Lưu thất bại: ' + ((e && e.message) || e), 'err', 5000);
    return false;
  } finally { saving = false; updateSaveBtn(); }
}
async function guardDirty() {
  if (!State.dirty) return true;
  if (confirm('Có thay đổi chưa lưu.\nOK = Lưu rồi tiếp tục\nHủy = Ở lại')) return await saveProject();
  return false;
}
async function loadProject(meta) {
  if (!meta) return;
  let data = null;
  try { data = await Projects.read(meta.id); } catch (e) { console.error(e); }
  if (!data) toast('Không đọc được dữ liệu dự án "' + meta.name + '"', 'err', 4000);
  State.currentProjectId = meta.id;
  await Projects.setCurrent(meta.id);
  deserialize(data || Projects.empty());
  State.editCam = { x: VW/2, y: VH/2 };
  State.dirty = false; updateSaveBtn(); updateCamInfo();
  histReset();
}

/* ============================================================
   PROJECTS UI
   ============================================================ */
/* ============================================================
   CÀI ĐẶT · THEME · FILE .mnhr
   ============================================================ */
const Settings = (function () {
  const KEY = 'mnhr_settings';
  const v = { theme: 'dark', autosave: false, warn: true };
  try { Object.assign(v, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  function apply() {
    document.documentElement.setAttribute('data-theme', v.theme === 'light' ? 'light' : 'dark');
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', v.theme === 'light' ? '#e9edf4' : '#0b0d12');
  }
  function set(k, val) { v[k] = val; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} apply(); }
  return { get: () => v, set, apply };
})();

function projectStats() {
  let sprites = 0, blocks = 0, frames = 0, hb = 0, events = 0, bytes = 0;
  for (const it of State.items) {
    if (it.kind === 'sprite') sprites++; else blocks++;
    events += (it.events || []).length;
    hb += (it.hitboxes || []).length;
    for (const k in (it.animations || {})) {
      for (const f of (it.animations[k].frames || [])) { frames++; hb += (f.hitboxes || []).length; if (f.url) bytes += f.url.length; }
    }
  }
  return { sprites, blocks, frames, hb, events, bytes };
}
async function renderSettings() {
  const st = projectStats(), meta = Projects.meta(State.currentProjectId);
  const lines = [
    ['Dự án', meta ? meta.name : '-'], ['Nhân vật / Bot', st.sprites], ['Khối', st.blocks],
    ['Frame ảnh', st.frames + ' (~' + fmtSize(st.bytes) + ')'], ['Hitbox', st.hb], ['Sự kiện', st.events],
    ['Dung lượng dự án', meta ? fmtSize(meta.size || 0) : '-'], ['Nơi lưu', Store.name()], ['Phiên bản', 'Beta 1.0.0']
  ];
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      lines.push(['Bộ nhớ trình duyệt', fmtSize(e.usage || 0) + ' / ' + fmtSize(e.quota || 0)]);
    }
  } catch (e) {}
  const box = document.getElementById('setStats');
  box.innerHTML = '';
  for (const kv of lines) {
    const r = document.createElement('div'); r.className = 'set-stat';
    const a = document.createElement('span'); a.textContent = kv[0];
    const b = document.createElement('b'); b.textContent = String(kv[1]);
    r.appendChild(a); r.appendChild(b); box.appendChild(r);
  }
  document.getElementById('setTheme').value = Settings.get().theme;
  document.getElementById('setAutosave').checked = !!Settings.get().autosave;
  document.getElementById('setWarn').checked = Settings.get().warn !== false;
}
const MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', webm: 'audio/webm', aac: 'audio/aac', m4a: 'audio/mp4', flac: 'audio/flac', ttf: 'font/ttf', otf: 'font/otf' };
async function unzipAll(file) {   // đọc mọi file trong ZIP (kiểu Store hoặc Deflate) → { tên: Uint8Array }
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Không phải file ZIP hợp lệ');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = {}, dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el2 = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/');
    p += 46 + nl + el2 + cl;
    if (name.endsWith('/') || name.split('/').some(sg => sg === '__MACOSX')) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    let data = buf.subarray(start, start + csize);
    if (method === 8) {
      if (typeof DecompressionStream === 'undefined') throw new Error('Trình duyệt không giải nén được ZIP kiểu Deflate');
      data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    } else if (method !== 0) continue;
    out[name] = data;
  }
  return out;
}
function backupName() {
  const meta = Projects.meta(State.currentProjectId);
  const n = String((meta && meta.name) || 'du-an').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  return n.replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'du-an';
}
function downloadBackupZip() {   // ZIP = TenDuAn.mnhr (không nhúng ảnh/nhạc) + thư mục assets/
  try {
    const meta = Projects.meta(State.currentProjectId), name = backupName();
    const ex = Exporter.extractAssets(serialize());
    const files = {};
    files[name + '.mnhr'] = JSON.stringify({ mnhr: 1, engine: 'Beta 1.0.0', name: meta ? meta.name : 'Dự án', savedAt: Date.now(), data: ex.data });
    for (const pth in ex.files) files[pth] = ex.files[pth];
    const bytes = Exporter.makeZip(files);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
    const a = document.createElement('a'); a.href = url; a.download = name + '_backup.zip'; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
    toast('Đã tạo ' + name + '_backup.zip (' + fmtSize(bytes.length) + ', ' + Object.keys(ex.files).length + ' file trong assets)', 'ok', 3500);
  } catch (e) { toast('Backup thất bại: ' + ((e && e.message) || e), 'err', 5000); }
}
async function importBackupZip(file) {
  let files;
  try { files = await unzipAll(file); } catch (e) { toast('Nhập ZIP thất bại: ' + ((e && e.message) || e), 'err', 5000); return; }
  const mn = Object.keys(files).filter(k => /\.mnhr$/i.test(k)).sort((a, b) => a.split('/').length - b.split('/').length)[0];
  if (!mn) { toast('ZIP này không có file .mnhr', 'err', 4000); return; }
  let obj;
  try { obj = safeParse(new TextDecoder().decode(files[mn]).trim()); } catch (e) { toast('File .mnhr trong ZIP bị hỏng', 'err', 4000); return; }
  const data = obj && obj.data ? obj.data : obj;
  if (!data || !Array.isArray(data.items)) { toast('File .mnhr thiếu dữ liệu dự án', 'err', 4000); return; }
  const dir = mn.indexOf('/') >= 0 ? mn.slice(0, mn.lastIndexOf('/') + 1) : '';
  const cache = new Map(); let miss = 0;
  const toUrl = async (ref) => {
    if (cache.has(ref)) return cache.get(ref);
    const bytes = files[ref] || files[dir + ref];
    if (!bytes) { miss++; cache.set(ref, ref); return ref; }
    const ext = ref.split('.').pop().toLowerCase();
    const u = await readAsDataURL(new Blob([bytes], { type: MIME_BY_EXT[ext] || 'application/octet-stream' }));
    cache.set(ref, u); return u;
  };
  const walk = async (o) => {
    if (Array.isArray(o)) { for (const x of o) await walk(x); return; }
    if (!o || typeof o !== 'object') return;
    if (typeof o.url === 'string' && o.url.indexOf('assets/') === 0) o.url = await toUrl(o.url);
    for (const k in o) if (o[k] && typeof o[k] === 'object') await walk(o[k]);
  };
  toast('Đang nhập backup…', 'ok', 1500);
  await walk(data);
  if (miss) toast('Thiếu ' + miss + ' file trong assets/ của ZIP — các ảnh/nhạc đó sẽ trống', 'err', 5000);
  await importMnhrObject(obj && obj.data ? obj : { name: 'Dự án', data });
}
function mnhrText() {
  const meta = Projects.meta(State.currentProjectId);
  return JSON.stringify({ mnhr: 1, engine: 'Beta 1.0.0', name: meta ? meta.name : 'Dự án', savedAt: Date.now(), data: serialize() });
}
function downloadMnhr() {
  try {
    const meta = Projects.meta(State.currentProjectId);
    const name = ((meta && meta.name) || 'du-an').replace(/[^\w\-]+/g, '_').slice(0, 40) || 'du-an';
    const url = URL.createObjectURL(new Blob([mnhrText()], { type: 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url; a.download = name + '.mnhr'; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
    toast('Đã tạo ' + name + '.mnhr', 'ok');
  } catch (e) { toast('Xuất .mnhr thất bại: ' + ((e && e.message) || e), 'err', 5000); }
}
async function copyMnhr() {
  const t = mnhrText();
  try { await navigator.clipboard.writeText(t); toast('Đã copy vào bảng nhớ tạm (' + fmtSize(t.length) + ')', 'ok'); }
  catch (e) {
    const ta = document.getElementById('mnhrPaste');
    ta.value = t; ta.focus(); ta.select();
    try { document.execCommand('copy'); toast('Đã copy (' + fmtSize(t.length) + ')', 'ok'); }
    catch (_) { toast('Trình duyệt chặn clipboard — hãy copy thủ công nội dung trong ô bên dưới', 'ok', 5000); }
  }
}
async function importMnhrText(text) {
  let obj;
  try { obj = safeParse(String(text).trim()); } catch (e) { toast('Không phải file .mnhr hợp lệ', 'err', 4000); return; }
  return importMnhrObject(obj);
}
async function importMnhrObject(obj) {
  const data = obj && obj.data ? obj.data : obj;
  if (!data || !Array.isArray(data.items)) { toast('File .mnhr thiếu dữ liệu dự án', 'err', 4000); return; }
  if (!(await guardDirty())) return;
  try {
    const m = await Projects.create(((obj && obj.name) || 'Dự án') + ' (nhập)', data);
    await loadProject(m);
    document.getElementById('settingsModal').classList.remove('show');
    toast('Đã nhập: ' + m.name, 'ok');
  } catch (e) { toast('Nhập thất bại: ' + ((e && e.message) || e), 'err', 5000); }
}
function bindSettings() {
  Settings.apply();
  const $ = (id) => document.getElementById(id);
  $('btnSettings').onclick = () => { renderSettings(); $('settingsModal').classList.add('show'); };
  $('btnCloseSettings').onclick = () => $('settingsModal').classList.remove('show');
  $('setTheme').onchange = (e) => Settings.set('theme', e.target.value);
  $('setAutosave').onchange = (e) => Settings.set('autosave', e.target.checked);
  $('setWarn').onchange = (e) => Settings.set('warn', e.target.checked);
  $('btnMnhrSave').onclick = downloadMnhr;   // backup = 1 file .mnhr (nhúng cả ảnh/nhạc/font); nhập vẫn đọc được cả .mnhr lẫn .zip
  $('btnMnhrCopy').onclick = copyMnhr;
  $('btnMnhrLoad').onclick = async () => {
    const f = await pickFiles({ accept: '*/*' });
    if (!f[0]) return;
    const hd = new Uint8Array(await f[0].slice(0, 2).arrayBuffer());
    if (hd[0] === 0x50 && hd[1] === 0x4b) importBackupZip(f[0]); else importMnhrText(await f[0].text());
  };
  $('btnMnhrPaste').onclick = async () => {
    let t = $('mnhrPaste').value;
    if (!t.trim()) { try { t = await navigator.clipboard.readText(); } catch (e) {} }
    if (!t || !t.trim()) { toast('Chưa có nội dung — dán vào ô rồi bấm lại', 'err', 3500); return; }
    importMnhrText(t);
  };
  setInterval(() => { if (Settings.get().autosave && State.dirty && !State.playing) saveProject(true); }, 30000);
}

/* ============================================================
   MENU NHẠC NỀN
   ============================================================ */
let bgmPrev = null;
function stopBgmPreview() { if (bgmPrev) { try { bgmPrev.a.pause(); } catch (e) {} bgmPrev = null; } }
async function importBgm() {
  const f = await pickFiles({ accept: 'audio/*,.mp3,.ogg,.wav,.m4a' });
  if (!f[0]) return;
  if (f[0].size > 12e6 && !confirm('File nhạc lớn (' + fmtSize(f[0].size) + '). Vẫn import?')) return;
  const url = await readAsDataURL(f[0]);
  if (!url) { toast('Không đọc được file nhạc', 'err'); return; }
  State.music.tracks.push(makeTrack({ name: f[0].name.replace(/\.[^.]+$/, ''), url }));
  renderBgmList(); scheduleSave();
}
function renderBgmList() {
  const box = document.getElementById('bgmList'); box.innerHTML = '';
  if (!State.music.tracks.length) box.appendChild(el('div', 'empty', 'Chưa có nhạc nào.'));
  State.music.tracks.forEach((t, i) => {
    const c = el('div'); c.style.cssText = 'border:1px solid #262d3f;padding:8px;margin-bottom:8px;';
    c.appendChild(row('Tên', textInput(t.name, v => { t.name = v; scheduleSave(); })));
    c.appendChild(row('Âm lượng (%)', numInput(Math.round(t.volume * 100), v => { t.volume = clamp(v, 0, 100) / 100; scheduleSave(); }, 5, 0, 100)));
    c.appendChild(row('Bắt đầu khi', selectInput(t.startOn, [['start', 'Bắt đầu chơi'], ['death', 'Người chơi chết']], v => { t.startOn = v; scheduleSave(); })));
    c.appendChild(row('Trễ (giây)', numInput(t.delay, v => { t.delay = Math.max(0, v); scheduleSave(); }, 0.5, 0)));
    c.appendChild(row('Lặp', selectInput(t.loop, [['infinite', 'Vô hạn'], ['count', 'Số lần']], v => { t.loop = v; scheduleSave(); renderBgmList(); })));
    if (t.loop === 'count') c.appendChild(row('Số lần', numInput(t.loopCount, v => { t.loopCount = Math.max(1, Math.round(v)); scheduleSave(); }, 1, 1)));
    c.appendChild(row('Kết thúc', selectInput(t.stopMode, [['never', 'Không tự dừng'], ['afterSec', 'Sau N giây'], ['onPlay', 'Khi bắt đầu chơi'], ['onDeath', 'Khi người chơi chết']], v => { t.stopMode = v; scheduleSave(); renderBgmList(); })));
    if (t.stopMode === 'afterSec') c.appendChild(row('Sau (giây)', numInput(t.stopAfter, v => { t.stopAfter = Math.max(0.1, v); scheduleSave(); }, 1, 0.1)));
    c.appendChild(row('Fade in (s)', numInput(t.fadeIn, v => { t.fadeIn = Math.max(0, v); scheduleSave(); }, 0.5, 0)));
    c.appendChild(row('Fade out (s)', numInput(t.fadeOut, v => { t.fadeOut = Math.max(0, v); scheduleSave(); }, 0.5, 0)));
    const bar = el('div'); bar.style.cssText = 'display:flex;gap:6px;margin-top:6px;';
    const pv = el('button', 'btn-mini', 'Nghe thử');
    pv.onclick = () => {
      const same = bgmPrev && bgmPrev.t === t; stopBgmPreview(); if (same) return;
      const a = new Audio(t.url); a.volume = t.volume;
      const p = a.play(); if (p && p.catch) p.catch(() => toast('Không phát được file này', 'err'));
      bgmPrev = { a, t };
    };
    const dl = el('button', 'btn-mini danger', 'Xoá');
    dl.onclick = () => { if (confirm('Xoá nhạc "' + t.name + '"?')) { stopBgmPreview(); State.music.tracks.splice(i, 1); renderBgmList(); scheduleSave(); } };
    bar.appendChild(pv); bar.appendChild(dl); c.appendChild(bar);
    box.appendChild(c);
  });
}
function openBgmModal() {
  let m = document.getElementById('bgmModal');
  if (!m) {
    m = document.createElement('div'); m.id = 'bgmModal'; m.className = 'modal';
    m.innerHTML = '<div class="modal-box" style="max-width:560px;"><h3>Nhạc nền</h3><p>Import nhạc, chọn lúc phát, lặp và lúc kết thúc. Nhạc phát khi bấm Chạy và trong game xuất ra (assets/audio).</p><div id="bgmList"></div><div class="modal-actions"><button id="btnBgmAdd" class="btn primary">＋ Import nhạc</button><button id="btnBgmClose" class="btn">Đóng</button></div></div>';
    document.body.appendChild(m);
    document.getElementById('btnBgmClose').onclick = () => { stopBgmPreview(); m.classList.remove('show'); };
    document.getElementById('btnBgmAdd').onclick = importBgm;
  }
  renderBgmList(); m.classList.add('show');
}
/* ============================================================
   ANIMATION KỸ THUẬT (khối): dữ liệu + menu + preview
   ============================================================ */
const TA_EASE = [['linear', 'Đều'], ['out', 'Chậm dần'], ['in', 'Nhanh dần'], ['inout', 'Chậm - nhanh - chậm'], ['back', 'Vọt rồi về'], ['bounce', 'Nảy'], ['elastic', 'Đàn hồi'], ['bezier', 'Tự chỉnh (2 điểm điều khiển)']];
const TA_CAM_PROPS = [['x', 'Vị trí X', 1], ['y', 'Vị trí Y', 1], ['zoom', 'Zoom (1 = gốc)', 0.05], ['rot', 'Xoay (độ)', 1], ['fade', 'Fade màn hình (0-1)', 0.05], ['letter', 'Viền điện ảnh (0-0.5)', 0.01], ['shake', 'Rung liên tục (px)', 0.5]];
const TA_CAM_ACTIONS = [['shake', 'Rung màn hình'], ['camFollow', 'Bật/tắt camera bám NV'], ['camTarget', 'Đổi NV mà camera bám'], ['camSmooth', 'Đổi độ mượt bám camera'], ['camBounds', 'Giới hạn vùng camera'],
  ['signal', 'Gửi tín hiệu (cho nhân vật / khối)'], ['var', 'Đổi biến game'], ['sound', 'Phát âm thanh (bíp)'], ['startBlock', 'Chạy animation của khối'], ['setProps', 'Đổi thuộc tính của NV/Khối'], ['stopAnim', 'Dừng chuỗi này']];
const taIsCam = () => !!(taUI.item && taUI.item.kind === 'camera');
const taInScr = (it) => !!(it && ['menu', 'over'].some(k => State.ui.screens[k] && State.ui.screens[k].objects.indexOf(it) >= 0));
const taPool = (it) => { for (const k of ['menu', 'over']) { const S = State.ui.screens[k]; if (S && S.objects.indexOf(it) >= 0) return S.objects.filter(o => o.type === 'block'); } return State.items; };   // khối trên màn hình chỉ thấy khối cùng màn hình
const taActs = () => taIsCam() ? TA_CAM_ACTIONS : TA_ACTIONS;
const taAllActs = () => TA_ACTIONS.concat(TA_CAM_ACTIONS);
const TA_PROPS = [['x', 'Vị trí X', 1], ['y', 'Vị trí Y', 1], ['rot', 'Xoay (độ)', 1], ['sc', 'Phóng to (đều)', 0.05], ['sx', 'Rộng (nhân)', 0.05], ['sy', 'Cao (nhân)', 0.05], ['alpha', 'Độ mờ (0-1)', 0.05]];
const TA_ACTIONS = [['shake', 'Rung màn hình'], ['customAnim', 'Phát animation tuỳ chỉnh của khối'], ['signal', 'Gửi tín hiệu (cho nhân vật / khối)'], ['solid', 'Bật/tắt va chạm (rắn)'],
  ['hazard', 'Bật/tắt gây sát thương'], ['visible', 'Hiện/ẩn khối'], ['var', 'Đổi biến game'], ['sound', 'Phát âm thanh (bíp)'], ['startBlock', 'Chạy animation của khối khác'], ['stopAnim', 'Dừng chuỗi này'], ['setProps', 'Đổi thuộc tính của NV/Khối khác']];
const taUI = { item: null, t: 0, playing: false, last: 0, sel: null, zoom: 1, px: 0, py: 0, mode: 'normal', cur: null, view: null, bezIn: [] };
const TA_CSS = '#taModal .modal-box{width:min(780px,98vw);max-width:98vw;max-height:96vh;max-height:96dvh;overflow:auto;padding:0 10px 10px;box-sizing:border-box;}' +
  '#taHead{position:sticky;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--panel,#14161c);padding:6px 0;min-height:36px;}' +
  '#taHead h3{margin:0;font-size:15px;}' +
  '#taPrevWrap{position:sticky;top:46px;z-index:5;background:var(--panel,#14161c);padding-bottom:6px;}' +
  '#taPrev{width:100%;display:block;touch-action:none;background:#0f1115;cursor:grab;}' +
  '#taTL{width:100%;height:36px;display:block;margin-top:6px;touch-action:none;background:#0f1115;}' +
  '#taCtl{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px;}' +
  '#taCtl button{min-width:44px;min-height:38px;}#taSeek{flex:1;min-width:110px;}' +
  '#taPrevWrap.min{display:flex;gap:8px;align-items:center;padding-bottom:4px;}' +
  '#taPrevWrap.min #taPrev{width:112px;height:64px;flex:none;}' +
  '#taPrevWrap.min #taCtl{margin:0;flex:1;}#taPrevWrap.min #taCtl>:not(#taPlay):not(#taMinBtn){display:none;}' +
  '#taPrevWrap.min #taTL,#taPrevWrap.min #taHint{display:none;}' +
  '#taModal .row{flex-wrap:wrap;gap:6px;}#taModal input[type=number],#taModal input[type=text],#taModal select{min-height:36px;}' +
  '@media (min-width:900px){#taModal .modal-box{display:grid;grid-template-columns:minmax(360px,1fr) minmax(380px,1fr);column-gap:14px;align-items:start;width:min(1240px,97vw);}' +
  '#taModal .modal-box>#taHead,#taModal .modal-box>.modal-actions{grid-column:1/-1;}#taPrevWrap{grid-column:1;grid-row:2;}' +
  '#taBody{grid-column:2;grid-row:2;max-height:78vh;overflow:auto;padding-right:6px;}}' +
  '@media (orientation:landscape) and (max-height:560px){#taModal .modal-box{display:grid;grid-template-columns:minmax(220px,40%) 1fr;column-gap:10px;width:99vw;max-width:99vw;height:98vh;height:98dvh;max-height:none;overflow:hidden;padding:0 8px 6px;}' +
  '#taHead{grid-column:1/-1;position:static;}#taPrevWrap{grid-column:1;grid-row:2;position:static;overflow:auto;}' +
  '#taBody{grid-column:2;grid-row:2;overflow:auto;max-height:none;}#taModal .modal-actions{display:none;}}';
function newTechAnim() {
  return { enabled: true, trigger: { type: 'start', delay: 0, name: '', button: '', cond: { var: '', op: '>=', value: '1' } }, repeat: 'none', repMode: 'all', count: 0,
    carry: true, once: false, retrigger: 'ignore', space: 'rel', origin: { x: 0, y: 0 }, hitScale: true, hitRot: true, steps: [], rules: [] };
}
function newTechStep(ta, it) {
  const last = ta.steps[ta.steps.length - 1];
  return { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: 'Bước ' + (ta.steps.length + 1), dur: 1,
    after: { ref: last ? last.id : 'start', mode: 'end', delay: 0 },
    props: it.kind === 'camera' ? { zoom: { on: true, from: null, to: 1.5 } } : { x: { on: true, from: ta.space === 'abs' ? it.x : 0, to: ta.space === 'abs' ? it.x + 100 : 100 } }, ease: 'linear', bez: [0.25, 0.1, 0.25, 1] };
}
function sanitizeTech(t) {
  if (!t || typeof t !== 'object') return null;
  const num = (v, d) => isFinite(+v) ? +v : d;
  const out = newTechAnim(), tg = t.trigger || {};
  out.enabled = t.enabled !== false;
  out.carry = t.carry !== false;
  out.hitScale = t.hitScale !== false; out.hitRot = t.hitRot !== false;
  out.origin = { x: Math.max(-500, Math.min(500, num(t.origin && t.origin.x, 0))), y: Math.max(-500, Math.min(500, num(t.origin && t.origin.y, 0))) };
  out.trigger = { type: ['start', 'touch', 'signal', 'button', 'var'].indexOf(tg.type) >= 0 ? tg.type : 'start', delay: Math.max(0, num(tg.delay, 0)), name: String(tg.name || ''), button: String(tg.button || ''),
    cond: { var: String((tg.cond && tg.cond.var) || ''), op: String((tg.cond && tg.cond.op) || '>='), value: String(tg.cond && tg.cond.value != null ? tg.cond.value : '1') } };
  if (typeof t.fadeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(t.fadeColor)) out.fadeColor = t.fadeColor;
  out.repeat = ['none', 'loop', 'pingpong'].indexOf(t.repeat) >= 0 ? t.repeat : 'none';
  out.repMode = t.repMode === 'step' ? 'step' : 'all';
  out.count = Math.max(0, Math.round(num(t.count, 0)));
  out.once = !!t.once; out.retrigger = t.retrigger === 'restart' ? 'restart' : 'ignore'; out.space = t.space === 'abs' ? 'abs' : 'rel';
  const ids = {};
  out.steps = (Array.isArray(t.steps) ? t.steps : []).map((st, i) => {
    let id = String((st && st.id) || ('s' + i)); while (ids[id]) id += '_'; ids[id] = 1;
    const props = {};
    ['x', 'y', 'rot', 'sx', 'sy', 'sc', 'alpha', 'zoom', 'fade', 'letter', 'shake'].forEach(k => {
      const p = st && st.props && st.props[k];
      if (p && p.on) props[k] = { on: true, from: (p.from === null || p.from === undefined || p.from === '') ? null : num(p.from, 0), to: num(p.to, 0) };
    });
    const a = (st && st.after) || {};
    return { id, name: String((st && st.name) || ('Bước ' + (i + 1))), dur: Math.max(0, num(st && st.dur, 1)),
      rep: ['once', 'loop', 'pingpong'].indexOf(st && st.rep) >= 0 ? st.rep : 'once', rn: Math.max(1, Math.min(999, Math.round(num(st && st.rn, 2)))),
      after: { ref: a.ref ? String(a.ref) : 'start', mode: a.mode === 'start' ? 'start' : 'end', delay: Math.max(0, num(a.delay, 0)) },
      props, ease: TA_EASE.some(e => e[0] === (st && st.ease)) ? st.ease : 'linear',
      bez: (st && Array.isArray(st.bez) && st.bez.length === 4) ? st.bez.map(v => num(v, 0)) : [0.25, 0.1, 0.25, 1] };
  });
  out.rules = (Array.isArray(t.rules) ? t.rules : []).map((r, i) => ({ id: String((r && r.id) || ('r' + i)), step: String((r && r.step) || ''),
    after: (r && r.after && r.after.kind === 'rule' && r.after.ref) ? { kind: 'rule', ref: String(r.after.ref) } : null, when: (r && r.when === 'start') ? 'start' : 'end', delay: Math.max(0, num(r && r.delay, 0)), action: String((r && r.action) || 'shake'), params: JSON.parse(JSON.stringify((r && r.params) || {})) }));
  return out;
}
function taTotal() { return Math.max(0.01, RT.techSchedule(taUI.item.techAnim, taUI.item).total); }
function taStep(id) { return taUI.item.techAnim.steps.find(x => x.id === id) || null; }

function taDrawCam() {   // xem trước đúng góc nhìn camera (zoom/xoay/fade/viền) tại thời điểm t
  const cv = document.getElementById('taPrev'); if (!cv || !taUI.item) return;
  const ta = taUI.item.techAnim, g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const sched = RT.techSchedule(ta, null), T = Math.max(0.01, sched.total);
  const fol = State.items.find(i => i.kind === 'sprite' && i.camera);
  const nat = { x: fol ? fol.x : VW / 2, y: fol ? fol.y : VH / 2 };
  const fx = RT.evalCam(ta, taUI.t, sched, nat);
  const off = taUI.off || (taUI.off = document.createElement('canvas')); off.width = VW; off.height = VH;
  RT.render(off.getContext('2d'), { items: State.items, camera: { x: nat.x, y: nat.y }, projectiles: [], particles: [], floatingTexts: [], opts: {}, ui: State.ui, playing: false, _camFx: fx }, { editor: false });
  taUI.view = { W, H, sc: 1, sc0: 1, ox: 0, oy: 0, c0x: 0, c0y: 0 };
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0f1115'; g.fillRect(0, 0, W, H);
  const k = Math.min(W / VW, H / VH), w = VW * k, h = VH * k, x0 = (W - w) / 2, y0 = (H - h) / 2;
  g.drawImage(off, x0, y0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
  g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.textAlign = 'left';
  g.fillText('t = ' + taUI.t.toFixed(2) + 's / ' + T.toFixed(2) + 's · zoom ' + fx.zoom.toFixed(2) + ' · xoay ' + Math.round(fx.rot) + '° · fade ' + fx.fade.toFixed(2), 8, 16);
  const fl = [];
  ta.rules.forEach(r => { const tau = taRuleTime(ta, sched, r); if (tau != null && taUI.t >= tau && taUI.t - tau < 0.45) { const a = taAllActs().find(x => x[0] === r.action); fl.push(a ? a[1] : r.action); } });
  g.fillStyle = '#7fbf63'; g.textAlign = 'center';
  fl.slice(0, 3).forEach((f, i) => g.fillText('▶ ' + f, W / 2, 34 + i * 16));
  taTimeline();
}
function taOtherT(ta, T, t) {   // thời điểm tương ứng trong chuỗi của khối khác (theo kiểu lặp của nó)
  const lp = RT.loopOf(ta), cnt = Math.max(0, Math.round(ta.count || 0));
  if (lp === 'none') return Math.min(t, T);
  const period = lp === 'pingpong' ? 2 * T : T, cyc = Math.floor(t / period);
  if (cnt > 0 && cyc >= cnt) return lp === 'pingpong' ? 0 : T;
  const u = t - cyc * period; return (lp === 'pingpong' && u > T) ? 2 * T - u : u;
}
function taGhost(g, o, t) {   // vẽ NV/khối khác: hình thật + animation đang chạy, nhưng mờ
  let xf = null;
  if (o.kind === 'block' && o.techAnim && o.techAnim.enabled && o.techAnim.steps && o.techAnim.steps.length) {
    try { const sc = RT.techSchedule(o.techAnim, o); xf = RT.evalTech(o, o.techAnim, taOtherT(o.techAnim, Math.max(0.01, sc.total), t), sc); } catch (_) { xf = null; }
  }
  const an = o.animations && (o.kind === 'block' ? o.animations.default : (o.animations.idle || o.animations.default));
  let img = null;
  if (an && an.frames && an.frames.length) { const f = an.frames[Math.floor(t * (an.fps || 8)) % an.frames.length]; img = f && f.img; }
  if (!img && o.tex && o.tex.all && o.tex.all.img) img = o.tex.all.img;
  const xa = xf ? Math.max(0, Math.min(1, xf.alpha)) : 1;
  g.save();
  if (xf) { g.translate(o.x + xf.px + xf.dx, o.y + xf.py + xf.dy); g.rotate(xf.rot); g.scale(xf.sx, xf.sy); g.translate(-(o.x + xf.px), -(o.y + xf.py)); }
  if (o.isText) { g.globalAlpha = 0.4 * xa; RT.drawTextItem(g, o, o.x, o.y); }
  else if (img && img.complete !== false) { g.globalAlpha = 0.4 * xa; g.drawImage(img, o.x - o.w / 2, o.y - o.h / 2, o.w, o.h); }
  else { g.globalAlpha = xa; g.fillStyle = o.kind === 'block' ? 'rgba(130,140,160,.28)' : 'rgba(111,168,90,.35)'; g.fillRect(o.x - o.w / 2, o.y - o.h / 2, o.w, o.h); }
  g.restore();
}
function taDraw() {
  const cv = document.getElementById('taPrev'); if (!cv || !taUI.item) return;
  if (taIsCam()) { taDrawCam(); return; }
  const it = taUI.item, ta = it.techAnim, g = cv.getContext('2d');
  const sched = RT.techSchedule(ta, taUI.item), T = Math.max(0.01, sched.total);
  let x0 = it.x - it.w / 2, y0 = it.y - it.h / 2, x1 = it.x + it.w / 2, y1 = it.y + it.h / 2;
  const path = [];
  for (let i = 0; i <= 60; i++) {
    const xf = RT.evalTech(it, ta, T * i / 60, sched);
    path.push([it.x + xf.dx, it.y + xf.dy]);
    for (const b of RT.blockBoxes(it, xf)) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  }
  const mx = Math.max(40, (x1 - x0) * 0.15), my = Math.max(40, (y1 - y0) * 0.15);
  x0 -= mx; x1 += mx; y0 -= my; y1 += my;
  const W = cv.width, H = cv.height, sc0 = Math.min(W / (x1 - x0), H / (y1 - y0));
  const c0x = (x0 + x1) / 2, c0y = (y0 + y1) / 2;
  const sc = sc0 * taUI.zoom, cx = c0x + taUI.px, cy = c0y + taUI.py;
  const ox = W / 2 - cx * sc, oy = H / 2 - cy * sc;
  taUI.view = { W, H, sc, sc0, ox, oy, c0x, c0y };
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0f1115'; g.fillRect(0, 0, W, H);
  g.setTransform(sc, 0, 0, sc, ox, oy);
  const vx0 = -ox / sc, vx1 = (W - ox) / sc, vy0 = -oy / sc, vy1 = (H - oy) / sc;
  let gs = 50; while (gs * sc < 28) gs *= 2; while (gs * sc > 150 && gs > 1) gs /= 2;
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1 / sc; g.beginPath();
  for (let x = Math.floor(vx0 / gs) * gs; x <= vx1; x += gs) { g.moveTo(x, vy0); g.lineTo(x, vy1); }
  for (let y = Math.floor(vy0 / gs) * gs; y <= vy1; y += gs) { g.moveTo(vx0, y); g.lineTo(vx1, y); }
  g.stroke();
  if (it.type !== 'block') for (const o of State.items) if (o !== it) taGhost(g, o, taUI.t);
  g.setLineDash([6 / sc, 5 / sc]); g.strokeStyle = 'rgba(255,184,107,.85)'; g.lineWidth = 1.5 / sc; g.beginPath();
  path.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.setLineDash([]);
  g.font = (11 / sc) + 'px sans-serif';
  ta.steps.forEach((st, i) => {
    const a = RT.evalTech(it, ta, sched.S[st.id], sched), b2 = RT.evalTech(it, ta, sched.S[st.id] + RT.stepEff(ta, st), sched);
    [[a, 'A', '#7fbf63'], [b2, 'B', '#e0a030']].forEach(m => {
      g.fillStyle = m[2]; g.beginPath(); g.arc(it.x + m[0].dx, it.y + m[0].dy, 4 / sc, 0, 7); g.fill();
      g.fillText((i + 1) + m[1], it.x + m[0].dx + 6 / sc, it.y + m[0].dy - 6 / sc);
    });
  });
  const xf = RT.evalTech(it, ta, taUI.t, sched);
  g.save(); g.globalAlpha = xf.alpha; g.translate(it.x + xf.px + xf.dx, it.y + xf.py + xf.dy); g.rotate(xf.rot); g.scale(xf.sx, xf.sy); g.translate(-xf.px, -xf.py);
  const fr = it.animations && it.animations.default && it.animations.default.frames[0];
  const img = (fr && fr.img) || (it.tex && it.tex.all && it.tex.all.img);
  if (it.isText) RT.drawTextItem(g, it, 0, 0);
  else if (img && img.complete !== false) g.drawImage(img, -it.w / 2, -it.h / 2, it.w, it.h);
  else { g.fillStyle = '#6c7a99'; g.fillRect(-it.w / 2, -it.h / 2, it.w, it.h); }
  g.restore();
  g.strokeStyle = '#7fbf63'; g.lineWidth = 1.5 / sc;
  for (const b of RT.blockBoxes(it, xf)) {
    const p = b.poly || [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
    g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.stroke();
  }
  { const qx = it.x + xf.px + xf.dx, qy = it.y + xf.py + xf.dy, rr = 8 / sc;
    g.strokeStyle = '#ff5a5a'; g.lineWidth = 2 / sc; g.beginPath();
    g.arc(qx, qy, rr * 0.7, 0, 7); g.moveTo(qx - rr * 1.5, qy); g.lineTo(qx + rr * 1.5, qy); g.moveTo(qx, qy - rr * 1.5); g.lineTo(qx, qy + rr * 1.5); g.stroke(); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.font = '13px sans-serif';
  g.fillText('t = ' + taUI.t.toFixed(2) + 's / ' + T.toFixed(2) + 's   (xanh = hitbox · đỏ = điểm neo, kéo được)', 8, 16);
  const fl = [];
  ta.rules.forEach(r => { const tau = taRuleTime(ta, sched, r); if (tau != null && taUI.t >= tau && taUI.t - tau < 0.45) { const a = TA_ACTIONS.find(x => x[0] === r.action); fl.push(a ? a[1] : r.action); } });
  g.fillStyle = '#7fbf63'; g.font = '13px sans-serif'; g.textAlign = 'center';
  fl.slice(0, 3).forEach((f, i) => g.fillText('▶ ' + f, W / 2, 34 + i * 16));
  g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText(Math.round(taUI.zoom * 100) + '%', W - 8, 16);
  g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '11px sans-serif';
  if (taUI.cur) g.fillText('x ' + Math.round(taUI.cur[0]) + ' · y ' + Math.round(taUI.cur[1]), 8, H - 8);
  taTimeline();
}
function taRuleTime(ta, sc, r) { return sc.R && sc.R[r.id] != null ? sc.R[r.id] : null; }
function taTimeline() {
  const cv = document.getElementById('taTL'); if (!cv || !taUI.item) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), r = cv.getBoundingClientRect();
  const w = Math.max(160, Math.round((r.width || 300) * dpr)), h = Math.round(36 * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const ta = taUI.item.techAnim, sc = RT.techSchedule(ta, taUI.item), T = Math.max(0.01, sc.total), g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0f1115'; g.fillRect(0, 0, w, h);
  const pad = 6 * dpr, X = (t) => pad + t / T * (w - 2 * pad);
  ta.steps.forEach((st, i) => {
    g.fillStyle = st.id === taUI.sel ? '#e0a030' : 'rgba(130,160,220,.8)';
    g.fillRect(X(sc.S[st.id]), (4 + (i % 3) * 7) * dpr, Math.max(2 * dpr, X(sc.S[st.id] + RT.stepEff(ta, st)) - X(sc.S[st.id])), 5 * dpr);
  });
  ta.rules.forEach(rl => {
    const t = taRuleTime(ta, sc, rl); if (t == null) return;
    const x = X(t), y = 28 * dpr; g.fillStyle = '#7fbf63';
    g.beginPath(); g.moveTo(x, y - 6 * dpr); g.lineTo(x - 4 * dpr, y + 4 * dpr); g.lineTo(x + 4 * dpr, y + 4 * dpr); g.fill();
  });
  g.strokeStyle = '#fff'; g.lineWidth = dpr; g.beginPath(); g.moveTo(X(taUI.t), 0); g.lineTo(X(taUI.t), h); g.stroke();
}
function taPivotScreen() {
  if (taIsCam()) return null;
  const it = taUI.item, ta = it.techAnim, v = taUI.view; if (!v) return null;
  const xf = RT.evalTech(it, ta, taUI.t, RT.techSchedule(ta, it));
  return { x: v.ox + (it.x + xf.px + xf.dx) * v.sc, y: v.oy + (it.y + xf.py + xf.dy) * v.sc, xf };
}
function taPivotHit(p) { const q = taPivotScreen(); return !!q && Math.hypot(q.x - p[0], q.y - p[1]) < 22; }
function taPivotSet(p) {
  const it = taUI.item, ta = it.techAnim, v = taUI.view, q = taPivotScreen(); if (!v || !q) return;
  const wx = (p[0] - v.ox) / v.sc - q.xf.dx, wy = (p[1] - v.oy) / v.sc - q.xf.dy;   // điểm neo gốc (bỏ phần dịch chuyển hiện tại)
  const rnd = (n) => Math.round(Math.max(-500, Math.min(500, n)) * 10) / 10;
  ta.origin = { x: rnd((wx - it.x) / (it.w / 2) * 100), y: rnd((wy - it.y) / (it.h / 2) * 100) };
  taOriginSync(); taDraw();
}
function taOriginSync() {
  const ta = taUI.item.techAnim, c = taUI.originCtl || {};
  ['x', 'y'].forEach(ax => { const k = c[ax]; if (!k) return; k.rg.value = String(Math.max(-100, Math.min(100, ta.origin[ax]))); k.nb.value = ta.origin[ax]; });
}
function taOriginRow(label, ax) {
  const ta = taUI.item.techAnim;
  const r = el('div', 'row'); r.appendChild(el('span', null, label));
  const w = el('div'); w.style.cssText = 'display:flex;gap:6px;align-items:center;flex:1;min-width:180px;';
  const rg = document.createElement('input'); rg.type = 'range'; rg.min = '-100'; rg.max = '100'; rg.step = '1'; rg.style.flex = '1';
  const nb = document.createElement('input'); nb.type = 'number'; nb.className = 'inp'; nb.step = '5'; nb.style.width = '84px';
  rg.value = String(Math.max(-100, Math.min(100, ta.origin[ax]))); nb.value = ta.origin[ax];
  const set = (v) => { v = Math.max(-500, Math.min(500, isFinite(v) ? v : 0)); ta.origin[ax] = v; rg.value = String(Math.max(-100, Math.min(100, v))); if (nb.value !== String(v)) nb.value = v; taDraw(); scheduleSave(); };
  rg.oninput = () => set(+rg.value); nb.oninput = () => set(parseFloat(nb.value));
  w.appendChild(rg); w.appendChild(nb); r.appendChild(w);
  (taUI.originCtl = taUI.originCtl || {})[ax] = { rg, nb };
  return r;
}
function taApplySize() {
  const cv = document.getElementById('taPrev'); if (!cv) return;
  const wide = window.innerWidth >= 900, land = window.innerWidth > window.innerHeight && window.innerHeight <= 560;
  const wrap = document.getElementById('taPrevWrap'); if (wrap) wrap.classList.toggle('min', taUI.mode === 'min');
  let h;
  if (taUI.mode === 'min') h = '64px';
  else if (taUI.mode === 'big') h = wide ? 'min(70vh,620px)' : (land ? 'min(70vh,330px)' : 'min(62vh,520px)');
  else h = wide ? '300px' : (land ? 'min(44vh,190px)' : 'min(24vh,180px)');
  cv.style.height = h;
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(100, Math.round(r.width * dpr)), hh = Math.max(60, Math.round(r.height * dpr));
  if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
  const b = document.getElementById('taSizeBtn'); if (b) { b.textContent = taUI.mode === 'big' ? 'Thu nhỏ' : 'Phóng to'; b.disabled = taUI.mode === 'min'; }
  const mb = document.getElementById('taMinBtn'); if (mb) mb.textContent = taUI.mode === 'min' ? 'Mở rộng' : 'Thu gọn';
  taDraw();
}
function taToggleBig() { taUI.mode = taUI.mode === 'big' || taUI.mode === 'min' ? 'normal' : 'big'; taApplySize(); }
function taZoomAt(sx, sy, f) {   // zoom quanh điểm (sx, sy) trên khung, giữ nguyên điểm thế giới dưới con trỏ
  const v = taUI.view; if (!v) return;
  const nz = Math.max(0.1, Math.min(8, taUI.zoom * f));
  const wx = (sx - v.ox) / v.sc, wy = (sy - v.oy) / v.sc, nsc = v.sc0 * nz;
  taUI.zoom = nz;
  taUI.px = (v.W / 2 - (sx - wx * nsc)) / nsc - v.c0x;
  taUI.py = (v.H / 2 - (sy - wy * nsc)) / nsc - v.c0y;
  taDraw();
}
function taWatchGame() {   // nhấn giữ khung xem trước: chạy game với NV bị ẩn để xem animation trong game thật
  const it = taUI.item; if (!it || State.playing) return;
  if (it.type === 'block') { toast('Khối trên màn hình Menu/Game Over: xem thử bằng nút "Chạy lại animation" ở tab UI', 'ok', 3500); return; }
  taUI.playing = false;
  const m = document.getElementById('taModal'); if (m) m.classList.remove('show');
  play({ watch: it });
  toast('Đang xem game (NV bị ẩn, khỏi cần vượt ải) · kéo màn hình để nhìn quanh · bấm Dừng để quay lại Animation', 'ok', 4200);
}
function taBindPreview(cv) {
  const ptrs = new Map(); let lastTap = 0, moved = 0, pd = 0, lastMid = null, pivDrag = null, lpTimer = null;
  const lpClear = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } };
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / (r.width || 1), (e.clientY - r.top) * cv.height / (r.height || 1)]; };
  cv.addEventListener('pointerdown', (e) => {
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    if (taUI.mode !== 'min' && ptrs.size === 0 && taPivotHit(pos(e))) { pivDrag = e.pointerId; return; }   // kéo điểm neo
    ptrs.set(e.pointerId, pos(e)); moved = 0;
    lpClear();
    if (ptrs.size === 1) lpTimer = setTimeout(() => { lpTimer = null; if (ptrs.size === 1 && moved < 8) { ptrs.clear(); taWatchGame(); } }, 600);
    if (ptrs.size === 2) { const a = Array.from(ptrs.values()); pd = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); lastMid = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2]; }
  });
  cv.addEventListener('pointermove', (e) => {
    const p = pos(e), prev = ptrs.get(e.pointerId), v = taUI.view;
    if (pivDrag === e.pointerId) { taPivotSet(p); return; }
    if (v) taUI.cur = [(p[0] - v.ox) / v.sc, (p[1] - v.oy) / v.sc];
    if (!prev) { taDraw(); return; }
    ptrs.set(e.pointerId, p);
    if (ptrs.size === 1) {
      moved += Math.abs(p[0] - prev[0]) + Math.abs(p[1] - prev[1]);
      if (moved >= 8) lpClear();
      if (v && moved >= 8) { taUI.px -= (p[0] - prev[0]) / v.sc; taUI.py -= (p[1] - prev[1]) / v.sc; }
      taDraw();
    } else if (ptrs.size === 2 && v) {
      const a = Array.from(ptrs.values()), d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), mid = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2];
      moved += 99; lpClear();
      if (pd > 0) taZoomAt(mid[0], mid[1], d / pd);
      const v2 = taUI.view;
      if (lastMid && v2) { taUI.px -= (mid[0] - lastMid[0]) / v2.sc; taUI.py -= (mid[1] - lastMid[1]) / v2.sc; }
      pd = d; lastMid = mid; taDraw();
    }
  });
  const end = (e) => {
    if (pivDrag === e.pointerId) { pivDrag = null; scheduleSave(); return; }
    lpClear();
    const had = ptrs.delete(e.pointerId);
    if (ptrs.size < 2) { pd = 0; lastMid = null; }
    if (had && ptrs.size === 0 && moved < 8 && e.type === 'pointerup') {   // chạm 2 lần = phóng to / thu nhỏ khung xem trước
      const now = Date.now();
      if (now - lastTap < 320) { lastTap = 0; taToggleBig(); } else lastTap = now;
    }
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); taZoomAt(p[0], p[1], e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
}
function taLoop(ts) {
  const m = document.getElementById('taModal');
  if (!taUI.playing || !m || !m.classList.contains('show')) { taUI.playing = false; return; }
  const dt = Math.min(0.1, (ts - taUI.last) / 1000); taUI.last = ts;
  const T = taTotal(); taUI.t += dt; if (taUI.t > T) taUI.t = 0;
  const sk = document.getElementById('taSeek'); if (sk) sk.value = String(Math.round(taUI.t / T * 1000));
  taDraw(); requestAnimationFrame(taLoop);
}
const TA_BEZ = { linear: [0, 0, 1, 1], in: [0.55, 0.085, 0.68, 0.53], out: [0.25, 0.46, 0.45, 0.94], inout: [0.455, 0.03, 0.515, 0.955], back: [0.34, 1.56, 0.64, 1] };
function taCurveGeom(cv) { return { L: 16, R: cv.width - 16, T: 14, B: cv.height - 14, vmin: -1, vmax: 2 }; }
function taCurve(cv, st) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, G = taCurveGeom(cv);
  const X = (u) => G.L + u * (G.R - G.L), Y = (v) => G.B - (v - G.vmin) / (G.vmax - G.vmin) * (G.B - G.T);
  g.fillStyle = '#0f1115'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.setLineDash([4, 4]);
  [0, 1].forEach(v => { g.beginPath(); g.moveTo(G.L, Y(v)); g.lineTo(G.R, Y(v)); g.stroke(); });
  [0, 1].forEach(u => { g.beginPath(); g.moveTo(X(u), G.T); g.lineTo(X(u), G.B); g.stroke(); });
  g.setLineDash([]);
  if (st.ease === 'bezier') {
    const b = st.bez; g.strokeStyle = 'rgba(224,160,48,.55)';
    g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(b[0]), Y(b[1])); g.moveTo(X(1), Y(1)); g.lineTo(X(b[2]), Y(b[3])); g.stroke();
  }
  g.strokeStyle = '#e0a030'; g.lineWidth = 2.5; g.beginPath();
  for (let i = 0; i <= 80; i++) { const u = i / 80, v = RT.easeFn(st, u); if (i) g.lineTo(X(u), Y(v)); else g.moveTo(X(u), Y(v)); }
  g.stroke();
  if (st.ease === 'bezier') {
    const b = st.bez; g.fillStyle = '#7fbf63';
    [[b[0], b[1]], [b[2], b[3]]].forEach(p => { g.beginPath(); g.arc(X(p[0]), Y(p[1]), 9, 0, 7); g.fill(); });
  }
  g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '11px sans-serif'; g.fillText('thời gian →', G.R - 62, G.B + 11); g.fillText('giá trị', 4, G.T - 2);
}
function taBindCurve(cv, st) {
  let drag = -1;
  const G = taCurveGeom(cv), X = (u) => G.L + u * (G.R - G.L), Y = (v) => G.B - (v - G.vmin) / (G.vmax - G.vmin) * (G.B - G.T);
  const pt = (e) => {
    const r = cv.getBoundingClientRect(), px = (e.clientX - r.left) * cv.width / (r.width || 1), py = (e.clientY - r.top) * cv.height / (r.height || 1);
    return { px, py, u: (px - G.L) / (G.R - G.L), v: G.vmin + (G.B - py) / (G.B - G.T) * (G.vmax - G.vmin) };
  };
  cv.addEventListener('pointerdown', (e) => {
    if (st.ease !== 'bezier') return;
    const p = pt(e); let best = -1, bd = 34 * 34;
    [0, 1].forEach(i => { const dx = X(st.bez[i * 2]) - p.px, dy = Y(st.bez[i * 2 + 1]) - p.py, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } });
    if (best >= 0) { drag = best; try { cv.setPointerCapture(e.pointerId); } catch (_) {} if (e.preventDefault) e.preventDefault(); }
  });
  cv.addEventListener('pointermove', (e) => {
    if (drag < 0) return;
    const p = pt(e);
    st.bez[drag * 2] = Math.round(Math.max(0, Math.min(1, p.u)) * 100) / 100;
    st.bez[drag * 2 + 1] = Math.round(Math.max(-1, Math.min(2, p.v)) * 100) / 100;
    taCurve(cv, st); taDraw();
    (taUI.bezIn || []).forEach((inp, i) => { if (inp) inp.value = st.bez[i]; });
  });
  const end = () => { if (drag >= 0) { drag = -1; scheduleSave(); } };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}
function taDefaultTo(key, ta, it) {
  if (it.kind === 'camera') { const d = { x: ta.space === 'abs' ? it.x + 100 : 100, y: ta.space === 'abs' ? it.y - 100 : -100, zoom: 1.5, rot: 10, fade: 1, letter: 0.12, shake: 4 }; return d[key] != null ? d[key] : 1; }
  if (key === 'sc') return 1.5;
  if (key === 'x') return ta.space === 'abs' ? it.x + 100 : 100;
  if (key === 'y') return ta.space === 'abs' ? it.y - 100 : -100;
  if (key === 'rot') return 90;
  if (key === 'alpha') return 0;
  return 1;
}
function taStepForm(st, ta, it, box) {
  const order = ta.steps.indexOf(st);
  box.appendChild(row('Tên', textInput(st.name, v => { st.name = v; taRefreshList(); })));
  box.appendChild(row('Thời gian chạy (s)', numInput(st.dur, v => { st.dur = Math.max(0, v); taRefreshAll(); }, 0.1, 0)));
  if (ta.repMode === 'step') {   // lặp riêng cho từng bước
    box.appendChild(row('Lặp bước này', selectInput(st.rep || 'once', [['once', 'Chạy 1 lần'], ['loop', 'Lặp lại'], ['pingpong', 'Ping-pong (đi rồi quay về)']], v => { st.rep = v; if (!(st.rn >= 1)) st.rn = 2; taRefreshAll(); taRender(); })));
    if (st.rep && st.rep !== 'once') {
      box.appendChild(row('Số lần', numInput(st.rn >= 1 ? st.rn : 2, v => { st.rn = Math.max(1, Math.min(999, Math.round(v))); taRefreshAll(); }, 1, 1)));
      box.appendChild(el('div', 'ev-hint', 'Bước này chạy tổng cộng ' + (RT.stepEff(ta, st)).toFixed(2) + ' giây. Các bước đặt "sau bước này" tự lùi theo. Ping-pong 1 lần = đi rồi quay về, kết thúc ở giá trị đầu.'));
    }
  }
  const others = ta.steps.filter(x => x !== st).map(x => [x.id, x.name]);
  box.appendChild(row('Bắt đầu', selectInput(st.after.ref, [['start', 'Lúc kích hoạt chuỗi']].concat(others), v => { st.after.ref = v; taRender(); })));
  if (st.after.ref !== 'start') box.appendChild(row('…khi bước đó', selectInput(st.after.mode, [['end', 'KẾT THÚC'], ['start', 'BẮT ĐẦU']], v => { st.after.mode = v; taRefreshAll(); })));
  box.appendChild(row('Sau thêm (giây)', numInput(st.after.delay, v => { st.after.delay = Math.max(0, v); taRefreshAll(); }, 0.1, 0)));
  box.appendChild(el('div', 'ev-hint', 'Thuộc tính cần đổi: tích để bật. "Từ" để trống = tiếp nối giá trị hiện tại.' + (ta.space === 'abs' ? ' (Toạ độ tuyệt đối)' : (taIsCam() ? ' (Cộng thêm vào vị trí camera đang bám)' : ' (Cộng thêm vào vị trí khối)'))));
  (taIsCam() ? TA_CAM_PROPS : TA_PROPS).forEach(pp => {
    const key = pp[0], p = st.props[key];
    const r = el('div', 'row'); r.appendChild(el('span', null, pp[1]));
    const w = el('div'); w.style.cssText = 'display:flex;gap:4px;align-items:center;';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!(p && p.on); cb.style.cssText = 'width:18px;height:18px;';
    cb.onchange = () => {
      if (cb.checked) { st.props[key] = st.props[key] || { on: true, from: null, to: taDefaultTo(key, ta, it) }; st.props[key].on = true; }
      else if (st.props[key]) delete st.props[key];
      taRender(); scheduleSave();
    };
    w.appendChild(cb);
    if (p && p.on) {
      const fr = document.createElement('input'); fr.type = 'text'; fr.className = 'inp'; fr.placeholder = 'tiếp nối'; fr.style.width = '78px';
      fr.value = p.from != null ? String(p.from) : '';
      fr.oninput = () => { p.from = (fr.value.trim() === '' || !isFinite(+fr.value)) ? null : +fr.value; taRefreshAll(); scheduleSave(); };
      const to = document.createElement('input'); to.type = 'number'; to.className = 'inp'; to.step = String(pp[2]); to.style.width = '78px'; to.value = p.to;
      to.oninput = () => { p.to = isFinite(parseFloat(to.value)) ? parseFloat(to.value) : 0; taRefreshAll(); scheduleSave(); };
      w.appendChild(el('span', null, 'từ')); w.appendChild(fr); w.appendChild(el('span', null, 'đến')); w.appendChild(to);
    }
    r.appendChild(w); box.appendChild(r);
  });
  box.appendChild(row('Đường cong', selectInput(st.ease, TA_EASE, v => {
    if (v === 'bezier' && st.ease !== 'bezier') st.bez = (TA_BEZ[st.ease] || [0.42, 0, 0.58, 1]).slice();   // lấy đường cong hiện tại làm điểm xuất phát để chỉnh tay
    st.ease = v; taRender();
  })));
  const cv = document.createElement('canvas'); cv.width = 360; cv.height = 200; cv.id = 'taCurve';
  cv.style.cssText = 'width:100%;max-width:440px;display:block;margin:4px 0;touch-action:none;background:#0f1115;';
  box.appendChild(cv); taCurve(cv, st); taBindCurve(cv, st);
  taUI.bezIn = [];
  if (st.ease === 'bezier') {
    box.appendChild(el('div', 'ev-hint', 'Kéo 2 chấm tròn xanh trên đồ thị để chỉnh đường cong (hoặc nhập số bên dưới).'));
    ['x1', 'y1', 'x2', 'y2'].forEach((lb, i) => {
      const inp = numInput(st.bez[i], v => { st.bez[i] = (i % 2 === 0) ? Math.max(0, Math.min(1, v)) : Math.max(-1, Math.min(2, v)); taCurveRefresh(st); taDraw(); }, 0.05);
      taUI.bezIn[i] = inp; box.appendChild(row('Điểm ' + lb, inp));
    });
  } else box.appendChild(el('div', 'ev-hint', 'Chọn "Tự chỉnh" để kéo đường cong trực tiếp (lấy đường cong hiện tại làm điểm bắt đầu).'));
  const bar = el('div'); bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0;';
  const up = el('button', 'btn-mini', 'Lên'); up.onclick = () => { if (order > 0) { ta.steps.splice(order, 1); ta.steps.splice(order - 1, 0, st); taRender(); scheduleSave(); } };
  const dn = el('button', 'btn-mini', 'Xuống'); dn.onclick = () => { if (order < ta.steps.length - 1) { ta.steps.splice(order, 1); ta.steps.splice(order + 1, 0, st); taRender(); scheduleSave(); } };
  const dp = el('button', 'btn-mini', 'Nhân bản');
  dp.onclick = () => { const c = JSON.parse(JSON.stringify(st)); c.id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); c.name = st.name + ' (copy)'; ta.steps.splice(order + 1, 0, c); taUI.sel = c.id; taRender(); scheduleSave(); };
  const dl = el('button', 'btn-mini danger', 'Xoá bước');
  dl.onclick = () => {
    if (!confirm('Xoá "' + st.name + '"? Các bước/hành động nối vào nó sẽ bị gỡ liên kết.')) return;
    ta.steps.splice(order, 1);
    ta.steps.forEach(x => { if (x.after.ref === st.id) x.after.ref = 'start'; });
    ta.rules = ta.rules.filter(r => r.step !== st.id);
    taUI.sel = ta.steps[0] ? ta.steps[0].id : null; taRender(); scheduleSave();
  };
  [up, dn, dp, dl].forEach(b => bar.appendChild(b)); box.appendChild(bar);
}
function taCurveRefresh(st) { const cv = document.getElementById('taCurve'); if (cv) taCurve(cv, st); }
function taPropRefresh() { const m = document.getElementById('taModal'); if (m && m.classList.contains('show')) taRender(); else renderInspector(); }
function taPropRow(p, t, d) {   // 1 dòng thuộc tính: tích "đổi" rồi chỉnh giá trị
  const key = d[0], type = d[2], cur = RT.getProp(t, key);
  const q = p.props[key];
  const wrap = el('div'); wrap.style.cssText = 'display:flex;gap:4px;align-items:center;flex:1 1 170px;min-width:0;';
  const on = el('input'); on.type = 'checkbox'; on.checked = !!(q && q.on);
  on.style.cssText = 'accent-color:#c9a55e;width:18px;height:18px;flex:0 0 auto;';
  on.onchange = () => {
    if (on.checked) p.props[key] = { on: true, mode: 'set', value: type === 'bool' ? (cur ? 'on' : 'off') : cur };
    else delete p.props[key];
    taPropRefresh(); scheduleSave();
  };
  wrap.appendChild(on);
  if (q && q.on) {
    if (type === 'num') {
      const ms = selectInput(q.mode || 'set', [['set', '='], ['add', '+'], ['mul', '×']], v => { q.mode = v; q.value = v === 'set' ? cur : v === 'add' ? 0 : 1; taPropRefresh(); });
      ms.style.cssText += 'flex:0 0 54px;';
      wrap.appendChild(ms);
      wrap.appendChild(numInput(q.value, v => q.value = v, 0.1));
    } else if (type === 'bool') wrap.appendChild(selectInput(q.value || 'on', [['on', 'Bật'], ['off', 'Tắt'], ['toggle', 'Đảo']], v => q.value = v));
    else wrap.appendChild(selectInput(q.value, d[3], v => q.value = v));
  } else {
    const o = d[3] && type === 'sel' ? d[3].find(x => x[0] === cur) : null;
    const h = el('span', null, 'hiện tại: ' + (type === 'bool' ? (cur ? 'Bật' : 'Tắt') : o ? o[1] : (typeof cur === 'number' ? Math.round(cur * 100) / 100 : cur)));
    h.style.cssText = 'flex:1;font-size:10px;color:#767064;';
    wrap.appendChild(h);
  }
  return row(d[1], wrap);
}
function taRuleParams(r, ta, it, box) {
  const p = r.params;
  switch (r.action) {
    case 'shake':
      if (p.level == null) p.level = 5; if (p.dur == null) p.dur = 0.5;
      box.appendChild(row('Cấp độ (1-10)', numInput(p.level, v => p.level = Math.max(1, Math.min(10, v)), 1, 1, 10)));
      box.appendChild(row('Thời gian (s)', numInput(p.dur, v => p.dur = Math.max(0.1, v), 0.1, 0.1)));
      break;
    case 'customAnim': {
      const names = Object.keys(it.animations).filter(k => k.indexOf('custom:') === 0).map(k => [k.slice(7), k.slice(7)]);
      if (!p.mode) p.mode = 'once';
      if (!names.length) box.appendChild(el('div', 'ev-hint', 'Khối chưa có animation tuỳ chỉnh (tạo ở Inspector của khối).'));
      else { if (!names.some(n => n[0] === p.name)) p.name = names[0][0]; box.appendChild(row('Animation', selectInput(p.name, names, v => p.name = v))); }
      box.appendChild(row('Kiểu', selectInput(p.mode, [['once', 'Chạy 1 lần'], ['loop', 'Lặp'], ['stop', 'Dừng']], v => p.mode = v)));
      break;
    }
    case 'signal':
      box.appendChild(row('Tên tín hiệu', textInput(p.name || '', v => p.name = v.replace(/[^A-Za-z0-9_]/g, ''))));
      box.appendChild(row('Gửi cho', selectInput(p.to || 'all', [['all', 'Tất cả']].concat(taInScr(it) ? taPool(it).filter(x => x !== it).map(x => [x.id, 'Khối: ' + x.name]) : targetOptions(false)), v => p.to = v)));
      break;
    case 'solid': case 'hazard': case 'visible':
      if (!p.value) p.value = 'off';
      box.appendChild(row('Giá trị', selectInput(p.value, [['on', 'Bật'], ['off', 'Tắt'], ['toggle', 'Đảo']], v => p.value = v)));
      break;
    case 'var': {
      const names = (State.varDefs || []).map(d => [d.name, d.name]);
      box.appendChild(row('Biến', names.length ? selectInput(p.name || names[0][0], names, v => p.name = v) : textInput(p.name || '', v => p.name = v)));
      if (names.length && !p.name) p.name = names[0][0];
      box.appendChild(row('Kiểu', selectInput(p.mode || 'set', [['set', 'Gán ='], ['add', 'Cộng +']], v => p.mode = v)));
      box.appendChild(row('Giá trị', textInput(p.value != null ? p.value : '1', v => p.value = v)));
      break;
    }
    case 'sound':
      if (p.frequency == null) p.frequency = 440; if (p.duration == null) p.duration = 0.2; if (!p.wave) p.wave = 'sine';
      box.appendChild(row('Tần số (Hz)', numInput(p.frequency, v => p.frequency = Math.max(20, Math.min(4000, v)), 10, 20, 4000)));
      box.appendChild(row('Thời gian (s)', numInput(p.duration, v => p.duration = Math.max(0.05, Math.min(5, v)), 0.05, 0.05, 5)));
      box.appendChild(row('Dạng sóng', selectInput(p.wave, [['sine', 'Sin'], ['square', 'Vuông'], ['sawtooth', 'Răng cưa'], ['triangle', 'Tam giác']], v => p.wave = v)));
      break;
    case 'camFollow':
      if (!p.value) p.value = 'off';
      box.appendChild(row('Giá trị', selectInput(p.value, [['on', 'Bật bám'], ['off', 'Tắt bám (đứng yên)'], ['toggle', 'Đảo']], v => p.value = v)));
      break;
    case 'camTarget': {
      const sp = State.items.filter(x => x.kind === 'sprite').map(x => [x.id, x.name]).concat([['', '(không NV nào — về giữa màn hình)']]);
      if (!sp.some(o => o[0] === p.target)) p.target = sp[0][0];
      box.appendChild(row('NV', selectInput(p.target, sp, v => p.target = v)));
      break;
    }
    case 'camSmooth':
      if (p.value == null) p.value = 1;
      box.appendChild(row('Độ bám (1 = gốc)', numInput(p.value, v => p.value = Math.max(0.05, v), 0.1, 0.05)));
      box.appendChild(el('div', 'ev-hint', 'Nhỏ hơn 1 = camera trễ/mượt hơn · lớn hơn 1 = bám sát hơn.'));
      break;
    case 'camBounds': {
      if (!p.mode) p.mode = 'on';
      if (p.x1 == null) { p.x1 = 0; p.y1 = 0; p.x2 = VW; p.y2 = VH; }
      box.appendChild(row('Giới hạn', selectInput(p.mode, [['on', 'Bật'], ['off', 'Tắt']], v => { p.mode = v; taRender(); })));
      if (p.mode === 'on') {
        const g4 = el('div', 'grid4'); g4.style.gridTemplateColumns = 'minmax(0,1fr) minmax(0,1fr)';
        [['x1', 'X trái'], ['y1', 'Y trên'], ['x2', 'X phải'], ['y2', 'Y dưới']].forEach(a => g4.appendChild(row(a[1], numInput(p[a[0]], v => p[a[0]] = v, 10))));
        box.appendChild(g4);
        const fit = el('button', 'btn-mini', 'Lấy theo toàn bộ khối/NV hiện có');
        fit.onclick = () => {
          if (!State.items.length) return;
          let a = Infinity, b2 = Infinity, c = -Infinity, d = -Infinity;
          for (const o of State.items) { const bb = RT.getBounds(o); a = Math.min(a, bb.x); b2 = Math.min(b2, bb.y); c = Math.max(c, bb.x + bb.w); d = Math.max(d, bb.y + bb.h); }
          p.x1 = Math.round(a); p.y1 = Math.round(b2); p.x2 = Math.round(c); p.y2 = Math.round(d); taRender(); scheduleSave();
        };
        box.appendChild(fit);
        box.appendChild(el('div', 'ev-hint', 'Camera không nhìn ra ngoài khung này (nếu khung nhỏ hơn màn hình thì camera đứng giữa khung).'));
      }
      break;
    }
    case 'setProps': {
      const others = taPool(it).filter(x => x !== it).map(x => [x.id, (x.kind === 'sprite' ? 'NV: ' : 'Khối: ') + x.name]);
      if (!others.length) { box.appendChild(el('div', 'ev-hint', 'Chưa có NV/Khối nào khác.')); break; }
      if (!others.some(o => o[0] === p.target)) { p.target = others[0][0]; p.props = {}; }
      if (!p.props) p.props = {};
      if (p.dur == null) p.dur = 0;
      const t = taPool(it).find(x => x.id === p.target);
      box.appendChild(row('Đối tượng', selectInput(p.target, others, v => { p.target = v; p.props = {}; taRender(); })));
      box.appendChild(row('Mượt trong (s)', numInput(p.dur, v => { p.dur = Math.max(0, v); taRefreshAll(); }, 0.1, 0)));
      box.appendChild(el('div', 'ev-hint', 'Tích ô trước thuộc tính muốn đổi, không tích thì giữ nguyên. Mượt 0 giây = đổi ngay; thuộc tính kiểu số sẽ đổi dần nếu > 0. Bấm Dừng game thì mọi thay đổi được hoàn lại.'));
      for (const g of RT.PROP_DEFS[t.kind]) {
        const det = document.createElement('details');
        const used = g[1].some(d => p.props[d[0]] && p.props[d[0]].on);
        det.open = used || g[0].indexOf('Vị trí') === 0;
        const sm = document.createElement('summary'); sm.textContent = g[0] + (used ? ' •' : '');
        sm.style.cssText = 'cursor:pointer;font-size:11px;font-weight:800;color:#c9a55e;margin:6px 0 4px;';
        det.appendChild(sm);
        for (const d of g[1]) det.appendChild(taPropRow(p, t, d));
        box.appendChild(det);
      }
      break;
    }
    case 'startBlock': {
      const bl = taPool(it).filter(x => x.kind === 'block' && x !== it).map(x => [x.id, x.name]);
      if (!bl.length) box.appendChild(el('div', 'ev-hint', 'Chưa có khối nào khác.'));
      else { if (!bl.some(b => b[0] === p.target)) p.target = bl[0][0]; box.appendChild(row('Khối', selectInput(p.target, bl, v => p.target = v))); }
      break;
    }
  }
}
function taRefreshList() { if (taUI.item) taRender(); }
function taRefreshAll() { taDraw(); const inf = document.getElementById('taInfo'); if (inf) taInfo(inf); const sk = document.getElementById('taSeek'); if (sk) sk.max = '1000'; }
function taInfo(box) {
  const ta = taUI.item.techAnim, sc = RT.techSchedule(ta, taUI.item), warn = [];
  if (sc.cyc) warn.push('Có bước/hành động nối vòng tròn (A chờ B, B chờ A) — hãy đổi lại.');
  ta.steps.forEach(st => {
    if (st.after.ref !== 'start' && !ta.steps.some(x => x.id === st.after.ref)) warn.push('"' + st.name + '" nối vào bước không tồn tại.');
    if (!Object.keys(st.props).length) warn.push('"' + st.name + '" chưa chọn thuộc tính nào để đổi.');
  });
  ta.rules.forEach((r, i) => {
    const okSrc = (r.after && r.after.kind === 'rule') ? ta.rules.some(x => x.id === r.after.ref) : ta.steps.some(x => x.id === r.step);
    if (!okSrc) warn.push('Hành động #' + (i + 1) + ' trỏ tới bước/hành động không tồn tại.');
  });
  box.textContent = 'Tổng thời gian chuỗi: ' + sc.total.toFixed(2) + 's' + (warn.length ? ' · CẢNH BÁO: ' + warn.join(' ') : '');
  box.style.color = warn.length ? '#e08a4c' : '';
}
function taRefWarnings(it, ta) {
  const w = [];
  if (ta.trigger.type === 'button' && !(State.ui.buttons || []).some(b => b.id === ta.trigger.button)) w.push('nút UI của chuỗi không tồn tại ở dự án này');
  ta.rules.forEach(r => {
    const p = r.params || {};
    if (r.action === 'customAnim' && p.mode !== 'stop' && !(it.animations && it.animations['custom:' + p.name])) w.push('khối này chưa có animation tuỳ chỉnh "' + p.name + '"');
    if (r.action === 'setProps' && !taPool(it).some(x => x.id === p.target && x !== it)) w.push('hành động "đổi thuộc tính" chưa chọn NV/Khối hợp lệ');
    if (r.action === 'startBlock' && !taPool(it).some(x => x.id === p.target && x.kind === 'block')) w.push('hành động "chạy khối khác" trỏ tới khối không tồn tại');
    if (r.action === 'var' && !(State.varDefs || []).some(d => d.name === p.name)) w.push('biến "' + p.name + '" chưa tồn tại');
  });
  return Array.from(new Set(w));
}
function taExportJson() {
  const it = taUI.item, txt = JSON.stringify({ mnhr: 'techAnim', version: 1, techAnim: it.techAnim });
  const box = document.getElementById('taJsonBox');
  if (box) { box.value = txt; try { box.focus(); box.select(); } catch (_) {} }
  const ok = () => toast('Đã sao chép chuỗi (' + it.techAnim.steps.length + ' bước, ' + it.techAnim.rules.length + ' hành động). Mở khối khác rồi bấm "Dán chuỗi".', 'ok', 4500);
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok).catch(() => toast('Trình duyệt chặn bộ nhớ tạm — hãy copy JSON trong ô bên dưới', 'ok', 5000));
  else toast('Hãy copy JSON trong ô bên dưới', 'ok', 5000);
}
async function taImportJson() {
  const it = taUI.item, box = document.getElementById('taJsonBox');
  let txt = (box && box.value && box.value.trim()) ? box.value : '';
  if (!txt) { try { txt = await navigator.clipboard.readText(); } catch (_) {} }
  if (!txt || !txt.trim()) { toast('Chưa có JSON — copy ở khối khác hoặc dán vào ô bên dưới rồi bấm lại', 'err', 4500); return; }
  let obj; try { obj = safeParse(txt); } catch (e) { toast('Không phải JSON hợp lệ', 'err'); return; }
  const raw = (obj && obj.mnhr === 'techAnim') ? obj.techAnim : ((obj && Array.isArray(obj.steps)) ? obj : null);
  const nt = sanitizeTech(raw);
  if (!nt) { toast('JSON không phải chuỗi Animation Kỹ Thuật', 'err'); return; }
  const warn = taRefWarnings(it, nt);
  if (it.techAnim.steps.length && !confirm('Thay thế chuỗi hiện tại (' + it.techAnim.steps.length + ' bước) bằng chuỗi vừa dán (' + nt.steps.length + ' bước)?' + (warn.length ? '\nLưu ý:\n- ' + warn.join('\n- ') : ''))) return;
  it.techAnim = nt; taUI.sel = nt.steps[0] ? nt.steps[0].id : null; taUI.t = 0; taRender(); scheduleSave();
  toast('Đã dán chuỗi: ' + nt.steps.length + ' bước, ' + nt.rules.length + ' hành động' + (warn.length ? ' · ' + warn.length + ' cảnh báo' : ''), 'ok', 4500);
}
function taRender() {
  const it = taUI.item, ta = it.techAnim, body = document.getElementById('taBody');
  if (!body) return;
  if (!ta.origin) ta.origin = { x: 0, y: 0 };
  taUI.originCtl = {};
  body.innerHTML = '';
  const add = (n) => body.appendChild(n);
  add(sectionHeader('Kích hoạt chuỗi'));
  add(row('Bật animation', checkbox(ta.enabled, v => ta.enabled = v)));
  add(row('Kiểu kích hoạt', selectInput(ta.trigger.type, [['start', taInScr(taUI.item) ? 'Khi màn hình này hiện ra (có thể trễ N giây)' : 'Khi bắt đầu game (có thể trễ N giây)']].concat(taIsCam() ? [] : [['touch', taInScr(taUI.item) ? 'Khi bấm vào khối' : 'Khi người chơi chạm khối']]).concat([['signal', 'Khi nhận tín hiệu'], ['button', 'Khi nhấn nút UI'], ['var', 'Khi biến thoả điều kiện']]), v => { ta.trigger.type = v; taRender(); })));
  if (ta.trigger.type === 'start') {
    add(row('Sau số giây kể từ khi bấm chạy game', numInput(ta.trigger.delay || 0, v => ta.trigger.delay = Math.max(0, v), 0.5, 0)));
    add(el('div', 'ev-hint', '0 = chạy ngay khi bắt đầu. Ví dụ 5 = chờ 5 giây sau khi bấm chạy rồi mới bắt đầu chuỗi.'));
  }
  if (ta.trigger.type === 'signal') add(row('Tên tín hiệu', textInput(ta.trigger.name, v => ta.trigger.name = v.replace(/[^A-Za-z0-9_]/g, ''))));
  if (ta.trigger.type === 'button') {
    const btns = State.ui.buttons || [];
    if (!btns.length) add(el('div', 'ev-hint', 'Chưa có nút tuỳ chỉnh. Tạo ở tab UI.'));
    else { if (!btns.some(b => b.id === ta.trigger.button)) ta.trigger.button = btns[0].id; add(row('Nút', selectInput(ta.trigger.button, btns.map(b => [b.id, (b.label || 'Nút') + ' (' + keyLabel(b.key) + ')']), v => ta.trigger.button = v))); }
  }
  if (ta.trigger.type === 'var') {
    const names = (State.varDefs || []).map(d => [d.name, d.name]);
    add(row('Biến', names.length ? selectInput(ta.trigger.cond.var || names[0][0], names, v => ta.trigger.cond.var = v) : textInput(ta.trigger.cond.var, v => ta.trigger.cond.var = v)));
    if (names.length && !ta.trigger.cond.var) ta.trigger.cond.var = names[0][0];
    add(row('Điều kiện', selectInput(ta.trigger.cond.op, [['==', '='], ['!=', '≠'], ['>', '>'], ['>=', '≥'], ['<', '<'], ['<=', '≤']], v => ta.trigger.cond.op = v)));
    add(row('Giá trị', textInput(ta.trigger.cond.value, v => ta.trigger.cond.value = v)));
  }
  add(row('Chỉ chạy 1 lần', checkbox(ta.once, v => ta.once = v)));
  add(row('Nếu kích hoạt lại', selectInput(ta.retrigger, [['ignore', 'Bỏ qua khi đang chạy'], ['restart', 'Chạy lại từ đầu']], v => ta.retrigger = v)));
  add(sectionHeader('Lặp & toạ độ'));
  add(row('Kiểu lặp', selectInput(ta.repMode || 'all', [['all', 'Cả chuỗi (kiểu cũ)'], ['step', 'Từng bước (kiểu mới)']], v => { ta.repMode = v; taRender(); taDraw(); })));
  if (ta.repMode === 'step') add(el('div', 'ev-hint', 'Cả chuỗi chạy 1 lần. Mở từng bước ở danh sách bên dưới để chọn "Lặp bước này": chạy 1 lần / lặp lại / ping-pong và số lần riêng.'));
  else add(row('Lặp', selectInput(ta.repeat, [['none', 'Chạy 1 lần'], ['loop', 'Lặp lại'], ['pingpong', 'Đi rồi quay về (ping-pong)']], v => { ta.repeat = v; taRender(); })));
  if (ta.repMode !== 'step' && ta.repeat !== 'none') add(row('Số lần (0 = vô hạn)', numInput(ta.count, v => ta.count = Math.max(0, Math.round(v)), 1, 0)));
  add(row('Toạ độ', selectInput(ta.space, [['rel', taIsCam() ? 'Tương đối (cộng vào vị trí camera đang bám)' : 'Tương đối (cộng vào vị trí khối)'], ['abs', 'Tuyệt đối (toạ độ thế giới)']], v => {
    if (v !== ta.space) {   // đổi hệ toạ độ: quy đổi các giá trị X, Y đã nhập
      const k = v === 'abs' ? 1 : -1;
      ta.steps.forEach(st => { ['x', 'y'].forEach(ax => { const p = st.props[ax]; if (!p) return; const off = ax === 'x' ? it.x : it.y; if (p.from != null) p.from += k * off; p.to += k * off; }); });
      ta.space = v; taRender(); taDraw();
    }
  })));
  if (taIsCam()) {
    add(row('Màu fade', colorInput(ta.fadeColor || '#000000', v => { ta.fadeColor = v; taDraw(); })));
    add(el('div', 'ev-hint', 'Fade màn hình phủ lên cảnh game (không phủ lên nút điều khiển). Viền điện ảnh là 2 thanh đen trên/dưới, 0.12 = mỗi thanh cao 12% màn hình.'));
  } else {
  add(row('Chở nhân vật đứng trên khối', checkbox(ta.carry !== false, v => ta.carry = v)));
  add(el('div', 'ev-hint', 'Tích: nhân vật đứng trên khối sẽ di chuyển (và xoay) theo khối. Bỏ tích: khối trượt đi, nhân vật đứng yên.'));
  add(sectionHeader('Điểm neo & hitbox'));
  add(taOriginRow('Origin X (%)', 'x')); add(taOriginRow('Origin Y (%)', 'y'));
  add(el('div', 'ev-hint', 'Điểm xoay và phóng to. 0,0 = tâm khối · -100% = mép trái/trên · +100% = mép phải/dưới. Gõ số lớn hơn (tới ±500) để đặt trục ngoài khối. Kéo chấm đỏ trong khung xem trước cũng được.'));
  add(row('Hitbox đổi theo phóng to', checkbox(ta.hitScale !== false, v => ta.hitScale = v)));
  add(row('Hitbox xoay theo khối', checkbox(ta.hitRot !== false, v => ta.hitRot = v)));
  }
  add(sectionHeader('Các bước animation (' + ta.steps.length + ')'));
  const sc = RT.techSchedule(ta, taUI.item);
  ta.steps.forEach((st, i) => {
    const c = el('div'); c.style.cssText = 'border:1px solid ' + (taUI.sel === st.id ? '#e0a030' : '#2e3648') + ';padding:6px;margin-bottom:4px;cursor:pointer;';
    c.textContent = (i + 1) + '. ' + st.name + ' · bắt đầu ' + sc.S[st.id].toFixed(2) + 's · dài ' + st.dur + 's' + (ta.repMode === 'step' && st.rep && st.rep !== 'once' ? ' ×' + (st.rn || 1) + (st.rep === 'pingpong' ? ' ping-pong' : ' lặp') + ' = ' + RT.stepEff(ta, st).toFixed(2) + 's' : '');
    c.onclick = () => { taUI.sel = st.id; taRender(); };
    add(c);
  });
  const addS = el('button', 'btn accent full', '＋ Thêm bước');
  addS.onclick = () => { const st = newTechStep(ta, it); ta.steps.push(st); taUI.sel = st.id; taRender(); scheduleSave(); };
  add(addS);
  const cur = taStep(taUI.sel) || ta.steps[0];
  if (cur) { taUI.sel = cur.id; const box = el('div'); box.style.cssText = 'border:1px solid #e0a030;padding:8px;margin:6px 0;'; box.appendChild(sectionHeader('Chỉnh: ' + cur.name)); taStepForm(cur, ta, it, box); add(box); }
  add(sectionHeader('Biến / Hành động theo bước'));
  ta.rules.forEach((r, i) => {
    const c = el('div'); c.style.cssText = 'border:1px solid #2e3648;padding:6px;margin-bottom:6px;';
    const aName = (x) => { const a = taAllActs().find(y => y[0] === x.action); return a ? a[1] : x.action; };
    const srcOpts = ta.steps.map(x => ['step:' + x.id, 'Bước: ' + x.name]).concat(ta.rules.filter(x => x !== r).map(x => ['rule:' + x.id, 'Hành động #' + (ta.rules.indexOf(x) + 1) + ': ' + aName(x)]));
    const cur = (r.after && r.after.kind === 'rule') ? 'rule:' + r.after.ref : 'step:' + r.step;
    c.appendChild(el('div', 'ev-hint', 'Hành động #' + (i + 1) + ': ' + aName(r)));
    c.appendChild(row('Gắn vào', selectInput(cur, srcOpts, v => { if (v.indexOf('rule:') === 0) r.after = { kind: 'rule', ref: v.slice(5) }; else { r.after = null; r.step = v.slice(5); } taRender(); })));
    c.appendChild(row('Thời điểm', selectInput(r.when, [['end', 'KẾT THÚC'], ['start', 'BẮT ĐẦU']], v => { r.when = v; taRefreshAll(); })));
    c.appendChild(row('Sau thêm (giây)', numInput(r.delay, v => { r.delay = Math.max(0, v); taRefreshAll(); }, 0.1, 0)));
    c.appendChild(row('Thì', selectInput(r.action, taActs(), v => { r.action = v; r.params = {}; taRender(); })));
    taRuleParams(r, ta, it, c);
    const dl = el('button', 'btn-mini danger', 'Xoá hành động');
    dl.onclick = () => { const first = ta.steps[0] ? ta.steps[0].id : ''; ta.rules.forEach(x => { if (x.after && x.after.ref === r.id) { x.after = null; x.step = r.step || first; } }); ta.rules.splice(i, 1); taRender(); scheduleSave(); };
    c.appendChild(dl); add(c);
  });
  const addR = el('button', 'btn full', '＋ Thêm hành động');
  addR.onclick = () => { if (!ta.steps.length) { toast('Hãy tạo ít nhất 1 bước trước', 'err'); return; } ta.rules.push({ id: 'r' + Date.now().toString(36), after: null, step: (taStep(taUI.sel) || ta.steps[0]).id, when: 'end', delay: 0, action: 'shake', params: { level: 5, dur: 0.5 } }); taRender(); scheduleSave(); };
  add(addR);
  const inf = el('div', 'ev-hint'); inf.id = 'taInfo'; add(inf); taInfo(inf);
  add(sectionHeader('Sao chép chuỗi animation sang khối khác'));
  const jb = el('div'); jb.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0;';
  const b1 = el('button', 'btn accent', 'Xuất chuỗi (JSON)'), b2 = el('button', 'btn', 'Dán chuỗi từ bộ nhớ tạm');
  b1.onclick = taExportJson; b2.onclick = taImportJson; jb.appendChild(b1); jb.appendChild(b2); add(jb);
  const jt = document.createElement('textarea'); jt.id = 'taJsonBox'; jt.rows = 4;
  jt.placeholder = 'JSON của chuỗi hiện ở đây. Nếu trình duyệt chặn bộ nhớ tạm, dán JSON vào ô này rồi bấm "Dán chuỗi".';
  jt.style.cssText = 'width:100%;box-sizing:border-box;font-size:11px;'; add(jt);
  const sk = document.getElementById('taSeek'); if (sk) sk.value = String(Math.round(Math.min(1, taUI.t / taTotal()) * 1000));
  taDraw();
}
function closeTech() {
  taUI.playing = false;
  const m = document.getElementById('taModal'); if (m) m.classList.remove('show');
  renderInspector();
}
function openTechModal(item) {
  if (!item.techAnim) item.techAnim = newTechAnim();
  Object.assign(taUI, { item, t: 0, playing: false, zoom: 1, px: 0, py: 0, cur: null, view: null, sel: item.techAnim.steps[0] ? item.techAnim.steps[0].id : null });
  if (!document.getElementById('taStyle')) { const st = document.createElement('style'); st.id = 'taStyle'; st.textContent = TA_CSS; (document.head || document.body).appendChild(st); }
  let m = document.getElementById('taModal');
  if (!m) {
    m = document.createElement('div'); m.id = 'taModal'; m.className = 'modal';
    m.innerHTML = '<div class="modal-box"><div id="taHead"><h3>Animation Kỹ Thuật</h3><button id="btnTaX" class="btn primary">Xong</button></div>' +
      '<div id="taPrevWrap"><canvas id="taPrev" width="640" height="260"></canvas>' +
      '<div id="taCtl"><button id="taPlay" class="btn primary">Phát</button><input id="taSeek" type="range" min="0" max="1000" value="0">' +
      '<button id="taZoomOut" class="btn">−</button><button id="taZoomIn" class="btn">+</button><button id="taFit" class="btn">Vừa</button>' +
      '<button id="taSizeBtn" class="btn">Phóng to</button><button id="taMinBtn" class="btn">Thu gọn</button></div>' +
      '<canvas id="taTL" width="640" height="36"></canvas>' +
      '<div id="taHint" style="font-size:11px;opacity:.7;margin-top:4px;">Chạm 2 lần vào khung xem trước để phóng to/thu nhỏ · kéo: di chuyển · lăn chuột / chụm 2 ngón: zoom · "Thu gọn": đưa khung lên góc trên · thanh dưới: dòng thời gian (thanh xanh = bước, tam giác = hành động) · NHẤN GIỮ khung xem trước ~0.6s = chạy thử trong game (NV bị ẩn, khỏi cần vượt ải)</div></div>' +
      '<div id="taBody"></div><div class="modal-actions"><button id="btnTaClose" class="btn primary">Xong</button></div></div>';
    document.body.appendChild(m);
    document.getElementById('btnTaClose').onclick = closeTech;
    document.getElementById('btnTaX').onclick = closeTech;
    let downBackdrop = false;   // bấm ra ngoài menu để đóng
    m.addEventListener('pointerdown', (e) => { downBackdrop = (e.target === m); });
    m.addEventListener('pointerup', (e) => { if (downBackdrop && e.target === m) closeTech(); downBackdrop = false; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && m.classList.contains('show')) closeTech(); });
    document.getElementById('taPlay').onclick = () => {
      taUI.playing = !taUI.playing; document.getElementById('taPlay').textContent = taUI.playing ? 'Dừng' : 'Phát';
      if (taUI.playing) { taUI.last = performance.now(); requestAnimationFrame(taLoop); }
    };
    const seekTo = (frac) => { taUI.playing = false; document.getElementById('taPlay').textContent = 'Phát'; taUI.t = taTotal() * Math.max(0, Math.min(1, frac)); const sk = document.getElementById('taSeek'); if (sk) sk.value = String(Math.round(taUI.t / taTotal() * 1000)); taDraw(); };
    document.getElementById('taSeek').oninput = (e) => seekTo((+e.target.value) / 1000);
    const tl = document.getElementById('taTL');
    let tlDrag = false;
    const tlPos = (e) => { const r = tl.getBoundingClientRect(); seekTo((e.clientX - r.left - 6) / Math.max(1, r.width - 12)); };
    tl.addEventListener('pointerdown', (e) => { tlDrag = true; try { tl.setPointerCapture(e.pointerId); } catch (_) {} tlPos(e); });
    tl.addEventListener('pointermove', (e) => { if (tlDrag) tlPos(e); });
    tl.addEventListener('pointerup', () => { tlDrag = false; }); tl.addEventListener('pointercancel', () => { tlDrag = false; });
    const zc = () => { const v = taUI.view; return v ? [v.W / 2, v.H / 2] : [0, 0]; };
    document.getElementById('taZoomOut').onclick = () => { const c = zc(); taZoomAt(c[0], c[1], 1 / 1.4); };
    document.getElementById('taZoomIn').onclick = () => { const c = zc(); taZoomAt(c[0], c[1], 1.4); };
    document.getElementById('taFit').onclick = () => { taUI.zoom = 1; taUI.px = 0; taUI.py = 0; taDraw(); };
    document.getElementById('taSizeBtn').onclick = () => { taUI.mode = taUI.mode === 'big' ? 'normal' : 'big'; taApplySize(); };
    document.getElementById('taMinBtn').onclick = () => { taUI.mode = taUI.mode === 'min' ? 'normal' : 'min'; taApplySize(); };
    taBindPreview(document.getElementById('taPrev'));
    window.addEventListener('resize', () => { if (m.classList.contains('show')) taApplySize(); });
  }
  document.getElementById('taPlay').textContent = 'Phát';
  const hh = m.querySelector('#taHead h3'); if (hh) hh.textContent = item.kind === 'camera' ? 'Animation Camera' : 'Animation Kỹ Thuật';
  taRender(); m.classList.add('show'); taApplySize();
}

function openProjectsModal() {
  const modal = document.getElementById('projectModal');
  const listEl = document.getElementById('projectList');
  listEl.innerHTML = '';
  const items = Projects.list();
  if (!items.length) listEl.appendChild(el('div', 'empty', 'Chưa có dự án nào.'));
  else for (const p of items) {
    const r = document.createElement('div');
    r.className = 'proj-item' + (p.id === State.currentProjectId ? ' active' : '');
    r.appendChild(el('div', 'pi-name', p.name));
    r.appendChild(el('div', 'pi-meta', fmtSize(p.size || 0) + ' · ' + new Date(p.updatedAt).toLocaleString('vi-VN')));
    const del = el('button', 'pi-del', '✕');
    del.onclick = async (ev) => {
      ev.stopPropagation();
      if (!confirm('Xoá dự án "' + p.name + '"?')) return;
      try {
        await Projects.remove(p.id);
        if (p.id === State.currentProjectId) {
          State.dirty = false;
          await loadProject(Projects.list()[0] || await Projects.create('Dự án mới'));
        }
        toast('Đã xoá dự án', 'ok');
      } catch (e) { toast('Xoá thất bại: ' + ((e && e.message) || e), 'err'); }
      openProjectsModal();
    };
    r.appendChild(del);
    r.onclick = async () => {
      if (p.id === State.currentProjectId) { modal.classList.remove('show'); return; }
      if (!(await guardDirty())) return;
      await loadProject(p);
      modal.classList.remove('show');
      toast('Đã mở: ' + p.name, 'ok');
    };
    listEl.appendChild(r);
  }
  const oldRb = document.getElementById('projResBox'); if (oldRb && oldRb.parentNode) oldRb.parentNode.removeChild(oldRb);
  const rb = document.createElement('div'); rb.id = 'projResBox';
  rb.style.cssText = 'margin-top:10px;padding-top:8px;border-top:1px dashed #262d3f;';
  rb.appendChild(sectionHeader('Cài đặt dự án (khi xuất game)'));
  const APRE = [['16:9', 16, 9], ['18:9 (2:1)', 18, 9], ['19.5:9', 19.5, 9], ['20:9', 20, 9], ['21:9', 21, 9], ['4:3', 4, 3], ['3:2', 3, 2], ['1:1', 1, 1], ['3:4 (dọc)', 3, 4], ['9:16 (dọc)', 9, 16]];
  const apCur = APRE.find(p => Math.abs(p[1] / p[2] - State.aspect.w / State.aspect.h) < 0.0005);
  rb.appendChild(row('Tỉ lệ màn hình game', selectInput(apCur ? apCur[0] : 'custom', APRE.map(p => [p[0], p[0]]).concat([['custom', 'Tuỳ chỉnh…']]), v => {
    const p = APRE.find(q => q[0] === v);
    if (p) { if (setAspect(p[1], p[2])) openProjectsModal(); } else { State._aspCustom = true; openProjectsModal(); }
  })));
  if (!apCur || State._aspCustom) {
    const ag = el('div', 'grid4'); ag.style.gridTemplateColumns = 'minmax(0,1fr) minmax(0,1fr)';
    const onCh = (inp, isW) => { inp.oninput = null; inp.onchange = () => { if (inp._busy) return; inp._busy = true; const v = parseFloat(inp.value) || 0; if (setAspect(isW ? v : State.aspect.w, isW ? State.aspect.h : v)) { State._aspCustom = false; openProjectsModal(); } else inp.value = isW ? State.aspect.w : State.aspect.h; }; return inp; };
    ag.appendChild(row('Rộng (W)', onCh(numInput(State.aspect.w, () => {}, 0.5, 0.1), true)));
    ag.appendChild(row('Cao (H)', onCh(numInput(State.aspect.h, () => {}, 0.5, 0.1), false)));
    rb.appendChild(ag);
  }
  rb.appendChild(el('div', 'ev-hint', 'Khung game ' + VW + '×' + VH + ' (tỉ lệ ' + State.aspect.w + ':' + State.aspect.h + '). Áp dụng cho cả editor lẫn game xuất ra; phần thừa trên màn hình thiết bị là viền đen. Đổi tỉ lệ thì nút điều khiển (HUD) tự bám về cạnh gần nhất, vật thể ở Menu/Game Over giữ bố cục ở giữa khung; cảnh game không bị đổi.'));
  rb.appendChild(row('Độ phân giải', selectInput(String(State.res.scale), [1, 2, 3, 4].map(k => [String(k), VW * k + 'x' + VH * k + ' (' + k + 'x)']), v => { State.res.scale = +v; scheduleSave(); })));
  rb.appendChild(row('Pixel art (không làm mịn ảnh)', checkbox(!!State.res.pixel, v => { State.res.pixel = v; scheduleSave(); })));
  rb.appendChild(row('Animation lật nhân vật khi đổi hướng', checkbox(!!State.opts.turnAnim, v => { State.opts.turnAnim = v; scheduleSave(); })));
  rb.appendChild(row('Gộp W/H thành 1 mục độ to/nhỏ (%) theo ảnh gốc', checkbox(!!State.opts.unifiedSize, v => {
    State.opts.unifiedSize = v;
    if (v) for (const it of State.items) applyUnified(it, true);   // giữ nguyên kích thước hiện tại, đổi sang %
    renderInspector(); scheduleSave();
  })));
  rb.appendChild(el('div', 'ev-hint', 'Bật: NV/Khối có ảnh chỉ còn 1 ô độ to/nhỏ (%), W/H tự theo kích thước gốc của ảnh (giữ tỉ lệ ảnh, nên H có thể đổi nhẹ nếu trước đó không đúng tỉ lệ). Chưa có ảnh thì giữ W/H.'));
  rb.appendChild(row('Vật lý cố định 60Hz (khuyến nghị)', checkbox(State.opts.fixedStep !== false, v => { State.opts.fixedStep = v; scheduleSave(); })));
  rb.appendChild(el('div', 'ev-hint', 'Bật: nhảy, đạn, animation chạy đúng tốc độ như nhau trên máy yếu lẫn máy mạnh. Tắt = cách cũ (phụ thuộc FPS của máy).'));
  rb.appendChild(row('Giảm hiệu ứng (máy yếu)', checkbox(!!State.opts.lowFx, v => { State.opts.lowFx = v; scheduleSave(); })));
  rb.appendChild(row('Hiện bộ đếm FPS', checkbox(!!State.opts.showFps, v => { State.opts.showFps = v; scheduleSave(); })));
  rb.appendChild(row('Hiện chỉ dẫn (khung Embed cyan) – tắt thì ẩn luôn chữ', checkbox(Settings.get().hintEmbed !== false, v => { Settings.set('hintEmbed', v); applyHintEmbed(); })));   // chỉ là giao diện editor, nhớ theo trình duyệt
  const mb = el('button', 'btn accent full', 'Nhạc nền (' + State.music.tracks.length + ')');
  mb.style.marginTop = '6px';
  mb.onclick = () => { modal.classList.remove('show'); openBgmModal(); };
  rb.appendChild(mb);
  const box = modal.querySelector('.modal-box');
  box.insertBefore(rb, box.querySelector('.modal-actions'));
  modal.classList.add('show');
}

/* ============================================================
   EXPORTER
   ============================================================ */
const Exporter = (function () {
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function makeZip(files) {
    const enc = new TextEncoder();
    const entries = [], parts = [];
    let offset = 0;
    for (const name in files) {
      const nameBytes = enc.encode(name);
      const dataBytes = typeof files[name] === 'string' ? enc.encode(files[name]) : files[name];
      const crc = crc32(dataBytes);
      const size = dataBytes.length;
      const lfh = new Uint8Array(30 + nameBytes.length);
      const dv = new DataView(lfh.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true);
      dv.setUint16(6, 0, true); dv.setUint16(8, 0, true);
      dv.setUint16(10, 0, true); dv.setUint16(12, 0, true);
      dv.setUint32(14, crc, true); dv.setUint32(18, size, true); dv.setUint32(22, size, true);
      dv.setUint16(26, nameBytes.length, true); dv.setUint16(28, 0, true);
      lfh.set(nameBytes, 30);
      entries.push({ nameBytes, crc, size, offset });
      parts.push(lfh, dataBytes);
      offset += lfh.length + dataBytes.length;
    }
    const cdStart = offset, cdParts = [];
    for (const e of entries) {
      const cdh = new Uint8Array(46 + e.nameBytes.length);
      const dv = new DataView(cdh.buffer);
      dv.setUint32(0, 0x02014b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 20, true);
      dv.setUint16(8, 0, true); dv.setUint16(10, 0, true); dv.setUint16(12, 0, true);
      dv.setUint16(14, 0, true); dv.setUint32(16, e.crc, true);
      dv.setUint32(20, e.size, true); dv.setUint32(24, e.size, true);
      dv.setUint16(28, e.nameBytes.length, true); dv.setUint16(30, 0, true);
      dv.setUint16(32, 0, true); dv.setUint16(34, 0, true);
      dv.setUint16(36, 0, true); dv.setUint32(38, 0, true); dv.setUint32(42, e.offset, true);
      cdh.set(e.nameBytes, 46);
      cdParts.push(cdh);
      offset += cdh.length;
    }
    const eocd = new Uint8Array(22);
    const dv = new DataView(eocd.buffer);
    dv.setUint32(0, 0x06054b50, true); dv.setUint16(4, 0, true); dv.setUint16(6, 0, true);
    dv.setUint16(8, entries.length, true); dv.setUint16(10, entries.length, true);
    dv.setUint32(12, offset - cdStart, true); dv.setUint32(16, cdStart, true);
    dv.setUint16(20, 0, true);
    const total = offset + eocd.length;
    const out = new Uint8Array(total);
    let p = 0;
    for (const part of parts)   { out.set(part, p); p += part.length; }
    for (const part of cdParts) { out.set(part, p); p += part.length; }
    out.set(eocd, p);
    return out;
  }

  function buildHTML(data, customControlCode) {
    const runtimeSrc = MiniRuntime.toString();
    const safeJson = JSON.stringify(data)
      .replace(/<\/script/gi, '<\\/script')
      .replace(/<!--/g, '<\\!--');
    const customSrc = (customControlCode && customControlCode.trim())
      ? JSON.stringify(customControlCode).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--') : '""';

    const L = [];
    L.push('<!DOCTYPE html>');
    L.push('<html lang="vi"><head>');
    L.push('<meta charset="utf-8">');
    L.push('<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">');
    L.push('<meta name="theme-color" content="#0b0d12">');
    L.push('<title>MNHR Game</title>');
    L.push('<style>');
    L.push('*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;}');
    L.push('html,body{height:100%;overflow:hidden;background:#000;font-family:system-ui,sans-serif;}');
    L.push('#wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;');
    L.push('background:#000;}');
    L.push('canvas{display:block;background:#000;touch-action:none;');
    L.push('outline:none;}');
    L.push('#imgCache{position:fixed;bottom:0;left:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;}');
    L.push('</style></head><body>');
    L.push('<div id="wrap"><canvas id="c"></canvas></div>');
    L.push('<div id="imgCache"></div>');
    L.push('<script>');
    L.push(runtimeSrc);
    L.push('<\/script>');
    L.push('<script>');
    L.push('(function(){');
    L.push('var data = ' + safeJson + ';');
    L.push('var CUSTOM_SRC = ' + customSrc + ';');
    L.push('var RT = MiniRuntime();');
    L.push('RT.setView(data.vw, data.vh);');
    L.push('var VW = RT.VW, VH = RT.VH;');
    L.push('function MF(f){return {url:f.url,img:null,hitboxes:(f.hitboxes||[]).map(function(h){return {ox:h.ox,oy:h.oy,w:h.w,h:h.h};})};}');
    L.push('var canvas = document.getElementById("c");');
    L.push('var ctx = canvas.getContext("2d");');
    L.push('var RES = Math.max(1, Math.min(4, Math.round((data.res && data.res.scale) || 1)));');
    L.push('canvas.width = VW*RES; canvas.height = VH*RES;');
    L.push('if (data.res && data.res.pixel) canvas.style.imageRendering = "pixelated";');
    L.push('var imgCache = document.getElementById("imgCache");');
    L.push('function fit(){var s=Math.min(window.innerWidth/VW,window.innerHeight/VH);');
    L.push('canvas.style.width=Math.floor(VW*s)+"px";canvas.style.height=Math.floor(VH*s)+"px";}');
    L.push('window.addEventListener("resize",fit);');
    L.push('window.addEventListener("orientationchange",function(){setTimeout(fit,250);});');
    L.push('fit();');

    L.push('var skipMenu = false; try { skipMenu = sessionStorage.getItem("mnhr_skip") === "1"; sessionStorage.removeItem("mnhr_skip"); } catch(e){}');
    L.push('var state = { items: [], playing: true, keys: {}, time: 0,');
    L.push('camera: {x:VW/2,y:VH/2}, projectiles: [],');
    L.push('particles: [], floatingTexts: [], vars: RT.initVars(data.varDefs||[]),');
    L.push('shakeScreen: {intensity:0, timeLeft:0, duration:0.001},');
    L.push('ui: RT.normalizeUI(data.ui), camAnim: data.camAnim || null };');
    L.push('state.opts = data.opts || {};');
    L.push('state.screen = RT.initialScreen(state.ui, skipMenu); state._scrT = 0; state._overT = 0;');
    L.push('state.bgmCtl = RT.createBGM((data.music && data.music.tracks) || []);');
    L.push('function unlockAudio(){ state.bgmCtl.unlock(); RT.unlockScreenMusic(state); }');
    L.push('window.addEventListener("pointerdown", unlockAudio); window.addEventListener("keydown", unlockAudio);');

    L.push('function loadImg(url, cb){if(!url) return cb(null);');
    L.push('var img = document.createElement("img");');
    L.push('img.style.cssText="position:absolute;width:1px;height:1px;";');
    L.push('imgCache.appendChild(img);');
    L.push('img.onload=function(){cb(img);};img.onerror=function(){cb(null);};img.src=url;}');

    L.push('data.items.forEach(function(d){');
    L.push('  if (d.kind === "sprite") {');
    L.push('    var animations = {};');
    L.push('    for (var k in d.animations) {');
    L.push('      var src = d.animations[k];');
    L.push('      animations[k] = src ? { fps: src.fps||8, loop: src.loop!==false,');
    L.push('        frames: (src.frames||[]).map(MF) }');
    L.push('        : { frames: [], fps: 8, loop: true };');
    L.push('    }');
    L.push('    ["idle","run","jump","hurt","die","shoot","bullet","turn"].forEach(function(k){');
    L.push('      if(!animations[k]) animations[k]={frames:[],fps:8,loop:true};});');
    L.push('    var sh = d.shoot||{};');
    L.push('    var hitboxes = (d.hitboxes||[]).map(function(h){return {ox:h.ox,oy:h.oy,w:h.w,h:h.h};});');
    L.push('    var events = (d.events||[]).map(function(e){return {');
    L.push('      id:e.id, trigger:e.trigger, triggerParams:e.triggerParams||{},');
    L.push('      delay:e.delay||0, action:e.action, actionParams:e.actionParams||{},');
    L.push('      cond:e.cond, once:!!e.once, cooldown:e.cooldown||0, chance:e.chance!=null?e.chance:100');
    L.push('    };});');
    L.push('    state.items.push({');
    L.push('      kind:"sprite", id:d.id, name:d.name,');
    L.push('      x:d.x, y:d.y, w:d.w, h:d.h,');
    L.push('      hb:d.hb, hitboxes:hitboxes, events:events,');
    L.push('      control:d.control, camera:!!d.camera, hpMode:d.hpMode||"default", hpBar:d.hpBar||null,');
    L.push('      animations: animations,');
    L.push('      shoot: { enabled:!!sh.enabled, dir:sh.dir||"forward",');
    L.push('        offsetX:sh.offsetX||0, offsetY:sh.offsetY||0, delay:sh.delay||0,');
    L.push('        cooldown:sh.cooldown!=null?sh.cooldown:0.3, damage:sh.damage!=null?sh.damage:10,');
    L.push('        speed:sh.speed!=null?sh.speed:8,');
    L.push('        bulletW:sh.bulletW!=null?sh.bulletW:14, bulletH:sh.bulletH!=null?sh.bulletH:14,');
    L.push('        useGravity:!!sh.useGravity,');
    L.push('        bulletGravity:sh.bulletGravity!=null?sh.bulletGravity:5 },');
    L.push('      botRange:d.botRange!=null?d.botRange:150,');
    L.push('      botPatrol:d.botPatrol!=null?d.botPatrol:80,');
    L.push('      noPush:!!d.noPush,');
    L.push('      ai:d.ai||{},');
    L.push('      speed:d.speed, jumpPower:d.jumpPower, gravity:d.gravity, jumpCut:!!d.jumpCut,');
    L.push('      hp:d.hp, maxHp:d.maxHp||d.hp, iframe:d.iframe,');
    L.push('      _vx:0,_vy:0,_onGround:false,_facing:1,_state:"idle",_invuln:0,_dead:false,');
    L.push('      _shootCd:0,_shootAnimTime:0,_pendingShots:[],_animFrame:0,_animTime:0,_prevState:"idle",');
    L.push('      _pendingActions:[],_everyTimers:{},_keyState:{},_idleFired:{},_touchSet:new Set(),');
    L.push('      _flash:null,_speedBuff:null,_gravityBuff:null,_scaleBuff:null,');
    L.push('      _startFired:false,_prevHp:null,_idleTime:0,_nearPlayer:false,');
    L.push('      _patrolOrigin:undefined,_patrolDir:1');
    L.push('    });');
    L.push('  } else {');
    L.push('    var tex = {};');
    L.push('    for (var k2 in d.tex) tex[k2] = d.tex[k2] ? {url:d.tex[k2].url, img:null} : null;');
    L.push('    var blAnims = {};');
    L.push('    for (var ak in (d.animations||{})) { var sa = d.animations[ak] || {}; blAnims[ak] = { fps: sa.fps||8, loop: sa.loop!==false, frames: (sa.frames||[]).map(MF) }; }');
    L.push('    if (!blAnims.default) blAnims.default = { frames: [], fps: 8, loop: true };');
    L.push('    var blHitboxes = (d.hitboxes||[]).map(function(h){return {ox:h.ox,oy:h.oy,w:h.w,h:h.h};});');
    L.push('    state.items.push({kind:"block", id:d.id, name:d.name,');
    L.push('      x:d.x, y:d.y, w:d.w, h:d.h, solid:d.solid, hazard:d.hazard, hazardDmg:d.hazardDmg, isText:!!d.isText, txt:d.txt||null, _twT:d.isText?0:null, tex:tex,');
    L.push('      hitboxes: blHitboxes,');
    L.push('      animations: blAnims, techAnim: d.techAnim || null,');
    L.push('      _animFrame:0, _animTime:0});');
    L.push('  }');
    L.push('});');

    L.push('function loadAll(cb){');
    L.push('  var total=0, done=0;');
    L.push('  function tick(){done++;if(done>=total) cb();}');
    L.push('  state.items.forEach(function(it){');
    L.push('    if (it.kind==="sprite") {');
    L.push('      for (var k in it.animations) {');
    L.push('        var anim=it.animations[k];');
    L.push('        (function(anim2){ anim2.frames.forEach(function(f){ total++; loadImg(f.url,function(img){ f.img=img; tick(); }); }); })(anim);');
    L.push('      }');
    L.push('    } else {');
    L.push('      for (var k2 in it.tex) { if(!it.tex[k2]) continue; total++;');
    L.push('        (function(a){ loadImg(a.url,function(img){ a.img=img; tick(); }); })(it.tex[k2]); }');
    L.push('      for (var ak3 in it.animations) { (function(an3){ an3.frames.forEach(function(f){ total++; loadImg(f.url,function(img){ f.img=img; tick(); }); }); })(it.animations[ak3]); }');
    L.push('    }');
    L.push('  });');
    L.push('  var uiB = []; for (var uk in state.ui.layout) { var ub0 = state.ui.layout[uk]; if (ub0 && ub0.imgs) uiB.push(ub0); }');
    L.push('  (state.ui.buttons||[]).forEach(function(b){ if (b.imgs) uiB.push(b); });');
    L.push('  uiB.forEach(function(b){ ["up","down"].forEach(function(st){ var e=b.imgs[st]; if (e && e.url) { total++; loadImg(e.url,function(img){ e.img=img; tick(); }); } }); });');
    L.push('  (data.fonts||[]).forEach(function(f){ total++; try { var ff=new FontFace("mnhr_"+f.id, "url("+JSON.stringify(f.url)+")"); ff.load().then(function(){ document.fonts.add(ff); tick(); }, function(){ tick(); }); } catch(e){ tick(); } });');
    L.push('  RT.screenFrames(state.ui).forEach(function(f){ total++; loadImg(f.url,function(img){ f.img=img; tick(); }); });');
    L.push('  if (total===0) cb();');
    L.push('}');

    L.push('var customControl = null;');
    L.push('if (CUSTOM_SRC && CUSTOM_SRC.length) {');
    L.push('  try { customControl = new Function("state","keys","dt","RT","VW","VH", CUSTOM_SRC); }');
    L.push('  catch(e){ console.error("Custom control error:", e); }');
    L.push('}');

    L.push('var pointerToBtn = new Map();');
    L.push('var joystick = { active:false, pointerId:null };');
    L.push('function getP(e){var r=canvas.getBoundingClientRect();');
    L.push('  return {x:(e.clientX-r.left)*(VW/r.width), y:(e.clientY-r.top)*(VH/r.height)};}');

    L.push('canvas.addEventListener("pointerdown", function(e){');
    L.push('  e.preventDefault();');
    L.push('  var p = getP(e);');
    L.push('  if (RT.screenOn(state)) { RT.screenPointer(state, "down", p); try { canvas.setPointerCapture(e.pointerId); } catch(_){} return; }');
    L.push('  var key = RT.hitUIButton(p, state.ui);');
    L.push('  if (key === "__joy__") {');
    L.push('    joystick.active = true; joystick.pointerId = e.pointerId;');
    L.push('    state.keys["_joy_active"]=true; state.keys["_joy_x"]=0; state.keys["_joy_y"]=0;');
    L.push('    try { canvas.setPointerCapture(e.pointerId); } catch(_){}');
    L.push('    return;');
    L.push('  }');
    L.push('  if (key) { pointerToBtn.set(e.pointerId, key); state.keys[key]=true;');
    L.push('    try { canvas.setPointerCapture(e.pointerId); } catch(_){} }');
    L.push('});');

    L.push('canvas.addEventListener("pointermove", function(e){');
    L.push('  var p = getP(e);');
    L.push('  if (joystick.active && e.pointerId === joystick.pointerId) {');
    L.push('    var L = state.ui.layout.joyBase;');
    L.push('    var dx = p.x-L.x, dy = p.y-L.y;');
    L.push('    var dist = Math.sqrt(dx*dx+dy*dy);');
    L.push('    if (dist > L.r) { dx = dx/dist*L.r; dy = dy/dist*L.r; }');
    L.push('    state.keys["_joy_x"] = dx/L.r; state.keys["_joy_y"] = dy/L.r;');
    L.push('    return;');
    L.push('  }');
    L.push('  if (!pointerToBtn.has(e.pointerId)) return;');
    L.push('  var key = pointerToBtn.get(e.pointerId);');
    L.push('  var ok = RT.hitUIButton(p, state.ui) === key;');
    L.push('  state.keys[key] = ok;');
    L.push('});');

    L.push('function up(e){');
    L.push('  if (RT.screenOn(state)) { var act = RT.screenPointer(state, "up", getP(e)); if (act === "restart" || act === "menu") { try { if (act === "restart") sessionStorage.setItem("mnhr_skip", "1"); } catch(_){} location.reload(); } return; }');
    L.push('  if (joystick.active && e.pointerId === joystick.pointerId) {');
    L.push('    joystick.active = false; joystick.pointerId = null;');
    L.push('    state.keys["_joy_active"]=false; state.keys["_joy_x"]=0; state.keys["_joy_y"]=0;');
    L.push('    return;');
    L.push('  }');
    L.push('  var key = pointerToBtn.get(e.pointerId);');
    L.push('  if (key) { state.keys[key]=false; pointerToBtn.delete(e.pointerId); }');
    L.push('}');
    L.push('canvas.addEventListener("pointerup", up);');
    L.push('canvas.addEventListener("pointercancel", up);');
    L.push('canvas.addEventListener("contextmenu", function(e){e.preventDefault();});');

    L.push('window.addEventListener("keydown", function(e){');
    L.push('  state.keys[e.key]=true;');
    L.push('  if ([" ","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].indexOf(e.key)>=0) e.preventDefault();');
    L.push('});');
    L.push('window.addEventListener("keyup", function(e){ state.keys[e.key]=false; });');

    L.push('var lastT = 0;');
    L.push('function loop(t){ try {');
    L.push('  if (!lastT) lastT = t;');
    L.push('  var raw = (t-lastT)/1000; lastT = t; if (raw < 0) raw = 0;');
    L.push('  RT.updateScreens(state, raw);');
    L.push('  if (RT.worldRuns(state) && !state._ff) RT.runFixed(state, raw, function(dt){');
    L.push('    RT.snapshotPrev(state);');
    L.push('    {');
    L.push('      state.time += dt;');
    L.push('      RT.updateTechAnims(state, dt);');
    L.push('      if (customControl) { try { customControl(state, state.keys, dt, RT, VW, VH); } catch(e){} }');
    L.push('      for (var i=0;i<state.items.length;i++){');
    L.push('        var it = state.items[i];');
    L.push('        if (it.kind === "sprite") RT.updateItem(state, it, dt, state.keys);');
    L.push('        else if (it.kind === "block") RT.updateBlock(it, dt);');
    L.push('      }');
    L.push('      RT.updateProjectiles(state, dt);');
    L.push('      RT.updateParticles(state, dt);');
    L.push('      RT.updateFloatingTexts(state, dt);');
    L.push('      RT.updateShake(state, dt);');
    L.push('      RT.updateCamera(state, dt);');
    L.push('      RT.updateCamAnim(state, dt);');
    L.push('    }');
    L.push('  });');
    L.push('  RT.ffRun(state);');
    L.push('  if (state._req === "restart") { try { sessionStorage.setItem("mnhr_skip", "1"); } catch(_){} location.reload(); return; }');
    L.push('  RT.updateBGM(state, raw);');
    L.push('  ctx.setTransform(RES,0,0,RES,0,0); ctx.imageSmoothingEnabled = !(data.res && data.res.pixel);');
    L.push('  RT.renderInterp(ctx, state, { editor: false }, state._alpha);');
    L.push('  RT.drawFF(ctx, state, VW, VH);');
    L.push('  if (state.opts && state.opts.showFps) RT.drawFps(ctx, state, raw);');
    L.push('  } catch(e){ if(!loop.err){ loop.err=1; console.error(e); } }');
    L.push('  requestAnimationFrame(loop);');
    L.push('}');

    L.push('loadAll(function(){ if (state.screen === "play") state.bgmCtl.trigger("start"); requestAnimationFrame(loop); });');
    L.push('})();');
    L.push('<\/script>');
    L.push('</body></html>');
    return L.join('\n');
  }

  const MIME_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif',
    'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/bmp': 'bmp',
    'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/aac': 'aac', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/flac': 'flac' };
  function dataUrlToBytes(url) {
    const m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(url);
    if (!m) return null;
    let bytes;
    if (m[2]) {
      const bin = atob(m[3]); bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else bytes = new TextEncoder().encode(decodeURIComponent(m[3]));
    return { mime: m[1] || '', bytes };
  }
  /* Tách mọi data-URL ra file riêng trong assets/ và thay url bằng đường dẫn tương đối */
  function extractAssets(data) {
    const out = JSON.parse(JSON.stringify(data));
    const files = {}, seen = new Map();
    let n = 0, na = 0;
    const conv = (o) => {
      if (!o || typeof o.url !== 'string' || o.url.indexOf('data:') !== 0) return;
      if (!seen.has(o.url)) {
        const d = dataUrlToBytes(o.url);
        if (!d) return;
        const isA = /^(audio|video)/.test(d.mime);
        const path = isA ? 'assets/audio/bgm_' + String(++na).padStart(3, '0') + '.' + (MIME_EXT[d.mime] || 'mp3')
                         : 'assets/images/img_' + String(++n).padStart(3, '0') + '.' + (MIME_EXT[d.mime] || 'png');
        files[path] = d.bytes; seen.set(o.url, path);
      }
      o.url = seen.get(o.url);
    };
    for (const it of out.items || []) {
      for (const k in (it.animations || {})) { const a = it.animations[k]; if (a) (a.frames || []).forEach(conv); }
      for (const k in (it.tex || {})) conv(it.tex[k]);
      if (it.shoot) conv(it.shoot);
    }
    if (out.ui) Object.values(out.ui.layout || {}).concat(out.ui.buttons || []).forEach(b => { if (b && b.imgs) { conv(b.imgs.up); conv(b.imgs.down); } });
    if (out.ui) RT.screenFrames(out.ui).forEach(conv);
    if (out.ui && out.ui.screens) ['menu', 'over'].forEach(k => ((out.ui.screens[k] && out.ui.screens[k].music) || []).forEach(conv));
    ((out.music && out.music.tracks) || []).forEach(conv);
    (out.fonts || []).forEach((f, i) => {
      if (!f || typeof f.url !== 'string' || f.url.indexOf('data:') !== 0) return;
      const d = dataUrlToBytes(f.url); if (!d) return;
      const path = 'assets/fonts/font_' + String(i + 1).padStart(3, '0') + '.' + (f.ext === 'otf' ? 'otf' : 'ttf');
      files[path] = d.bytes; f.url = path;
    });
    return { data: out, files };
  }
  function buildPackage(data, customCode) {
    const ex = extractAssets(data);
    const html = buildHTML(ex.data, customCode);
    const previewHtml = buildHTML(data, customCode);   // bản 1 file (nhúng ảnh) để preview / copy
    const zipFiles = { 'index.html': html };
    for (const p in ex.files) zipFiles[p] = ex.files[p];
    zipFiles['README.txt'] = 'MNHR-engine game\r\n================\r\nMở index.html bằng trình duyệt để chơi.\r\nGiữ nguyên thư mục assets/ nằm cạnh index.html.\r\n';
    return { html, previewHtml, zipBytes: makeZip(zipFiles), assetCount: Object.keys(ex.files).length };
  }
  function downloadBlob(bytes, filename) {
    try {
      const blob = new Blob([bytes], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
      return true;
    } catch (e) { console.error(e); return false; }
  }
  function openInNewTab(html) {
    try {
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const w = window.open(url, '_blank');
      if (!w) throw new Error('Popup blocked');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return true;
    } catch (e) { console.error(e); return false; }
  }

  let _lastExport = null;
  function showResult(result, filename, dlOk) {
    _lastExport = result;
    const modal = document.getElementById('exportResultModal');
    const title = document.getElementById('exportResTitle');
    const info = document.getElementById('exportResInfo');
    const wrap = document.getElementById('resCodeWrap');
    const ta = document.getElementById('resCode');
    if (dlOk) { title.textContent = 'Xuất thành công'; title.style.color = '#7cffb0'; }
    else { title.textContent = 'Không thể tải ZIP'; title.style.color = '#ff8fa3'; }
    const sizeKB = (result.zipBytes.length / 1024).toFixed(1);
    info.innerHTML =
      '<div><b>Tên file:</b> ' + filename + '</div>' +
      '<div><b>Kích thước ZIP:</b> ' + sizeKB + ' KB</div>' +
      '<div><b>Cấu trúc:</b> index.html + assets/ (' + result.assetCount + ' file)</div>' +
      '<div><b>Trạng thái:</b> ' + (dlOk ? 'Đã gửi lệnh tải' : 'Thất bại') + '</div>';
    ta.value = result.previewHtml;
    if (!dlOk) wrap.classList.add('show'); else wrap.classList.remove('show');
    modal.classList.add('show');
  }

  let _pendingData = null;
  function showExportDialog(data) {
    _pendingData = data;
    document.getElementById('customPanel').classList.remove('show');
    document.getElementById('customCode').value = '';
    document.getElementById('exportModal').classList.add('show');
  }
  function doExport(data, customCode) {
    try {
      const result = buildPackage(data, customCode);
      const stamp = new Date().toISOString().slice(0,19).replace(/[:T]/g,'-');
      const filename = 'mnhr-game-' + stamp + '.zip';
      const ok = downloadBlob(result.zipBytes, filename);
      showResult(result, filename, ok);
      if (ok) toast('Đã xuất: ' + filename, 'ok', 3000);
    } catch (e) { console.error(e); alert('Lỗi: ' + e.message); }
  }
  function bind() {
    document.getElementById('btnNoCustom').onclick = () => {
      document.getElementById('exportModal').classList.remove('show');
      doExport(_pendingData, '');
    };
    document.getElementById('btnYesCustom').onclick = () => {
      document.getElementById('customPanel').classList.add('show');
      setTimeout(() => document.getElementById('customCode').focus(), 50);
    };
    document.getElementById('btnCancelExport').onclick = () => {
      document.getElementById('exportModal').classList.remove('show');
    };
    document.getElementById('btnDoExport').onclick = () => {
      document.getElementById('exportModal').classList.remove('show');
      doExport(_pendingData, document.getElementById('customCode').value || '');
    };
    document.getElementById('btnImportJs').onclick = async () => {
      const files = await pickFiles({ accept: '.js,.txt,text/javascript' });
      if (!files.length) return;
      document.getElementById('customCode').value = await files[0].text();
    };
    document.getElementById('btnResClose').onclick = () => document.getElementById('exportResultModal').classList.remove('show');
    document.getElementById('btnResDownload').onclick = () => {
      if (!_lastExport) return;
      const stamp = new Date().toISOString().slice(0,19).replace(/[:T]/g,'-');
      const fn = 'mnhr-game-' + stamp + '.zip';
      const ok = downloadBlob(_lastExport.zipBytes, fn);
      if (ok) toast('Đã gửi lệnh tải lại', 'ok');
      else toast('Tải lại thất bại', 'err');
    };
    document.getElementById('btnResPreview').onclick = () => {
      if (!_lastExport) return;
      const ok = openInNewTab(_lastExport.previewHtml);
      if (!ok) toast('Popup bị chặn', 'err');
      else toast('Đã mở tab preview', 'ok');
    };
    document.getElementById('btnResShowHtml').onclick = () => document.getElementById('resCodeWrap').classList.toggle('show');
    document.getElementById('btnResCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(_lastExport.previewHtml); toast('Đã copy HTML', 'ok'); }
      catch (e) { const ta = document.getElementById('resCode'); ta.select(); document.execCommand('copy'); toast('Đã copy HTML', 'ok'); }
      document.getElementById('resCodeWrap').classList.add('show');
    };
    document.getElementById('btnResSelectAll').onclick = () => {
      const ta = document.getElementById('resCode'); ta.focus(); ta.select();
    };
    document.querySelectorAll('.modal').forEach(m => {
      m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('show'); });
    });
  }
  return { showExportDialog, buildHTML, buildPackage, makeZip, crc32, bind, extractAssets };
})();

/* ============================================================
   INIT
   ============================================================ */
/* ============================================================
   MEONEHERO PACK (file bổ trợ): nhập từ bảng bấm vào chữ "Engine" ở góc; lưu trong Store (OPFS/IndexedDB/localStorage)
   Pack là file .js tự gọi MNHR.Support.register({ name, version, apiVersion: 1, features: [{id,name}], ui(container, api) })
   ============================================================ */
const MNHR_DISCORD = '';   // ← dán link mời Discord vào đây (vd 'https://discord.gg/xxxx'); để trống thì nút báo "chưa có link"
const PACK_KEY = 'pack.js', PACK_API = 1;
const Pack = { def: null, status: 'none', err: '', hash: '', size: 0, running: false };
const Support = {
  api: PACK_API,
  register(def) {   // Pack gọi hàm này khi được nạp
    if (!Pack.running) return;
    if (!def || typeof def !== 'object') { Pack.regErr = 'register cần một object'; return; }
    if (+def.apiVersion !== PACK_API) { Pack.regErr = 'Pack dùng apiVersion ' + def.apiVersion + ', engine này cần ' + PACK_API; return; }
    const str = (v, n) => String(v == null ? '' : v).slice(0, n);
    Pack.def = {
      name: str(def.name || 'Meonehero Pack', 80), version: str(def.version || '?', 40),
      features: (Array.isArray(def.features) ? def.features : []).slice(0, 200).map(f => ({ id: str(f && f.id, 60), name: str(f && (f.name || f.id), 120) })),
      ui: typeof def.ui === 'function' ? def.ui : null
    };
  }
};
async function packHash(text) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16); }
  catch (e) { return '—'; }
}
function packRun(code) {   // chạy file Pack bằng thẻ script (Blob). Trả về chuỗi lỗi hoặc null nếu OK
  return new Promise(res => {
    let err = null;
    const onErr = (e) => { if (!err) err = (e && e.message) || 'lỗi khi chạy Pack'; };
    window.addEventListener('error', onErr);
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const sc = document.createElement('script');
    const done = () => { window.removeEventListener('error', onErr); URL.revokeObjectURL(url); sc.remove(); Pack.running = false; res(err); };
    sc.onload = done; sc.onerror = () => { err = err || 'Không chạy được file (sai cú pháp?)'; done(); };
    Pack.running = true; Pack.def = null; Pack.regErr = ''; sc.src = url; document.head.appendChild(sc);
  });
}
async function packLoad(code, remember) {   // nạp + kiểm tra; remember=true thì lưu vào Store khi hợp lệ
  Pack.hash = await packHash(code); Pack.size = code.length; Pack.err = '';
  let err = await packRun(code); if (Pack.regErr) err = Pack.regErr;
  if (err) { Pack.status = 'error'; Pack.err = err; Pack.def = null; return false; }
  if (!Pack.def) { Pack.status = 'error'; Pack.err = 'File này không phải Meonehero Pack (không gọi MNHR.Support.register).'; return false; }
  Pack.status = 'ok';
  if (remember) { try { await Store.set(PACK_KEY, code); } catch (e) { Pack.err = 'Đã nạp nhưng không lưu được: ' + ((e && e.message) || e); } }
  return true;
}
async function packBoot() {   // lúc mở editor: nạp lại Pack đã lưu (nếu có)
  try {
    const code = await Store.get(PACK_KEY);
    if (code) { Pack.status = 'loading'; await packLoad(code, false); }
  } catch (e) { Pack.status = 'error'; Pack.err = (e && e.message) || String(e); }
}
function packReadFile(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.onerror = () => rej(r.error); r.readAsText(file); });
}
async function packImport(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { toast('File quá lớn cho một Pack (>5MB)', 'err', 4000); return; }
  let code; try { code = await packReadFile(file); } catch (e) { toast('Không đọc được file', 'err'); return; }
  const h = await packHash(code), had = Pack.status === 'ok';
  if (!confirm('Pack là file code chạy trực tiếp trong editor (có quyền như chính engine).\nChỉ nhập file bạn lấy từ nguồn chính thức.\n\nTên file: ' + file.name + '\nMã kiểm tra (SHA-256, 16 ký tự đầu): ' + h + '\n\nNhập file này?')) return;
  if (had) {   // đã có Pack đang chạy: lưu bản mới, dùng sau khi tải lại trang (tránh chạy 2 Pack cùng lúc)
    if (!/MNHR\.Support\.register/.test(code)) { toast('File này không phải Meonehero Pack', 'err', 4000); return; }
    try { await Store.set(PACK_KEY, code); Pack.pending = h; toast('Đã lưu bản mới. Tải lại trang để dùng.', 'ok', 4500); } catch (e) { toast('Không lưu được: ' + ((e && e.message) || e), 'err', 4000); }
  } else {
    const ok = await packLoad(code, true);
    toast(ok ? 'Đã nhập Pack: ' + Pack.def.name + ' v' + Pack.def.version : 'Nhập thất bại: ' + Pack.err, ok ? 'ok' : 'err', 4500);
  }
  renderPackModal();
}
async function packRemove() {
  if (!confirm('Gỡ Meonehero Pack khỏi trình duyệt này?\n(Phần Pack đang chạy sẽ hết sau khi tải lại trang.)')) return;
  try { await Store.del(PACK_KEY); } catch (e) {}
  Pack.status = Pack.def ? 'removed' : 'none'; Pack.pending = null; renderPackModal(); toast('Đã gỡ Pack. Tải lại trang để áp dụng.', 'ok', 3500);
}
function openPackUi() {   // "thanh dẫn tới mục thay đổi UI": vùng do Pack tự vẽ (Pack cung cấp ui(container, api))
  let m = document.getElementById('packUiModal');
  if (!m) {
    m = document.createElement('div'); m.id = 'packUiModal'; m.className = 'modal';
    m.innerHTML = '<div class="modal-box" style="max-width:560px;"><h3>Thay đổi giao diện (Pack)</h3><div id="packUiBody"></div><div class="modal-actions"><button id="btnPackUiX" class="btn primary">Xong</button></div></div>';
    document.body.appendChild(m);
    document.getElementById('btnPackUiX').onclick = () => m.classList.remove('show');
    m.addEventListener('pointerdown', e => { if (e.target === m) m.classList.remove('show'); });
  }
  const body = document.getElementById('packUiBody'); body.innerHTML = '';
  if (Pack.def && Pack.def.ui) {
    try { Pack.def.ui(body, { State, Settings, toast }); } catch (e) { body.appendChild(el('div', 'ev-hint', 'Mục giao diện của Pack bị lỗi: ' + ((e && e.message) || e))); }
  } else body.appendChild(el('div', 'ev-hint', 'Pack hiện tại chưa có mục thay đổi giao diện.'));
  m.classList.add('show');
}
function renderPackModal() {
  const box = document.getElementById('packBody'); if (!box) return;
  box.innerHTML = '';
  const ok = Pack.status === 'ok' && Pack.def;
  const st = el('div', 'set-stat'); st.style.cssText = 'display:block;line-height:1.6;';
  if (ok) {
    st.appendChild(el('div', '', '✅ Đã nhập: ' + Pack.def.name + ' · v' + Pack.def.version));
    st.appendChild(el('div', 'ev-hint', 'Mã kiểm tra ' + Pack.hash + ' · ' + fmtSize(Pack.size) + ' · ' + Pack.def.features.length + ' tính năng · lưu trong: ' + Store.name()));
  } else if (Pack.status === 'error') st.appendChild(el('div', '', '⚠ Pack bị lỗi: ' + Pack.err));
  else if (Pack.status === 'removed') st.appendChild(el('div', '', 'Đã gỡ. Tải lại trang để áp dụng.'));
  else if (Pack.status === 'loading') st.appendChild(el('div', '', 'Đang nạp…'));
  else st.appendChild(el('div', '', 'Chưa nhập Pack nào. Engine vẫn chạy đầy đủ tính năng gốc.'));
  if (Pack.pending) st.appendChild(el('div', 'ev-hint', 'Đã lưu bản mới (mã ' + Pack.pending + ') — tải lại trang để dùng.'));
  box.appendChild(st);
  if (ok && Pack.def.features.length) {
    const ls = el('div', 'ev-hint'); ls.style.cssText = 'margin:6px 0;max-height:120px;overflow:auto;';
    for (const f of Pack.def.features) ls.appendChild(el('div', '', '• ' + f.name));
    box.appendChild(ls);
  }
  const row = el('div', 'modal-actions'); row.style.cssText = 'justify-content:flex-start;margin:10px 0 6px;';
  const fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.js,.txt,text/javascript'; fi.style.display = 'none';
  fi.onchange = () => { const f = fi.files && fi.files[0]; fi.value = ''; packImport(f); };
  const bi = el('button', 'btn primary', ok || Pack.status === 'removed' ? 'Cập nhật (nhập bản mới)' : 'Nhập file Meonehero Pack'); bi.onclick = () => fi.click();
  row.append(fi, bi);
  if (ok || Pack.status === 'error' || Pack.pending) { const br = el('button', 'btn danger', 'Gỡ Pack'); br.onclick = packRemove; row.appendChild(br); }
  const bd = el('button', 'btn', 'Vào server Discord (boost)');
  bd.onclick = () => { if (!MNHR_DISCORD) { toast('Chưa có link Discord: điền vào hằng MNHR_DISCORD ở đầu mục Meonehero Pack trong engine.js', 'err', 4500); return; } window.open(MNHR_DISCORD, '_blank', 'noopener'); };
  row.appendChild(bd); box.appendChild(row);
  if (ok) {
    const bar = el('button', 'btn accent full', '🎨 Thay đổi giao diện editor (Pack)  ›'); bar.style.cssText = 'text-align:left;margin-top:6px;';
    bar.onclick = openPackUi; box.appendChild(bar);
  }
}
function openPackModal() {
  let m = document.getElementById('packModal');
  if (!m) {
    m = document.createElement('div'); m.id = 'packModal'; m.className = 'modal';
    m.innerHTML = '<div class="modal-box" style="max-width:520px;"><h3>Meonehero Pack · file bổ trợ</h3><p>Nhập file bổ trợ một lần, engine nhớ trong trình duyệt này. Không có Pack thì engine vẫn dùng bình thường.</p><div id="packBody"></div><div class="modal-actions"><button id="btnPackX" class="btn primary">Đóng</button></div></div>';
    document.body.appendChild(m);
    document.getElementById('btnPackX').onclick = () => m.classList.remove('show');
    m.addEventListener('pointerdown', e => { if (e.target === m) m.classList.remove('show'); });
  }
  renderPackModal(); m.classList.add('show');
}

async function init() {
  canvas = document.getElementById('stage');
  ctx = canvas.getContext('2d');
  imgCache = document.getElementById('imgCache');

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 250));

  document.getElementById('btnAddSprite').onclick  = addSprite;
  document.getElementById('btnAddBot').onclick     = addBot;
  document.getElementById('btnAddBlock').onclick   = addBlock;
  if (!document.getElementById('btnAddText')) {   // nút ＋ TEXT nằm ngay sau ＋ KHỐI
    const tb = document.getElementById('btnAddBlock').cloneNode(false); tb.id = 'btnAddText'; tb.innerHTML = '＋<span>TEXT</span>';
    document.getElementById('btnAddBlock').insertAdjacentElement('afterend', tb);
  }
  document.getElementById('btnAddText').onclick    = addText;
  document.getElementById('btnQuickBlock').onclick = addBlock;
  document.getElementById('btnPlay').onclick       = () => play();
  buildPrevBar();
  document.getElementById('btnStop').onclick       = stop;

  document.getElementById('btnUI').onclick = () => {
    State.tab = State.tab === 'ui' ? 'scene' : 'ui';
    State.uiSelected = null;
    document.getElementById('btnUI').classList.toggle('on', State.tab === 'ui');
    if (State.tab === 'ui') { State.selectedId = null; document.getElementById('inspector').classList.remove('hidden'); }
    renderInspector();
  };
  document.getElementById('btnPan').onclick = () => {
    State.panMode = !State.panMode;
    document.getElementById('btnPan').classList.toggle('on', State.panMode);
    document.getElementById('stageWrap').classList.toggle('panmode', State.panMode);
    document.getElementById('camInfo').style.display = State.panMode ? 'block' : 'none';
  };
  document.getElementById('btnResetCam').onclick = () => {
    State.editCam = { x: VW/2, y: VH/2 }; updateCamInfo();
    toast('Đã reset camera', 'ok');
  };

  const wrap = document.getElementById('stageWrap');
  document.getElementById('btnFullscreen').onclick = async () => {
    try {
      if (!document.fullscreenElement) {
        if (wrap.requestFullscreen) await wrap.requestFullscreen();
        else if (wrap.webkitRequestFullscreen) wrap.webkitRequestFullscreen();
      } else if (document.exitFullscreen) await document.exitFullscreen();
    } catch (e) { toast('Không hỗ trợ fullscreen', 'err'); }
  };
  document.getElementById('fsExit').onclick = async () => {
    try { if (document.exitFullscreen) await document.exitFullscreen(); } catch (e) {}
  };
  const onFSChange = () => {
    State.fullscreen = !!document.fullscreenElement;
    setTimeout(resizeCanvas, 150);
  };
  document.addEventListener('fullscreenchange', onFSChange);
  document.addEventListener('webkitfullscreenchange', onFSChange);

  document.getElementById('btnExport').onclick = () => Exporter.showExportDialog(serialize());
  Exporter.bind();
  document.getElementById('btnInspector').onclick = () => {
    document.getElementById('inspector').classList.toggle('hidden');
    setTimeout(resizeCanvas, 220);
  };

  injectHintCss();
  bindSettings();
  bindLayerDrag();
  document.getElementById('btnProjects').onclick = openProjectsModal;
  document.getElementById('btnCloseProjects').onclick = () => document.getElementById('projectModal').classList.remove('show');
  document.getElementById('btnNewProject').onclick = async () => {
    const name = prompt('Tên dự án:', 'Dự án ' + (Projects.list().length + 1));
    if (name == null) return;
    if (!(await guardDirty())) return;
    try {
      const p = await Projects.create((name || '').trim() || 'Dự án mới');
      await loadProject(p); openProjectsModal(); toast('Đã tạo dự án mới', 'ok');
    } catch (e) { toast('Tạo dự án thất bại: ' + ((e && e.message) || e), 'err'); }
  };
  document.getElementById('btnSave').onclick = () => saveProject();
  document.getElementById('btnUndo').onclick = () => histGo(-1);
  document.getElementById('btnRedo').onclick = () => histGo(1);
  document.getElementById('btnAddFolder').onclick = () => importAnimBulk('dir');
  document.getElementById('btnAddZip').onclick = () => importAnimBulk('zip');
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    const k = (e.key || '').toLowerCase();
    if (k === 'z') { e.preventDefault(); histGo(e.shiftKey ? 1 : -1); }
    else if (k === 'y') { e.preventDefault(); histGo(1); }
  });
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveProject(); }
  });
  window.addEventListener('beforeunload', (e) => { if (State.dirty && Settings.get().warn !== false) { e.preventDefault(); e.returnValue = ''; } });

  /* HITBOX MODAL */
  document.getElementById('btnHitboxAuto').onclick = hbAutoDetect;
  document.getElementById('btnHitboxFull').onclick = () => {
    hbReplace([{ x: 0, y: 0, w: hitboxState.W, h: hitboxState.H }]);
    redrawHitboxCanvas(); renderHitboxList(); updateHitboxInfo();
  };
  document.getElementById('btnHitboxClear').onclick = () => {
    hbReplace([]);
    redrawHitboxCanvas(); renderHitboxList(); updateHitboxInfo();
  };
  document.getElementById('btnHitboxCancel').onclick = closeHitboxModal;
  document.getElementById('btnHitboxDone').onclick = saveHitbox;

  const hc = document.getElementById('hitboxCanvas');
  hc.addEventListener('pointerdown', hbPointerDown);
  hc.addEventListener('pointermove', hbPointerMove);
  hc.addEventListener('pointerup', hbPointerUp);
  hc.addEventListener('pointercancel', hbPointerUp);
  hc.addEventListener('contextmenu', e => e.preventDefault());

  /* ANIMATION MODAL */
  document.getElementById('btnAddFrames').onclick = () => {
    if (animCtx) importAnimFrames(animCtx);
  };
  document.getElementById('btnImportSheet').onclick = () => {
    if (animCtx) importSpritesheetFile();
  };
  document.getElementById('btnCancelSheet').onclick = () => {
    document.getElementById('sheetPanel').style.display = 'none';
    sheetCtx = { file: null, url: null, img: null };
  };
  document.getElementById('btnDoSlice').onclick = doSliceSheet;
  document.getElementById('btnClearFrames').onclick = () => {
    if (!animCtx) return;
    const item = findOwner(animCtx.itemId);
    if (!item) return;
    item.animations[animCtx.key].frames = [];
    renderAnimFrames(); renderInspector(); renderLayers(); scheduleSave();
  };
  document.getElementById('btnReverseFrames').onclick = () => {
    if (!animCtx) return;
    const item = findOwner(animCtx.itemId);
    if (!item) return;
    item.animations[animCtx.key].frames.reverse();
    renderAnimFrames(); renderInspector(); renderLayers(); scheduleSave();
  };
  document.getElementById('btnAnimDone').onclick = () => {
    document.getElementById('animModal').classList.remove('show');
    animCtx = null; sheetCtx = { file: null, url: null, img: null };
    renderInspector();
  };
  document.getElementById('animFps').oninput = (e) => {
    if (!animCtx) return;
    const item = findOwner(animCtx.itemId);
    if (!item) return;
    item.animations[animCtx.key].fps = Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 8));
    renderInspector(); scheduleSave();
  };
  document.getElementById('animLoop').onchange = (e) => {
    if (!animCtx) return;
    const item = findOwner(animCtx.itemId);
    if (!item) return;
    item.animations[animCtx.key].loop = e.target.checked;
    scheduleSave();
  };

  canvas.addEventListener('pointerdown',   onPointerDown);
  canvas.addEventListener('pointermove',   onPointerMove);
  canvas.addEventListener('pointerup',     onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('contextmenu',   e => e.preventDefault());

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup',   onKeyUp);

  await Store.init();
  const lg = document.querySelector('.logo');   // bấm chữ MNHR Engine ở góc → bảng Meonehero Pack
  if (lg) { lg.style.cursor = 'pointer'; lg.title = 'Meonehero Pack'; lg.onclick = openPackModal; const vr = lg.querySelector('.ver'); if (vr) vr.textContent = 'Beta 1.0.0'; }
  await packBoot();
  await Projects.init();
  let meta = Projects.meta(Projects.currentId()) || Projects.list()[0];
  if (!meta) meta = await Projects.create('Dự án đầu tiên');
  await loadProject(meta);
  updateCamInfo();
  requestAnimationFrame(loop);
  toast('MNHR-engine Beta 1.0.0 · lưu trữ: ' + Store.name(), 'ok', 2800);
}

return {
  Editor: { init },
  Runtime: RT,
  State,
  Projects,
  Store,
  Support,
  Exporter,
  serialize,
  deserialize,
  MiniRuntime,
  toast
};
})();
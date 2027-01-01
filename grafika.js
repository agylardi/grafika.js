/*!
 * grafika.js v1.0.0
 * Creative coding library for 2D and 3D on WebGL2 and WebGPU.
 * An API as easy as p5.js on an architecture as fast as three.js.
 *
 * (c) 2026 Agyl Ardi Rahmadi. MIT License
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Grafika = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

/* =========================================================================
 * STRUCTURED ERRORS: stable code (for programs and agents) + message + suggested fix
 * ========================================================================= */
class GrafikaError extends Error {
  constructor(code, message, hint) {
    super(message);
    this.name = 'GrafikaError'; this.code = code; this.hint = hint || '';
  }
}

/* =========================================================================
 * MATH: Mat4 is column-major (works for WebGL and WebGPU)
 * ========================================================================= */
const M4 = {
  ident(out) {
    out = out || new Float32Array(16);
    out.fill(0); out[0] = out[5] = out[10] = out[15] = 1;
    return out;
  },
  clone(m) { return new Float32Array(m); },
  // out = a * b
  mul(a, b, out) {
    out = out || new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const i = c * 4, b0 = b[i], b1 = b[i+1], b2 = b[i+2], b3 = b[i+3];
      out[i]   = a[0]*b0 + a[4]*b1 + a[8]*b2  + a[12]*b3;
      out[i+1] = a[1]*b0 + a[5]*b1 + a[9]*b2  + a[13]*b3;
      out[i+2] = a[2]*b0 + a[6]*b1 + a[10]*b2 + a[14]*b3;
      out[i+3] = a[3]*b0 + a[7]*b1 + a[11]*b2 + a[15]*b3;
    }
    return out;
  },
  translation(x, y, z) { const m = M4.ident(); m[12]=x; m[13]=y; m[14]=z; return m; },
  scaling(x, y, z)     { const m = M4.ident(); m[0]=x; m[5]=y; m[10]=z; return m; },
  rotX(a) { const c=Math.cos(a), s=Math.sin(a), m=M4.ident(); m[5]=c; m[6]=s; m[9]=-s; m[10]=c; return m; },
  rotY(a) { const c=Math.cos(a), s=Math.sin(a), m=M4.ident(); m[0]=c; m[2]=-s; m[8]=s; m[10]=c; return m; },
  rotZ(a) { const c=Math.cos(a), s=Math.sin(a), m=M4.ident(); m[0]=c; m[1]=s; m[4]=-s; m[5]=c; return m; },
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far), m = new Float32Array(16);
    m[0] = f / aspect; m[5] = f;
    m[10] = (far + near) * nf; m[11] = -1;
    m[14] = 2 * far * near * nf;
    return m;
  },
  ortho(l, r, b, t, n, f) {
    const m = new Float32Array(16);
    m[0] = 2/(r-l); m[5] = 2/(t-b); m[10] = 2/(n-f); m[15] = 1;
    m[12] = (l+r)/(l-r); m[13] = (b+t)/(b-t); m[14] = (n+f)/(n-f);
    return m;
  },
  lookAt(eye, center, up) {
    let zx = eye[0]-center[0], zy = eye[1]-center[1], zz = eye[2]-center[2];
    let len = Math.hypot(zx, zy, zz) || 1; zx/=len; zy/=len; zz/=len;
    let xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
    if (Math.hypot(xx, xy, xz) < 1e-6 * (Math.hypot(up[0], up[1], up[2]) || 1)) {
      // looking exactly along the up vector (e.g. from above): use -z/+z as screen up
      const u = Math.abs(zy) > 0.9 ? [0, 0, zy > 0 ? -1 : 1] : [0, 1, 0];
      xx = u[1]*zz - u[2]*zy; xy = u[2]*zx - u[0]*zz; xz = u[0]*zy - u[1]*zx;
    }
    len = Math.hypot(xx, xy, xz) || 1; xx/=len; xy/=len; xz/=len;
    const yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
    const m = new Float32Array(16);
    m[0]=xx; m[1]=yx; m[2]=zx; m[3]=0;
    m[4]=xy; m[5]=yy; m[6]=zy; m[7]=0;
    m[8]=xz; m[9]=yz; m[10]=zz; m[11]=0;
    m[12] = -(xx*eye[0] + xy*eye[1] + xz*eye[2]);
    m[13] = -(yx*eye[0] + yy*eye[1] + yz*eye[2]);
    m[14] = -(zx*eye[0] + zy*eye[1] + zz*eye[2]);
    m[15] = 1;
    return m;
  },
  invert(m, out) {
    out = out || new Float32Array(16);
    const a00=m[0],a01=m[1],a02=m[2],a03=m[3], a10=m[4],a11=m[5],a12=m[6],a13=m[7],
          a20=m[8],a21=m[9],a22=m[10],a23=m[11], a30=m[12],a31=m[13],a32=m[14],a33=m[15];
    const b00=a00*a11-a01*a10, b01=a00*a12-a02*a10, b02=a00*a13-a03*a10,
          b03=a01*a12-a02*a11, b04=a01*a13-a03*a11, b05=a02*a13-a03*a12,
          b06=a20*a31-a21*a30, b07=a20*a32-a22*a30, b08=a20*a33-a23*a30,
          b09=a21*a32-a22*a31, b10=a21*a33-a23*a31, b11=a22*a33-a23*a32;
    let det = b00*b11 - b01*b10 + b02*b09 + b03*b08 - b04*b07 + b05*b06;
    if (!det) return M4.ident(out);
    det = 1 / det;
    out[0]=(a11*b11-a12*b10+a13*b09)*det;  out[1]=(a02*b10-a01*b11-a03*b09)*det;
    out[2]=(a31*b05-a32*b04+a33*b03)*det;  out[3]=(a22*b04-a21*b05-a23*b03)*det;
    out[4]=(a12*b08-a10*b11-a13*b07)*det;  out[5]=(a00*b11-a02*b08+a03*b07)*det;
    out[6]=(a32*b02-a30*b05-a33*b01)*det;  out[7]=(a20*b05-a22*b02+a23*b01)*det;
    out[8]=(a10*b10-a11*b08+a13*b06)*det;  out[9]=(a01*b08-a00*b10-a03*b06)*det;
    out[10]=(a30*b04-a31*b02+a33*b00)*det; out[11]=(a21*b02-a20*b04-a23*b00)*det;
    out[12]=(a11*b07-a10*b09-a12*b06)*det; out[13]=(a00*b09-a01*b07+a02*b06)*det;
    out[14]=(a31*b01-a30*b03-a32*b00)*det; out[15]=(a20*b03-a21*b01+a22*b00)*det;
    return out;
  },
  // Normal matrix (mat3) = transpose(inverse(upper3x3(model)))
  normalMat3(m) {
    const a = m[0], b = m[1], c = m[2],
          d = m[4], e = m[5], f = m[6],
          g = m[8], h = m[9], i = m[10];
    const A = e*i - f*h, B = f*g - d*i, C = d*h - e*g;
    let det = a*A + b*B + c*C;
    const o = new Float32Array(9);
    if (!det) { o[0] = o[4] = o[8] = 1; return o; }
    det = 1 / det;
    // inverse and transpose in one step
    o[0] = A * det;           o[3] = (c*h - b*i) * det; o[6] = (b*f - c*e) * det;
    o[1] = B * det;           o[4] = (a*i - c*g) * det; o[7] = (c*d - a*f) * det;
    o[2] = C * det;           o[5] = (b*g - a*h) * det; o[8] = (a*e - b*d) * det;
    // the result above is inverse^T in column-major layout
    return o;
  }
};

// Simple convex polygon? (consistent turn direction and a total turn of one circle)
function _isConvex(p) {
  let sign = 0, turn = 0;
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    const cr = ux * vy - uy * vx;
    if (Math.abs(cr) > 1e-9) { const s = cr > 0 ? 1 : -1; if (sign && s !== sign) return false; sign = s; }
    turn += Math.atan2(cr, ux * vx + uy * vy);
  }
  return Math.abs(turn) < Math.PI * 2 + 0.1;
}
/*
 * Fills any polygon: concave, self-intersecting, or with holes. rings[0] = outer edge
 * (nonzero rule, same as Canvas2D), rings[1..] = holes (winding does not matter).
 * The plane is cut at every vertex/intersection y into trapezoids that never
 * overlap; adjacent trapezoids with the same pair of edges are merged again.
 */
function _fillRings(rings, emit, density = 1) {
  const E = [];
  let ys = [];
  rings.forEach((r, ri) => {
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      ys.push(a[1]);
      if (a[1] === b[1]) continue;
      const [p, q, d] = a[1] < b[1] ? [a, b, 1] : [b, a, -1];
      E.push({ x0: p[0], y0: p[1], x1: q[0], y1: q[1], d, ring: ri, k: (q[0] - p[0]) / (q[1] - p[1]), id: 0, m: 0 });
    }
  });
  E.sort((a, b) => a.y0 - b.y0);
  for (let i = 0; i < E.length; i++) {
    const e = E[i], lo = Math.min(e.x0, e.x1), hi = Math.max(e.x0, e.x1);
    e.id = i;
    for (let j = i + 1; j < E.length && E[j].y0 < e.y1; j++) {
      const f = E[j];
      if (Math.max(f.x0, f.x1) <= lo || Math.min(f.x0, f.x1) >= hi || e.k === f.k) continue;
      const y = f.y0 + (e.x0 + e.k * (f.y0 - e.y0) - f.x0) / (f.k - e.k);
      if (y > f.y0 && y < Math.min(e.y1, f.y1)) ys.push(y);
    }
  }
  // Too many intersections (e.g. thousands of chords): the exact cost explodes. Use
  // 1/4 pixel slices instead: indistinguishable on screen, and bounded in time.
  if (ys.length > 20000) {
    let lo = Infinity, hi = -Infinity;
    for (const y of ys) { if (y < lo) lo = y; if (y > hi) hi = y; }
    const n = Math.min(20000, Math.ceil((hi - lo) * 4 * density));
    ys = Array.from({ length: n + 1 }, (_, i) => lo + (hi - lo) * i / n);
  }
  ys.sort((a, b) => a - b);
  const xAt = (e, y) => y <= e.y0 ? e.x0 : y >= e.y1 ? e.x1 : e.x0 + e.k * (y - e.y0);
  const trap = (t, yb) => {
    const { l, r, y } = t, a = xAt(l, y), b = xAt(r, y), c = xAt(r, yb), d = xAt(l, yb);
    emit(a, y, b, y, c, yb); emit(a, y, c, yb, d, yb);
  };
  let act = [], next = 0, open = new Map(), prev = 0;
  const wind = new Int32Array(rings.length);
  for (let i = 0; i + 1 < ys.length; i++) {
    const ya = ys[i], yb = ys[i + 1];
    if (yb - ya < 1e-9) continue;
    const mid = (ya + yb) / 2;
    while (next < E.length && E[next].y0 < mid) act.push(E[next++]);
    act = act.filter(e => e.y1 > mid);
    for (const e of act) e.m = xAt(e, mid);
    // almost the same order as the previous slice: insertion sort is ~linear
    for (let a = 1; a < act.length; a++) {
      const e = act[a]; let b = a - 1;
      while (b >= 0 && act[b].m > e.m) { act[b + 1] = act[b]; b--; }
      act[b + 1] = e;
    }
    const now = new Map();
    let inside = false, L = null, holes = 0;
    wind.fill(0);
    for (const e of act) {
      const was = wind[e.ring];
      wind[e.ring] += e.d;
      if (e.ring && !was !== !wind[e.ring]) holes += was ? -1 : 1;
      const is = wind[0] !== 0 && holes === 0;
      if (is === inside) continue;
      inside = is;
      if (is) { L = e; continue; }
      const key = L.id * E.length + e.id, t = open.get(key);
      if (t) { now.set(key, t); open.delete(key); } else now.set(key, { l: L, r: e, y: ya });
    }
    for (const t of open.values()) trap(t, ya);
    open = now; prev = yb;
  }
  for (const t of open.values()) trap(t, prev);
}

// Gradients: stored as a small texture; the position is computed per vertex, so they work in
// both backends without extra shaders and stay smooth at print size.
const _gradCache = new Map();
class Gradient {
  constructor(kind, geo, stops) {
    if (!Array.isArray(stops) || stops.length < 2) {
      throw new GrafikaError('E_COLOR', 'a gradient needs an array of at least 2 colors', 'Example: linearGradient(0, 0, 0, height, ["#123", "tomato"]) or [[0, "#123"], [0.3, "gold"], [1, "tomato"]].');
    }
    const S = stops.map((c, i) => Array.isArray(c) && c.length === 2 && typeof c[1] !== 'number'
      ? [c[0], parseColorArgs([c[1]])] : [i / (stops.length - 1), parseColorArgs([c])]);
    if (S.some(c => !(c[0] >= 0 && c[0] <= 1))) throw new GrafikaError('E_COLOR', 'gradient color positions must be 0..1', 'Example: [[0, "#123"], [0.3, "gold"], [1, "tomato"]].');
    S.sort((a, b) => a[0] - b[0]);
    this.kind = kind; this.geo = geo; this.colors = S.map(c => c[1]); this.stops = S;
    this.label = kind + '(' + this.colors.map(_hex).join(', ') + ')';
    this.img = Gradient.texture(kind, S);
  }
  static texture(kind, S) {
    const key = kind + JSON.stringify(S), n = kind === 'linear' ? 1024 : 512;
    let cv = _gradCache.get(key);
    if (cv) return cv;
    if (typeof document === 'undefined') cv = { width: n, height: 1 };
    else {
      cv = document.createElement('canvas');
      cv.width = n; cv.height = kind === 'linear' ? 1 : n;
      const x = cv.getContext('2d');
      // Computed here because Canvas2D gradients are dithered, and that noise would stretch into streaks.
      const img = x.createImageData(cv.width, cv.height), h = n / 2;
      for (let p = 0, o = 0; p < cv.width * cv.height; p++) {
        const px = p % n, t = kind === 'linear' ? px / (n - 1) : Math.min(1, Math.hypot(px + 0.5 - h, (p - px) / n + 0.5 - h) / (h - 1));
        let k = 1;
        while (k < S.length - 1 && t > S[k][0]) k++;
        const [t0, a] = S[k - 1], [t1, b] = S[k], u = t <= t0 ? 0 : t >= t1 ? 1 : (t - t0) / (t1 - t0);
        for (let c = 0; c < 4; c++) img.data[o++] = Math.round((a[c] + (b[c] - a[c]) * u) * 255);
      }
      x.putImageData(img, 0, 0);
    }
    if (_gradCache.size > 128) _gradCache.delete(_gradCache.keys().next().value);
    _gradCache.set(key, cv);
    return cv;
  }
  // Matrix from canvas pixels to uv for the current transform m: [a, b, c, d, e, f]
  uv(m) {
    const det = m[0] * m[3] - m[1] * m[2] || 1e-12;
    const ia = m[3] / det, ib = -m[1] / det, ic = -m[2] / det, id = m[0] / det;
    const ie = -(ia * m[4] + ic * m[5]), jf = -(ib * m[4] + id * m[5]);
    const g = this.geo;
    if (this.kind === 'linear') {
      const dx = g[2] - g[0], dy = g[3] - g[1], k = 1023 / 1024 / (dx * dx + dy * dy);
      const X = dx * k, Y = dy * k;
      return [ia * X + ib * Y, 0, ic * X + id * Y, 0, (ie - g[0]) * X + (jf - g[1]) * Y + 0.5 / 1024, 0.5];
    }
    const k = 255 / 512 / g[2];
    return [ia * k, ib * k, ic * k, id * k, (ie - g[0]) * k + 0.5, (jf - g[1]) * k + 0.5];
  }
}

// Blend modes for premultiplied colors: [rgb src, rgb dst, alpha src, alpha dst]
const BLEND = {
  blend:    ['one', 'one-minus-src-alpha', 'one', 'one-minus-src-alpha'],
  add:      ['one', 'one', 'one', 'one-minus-src-alpha'],
  screen:   ['one', 'one-minus-src', 'one', 'one-minus-src-alpha'],
  multiply: ['dst', 'one-minus-src-alpha', 'one', 'one-minus-src-alpha'],
  erase:    ['zero', 'one-minus-src-alpha', 'zero', 'one-minus-src-alpha']
};

const _noLights = () => ({ ambient: [0, 0, 0], dirs: [], dirCols: [], pts: [], ptCols: [], ptCone: [], ptIn: [], sky: [0, 0, 0], ground: [0, 0, 0], shadow: null, on: false });
const _BLACK = [0, 0, 0];
let _svgId = 0;
const _n = (v) => String(Math.round(v * 1000) / 1000); // compact numbers for SVG
const _esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
const _now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// 2D ortho projection like a canvas: (0,0) top left, y pointing down
function ortho2D(w, h) {
  const m = new Float32Array(16);
  m[0] = 2 / w; m[5] = -2 / h; m[10] = 1; m[15] = 1;
  m[12] = -1; m[13] = 1;
  return m;
}

/* =========================================================================
 * COLOR: accepts gray | gray,a | r,g,b | r,g,b,a | '#hex' | '#hex',a | [array]
 * Values are 0-255. Parsed result: [r,g,b,a] in 0-1.
 * ========================================================================= */
const CSS_COLORS = {};
('aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 ' +
 'blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 ' +
 'chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b ' +
 'darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b ' +
 'darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f ' +
 'darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 ' +
 'deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 ' +
 'fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f ' +
 'grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa ' +
 'lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff ' +
 'lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a ' +
 'lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de ' +
 'lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa ' +
 'mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee ' +
 'mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa ' +
 'mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 ' +
 'orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee ' +
 'palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 ' +
 'purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 ' +
 'sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd ' +
 'slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 ' +
 'tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32 ' +
 'transparent 00000000').split(' ').forEach((v, i, l) => { if (i % 2) CSS_COLORS[l[i - 1]] = v; });

function _badColor(c) {
  let shown; try { shown = typeof c === 'string' ? '"' + c + '"' : Array.isArray(c) ? JSON.stringify(c) : String(c); } catch (_) { shown = typeof c; }
  return new GrafikaError('E_COLOR', 'invalid color: ' + shown,
    'Accepted formats: "#rrggbb", "#rgb", "#rrggbbaa", CSS names ("tomato"), "rgb(255 80 40 / 0.5)", "hsl(210, 80%, 50%)", numbers 0-255, or [r, g, b, a].');
}
const _strColorCache = new Map();
function parseColorString(src) { // -> [r, g, b, a] 0–255
  let hit = _strColorCache.get(src);
  if (hit) return hit;
  if (src.length > 64) throw _badColor(src.slice(0, 40) + '…'); // the regexes below only ever see short strings
  let s = src.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CSS_COLORS, s)) s = CSS_COLORS[s];
  const m = /^#?([0-9a-f]{3,8})$/.exec(s);
  if (m && m[1].length !== 5 && m[1].length !== 7) {
    let h = m[1];
    if (h.length <= 4) h = h.split('').map(ch => ch + ch).join('');
    const n = parseInt(h.slice(0, 6), 16);
    hit = [(n >> 16) & 255, (n >> 8) & 255, n & 255, h.length === 8 ? parseInt(h.slice(6), 16) : 255];
  } else {
    const f = /^(rgb|hsl)a?\(([^)]*)\)$/.exec(s);
    const p = f && f[2].trim().split(/[\s,\/]+/);
    if (!p || p.length < 3 || p.length > 4 || p.some(v => !/^[-+]?(\d+\.?\d*|\.\d+)(%|deg)?$/.test(v))) throw _badColor(src);
    const num = (v, full) => v.endsWith('%') ? parseFloat(v) / 100 * full : parseFloat(v);
    const a = p.length > 3 ? num(p[3], 1) * 255 : 255;
    if (f[1] === 'rgb') hit = [num(p[0], 255), num(p[1], 255), num(p[2], 255), a];
    else {
      const H = ((parseFloat(p[0]) % 360) + 360) % 360, S = Math.min(1, Math.max(0, parseFloat(p[1]) / 100)),
            L = Math.min(1, Math.max(0, parseFloat(p[2]) / 100)), k = S * Math.min(L, 1 - L);
      const ch = (n) => { const q = (n + H / 30) % 12; return 255 * (L - k * Math.max(-1, Math.min(q - 3, 9 - q, 1))); };
      hit = [ch(0), ch(8), ch(4), a];
    }
  }
  if (_strColorCache.size > 2000) _strColorCache.clear();
  _strColorCache.set(src, hit);
  return hit;
}
function parseColorArgs(args) {
  let r, g, b, a = 255;
  const c = args[0];
  if (args.length <= 2) {
    if (typeof c === 'string') [r, g, b, a] = parseColorString(c);
    else if (Array.isArray(c)) {
      if (c.length < 3) { r = g = b = c[0]; if (c.length > 1) a = c[1]; }
      else { r = c[0]; g = c[1]; b = c[2]; if (c.length > 3) a = c[3]; }
    } else r = g = b = c;
    if (args.length === 2) a = args[1];
  } else {
    r = args[0]; g = args[1]; b = args[2];
    if (args.length > 3) a = args[3];
  }
  if (!(Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) && Number.isFinite(a))) {
    throw _badColor(args.length === 1 ? c : Array.from(args));
  }
  const n = v => v <= 0 ? 0 : v >= 255 ? 1 : v / 255;
  return [n(r), n(g), n(b), n(a)];
}

/* =========================================================================
 * PERLIN NOISE (3D, classic): module level so Grafika.noise() can be used statically
 * ========================================================================= */
function _makePerm(rand) {
  const p = new Uint8Array(256), out = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  for (let i = 0; i < 512; i++) out[i] = p[i & 255];
  return out;
}
// Global table (static Grafika.noise and sketches that never called noiseSeed()).
let _perm = _makePerm(Math.random);
function _fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function _lerp(a, b, t) { return a + t * (b - a); }
function _grad(h, x, y, z) {
  const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}
function perlin(x, y = 0, z = 0, _p) {
  const _perm = _p || _permGlobal();
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = _fade(x), v = _fade(y), w = _fade(z);
  const A = _perm[X] + Y, AA = _perm[A] + Z, AB = _perm[A + 1] + Z,
        B = _perm[X + 1] + Y, BA = _perm[B] + Z, BB = _perm[B + 1] + Z;
  const res = _lerp(
    _lerp(
      _lerp(_grad(_perm[AA] & 15, x, y, z),     _grad(_perm[BA] & 15, x - 1, y, z), u),
      _lerp(_grad(_perm[AB] & 15, x, y - 1, z), _grad(_perm[BB] & 15, x - 1, y - 1, z), u), v),
    _lerp(
      _lerp(_grad(_perm[AA+1] & 15, x, y, z-1),     _grad(_perm[BA+1] & 15, x-1, y, z-1), u),
      _lerp(_grad(_perm[AB+1] & 15, x, y-1, z-1),   _grad(_perm[BB+1] & 15, x-1, y-1, z-1), u), v), w);
  return res * 0.5 + 0.5; // normalize to 0..1
}
function _permGlobal() { return _perm; }
function noiseSeedGlobal(seed) { _perm = _makePerm(mulberry32(seed)); }

/* Deterministic RNG (mulberry32) */
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* =========================================================================
 * GEOMETRI — generator mesh (positions, normals, uvs, indices)
 * ========================================================================= */
function makeGeometry(pos, nor, uv, idx) {
  return {
    positions: new Float32Array(pos),
    normals:   new Float32Array(nor),
    uvs:       new Float32Array(uv),
    // WebGL2 supports 32-bit indices; used when there are > 65535 vertices (e.g. detailed spheres)
    indices:   pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
    _gl: null
  };
}

// Geometry bounding box in local space: [x0, y0, z0, x1, y1, z1]
const _det3 = (m) => m[0]*(m[5]*m[10]-m[6]*m[9]) - m[4]*(m[1]*m[10]-m[2]*m[9]) + m[8]*(m[1]*m[6]-m[2]*m[5]);
function _bounds(g) {
  if (g._bounds) return g._bounds;
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], P = g.positions;
  for (let i = 0; i < P.length; i++) { const k = i % 3, v = P[i]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
  return (g._bounds = b);
}

// One or more parts { geom, matrix, mat }; GLB models have many parts, each with its own material.
class Mesh {
  constructor(geom, parts) {
    this.parts = parts || [{ geom, matrix: null, mat: null }];
    this.clips = []; // GLB model animations: [{ name, duration }]
    this.geom = this.parts[0].geom;
    this.triangles = this.parts.reduce((n, p) => n + p.geom.indices.length / 3, 0);
    this.vertices = this.parts.reduce((n, p) => n + p.geom.positions.length / 3, 0);
  }
  // Bounding box, useful for placing a model: { min: [x, y, z], max: [x, y, z] }
  get bounds() {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const { geom, matrix } of this.parts) {
      const b = _bounds(geom), m = matrix || M4.ident();
      for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) {
        const v = m[k] * b[i & 1 ? 3 : 0] + m[4 + k] * b[i & 2 ? 4 : 1] + m[8 + k] * b[i & 4 ? 5 : 2] + m[12 + k];
        if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v;
      }
    }
    return { min, max };
  }
}
function _makeMesh(d, size) {
  const bad = (m, h) => { throw new GrafikaError('E_MESH', m, h || 'Example: createMesh({ positions: [0,0,0, 50,0,0, 0,50,0], indices: [0,1,2] }).'); };
  const flat = (a, n) => a === undefined || a === null ? null : ArrayBuffer.isView(a) ? a : Array.isArray(a) ? (Array.isArray(a[0]) ? a.flat() : a) : bad(n + ' must be an array');
  if (!d || typeof d !== 'object') bad('createMesh() needs an object { positions, ... }');
  let P = flat(d.positions, 'positions'), N = flat(d.normals, 'normals'), U = flat(d.uvs, 'uvs'), I = flat(d.indices, 'indices'), C = flat(d.colors, 'colors'), U2 = flat(d.uvs2, 'uvs2');
  if (!P || !P.length || P.length % 3) bad('positions must hold a multiple of 3 numbers (x, y, z per vertex)');
  const n = P.length / 3;
  if (n > 5e6) bad('mesh is too large: ' + n + ' vertices (at most 5 million)', 'Simplify the model.');
  for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) bad('positions[' + i + '] is not a number: ' + P[i]);
  if (I) {
    if (!I.length || I.length % 3) bad('indices must be a multiple of 3 (three vertices per triangle)');
    for (let i = 0; i < I.length; i++) if (!(Number.isInteger(I[i]) && I[i] >= 0 && I[i] < n)) bad('indices[' + i + '] = ' + I[i] + ' is outside 0..' + (n - 1));
  } else {
    if (n % 3) bad('without indices, the vertex count must be a multiple of 3; got ' + n);
    I = Uint32Array.from({ length: n }, (_, i) => i);
  }
  if (N && N.length !== P.length) bad('normals must be as long as positions (' + P.length + '), got ' + N.length);
  if (U && U.length !== n * 2) bad('uvs needs 2 numbers per vertex (' + n * 2 + '), got ' + U.length);
  if (U2 && U2.length !== n * 2) bad('uvs2 needs 2 numbers per vertex (' + n * 2 + '), got ' + U2.length);
  if (C) { // 0-255, rgb or rgba per vertex
    const k = C.length / n;
    if (k !== 3 && k !== 4) bad('colors needs 3 or 4 numbers per vertex, got ' + C.length + ' for ' + n + ' vertex');
    C = Float32Array.from({ length: n * 4 }, (_, i) => i % 4 < k ? C[(i >> 2) * k + i % 4] / 255 : 1);
  }
  P = Float32Array.from(P);
  if (size > 0) { // center on the origin, longest side = size
    const b = _bounds({ positions: P }), k = size / (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) || 1);
    for (let i = 0; i < P.length; i++) P[i] = (P[i] - (b[i % 3] + b[i % 3 + 3]) / 2) * k;
  }
  if (!N) { // area-weighted average: smooth where vertices are shared, flat where they are not
    N = new Float32Array(P.length);
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b+1] - P[a+1], uz = P[b+2] - P[a+2], vx = P[c] - P[a], vy = P[c+1] - P[a+1], vz = P[c+2] - P[a+2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const q of [a, b, c]) { N[q] += x; N[q+1] += y; N[q+2] += z; }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i+1], N[i+2]); if (l) { N[i] /= l; N[i+1] /= l; N[i+2] /= l; } else N[i+1] = 1; }
  }
  const geom = makeGeometry(P, N, U || new Float32Array(n * 2), I);
  if (C) geom.colors = C;
  if (U2) geom.uvs2 = Float32Array.from(U2);
  if (!U) geom.noUV = true;
  return new Mesh(geom);
}
// Wavefront OBJ: v, vt, vn, f (any polygon, negative indices). Materials and groups are ignored.
function _parseOBJ(text) {
  const v = [], vt = [], vn = [], P = [], U = [], N = [], I = [], seen = new Map();
  for (const line of String(text).split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'vt') vt.push([+p[1], +(p[2] || 0)]);
    else if (p[0] === 'vn') vn.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'f') {
      const f = p.slice(1).map((k) => {
        if (seen.has(k)) return seen.get(k);
        const [a, b, c] = k.split('/').map(Number), at = (l, i) => i ? l[i > 0 ? i - 1 : l.length + i] : undefined, q = at(v, a);
        if (!q) throw new GrafikaError('E_MESH', 'broken OBJ file: a face uses vertex ' + k + ' which does not exist', 'Export the model again.');
        const id = P.length / 3, t = at(vt, b), m = at(vn, c);
        P.push(...q); U.push(t ? t[0] : 0, t ? 1 - t[1] : 0); if (m) N.push(...m);
        seen.set(k, id);
        return id;
      });
      for (let i = 1; i + 1 < f.length; i++) I.push(f[0], f[i], f[i + 1]);
    }
  }
  if (!I.length) throw new GrafikaError('E_MESH', 'no faces (f) in the OBJ file', 'Make sure the file is Wavefront OBJ text, not GLB/FBX/STL.');
  return { positions: P, uvs: U, normals: N.length === P.length ? N : undefined, indices: I };
}

// Sharp edges of a geometry (for wireframe): edges between two coplanar triangles are dropped.
function _edges(g) {
  const P = g.positions, I = g.indices, ids = new Map(), key = new Uint32Array(P.length / 3);
  for (let i = 0; i < key.length; i++) {
    const k = Math.round(P[i*3] * 1e4) + '_' + Math.round(P[i*3+1] * 1e4) + '_' + Math.round(P[i*3+2] * 1e4);
    if (!ids.has(k)) ids.set(k, i);
    key[i] = ids.get(k);
  }
  const E = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const v = [key[I[t]], key[I[t+1]], key[I[t+2]]], [a, b, c] = v.map(i => i * 3);
    const ux = P[b]-P[a], uy = P[b+1]-P[a+1], uz = P[b+2]-P[a+2], vx = P[c]-P[a], vy = P[c+1]-P[a+1], vz = P[c+2]-P[a+2];
    let n = [uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx]; const l = Math.hypot(...n);
    if (!l) continue;
    n = n.map(x => x / l);
    for (let k = 0; k < 3; k++) {
      const p = Math.min(v[k], v[(k+1)%3]), q = Math.max(v[k], v[(k+1)%3]), id = p + '_' + q, e = E.get(id);
      if (!e) E.set(id, { p, q, n, flat: false }); else if (Math.abs(e.n[0]*n[0] + e.n[1]*n[1] + e.n[2]*n[2]) > 0.9999) e.flat = true;
    }
  }
  const out = [];
  for (const e of E.values()) if (!e.flat) out.push(P[e.p*3], P[e.p*3+1], P[e.p*3+2], P[e.q*3], P[e.q*3+1], P[e.q*3+2]);
  return new Float32Array(out);
}

// Profile [r, y] revolved around the Y axis. Profile points go from bottom to top.
function _latheData(prof, seg, smooth = true) {
  const P = [], U = [], I = [], n = prof.length;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg - 0.5) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    prof.forEach(([r, y], j) => { P.push(s * r, y, c * r); U.push(i / seg, 1 - j / (n - 1)); });
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, b = a + n; I.push(a, b, a + 1, b, b + 1, a + 1); }
  // normals come from the profile, so the seam is invisible
  const nr = prof.map((_, j) => { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(n - 1, j + 1)], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
  const N = [];
  for (let i = 0; i <= seg; i++) { const a = (i / seg - 0.5) * Math.PI * 2; for (const [x, y] of nr) N.push(Math.sin(a) * x, y, Math.cos(a) * x); }
  return { positions: P, uvs: U, normals: N, indices: I };
}
// The tube follows the points; the frame is parallel transported so it does not twist.
function _tubeData(pts, r, seg, close) {
  const n = pts.length, P = [], N = [], U = [], I = [];
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], cr = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const nm = (a) => { const l = Math.hypot(...a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }, dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const T = pts.map((_, i) => nm(close ? sub(pts[(i+1)%n], pts[(i+n-1)%n]) : sub(pts[Math.min(n-1, i+1)], pts[Math.max(0, i-1)])));
  let u = nm(cr(T[0], Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const F = [];
  for (let i = 0; i < n; i++) { const d = dot(u, T[i]); u = nm([u[0]-T[i][0]*d, u[1]-T[i][1]*d, u[2]-T[i][2]*d]); F.push(u); }
  let twist = 0;
  if (close) { const d = dot(u, T[0]), e = nm([u[0]-T[0][0]*d, u[1]-T[0][1]*d, u[2]-T[0][2]*d]); twist = Math.atan2(dot(cr(F[0], e), T[0]), dot(F[0], e)); }
  const m = close ? n + 1 : n;
  for (let i = 0; i < m; i++) {
    const q = i % n, a = F[q], b = cr(T[q], a), off = close ? -twist * i / n + (i === n ? twist : 0) : 0;
    for (let j = 0; j <= seg; j++) {
      const w = j / seg * Math.PI * 2 + (i === n ? 0 : off), c = Math.cos(w), s = Math.sin(w), x = [0, 1, 2].map(k => a[k]*c + b[k]*s);
      P.push(pts[q][0]+x[0]*r, pts[q][1]+x[1]*r, pts[q][2]+x[2]*r); N.push(...x); U.push(i / (m - 1), j / seg);
    }
  }
  for (let i = 0; i + 1 < m; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  return { positions: P, normals: N, uvs: U, indices: I };
}
// A 2D shape (outer edge + holes) extruded along z, centered.
function _extrudeData(rings, depth) {
  const P = [], N = [], U = [], h = depth / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0 || 1, t = y1 - y0 || 1;
  _fillRings(rings, (...v) => { for (const z of [h, -h]) for (let i = 0; i < 6; i += 2) { P.push(v[i], v[i+1], z); N.push(0, 0, Math.sign(z)); U.push((v[i]-x0)/w, 1-(v[i+1]-y0)/t); } });
  rings.forEach((r, k) => {
    let A = 0; r.forEach((p, i) => { const q = r[(i+1)%r.length]; A += p[0]*q[1]-q[0]*p[1]; });
    const s = (A > 0 ? 1 : -1) * (k ? -1 : 1);
    r.forEach((p, i) => {
      const q = r[(i+1)%r.length], dx = q[0]-p[0], dy = q[1]-p[1], l = Math.hypot(dx, dy); if (!l) return;
      for (const [v, z, a, b] of [[p,h,0,0],[q,h,1,0],[q,-h,1,1],[p,h,0,0],[q,-h,1,1],[p,-h,0,1]]) { P.push(v[0], v[1], z); N.push(dy/l*s, -dx/l*s, 0); U.push(a, b); }
    });
  });
  return { positions: P, normals: N, uvs: U };
}
function _polyhedron(faces) {
  const g = (1 + Math.sqrt(5)) / 2, k = 1 / g;
  let V, F;
  if (faces === 4) { V = [[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]]; F = [[2,1,0],[0,3,2],[1,3,0],[2,3,1]]; }
  else if (faces === 8) { V = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]; F = [[0,2,4],[0,4,3],[0,3,5],[0,5,2],[1,2,5],[1,5,3],[1,3,4],[1,4,2]]; }
  else if (faces === 20) { V = [[-1,g,0],[1,g,0],[-1,-g,0],[1,-g,0],[0,-1,g],[0,1,g],[0,-1,-g],[0,1,-g],[g,0,-1],[g,0,1],[-g,0,-1],[-g,0,1]];
    F = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]]; }
  else { V = [[-1,-1,-1],[-1,-1,1],[-1,1,-1],[-1,1,1],[1,-1,-1],[1,-1,1],[1,1,-1],[1,1,1],[0,-k,-g],[0,-k,g],[0,k,-g],[0,k,g],[-k,-g,0],[-k,g,0],[k,-g,0],[k,g,0],[-g,0,-k],[g,0,-k],[-g,0,k],[g,0,k]];
    F = [[3,11,7,15,13],[7,19,17,6,15],[17,4,8,10,6],[8,0,16,2,10],[0,12,1,18,16],[6,10,2,13,15],[2,16,18,3,13],[18,1,9,11,3],[4,14,12,0,8],[11,9,5,19,7],[19,5,14,4,17],[1,12,14,5,9]]; }
  const P = [];
  for (const f of F) for (let i = 1; i + 1 < f.length; i++) for (const q of [f[0], f[i], f[i+1]]) { const v = V[q], l = Math.hypot(...v); P.push(v[0]/l, v[1]/l, v[2]/l); }
  return _makeMesh({ positions: P }).geom;
}

/* glTF 2.0 / GLB: geometry, node hierarchy, materials, skins, morph targets, and animation. */
/*
 * glTF model rig: node hierarchy, animations, skins, and morph targets.
 * Computed on the CPU: the result is ordinary geometry, so shadows, pick(), wireframe(), and the
 * scene report follow the same pose. Identical poses in one frame are computed (and drawn) once.
 */
function _trs(t, r, s) {
  const [x, y, z, w] = r;
  return new Float32Array([(1-2*(y*y+z*z))*s[0], 2*(x*y+z*w)*s[0], 2*(x*z-y*w)*s[0], 0, 2*(x*y-z*w)*s[1], (1-2*(x*x+z*z))*s[1], 2*(y*z+x*w)*s[1], 0, 2*(x*z+y*w)*s[2], 2*(y*z-x*w)*s[2], (1-2*(x*x+y*y))*s[2], 0, t[0], t[1], t[2], 1]);
}
function _unit(q) { const l = Math.hypot(...q); return l > 0 ? q.map(v => v / l) : [0, 0, 0, 1]; }
function _slerp(a, b, u) {
  let d = a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3], g = 1;
  if (d < 0) { d = -d; g = -1; }
  if (d > 0.9995) return _unit(a.map((v, i) => v + (g * b[i] - v) * u));
  const th = Math.acos(d), k = Math.sin(th), p = Math.sin((1 - u) * th) / k, q = g * Math.sin(u * th) / k;
  return a.map((v, i) => v * p + b[i] * q);
}
function _sample(c, t) { // channel value at time t (seconds)
  const { T, V, n, mode, rot } = c, cubic = mode === 'CUBICSPLINE', last = T.length - 1;
  const at = (k, part = 1) => { const o = (cubic ? k * 3 + part : k) * n; return Array.from(V.subarray(o, o + n)); };
  if (t <= T[0] || !last) return at(0);
  if (t >= T[last]) return at(last);
  let lo = 0, hi = last;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
  if (mode === 'STEP') return at(lo);
  const dt = T[hi] - T[lo], u = dt > 0 ? (t - T[lo]) / dt : 0, a = at(lo), b = at(hi);
  if (cubic) {
    const p = at(lo, 2), q = at(hi, 0), u2 = u * u, u3 = u2 * u;
    const r = a.map((v, i) => (2*u3 - 3*u2 + 1) * v + dt * (u3 - 2*u2 + u) * p[i] + (3*u2 - 2*u3) * b[i] + dt * (u3 - u2) * q[i]);
    return rot ? _unit(r) : r;
  }
  return rot ? _slerp(a, b, u) : a.map((v, i) => v + (b[i] - v) * u);
}
class Rig {
  constructor(nodes, order, prims, skins, clips) { Object.assign(this, { nodes, order, prims, skins, clips }); this.root = M4.ident(); }
  local(o) {
    const P = this.nodes.map(n => ({ t: n.t, r: n.r, s: n.s, w: n.w, m: n.m })), c = o && this.clips[o.clip];
    if (!c) return P;
    const t = o.loop === false ? Math.min(Math.max(o.time, 0), c.duration) : c.duration > 0 ? ((o.time % c.duration) + c.duration) % c.duration : 0;
    for (const ch of c.channels) { const p = P[ch.node]; p[ch.key] = _sample(ch, t); p.m = null; }
    return P;
  }
  // o: null (rest pose) or { clip, time, loop, blend: { clip, time, loop, amount }, morph }
  worlds(o) {
    const P = this.local(o), b = o && o.blend;
    if (b && b.amount > 0) {
      const mix = (x, y) => x && y ? x.map((v, k) => v + ((y[k] ?? v) - v) * b.amount) : x || y;
      this.local(b).forEach((q, i) => { const p = P[i]; if (p.m && q.m) return; p.m = null; p.t = mix(p.t, q.t); p.s = mix(p.s, q.s); p.r = _slerp(p.r, q.r, b.amount); p.w = mix(p.w, q.w); });
    }
    const W = [];
    for (const [i, up] of this.order) { const p = P[i], L = p.m || _trs(p.t, p.r, p.s); W[i] = M4.mul(up < 0 ? this.root : W[up], L); }
    return { W, w: P.map(p => (o && o.morph) || p.w) };
  }
  skinMats(k, W) {
    const S = this.skins[k], out = new Float32Array(S.joints.length * 16);
    S.joints.forEach((j, i) => out.set(M4.mul(W[j] || this.root, S.ibm.subarray(i * 16, i * 16 + 16)), i * 16));
    return out;
  }
  // One part -> { geom, matrix }. take(prim) returns a geometry container that may be written to.
  part(p, { W, w }, skins, take) {
    const M = W[p.node], wt = w[p.node], morph = p.targets && wt && wt.some(v => v);
    if (!p.skin && !p.targets) return { geom: p.geom, matrix: M, mat: p.mat, name: p.name };
    if (!p.skin && !morph) return { geom: p.geom, matrix: M, mat: p.mat, name: p.name };
    const g = take(p), src = p.geom;
    let P = src.positions, N = src.normals;
    if (morph) {
      g.positions.set(P); g.normals.set(N); P = g.positions; N = g.normals;
      p.targets.forEach((T, k) => {
        const a = wt[k] || 0; if (!a) return;
        if (T.P) for (let i = 0; i < P.length; i++) P[i] += T.P[i] * a;
        if (T.N) for (let i = 0; i < N.length; i++) N[i] += T.N[i] * a;
      });
    }
    if (p.skin) {
      const K = skins.get(p.skin - 1) || (skins.set(p.skin - 1, this.skinMats(p.skin - 1, W)), skins.get(p.skin - 1)), J = p.joints, V = p.weights, D = g.positions, E = g.normals, m = new Float32Array(12);
      for (let i = 0, n = P.length / 3; i < n; i++) {
        m.fill(0);
        for (let c = i * 4; c < i * 4 + 4; c++) {
          const a = V[c]; if (!a) continue;
          const o = J[c] * 16;
          for (let q = 0; q < 4; q++) { m[q*3] += K[o+q*4] * a; m[q*3+1] += K[o+q*4+1] * a; m[q*3+2] += K[o+q*4+2] * a; }
        }
        const k = i * 3, x = P[k], y = P[k+1], z = P[k+2], u = N[k], v = N[k+1], s = N[k+2];
        D[k] = m[0]*x + m[3]*y + m[6]*z + m[9]; D[k+1] = m[1]*x + m[4]*y + m[7]*z + m[10]; D[k+2] = m[2]*x + m[5]*y + m[8]*z + m[11];
        const a = m[0]*u + m[3]*v + m[6]*s, b = m[1]*u + m[4]*v + m[7]*s, c = m[2]*u + m[5]*v + m[8]*s, l = Math.hypot(a, b, c) || 1;
        E[k] = a / l; E[k+1] = b / l; E[k+2] = c / l;
      }
    }
    g._bounds = null; g._ver = (g._ver || 0) + 1;
    return { geom: g, matrix: p.skin ? null : M, mat: p.mat, name: p.name };
  }
  static wadah(p) { return Object.assign({}, p.geom, { positions: new Float32Array(p.geom.positions.length), normals: new Float32Array(p.geom.normals.length), _bounds: null, _ver: 0 }); }
  parts(o, take) { const w = this.worlds(o), k = new Map(); return this.prims.map(p => this.part(p, w, k, take)); }
}

async function _loadGLTF(buf, url, size) {
  try { return await _readGLTF(buf, url, size); }
  catch (e) { if (e instanceof GrafikaError) throw e; throw new GrafikaError('E_MESH', 'glTF: the file is broken: ' + String(e.message).slice(0, 120), 'Export the model again as uncompressed GLB.'); }
}
async function _readGLTF(buf, url, size) {
  const bad = (m, h) => { throw new GrafikaError('E_MESH', 'glTF: ' + m, h || 'Export the model again as uncompressed GLB.'); };
  let json, bin = null;
  const dv = new DataView(buf);
  if (buf.byteLength > 20 && dv.getUint32(0, true) === 0x46546C67) {
    for (let o = 12; o + 8 <= buf.byteLength;) {
      const n = dv.getUint32(o, true), type = dv.getUint32(o + 4, true);
      if (o + 8 + n > buf.byteLength) bad('file is truncated');
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 8, n)));
      else if (type === 0x004E4942 && !bin) bin = buf.slice(o + 8, o + 8 + n);
      o += 8 + n;
    }
  } else { try { json = JSON.parse(new TextDecoder().decode(buf)); } catch { bad('not a valid GLB or JSON'); } }
  if (!json || !json.meshes) bad('no meshes');
  const req = (json.extensionsRequired || []).filter(e => !['KHR_materials_unlit', 'KHR_mesh_quantization', 'KHR_texture_transform'].includes(e));
  if (req.length) bad('needs unsupported extensions: ' + req.join(', '), 'Export without Draco/Meshopt compression and without KTX2.');
  const grab = async (uri) => { const r = await fetch(/^data:/.test(uri) ? uri : new URL(uri, new URL(url, location.href)).href); if (!r.ok) bad('failed to load ' + uri.slice(0, 80)); return r.arrayBuffer(); };
  const bufs = [];
  for (const [i, b] of (json.buffers || []).entries()) bufs.push(b.uri ? await grab(b.uri) : i === 0 && bin ? bin : bad('buffer ' + i + ' does not exist'));
  const TYPES = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  let budget = 6e7;
  const acc = (i) => {
    const a = json.accessors && json.accessors[i]; if (!a) bad('accessor ' + i + ' does not exist');
    const [A, max] = TYPES[a.componentType] || bad('unknown component type'), n = SIZE[a.type] || bad('accessor type ' + a.type);
    if (!(Number.isInteger(a.count) && a.count > 0 && a.count <= 5e6)) bad('unreasonable vertex count: ' + a.count);
    if ((budget -= a.count * n) < 0) bad('model is too large', 'Simplify the model (at most about 60 million geometry numbers).');
    const out = new Float32Array(a.count * n);
    if (a.sparse) bad('sparse accessors are not supported yet', 'Export morph targets without the sparse option.');
    if (a.bufferView === undefined) return out;
    const v = json.bufferViews[a.bufferView] || bad('missing bufferView'), B = bufs[v.buffer], el = A.BYTES_PER_ELEMENT, st = v.byteStride || el * n, off = (v.byteOffset || 0) + (a.byteOffset || 0);
    if (!B || off + st * (a.count - 1) + el * n > B.byteLength) bad('accessor data is outside the buffer');
    const D = new DataView(B), get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType], k = a.normalized ? 1 / max : 1;
    const big = a.componentType === 5125 ? new Uint32Array(out.length) : out;
    for (let r = 0; r < a.count; r++) for (let c = 0; c < n; c++) big[r * n + c] = D[get](off + r * st + c * el, true) * k;
    return big;
  };
  const texs = new Map();
  // raw: data maps and opaque material colors are used as they are. Transparent ones must be premultiplied
  // while decoding, because WebGL ignores UNPACK_PREMULTIPLY_ALPHA for ImageBitmap.
  const tex = async (ref, raw = true) => {
    if (!ref) return null;
    const t = json.textures && json.textures[ref.index], im = t && json.images && json.images[t.source];
    if (!im) return null;
    const key = t.source + (raw ? 'r' : 'p');
    if (!texs.has(key)) {
      let blob;
      if (im.uri) blob = new Blob([await grab(im.uri)]);
      else { const v = json.bufferViews[im.bufferView]; blob = new Blob([new Uint8Array(bufs[v.buffer], v.byteOffset || 0, v.byteLength)], { type: im.mimeType }); }
      const element = await createImageBitmap(blob, { premultiplyAlpha: raw ? 'none' : 'premultiply', colorSpaceConversion: 'none' }).catch(() => bad('a texture image could not be read'));
      element.__gfxRaw = raw;
      texs.set(key, { element, ready: true });
    }
    return texs.get(key);
  };
  // One map: image + its own UV transform, UV channel, and sampler.
  const slot = async (ref, raw) => {
    const t = await tex(ref, raw); if (!t) return null;
    const x = (ref.extensions && ref.extensions.KHR_texture_transform) || {}, S = (json.samplers || [])[json.textures[ref.index].sampler] || {}, W = (v) => v === 33071 ? 'c' : v === 33648 ? 'm' : 'r';
    const v2 = (v, d) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? v : d, [sx, sy] = v2(x.scale, [1, 1]), [ox, oy] = v2(x.offset, [0, 0]), r = Number.isFinite(x.rotation) ? x.rotation : 0, c = Math.cos(r), n = Math.sin(r);
    return { el: t.element, uv: [c * sx, -n * sx, n * sy, c * sy, ox, oy], ch: (x.texCoord ?? ref.texCoord) === 1 ? 1 : 0, samp: W(S.wrapS) + W(S.wrapT) + (S.magFilter === 9728 ? S.minFilter === 9728 ? 'N' : 'n' : 'l') };
  };
  const srgb = (v) => Math.min(1, Math.max(0, v)) ** (1 / 2.2), mats = [];
  for (const m of json.materials || []) {
    const p = m.pbrMetallicRoughness || {}, c = p.baseColorFactor || [1, 1, 1, 1], X = m.extensions || {}, mr = await slot(p.metallicRoughnessTexture), es = X.KHR_materials_emissive_strength, ior = X.KHR_materials_ior && X.KHR_materials_ior.ior, tr = X.KHR_materials_transmission && X.KHR_materials_transmission.transmissionFactor;
    const slots = { color: await slot(p.baseColorTexture, m.alphaMode !== 'MASK' && m.alphaMode !== 'BLEND'), normal: await slot(m.normalTexture), rough: mr, metal: mr && { ...mr }, emis: await slot(m.emissiveTexture), ao: await slot(m.occlusionTexture) };
    for (const k in slots) if (!slots[k]) delete slots[k];
    mats.push({ color: [srgb(c[0]), srgb(c[1]), srgb(c[2]), m.alphaMode === 'BLEND' ? c[3] : 1], pbr: [p.roughnessFactor ?? 1, p.metallicFactor ?? 1], slots,
      num: { nrm: (m.normalTexture && m.normalTexture.scale) ?? 1, ao: (m.occlusionTexture && m.occlusionTexture.strength) ?? 1, cut: m.alphaMode === 'MASK' ? Math.max(1e-3, m.alphaCutoff ?? 0.5) : m.alphaMode === 'BLEND' ? 0 : -1, refr: tr > 0 ? Math.min(1, tr) : 0, ior: ior >= 1 ? ior : 1.5 },
      emis: m.emissiveFactor ? m.emissiveFactor.map(v => srgb(v) * Math.max(0, (es && es.emissiveStrength) ?? 1) ** (1 / 2.2)) : [0, 0, 0],
      two: !!m.doubleSided, flat: !!X.KHR_materials_unlit, name: m.name });
  }
  const geoms = new Map(), prims = [], order = [], num = (v, d) => Array.isArray(v) && v.length === d.length && v.every(Number.isFinite) ? v : d;
  const nodes = (json.nodes || []).map(n => ({ t: num(n.translation, [0, 0, 0]), r: num(n.rotation, [0, 0, 0, 1]), s: num(n.scale, [1, 1, 1]), m: n.matrix ? new Float32Array(num(n.matrix, Array.from(M4.ident()))) : null, w: n.weights || json.meshes[n.mesh]?.weights || null }));
  const primitive = (key, pr) => {
    if (geoms.has(key)) return geoms.get(key);
    const A = pr.attributes || {};
    if (A.POSITION === undefined) bad('mesh without POSITION');
    const get = (i) => i !== undefined ? acc(i) : null;
    const c = get(A.COLOR_0), P = acc(A.POSITION), n = P.length / 3, cn = c && c.length / n;
    const d = { positions: P, normals: get(A.NORMAL), uvs: get(A.TEXCOORD_0), uvs2: get(A.TEXCOORD_1), colors: c && Array.from(c, (v, i) => (cn === 4 && i % 4 === 3 ? v : srgb(v)) * 255), indices: get(pr.indices) };
    let joints = A.WEIGHTS_0 !== undefined ? get(A.JOINTS_0) : null, weights = joints && get(A.WEIGHTS_0);
    let targets = pr.targets && pr.targets.length ? pr.targets.slice(0, 256).map(t => ({ P: get(t.POSITION), N: get(t.NORMAL) })) : null;
    if ((joints && (joints.length !== n * 4 || weights.length !== n * 4)) || (targets && targets.some(t => (t.P && t.P.length !== n * 3) || (t.N && t.N.length !== n * 3)))) bad('skin/morph data has the wrong size');
    if (!d.normals && d.indices) { // spec: no NORMAL means a flat surface
      const I = d.indices, pick = (a, k) => a && Float32Array.from({ length: I.length * k }, (_, i) => a[I[(i / k) | 0] * k + i % k]);
      if (I.some(i => i >= n)) bad('indices exceed the vertex count');
      d.positions = pick(P, 3); d.uvs = pick(d.uvs, 2); d.uvs2 = pick(d.uvs2, 2); d.colors = pick(d.colors, cn); d.indices = null;
      joints = pick(joints, 4); weights = pick(weights, 4);
      targets = targets && targets.map(t => ({ P: pick(t.P, 3), N: pick(t.N, 3) }));
    }
    if (weights) for (let i = 0; i < weights.length; i += 4) { const q = weights[i] + weights[i+1] + weights[i+2] + weights[i+3]; if (q > 0) for (let k = 0; k < 4; k++) weights[i+k] /= q; else { weights[i] = 1; } }
    const r = { geom: _makeMesh(d).geom, joints, weights, targets, mat: mats[pr.material] || null };
    geoms.set(key, r);
    return r;
  };
  // The spec requires a tree: a node visited twice means a broken or malicious file (counts could multiply).
  const seen = new Set();
  const visit = (i, up, depth) => {
    const nd = json.nodes && json.nodes[i];
    if (!nd) return;
    if (seen.has(i)) bad('node ' + i + ' is used twice');
    if (seen.add(i).size > 50000 || depth > 512 || prims.length > 20000) bad('hierarchy is too large');
    order.push([i, up]);
    if (nd.mesh !== undefined) (json.meshes[nd.mesh]?.primitives || []).forEach((pr, k) => {
      if ((pr.mode ?? 4) !== 4) return;
      const q = primitive(nd.mesh + '/' + k, pr), S = json.skins && json.skins[nd.skin];
      if (S && q.joints && q.joints.some(j => j >= S.joints.length)) bad('joint number is outside the skeleton');
      prims.push({ ...q, node: i, name: nd.name, skin: S && q.joints ? nd.skin + 1 : 0 });
    });
    for (const c of nd.children || []) visit(c, i, depth + 1);
  };
  const scene = json.scenes && json.scenes[json.scene || 0];
  for (const i of scene ? scene.nodes || [] : [...nodes.keys()].filter(i => !json.nodes.some(n => (n.children || []).includes(i)))) visit(i, -1, 0);
  if (!prims.length) bad('no triangles that can be drawn');
  const skins = (json.skins || []).map(k => {
    if (!Array.isArray(k.joints) || !k.joints.length || k.joints.length > 4096 || k.joints.some(j => !nodes[j])) bad('invalid skeleton');
    let ibm = k.inverseBindMatrices !== undefined ? acc(k.inverseBindMatrices) : null;
    if (!ibm) { ibm = new Float32Array(k.joints.length * 16); for (let i = 0; i < k.joints.length; i++) ibm.set(M4.ident(), i * 16); }
    if (ibm.length < k.joints.length * 16) bad('missing skeleton matrices');
    return { joints: k.joints, ibm };
  });
  const KEY = { translation: ['t', 3], rotation: ['r', 4], scale: ['s', 3], weights: ['w', 0] };
  const clips = (json.animations || []).map((a, i) => {
    let duration = 0;
    const channels = [];
    for (const c of a.channels || []) {
      const q = a.samplers && a.samplers[c.sampler], node = c.target && c.target.node, [key, n0] = KEY[c.target && c.target.path] || [];
      if (!q || !key || !nodes[node]) continue; // extension targets (e.g. KHR_animation_pointer) are skipped
      const T = acc(q.input), V = acc(q.output), mode = q.interpolation || 'LINEAR', mul = mode === 'CUBICSPLINE' ? 3 : 1, n = n0 || V.length / T.length / mul;
      if (!Number.isInteger(n) || !n || V.length < T.length * n * mul || !T.every(Number.isFinite) || !V.every(Number.isFinite)) bad('animation data "' + (a.name || i) + '" is broken');
      duration = Math.max(duration, T[T.length - 1]);
      channels.push({ node, key, T, V, n, mode, rot: key === 'r' });
    }
    return { name: String(a.name || 'clip' + i).slice(0, 80), duration, channels };
  });
  const rig = new Rig(nodes, order, prims, skins, clips), rest = () => rig.parts(null, Rig.wadah);
  let m = new Mesh(null, rest());
  if (size > 0) {
    const { min, max } = m.bounds, k = size / (Math.max(max[0]-min[0], max[1]-min[1], max[2]-min[2]) || 1);
    rig.root = M4.mul(M4.scaling(k, k, k), M4.translation(-(min[0]+max[0])/2, -(min[1]+max[1])/2, -(min[2]+max[2])/2));
    m = new Mesh(null, rest());
  }
  if (clips.length || prims.some(p => p.targets)) m._rig = rig;
  m.clips = clips.map(c => ({ name: c.name, duration: c.duration }));
  return m;
}

/* =========================================================================
 * HDR PANORAMAS: Radiance .hdr (RGBE) and OpenEXR .exr (uncompressed, RLE, ZIPS, ZIP, PIZ)
 * Files are untrusted: every size is bounded before memory is allocated, and reads outside
 * the buffer become errors, never endless loops.
 * The reader sends one row at a time to `sink(y, rgb)`, so an 8K panorama is never held whole.
 * ========================================================================= */
const HDR_MAX = 65504; // largest 16-bit float
const _hdrBad = (m, h) => { throw new GrafikaError('E_HDR_LOAD', m, h || 'Use a .hdr (Radiance) or .exr file holding a 2:1 panorama.'); };
function _hdrSize(w, h) {
  if (!(Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && w <= 32768 && h <= 16384)) _hdrBad('unreasonable HDR size: ' + w + 'x' + h);
  if (w * h > 2 ** 26) _hdrBad('panorama ' + w + 'x' + h + ' is too large', 'Use an 8K version or smaller; reflections rarely need more than 2K.');
}
async function _readHDR(buf, start) { // start(w, h) returns the sink
  const b = new Uint8Array(buf);
  try {
    if (b.length > 12 && new DataView(buf).getUint32(0, true) === 20000630) return await _readEXR(buf, start);
    if (b[0] === 0x23 && b[1] === 0x3F) return _readRGBE(b, start);
  } catch (e) { if (e instanceof GrafikaError) throw e; _hdrBad('broken HDR file: ' + e.message); }
  _hdrBad('not a recognized .hdr or .exr file');
}
function _readRGBE(b, start) {
  let p = 0, w = 0, h = 0, flip = false;
  const line = () => { let s = ''; while (p < b.length && b[p] !== 10) { if (s.length > 1024) _hdrBad('broken .hdr header'); s += String.fromCharCode(b[p++]); } p++; return s; };
  for (let n = 0; ; n++) {
    if (n > 200 || p >= b.length) _hdrBad('broken .hdr header');
    const s = line(), m = /^([-+])Y\s+(\d+)\s+\+X\s+(\d+)\s*$/.exec(s);
    if (/^FORMAT=/.test(s) && !/32-bit_rle_rgbe/.test(s)) _hdrBad('color format "' + s.slice(7, 40) + '" is not supported', 'Save it again as RGBE.');
    if (m) { flip = m[1] === '+'; h = +m[2]; w = +m[3]; break; }
    if (/^[-+][XY]\s+\d+/.test(s)) _hdrBad('this .hdr orientation is not supported: ' + s.slice(0, 40));
  }
  _hdrSize(w, h);
  const sink = start(w, h), row = new Uint8Array(w * 4), out = new Float32Array(w * 3), E = new Float64Array(256);
  for (let i = 1; i < 256; i++) E[i] = 2 ** (i - 136);
  for (let y = 0; y < h; y++) {
    if (p + 4 > b.length) _hdrBad('.hdr file is truncated at row ' + y);
    if (w >= 8 && w < 32768 && b[p] === 2 && b[p + 1] === 2 && (b[p + 2] << 8 | b[p + 3]) === w) { // RLE per component
      p += 4;
      for (let c = 0; c < 4; c++) for (let x = 0; x < w;) {
        if (p >= b.length) _hdrBad('.hdr file is truncated at row ' + y);
        let n = b[p++];
        if (n > 128) { n -= 128; if (x + n > w) _hdrBad('broken .hdr data'); const v = b[p++]; while (n--) row[x++ * 4 + c] = v; }
        else { if (!n || x + n > w || p + n > b.length) _hdrBad('broken .hdr data'); while (n--) row[x++ * 4 + c] = b[p++]; }
      }
    } else for (let x = 0, sh = 0; x < w;) { // flat, or old RLE (pixel 1,1,1,n = repeat)
      if (p + 4 > b.length) _hdrBad('.hdr file is truncated at row ' + y);
      const r = b[p++], g = b[p++], q = b[p++], e = b[p++], o = x * 4;
      if (r === 1 && g === 1 && q === 1 && x > 0) { let n = e * 2 ** sh; if (x + n > w) _hdrBad('broken .hdr data'); while (n-- > 0) { row.copyWithin(x * 4, o - 4, o); x++; } sh += 8; if (sh > 24) _hdrBad('broken .hdr data'); }
      else { row[o] = r; row[o + 1] = g; row[o + 2] = q; row[o + 3] = e; x++; sh = 0; }
    }
    for (let x = 0; x < w; x++) { const f = E[row[x * 4 + 3]]; out[x * 3] = row[x * 4] * f; out[x * 3 + 1] = row[x * 4 + 1] * f; out[x * 3 + 2] = row[x * 4 + 2] * f; }
    sink(flip ? h - 1 - y : y, out);
  }
}

const _halfToFloat = (() => { let T = null; return () => { if (T) return T; T = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const s = i & 32768 ? -1 : 1, e = (i >> 10) & 31, m = i & 1023; T[i] = e === 31 ? (m ? 0 : s * HDR_MAX) : e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024); } return T; }; })();
async function _inflate(src, size) { // never produces more than `size`
  const r = new Blob([src]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), out = new Uint8Array(size); let at = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; if (at + value.length > size) { r.cancel(); _hdrBad('broken .exr data'); } out.set(value, at); at += value.length; }
  if (at !== size) _hdrBad('broken .exr data');
  return out;
}
function _unpredict(d) { // undo the predictor + byte interleaving (RLE and ZIP)
  for (let i = 1; i < d.length; i++) d[i] = d[i - 1] + d[i] - 128;
  const out = new Uint8Array(d.length), half = (d.length + 1) >> 1;
  for (let i = 0, a = 0, b = half; i < d.length;) { out[i++] = d[a++]; if (i < d.length) out[i++] = d[b++]; }
  return out;
}
function _unrle(s, size) {
  const out = new Uint8Array(size); let o = 0;
  for (let i = 0; i < s.length;) {
    let n = s[i++] << 24 >> 24;
    if (n < 0) { n = -n; if (o + n > size || i + n > s.length) _hdrBad('broken .exr data'); out.set(s.subarray(i, i + n), o); i += n; o += n; }
    else { n++; if (o + n > size || i >= s.length) _hdrBad('broken .exr data'); out.fill(s[i++], o, o + n); o += n; }
  }
  if (o !== size) _hdrBad('broken .exr data');
  return out;
}
// PIZ: table of used values + Huffman + 2D Haar wavelet. sizes: 16-bit words per pixel for each channel.
function _unpiz(src, w, h, sizes) {
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength), total = w * h * sizes.reduce((a, b) => a + b, 0), lo = dv.getUint16(0, true), hi = dv.getUint16(2, true);
  let p = 4; const map = new Uint8Array(8192);
  if (lo > 8191 || hi > 8191) _hdrBad('broken .exr data');
  if (lo <= hi) { if (p + hi - lo + 1 > src.length) _hdrBad('broken .exr data'); map.set(src.subarray(p, p + hi - lo + 1), lo); p += hi - lo + 1; }
  const lut = new Uint16Array(65536); let k = 0; for (let i = 0; i < 65536; i++) if (!i || map[i >> 3] & (1 << (i & 7))) lut[k++] = i;
  const len = dv.getInt32(p, true); p += 4; if (len < 0 || p + len > src.length) _hdrBad('broken .exr data');
  const T = _unhuf(src.subarray(p, p + len), total);
  let at = 0;
  for (const s of sizes) { for (let j = 0; j < s; j++) _unwave(T, at + j, w, s, h, w * s, k - 1); at += w * h * s; }
  for (let i = 0; i < total; i++) T[i] = lut[T[i]];
  return T;
}
function _unhuf(s, count) {
  const out = new Uint16Array(count); if (!s.length) return out;
  const dv = new DataView(s.buffer, s.byteOffset, s.byteLength), im = dv.getUint32(0, true), iM = dv.getUint32(4, true), nBits = dv.getUint32(12, true);
  if (im > 65536 || iM > 65536 || im > iM) _hdrBad('broken .exr data');
  let p = 20, acc = 0, have = 0;
  const bits = (n) => { while (have < n) { if (p >= s.length) _hdrBad('broken .exr data'); acc = (acc << 8 | s[p++]) >>> 0; have += 8; } have -= n; const v = (acc >>> have) & ((1 << n) - 1); acc &= (1 << have) - 1; return v; };
  const L = new Uint8Array(65537), cnt = new Float64Array(60);
  for (let i = im; i <= iM; i++) { const l = bits(6); if (l === 63) { const z = bits(8) + 6; if (i + z > iM + 1) _hdrBad('broken .exr data'); i += z - 1; } else if (l >= 59) { const z = l - 57; if (i + z > iM + 1) _hdrBad('broken .exr data'); i += z - 1; } else { L[i] = l; cnt[l]++; } }
  cnt[0] = 0;
  // Canonical codes: the longest length starts at 0. first[l] = smallest code of length l.
  const first = new Float64Array(60), next = new Float64Array(60); let c = 0, longest = 0;
  for (let l = 58; l > 0; l--) { const n = Math.floor((c + cnt[l]) / 2); first[l] = next[l] = c; c = n; if (cnt[l] && !longest) longest = l; }
  if (longest > 48) _hdrBad('broken .exr data');
  const by = Array.from({ length: longest + 1 }, () => []), F = 12, fast = new Int32Array(1 << F).fill(-1);
  for (let i = im; i <= iM; i++) { const l = L[i]; if (!l) continue; const code = next[l]++; by[l].push(i); if (l <= F && code < 2 ** l) { const a = code << (F - l); fast.fill(i << 5 | l, a, a + (1 << (F - l))); } }
  let q = p * 8, o = 0; const end = q + nBits; if (end > s.length * 8) _hdrBad('broken .exr data'); // leftover table bits are rounded up to a byte
  const peek = (at) => { const i = at >> 3; return (((s[i] << 16 | (s[i + 1] || 0) << 8 | (s[i + 2] || 0)) >>> (24 - F - (at & 7))) & ((1 << F) - 1)); };
  while (o < count) {
    if (q >= end) _hdrBad('.exr data is truncated');
    let sym, f = fast[peek(q)];
    if (f >= 0) { q += f & 31; sym = f >>> 5; }
    else {
      let v = 0, l = 0; sym = -1;
      while (l < longest && q < end) { v = v * 2 + ((s[q >> 3] >> (7 - (q & 7))) & 1); q++; l++; if (cnt[l] && v >= first[l] && v - first[l] < cnt[l]) { sym = by[l][v - first[l]]; break; } }
      if (sym < 0) _hdrBad('broken .exr data');
    }
    if (sym === iM) { // repeat the last value
      if (q + 8 > end || !o) _hdrBad('broken .exr data');
      const i = q >> 3, n = ((s[i] << 8 | (s[i + 1] || 0)) >> (8 - (q & 7))) & 255; q += 8; if (o + n > count) _hdrBad('broken .exr data'); out.fill(out[o - 1], o, o + n); o += n;
    } else out[o++] = sym;
  }
  return out;
}
function _unwave(T, j, nx, ox, ny, oy, mx) {
  const w14 = mx < 16384; let A = 0, B = 0;
  const dec = w14 ? (l, h) => { const ls = l << 16 >> 16, hs = h << 16 >> 16, a = ls + (hs & 1) + (hs >> 1); A = a & 65535; B = (a - hs) & 65535; } : (l, h) => { B = (l - (h >> 1)) & 65535; A = (h + B - 32768) & 65535; };
  let p = 1; while (p <= Math.min(nx, ny)) p <<= 1; p >>= 1; let p2 = p; p >>= 1;
  for (; p >= 1; p2 = p, p >>= 1) {
    const ey = j + oy * (ny - p2), oy1 = oy * p, oy2 = oy * p2, ox1 = ox * p, ox2 = ox * p2; let py = j;
    for (; py <= ey; py += oy2) {
      const ex = py + ox * (nx - p2); let px = py;
      for (; px <= ex; px += ox2) {
        const p01 = px + ox1, p10 = px + oy1, p11 = p10 + ox1;
        dec(T[px], T[p10]); const a = A, c = B; dec(T[p01], T[p11]); const b = A, d = B;
        dec(a, b); T[px] = A; T[p01] = B; dec(c, d); T[p10] = A; T[p11] = B;
      }
      if (nx & p) { const p10 = px + oy1; dec(T[px], T[p10]); T[px] = A; T[p10] = B; }
    }
    if (ny & p) { const ex = py + ox * (nx - p2); for (let px = py; px <= ex; px += ox2) { const p01 = px + ox1; dec(T[px], T[p01]); T[px] = A; T[p01] = B; } }
  }
}
async function _readEXR(buf, start) {
  const dv = new DataView(buf), b = new Uint8Array(buf), flags = dv.getUint32(4, true) >>> 8;
  if (flags & 0x1A) _hdrBad('.exr ' + (flags & 2 ? 'tiled' : 'multi-part/deep') + ' is not supported', 'Save it again as a single-part scanline EXR, or as .hdr.');
  let p = 8; const str = () => { let s = ''; while (dv.getUint8(p)) { s += String.fromCharCode(b[p++]); if (s.length > 255) _hdrBad('broken .exr header'); } p++; return s; };
  let ch = null, comp = -1, win = null;
  for (let n = 0; ; n++) {
    if (n > 1000) _hdrBad('broken .exr header');
    const name = str(); if (!name) break; str(); const size = dv.getInt32(p, true); p += 4; const at = p; if (size < 0 || at + size > b.length) _hdrBad('broken .exr header');
    if (name === 'compression') comp = b[at];
    else if (name === 'dataWindow') win = [0, 4, 8, 12].map(i => dv.getInt32(at + i, true));
    else if (name === 'channels') { ch = []; while (dv.getUint8(p)) { if (ch.length > 64) _hdrBad('too many .exr channels'); const c = str(), t = dv.getInt32(p, true); if (dv.getInt32(p + 8, true) !== 1 || dv.getInt32(p + 12, true) !== 1 || t < 0 || t > 2) _hdrBad('the .exr channel "' + c.slice(0, 20) + '" uses subsampling or a type that is not supported'); ch.push({ n: c, t }); p += 16; } }
    p = at + size;
  }
  if (!ch || !ch.length || !win) _hdrBad('incomplete .exr header');
  const names = ['uncompressed', 'RLE', 'ZIPS', 'ZIP', 'PIZ', 'PXR24', 'B44', 'B44A', 'DWAA', 'DWAB'];
  if (!(comp >= 0 && comp <= 4)) _hdrBad('the .exr compression ' + (names[comp] || comp) + ' is not supported', 'Save it again with ZIP or PIZ compression, or use a .hdr version.');
  const w = win[2] - win[0] + 1, h = win[3] - win[1] + 1; _hdrSize(w, h);
  const find = (s) => ch.findIndex(c => c.n === s) >= 0 ? ch.findIndex(c => c.n === s) : ch.findIndex(c => c.n.endsWith('.' + s)), Y = find('Y'), pick = ['R', 'G', 'B'].map(s => { const i = find(s); return i >= 0 ? i : Y; });
  if (pick.some(i => i < 0)) _hdrBad('this .exr has no R, G, B channels', 'Channels found: ' + ch.map(c => c.n).join(', ').slice(0, 100) + '.');
  const lines = [1, 1, 1, 16, 32][comp], blocks = Math.ceil(h / lines), el = ch.map(c => c.t === 1 ? 1 : 2), stride = el.reduce((a, c) => a + c, 0) * w * 2, H = _halfToFloat(), out = new Float32Array(w * 3), sink = start(w, h);
  if (p + blocks * 8 > b.length) _hdrBad('.exr file is truncated');
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer), u16 = new Uint16Array(f32.buffer), fix = (v) => v > 0 ? Math.min(v, HDR_MAX) : 0; // NaN and negatives -> 0
  for (let k = 0; k < blocks; k++) {
    const at = dv.getUint32(p + k * 8, true) + dv.getUint32(p + k * 8 + 4, true) * 2 ** 32; if (at + 8 > b.length) _hdrBad('.exr file is truncated');
    const y0 = dv.getInt32(at, true) - win[1], size = dv.getInt32(at + 4, true), n = Math.min(lines, h - y0); if (y0 < 0 || y0 >= h || size < 0 || at + 8 + size > b.length) _hdrBad('broken .exr data');
    const src = b.subarray(at + 8, at + 8 + size), raw = stride * n; let D, planar = false; // D: 16-bit; planar = by channel, not by row
    if (comp === 0 || size === raw) { if (size !== raw) _hdrBad('broken .exr data'); D = new Uint16Array(src.slice().buffer); }
    else if (comp === 4) { D = _unpiz(src, w, n, el); planar = true; }
    else D = new Uint16Array(_unpredict(comp === 1 ? _unrle(src, raw) : await _inflate(src, raw)).buffer);
    const off = []; let a = 0; for (const e of el) { off.push(a); a += e * w; }
    for (let y = 0; y < n; y++) {
      for (let c = 0; c < 3; c++) {
        const i = pick[c], t = ch[i].t; let o = planar ? off[i] * n + y * el[i] * w : y * stride / 2 + off[i];
        if (t === 1) for (let x = 0; x < w; x++) out[x * 3 + c] = fix(H[D[o++]]);
        else for (let x = 0; x < w; x++) { u16[0] = D[o++]; u16[1] = D[o++]; out[x * 3 + c] = fix(t === 2 ? f32[0] : u32[0]); }
      }
      sink(y0 + y, out);
    }
  }
}

/* Ready-to-use panorama: level 0 is sharp, level k is filtered with the GGX reflection lobe for
 * roughness (k/M)^2, plus nine spherical harmonic coefficients for ambient light. */
class HDRImage {
  constructor(width, height, levels, sh) { this.width = width; this.height = height; this.ready = true; this._levels = levels; this._sh = sh; this._el = null; }
  get element() { // ordinary version (clamped to 0..1) for texture() and image()
    if (this._el) return this._el;
    if (!this._levels || typeof document === 'undefined') return (this._el = { width: this.width, height: this.height });
    const { w, h, half } = this._levels[0], T = _halfToFloat(), c = this._el = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), I = x.createImageData(w, h); for (let i = 0; i < I.data.length; i++) I.data[i] = i % 4 === 3 ? 255 : Math.min(1, T[half[i]]) ** (1 / 2.2) * 255;
    x.putImageData(I, 0, 0); return c;
  }
}
function _toHalf(rgb) {
  const n = rgb.length / 3, out = new Uint16Array(n * 4), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 0, o = 0; i < rgb.length; i += 3) {
    for (let c = 0; c < 3; c++) { f[0] = Math.min(rgb[i + c], HDR_MAX); const b = u[0], e = (b >>> 23) - 112; out[o++] = e <= 0 ? Math.round(f[0] * 16777216) : Math.min(31743, (e << 10) + ((b & 0x7FFFFF) + 0x1000 >> 13)); }
    out[o++] = 15360;
  }
  return out;
}
async function _makeHDR(buf, size) {
  let W = 0, H = 0, w = 0, h = 0, sum = null, cnt = null, keep = null;
  await _readHDR(buf, (a, b) => {
    w = a; h = b; W = Math.min(size, Math.max(64, 2 ** Math.floor(Math.log2(w)))); H = W / 2;
    if (w >= W && h >= H) { // shrink while reading
      sum = new Float32Array(W * H * 3); cnt = new Uint32Array(H); const X = Uint32Array.from({ length: w }, (_, x) => Math.min(W - 1, Math.floor(x * W / w)) * 3), nx = new Uint32Array(W); for (const x of X) nx[x / 3]++;
      keep = nx; return (y, r) => { const Y = Math.min(H - 1, Math.floor(y * H / h)), o = Y * W * 3; cnt[Y]++; for (let x = 0, i = 0; x < w; x++, i += 3) { const q = o + X[x]; sum[q] += r[i]; sum[q + 1] += r[i + 1]; sum[q + 2] += r[i + 2]; } };
    }
    const D = new Float32Array(w * h * 3); keep = D; return (y, r) => D.set(r, y * w * 3);
  });
  let D;
  if (sum) { D = sum; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = 1 / (cnt[y] * keep[x] || 1); D[i++] *= k; D[i++] *= k; D[i++] *= k; } }
  else { D = new Float32Array(W * H * 3); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = (Math.floor((y + 0.5) * h / H) * w + Math.floor((x + 0.5) * w / W)) * 3; D[i++] = keep[q]; D[i++] = keep[q + 1]; D[i++] = keep[q + 2]; } }
  const M = Math.max(1, Math.log2(W) - 5), B = [{ w: W, h: H, d: D }];
  for (let k = 1; B[k - 1].h > 1; k++) { // plain averages; also the source for filtering
    const a = B[k - 1], q = { w: a.w >> 1, h: a.h >> 1, d: new Float32Array((a.w >> 1) * (a.h >> 1) * 3) };
    for (let y = 0, o = 0; y < q.h; y++) { const s0 = Math.sin((y * 2 + 0.5) / a.h * Math.PI), s1 = Math.sin((y * 2 + 1.5) / a.h * Math.PI), u = s0 / (s0 + s1) / 2, v = 0.5 - u; // rows near the poles cover less area
      for (let x = 0; x < q.w; x++) { const i = (y * 2 * a.w + x * 2) * 3, j = i + a.w * 3; for (let c = 0; c < 3; c++) q.d[o++] = (a.d[i + c] + a.d[i + 3 + c]) * u + (a.d[j + c] + a.d[j + 3 + c]) * v; } }
    B.push(q);
  }
  const L = [];
  for (let k = 0; k <= M; k++) {
    const q = B[k], r = (k / M) ** 2; let d = q.d;
    if (k && r * r > 2 * Math.PI / q.w) { d = _prefilter(B, q, r); await new Promise(f => setTimeout(f, 0)); } // let the page breathe
    L.push({ w: q.w, h: q.h, half: _toHalf(d) });
  }
  return new HDRImage(w, h, L, _shOf(B.find(q => q.w <= 256)));
}
function _prefilter(B, q, rough) {
  const N = q.w >= 512 ? 48 : 128, a = rough * rough, S = [], out = new Float32Array(q.w * q.h * 3), W = B[0].w;
  for (let i = 0; i < N; i++) { // GGX importance samples, with N = V = R
    let b = i, v = 0; for (let f = 0.5; b; f /= 2, b >>= 1) if (b & 1) v += f;
    const u = (i + 0.5) / N, c = Math.sqrt((1 - v) / (1 + (a * a - 1) * v)), s = Math.sqrt(1 - c * c), ph = 2 * Math.PI * u, z = 2 * c * c - 1; if (z <= 0) continue;
    const den = c * c * (a * a - 1) + 1, pdf = a * a / (Math.PI * den * den) / 4, lod = Math.max(0, 0.5 * Math.log2(1 / (N * pdf) / (4 * Math.PI / (W * W / 2))) + 1);
    S.push([2 * c * s * Math.cos(ph), 2 * c * s * Math.sin(ph), z, B[Math.min(B.length - 1, Math.round(lod))]]);
  }
  for (let y = 0, o = 0; y < q.h; y++) {
    const th = (y + 0.5) / q.h * Math.PI, ny = Math.cos(th), sr = Math.sin(th);
    for (let x = 0; x < q.w; x++) {
      const ph = ((x + 0.5) / q.w - 0.5) * 2 * Math.PI, sp = Math.sin(ph), cp = Math.cos(ph), nx = sr * sp, nz = -sr * cp; // tangents: along the latitude, then the longitude
      let R = 0, G = 0, U = 0, wt = 0;
      for (let i = 0; i < S.length; i++) {
        const s = S[i], l = s[3], dx = cp * s[0] + ny * sp * s[1] + nx * s[2], dy = -sr * s[1] + ny * s[2], dz = sp * s[0] - ny * cp * s[1] + nz * s[2];
        const fx = (Math.atan2(dx, -dz) / (2 * Math.PI) + 0.5) * l.w - 0.5, fy = Math.acos(dy > 1 ? 1 : dy < -1 ? -1 : dy) / Math.PI * l.h - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
        const xa = (x0 + l.w) % l.w, xb = (x0 + 1) % l.w, ya = y0 < 0 ? 0 : y0, yb = y0 + 1 >= l.h ? l.h - 1 : y0 + 1, p = (ya * l.w + xa) * 3, p1 = (ya * l.w + xb) * 3, p2 = (yb * l.w + xa) * 3, p3 = (yb * l.w + xb) * 3, d = l.d, w0 = (1 - ax) * (1 - ay) * s[2], w1 = ax * (1 - ay) * s[2], w2 = (1 - ax) * ay * s[2], w3 = ax * ay * s[2];
        R += d[p] * w0 + d[p1] * w1 + d[p2] * w2 + d[p3] * w3; G += d[p + 1] * w0 + d[p1 + 1] * w1 + d[p2 + 1] * w2 + d[p3 + 1] * w3; U += d[p + 2] * w0 + d[p1 + 2] * w1 + d[p2 + 2] * w2 + d[p3 + 2] * w3; wt += s[2];
      }
      out[o++] = R / wt; out[o++] = G / wt; out[o++] = U / wt;
    }
  }
  return out;
}
// Ready-to-use coefficients: the shader just sums c[i] * basis(N). The result is irradiance / pi.
function _shOf({ w, h, d }) {
  const C = new Float32Array(27), K = [0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274]; let tot = 0;
  for (let y = 0, i = 0; y < h; y++) {
    const th = (y + 0.5) / h * Math.PI, s = Math.sin(th), Y = Math.cos(th);
    for (let x = 0; x < w; x++, i += 3) { const ph = ((x + 0.5) / w - 0.5) * 2 * Math.PI, X = s * Math.sin(ph), Z = -s * Math.cos(ph), b = [1, Y, Z, X, X * Y, Y * Z, 3 * Z * Z - 1, X * Z, X * X - Y * Y]; tot += s; for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) C[k * 3 + c] += d[i + c] * b[k] * s; }
  }
  for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) C[k * 3 + c] *= K[k] * K[k] * 4 * Math.PI / tot * (k ? k < 4 ? 2 / 3 : 1 / 4 : 1);
  return C;
}

// Built-in environments (equirectangular maps) so metal and glass have reflections without any file.
const ENV_PRESETS = {
  studio: { grad: [[0, '#c9ced6'], [0.45, '#8b919b'], [0.55, '#4a4d55'], [1, '#26272c']], lamp: [[0.16, 0.16, 0.13, 0.2, '#ffffff'], [0.56, 0.12, 0.2, 0.14, '#ffffff'], [0.83, 0.24, 0.05, 0.28, '#dfe9ff']] },
  sunset: { grad: [[0, '#27345f'], [0.35, '#8a5a7a'], [0.48, '#ffb27a'], [0.505, '#ffd9a0'], [0.52, '#5a4038'], [1, '#1d1614']], sun: [0.62, 0.455, 0.05, '#fff6d8'] },
  day: { grad: [[0, '#3d7fc9'], [0.42, '#a9d2f0'], [0.5, '#e8f3f7'], [0.52, '#8a8d74'], [1, '#4b4a3c']], sun: [0.35, 0.2, 0.035, '#ffffff'] },
  night: { grad: [[0, '#05070f'], [0.45, '#141d38'], [0.5, '#2b3a5c'], [0.52, '#0b0d14'], [1, '#040508']], sun: [0.7, 0.25, 0.02, '#e8eeff'] }
};
const _envCache = new Map();
function _envPreset(name) {
  if (_envCache.has(name)) return _envCache.get(name);
  if (typeof document === 'undefined') return { width: 1024, height: 512 };
  const c = document.createElement('canvas'), W = c.width = 1024, H = c.height = 512, x = c.getContext('2d'), q = ENV_PRESETS[name];
  const S = q.grad.map(([t, col]) => [t, parseColorArgs([col])]), img = x.createImageData(W, H);
  for (let j = 0, o = 0; j < H; j++) {
    const t = j / (H - 1); let k = 1; while (k < S.length - 1 && t > S[k][0]) k++;
    const u = Math.min(1, Math.max(0, (t - S[k-1][0]) / (S[k][0] - S[k-1][0]))), r = [0, 1, 2].map(i => Math.round((S[k-1][1][i] + (S[k][1][i] - S[k-1][1][i]) * u) * 255));
    for (let i = 0; i < W; i++) { img.data[o++] = r[0]; img.data[o++] = r[1]; img.data[o++] = r[2]; img.data[o++] = 255; }
  }
  x.putImageData(img, 0, 0);
  for (const [u, v, w, h, col] of q.lamp || []) { x.fillStyle = col; x.fillRect((u - w / 2) * W, (v - h / 2) * H, w * W, h * H); }
  if (q.sun) { const [u, v, r, col] = q.sun, g = x.createRadialGradient(u * W, v * H, 0, u * W, v * H, r * W); g.addColorStop(0, col); g.addColorStop(0.3, col); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  _envCache.set(name, c);
  return c;
}

const BOX_FACES = [
  [[0,0, 1], [ 1,0,0], [0,1, 0]],
  [[0,0,-1], [-1,0,0], [0,1, 0]],
  [[ 1,0,0], [0,0,-1], [0,1, 0]],
  [[-1,0,0], [0,0, 1], [0,1, 0]],
  [[0, 1,0], [ 1,0,0], [0,0,-1]],
  [[0,-1,0], [ 1,0,0], [0,0, 1]]
];
function boxGeometry() { // unit cube (side = 1), centered on the origin
  const pos = [], nor = [], uv = [], idx = [];
  let vi = 0;
  for (const [N, U, V] of BOX_FACES) {
    const corners = [[-0.5,-0.5],[0.5,-0.5],[0.5,0.5],[-0.5,0.5]];
    for (const [su, sv] of corners) {
      pos.push(N[0]*0.5 + U[0]*su + V[0]*sv,
               N[1]*0.5 + U[1]*su + V[1]*sv,
               N[2]*0.5 + U[2]*su + V[2]*sv);
      nor.push(N[0], N[1], N[2]);
      uv.push(su + 0.5, 0.5 - sv); // v=0 at the top edge of a face -> upright image
    }
    idx.push(vi, vi+1, vi+2, vi, vi+2, vi+3);
    vi += 4;
  }
  return makeGeometry(pos, nor, uv, idx);
}

function sphereGeometry(seg = 24, rings = 16) { // unit sphere (radius = 1)
  const pos = [], nor = [], uv = [], idx = [];
  for (let y = 0; y <= rings; y++) {
    const v = y / rings, phi = v * Math.PI;
    for (let x = 0; x <= seg; x++) {
      const u = x / seg, th = (u - 0.5) * Math.PI * 2; // u = 0.5 faces +z and grows to the right
      const sx = Math.sin(phi) * Math.sin(th),
            sy = Math.cos(phi),
            sz = Math.sin(phi) * Math.cos(th);
      pos.push(sx, sy, sz);
      nor.push(sx, sy, sz);
      uv.push(u, v);
    }
  }
  for (let y = 0; y < rings; y++) {
    for (let x = 0; x < seg; x++) {
      const a = y * (seg + 1) + x, b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return makeGeometry(pos, nor, uv, idx);
}

// Flat plane: by default it receives shadows but does not cast them.
function flatGeometry(...a) { const g = makeGeometry(...a); g.flat = true; return g; }
// Gridded surfaces for displacement: planes and box faces get detail x detail cells.
function gridGeometry(faces, nx, ny) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [N, U, V, k] of faces) {
    const o = pos.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const a = i / nx - 0.5, b = 0.5 - j / ny;
      pos.push(N[0]*k + U[0]*a + V[0]*b, N[1]*k + U[1]*a + V[1]*b, N[2]*k + U[2]*a + V[2]*b); nor.push(...N); uv.push(i / nx, j / ny);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  }
  return makeGeometry(pos, nor, uv, idx);
}
// A subset of another geometry's triangles (one box face, a cylinder cap) for per-face textures.
const _subGeom = (g, from, to) => ({ ...g, indices: g.indices.slice(from, to), _bounds: null });
function planeGeometry() { // unit square in the XY plane, facing +Z
  return flatGeometry(
    [-0.5,-0.5,0,  0.5,-0.5,0,  0.5,0.5,0,  -0.5,0.5,0],
    [0,0,1, 0,0,1, 0,0,1, 0,0,1],
    [0,1, 1,1, 1,0, 0,0],
    [0,1,2, 0,2,3]
  );
}

// Unit cylinder/cone: radius 1 at the bottom, `top` at the top, height 1, Y axis, capped.
function cylinderGeometry(top, seg = 24) {
  const pos = [], nor = [], uv = [], idx = [], slope = 1 - top, L = Math.hypot(1, slope);
  for (let j = 0; j <= 1; j++) for (let i = 0; i <= seg; i++) {
    const a = (i / seg - 0.5) * Math.PI * 2, c = Math.sin(a), s = Math.cos(a), r = j ? top : 1;
    pos.push(c * r, j - 0.5, s * r); nor.push(c / L, slope / L, s / L); uv.push(i / seg, 1 - j);
  }
  for (let i = 0; i < seg; i++) { const a = i, b = i + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const [y, r, n] of [[-0.5, 1, -1], [0.5, top, 1]]) {
    if (!r) continue;
    const o = pos.length / 3;
    pos.push(0, y, 0); nor.push(0, n, 0); uv.push(0.5, 0.5);
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(c * r, y, s * r); nor.push(0, n, 0); uv.push(0.5 + c / 2, 0.5 + s / 2 * n); // bottom cap as seen from below
      if (i < seg) { if (n > 0) idx.push(o, o + i + 2, o + i + 1); else idx.push(o, o + i + 1, o + i + 2); }
    }
  }
  return makeGeometry(pos, nor, uv, idx);
}

function torusGeometry(R, t, radial = 32, tubular = 18) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= tubular; j++) {
    const v = j / tubular * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v);
    for (let i = 0; i <= radial; i++) {
      const u = i / radial * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
      pos.push((R + t * cv) * cu, (R + t * cv) * su, t * sv);
      nor.push(cv * cu, cv * su, sv);
      uv.push(i / radial, j / tubular);
    }
  }
  for (let j = 0; j < tubular; j++) {
    for (let i = 0; i < radial; i++) {
      const a = j * (radial + 1) + i, b = a + radial + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return makeGeometry(pos, nor, uv, idx);
}

/* =========================================================================
 * SHADER — GLSL ES 3.0 (WebGL2)
 * ========================================================================= */
const VS_2D = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec4 aCol;
uniform mat4 uProj;
out vec4 vCol;
void main() { vCol = aCol; gl_Position = uProj * vec4(aPos, 0.0, 1.0); }`;

const FS_2D = `#version 300 es
precision highp float;
in vec4 vCol; out vec4 o;
void main() { o = vec4(vCol.rgb * vCol.a, vCol.a); } // premultiplied`;

const VS_TEX = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec2 aUV;
layout(location=2) in vec4 aTint;
uniform mat4 uProj;
out vec2 vUV; out vec4 vTint;
void main() { vUV = aUV; vTint = aTint; gl_Position = uProj * vec4(aPos, 0.0, 1.0); }`;

const FS_TEX = `#version 300 es
precision highp float;
in vec2 vUV; in vec4 vTint; out vec4 o;
uniform sampler2D uTex;
// textures are uploaded premultiplied; the tint is converted to premultiplied
void main() { o = texture(uTex, vUV) * vec4(vTint.rgb * vTint.a, vTint.a); }`;

// Shared by objects and the sky.
const GLSL_COMMON = `
uniform int uTone; uniform float uExpo;
uniform float uHdr; uniform vec3 uSH[9]; // HDR panorama: values are already linear
uniform sampler2D uEnv; uniform vec4 uEnvI; // present?, intensity, max lod, rotation
vec3 lin(vec3 c) { return uTone > 0 ? pow(max(c, 0.0), vec3(2.2)) : c; }
vec3 tone(vec3 c) {
  if (uTone == 0) return c;
  c *= uExpo;
  if (uTone == 2) return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c *= 0.8;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); // ACES (Narkowicz)
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
vec3 raw(vec3 c) { return uTone > 0 ? c : pow(c, vec3(1.0 / 2.2)); } // linear -> working space
vec3 env(vec3 d, float lod) {
  d = normalize(d);
  vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + 0.5 + uEnvI.w, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265);
  vec3 c = textureLod(uEnv, uv, lod).rgb;
  return (uHdr > 0.0 ? raw(c) : lin(c)) * uEnvI.y;
}
// Ambient light from the environment. HDR uses spherical harmonics: even a tiny sun counts correctly.
vec3 envD(vec3 n) {
  if (uHdr == 0.0) return env(n, uEnvI.z - 1.5);
  float a = uEnvI.w * 6.2831853, c = cos(a), s = sin(a); n = vec3(n.x * c - n.z * s, n.y, n.z * c + n.x * s);
  vec3 e = uSH[0] + uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x + uSH[4] * n.x * n.y + uSH[5] * n.y * n.z + uSH[6] * (3.0 * n.z * n.z - 1.0) + uSH[7] * n.x * n.z + uSH[8] * (n.x * n.x - n.y * n.y);
  return raw(max(e, 0.0)) * uEnvI.y;
}`;

/* =========================================================================
 * 3D SHADERS: generated for each combination of texture maps (variant)
 * Only the maps in use are compiled, so plain objects stay cheap and the texture count per
 * shader stays within GPU limits. Every map has its own transform, wrapping, and UV channel.
 * GLSL (WebGL2) and WGSL (WebGPU) are written side by side: change both, test/visual.mjs compares them.
 * ========================================================================= */
const TEX_SLOTS = ['color', 'normal', 'rough', 'metal', 'emis', 'ao', 'light', 'alpha', 'bump', 'disp', 'spec', 'matcap', 'toon'];
const _variants = new Map();
/* key: "color,rough|projection|flags"; flags: 2 = second UV channel, r = refraction */
function _variant(key) {
  let K = _variants.get(key); if (K) return K;
  const [names, proj, flags] = key.split('|'), list = names ? names.split(',') : [];
  K = { key, list, n: list.length, proj: proj === 'uv' ? '' : proj, uv2: flags.includes('2'), refr: flags.includes('r'), has: (s) => list.includes(s), at: (s) => list.indexOf(s) };
  K.obj = K.proj === 'box' || K.proj === 'cylinder' || K.proj === 'sphere'; // projection computed per pixel
  _variants.set(key, K); return K;
}

/* ---------------------------- GLSL ---------------------------- */
const _glslMaps = (K) => `
${K.list.map(s => `uniform highp sampler2D t_${s};`).join('\n')}
uniform highp vec4 uUV[${2 * K.n + 2}]; // per map: 2x2 matrix, then offset + UV channel; last: common transform
uniform highp vec4 uMp[3]; // normal strength, bump height, displacement height & base | AO, light, alpha cutoff, refraction | 1/ior, projection size
vec2 uvT(int k, vec2 uv) { vec4 A = uUV[2 * k], B = uUV[2 * k + 1]; return vec2(A.x * uv.x + A.z * uv.y + B.x, A.y * uv.x + A.w * uv.y + B.y); }
${K.proj === 'box' ? `vec2 gX, gY, gZ; vec3 gW;
void boxUV(vec3 p, vec3 n) { // three projections, weighted by surface direction
  vec3 q = p / uMp[2].y; gX = vec2(n.x < 0.0 ? q.z : -q.z, -q.y) + 0.5; gY = vec2(q.x, n.y < 0.0 ? -q.z : q.z) + 0.5; gZ = vec2(n.z < 0.0 ? -q.x : q.x, -q.y) + 0.5;
  gW = pow(abs(n), vec3(6.0)); gW /= gW.x + gW.y + gW.z;
}` : ''}`;
function _vs3(K, sh, depth) {
  const mv = sh && sh.displace, D = K.has('disp'), loc = depth ? '' : 'layout(location=3) in vec4 aVCol;\nlayout(location=8) in vec4 iColor;\nlayout(location=9) in vec4 iMat;    // kilau, kuat kilau, roughness, metalness (-1 = Blinn-Phong)';
  const k = K.at('disp'), T = (uv) => `textureLod(t_disp, uvT(${k}, ${uv}), 0.0).r`;
  return `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec2 aUV;
layout(location=4) in mat4 iModel;  // per object (4-7)
${loc}
${K.uv2 ? 'layout(location=10) in vec2 aUV2; out vec2 vUV2;' : ''}
${depth ? 'uniform mat4 uM;' : 'uniform mat4 uView, uProj;\nout vec3 vN; out vec3 vPos; out vec4 vCol; out vec4 vMat;'}
out vec2 vUV; ${K.obj ? 'out vec3 vObj; out vec3 vON;' : ''}
uniform highp vec3 uBMin, uBSize;
${_glslMaps(K)}
${mv ? sh.helpers + (sh.surface ? 'void surface(inout Surface s);\n' : '') + _shaderBody(sh, true) + DISPLACE_GLSL : ''}
void main() {
  vec3 pos = aPos; vUV = aUV; ${K.uv2 ? 'vUV2 = aUV2;' : ''}
  ${K.proj || D ? 'vec3 sc = max(vec3(length(iModel[0].xyz), length(iModel[1].xyz), length(iModel[2].xyz)), 1e-6), on = normalize(aNorm / sc);' : ''}
  ${K.proj ? `vec3 ob = (aPos - uBMin - uBSize * 0.5) * sc, bs = max(uBSize, 1e-6); float ps = uMp[2].y;
  vUV = ps > 0.0 ? vec2(ob.x, -ob.y) / ps + 0.5 : vec2((aPos.x - uBMin.x) / bs.x, 1.0 - (aPos.y - uBMin.y) / bs.y);` : ''}
  ${K.obj ? 'vObj = ob; vON = on;' : ''}
  ${D ? `${K.proj === 'box' ? 'boxUV(ob, on); float h = ' + T('gX') + ' * gW.x + ' + T('gY') + ' * gW.y + ' + T('gZ') + ' * gW.z;' : K.proj === 'cylinder' ? 'float h = ' + T('vec2(atan(ob.x, ob.z) / 6.2831853 + 0.5, vUV.y)') + ';' : K.proj === 'sphere' ? 'float h = ' + T('vec2(atan(ob.x, ob.z) / 6.2831853 + 0.5, acos(clamp(ob.y / max(length(ob), 1e-6), -1.0, 1.0)) / 3.14159265)') + ';' : K.uv2 ? `float h = ${T(`uUV[${2 * k + 1}].z > 0.5 ? aUV2 : vUV`)};` : 'float h = ' + T('vUV') + ';'}
  pos += on * (h * uMp[0].z + uMp[0].w) / sc;` : ''}
  ${mv ? `vec3 wn; vec4 wp = gfx_move(iModel, pos, aNorm, aUV, wn);${depth ? '' : ' vN = normalize(wn);'}` : `vec4 wp = iModel * vec4(pos, 1.0);${depth ? '' : `
  vec3 a = iModel[0].xyz, b = iModel[1].xyz, c = iModel[2].xyz; // cofactor matrix = inverse transpose without division
  vN = cross(b, c) * aNorm.x + cross(c, a) * aNorm.y + cross(a, b) * aNorm.z;
  float l = length(vN); vN = l > 0.0 ? vN / l : aNorm;`}`}
  ${depth ? 'gl_Position = uM * wp;' : 'vPos = wp.xyz; vCol = iColor * aVCol; vMat = iMat;\n  gl_Position = uProj * uView * wp;'}
}`;
}
// Map lookups in the fragment stage. gUV: base coordinates after projection.
const _glslRead = (K) => `
in vec2 vUV; ${K.uv2 ? 'in vec2 vUV2;' : ''} ${K.obj ? 'in vec3 vObj; in vec3 vON;' : ''}
vec2 gUV;
void baseUV() {
  gUV = vUV;
  ${K.proj === 'cylinder' || K.proj === 'sphere' ? `float u = atan(vObj.x, vObj.z) / 6.2831853 + 0.5, w = fract(u + 0.5) - 0.5; // two versions so the back seam shows no line
  gUV.x = fwidth(u) <= fwidth(w) + 1e-5 ? u : w;` : ''}
  ${K.proj === 'sphere' ? 'gUV.y = acos(clamp(vObj.y / max(length(vObj), 1e-6), -1.0, 1.0)) / 3.14159265;' : ''}
  ${K.proj === 'box' ? 'boxUV(vObj, normalize(vON)); gUV = gW.x > max(gW.y, gW.z) ? gX : gW.y > gW.z ? gY : gZ;' : ''}
}
vec2 uvK(int k) { return uvT(k, ${K.uv2 ? 'uUV[2 * k + 1].z > 0.5 ? vUV2 : gUV' : 'gUV'}); }
vec4 smp(sampler2D t, int k) { return ${K.proj === 'box' ? 'texture(t, uvT(k, gX)) * gW.x + texture(t, uvT(k, gY)) * gW.y + texture(t, uvT(k, gZ)) * gW.z' : 'texture(t, uvK(k))'}; }`;
const _glslAlpha = (K) => `
  ${K.has('color') ? `{ vec4 t = smp(t_color, ${K.at('color')}); base *= uMp[1].z < 0.0 ? vec4(t.rgb, 1.0) : vec4(t.a > 0.0 ? t.rgb / t.a : vec3(0.0), t.a); }` : ''}
  ${K.has('alpha') ? `base.a *= smp(t_alpha, ${K.at('alpha')}).g;` : ''}`;
function _fs3(K, sh) {
  const surf = sh && sh.surface, tx = (s, ch) => `smp(t_${s}, ${K.at(s)}).${ch}`, two = (f, s) => K.proj === 'box' ? `normalize(${f}(N, t_${s}, uvT(${K.at(s)}, gX), H) * gW.x + ${f}(N, t_${s}, uvT(${K.at(s)}, gY), H) * gW.y + ${f}(N, t_${s}, uvT(${K.at(s)}, gZ), H) * gW.z)`.replace(/H/g, s === 'normal' ? 'uMp[0].x' : s === 'bump' ? 'uMp[0].y' : 'uMp[0].z') : `${f}(N, t_${s}, uvK(${K.at(s)}), ${s === 'normal' ? 'uMp[0].x' : s === 'bump' ? 'uMp[0].y' : 'uMp[0].z'})`;
  const relief = K.has('bump') ? 'bump' : K.has('disp') && !K.has('normal') ? 'disp' : null; // displacement without a normal map: normals are derived from the same map
  const own = ['lin', 'raw', 'tone', 'env', 'envD', 'bump', 'height', 'pcf', 'lift', 'shade', 'shadeCube', 'smp', 'uvT', 'uvK', 'baseUV', 'boxUV']; // users are free to use these names
  return `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
precision highp sampler2DArrayShadow;
in vec3 vN; in vec3 vPos; in vec4 vCol; in vec4 vMat; // not "flat", although constant per object: flat makes Direct3D add a geometry shader
uniform vec3 uEmis;
uniform bool uLit; uniform mat4 uView;
uniform vec3 uAmbient, uSky, uGround;
uniform int uNDir;   uniform vec3 uDirDir[4]; uniform vec3 uDirCol[4];
uniform int uNPoint; uniform vec3 uPtPos[8];  uniform vec3 uPtCol[8];
uniform vec4 uPtCone[8]; uniform float uPtIn[8]; // spot lights: direction + outer cos, inner cos
uniform float uShadow; uniform float uSoft;
uniform int uDirSh; uniform float uPtSh[8];      // map layer: -1 no shadow, 0..3 ordinary map, 9 = six faces
uniform sampler2DArrayShadow uSMap; uniform mat4 uSMat[4]; uniform vec2 uSTex[4]; // 1/size, world texel (spot: per unit of distance)
uniform sampler2DArrayShadow uPMap; uniform mat4 uPMat[6]; uniform vec2 uPTex;
uniform vec4 uFog; uniform float uFogFar;        // color + near distance; far <= 0 = off
uniform vec4 uEye; // w = 1: ortho(), all view rays are parallel
out vec4 fragColor;
${GLSL_COMMON}${_glslMaps(K)}${_glslRead(K)}
// Tangent frame from screen derivatives: normal maps without a tangent attribute.
vec3 bump(vec3 N, sampler2D m, vec2 uv, float k0) {
  vec3 p1 = dFdx(vPos), p2 = dFdy(vPos); vec2 u1 = dFdx(uv), u2 = dFdy(uv);
  vec3 a = cross(p2, N), b = cross(N, p1);
  vec3 T = a * u1.x + b * u2.x, B = a * u1.y + b * u2.y;
  float k = max(dot(T, T), dot(B, B));
  vec3 t = texture(m, uv).xyz * 2.0 - 1.0;
  if (k <= 0.0) return N;
  k = inversesqrt(k); t.xy *= k0;
  return normalize(T * k * t.x - B * k * t.y + N * t.z); // green = up in the image (OpenGL convention)
}
// Normal from a height map (Mikkelsen): height difference between screen pixels.
vec3 height(vec3 N, sampler2D m, vec2 uv, float k) {
  vec3 p1 = dFdx(vPos), p2 = dFdy(vPos), a = cross(p2, N), b = cross(N, p1);
  float h = texture(m, uv).r, hx = texture(m, uv + dFdx(uv)).r - h, hy = texture(m, uv + dFdy(uv)).r - h, d = dot(p1, a);
  vec3 g = sign(d) * k * (hx * a + hy * b), r = abs(d) * N - g;
  return dot(r, r) > 0.0 ? normalize(r) : N;
}
float pcf(sampler2DArrayShadow m, vec4 h, float layer, float texel) {
  if (h.w <= 0.0) return 1.0;
  vec3 q = h.xyz / h.w;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0)))) return 1.0;
  q.z = clamp(q.z, 0.0, 1.0);
  float sum = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++)
    sum += textureGrad(m, vec4(q.xy + vec2(x, y) * texel * uSoft, layer, q.z), vec2(0.0), vec2(0.0)); // explicit level: implicit derivatives keep Direct3D from skipping unused branches
  return 1.0 - uShadow * (1.0 - sum / 25.0);
}
// Normal offset proportional to filter width and light slope: no shadow acne.
float lift(vec3 N, vec3 L) { float c = clamp(dot(N, L), 0.0, 1.0); return 0.7 + (1.5 + 2.8 * uSoft) * sqrt(1.0 - c * c); }
float shade(int i, vec3 N, vec3 L, float dist) {
  float grow = (dist > 0.0 ? dist : 1.0) * lift(N, L);
  return pcf(uSMap, uSMat[i] * vec4(vPos + N * uSTex[i].y * grow, 1.0), float(i), uSTex[i].x);
}
float shadeCube(vec3 N, vec3 L, float dist) {
  vec3 p = vPos + N * uPTex.y * dist * lift(N, L), d = -L * dist, a = abs(d);
  int f = a.x >= a.y && a.x >= a.z ? (d.x > 0.0 ? 0 : 1) : a.y >= a.z ? (d.y > 0.0 ? 2 : 3) : (d.z > 0.0 ? 4 : 5);
  return pcf(uPMap, uPMat[f] * vec4(p, 1.0), float(f), uPTex.x);
}
${surf ? sh.helpers + own.map(k => '#define ' + k + ' usr_' + k + '\n').join('') + _shaderBody(sh) + own.map(k => '#undef ' + k + '\n').join('') : ''}
void main() {
  baseUV();
  vec4 base = vCol;${_glslAlpha(K)}
  float cut = uMp[1].z;
  if (cut < 0.0) base.a = vCol.a; else if (base.a < max(cut, 0.004)) discard; // transparent parts do not hide objects behind them
  if (cut > 0.0) base.a = 1.0;
  vec3 V = uEye.w > 0.5 ? vec3(uView[0][2], uView[1][2], uView[2][2]) : normalize(uEye.xyz - vPos), emt = ${K.has('emis') ? tx('emis', 'rgb') : 'vec3(1.0)'}, nIn = normalize(vN);
  float rough0 = vMat.z${K.has('rough') ? ' * ' + tx('rough', 'g') : ''}, metal0 = max(vMat.w, 0.0)${K.has('metal') ? ' * ' + tx('metal', 'b') : ''}, spk = ${K.has('spec') ? tx('spec', 'r') : '1.0'};
  ${surf ? `Surface s = Surface(base.rgb, base.a, vMat.w > -0.5 ? rough0 : 0.6, metal0, uEmis * emt, nIn, vPos, V, uvT(${K.n}, gUV));
  surface(s); base = clamp(vec4(s.color, s.alpha), 0.0, 1.0);
  if (base.a < 0.004) discard;
  vec3 em = lin(max(s.emission, 0.0)); nIn = normalize(s.normal); rough0 = s.roughness; metal0 = clamp(s.metalness, 0.0, 1.0);` : 'vec3 em = lin(uEmis) * lin(emt);'}
  vec3 alb = lin(base.rgb), col;
  if (!uLit${K.has('matcap') ? ' && false' : ''}) col = alb + em;
  else {
    vec3 N = nIn;
    vec3 Ng = cross(dFdx(vPos), dFdy(vPos));
    if (dot(Ng, V) < 0.0) Ng = -Ng;
    if (dot(N, Ng) < 0.0) N = -N;
    vec3 Ns = N;
    ${K.has('normal') ? 'if (uMp[0].x > 0.0) N = ' + two('bump', 'normal') + ';' : ''}
    ${relief ? 'N = ' + two('height', relief) + ';' : ''}
    ${K.has('matcap') ? `vec3 vn = mat3(uView) * N, vv = mat3(uView) * V, mx = normalize(vec3(vv.z, 0.0, -vv.x)), my = cross(vv, mx);
    vec2 mu = vec2(dot(mx, vn), dot(my, vn)) * 0.495 + 0.5;
    col = alb * lin(texture(t_matcap, vec2(mu.x, 1.0 - mu.y)).rgb) + em;` : `bool pbr = vMat.w > -0.5;
    float rough = clamp(rough0, 0.045, 1.0), metal = metal0, a2 = rough * rough * rough * rough;
    vec3 F0 = mix(vec3(0.04 * spk), alb, metal);
    float nv = max(dot(N, V), 1e-4);
    vec3 dif = vec3(0.0), spc = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      vec3 L, C; float att = 1.0;
      if (i < 4) {
        if (i >= uNDir) continue;
        L = -uDirDir[i]; C = lin(uDirCol[i]);
        if (i == 0 && uDirSh >= 0 && dot(Ns, L) > 0.0) att = shade(uDirSh, Ns, L, 0.0);
      } else {
        int k = i - 4;
        if (k >= uNPoint) break;
        vec3 Ld = uPtPos[k] - vPos;
        float dist = max(length(Ld), 1e-4);
        L = Ld / dist;
        att = 1.0 / (1.0 + dist * dist * 1e-6);
        if (uPtCone[k].w > -1.5) att *= smoothstep(uPtCone[k].w, uPtIn[k], dot(-L, uPtCone[k].xyz));
        if (att > 0.0 && uPtSh[k] >= 0.0 && dot(Ns, L) > 0.0) att *= uPtSh[k] > 8.0 ? shadeCube(Ns, L, dist) : shade(int(uPtSh[k]), Ns, L, dist);
        C = lin(uPtCol[k]);
      }
      ${K.has('toon') ? 'dif += C * att * textureLod(t_toon, vec2(dot(N, L) * 0.5 + 0.5, 0.5), 0.0).rgb; // toon ramp replaces smooth shading' : `float d = max(dot(N, L), 0.0);
      if (d <= 0.0) continue;
      vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.0);
      if (pbr) { // GGX + Smith + Schlick
        float q = nh * nh * (a2 - 1.0) + 1.0, k = rough + 1.0; k = k * k / 8.0;
        vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
        float vis = 0.25 / ((d * (1.0 - k) + k) * (nv * (1.0 - k) + k));
        dif += C * d * att * (1.0 - F) * (1.0 - metal);
        spc += C * d * att * F * (a2 / (q * q)) * vis;
      } else {
        dif += C * d * att;
        if (vMat.y > 0.0) dif += C * vMat.y * spk * att * pow(nh, vMat.x);
      }`}
    }
    // ambient: ambient light + sky/ground + environment map + light map
    vec3 amb = lin(uAmbient) + mix(lin(uGround), lin(uSky), N.y * 0.5 + 0.5);
    if (uEnvI.x > 0.0) amb += envD(N);
    ${K.has('light') ? 'amb += lin(' + tx('light', 'rgb') + ') * uMp[1].y;' : ''}
    float ao = ${K.has('ao') ? '1.0 + (' + tx('ao', 'r') + ' - 1.0) * uMp[1].x' : '1.0'};
    amb *= ao;
    if (pbr${K.has('toon') ? ' && false' : ''}) {
      vec3 R = reflect(-V, N), F = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
      vec3 refl = lin(uAmbient) + mix(lin(uGround), lin(uSky), smoothstep(-0.2 - rough, 0.2 + rough, R.y));
      if (uEnvI.x > 0.0) refl += env(uHdr > 0.0 ? mix(R, N, a2) : R, sqrt(rough) * (uEnvI.z - 1.5)); // wide lobes lean toward the normal
      vec3 body = alb * (dif + amb * (1.0 - F) * (1.0 - metal));
      ${K.refr ? `vec3 Tr = refract(-V, N, uMp[2].x), back = lin(uAmbient) + mix(lin(uGround), lin(uSky), Tr.y * 0.5 + 0.5); // refraction mapping: the environment seen through the object
      if (uEnvI.x > 0.0) back += env(Tr, sqrt(rough) * (uEnvI.z - 1.5));
      body = mix(body, alb * back * (1.0 - F), uMp[1].w * (1.0 - metal));` : ''}
      col = body + spc + ao * refl * F * mix(1.0, 0.6, rough * (1.0 - metal));
    } else col = alb * (dif + amb);
    col += em;`}
  }
  col = tone(col);
  if (uFogFar > 0.0) col = mix(col, uFog.rgb, smoothstep(uFog.w, uFogFar, length(uEye.xyz - vPos))); // after tone mapping: exactly the color that was written
  fragColor = vec4(col * base.a, base.a);
}`;
}
// Shadow pass: only depth from the light's point of view; textures with holes cast holes.
const _fsDepth3 = (K) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform highp vec3 uBMin, uBSize;
${_glslMaps(K)}${_glslRead(K)}
void main() {
  ${K.has('color') || K.has('alpha') ? `baseUV(); vec4 base = vec4(1.0);${_glslAlpha(K)}
  float cut = uMp[1].z; if (cut >= 0.0 && base.a < (cut > 0.0 ? cut : 0.5)) discard;` : ''}
}`;

/* ---------------------------- WGSL ---------------------------- */
const _wgslDraw = (K) => `
struct Draw { emis : vec4f, a : vec4f, mp : array<vec4f, 3>, bmin : vec4f, bsize : vec4f, uv : array<vec4f, ${2 * K.n + 2}> }; // a: lit, displace step
@group(1) @binding(0) var<uniform> D : Draw;
${K.list.map((s, i) => `@group(2) @binding(${2 * i}) var t_${s} : texture_2d<f32>;\n@group(2) @binding(${2 * i + 1}) var s_${s} : sampler;`).join('\n')}
fn uvT(k : i32, uv : vec2f) -> vec2f { let A = D.uv[2 * k]; let B = D.uv[2 * k + 1]; return vec2f(A.x * uv.x + A.z * uv.y + B.x, A.y * uv.x + A.w * uv.y + B.y); }
${K.proj === 'box' ? `var<private> gX : vec2f; var<private> gY : vec2f; var<private> gZ : vec2f; var<private> gW : vec3f;
fn boxUV(p : vec3f, n : vec3f) {
  let q = p / D.mp[2].y; gX = vec2f(select(-q.z, q.z, n.x < 0.0), -q.y) + 0.5; gY = vec2f(q.x, select(q.z, -q.z, n.y < 0.0)) + 0.5; gZ = vec2f(select(q.x, -q.x, n.z < 0.0), -q.y) + 0.5;
  gW = pow(abs(n), vec3f(6.0)); gW = gW / (gW.x + gW.y + gW.z);
}` : ''}`;
const _wgslVI = (K, depth) => `
struct VI { @location(0) p : vec3f, @location(1) n : vec3f, @location(2) uv : vec2f, ${depth ? '' : '@location(3) vc : vec4f, '}${K.uv2 ? '@location(10) uv2 : vec2f, ' : ''}
  @location(4) m0 : vec4f, @location(5) m1 : vec4f, @location(6) m2 : vec4f, @location(7) m3 : vec4f${depth ? '' : ', @location(8) col : vec4f, @location(9) mat : vec4f'} };
struct VO { @builtin(position) pos : vec4f, @location(2) uv : vec2f${depth ? '' : ', @location(0) n : vec3f, @location(1) p : vec3f, @location(3) col : vec4f, @location(4) @interpolate(flat) mat : vec4f'}${K.uv2 ? ', @location(5) uv2 : vec2f' : ''}${K.obj ? ', @location(6) ob : vec3f, @location(7) on : vec3f' : ''} };`;
function _wgslVS(K, moved, depth) {
  const D = K.has('disp'), k = K.at('disp'), T = (uv) => `textureSampleLevel(t_disp, s_disp, uvT(${k}, ${uv}), 0.0).r`;
  return `
@vertex fn vs(i : VI) -> VO {
  let M = mat4x4f(i.m0, i.m1, i.m2, i.m3); var o : VO; var pos = i.p; o.uv = i.uv; ${K.uv2 ? 'o.uv2 = i.uv2;' : ''}
  ${K.proj || D ? 'let sc = max(vec3f(length(i.m0.xyz), length(i.m1.xyz), length(i.m2.xyz)), vec3f(1e-6)); let on = normalize(i.n / sc);' : ''}
  ${K.proj ? `let ob = (i.p - D.bmin.xyz - D.bsize.xyz * 0.5) * sc; let bs = max(D.bsize.xyz, vec3f(1e-6)); let ps = D.mp[2].y;
  if (ps > 0.0) { o.uv = vec2f(ob.x, -ob.y) / ps + 0.5; } else { o.uv = vec2f((i.p.x - D.bmin.x) / bs.x, 1.0 - (i.p.y - D.bmin.y) / bs.y); }` : ''}
  ${K.obj ? 'o.ob = ob; o.on = on;' : ''}
  ${D ? `${K.proj === 'box' ? 'boxUV(ob, on); let h = ' + T('gX') + ' * gW.x + ' + T('gY') + ' * gW.y + ' + T('gZ') + ' * gW.z;' : K.proj === 'cylinder' ? 'let h = ' + T('vec2f(atan2(ob.x, ob.z) / 6.2831853 + 0.5, o.uv.y)') + ';' : K.proj === 'sphere' ? 'let h = ' + T('vec2f(atan2(ob.x, ob.z) / 6.2831853 + 0.5, acos(clamp(ob.y / max(length(ob), 1e-6), -1.0, 1.0)) / 3.14159265)') + ';' : K.uv2 ? `let h = ${T(`select(o.uv, i.uv2, D.uv[${2 * k + 1}].z > 0.5)`)};` : 'let h = ' + T('o.uv') + ';'}
  pos += on * (h * D.mp[0].z + D.mp[0].w) / sc;` : ''}
  ${moved ? `var nn : vec3f; let wp = gfx_move(M, pos, i.n, i.uv, &nn);${depth ? '' : ' o.n = normalize(nn);'}` : `let wp = M * vec4f(pos, 1.0);${depth ? '' : `
  let a = i.m0.xyz; let b = i.m1.xyz; let c = i.m2.xyz;
  let n = cross(b, c) * i.n.x + cross(c, a) * i.n.y + cross(a, b) * i.n.z; let l = length(n);
  if (l > 0.0) { o.n = n / l; } else { o.n = i.n; }`}`}
  ${depth ? 'let q = VP * wp; o.pos = vec4f(q.xy, (q.z + q.w) * 0.5, q.w);' : 'o.p = wp.xyz; o.col = i.col * i.vc; o.mat = i.mat; o.pos = clipZ(F.proj * F.view * wp);'}
  return o;
}`;
}
const _wgslRead = (K) => `
var<private> gUV : vec2f; ${K.uv2 ? 'var<private> gUV2 : vec2f;' : ''}
fn baseUV(i : VO) {
  gUV = i.uv; ${K.uv2 ? 'gUV2 = i.uv2;' : ''}
  ${K.proj === 'cylinder' || K.proj === 'sphere' ? `let u = atan2(i.ob.x, i.ob.z) / 6.2831853 + 0.5; let w = fract(u + 0.5) - 0.5;
  gUV.x = select(w, u, fwidth(u) <= fwidth(w) + 1e-5);` : ''}
  ${K.proj === 'sphere' ? 'gUV.y = acos(clamp(i.ob.y / max(length(i.ob), 1e-6), -1.0, 1.0)) / 3.14159265;' : ''}
  ${K.proj === 'box' ? 'boxUV(i.ob, normalize(i.on)); if (gW.x > max(gW.y, gW.z)) { gUV = gX; } else if (gW.y > gW.z) { gUV = gY; } else { gUV = gZ; }' : ''}
}
fn uvK(k : i32) -> vec2f { return uvT(k, ${K.uv2 ? 'select(gUV, gUV2, D.uv[2 * k + 1].z > 0.5)' : 'gUV'}); }
fn smp(t : texture_2d<f32>, s : sampler, k : i32) -> vec4f { return ${K.proj === 'box' ? 'textureSample(t, s, uvT(k, gX)) * gW.x + textureSample(t, s, uvT(k, gY)) * gW.y + textureSample(t, s, uvT(k, gZ)) * gW.z' : 'textureSample(t, s, uvK(k))'}; }`;
const _wgslAlpha = (K) => `
  ${K.has('color') ? `{ let t = smp(t_color, s_color, ${K.at('color')}); if (D.mp[1].z < 0.0) { base *= vec4f(t.rgb, 1.0); } else if (t.a > 0.0) { base *= vec4f(t.rgb / t.a, t.a); } else { base = vec4f(0.0); } }` : ''}
  ${K.has('alpha') ? `base.a *= smp(t_alpha, s_alpha, ${K.at('alpha')}).g;` : ''}`;
function _wgslFS(K, hook) {
  const tx = (s, ch) => `smp(t_${s}, s_${s}, ${K.at(s)}).${ch}`, val = { normal: 'D.mp[0].x', bump: 'D.mp[0].y', disp: 'D.mp[0].z' };
  const two = (f, s) => { const c = (uv) => `${f}(N, i.p, t_${s}, s_${s}, ${uv}, ${val[s]})`, k = K.at(s); return K.proj === 'box' ? `normalize(${c(`uvT(${k}, gX)`)} * gW.x + ${c(`uvT(${k}, gY)`)} * gW.y + ${c(`uvT(${k}, gZ)`)} * gW.z)` : c(`uvK(${k})`); };
  const relief = K.has('bump') ? 'bump' : K.has('disp') && !K.has('normal') ? 'disp' : null;
  return `${_wgslRead(K)}
fn bump(N : vec3f, p : vec3f, m : texture_2d<f32>, s : sampler, uv : vec2f, k0 : f32) -> vec3f {
  let p1 = dpdx(p); let p2 = -dpdy(p); let u1 = dpdx(uv); let u2 = -dpdy(uv);
  let t0 = textureSample(m, s, uv).xyz * 2.0 - 1.0;
  let a = cross(p2, N); let b = cross(N, p1);
  let T = a * u1.x + b * u2.x; let B = a * u1.y + b * u2.y;
  let k = max(dot(T, T), dot(B, B)); if (k <= 0.0) { return N; }
  let q = inverseSqrt(k); let t = vec3f(t0.xy * k0, t0.z);
  return normalize(T * q * t.x - B * q * t.y + N * t.z);
}
fn height(N : vec3f, p : vec3f, m : texture_2d<f32>, s : sampler, uv : vec2f, k : f32) -> vec3f {
  let p1 = dpdx(p); let p2 = -dpdy(p); let a = cross(p2, N); let b = cross(N, p1);
  let h = textureSample(m, s, uv).r; let hx = textureSample(m, s, uv + dpdx(uv)).r - h; let hy = textureSample(m, s, uv - dpdy(uv)).r - h; let d = dot(p1, a);
  let r = abs(d) * N - sign(d) * k * (hx * a + hy * b);
  if (dot(r, r) > 0.0) { return normalize(r); } return N;
}
fn pcfA(h : vec4f, layer : i32, texel : f32) -> f32 {
  if (h.w <= 0.0) { return 1.0; }
  let q = h.xyz / h.w; if (any(q.xy < vec2f(0.0)) || any(q.xy > vec2f(1.0))) { return 1.0; }
  let z = clamp(q.z, 0.0, 1.0); var sum = 0.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { sum += textureSampleCompareLevel(tSh, sCmp, q.xy + vec2f(f32(x), f32(y)) * texel * F.shadow.y, layer, z); } }
  return 1.0 - F.shadow.x * (1.0 - sum / 25.0);
}
fn pcfB(h : vec4f, layer : i32, texel : f32) -> f32 {
  if (h.w <= 0.0) { return 1.0; }
  let q = h.xyz / h.w; if (any(q.xy < vec2f(0.0)) || any(q.xy > vec2f(1.0))) { return 1.0; }
  let z = clamp(q.z, 0.0, 1.0); var sum = 0.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { sum += textureSampleCompareLevel(tCube, sCmp, q.xy + vec2f(f32(x), f32(y)) * texel * F.shadow.y, layer, z); } }
  return 1.0 - F.shadow.x * (1.0 - sum / 25.0);
}
fn lift(N : vec3f, L : vec3f) -> f32 { let c = clamp(dot(N, L), 0.0, 1.0); return 0.7 + (1.5 + 2.8 * F.shadow.y) * sqrt(1.0 - c * c); }
fn shade(i : i32, P : vec3f, N : vec3f, L : vec3f, dist : f32) -> f32 {
  let grow = select(1.0, dist, dist > 0.0) * lift(N, L);
  return pcfA(F.smat[i] * vec4f(P + N * F.stex[i].y * grow, 1.0), i, F.stex[i].x);
}
fn shadeCube(P : vec3f, N : vec3f, L : vec3f, dist : f32) -> f32 {
  let p = P + N * F.ptex.y * dist * lift(N, L); let d = -L * dist; let a = abs(d); var f = 0;
  if (a.x >= a.y && a.x >= a.z) { f = select(1, 0, d.x > 0.0); } else if (a.y >= a.z) { f = select(3, 2, d.y > 0.0); } else { f = select(5, 4, d.z > 0.0); }
  return pcfB(F.pmat[f] * vec4f(p, 1.0), f, F.ptex.x);
}
@fragment fn fs(i : VO${hook ? ', @builtin(front_facing) ff : bool' : ''}) -> @location(0) vec4f {
  ${hook ? 'gfx_fc = vec4f(i.pos.x, gfx_b.r.y - i.pos.y, i.pos.zw); gfx_ff = ff;' : ''}
  baseUV(i); let gx = dpdx(i.p); let gy = -dpdy(i.p);
  var base = i.col;${_wgslAlpha(K)}
  let cut = D.mp[1].z;
  if (cut < 0.0) { base.a = i.col.a; } else if (base.a < max(cut, 0.004)) { discard; }
  if (cut > 0.0) { base.a = 1.0; }
  let V = select(normalize(F.eye.xyz - i.p), vec3f(F.view[0].z, F.view[1].z, F.view[2].z), F.eye.w > 0.5); let emt = ${K.has('emis') ? tx('emis', 'rgb') : 'vec3f(1.0)'}; var nIn = normalize(i.n);
  var rough0 = i.mat.z${K.has('rough') ? ' * ' + tx('rough', 'g') : ''}; var metal0 = max(i.mat.w, 0.0)${K.has('metal') ? ' * ' + tx('metal', 'b') : ''}; let spk = ${K.has('spec') ? tx('spec', 'r') : '1.0'};
  ${hook ? `var s = Surface_(base.rgb, base.a, select(0.6, rough0, i.mat.w >= 0.0), metal0, D.emis.rgb * emt, nIn, i.p, V, uvT(${K.n}, gUV));
  ${hook}(&s); base = clamp(vec4f(s.color_, s.alpha_), vec4f(0.0), vec4f(1.0)); if (base.a < 0.004) { discard; }
  let em = lin(max(s.emission_, vec3f(0.0))); nIn = normalize(s.normal_); rough0 = s.roughness_; metal0 = clamp(s.metalness_, 0.0, 1.0);` : 'let em = lin(D.emis.rgb) * lin(emt);'}
  let alb = lin(base.rgb); var col : vec3f;
  if (D.a.x == 0.0${K.has('matcap') ? ' && false' : ''}) { col = alb + em; }
  else {
    var N = nIn; var Ng = cross(gx, gy);
    if (dot(Ng, V) < 0.0) { Ng = -Ng; }
    if (dot(N, Ng) < 0.0) { N = -N; }
    let Ns = N;
    ${K.has('normal') ? 'if (D.mp[0].x > 0.0) { N = ' + two('bump', 'normal') + '; }' : ''}
    ${relief ? 'N = ' + two('height', relief) + ';' : ''}
    ${K.has('matcap') ? `let vm = mat3x3f(F.view[0].xyz, F.view[1].xyz, F.view[2].xyz); let vn = vm * N; let vv = vm * V; let mx = normalize(vec3f(vv.z, 0.0, -vv.x)); let my = cross(vv, mx);
    let mu = vec2f(dot(mx, vn), dot(my, vn)) * 0.495 + 0.5;
    col = alb * lin(textureSample(t_matcap, s_matcap, vec2f(mu.x, 1.0 - mu.y)).rgb) + em;` : `let pbr = i.mat.w >= 0.0;
    let rough = clamp(rough0, 0.045, 1.0); let metal = metal0; let a2 = rough * rough * rough * rough;
    let F0 = mix(vec3f(0.04 * spk), alb, metal); let nv = max(dot(N, V), 1e-4);
    var dif = vec3f(0.0); var spc = vec3f(0.0);
    let nDir = i32(F.cnt.x); let nPt = i32(F.cnt.y);
    for (var k = 0; k < nDir + nPt; k++) {
      var L : vec3f; var C : vec3f; var att = 1.0;
      if (k < nDir) {
        L = -F.dirDir[k].xyz; C = lin(F.dirCol[k].rgb);
        if (k == 0 && F.shadow.z >= 0.0 && dot(Ns, L) > 0.0) { att = shade(i32(F.shadow.z), i.p, Ns, L, 0.0); }
      } else {
        let j = k - nDir; let Ld = F.ptPos[j].xyz - i.p; let dist = max(length(Ld), 1e-4); let cone = F.ptCone[j]; let sl = F.ptCol[j].w;
        L = Ld / dist; att = 1.0 / (1.0 + dist * dist * 1e-6);
        if (cone.w > -1.5) { let e0 = cone.w; let x = clamp((dot(-L, cone.xyz) - e0) / (F.ptPos[j].w - e0), 0.0, 1.0); att *= x * x * (3.0 - 2.0 * x); }
        if (att > 0.0 && sl >= 0.0 && dot(Ns, L) > 0.0) { if (sl > 8.0) { att *= shadeCube(i.p, Ns, L, dist); } else { att *= shade(i32(sl), i.p, Ns, L, dist); } }
        C = lin(F.ptCol[j].rgb);
      }
      ${K.has('toon') ? 'dif += C * att * textureSampleLevel(t_toon, s_toon, vec2f(dot(N, L) * 0.5 + 0.5, 0.5), 0.0).rgb;' : `let d = max(dot(N, L), 0.0); if (d <= 0.0) { continue; }
      let H = normalize(L + V); let nh = max(dot(N, H), 0.0);
      if (pbr) {
        let q = nh * nh * (a2 - 1.0) + 1.0; let k1 = rough + 1.0; let kk = k1 * k1 / 8.0;
        let Fr = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
        let vis = 0.25 / ((d * (1.0 - kk) + kk) * (nv * (1.0 - kk) + kk));
        dif += C * d * att * (1.0 - Fr) * (1.0 - metal); spc += C * d * att * Fr * (a2 / (q * q)) * vis;
      } else {
        dif += C * d * att; if (i.mat.y > 0.0) { dif += C * i.mat.y * spk * att * pow(nh, i.mat.x); }
      }`}
    }
    var amb = lin(F.amb.rgb) + mix(lin(F.gnd.rgb), lin(F.sky.rgb), N.y * 0.5 + 0.5);
    if (F.envI.x > 0.0) { amb += envD(N); }
    ${K.has('light') ? 'amb += lin(' + tx('light', 'rgb') + ') * D.mp[1].y;' : ''}
    let ao = ${K.has('ao') ? '1.0 + (' + tx('ao', 'r') + ' - 1.0) * D.mp[1].x' : '1.0'};
    amb *= ao;
    if (pbr${K.has('toon') ? ' && false' : ''}) {
      let R = reflect(-V, N); let Fr = F0 + (max(vec3f(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
      var refl = lin(F.amb.rgb) + mix(lin(F.gnd.rgb), lin(F.sky.rgb), smoothstep(-0.2 - rough, 0.2 + rough, R.y));
      if (F.envI.x > 0.0) { refl += env(select(R, mix(R, N, a2), F.tone.z > 0.0), sqrt(rough) * (F.envI.z - 1.5)); }
      var body = alb * (dif + amb * (1.0 - Fr) * (1.0 - metal));
      ${K.refr ? `let Tr = refract(-V, N, D.mp[2].x); var back = lin(F.amb.rgb) + mix(lin(F.gnd.rgb), lin(F.sky.rgb), Tr.y * 0.5 + 0.5);
      if (F.envI.x > 0.0) { back += env(Tr, sqrt(rough) * (F.envI.z - 1.5)); }
      body = mix(body, alb * back * (1.0 - Fr), D.mp[1].w * (1.0 - metal));` : ''}
      col = body + spc + ao * refl * Fr * mix(1.0, 0.6, rough * (1.0 - metal));
    } else { col = alb * (dif + amb); }
    col += em;`}
  }
  col = toneMap(col);
  if (F.cnt.z > 0.0) { let x = clamp((length(F.eye.xyz - i.p) - F.fog.w) / (F.cnt.z - F.fog.w), 0.0, 1.0); col = mix(col, F.fog.rgb, x * x * (3.0 - 2.0 * x)); }
  return vec4f(col * base.a, base.a);
}`;
}
// Shadow pass: group 0 only holds the light matrix.
const _wgslDepth = (K, user, moved) => `
diagnostic(off, derivative_uniformity);
@group(0) @binding(0) var<uniform> VP : mat4x4f;
${_wgslDraw(K)}${_wgslVI(K, true)}${user || ''}${_wgslVS(K, moved, true)}${_wgslRead(K)}
@fragment fn fs(i : VO) { ${K.has('color') || K.has('alpha') ? `baseUV(i); var base = vec4f(1.0);${_wgslAlpha(K)}
  let cut = D.mp[1].z; if (cut >= 0.0 && base.a < select(0.5, cut, cut > 0.0)) { discard; }` : ''} }`;

/* ---------------------------- Object appearance ("look") ----------------------------
 * texture(), normalMap(), textureMaps(), transforms, projection, and the model material combined into
 * one object shared by everything drawn with the same state (the grouping key). */
const _UVID = [1, 0, 0, 1, 0, 0], _WHITE3 = [1, 1, 1];
const _dataCanvas = new WeakMap(); // ImageData / { data } -> canvas
function _paintData(img, cv) {
  if (!cv.getContext) return;
  const { data, width: w, height: h } = img, k = data.length / (w * h), out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, o = 0; o < out.length; i += k, o += 4) { out[o] = data[i]; out[o+1] = data[k > 1 ? i + 1 : i]; out[o+2] = data[k > 1 ? i + 2 : i]; out[o+3] = k === 4 ? data[i+3] : 255; }
  cv.getContext('2d').putImageData(new ImageData(out, w, h), 0, 0);
  cv.__gfxVer = (cv.__gfxVer || 0) + 1;
}
const MAP_NAMES = { __proto__: null, map: 'color', normalMap: 'normal', roughnessMap: 'rough', metalnessMap: 'metal', emissiveMap: 'emis', aoMap: 'ao', lightMap: 'light', alphaMap: 'alpha', bumpMap: 'bump', displacementMap: 'disp', specularMap: 'spec', matcap: 'matcap', gradientMap: 'toon' };
const MAP_NUMS = { __proto__: null, normalScale: 'nrm', bumpScale: 'bump', displacementScale: 'disp', displacementBias: 'bias', aoMapIntensity: 'ao', lightMapIntensity: 'light', alphaTest: 'cut' };
/* UV transform with the same meaning as Texture in three.js (v up, rotation counterclockwise
 * around center), written for grafika.js coordinates where v points down. */
function _uvMatrix({ repeat = 1, offset = 0, rotation = 0, center = 0 }) {
  const two = (v) => Array.isArray(v) ? v : [v, v], [sx, sy] = two(repeat), [ox, oy] = two(offset), [cx, cy] = two(center), c = Math.cos(rotation), s = Math.sin(rotation);
  const tx = -sx * (c * cx + s * cy) + cx + ox, ty = -sy * (-s * cx + c * cy) + cy + oy, M = [sx * c, sy * s, -sx * s, sy * c, sx * s + tx, 1 - sy * c - ty];
  return M.every(Number.isFinite) ? M : null;
}
/* Six cube images [px, nx, py, ny, pz, nz] -> 2:1 panorama. Directions follow three.js CubeTexture. */
function _cubeToPano(els) {
  const F = els.map(el => { const [w, h] = _elementSize(el), n = Math.min(1024, Math.max(w, h)), c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(el, 0, 0, n, n); return { n, d: x.getImageData(0, 0, n, n).data }; });
  const q = F[0].n, W = Math.min(4096, Math.max(256, q <= 256 ? q * 16 : q * 4)), H = W / 2, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x2 = cv.getContext('2d'), I = x2.createImageData(W, H), O = I.data; let o = 0;
  for (let j = 0; j < H; j++) {
    const th = (j + 0.5) / H * Math.PI, y = Math.cos(th), r = Math.sin(th);
    for (let i = 0; i < W; i++) {
      const a = ((i + 0.5) / W - 0.5) * 2 * Math.PI, x = -r * Math.sin(a), z = -r * Math.cos(a), ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z); let f, u, v, m;
      if (ax >= ay && ax >= az) { m = ax; f = x > 0 ? 0 : 1; u = x > 0 ? -z : z; v = -y; } else if (ay >= az) { m = ay; f = y > 0 ? 2 : 3; u = x; v = y > 0 ? z : -z; } else { m = az; f = z > 0 ? 4 : 5; u = z > 0 ? x : -x; v = -y; }
      const { n, d } = F[f], px = Math.min(n - 1, Math.max(0, (u / m + 1) / 2 * n - 0.5)), py = Math.min(n - 1, Math.max(0, (v / m + 1) / 2 * n - 0.5)), x0 = px | 0, y0 = py | 0, x1 = Math.min(n - 1, x0 + 1), y1 = Math.min(n - 1, y0 + 1), fx = px - x0, fy = py - y0;
      for (let k = 0; k < 3; k++) O[o++] = (d[(y0 * n + x0) * 4 + k] * (1 - fx) + d[(y0 * n + x1) * 4 + k] * fx) * (1 - fy) + (d[(y1 * n + x0) * 4 + k] * (1 - fx) + d[(y1 * n + x1) * 4 + k] * fx) * fy;
      O[o++] = 255;
    }
  }
  x2.putImageData(I, 0, 0); return cv;
}
const GRADS = {};
const _cubeCache = new WeakMap(); // first image -> { els, vers, el }
class Look {
  // slots: { name: { el, owner, uv: [a,b,c,d,tx,ty], ch, samp } }; samp: wrap u, wrap v (r/c/m), filter (l/n/N)
  constructor(slots, num = {}, proj = 'uv', size = 0, base = _UVID) {
    const list = TEX_SLOTS.filter(s => slots[s]), n = list.length, S = this.slots = list.map(s => slots[s]);
    const { nrm = 1, bump = 5, disp = 10, bias = 0, ao = 1, light = 1, cut = 0, refr = 0, ior = 1.5 } = num;
    if (proj === 'cylinder' || proj === 'sphere') for (const q of S) if (q.samp[0] === 'c') q.samp = 'r' + q.samp.slice(1); // seam around the shape
    this.key = list.join() + '|' + proj + '|' + (S.some(q => q.ch) ? '2' : '') + (refr > 0 ? 'r' : '');
    this.V = _variant(this.key);
    this.uv = new Float32Array(8 * (n + 1));
    S.forEach((q, i) => this.uv.set([...q.uv, q.ch ? 1 : 0, 0], i * 8)); this.uv.set(base, 8 * n);
    this.mp = new Float32Array([nrm, bump, disp, bias, ao, light, cut, refr, 1 / ior, size || (proj === 'box' ? 100 : 0), 0, 0]);
    this.see = cut === 0 && !!(slots.color || slots.alpha); // may be transparent: drawn in order
    this.pad = slots.disp ? Math.max(Math.abs(bias), Math.abs(disp + bias)) : 0;
    this.glow = !!slots.emis;
  }
}
const _LOOK0 = new Look({}); // plain

// 3D lines: each segment becomes a quad with a width in screen pixels, clipped at the near plane.
const VS_LINE = `#version 300 es
layout(location=0) in vec3 aA;
layout(location=1) in vec3 aB;
uniform mat4 uMVP; uniform vec2 uRes; uniform float uW;
void main() {
  vec4 a = uMVP * vec4(aA, 1.0), b = uMVP * vec4(aB, 1.0);
  float na = a.z + a.w, nb = b.z + b.w; // >= 0 in front of the near plane
  if (na < 0.0 && nb < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (na < 0.0) a = mix(b, a, nb / (nb - na) * 0.9999); else if (nb < 0.0) b = mix(a, b, na / (na - nb) * 0.9999);
  vec2 pa = a.xy / a.w * uRes, pb = b.xy / b.w * uRes, d = pb - pa;
  float l = length(d); d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  int c = gl_VertexID; bool end = c == 1 || c == 2 || c == 4; float side = c == 2 || c == 4 || c == 5 ? 1.0 : -1.0;
  vec4 p = end ? b : a;
  p.xy += (vec2(-d.y, d.x) * side + d * (end ? 0.5 : -0.5) * min(uW, 2.0) * 0.5) * uW / uRes * p.w;
  p.z -= 0.0004 * p.w; // slightly in front of the surface it sits on
  gl_Position = p;
}`;
const FS_LINE = `#version 300 es
precision highp float; uniform vec4 uCol; out vec4 o;
void main() { o = vec4(uCol.rgb * uCol.a, uCol.a); }`;

const VS_SKY = `#version 300 es
uniform mat4 uInv; out vec3 vD;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vec4 a = uInv * vec4(p, -1.0, 1.0), b = uInv * vec4(p, 1.0, 1.0);
  vD = b.xyz / b.w - a.xyz / a.w; gl_Position = vec4(p, 1.0, 1.0);
}`;
const FS_SKY = `#version 300 es
precision highp float;
in vec3 vD; out vec4 o;
${GLSL_COMMON}
void main() { o = vec4(tone(env(vD, 0.0)), 1.0); }`;

/* Shared by GLBackend and GPUBackend, so both always draw the same thing. */
const _geomEps = (geom) => { const b = _bounds(geom); return Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * 0.002 || 1e-3; };
const _casters = (cmds) => cmds.filter(c => c.cast && c.color[3] > 0.5 && c.bm === 'blend');
// Opaque objects first; the rest sorted from farthest to nearest.
function _split3(cmds, v) {
  const solid = [], glass = [];
  for (const c of cmds) {
    const see = c.color[3] < 1 || c.bm !== 'blend' || (c.lk && c.lk.see) || (c.sh && c.sh.glass) || (c.geom && c.geom.colors);
    if (!see) { solid.push(c); continue; }
    const m = c.model; let z;
    if (m) z = v[2] * m[12] + v[6] * m[13] + v[10] * m[14]; else { const p = c.pts; z = v[2] * p[0] + v[6] * p[1] + v[10] * p[2]; }
    glass.push({ c, z });
  }
  glass.sort((a, b) => a.z - b.z); // camera-space z: more negative is farther (stable sort)
  return { solid, glass: glass.map(q => q.c) };
}
/*
 * Automatic instancing: objects with the same geometry and material become one draw call.
 * merge = false only merges consecutive ones (the order of transparent objects must be kept).
 */
function _groupCmds(cmds, merge) {
  const byGeom = new Map(), out = [];
  const same = (a, b) => a.geom === b.geom && a.lk === b.lk && a.emis === b.emis && a.bm === b.bm && a.flat === b.flat && a.face === b.face && a.sh === b.sh && a.shu === b.shu;
  let last = null;
  for (const c of cmds) {
    if (last && same(last.c, c)) { last.list.push(c); continue; }
    let g = null;
    if (merge) { const l = byGeom.get(c.geom); if (l) g = l.find(x => same(x.c, c)); }
    if (!g) {
      out.push(g = { c, list: [], at: 0 });
      if (merge) { const l = byGeom.get(c.geom); if (l) l.push(g); else byGeom.set(c.geom, [g]); }
    }
    g.list.push(c); last = g;
  }
  const data = new Float32Array(cmds.length * 24);
  let o = 0;
  for (const g of out) {
    g.at = o * 4;
    for (const c of g.list) {
      data.set(c.model, o); data.set(c.color, o + 16);
      data[o + 20] = c.shin; data[o + 21] = c.spec; data[o + 22] = c.pbr ? c.pbr[0] : 1; data[o + 23] = c.pbr ? c.pbr[1] : -1;
      o += 24;
    }
  }
  return { out, data };
}
/*
 * All shadow maps of one frame. Directional light: an orthographic box fitted to the objects that CAST
 * shadows (shadows always fall inside that box's projection, so a floor of any size does not
 * reduce sharpness). Spot light: perspective as wide as the cone. Point light: six cube faces.
 */
// flip: rows of a WebGPU map start at the top.
// Object bounding box, widened by how far displacementMap can push its surface.
function _grow(c) {
  const g = _bounds(c.geom), k = c.lk ? c.lk.pad : 0; if (!k) return g;
  const m = c.model, s = [0, 4, 8].map(i => k / (Math.hypot(m[i], m[i+1], m[i+2]) || 1));
  return [g[0]-s[0], g[1]-s[1], g[2]-s[2], g[3]+s[0], g[4]+s[1], g[5]+s[2]];
}
function _shadowJobs(cmds, L, opt, max, flip) {
  const N = Math.min(opt.size, max);
  const out = { strength: opt.strength, soft: opt.softness, dir: -1, pt: new Float32Array(8).fill(-1), mats: new Float32Array(64), tex: new Float32Array(8), pmats: null, ptex: null };
  if (!cmds.length) return null;
  const half = M4.mul(M4.translation(0.5, 0.5, 0.5), M4.scaling(0.5, flip ? -0.5 : 0.5, 0.5));
  const jobs = []; // { vp, i }
  const add = (vp, worldTexel) => { const i = jobs.length; jobs.push(vp); out.mats.set(M4.mul(half, vp), i * 16); out.tex[i * 2] = 1 / N; out.tex[i * 2 + 1] = worldTexel; return i; };
  const corners = (view, f) => { for (const c of cmds) { const m = M4.mul(view, c.model), g = _grow(c); for (let i = 0; i < 8; i++) {
    const x = g[i & 1 ? 3 : 0], y = g[i & 2 ? 4 : 1], z = g[i & 4 ? 5 : 2];
    f(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]); } } };

  if (L.nDir) {
    const d = L.dirDir, view = M4.lookAt([-d[0], -d[1], -d[2]], [0, 0, 0], [0, 1, 0]);
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    corners(view, (...p) => { for (let k = 0; k < 3; k++) { if (p[k] < b[k]) b[k] = p[k]; if (p[k] > b[k + 3]) b[k + 3] = p[k]; } });
    if (b.every(Number.isFinite)) {
      // Stepped size and texel-snapped position: shadow edges do not shimmer when objects move.
      let ext = Math.max(b[3] - b[0], b[4] - b[1], 1e-3) * (1 + 16 / N);
      ext = 2 ** (Math.ceil(Math.log2(ext) * 4) / 4);
      const texel = ext / N, cx = Math.round((b[0] + b[3]) / 2 / texel) * texel, cy = Math.round((b[1] + b[4]) / 2 / texel) * texel;
      const pad = (b[5] - b[2]) * 0.02 + texel * 4, h = ext / 2;
      out.dir = add(M4.mul(M4.ortho(cx - h, cx + h, cy - h, cy + h, -b[5] - pad, -b[2] + pad), view), texel);
    }
  }
  const far = (p) => { let r = 0; corners(M4.translation(-p[0], -p[1], -p[2]), (x, y, z) => { r = Math.max(r, Math.hypot(x, y, z)); }); return Math.max(r * 1.02, 1); };
  let cube = -1;
  for (let k = 0; k < L.nPt; k++) {
    const p = [L.ptPos[k * 3], L.ptPos[k * 3 + 1], L.ptPos[k * 3 + 2]], cone = L.ptCone.subarray(k * 4, k * 4 + 4);
    if (cone[3] > -1.5) {
      if (jobs.length >= 4) continue;
      const f = far(p), fov = Math.min(2.9, 2 * Math.acos(cone[3]) + 0.06);
      out.pt[k] = add(M4.mul(M4.perspective(fov, 1, f / 400, f), M4.lookAt(p, [p[0] + cone[0], p[1] + cone[1], p[2] + cone[2]], [0, 1, 0])), 2 * Math.tan(fov / 2) / N);
    } else if (opt.point && cube < 0) { cube = k; out.pt[k] = 9; }
  }
  let faces = null, n = 0;
  if (cube >= 0) {
    n = Math.max(256, Math.min(1024, N)); const o = cube * 3, q = [L.ptPos[o], L.ptPos[o + 1], L.ptPos[o + 2]], f = far(q);
    const proj = M4.perspective(2 * Math.atan(1 + 8 / n), 1, f / 400, f);
    faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(a => M4.mul(proj, M4.lookAt(q, [q[0] + a[0], q[1] + a[1], q[2] + a[2]], [0, 1, 0])));
    out.pmats = new Float32Array(96); faces.forEach((vp, i) => out.pmats.set(M4.mul(half, vp), i * 16));
    out.ptex = [1 / n, 2 / n];
  }
  return { out, N, vps: jobs, cube: faces, n };
}
/* =========================================================================
 * WEBGL2 BACKEND: complete 2D + 3D implementation
 * ========================================================================= */
// Largest texture side of this device, read once from a tiny context. It has to be read BEFORE asking for a
// huge canvas: after one such failure, browsers refuse every new context for a while.
let _maxSide = 0;
function _readMaxSide() {
  if (_maxSide) return _maxSide;
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const gl = c.getContext('webgl2'); if (!gl) return 0;
  _maxSide = gl.getParameter(gl.MAX_TEXTURE_SIZE); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
  return _maxSide;
}
const _isHuge = (c) => c.width * c.height > 16e6 || Math.max(c.width, c.height) > 4096;
function _noContext(canvas, opts) {
  const { width: w, height: h } = canvas, max = _maxSide;
  if (!max || !_isHuge(canvas)) return new GrafikaError('E_NO_WEBGL', 'WebGL2 is not available in this browser', 'Update the browser, or enable hardware acceleration in its settings.');
  const k = Math.min(1, max / Math.max(w, h)) * (opts.antialias !== false ? 1 : 0.7), over = Math.max(w, h) > max;
  return new GrafikaError('E_CANVAS_SIZE', 'canvas ' + w + 'x' + h + ' (' + Math.round(w * h / 1e6) + ' megapixels) is too large for this device',
    (over ? 'The GPU limit is ' + max + ' px per side. ' : 'The GPU ran out of memory. ') + (opts.antialias !== false ? 'Turn antialiasing off with the option { antialias: false } (CLI: --no-antialias; it needs several times the memory)' + (over ? ' and use at most ' : '. ') : 'Try ') +
    (over || opts.antialias === false ? Math.floor(w * k) + 'x' + Math.floor(h * k) + '. ' : '') + '2D works can also be exported at any print size with saveSVG().');
}
const MAP_UNITS = [0, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
class GLBackend {
  constructor(canvas, opts = {}) {
    if (_isHuge(canvas)) _readMaxSide();
    // preserveDrawingBuffer: canvas content survives between frames (accumulation, as in p5).
    // Offscreen buffers (createGraphics) use alpha so they can be transparent.
    const gl = canvas.getContext('webgl2', {
      antialias: opts.antialias !== false,
      alpha: !!opts.offscreen,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      stencil: true, // clip()
      powerPreference: 'high-performance'
    });
    if (!gl) throw _noContext(canvas, opts);
    this.gl = gl;
    this.name = 'webgl2';
    this.ready = true;
    this._texCache = new Map();  // element -> { tex, w, h, ver, used }
    this._geos = new Map(); this._p3 = new Map(); this._samp = new Map(); this._bound = new Set();      // geometries that have buffers in this context
    this._tick = 0;

    // 2D program (batch with per-vertex color)
    this.p2d = this._prog(VS_2D, FS_2D);
    this.vbo2d = gl.createBuffer();
    this.vao2d = gl.createVertexArray();
    gl.bindVertexArray(this.vao2d);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo2d);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    gl.bindVertexArray(null);

    // Textured quad program (for image())
    this.pTex = this._prog(VS_TEX, FS_TEX);
    this.vboTex = gl.createBuffer();
    this.vaoTex = gl.createVertexArray();
    gl.bindVertexArray(this.vaoTex);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboTex);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);

    // Program 3D (lit)
    this._mesh3(_LOOK0.V); // the plain variant is compiled right away
    this.pDepth = null; // created the first time shadows() is used
    this._sm = {}; this._noPt = new Float32Array(8).fill(-1);
    this._shadowTex('map', 1, 1); this._shadowTex('cube', 1, 1); // the shadow sampler must always have a valid texture
    this._white = gl.createTexture();
    for (const u of [gl.TEXTURE2, gl.TEXTURE4, gl.TEXTURE0]) { gl.activeTexture(u); gl.bindTexture(gl.TEXTURE_2D, this._white); }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this._aniso = gl.getExtension('EXT_texture_filter_anisotropic');

    // Every shader outputs premultiplied color -> correct "over" blending,
    // including the alpha channel of transparent buffers. Same as the WebGPU pipeline.
    gl.enable(gl.BLEND);
    this._bm = null; this.blend('blend');
  }

  _prog(vsSrc, fsSrc) {
    const gl = this.gl;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error('grafika.js shader error:\n' + gl.getShaderInfoLog(sh));
      }
      return sh;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('grafika.js link error:\n' + gl.getProgramInfoLog(p));
    }
    p._loc = {};
    return p;
  }

  _u(p, name) {
    if (!(name in p._loc)) p._loc[name] = this.gl.getUniformLocation(p, name);
    return p._loc[name];
  }

  // color: clear the color (only on background()/clear()/resize); depth: the 3D z-buffer.
  clear(c, color, depth) {
    const gl = this.gl;
    const a = c[3] === undefined ? 1 : c[3];
    gl.clearColor(c[0] * a, c[1] * a, c[2] * a, a);
    const bits = (color ? gl.COLOR_BUFFER_BIT : 0) | (depth ? gl.DEPTH_BUFFER_BIT : 0);
    if (bits) gl.clear(bits);
  }

  blend(bm) {
    if (this._bm === bm) return;
    this._bm = bm;
    const gl = this.gl, F = { zero: gl.ZERO, one: gl.ONE, dst: gl.DST_COLOR, 'one-minus-src': gl.ONE_MINUS_SRC_COLOR, 'one-minus-src-alpha': gl.ONE_MINUS_SRC_ALPHA };
    gl.blendFuncSeparate(...BLEND[bm].map(f => F[f]));
  }

  // One upload per vertex kind per frame, then draws in order (same as the WebGPU path).
  render2D(segments, proj) {
    const gl = this.gl, { col, tex, draws } = pack2DSegments(segments);
    if (col.length) { gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo2d); gl.bufferData(gl.ARRAY_BUFFER, col, gl.DYNAMIC_DRAW); }
    if (tex.length) { gl.bindBuffer(gl.ARRAY_BUFFER, this.vboTex); gl.bufferData(gl.ARRAY_BUFFER, tex, gl.DYNAMIC_DRAW); }
    let cur = -1;
    const use2d = () => { gl.useProgram(this.p2d); gl.bindVertexArray(this.vao2d); gl.uniformMatrix4fv(this._u(this.p2d, 'uProj'), false, proj); cur = 0; };
    for (const d of draws) {
      if (d.k === 2) { // stencil: a pixel passes when every shape in the chain covers it
        if (!d.chain.length) { gl.disable(gl.STENCIL_TEST); continue; }
        gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); gl.colorMask(false, false, false, false);
        use2d(); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
        d.chain.forEach((m, i) => { gl.stencilFunc(gl.EQUAL, i, 255); if (m.count) gl.drawArrays(gl.TRIANGLES, m.first, m.count); });
        gl.stencilFunc(gl.EQUAL, d.chain.length, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.colorMask(true, true, true, true);
        continue;
      }
      this.blend(d.bm);
      if (cur !== d.k) {
        const p = d.k ? this.pTex : this.p2d;
        gl.useProgram(p);
        gl.bindVertexArray(d.k ? this.vaoTex : this.vao2d);
        gl.uniformMatrix4fv(this._u(p, 'uProj'), false, proj);
        if (d.k) { gl.activeTexture(gl.TEXTURE0); gl.uniform1i(this._u(p, 'uTex'), 0); }
        cur = d.k;
      }
      if (d.k) this.texture(d.el);
      gl.drawArrays(gl.TRIANGLES, d.first, d.count);
    }
    gl.disable(gl.STENCIL_TEST);
    gl.bindVertexArray(null);
  }

  // Returns the WebGLTexture for an element (and leaves it bound to the active unit).
  // Uploaded again when the size or the content version of the element changes.
  texture(el, mip = false, wrap = false) {
    const gl = this.gl;
    let e = this._texCache.get(el);
    if (!e) {
      e = { tex: gl.createTexture(), w: -1, h: -1, ver: NaN, wrap: false };
      gl.bindTexture(gl.TEXTURE_2D, e.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this._texCache.set(el, e);
    }
    e.used = this._tick;
    gl.bindTexture(gl.TEXTURE_2D, e.tex);
    const [w, h] = _elementSize(el), ver = _elementVersion(el);
    if (e.w !== w || e.h !== h || e.ver !== ver) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, w && h ? _fitElement(el, w, h, gl.getParameter(gl.MAX_TEXTURE_SIZE), this.warn).src : el);
      e.w = w; e.h = h; e.ver = ver; e.mip = false;
    }
    if (e.wrap !== wrap) {
      const w = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
      e.wrap = wrap;
    }
    if (mip && this._aniso && !e.aniso) { // floors seen at a grazing angle stay sharp
      gl.texParameterf(gl.TEXTURE_2D, this._aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this._aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      e.aniso = true;
    }
    if (mip && !e.mip) { // 3D textures: mipmaps so distant/tilted surfaces do not flicker
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      e.mip = true;
    } else if (!mip && e.mip) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      e.mip = false;
    }
    return e.tex;
  }

  _shadowTex(slot, size, layers) {
    const old = this._sm[slot];
    if (old && old.size === size && old.layers >= layers) return old;
    const gl = this.gl, unit = slot === 'map' ? gl.TEXTURE1 : gl.TEXTURE3;
    if (old) { gl.deleteTexture(old.tex); gl.deleteFramebuffer(old.fbo); }
    const tex = gl.createTexture(), fbo = gl.createFramebuffer(), T = gl.TEXTURE_2D_ARRAY;
    gl.activeTexture(unit);
    gl.bindTexture(T, tex);
    gl.texStorage3D(T, 1, gl.DEPTH_COMPONENT24, size, size, layers);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(T, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, tex, 0, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    return (this._sm[slot] = { tex, fbo, size, layers });
  }

  renderShadows(cmds, L, opt) {
    const J = _shadowJobs(cmds, L, opt, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE), false);
    if (!J) return null;
    const gl = this.gl, groups = this.group(cmds, true);
    const draw = (sm, vps) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, sm.fbo);
      gl.viewport(0, 0, sm.size, sm.size);
      vps.forEach((vp, i) => {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, sm.tex, 0, i);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        const mark = {}; // light matrices are sent once per program per layer
        for (const g of groups) {
          const c = g.c, own = c.sh && c.sh.displace && this._mesh3(c.lk.V, c.sh, true), p = own || this._mesh3(c.lk.V, null, true);
          gl.useProgram(p);
          if (p._vp !== mark) { p._vp = mark; gl.uniformMatrix4fv(this._u(p, 'uM'), false, vp); }
          this._setLook(p, c);
          if (own) { this._userUniforms(p, c, p._free); gl.uniform1f(this._u(p, 'gfx_eps'), _geomEps(c.geom)); }
          this._instanced(g);
        }
      });
    };
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 4);
    if (J.vps.length) draw(this._shadowTex('map', J.N, J.vps.length), J.vps);
    if (J.cube) draw(this._shadowTex('cube', J.n, 6), J.cube);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    this._unbind();
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return J.out;
  }

  // Release textures and geometries unused for ~2 seconds. Without this, changing text,
  // animated toruses, or a new mesh every frame would leak GPU memory.
  sweep() {
    if (++this._tick % 60) return;
    const gl = this.gl, old = this._tick - 120;
    for (const [el, e] of this._texCache) if (e.used < old) { gl.deleteTexture(e.tex); this._texCache.delete(el); }
    for (const [g, e] of this._geos) if (e.used < old) {
      gl.deleteVertexArray(e.vao); for (const b of e.bufs) gl.deleteBuffer(b);
      if (e.lines) { gl.deleteVertexArray(e.lines.vao); gl.deleteBuffer(e.lines.buf); }
      this._geos.delete(g);
    }
  }

  _geom(geom) {
    const gl = this.gl, old = this._geos.get(geom);
    if (old) {
      old.used = this._tick;
      if (old.ver !== geom._ver) { // new pose: refill only positions and normals
        old.ver = geom._ver;
        [geom.positions, geom.normals].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, old.bufs[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); });
        if (old.lines) { gl.deleteVertexArray(old.lines.vao); gl.deleteBuffer(old.lines.buf); old.lines = null; }
      }
      return old;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bufs = [];
    const attach = (data, loc, size) => {
      const b = gl.createBuffer(); bufs.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    attach(geom.positions, 0, 3);
    attach(geom.normals, 1, 3);
    attach(geom.uvs, 2, 2);
    if (!geom.uvs2) { gl.enableVertexAttribArray(10); gl.vertexAttribPointer(10, 2, gl.FLOAT, false, 0, 0); } // no second UV set: use the first
    if (geom.colors) attach(geom.colors, 3, 4);
    if (geom.uvs2) attach(geom.uvs2, 10, 2);
    for (let l = 4; l <= 9; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    const ib = gl.createBuffer(); bufs.push(ib);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const e = { vao, bufs, ver: geom._ver, used: this._tick, count: geom.indices.length,
      type: geom.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
    this._geos.set(geom, e);
    return e;
  }

  // Grouping happens in _groupCmds(); this only uploads.
  group(cmds, merge) {
    const { out, data } = _groupCmds(cmds, merge);
    // Small buffers used in turn; every group() in one frame uses a different buffer.
    const gl = this.gl;
    this._inst = this._inst || { list: [], i: 0 };
    const buf = this._inst.list[this._inst.i] || (this._inst.list[this._inst.i] = gl.createBuffer());
    this._inst.i = (this._inst.i + 1) % 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    for (const g of out) g.buf = buf;
    return out;
  }
  _instanced(g) {
    const gl = this.gl, q = this._geom(g.c.geom);
    gl.bindVertexArray(q.vao);
    if (!g.c.geom.colors) gl.vertexAttrib4f(3, 1, 1, 1, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buf);
    for (let i = 0; i < 6; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 96, g.at + i * 16);
    gl.drawElementsInstanced(gl.TRIANGLES, q.count, q.type, 0, g.list.length);
  }

  // Program for a user shader; compile errors carry the user's own line numbers.
  /* Mesh program for variant K, with or without a user shader. Units 1, 3, 4 belong to shadows and environment. */
  _mesh3(K, sh, depth) {
    const id = (depth ? 'd|' : 'm|') + K.key;
    if (sh) return this._userProg(sh, id, K, depth);
    let p = this._p3.get(id);
    if (!p) this._p3.set(id, p = this._units(this._prog(_vs3(K, null, depth), depth ? _fsDepth3(K) : _fs3(K, null)), K));
    return p;
  }
  _units(p, K) {
    const gl = this.gl; gl.useProgram(p);
    K.list.forEach((s, i) => gl.uniform1i(this._u(p, 't_' + s), MAP_UNITS[i]));
    p._free = MAP_UNITS.slice(K.n); return p;
  }
  _sampler(code) { // wrap u, wrap v, filter
    const gl = this.gl; let q = this._samp.get(code); if (q) return q;
    const W = { r: gl.REPEAT, c: gl.CLAMP_TO_EDGE, m: gl.MIRRORED_REPEAT }, f = code[2];
    this._samp.set(code, q = gl.createSampler());
    gl.samplerParameteri(q, gl.TEXTURE_WRAP_S, W[code[0]]); gl.samplerParameteri(q, gl.TEXTURE_WRAP_T, W[code[1]]);
    gl.samplerParameteri(q, gl.TEXTURE_MAG_FILTER, f === 'l' ? gl.LINEAR : gl.NEAREST);
    gl.samplerParameteri(q, gl.TEXTURE_MIN_FILTER, f === 'N' ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
    if (f === 'l' && this._aniso) gl.samplerParameterf(q, this._aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this._aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return q;
  }
  _setLook(p, c) {
    const gl = this.gl, lk = c.lk;
    if (p._lk !== lk) { p._lk = lk; gl.uniform4fv(this._u(p, 'uUV[0]'), lk.uv); gl.uniform4fv(this._u(p, 'uMp[0]'), lk.mp); }
    if (lk.V.proj) { const b = _bounds(c.geom); gl.uniform3f(this._u(p, 'uBMin'), b[0], b[1], b[2]); gl.uniform3f(this._u(p, 'uBSize'), b[3] - b[0], b[4] - b[1], b[5] - b[2]); }
    lk.slots.forEach((q, i) => { const u = MAP_UNITS[i]; gl.activeTexture(gl.TEXTURE0 + u); this.texture(q.el, true, true); gl.bindSampler(u, this._sampler(q.samp)); this._bound.add(u); });
    gl.activeTexture(gl.TEXTURE0);
  }
  // Samplers override texture settings, so they must be unbound before the unit is used elsewhere.
  _unbind() { for (const u of this._bound) this.gl.bindSampler(u, null); this._bound.clear(); }

  _userProg(sh, kind, K, depth) {
    let P = sh._gl.get(this); if (!P) sh._gl.set(this, P = {});
    if (P[kind] !== undefined) return P[kind];
    try {
      if (kind === 'effect') P.effect = this._prog(VS_FILTER, _effectSource(sh));
      else P[kind] = this._units(this._prog(_vs3(K, sh, depth), depth ? _fsDepth3(K) : _fs3(K, sh)), K);
    } catch (e) {
      P[kind] = null;
      const own = sh.check();
      if (own && !own.unsupported) { sh.error = 'line ' + Math.max(1, own.line) + ': ' + own.message; return null; }
      const list = [...String(e.message).matchAll(/ERROR: \d+:(\d+): ([^\n]*)/g)].map(m => (+m[1] < 10000 ? 'line ' + m[1] + ': ' : '') + m[2]);
      sh.error = (list.length ? list.slice(0, 3).join('; ') : e.message).slice(0, 500);
    }
    return P[kind];
  }
  // Uniform values were already validated in Grafika._uniforms.
  _userUniforms(p, c, units = [8, 9, 10, 11, 12, 13, 14, 15]) {
    const gl = this.gl, B = c.shb;
    gl.uniform1f(this._u(p, 'time'), B.time); gl.uniform1f(this._u(p, 'frame'), B.frame);
    gl.uniform2f(this._u(p, 'resolution'), B.w, B.h); gl.uniform2f(this._u(p, 'mouse'), B.mx, B.my);
    let ui = 0;
    for (const [k, [type, v]] of Object.entries(c.shu)) {
      const l = this._u(p, k);
      if (type === 'sampler2D') {
        const unit = units[ui++];
        if (unit === undefined) { if (this.warn) this.warn('W_TEXTURE_SLOTS', 'shader', 'too many textures on one object; uniform "' + k + '" ignored', 'One object can use at most 13 maps and images.'); continue; }
        if (this._bound.has(unit)) gl.bindSampler(unit, null);
        gl.activeTexture(gl.TEXTURE0 + unit); if (v) this.texture(v, true, true); else gl.bindTexture(gl.TEXTURE_2D, this._white);
        if (l) gl.uniform1i(l, unit); gl.activeTexture(gl.TEXTURE0);
      } else if (l) type === 'int' || type === 'bool' ? gl.uniform1i(l, v[0]) : gl['uniform' + v.length + 'fv'](l, v);
    }
  }

  _shared(p, S) { // tone and environment, for objects and the sky
    const gl = this.gl;
    gl.uniform1i(this._u(p, 'uTone'), S.tone ? (S.tone.mode === 'linear' ? 2 : 1) : 0); gl.uniform1f(this._u(p, 'uExpo'), S.tone ? S.tone.exposure : 1);
    gl.uniform1i(this._u(p, 'uEnv'), 4); gl.bindSampler(4, this._sampler('rcl')); // a pole must not blend into the opposite pole
    let lod = 0;
    gl.activeTexture(gl.TEXTURE4);
    const hdr = S.env && S.env.src.hdr;
    gl.uniform1f(this._u(p, 'uHdr'), hdr ? 1 : 0);
    if (hdr) { this._hdrTex(hdr); lod = hdr._levels.length + 0.5; gl.uniform3fv(this._u(p, 'uSH[0]'), hdr._sh); }
    else if (S.env) { this.texture(S.env.src.el, true, true); lod = Math.log2(Math.max(..._elementSize(S.env.src.el))); }
    else gl.bindTexture(gl.TEXTURE_2D, this._white);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform4f(this._u(p, 'uEnvI'), S.env ? 1 : 0, S.env ? S.env.intensity : 0, lod, S.env ? S.env.rot : 0);
  }
  _hdrTex(img) {
    const gl = this.gl; let e = this._texCache.get(img);
    if (e) { e.used = this._tick; gl.bindTexture(gl.TEXTURE_2D, e.tex); return; }
    e = { tex: gl.createTexture(), used: this._tick }; this._texCache.set(img, e);
    gl.bindTexture(gl.TEXTURE_2D, e.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const L = img._levels; L.forEach((q, i) => gl.texImage2D(gl.TEXTURE_2D, i, gl.RGBA16F, q.w, q.h, 0, gl.RGBA, gl.HALF_FLOAT, q.half));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, L.length - 1);
  }
  drawSky(view, proj, S) {
    const gl = this.gl, p = this.pSky || (this.pSky = this._prog(VS_SKY, FS_SKY));
    const v = M4.clone(view); v[12] = v[13] = v[14] = 0;
    this.blend('blend');
    gl.useProgram(p); this._shared(p, S);
    gl.uniformMatrix4fv(this._u(p, 'uInv'), false, M4.invert(M4.mul(proj, v)));
    gl.bindVertexArray(this._empty || (this._empty = gl.createVertexArray()));
    gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
  }

  // Camera, lights, fog: once per frame, not per object.
  beginMeshes(...a) { this._scene = a; this._sceneId = (this._sceneId || 0) + 1; }
  _begin(p) {
    if (p._scene === this._sceneId) return;
    p._scene = this._sceneId;
    const [view, proj, L, eye, S] = this._scene;
    const gl = this.gl, u = (n) => this._u(p, n);
    gl.useProgram(p);
    this._shared(p, S);
    gl.uniformMatrix4fv(u('uView'), false, view);
    gl.uniformMatrix4fv(u('uProj'), false, proj);
    gl.uniform4f(u('uEye'), eye[0], eye[1], eye[2], proj[15]); // proj[15]: 1 for ortho(), 0 for perspective()
    gl.uniform1i(u('uSMap'), 1); gl.uniform1i(u('uPMap'), 3);
    this._litOn = L.on || !!S.env; p._lit = null;
    gl.uniform1i(u('uNDir'), L.nDir); gl.uniform1i(u('uNPoint'), L.nPt);
    gl.uniform3fv(u('uAmbient'), L.ambient); gl.uniform3fv(u('uSky'), L.sky); gl.uniform3fv(u('uGround'), L.ground);
    if (L.nDir) { gl.uniform3fv(u('uDirDir[0]'), L.dirDir); gl.uniform3fv(u('uDirCol[0]'), L.dirCol); }
    if (L.nPt) {
      gl.uniform3fv(u('uPtPos[0]'), L.ptPos); gl.uniform3fv(u('uPtCol[0]'), L.ptCol);
      gl.uniform4fv(u('uPtCone[0]'), L.ptCone); gl.uniform1fv(u('uPtIn[0]'), L.ptIn);
    }
    const m = L.map;
    gl.uniform1f(u('uShadow'), m ? m.strength : 0); gl.uniform1f(u('uSoft'), m ? m.soft : 0);
    gl.uniform1i(u('uDirSh'), m ? m.dir : -1); gl.uniform1fv(u('uPtSh[0]'), m ? m.pt : this._noPt);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this._sm.map.tex);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this._sm.cube.tex);
    gl.activeTexture(gl.TEXTURE0);
    if (m) {
      gl.uniformMatrix4fv(u('uSMat[0]'), false, m.mats); gl.uniform2fv(u('uSTex[0]'), m.tex);
      if (m.pmats) { gl.uniformMatrix4fv(u('uPMat[0]'), false, m.pmats); gl.uniform2fv(u('uPTex'), m.ptex); }
    }
    const f = S.fog;
    gl.uniform4f(u('uFog'), ...(f ? [...f.color.slice(0, 3), f.near] : [0, 0, 0, 0])); gl.uniform1f(u('uFogFar'), f ? f.far : 0);
  }

  drawGroup(g) {
    const gl = this.gl, c = g.c, own = c.sh && this._mesh3(c.lk.V, c.sh), p = own || this._mesh3(c.lk.V);
    this._begin(p);
    const lit = this._litOn && !c.flat;
    gl.useProgram(p);
    this._setLook(p, c);
    if (own) { this._userUniforms(p, c, p._free); gl.uniform1f(this._u(p, 'gfx_eps'), _geomEps(c.geom)); }
    this.blend(c.bm);
    if (p._lit !== lit) { gl.uniform1i(this._u(p, 'uLit'), lit ? 1 : 0); p._lit = lit; }
    gl.uniform3fv(this._u(p, 'uEmis'), c.emis);
    if (c.face) { gl.enable(gl.CULL_FACE); gl.frontFace(c.face > 0 ? gl.CCW : gl.CW); }
    this._instanced(g);
    if (c.face) { gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW); }
  }

  // 3D lines and wireframes. Points of free lines are already in world space.
  drawLines(c, vp, res) {
    const gl = this.gl, p = this.pLine || (this.pLine = this._prog(VS_LINE, FS_LINE));
    const setup = (vao, buf) => {
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (let l = 0; l < 2; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 24, l * 12); gl.vertexAttribDivisor(l, 1); }
    };
    let n;
    if (c.geom) {
      const q = this._geom(c.geom);
      if (!q.lines) {
        const e = _edges(c.geom);
        q.lines = { vao: gl.createVertexArray(), buf: gl.createBuffer(), n: e.length / 6 };
        setup(q.lines.vao, q.lines.buf);
        gl.bufferData(gl.ARRAY_BUFFER, e, gl.STATIC_DRAW);
      }
      gl.bindVertexArray(q.lines.vao); n = q.lines.n;
    } else {
      if (!this._ln) { this._ln = { vao: gl.createVertexArray(), buf: gl.createBuffer() }; setup(this._ln.vao, this._ln.buf); }
      gl.bindVertexArray(this._ln.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this._ln.buf);
      gl.bufferData(gl.ARRAY_BUFFER, c.pts, gl.DYNAMIC_DRAW); n = c.pts.length / 6;
    }
    this.blend(c.bm);
    gl.useProgram(p);
    gl.uniformMatrix4fv(this._u(p, 'uMVP'), false, c.geom ? M4.mul(vp, c.model) : vp);
    gl.uniform2f(this._u(p, 'uRes'), gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(this._u(p, 'uW'), Math.max(1, c.width));
    gl.uniform4fv(this._u(p, 'uCol'), c.color);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
  }

  putPixels(data, w, h) { // write pixels as they are (premultiplied, bottom row first)
    const gl = this.gl;
    if (!this._ftex) this._ftex = [gl.createTexture(), gl.createTexture()];
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this._ftex[0]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.filter([[12]], w, h, true);
  }

  /* Screen filter: copy the canvas to a texture and draw it back through a shader. Works in 2D and 3D. */
  filter(passes, w, h, keep) { // keep: the content of _ftex[0] is already prepared
    const gl = this.gl, p = this.pFilter || (this.pFilter = this._prog(VS_FILTER, FS_FILTER));
    const alpha = gl.getContextAttributes().alpha;
    if (!this._ftex) this._ftex = [gl.createTexture(), gl.createTexture()];
    const grab = (i) => {
      gl.activeTexture(i ? gl.TEXTURE2 : gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._ftex[i]);
      if (!keep) gl.copyTexImage2D(gl.TEXTURE_2D, 0, alpha ? gl.RGBA : gl.RGB, 0, 0, w, h, 0);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.activeTexture(gl.TEXTURE0);
    };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.viewport(0, 0, w, h);
    gl.useProgram(p);
    gl.uniform1i(this._u(p, 'uSrc'), 0); gl.uniform1i(this._u(p, 'uKeep'), 2);
    gl.uniform2f(this._u(p, 'uPx'), 1 / w, 1 / h);
    gl.bindVertexArray(this._empty || (this._empty = gl.createVertexArray()));
    if (passes.some(q => q[0] === 7)) grab(1); else { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this._white); gl.activeTexture(gl.TEXTURE0); }
    for (const [kind, a, b, c] of passes) {
      grab(0);
      if (kind === 'user') { // a = program, b = { shu, shb }
        gl.useProgram(a); gl.uniform1i(this._u(a, 'gfx_src'), 0); this._userUniforms(a, b);
        gl.drawArrays(gl.TRIANGLES, 0, 3); gl.useProgram(p); continue;
      }
      gl.uniform1i(this._u(p, 'uKind'), kind); gl.uniform4f(this._u(p, 'uA'), a || 0, b || 0, c || 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.enable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}

const VS_FILTER = `#version 300 es
out vec2 vUV;
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vUV = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS_FILTER = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 o;
uniform sampler2D uSrc, uKeep; uniform vec2 uPx; uniform int uKind; uniform vec4 uA;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 c = texture(uSrc, vUV); // premultiplied
  if (uKind == 0) { // one-directional Gaussian blur: direction (x, y), sigma in pixels
    float st = max(uA.x, uA.y), s = uA.z / st, sum = 1.0; vec4 acc = c; // st = distance between samples
    int n = int(min(ceil(s * 3.0), 96.0));
    for (int i = 1; i <= 96; i++) {
      if (i > n) break;
      float w = exp(-0.5 * float(i * i) / (s * s)); vec2 d = uA.xy * uPx * float(i);
      acc += (texture(uSrc, vUV + d) + texture(uSrc, vUV - d)) * w; sum += 2.0 * w;
    }
    o = acc / sum; return;
  }
  if (uKind == 12) { o = c; return; }
  vec3 k = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
  if (uKind == 1) k = mix(k, vec3(lum(k)), uA.x);
  else if (uKind == 2) k = mix(k, 1.0 - k, uA.x);
  else if (uKind == 3) k = vec3(step(uA.x, lum(k)));
  else if (uKind == 4) k = floor(k * uA.x * 0.99999) / (uA.x - 1.0);
  else if (uKind == 5) k = (k - 0.5) * uA.y + 0.5 + uA.x - 1.0;
  else if (uKind == 6) k = max(k - uA.x, 0.0) / max(1.0 - uA.x, 0.001);          // keep the bright parts (bloom)
  else if (uKind == 7) { vec4 b = texture(uKeep, vUV); vec3 s = c.rgb * uA.x; o = vec4(b.rgb + s * (1.0 - clamp(b.rgb, 0.0, 1.0)), max(b.a, min(1.0, lum(s)))); return; }
  else if (uKind == 8) k += (hash(gl_FragCoord.xy + uA.y * 71.0) - 0.5) * uA.x;
  else if (uKind == 9) { vec2 d = (vUV - 0.5) * 1.414; k *= 1.0 - uA.x * smoothstep(0.35, 1.0, length(d)); }
  else if (uKind == 10) { vec2 q = (floor(gl_FragCoord.xy / uA.x) + 0.5) * uA.x * uPx; c = texture(uSrc, q); k = c.a > 0.0 ? c.rgb / c.a : vec3(0.0); }
  else if (uKind == 11) { float l = lum(k); k = mix(vec3(l), k, uA.x); }
  o = vec4(clamp(k, 0.0, 1.0) * c.a, c.a);
}`;

/*
 * Custom shaders: the user writes one or two GLSL functions, the rest (lights, shadows, fog,
 * instancing) is still done by grafika.js.
 *   vec4 effect(vec2 uv, vec4 color)          -> filter(sh, {...}) for the whole canvas
 *   void surface(inout Surface s)             -> shader(sh, {...}) for 3D objects
 *   vec3 displace(vec3 p, vec3 n, vec2 uv)    -> moves vertices of 3D objects (same units as box()/sphere())
 */
const SH_TYPES = { __proto__: null, float: 1, int: 1, bool: 1, vec2: 2, vec3: 3, vec4: 4, sampler2D: 0 };
/* =========================================================================
 * GLSL -> WGSL
 * User shaders are written in GLSL; WebGPU only accepts WGSL. This translator parses the code,
 * checks its types, then writes WGSL. The same check is used by `check` in Node, so shader
 * mistakes are found without a GPU. Unknown GLSL features are marked `unsupported`
 * (not a user mistake): on WebGPU the sketch then moves to WebGL2.
 * ========================================================================= */
class GlslError extends Error {
  constructor(message, line, unsupported) { super(message); this.line = line; this.unsupported = !!unsupported; }
}
const GT = (() => { // types: [components, base type, WGSL name]
  const T = { __proto__: null, float: [1, 'float', 'f32'], int: [1, 'int', 'i32'], uint: [1, 'uint', 'u32'], bool: [1, 'bool', 'bool'] };
  for (const n of [2, 3, 4]) { T['vec' + n] = [n, 'float', `vec${n}<f32>`]; T['ivec' + n] = [n, 'int', `vec${n}<i32>`]; T['uvec' + n] = [n, 'uint', `vec${n}<u32>`]; T['bvec' + n] = [n, 'bool', `vec${n}<bool>`]; }
  return T;
})();
const GM = { __proto__: null, mat2: 2, mat3: 3, mat4: 4 };
const _vecOf = (base, n) => n === 1 ? base : ({ float: '', int: 'i', uint: 'u', bool: 'b' })[base] + 'vec' + n;
const _glslRe = /\s+|(\d+\.\d*(?:[eE][+-]?\d+)?[fF]?|\.\d+(?:[eE][+-]?\d+)?[fF]?|\d+[eE][+-]?\d+[fF]?)|(0[xX][\da-fA-F]+[uU]?|\d+[uU]?)|([A-Za-z_]\w*)|(<<=|>>=|\+\+|--|<=|>=|==|!=|&&|\|\||\^\^|<<|>>|[-+*/%&|^]=|[-+*/%<>=!&|^~?:;,.(){}[\]])/y;

function _glslTokens(src, line0 = 1) {
  const text = src.replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, m => m.replace(/[^\n]/g, ' ')).replace(/\\\r?\n/g, ' '), raw = [];
  const scan = (s, line) => {
    const out = []; _glslRe.lastIndex = 0;
    while (_glslRe.lastIndex < s.length) {
      const at = _glslRe.lastIndex, m = _glslRe.exec(s);
      if (!m) throw new GlslError('unknown character: ' + s[at], line);
      if (m[1]) out.push({ k: 'f', v: m[1], line }); else if (m[2]) out.push({ k: 'i', v: m[2], line }); else if (m[3]) out.push({ k: 'n', v: m[3], line }); else if (m[4]) out.push({ k: 'p', v: m[4], line });
    }
    return out;
  };
  text.split('\n').forEach((s, i) => {
    const line = line0 + i, d = /^\s*#\s*(\w*)\s*(.*)$/.exec(s);
    if (!d) { raw.push(...scan(s, line)); return; }
    if (['', 'pragma', 'extension', 'line'].includes(d[1])) return;
    if (d[1] === 'undef') { raw.push({ dir: 'undef', name: d[2].trim() }); return; }
    if (['ifdef', 'ifndef', 'else', 'endif'].includes(d[1])) { raw.push({ dir: d[1], name: d[2].trim(), line }); return; }
    if (d[1] !== 'define') throw new GlslError('#' + d[1] + ' cannot be translated yet', line, true);
    const q = /^(\w+)(\(([^)]*)\))?\s*(.*)$/.exec(d[2]); if (!q) throw new GlslError('incomplete #define', line);
    raw.push({ dir: 'define', name: q[1], args: q[2] ? q[3].split(',').map(x => x.trim()).filter(Boolean) : null, body: scan(q[4], line) });
  });
  // Macros expand within a fixed budget: nested macros could produce billions of tokens.
  let budget = 3e5; const table = new Map(['GL_ES', 'GL_FRAGMENT_PRECISION_HIGH'].map(n => [n, { args: null, body: [{ k: 'i', v: '1' }] }])), out = [], cond = [];
  const expand = (list, hide, sink) => {
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.dir === 'ifdef' || t.dir === 'ifndef') { cond.push(table.has(t.name) === (t.dir === 'ifdef')); continue; }
      if (t.dir === 'else' || t.dir === 'endif') { if (!cond.length) throw new GlslError('#' + t.dir + ' without #ifdef', t.line); const c = cond.pop(); if (t.dir === 'else') cond.push(!c); continue; }
      if (cond.includes(false)) continue;
      if (t.dir) { if (t.dir === 'define') table.set(t.name, t); else table.delete(t.name); continue; }
      if (--budget < 0) throw new GlslError('macros are too large', t.line);
      const M = t.k === 'n' && !hide.has(t.v) && table.get(t.v);
      if (!M || (M.args && !(list[i + 1] && list[i + 1].v === '('))) { sink.push(t); continue; }
      let body = M.body;
      if (M.args) {
        const args = [[]]; let d = 0; i++;
        for (i++; ; i++) {
          const q = list[i]; if (!q) throw new GlslError('macro ' + t.v + ' is not closed', t.line);
          if (q.v === ')' && d === 0) break;
          if (q.v === '(') d++; else if (q.v === ')') d--;
          if (q.v === ',' && d === 0) args.push([]); else args[args.length - 1].push(q);
        }
        if (M.args.length && args.length !== M.args.length) throw new GlslError('macro ' + t.v + ' needs ' + M.args.length + ' argument(s)', t.line);
        const vals = args.map(a => { const s = []; expand(a, hide, s); return s; });
        body = body.flatMap(b => { const k = b.k === 'n' ? M.args.indexOf(b.v) : -1; if (k < 0) return [b]; if ((budget -= vals[k].length) < 0) throw new GlslError('macros are too large', t.line); return vals[k]; });
      }
      expand(body.map(b => ({ ...b, line: t.line })), new Set(hide).add(t.v), sink);
    }
  };
  expand(raw, new Set(), out);
  if (cond.length) throw new GlslError('#ifdef is not closed with #endif', line0 > 0 ? text.split('\n').length : 1);
  return out;
}

class GlslParser {
  constructor(tokens, structs) { this.T = tokens; this.i = 0; this.structs = structs; this.items = []; this.end = tokens.length ? tokens[tokens.length - 1].line : 1; }
  get t() { return this.T[this.i] || { k: 'end', v: 'end of code', line: this.end }; }
  bad(m, unsup) { throw new GlslError(m, this.t.line, unsup); }
  is(v) { const t = this.t; return t.v === v && t.k !== 'end'; }
  eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
  need(v) { if (!this.eat(v)) { const p = this.T[this.i - 1]; throw new GlslError('expected "' + v + '" before "' + this.t.v + '"', v === ';' && p ? p.line : this.t.line); } }
  name() { const t = this.t; if (t.k !== 'n') this.bad('expected a name, found "' + t.v + '"'); this.i++; return t.v; }
  isType(k = 0) { const t = this.T[this.i + k]; return !!t && t.k === 'n' && (t.v in GT || t.v in GM || t.v === 'void' || t.v === 'sampler2D' || this.structs.has(t.v)); }
  type() { const t = this.name(); if (!(t in GT || t in GM || t === 'void' || t === 'sampler2D' || this.structs.has(t))) { this.i--; this.bad(/^(mat\dx\d|sampler|isampler|usampler)/.test(t) ? 'type ' + t + ' cannot be translated yet' : 'unknown type: ' + t, /^(mat\dx\d|sampler|isampler|usampler)/.test(t)); } return t; }
  quals() { const q = new Set(); while (['const', 'uniform', 'in', 'out', 'inout', 'lowp', 'mediump', 'highp', 'precise', 'flat', 'smooth', 'invariant'].includes(this.t.v)) { q.add(this.t.v); this.i++; } return q; }
  dims(t) { if (!this.eat('[')) return t; if (this.is(']')) { this.i++; return t + '[]'; } const e = this.ternary(); this.need(']'); return { base: t, n: e }; }

  program() {
    while (this.t.k !== 'end') {
      if (this.eat(';')) continue;
      if (this.eat('precision')) { this.name(); this.name(); this.need(';'); continue; }
      if (this.is('struct')) { this.struct(); continue; }
      const line = this.t.line, q = this.quals(), t = this.dims(this.type());
      if (this.eat(';')) continue;
      const n = this.name();
      if (this.is('(')) { this.items.push(this.fn(n, t, line)); continue; }
      if (q.has('in') || q.has('out')) this.bad('in/out outside a function is not used here');
      this.items.push({ g: 'var', q, ...this.vars(t, n, line) });
    }
    return this.items;
  }
  struct() {
    const line = this.t.line; this.i++; const n = this.name(), f = []; this.need('{');
    while (!this.eat('}')) { this.quals(); const t = this.type(); do { const k = this.name(); f.push([k, this.dims(t)]); } while (this.eat(',')); this.need(';'); }
    this.need(';'); this.structs.set(n, null); this.items.push({ g: 'struct', n, f, line });
  }
  vars(t, first, line) { // declaration up to ';'
    const list = []; let n = first;
    for (;;) { const tt = this.dims(t); list.push({ n, t: tt, init: this.eat('=') ? this.assign() : null }); if (!this.eat(',')) break; n = this.name(); }
    this.need(';'); return { s: 'decl', list, line };
  }
  fn(n, ret, line) {
    const P = []; this.need('(');
    if (this.is('void') && this.T[this.i + 1]?.v === ')') this.i++;
    if (!this.is(')')) do { const q = this.quals(), t = this.type(), k = this.t.k === 'n' ? this.name() : '_' + P.length; P.push({ n: k, t: this.dims(t), out: q.has('inout') ? 2 : q.has('out') ? 1 : 0 }); } while (this.eat(','));
    this.need(')');
    if (this.eat(';')) return { g: 'proto', n, ret, P, line };
    return { g: 'fn', n, ret, P, body: this.block(), line };
  }
  block() { const line = this.t.line, L = []; this.need('{'); while (!this.eat('}')) { if (this.t.k === 'end') this.bad('the brace "{" on line ' + line + ' is not closed'); L.push(this.stmt()); } return { s: 'block', L, line }; }
  stmt() {
    const line = this.t.line;
    if (this.is('{')) return this.block();
    if (this.eat(';')) return { s: 'block', L: [], line };
    if (this.eat('if')) { this.need('('); const c = this.expr(); this.need(')'); const a = this.stmt(), b = this.eat('else') ? this.stmt() : null; return { s: 'if', c, a, b, line }; }
    if (this.eat('for')) { this.need('('); const init = this.eat(';') ? null : this.simple(), c = this.is(';') ? null : this.expr(); this.need(';'); const step = this.is(')') ? null : this.expr(); this.need(')'); return { s: 'for', init, c, step, body: this.stmt(), line }; }
    if (this.eat('while')) { this.need('('); const c = this.expr(); this.need(')'); return { s: 'for', init: null, c, step: null, body: this.stmt(), line }; }
    if (this.eat('do')) { const body = this.stmt(); this.need('while'); this.need('('); const c = this.expr(); this.need(')'); this.need(';'); return { s: 'do', c, body, line }; }
    if (this.is('switch')) this.bad('switch cannot be translated yet', true);
    if (this.eat('return')) { const e = this.is(';') ? null : this.expr(); this.need(';'); return { s: 'ret', e, line }; }
    for (const k of ['break', 'continue', 'discard']) if (this.eat(k)) { this.need(';'); return { s: k, line }; }
    return this.simple();
  }
  simple() {
    const line = this.t.line;
    if (this.is('const') || this.is('highp') || this.is('mediump') || this.is('lowp') || (this.isType() && (this.T[this.i + 1]?.k === 'n' || (this.T[this.i + 1]?.v === '[' && this.arrayDecl())))) { const q = this.quals(), t = this.dims(this.type()); return { ...this.vars(t, this.name(), line), ro: q.has('const') }; }
    const e = this.expr(); this.need(';'); return { s: 'expr', e, line };
  }
  arrayDecl() { let k = this.i + 1; while (this.T[k] && this.T[k].v !== ']') k++; return this.T[k + 1]?.k === 'n'; }
  expr() { let a = this.assign(); while (this.is(',')) { const line = this.t.line; this.i++; a = { e: 'comma', a, b: this.assign(), line }; } return a; }
  assign() { const a = this.ternary(), t = this.t; if (t.k === 'p' && /^([-+*/%&|^]|<<|>>)?=$/.test(t.v)) { this.i++; return { e: 'set', op: t.v.slice(0, -1), a, b: this.assign(), line: t.line }; } return a; }
  ternary() { const c = this.bin(0), t = this.t; if (!this.eat('?')) return c; const a = this.expr(); this.need(':'); return { e: 'if', c, a, b: this.assign(), line: t.line }; }
  bin(p) {
    if (p === 11) return this.unary();
    const L = [['||'], ['^^'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']][p];
    let a = this.bin(p + 1);
    while (this.t.k === 'p' && L.includes(this.t.v)) { const t = this.t; this.i++; a = { e: 'bin', op: t.v, a, b: this.bin(p + 1), line: t.line }; }
    return a;
  }
  unary() { const t = this.t; if (t.k === 'p') { if (['-', '+', '!', '~'].includes(t.v)) { this.i++; return { e: 'un', op: t.v, a: this.unary(), line: t.line }; } if (t.v === '++' || t.v === '--') { this.i++; return { e: 'inc', op: t.v[0], a: this.unary(), line: t.line }; } } return this.postfix(); }
  postfix() {
    let a = this.primary();
    for (;;) {
      const t = this.t;
      if (this.eat('.')) { const n = this.name(); if (n === 'length' && this.eat('(')) { this.need(')'); a = { e: 'len', a, line: t.line }; } else a = { e: 'mem', a, n, line: t.line }; }
      else if (this.eat('[')) { const i = this.expr(); this.need(']'); a = { e: 'idx', a, i, line: t.line }; }
      else if (this.is('++') || this.is('--')) { this.i++; a = { e: 'inc', op: t.v[0], a, line: t.line }; }
      else return a;
    }
  }
  primary() {
    const t = this.t; this.i++;
    if (t.k === 'f') return { e: 'lit', t: 'float', v: t.v, line: t.line };
    if (t.k === 'i') return { e: 'lit', t: /u$/i.test(t.v) ? 'uint' : 'int', v: t.v, line: t.line };
    if (t.v === '(' && t.k === 'p') { const e = this.expr(); this.need(')'); return e; }
    if (t.k !== 'n') { this.i--; this.bad('unexpected "' + t.v + '"'); }
    if (t.v === 'true' || t.v === 'false') return { e: 'lit', t: 'bool', v: t.v, line: t.line };
    let arr = null;
    if ((t.v in GT || t.v in GM || this.structs.has(t.v)) && this.is('[')) { this.i--; arr = this.dims(this.type()); }
    if (!this.eat('(')) return { e: 'id', n: t.v, line: t.line };
    const A = []; if (!this.is(')')) do A.push(this.assign()); while (this.eat(','));
    this.need(')'); return { e: 'call', n: t.v, arr, A, line: t.line };
  }
}

const _G1 = { __proto__: null, radians: 0, degrees: 0, sin: 0, cos: 0, tan: 0, asin: 0, acos: 0, atan: 0, sinh: 0, cosh: 0, tanh: 0, asinh: 0, acosh: 0, atanh: 0, exp: 0, log: 0, exp2: 0, log2: 0, sqrt: 0, inversesqrt: 'inverseSqrt', abs: 1, sign: 1, floor: 0, ceil: 0, trunc: 0, round: 0, roundEven: 'round', fract: 0, normalize: 0, dFdx: 'dpdx', dFdy: '-dpdy', fwidth: 'fwidth' };
const _GREL = { __proto__: null, lessThan: '<', lessThanEqual: '<=', greaterThan: '>', greaterThanEqual: '>=', equal: '==', notEqual: '!=' };
class GlslModule {
  /* prelude: built-in GLSL code (struct Surface, rand, noise). uniforms: { name: type }. effect: tex() is available. */
  constructor(prelude, code, uniforms, effect) {
    this.structs = new Map(); this.fns = new Map(); this.globals = new Map(); this.uniforms = uniforms; this.effect = effect;
    const add = (src, line0) => {
      for (const it of new GlslParser(_glslTokens(src, line0), this.structs).program()) {
        if (it.g === 'struct') { this.structs.set(it.n, it.f.map(([k, t]) => [k, this.resolve(t, it.line)])); continue; }
        if (it.g === 'proto') continue;
        if (it.g === 'fn') {
          it.P.forEach(p => { p.t = this.resolve(p.t, it.line); }); it.ret = this.resolve(it.ret, it.line);
          const key = it.n + '(' + it.P.map(p => p.t).join() + ')', L = this.fns.get(it.n) || this.fns.set(it.n, []).get(it.n);
          if (L.some(f => f.key === key)) throw new GlslError('function ' + key + ' is defined twice', it.line);
          it.key = key; it.w = it.n + '_' + it.P.map(p => '_' + p.t.replace(/\W/g, '')).join(''); L.push(it); continue;
        }
        if (it.q.has('uniform')) { for (const v of it.list) if (this.globals.has(v.n)) throw new GlslError('"' + v.n + '" is declared twice', it.line); else this.globals.set(v.n, { uni: true, t: v.t, n: v.n }); continue; }
        for (const v of it.list) { if (this.globals.has(v.n)) throw new GlslError('"' + v.n + '" is declared twice', it.line); this.globals.set(v.n, { ...v, line: it.line, ro: it.q.has('const') }); }
      }
    };
    add(prelude, -1e6); add(code, 1);
  }
  bad(m, line, un) { throw new GlslError(m, line, un); }
  resolve(t, line) {
    if (typeof t === 'string') return t;
    const v = this.constInt(t.n); if (!(v > 0 && v <= 4096)) this.bad('array size must be a fixed integer 1..4096', line, v === null);
    return t.base + '[' + v + ']';
  }
  constInt(e) {
    if (e.e === 'lit' && e.t !== 'float' && e.t !== 'bool') return parseInt(e.v);
    if (e.e === 'id') { const g = this.globals.get(e.n); if (!g || !g.ro || !g.init) return null; if (g.ci === undefined) { g.ci = null; g.ci = this.constInt(g.init); } return g.ci; } // recorded: chained constants could multiply
    if (e.e === 'bin') { const a = this.constInt(e.a), b = this.constInt(e.b); return a === null || b === null ? null : ({ '+': a + b, '-': a - b, '*': a * b, '/': Math.trunc(a / b) })[e.op] ?? null; }
    return null;
  }
  ty(t) {
    const a = /^(.*)\[(\d+)\]$/.exec(t); if (a) return `array<${this.ty(a[1])}, ${a[2]}>`;
    if (t in GT) return GT[t][2]; if (t in GM) return `mat${GM[t]}x${GM[t]}<f32>`;
    if (t === 'sampler2D') return 'texture_2d<f32>';
    return t + '_';
  }
  /* Result: { code, entry: { name: wgslName } } holding only the functions reachable from the entries. */
  build(entries, stage) {
    this.stage = stage; this.done = new Map(); this.out = []; this.gout = new Map(); this.nt = 0; this.uses = new Set(); this.busy = [];
    const entry = {};
    for (const [n, sig] of Object.entries(entries)) {
      const f = (this.fns.get(n) || []).find(f => f.key === sig.key && f.ret === sig.ret);
      if (!f) this.bad('function ' + n + ' must be written as: ' + sig.text, (this.fns.get(n) || [{ line: 1 }])[0].line);
      if (sig.out !== undefined && f.P[0].out !== sig.out) this.bad('parameter ' + n + '() must be inout', f.line);
      entry[n] = this.func(f);
    }
    const S = [...this.structs].filter(([, f]) => f).map(([n, f]) => `struct ${n}_ { ${f.map(([k, t]) => k + '_ : ' + this.ty(t)).join(', ')} };`);
    return { code: [...S, ...this.gout.values(), ...this.out].join('\n'), entry, uses: this.uses };
  }
  /* Check every function, even the ones never called: GLSL rejects mistakes anywhere. */
  checkAll(stage) { this.build({}, stage); for (const L of this.fns.values()) for (const f of L) this.func(f); }
  func(f) {
    if (this.busy.includes(f)) this.bad('recursion is not allowed: ' + f.n + '()', f.line);
    if (this.done.has(f)) return f.w;
    this.busy.push(f);
    const save = [this.scope, this.cur, this.pre]; this.scope = [new Map()]; this.cur = f;
    const head = [], P = f.P.map(p => {
      const w = p.n + '_';
      if (p.t === 'void') this.bad('parameter of type void', f.line);
      this.scope[0].set(p.n, { t: p.t, w: p.out ? '(*' + w + ')' : w, ro: p.t === 'sampler2D' });
      if (p.out) return `${w} : ptr<function, ${this.ty(p.t)}>`;
      if (p.t === 'sampler2D') return `${w} : ${this.ty(p.t)}`;
      head.push(`var ${w} = in_${w};`); return `in_${w} : ${this.ty(p.t)}`;
    });
    const L = [...head, ...this.stmts(f.body.L)], last = f.body.L[f.body.L.length - 1];
    if (f.ret !== 'void' && !(last && last.s === 'ret')) L.push(`return ${this.ty(f.ret)}();`);
    this.out.push(`fn ${f.w}(${P.join(', ')})${f.ret === 'void' ? '' : ' -> ' + this.ty(f.ret)} {\n${L.join('\n')}\n}`);
    this.done.set(f, true); this.busy.pop();
    [this.scope, this.cur, this.pre] = save;
    return f.w;
  }
  look(n, line) {
    for (let i = this.scope.length - 1; i >= 0; i--) { const v = this.scope[i].get(n); if (v) return v; }
    const g = this.globals.get(n);
    if (g && g.uni && Object.prototype.hasOwnProperty.call(this.uniforms, n)) return this.uni(n, g);
    if (g && !g.uni) {
      if (!this.gout.has(n)) {
        this.gout.set(n, ''); const save = [this.scope, this.pre]; this.scope = [new Map()]; this.pre = null;
        const t = this.varType(g.t, g.init, g.line), e = g.init ? this.val(g.init, t.e) : null; this.need(e, t.t, g.line, 'initial value of "' + n + '"');
        [this.scope, this.pre] = save; g.rt = t.t;
        this.gout.set(n, `var<private> ${n}_ : ${this.ty(t.t)}${e ? ' = ' + e.s : ''};`);
      }
      if (!g.rt) this.bad('"' + n + '" is used before it is defined', line);
      return { t: g.rt, w: n + '_', ro: g.ro };
    }
    const B = { __proto__: null, time: ['float', 'gfx_b.t.x'], frame: ['float', 'gfx_b.t.y'], resolution: ['vec2', 'gfx_b.r.xy'], mouse: ['vec2', 'gfx_b.r.zw'], gl_FragCoord: ['vec4', 'gfx_fc'], gl_FrontFacing: ['bool', 'gfx_ff'] }[n];
    if (B && !(n.startsWith('gl_') && this.stage === 'vertex')) return { t: B[0], w: B[1], ro: true };
    this.bad('"' + n + '" is not declared', line);
  }
  uni(n, g) {
    if (g.t === 'sampler2D') return { t: 'sampler2D', w: 'gfx_t_' + n, ro: true };
    const i = Object.keys(this.uniforms).filter(k => this.uniforms[k] !== 'sampler2D').indexOf(n), v = `gfx_b.u[${i}]`;
    return { t: g.t, ro: true, w: { float: v + '.x', int: `i32(${v}.x)`, bool: `(${v}.x != 0.0)`, vec2: v + '.xy', vec3: v + '.xyz', vec4: v }[g.t] };
  }
  /* ---- statements ---- */
  stmts(L) { this.scope.push(new Map()); const out = L.flatMap(s => this.stmt(s)); this.scope.pop(); return out; }
  inner(s) { return s.s === 'block' ? this.stmts(s.L) : this.stmts([s]); }
  with(f) { const save = this.pre; this.pre = []; const r = f(), p = this.pre; this.pre = save; return [...p, ...r]; }
  cond(e, f) { const c = this.val(e); if (c.t !== 'bool') this.bad('the condition must be bool, not ' + c.t, e.line); return f(c.s); }
  varType(t, init, line) { if (typeof t === 'string' && t.endsWith('[]')) { if (!init) this.bad('array size is missing', line); const e = this.val(init); return { t: e.t, e: null }; } return { t: this.resolve(t, line) }; }
  stmt(s) {
    switch (s.s) {
      case 'block': return ['{', ...this.stmts(s.L), '}'];
      case 'decl': return s.list.flatMap(v => this.with(() => {
        if (this.scope[this.scope.length - 1].has(v.n) || (this.scope.length === 2 && this.scope[0].has(v.n))) this.bad('"' + v.n + '" is declared twice', s.line);
        const { t } = this.varType(v.t, v.init, s.line); if (t === 'void' || t === 'sampler2D') this.bad('a variable cannot have type ' + t, s.line);
        const e = v.init ? this.val(v.init) : null; this.need(e, t, s.line, 'initial value of "' + v.n + '"');
        this.scope[this.scope.length - 1].set(v.n, { t, w: v.n + '_', ro: s.ro });
        return [`var ${v.n}_ : ${this.ty(t)}${e ? ' = ' + e.s : ''};`];
      }));
      case 'expr': return this.with(() => this.effectOf(s.e));
      case 'if': return this.with(() => this.cond(s.c, c => [`if (${c}) {`, ...this.inner(s.a), ...(s.b ? ['} else {', ...this.inner(s.b)] : []), '}']));
      case 'for': {
        this.scope.push(new Map());
        const init = s.init ? this.stmt(s.init) : [], c = s.c ? this.with(() => this.cond(s.c, c => [`if (!(${c})) { break; }`])) : [], step = s.step ? this.with(() => this.effectOf(s.step)) : [], body = this.inner(s.body);
        this.scope.pop();
        return ['{', ...init, 'loop {', ...c, '{', ...body, '}', ...(step.length ? ['continuing {', ...step, '}'] : []), '}', '}'];
      }
      case 'do': return ['loop {', '{', ...this.inner(s.body), '}', 'continuing {', ...this.with(() => this.cond(s.c, c => [`break if !(${c});`])), '}', '}'];
      case 'ret': return this.with(() => {
        const R = this.cur.ret; if (!s.e) { if (R !== 'void') this.bad(this.cur.n + '() must return ' + R, s.line); return ['return;']; }
        if (R === 'void') this.bad(this.cur.n + '() is void and cannot return a value', s.line);
        const e = this.val(s.e); this.need(e, R, s.line, 'return value'); return [`return ${e.s};`];
      });
      case 'discard': if (this.stage === 'vertex') this.bad('discard cannot be used from displace()', s.line); return ['discard;'];
      default: return [s.s + ';'];
    }
  }
  need(e, t, line, what) { if (e && e.t !== t) this.bad(what + ' has type ' + e.t + ', expected ' + t + (e.t === 'int' && t === 'float' ? ' (write it with a decimal point, e.g. 1.0)' : ''), line); }
  effectOf(e) {
    if (e.e === 'comma') return [...this.effectOf(e.a), ...this.effectOf(e.b)];
    if (e.e === 'set') { const b = this.val(e.b); return this.store(e, b); }
    if (e.e === 'inc') { const a = this.val(e.a); if (!(a.t in GT) || GT[a.t][1] === 'bool') this.bad('++/-- does not work on ' + a.t, e.line); return this.put(e.a, a.t, `(${a.s} ${e.op} ${this.ty(a.t)}(${GT[a.t][1] === 'float' ? '1.0f' : GT[a.t][1] === 'uint' ? '1u' : '1i'}))`, e.line); }
    const v = this.val(e); return v.t === 'void' ? [v.s + ';'] : v.hoisted ? [] : [`_ = ${v.s};`];
  }
  store(e, b) {
    const a = this.val(e.a), r = e.op ? this.arith(e.op, a, b, e.line) : b; if (r.t !== a.t) this.bad('cannot assign to ' + a.t + ' from ' + r.t + (r.t === 'int' && a.t === 'float' ? ' (write it with a decimal point, e.g. 1.0)' : ''), e.line);
    return this.put(e.a, a.t, r.s, e.line);
  }
  put(node, t, s, line) { // node = s
    let r = node; while (r.e === 'mem' || r.e === 'idx') r = r.a;
    if (r.e !== 'id') this.bad('the left side of "=" is not a variable', line);
    if (this.look(r.n, line).ro) this.bad('"' + r.n + '" cannot be changed', line);
    if (node.e === 'mem') { const b = this.val(node.a); if (b.t in GT && node.n.length > 1) { const sw = this.swz(node.n, b.t, line); if (new Set(sw).size !== sw.length) this.bad('repeated component on the left side: .' + node.n, line); const k = 'gfx_s' + ++this.nt; return [`{ let ${k} = ${s}; ${[...sw].map((c, i) => `${b.s}.${c} = ${k}.${'xyzw'[i]};`).join(' ')} }`]; } }
    return [`${this.val(node).s} = ${s};`];
  }
  swz(n, t, line) {
    const N = GT[t][0]; for (const set of ['xyzw', 'rgba', 'stpq']) if ([...n].every(c => set.includes(c))) { const r = [...n].map(c => 'xyzw'[set.indexOf(c)]).join(''); if (r.length > 4 || [...r].some(c => 'xyzw'.indexOf(c) >= N) || N === 1) break; return r; }
    this.bad('.' + n + ' does not exist on ' + t, line);
  }
  /* ---- expressions: { t: GLSL type, s: WGSL text } ---- */
  hoist(line) { if (!this.pre || this.lazy) this.bad('calls with an out parameter in this position cannot be translated yet', line, true); }
  val(e) {
    switch (e.e) {
      case 'lit': if (e.t === 'float') { let v = e.v.replace(/f$/i, ''); if (v[0] === '.') v = '0' + v; v = v.replace(/\.(?=$|e)/i, '.0'); return { t: 'float', s: v + 'f' }; } return { t: e.t, s: e.t === 'bool' ? e.v : e.t === 'uint' ? e.v.replace(/u$/i, 'u') : e.v.startsWith('0x') || e.v.startsWith('0X') ? `i32(${e.v}u)` : e.v + 'i' };
      case 'id': { const v = this.look(e.n, e.line); return { t: v.t, s: v.w }; }
      case 'comma': { this.hoist(e.line); this.pre.push(...this.effectOf(e.a)); return this.val(e.b); }
      case 'set': { this.hoist(e.line); this.pre.push(...this.effectOf(e)); return this.val(e.a); }
      case 'inc': this.bad('++/-- inside an expression cannot be translated yet', e.line, true); break;
      case 'if': {
        const c = this.val(e.c), save = this.lazy; if (c.t !== 'bool') this.bad('the ?: condition must be bool, not ' + c.t, e.line);
        this.lazy = true; const a = this.val(e.a), b = this.val(e.b); this.lazy = save;
        if (a.t !== b.t) this.bad('the two sides of ?: have different types: ' + a.t + ' and ' + b.t, e.line);
        if (!(a.t in GT)) this.bad('?: on ' + a.t + ' cannot be translated yet', e.line, true);
        return { t: a.t, s: `select(${b.s}, ${a.s}, ${c.s})` };
      }
      case 'un': { const a = this.val(e.a), g = GT[a.t]; if (e.op === '!') { if (a.t !== 'bool') this.bad('! needs a bool, not ' + a.t, e.line); return { t: 'bool', s: `(!${a.s})` }; }
        if (e.op === '~') { if (!g || !['int', 'uint'].includes(g[1])) this.bad('~ needs an integer', e.line); return { t: a.t, s: `(~${a.s})` }; }
        if (!(a.t in GM) && (!g || g[1] === 'bool')) this.bad('sign ' + e.op + ' does not work on ' + a.t, e.line);
        return e.op === '+' ? a : { t: a.t, s: a.t in GM ? `(-1.0f * ${a.s})` : g[1] === 'uint' ? `(${g[2]}() - ${a.s})` : `(-${a.s})` }; }
      case 'bin': { const a = this.val(e.a), save = this.lazy; if (e.op === '&&' || e.op === '||') this.lazy = true; const b = this.val(e.b); this.lazy = save; return this.arith(e.op, a, b, e.line); }
      case 'len': { const m = /\[(\d+)\]$/.exec(this.val(e.a).t); if (!m) this.bad('.length() is only for arrays', e.line); return { t: 'int', s: m[1] + 'i' }; }
      case 'mem': { const a = this.val(e.a); if (a.t in GT) { const w = this.swz(e.n, a.t, e.line); return { t: _vecOf(GT[a.t][1], w.length), s: a.s + '.' + w }; }
        const f = this.structs.get(a.t)?.find(x => x[0] === e.n); if (!f) this.bad('.' + e.n + ' does not exist on ' + a.t, e.line); return { t: f[1], s: a.s + '.' + e.n + '_' }; }
      case 'idx': { const a = this.val(e.a), i = this.val(e.i); if (i.t !== 'int' && i.t !== 'uint') this.bad('an index must be an integer, not ' + i.t, e.line);
        const m = /^(.*)\[(\d+)\]$/.exec(a.t), n = m ? +m[2] : a.t in GM ? GM[a.t] : a.t in GT ? GT[a.t][0] : 0, k = this.constInt(e.i); if (n < 2 && !m) this.bad(a.t + ' cannot be indexed', e.line);
        if (k !== null && (k < 0 || k >= n)) this.bad('index ' + k + ' is outside 0..' + (n - 1), e.line);
        return { t: m ? m[1] : a.t in GM ? 'vec' + n : GT[a.t][1], s: `${a.s}[${i.s}]` }; }
      case 'call': return this.call(e);
    }
  }
  arith(op, a, b, line) {
    const A = GT[a.t], B = GT[b.t], no = () => this.bad(`operator ${op} does not work on ${a.t} and ${b.t}` + ((a.t === 'int' && B && B[1] === 'float') || (b.t === 'int' && A && A[1] === 'float') ? ' (write numbers with a decimal point, e.g. 2.0)' : ''), line);
    const s = `(${a.s} ${op} ${b.s})`;
    if (['&&', '||', '^^'].includes(op)) { if (a.t !== 'bool' || b.t !== 'bool') no(); return { t: 'bool', s: op === '^^' ? `(${a.s} != ${b.s})` : s }; }
    if (op === '==' || op === '!=') { if (a.t !== b.t || a.t === 'sampler2D' || a.t === 'void') no(); if (!A) this.bad(op + ' for ' + a.t + ' cannot be translated yet', line, true); return { t: 'bool', s: A[0] === 1 ? s : op === '==' ? `all${s}` : `any${s}` }; }
    if (['<', '>', '<=', '>='].includes(op)) { if (a.t !== b.t || !A || A[0] !== 1 || A[1] === 'bool') no(); return { t: 'bool', s }; }
    if (a.t in GM || b.t in GM) {
      if (op === '*' && a.t in GM && b.t === 'vec' + GM[a.t]) return { t: b.t, s };
      if (op === '*' && b.t in GM && a.t === 'vec' + GM[b.t]) return { t: a.t, s };
      if (a.t === b.t && ['+', '-', '*'].includes(op)) return { t: a.t, s };
      if (op === '*' && (a.t === 'float' || b.t === 'float')) return { t: a.t === 'float' ? b.t : a.t, s };
      if (op === '/' && b.t === 'float') return { t: a.t, s: `(${a.s} * (1.0f / ${b.s}))` };
      if ((a.t in GM || a.t === 'float') && (b.t in GM || b.t === 'float')) this.bad(`${a.t} ${op} ${b.t} cannot be translated yet`, line, true);
      no();
    }
    if (!A || !B || A[1] === 'bool' || B[1] === 'bool') no();
    if (op === '<<' || op === '>>') { if (A[1] === 'float' || B[1] === 'float' || (A[0] !== B[0] && B[0] !== 1)) no(); return { t: a.t, s: `(${a.s} ${op} ${GT[_vecOf('uint', A[0])][2]}(${B[0] === A[0] ? b.s : 'u32(' + b.s + ')'}))` }; }
    if (A[1] !== B[1] || (A[0] !== B[0] && A[0] !== 1 && B[0] !== 1)) no();
    if (['%', '&', '|', '^'].includes(op)) { if (A[1] === 'float') no(); if (op !== '%' && A[0] !== B[0]) { const t = A[0] > 1 ? a.t : b.t, w = GT[t][2]; return { t, s: `(${w}(${a.s}) ${op} ${w}(${b.s}))` }; } }
    return { t: A[0] >= B[0] ? a.t : b.t, s };
  }
  call(e) {
    const n = e.n, line = e.line, S = this.structs.get(n);
    if (n in GT || n in GM || S || e.arr) return this.ctor(e);
    const user = this.fns.get(n);
    const A = e.A.map(a => this.val(a)), T = A.map(a => a.t), sig = n + '(' + T.join(', ') + ')';
    if (user) {
      const f = user.find(f => f.P.length === T.length && f.P.every((p, i) => p.t === T[i]));
      if (f) {
        const w = this.func(f);
        if (!f.P.some(p => p.out)) return { t: f.ret, s: `${w}(${A.map(a => a.s).join(', ')})` };
        this.hoist(line); const after = [], args = f.P.map((p, i) => { if (!p.out) return A[i].s; const k = 'gfx_o' + ++this.nt; this.pre.push(`var ${k} : ${this.ty(p.t)}${p.out === 2 ? ' = ' + A[i].s : ''};`); after.push(() => this.put(e.A[i], p.t, k, line)); return '&' + k; });
        const r = 'gfx_r' + ++this.nt; this.pre.push(`${f.ret === 'void' ? '' : 'let ' + r + ' = '}${w}(${args.join(', ')});`); after.forEach(g => this.pre.push(...g()));
        return f.ret === 'void' ? { t: 'void', s: '', hoisted: true } : { t: f.ret, s: r, hoisted: true };
      }
      if (!(n in _G1) && !['min', 'max', 'mix', 'mod'].includes(n)) this.bad('there is no function ' + sig + '; available: ' + user.map(f => f.key).join(', '), line);
    }
    return this.builtin(n, A, T, sig, line);
  }
  ctor(e) {
    const A = e.A.map(a => this.val(a)), n = e.n, line = e.line;
    if (e.arr) { let t = typeof e.arr === 'string' ? e.arr.replace('[]', `[${A.length}]`) : this.resolve(e.arr, line); const m = /^(.*)\[(\d+)\]$/.exec(t); if (+m[2] !== A.length) this.bad(t + ' needs ' + m[2] + ' value(s), got ' + A.length, line); A.forEach(a => this.need(a, m[1], line, 'array element')); return { t, s: `${this.ty(t)}(${A.map(a => a.s).join(', ')})` }; }
    const S = this.structs.get(n);
    if (S) { if (S.length !== A.length) this.bad(n + ' needs ' + S.length + ' value(s), got ' + A.length, line); A.forEach((a, i) => this.need(a, S[i][1], line, n + '.' + S[i][0])); return { t: n, s: `${n}_(${A.map(a => a.s).join(', ')})` }; }
    if (!A.length) this.bad(n + '() needs a value', line);
    for (const a of A) if (!(a.t in GT) && !(a.t in GM)) this.bad(n + '() cannot be built from ' + a.t, line);
    if (n in GM) {
      const k = GM[n];
      if (A.length === 1) {
        const a = A[0]; if (a.t === n) return a;
        if (a.t in GM) { if (GM[a.t] < k) this.bad(n + '(' + a.t + ') cannot be translated yet', line, true); const sw = 'xyzw'.slice(0, k); return { t: n, s: `${this.ty(n)}(${[...Array(k).keys()].map(i => `${a.s}[${i}].${sw}`).join(', ')})` }; }
        if (GT[a.t][0] !== 1) this.bad(n + '() cannot be built from a single ' + a.t, line);
        return { t: n, s: `${this.ty(n)}(${[...Array(k * k).keys()].map(i => i % (k + 1) ? '0.0f' : `f32(${a.s})`).join(', ')})` };
      }
      const cnt = A.reduce((c, a) => c + (GT[a.t] ? GT[a.t][0] : NaN), 0); if (cnt !== k * k) this.bad(`${n}() needs ${k * k} numbers, got ${cnt}`, line);
      const flat = A.flatMap(a => GT[a.t][0] === 1 ? [`f32(${a.s})`] : [...'xyzw'].slice(0, GT[a.t][0]).map(c => `f32(${a.s}.${c})`));
      return { t: n, s: `${this.ty(n)}(${flat.join(', ')})` };
    }
    const [k, base, w] = GT[n], sc = GT[base][2];
    if (A.some(a => a.t in GM)) this.bad(n + '(' + A[0].t + ') cannot be translated yet', line, true);
    if (k === 1) { if (A.length > 1) this.bad(n + '() takes only one value', line); const a = A[0]; return { t: n, s: `${w}(${a.s}${GT[a.t][0] > 1 ? '.x' : ''})` }; }
    if (A.length === 1 && GT[A[0].t][0] === 1) return { t: n, s: `${w}(${sc}(${A[0].s}))` };
    let left = k; const parts = [];
    for (const a of A) { if (left <= 0) this.bad('too many values for ' + n + '()', line); const c = GT[a.t][0], u = Math.min(c, left), v = c === u ? a.s : `${a.s}.${'xyzw'.slice(0, u)}`; parts.push(GT[a.t][1] === base ? v : `${GT[_vecOf(base, u)][2]}(${v})`); left -= u; }
    if (left > 0) this.bad(`${n}() needs ${k} numbers, got ${k - left}`, line);
    return { t: n, s: `${w}(${parts.join(', ')})` };
  }
  builtin(n, A, T, sig, line) {
    const g = T.map(t => GT[t]), no = () => this.bad('there is no function ' + sig + (T.includes('int') ? ' (write fractional numbers with a decimal point, e.g. 2.0)' : ''), line);
    const fl = (i) => g[i] && g[i][1] === 'float', num = (i) => g[i] && g[i][1] !== 'bool', a = A.map(x => x.s), t0 = T[0], N = g[0] ? g[0][0] : 0;
    const wide = (i, t) => T[i] === t ? a[i] : `${this.ty(t)}(${a[i]})`, call = (f, t = t0) => ({ t, s: `${f}(${a.join(', ')})` });
    if (n in _G1 && T.length === 1) {
      if (!fl(0) && !(_G1[n] === 1 && g[0] && g[0][1] === 'int')) no();
      if (this.stage === 'vertex' && /^(dFd|fwidth)/.test(n)) this.bad(n + '() cannot be used from displace()', line);
      if (n === 'normalize' && N === 1) return { t: t0, s: `sign(${a[0]})` };
      const f = _G1[n] || n; if (f[0] === '-') return { t: t0, s: `(-${f.slice(1)}(${a[0]}))` };
      return call(typeof f === 'string' ? f : n);
    }
    switch (n) {
      case 'atan': if (T.length !== 2 || !fl(0) || t0 !== T[1]) no(); return call('atan2');
      case 'pow': if (T.length !== 2 || !fl(0) || t0 !== T[1]) no(); return call('pow');
      case 'reflect': if (T.length !== 2 || !fl(0) || t0 !== T[1]) no(); return N === 1 ? { t: t0, s: `(${a[0]} - 2.0f * ${a[1]} * ${a[1]} * ${a[0]})` } : call('reflect');
      case 'faceforward': if (T.length !== 3 || !fl(0) || N === 1 || T.some(t => t !== t0)) no(); return call('faceForward');
      case 'refract': if (T.length !== 3 || !fl(0) || N === 1 || t0 !== T[1] || T[2] !== 'float') no(); return call('refract');
      case 'cross': if (T.length !== 2 || t0 !== 'vec3' || T[1] !== 'vec3') no(); return call('cross');
      case 'length': if (T.length !== 1 || !fl(0)) no(); return N === 1 ? call('abs') : call('length', 'float');
      case 'distance': case 'dot': if (T.length !== 2 || !fl(0) || t0 !== T[1]) no(); return N === 1 ? { t: 'float', s: n === 'dot' ? `(${a[0]} * ${a[1]})` : `abs(${a[0]} - ${a[1]})` } : call(n, 'float');
      case 'min': case 'max': if (T.length !== 2 || !num(0) || !num(1) || (t0 !== T[1] && T[1] !== g[0][1])) no(); return { t: t0, s: `${n}(${a[0]}, ${wide(1, t0)})` };
      case 'clamp': if (T.length !== 3 || !num(0) || T[1] !== T[2] || (t0 !== T[1] && T[1] !== g[0][1])) no(); return { t: t0, s: `min(max(${a[0]}, ${wide(1, t0)}), ${wide(2, t0)})` };
      case 'mod': if (T.length !== 2 || !fl(0) || (t0 !== T[1] && T[1] !== 'float')) no(); this.uses.add('mod' + N); return { t: t0, s: `gfx_mod${N}(${a[0]}, ${wide(1, t0)})` };
      case 'mix': if (T.length !== 3 || t0 !== T[1] || !g[0] || !g[2]) no(); if (g[2][1] === 'bool' && g[2][0] === N) return { t: t0, s: `select(${a[0]}, ${a[1]}, ${a[2]})` }; if (!fl(0) || (T[2] !== t0 && T[2] !== 'float')) no(); return { t: t0, s: `mix(${a[0]}, ${a[1]}, ${wide(2, t0)})` };
      case 'step': if (T.length !== 2 || !fl(0) || !fl(1) || (t0 !== T[1] && t0 !== 'float')) no(); return { t: T[1], s: `step(${wide(0, T[1])}, ${a[1]})` };
      case 'smoothstep': { if (T.length !== 3 || !fl(2) || t0 !== T[1] || (t0 !== T[2] && t0 !== 'float')) no(); const k = g[2][0]; this.uses.add('smooth' + k); return { t: T[2], s: `gfx_smooth${k}(${wide(0, T[2])}, ${wide(1, T[2])}, ${a[2]})` }; }
      case 'any': case 'all': if (T.length !== 1 || !g[0] || g[0][1] !== 'bool' || N === 1) no(); return call(n, 'bool');
      case 'not': if (T.length !== 1 || !g[0] || g[0][1] !== 'bool' || N === 1) no(); return { t: t0, s: `(!${a[0]})` };
      case 'transpose': if (T.length !== 1 || !(t0 in GM)) no(); return call(n);
      case 'determinant': if (T.length !== 1 || !(t0 in GM)) no(); return call(n, 'float');
      case 'isnan': case 'isinf': if (T.length !== 1 || !fl(0)) no(); this.bad(n + '() cannot be translated yet', line, true); break;
      case 'floatBitsToInt': case 'floatBitsToUint': case 'intBitsToFloat': case 'uintBitsToFloat': { if (T.length !== 1 || !g[0] || g[0][1] !== { f: 'float', i: 'int', u: 'uint' }[n[0]]) no(); const t = _vecOf(/ToInt$/.test(n) ? 'int' : /ToUint$/.test(n) ? 'uint' : 'float', N); return { t, s: `bitcast<${this.ty(t)}>(${a[0]})` }; }
      case 'tex': if (!this.effect) break; if (T.length !== 1 || t0 !== 'vec2') no(); return call('gfx_tex', 'vec4');
      case 'texture': case 'textureLod': case 'texelFetch': case 'textureSize': {
        const w = { texture: ['sampler2D', 'vec2'], textureLod: ['sampler2D', 'vec2', 'float'], texelFetch: ['sampler2D', 'ivec2', 'int'], textureSize: ['sampler2D', 'int'] }[n];
        if (n === 'texture' && T.length === 3 && t0 === 'sampler2D') this.bad('texture() with a bias cannot be translated yet', line, true);
        if (T.join() !== w.join()) no();
        if (n === 'texelFetch') return call('textureLoad', 'vec4');
        if (n === 'textureSize') return { t: 'ivec2', s: `vec2<i32>(textureDimensions(${a[0]}, ${a[1]}))` };
        if (n === 'texture' && this.stage !== 'vertex') return { t: 'vec4', s: `textureSample(${a[0]}, gfx_us, ${a[1]})` };
        return { t: 'vec4', s: `textureSampleLevel(${a[0]}, gfx_us, ${a[1]}, ${a[2] || '0.0f'})` };
      }
    }
    if (n in _GREL) { if (T.length !== 2 || !g[0] || N === 1 || t0 !== T[1] || (g[0][1] === 'bool' && !/qual$/.test(n)) || (g[0][1] === 'bool' && /Than/.test(n))) no(); return { t: 'bvec' + N, s: `(${a[0]} ${_GREL[n]} ${a[1]})` }; }
    if (/^(inverse|outerProduct|matrixCompMult|modf|packSnorm|packUnorm|packHalf|unpackSnorm|unpackUnorm|unpackHalf|textureGrad|textureOffset|textureProj|textureLodOffset|textureProjLod|texelFetchOffset)/.test(n)) this.bad(n + '() cannot be translated yet', line, true);
    if (n === 'texture2D') this.bad('texture2D() does not exist in GLSL ES 3.00; use texture()', line);
    if (n in _G1 || ['tex'].includes(n)) no();
    this.bad('function "' + n + '" is not declared', line);
  }
}
const WGSL_USER_HELPERS = [1, 2, 3, 4].map(n => { const t = n === 1 ? 'f32' : `vec${n}<f32>`; return `fn gfx_mod${n}(x : ${t}, y : ${t}) -> ${t} { return x - y * floor(x / y); }
fn gfx_smooth${n}(a : ${t}, b : ${t}, x : ${t}) -> ${t} { let t = clamp((x - a) / (b - a), ${t}(0.0), ${t}(1.0)); return t * t * (${t}(3.0) - 2.0 * t); }`; }).join('\n');

const SH_SIG = { effect: { key: 'effect(vec2,vec4)', ret: 'vec4', text: 'vec4 effect(vec2 uv, vec4 color)' }, surface: { key: 'surface(Surface)', ret: 'void', out: 2, text: 'void surface(inout Surface s)' }, displace: { key: 'displace(vec3,vec3,vec2)', ret: 'vec3', text: 'vec3 displace(vec3 p, vec3 n, vec2 uv)' } };
let _shaderId = 0;
class Shader {
  constructor(code) {
    const bad = (m, h) => { throw new GrafikaError('E_SHADER', m, h); };
    if (typeof code !== 'string' || !code.trim()) bad('createShader() needs GLSL code', 'Example: createShader(`vec4 effect(vec2 uv, vec4 color) { return vec4(1.0 - color.rgb, color.a); }`).');
    if (code.length > 1e5) bad('shader code is too long (max 100,000 characters)', '');
    const c = code.replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, m => m.replace(/[^\n]/g, ' '));
    if (/#\s*version|\bvoid\s+main\s*\(|\bgl_FragColor\b/.test(c)) bad('write only effect/surface/displace functions, without #version and main()', 'grafika.js provides the scaffolding, lights, and output.');
    // Built-in uniforms are often declared again out of habit; just drop the declaration.
    code = code.replace(/\buniform\s+(?:(?:lowp|mediump|highp)\s+)?(?:float\s+(?:time|frame)|vec2\s+(?:resolution|mouse))\s*;/g, '');
    this.code = code;
    const has = (n) => new RegExp('\\b(?:float|vec[234])\\s+' + n + '\\s*\\([^)]*\\)\\s*\\{').test(c);
    this.helpers = GLSL_USER + (has('rand') ? '' : GLSL_RAND) + (has('noise') ? '' : GLSL_NOISE); // users may redefine these
    this.effect = /\bvec4\s+effect\s*\(/.test(c); this.surface = /\bvoid\s+surface\s*\(/.test(c); this.displace = /\bvec3\s+displace\s*\(/.test(c);
    if (!this.effect && !this.surface && !this.displace) bad('no effect, surface, or displace function', 'Signatures: vec4 effect(vec2 uv, vec4 color) | void surface(inout Surface s) | vec3 displace(vec3 p, vec3 n, vec2 uv).');
    this.glass = /\.\s*alpha\s*[-+*\/]?=[^=]/.test(c);
    this.uniforms = Object.create(null);
    for (const m of c.replace(/\buniform\s+[^;]{0,60}\b(time|frame|resolution|mouse)\s*;/g, '').matchAll(/\buniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+([^;]{1,2000});/g)) {
      if (!(m[1] in SH_TYPES)) bad('the type of uniform "' + m[1] + '" is not supported', 'Use ' + Object.keys(SH_TYPES).join(', ') + '.');
      for (const n of m[2].split(',')) { const k = n.trim(); if (!/^\w+$/.test(k)) bad('uniform arrays are not supported: ' + k.slice(0, 40), 'Pass it as several vec4 uniforms or one texture.'); this.uniforms[k] = m[1]; }
    }
    this._gl = new WeakMap(); // backend -> program
    this.id = ++_shaderId;
  }
  samplers() { return Object.keys(this.uniforms).filter(k => this.uniforms[k] === 'sampler2D').slice(0, 8); }
  module() { return new GlslModule(this.helpers, this.code, this.uniforms, this.effect); }
  // Check without a GPU. null = no problem; otherwise { message, line, unsupported }.
  check() {
    try {
      const M = this.module(), T = [['effect', 'effect'], ['surface', 'fragment'], ['displace', 'vertex']].filter(([k]) => this[k]);
      for (const [k, stage] of T) M.build({ [k]: SH_SIG[k] }, stage);
      M.checkAll('fragment');
      return null;
    } catch (e) { return e instanceof GlslError ? e : new GlslError('the code is nested too deeply or cannot be parsed', 1, true); }
  }
}
const GLSL_RAND = `float rand(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const GLSL_NOISE = `float gfx_h(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gfx_h(i), gfx_h(i + vec3(1,0,0)), f.x), mix(gfx_h(i + vec3(0,1,0)), gfx_h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gfx_h(i + vec3(0,0,1)), gfx_h(i + vec3(1,0,1)), f.x), mix(gfx_h(i + vec3(0,1,1)), gfx_h(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float noise(vec2 p) { return noise(vec3(p, 0.0)); }
`;
const GLSL_USER = `
uniform float time, frame; uniform vec2 resolution, mouse;
struct Surface { vec3 color; float alpha; float roughness; float metalness; vec3 emission; vec3 normal; vec3 position; vec3 view; vec2 uv; };
`;
// vertex: all code is included, also surface() which is never called there; parts that are only
// valid in the fragment stage are replaced so it still compiles.
const _shaderBody = (sh, vertex) => '\n#line 1\n' + (vertex ? sh.code.replace(/\bgl_FrontFacing\b/g, 'true').replace(/\bgl_FragCoord\b/g, 'vec4(0.0)').replace(/\b(?:dFdx|dFdy|fwidth)\s*\(/g, '(').replace(/\bdiscard\s*;/g, ';') : sh.code) + '\n#line 10000\n';
function _effectSource(sh) {
  return `#version 300 es
precision highp float; precision highp int;
in vec2 vUV; out vec4 gfx_o; uniform sampler2D gfx_src;
${sh.helpers}
vec4 tex(vec2 uv) { vec4 c = texture(gfx_src, vec2(uv.x, 1.0 - uv.y)); return vec4(c.a > 0.0 ? c.rgb / c.a : vec3(0.0), c.a); }
${_shaderBody(sh)}
void main() { vec2 uv = vec2(vUV.x, 1.0 - vUV.y); vec4 c = clamp(effect(uv, tex(uv)), 0.0, 1.0); gfx_o = vec4(c.rgb * c.a, c.a); }`;
}
function _swap(src, o, n) { if (!src.includes(o)) throw new Error('the shader template changed: ' + o.slice(0, 40)); return src.replace(o, () => n); }
const DISPLACE_GLSL = `
uniform float gfx_eps;
vec4 gfx_move(mat4 M, vec3 a, vec3 an, vec2 uv, out vec3 wn) {
  vec3 s = max(vec3(length(M[0].xyz), length(M[1].xyz), length(M[2].xyz)), 1e-6);
  mat3 Q = mat3(M[0].xyz / s.x, M[1].xyz / s.y, M[2].xyz / s.z);
  vec3 p = a * s, n = normalize(an / s), q = displace(p, n, uv);
  float e = gfx_eps * max(s.x, max(s.y, s.z));
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0))), b = cross(n, t);
  vec3 dn = cross(displace(p + t * e, n, uv) - q, displace(p + b * e, n, uv) - q);
  dn = dot(dn, dn) > 0.0 ? normalize(dn) : n;
  wn = cross(Q[1], Q[2]) * dn.x + cross(Q[2], Q[0]) * dn.y + cross(Q[0], Q[1]) * dn.z;
  if (determinant(Q) < 0.0) wn = -wn;
  return vec4(Q * q + M[3].xyz, 1.0);
}
`;
/* =========================================================================
 * WEBGPU BACKEND: 2D and 3D rendering
 * The command list architecture of grafika.js makes this backend interchangeable
 * with WebGL without changing sketch code.
 * ========================================================================= */
const WGSL_2D = `
struct VSOut {
  @builtin(position) pos : vec4f,
  @location(0) col : vec4f,
};
@group(0) @binding(0) var<uniform> uProj : mat4x4f;

@vertex
fn vs(@location(0) p : vec2f, @location(1) c : vec4f) -> VSOut {
  var o : VSOut;
  o.pos = uProj * vec4f(p, 0.0, 1.0);
  o.col = c;
  return o;
}

@fragment
fn fs(inp : VSOut) -> @location(0) vec4f {
  return vec4f(inp.col.rgb * inp.col.a, inp.col.a);
}
`;

// Textured pipeline for image() and text(). The tint is per vertex (not a
// uniform) so consecutive quads with the same texture merge into one draw.
// Textures are uploaded premultiplied, so they are simply multiplied by the premultiplied tint.
const WGSL_TEX = `
struct VSOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
  @location(1) col : vec4f,
};
@group(0) @binding(0) var<uniform> uProj : mat4x4f;
@group(1) @binding(0) var uSamp : sampler;
@group(1) @binding(1) var uTex : texture_2d<f32>;

@vertex
fn vs(@location(0) p : vec2f, @location(1) uv : vec2f, @location(2) c : vec4f) -> VSOut {
  var o : VSOut;
  o.pos = uProj * vec4f(p, 0.0, 1.0);
  o.uv = uv;
  o.col = c;
  return o;
}

@fragment
fn fs(inp : VSOut) -> @location(0) vec4f {
  let t = textureSample(uTex, uSamp, inp.uv);
  return t * vec4f(inp.col.rgb * inp.col.a, inp.col.a);
}
`;

/**
 * Turn the frame's segment list into two vertex arrays + an ordered draw list.
 *   colored : float array with stride 6 (x, y, r, g, b, a), property bm = blend mode
 *   textured: { img, tri: [x, y, u, v, ...], tint: [r, g, b, a], bm }
 * Output: col (stride 6), tex (stride 8: x, y, u, v, r, g, b, a),
 *   draws [{ k: 0|1, first, count, bm, el? }]. Consecutive runs of one kind merge into one draw call.
 */
// cos, sin of n steps around the circle; n is at most 1024 (see _arcSteps)
const _circles = new Map();
function _unitCircle(n) {
  let u = _circles.get(n);
  if (!u) { u = new Float64Array(n * 2); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; u[i * 2] = Math.cos(a); u[i * 2 + 1] = Math.sin(a); } _circles.set(n, u); }
  return u;
}
function pack2DSegments(segments) {
  let nCol = 0, nTex = 0, cl = null;
  const draws = [], masks = new Map();
  for (const s of segments) {
    const isCol = Array.isArray(s), cnt = isCol ? s.length / 6 : s.img ? s.tri.length / 4 : 0;
    if (!cnt) continue;
    if ((s.cl || null) !== cl) { // k 2 = set the clip chain (empty = remove)
      cl = s.cl || null;
      const chain = [];
      for (let c = cl; c; c = c.parent) { if (!masks.has(c)) { masks.set(c, { first: 0, count: c.verts.length / 6 }); } chain.unshift(masks.get(c)); }
      draws.push({ k: 2, chain });
    }
    const last = draws[draws.length - 1], bm = s.bm || 'blend';
    if (isCol) {
      if (last && last.k === 0 && last.bm === bm) last.count += cnt;
      else draws.push({ k: 0, first: nCol, count: cnt, bm });
      nCol += cnt;
    } else {
      if (last && last.k === 1 && last.el === s.img && last.bm === bm) last.count += cnt;
      else draws.push({ k: 1, first: nTex, count: cnt, bm, el: s.img });
      nTex += cnt;
    }
  }
  let total = nCol;
  for (const [c, m] of masks) { m.first = total; total += c.verts.length / 6; }
  const col = new Float32Array(total * 6), tex = new Float32Array(nTex * 8);
  let oc = 0, ot = 0;
  for (const s of segments) {
    if (Array.isArray(s)) { if (s.length) { col.set(s, oc); oc += s.length; } }
    else if (s.img) {
      const q = s.tri, t = s.tint;
      for (let i = 0; i < q.length; i += 4) {
        tex[ot++] = q[i]; tex[ot++] = q[i + 1]; tex[ot++] = q[i + 2]; tex[ot++] = q[i + 3];
        tex[ot++] = t[0]; tex[ot++] = t[1]; tex[ot++] = t[2]; tex[ot++] = t[3];
      }
    }
  }
  for (const [c, m] of masks) col.set(c.verts, m.first * 6);
  return { col, tex, draws };
}
// Two triangles from four corners TL, TR, BR, BL (+ uv crop).
function _quadTri(a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  return [a[0], a[1], u0, v0, b[0], b[1], u1, v0, c[0], c[1], u1, v1,
          a[0], a[1], u0, v0, c[0], c[1], u1, v1, d[0], d[1], u0, v1];
}

// Images shrunk by more than 2x: use an already filtered copy (powers of two)
// so previews of large works have no jaggies or moire.
const _miniCache = new WeakMap();
function _minified(el, iw, ih, k) {
  const ver = _elementVersion(el);
  let byK = _miniCache.get(el);
  if (!byK) _miniCache.set(el, byK = new Map());
  const e = byK.get(k); // per factor: the same image can appear at two sizes at once
  if (e && e.ver === ver && e.iw === iw && e.ih === ih) return e.cv;
  const cv = e ? e.cv : document.createElement('canvas');
  // Half by half: each linear step = a 2x2 average, no pixel is skipped.
  let src = el, w = iw, h = ih;
  for (let f = 2; f <= k; f *= 2) {
    const nw = Math.max(1, Math.round(iw / f)), nh = Math.max(1, Math.round(ih / f));
    const t = f === k ? cv : document.createElement('canvas');
    t.width = nw; t.height = nh;
    const x = t.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'low';
    x.drawImage(src, 0, 0, w, h, 0, 0, nw, nh);
    src = t; w = nw; h = nh;
  }
  cv.__gfxVer = (cv.__gfxVer || 0) + 1;
  byK.set(k, { cv, ver, iw, ih });
  return cv;
}

// Images beyond the GPU texture limit are shrunk; without this they would silently disappear.
function _fitElement(el, w, h, max, warn) {
  if (w <= max && h <= max) return { src: el, w, h };
  const k = max / Math.max(w, h), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), cv = document.createElement('canvas');
  cv.width = W; cv.height = H; cv.getContext('2d').drawImage(el, 0, 0, W, H);
  if (warn) warn('W_TEXTURE_SIZE', 'image', 'image ' + w + 'x' + h + ' exceeds the GPU limit of ' + max + '; shrunk to ' + W + 'x' + H, 'Split the image into parts if its detail matters.');
  return { src: cv, w: W, h: H };
}
// Element content version: raised by createGraphics when the buffer changes or by
// updateImage(); videos use currentTime. The texture cache uploads again when it differs.
function _elementVersion(el) {
  if (el.__gfxVer !== undefined) return el.__gfxVer;
  if (typeof el.currentTime === 'number' && el.readyState !== undefined) return el.currentTime;
  return 0;
}

function _elementSize(el) {
  return [
    el.naturalWidth || el.videoWidth || el.displayWidth || el.width || 0,
    el.naturalHeight || el.videoHeight || el.displayHeight || el.height || 0
  ];
}

/* =========================================================================
 * WEBGPU 3D: the WGSL counterpart of the WebGL2 3D shaders. The formulas must stay identical:
 * test/visual.mjs compares both backends pixel by pixel.
 * Intended differences: flipped screen y (dpdy, gl_FragCoord) and clip z in 0..1.
 * ========================================================================= */
const WGSL_FRAME = `
diagnostic(off, derivative_uniformity);
struct Frame {
  view : mat4x4f, proj : mat4x4f, inv : mat4x4f,
  eye : vec4f, tone : vec4f, envI : vec4f, shadow : vec4f, // tone: mode, exposure; shadow: strength, softness, directional layer
  amb : vec4f, sky : vec4f, gnd : vec4f, cnt : vec4f, fog : vec4f, // cnt: directional count, point count, fog far
  dirDir : array<vec4f, 4>, dirCol : array<vec4f, 4>,
  ptPos : array<vec4f, 8>, ptCol : array<vec4f, 8>, ptCone : array<vec4f, 8>, // ptPos.w = inner cos, ptCol.w = shadow layer
  smat : array<mat4x4f, 4>, stex : array<vec4f, 4>, pmat : array<mat4x4f, 6>, ptex : vec4f,
  sh : array<vec4f, 9>, // tone.z = 1: panorama HDR
};
@group(0) @binding(0) var<uniform> F : Frame;
@group(0) @binding(1) var tEnv : texture_2d<f32>;
@group(0) @binding(2) var sRep : sampler;
@group(0) @binding(3) var tSh : texture_depth_2d_array;
@group(0) @binding(4) var tCube : texture_depth_2d_array;
@group(0) @binding(5) var sCmp : sampler_comparison;
fn lin(c : vec3f) -> vec3f { if (F.tone.x > 0.0) { return pow(max(c, vec3f(0.0)), vec3f(2.2)); } return c; }
fn toneMap(c0 : vec3f) -> vec3f {
  if (F.tone.x == 0.0) { return c0; }
  var c = c0 * F.tone.y;
  if (F.tone.x == 2.0) { return pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)); }
  c = c * 0.8;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}
fn raw(c : vec3f) -> vec3f { if (F.tone.x > 0.0) { return c; } return pow(c, vec3f(1.0 / 2.2)); }
fn env(d0 : vec3f, lod : f32) -> vec3f {
  let d = normalize(d0);
  let uv = vec2f(atan2(d.x, -d.z) / 6.2831853 + 0.5 + F.envI.w, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265);
  let c = textureSampleLevel(tEnv, sRep, uv, lod).rgb;
  if (F.tone.z > 0.0) { return raw(c) * F.envI.y; }
  return lin(c) * F.envI.y;
}
fn envD(n0 : vec3f) -> vec3f {
  if (F.tone.z == 0.0) { return env(n0, F.envI.z - 1.5); }
  let a = F.envI.w * 6.2831853; let c = cos(a); let s = sin(a); let n = vec3f(n0.x * c - n0.z * s, n0.y, n0.z * c + n0.x * s);
  let e = F.sh[0] + F.sh[1] * n.y + F.sh[2] * n.z + F.sh[3] * n.x + F.sh[4] * n.x * n.y + F.sh[5] * n.y * n.z + F.sh[6] * (3.0 * n.z * n.z - 1.0) + F.sh[7] * n.x * n.z + F.sh[8] * (n.x * n.x - n.y * n.y);
  return raw(max(e.rgb, vec3f(0.0))) * F.envI.y;
}
fn clipZ(p : vec4f) -> vec4f { return vec4f(p.xy, (p.z + p.w) * 0.5, p.w); }
`;
const WGSL_SKY = WGSL_FRAME + `
struct SO { @builtin(position) pos : vec4f, @location(0) d : vec3f };
@vertex fn vs(@builtin(vertex_index) v : u32) -> SO {
  let p = vec2f(select(-1.0, 3.0, v == 1u), select(-1.0, 3.0, v == 2u)); var o : SO;
  let a = F.inv * vec4f(p, -1.0, 1.0); let b = F.inv * vec4f(p, 1.0, 1.0);
  o.d = b.xyz / b.w - a.xyz / a.w; o.pos = vec4f(p, 1.0, 1.0); return o;
}
@fragment fn fs(i : SO) -> @location(0) vec4f { return vec4f(toneMap(env(i.d, 0.0)), 1.0); }`;
const WGSL_LINE = `
struct L { mvp : mat4x4f, col : vec4f, rw : vec4f };
@group(0) @binding(0) var<uniform> U : L;
@vertex fn vs(@builtin(vertex_index) v : u32, @location(0) A : vec3f, @location(1) B : vec3f) -> @builtin(position) vec4f {
  var a = U.mvp * vec4f(A, 1.0); var b = U.mvp * vec4f(B, 1.0); let res = U.rw.xy; let w = U.rw.z;
  let na = a.z + a.w; let nb = b.z + b.w;
  if (na < 0.0 && nb < 0.0) { return vec4f(2.0, 2.0, 2.0, 1.0); }
  if (na < 0.0) { a = mix(b, a, nb / (nb - na) * 0.9999); } else if (nb < 0.0) { b = mix(a, b, na / (na - nb) * 0.9999); }
  let pa = a.xy / a.w * res; let pb = b.xy / b.w * res; var d = pb - pa; let l = length(d);
  if (l > 1e-4) { d = d / l; } else { d = vec2f(1.0, 0.0); }
  let end = v == 1u || v == 2u || v == 4u; let side = select(-1.0, 1.0, v == 2u || v == 4u || v == 5u);
  var p = a; if (end) { p = b; }
  let xy = p.xy + (vec2f(-d.y, d.x) * side + d * select(-0.5, 0.5, end) * min(w, 2.0) * 0.5) * w / res * p.w;
  let z = p.z - 0.0004 * p.w;
  return vec4f(xy, (z + p.w) * 0.5, p.w);
}
@fragment fn fs() -> @location(0) vec4f { return vec4f(U.col.rgb * U.col.a, U.col.a); }`;
const WGSL_FULL = `
struct FO { @builtin(position) pos : vec4f, @location(0) uv : vec2f };
@vertex fn vs(@builtin(vertex_index) v : u32) -> FO {
  let p = vec2f(select(-1.0, 3.0, v == 1u), select(-1.0, 3.0, v == 2u)); var o : FO;
  o.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); o.pos = vec4f(p, 0.0, 1.0); return o;
}`;
const WGSL_MIP = WGSL_FULL + `
@group(0) @binding(0) var t : texture_2d<f32>;
@group(0) @binding(1) var s : sampler;
@fragment fn fs(i : FO) -> @location(0) vec4f { return textureSampleLevel(t, s, i.uv, 0.0); }`;
// Screen filters. The main WebGPU canvas is always opaque, so source alpha counts as 1.
const WGSL_FILTER = WGSL_FULL + `
struct P { a : vec4f, px : vec4f }; // a: three numbers + kind; px: 1/w, 1/h, h
@group(0) @binding(0) var tSrc : texture_2d<f32>;
@group(0) @binding(1) var tKeep : texture_2d<f32>;
@group(0) @binding(2) var s : sampler;
@group(1) @binding(0) var<uniform> U : P;
fn lum(c : vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn hash(p : vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn src(uv : vec2f) -> vec3f { return textureSampleLevel(tSrc, s, uv, 0.0).rgb; }
@fragment fn fs(i : FO) -> @location(0) vec4f {
  let kind = i32(U.a.w); let A = U.a.xyz; var k = src(i.uv); let fc = vec2f(i.pos.x, U.px.z - i.pos.y);
  if (kind == 0) {
    let st = max(A.x, A.y); let sg = A.z / st; var sum = 1.0; var acc = k; let n = i32(min(ceil(sg * 3.0), 96.0));
    for (var j = 1; j <= n; j++) { let w = exp(-0.5 * f32(j * j) / (sg * sg)); let d = A.xy * U.px.xy * f32(j); acc += (src(i.uv + d) + src(i.uv - d)) * w; sum += 2.0 * w; }
    return vec4f(acc / sum, 1.0);
  }
  if (kind == 1) { k = mix(k, vec3f(lum(k)), A.x); }
  else if (kind == 2) { k = mix(k, 1.0 - k, A.x); }
  else if (kind == 3) { k = vec3f(step(A.x, lum(k))); }
  else if (kind == 4) { k = floor(k * A.x * 0.99999) / (A.x - 1.0); }
  else if (kind == 5) { k = (k - 0.5) * A.y + 0.5 + A.x - 1.0; }
  else if (kind == 6) { k = max(k - A.x, vec3f(0.0)) / max(1.0 - A.x, 0.001); }
  else if (kind == 7) { let b = textureSampleLevel(tKeep, s, i.uv, 0.0).rgb; return vec4f(b + k * A.x * (1.0 - clamp(b, vec3f(0.0), vec3f(1.0))), 1.0); }
  else if (kind == 8) { k += (hash(fc + A.y * 71.0) - 0.5) * A.x; }
  else if (kind == 9) { k *= 1.0 - A.x * smoothstep(0.35, 1.0, length((i.uv - 0.5) * 1.414)); }
  else if (kind == 10) { let q = (floor(fc / A.x) + 0.5) * A.x * U.px.xy; k = src(vec2f(q.x, 1.0 - q.y)); }
  else if (kind == 11) { k = mix(vec3f(lum(k)), k, A.x); }
  return vec4f(clamp(k, vec3f(0.0), vec3f(1.0)), 1.0);
}`;
// User shader scaffolding. g: group number for user uniforms and textures.
function _wgslUser(sh, stage, g) {
  const M = sh.module(), vs = stage === 'vertex', entries = {};
  if (stage === 'effect') entries.effect = SH_SIG.effect; else if (vs) entries.displace = SH_SIG.displace; else entries.surface = SH_SIG.surface;
  const r = M.build(entries, stage), n = Object.values(sh.uniforms).filter(t => t !== 'sampler2D').length;
  return { entry: r.entry[Object.keys(entries)[0]], code: `struct UB { t : vec4f, r : vec4f${n ? `, u : array<vec4f, ${n}>` : ''} };
@group(${g}) @binding(0) var<uniform> gfx_b : UB;
@group(${g}) @binding(1) var gfx_us : sampler;
${sh.samplers().map((k, i) => `@group(${g}) @binding(${i + 2}) var gfx_t_${k} : texture_2d<f32>;`).join('\n')}
${vs ? '' : 'var<private> gfx_fc : vec4f; var<private> gfx_ff : bool;'}
${WGSL_USER_HELPERS}
${r.code}` };
}
const WGSL_MOVE = (fn) => `
fn gfx_move(M : mat4x4f, a : vec3f, an : vec3f, uv : vec2f, wn : ptr<function, vec3f>) -> vec4f {
  let s = max(vec3f(length(M[0].xyz), length(M[1].xyz), length(M[2].xyz)), vec3f(1e-6));
  let Q = mat3x3f(M[0].xyz / s.x, M[1].xyz / s.y, M[2].xyz / s.z);
  let p = a * s; let n = normalize(an / s); let q = ${fn}(p, n, uv); let e = D.a.y * max(s.x, max(s.y, s.z));
  var t = cross(n, vec3f(1.0, 0.0, 0.0)); if (abs(n.y) < 0.9) { t = cross(n, vec3f(0.0, 1.0, 0.0)); } t = normalize(t); let b = cross(n, t);
  var dn = cross(${fn}(p + t * e, n, uv) - q, ${fn}(p + b * e, n, uv) - q);
  if (dot(dn, dn) > 0.0) { dn = normalize(dn); } else { dn = n; }
  var w = cross(Q[1], Q[2]) * dn.x + cross(Q[2], Q[0]) * dn.y + cross(Q[0], Q[1]) * dn.z;
  if (determinant(Q) < 0.0) { w = -w; }
  *wn = w; return vec4f(Q * q + M[3].xyz, 1.0);
}`;

class GPUBackend {
  static supported() { return typeof navigator !== 'undefined' && !!navigator.gpu; }

  constructor(canvas, headless = false, antialias = true, on = {}) {
    this.warn = on.warn; this.onFail = on.fail; this.onLost = on.lost; this.onReady = on.ready;
    this.samples = antialias ? 4 : 1; // 4x MSAA, the same as WebGL2 antialiasing
    this.canvas = canvas;
    this.name = 'webgpu';
    this.ready = false;
    this._bufs = {};                 // vertex buffers that grow as needed, one per kind
    this._texCache = new Map();      // element -> { tex, bind, w, h } (order = LRU)
    this._texMax = 512; this.queued = [];
    this._reset();
    this.headless = headless;        // Grafika.run(): render to a texture only, without a canvas context
  }

  _reset() { // state that is lost together with the GPU device
    this._bufs = {}; this._texCache = new Map(); this._tex3 = new Map(); this._geos = new Map(); this._p3 = new Map(); this._samp = new Map(); this._bound = new Set(); this._user = new WeakMap(); this._binds = new Map(); this._sm = {}; this._trash = [];
    this._pipes = {}; this._mods = {}; this._ids = 0; this._tick = 0; this._at = 0; this._arena = new Float32Array(4096); this._wait = 0;
    for (const k of ['_3d', '_flt', '_mip', '_abuf', '_dp', '_ping', '_target', '_ms', '_st', 'inited']) this[k] = null;
  }
  async init() {
    if (!GPUBackend.supported()) throw new Error('grafika.js: this browser does not support WebGPU.');
    this.adapter = await navigator.gpu.requestAdapter();
    if (!this.adapter) throw new Error('grafika.js: no WebGPU adapter found.');
    const lim = this.adapter.limits.maxTextureDimension2D;
    if (this.canvas.width > lim || this.canvas.height > lim) throw new Error('canvas ' + this.canvas.width + 'x' + this.canvas.height + ' exceeds the WebGPU device limit of ' + lim + ' px');
    const dev = this.device = await this.adapter.requestDevice({ requiredLimits: {
      maxTextureDimension2D: this.adapter.limits.maxTextureDimension2D, // the default is only 8192
      maxBufferSize: this.adapter.limits.maxBufferSize
    } });
    // WebGPU validation errors do not throw: report them so they are not lost silently.
    if (this._gone) { dev.destroy(); return this; } // the sketch was removed while waiting for the device
    let nErr = 0;
    dev.addEventListener('uncapturederror', e => {
      if (nErr++ >= 5) return;
      const oom = typeof GPUOutOfMemoryError !== 'undefined' && e.error instanceof GPUOutOfMemoryError;
      if (this.warn) this.warn('E_GPU', null, oom ? 'out of GPU memory' : 'WebGPU rejected a draw command: ' + e.error.message.split('\n')[0].slice(0, 200), oom ? 'Reduce the canvas size or pixelDensity, or use the option { antialias: false }.' : 'Try backend "webgl"; if it is correct there, this is a grafika.js bug.');
    });
    dev.lost.then(info => { if (!this._gone && this.device === dev) { this.ready = false; this._reset(); if (this.onLost) this.onLost(info.message || info.reason); } });
    this.format = navigator.gpu.getPreferredCanvasFormat();
    if (!this.headless) {
      this.ctx = this.canvas.getContext('webgpu');
      this.ctx.configure({
        device: dev, format: this.format, alphaMode: 'opaque',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST
      });
    }

    // Explicit layout: group 0 (projection) is shared by both pipelines.
    this.bgl0 = dev.createBindGroupLayout({ entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }
    ] });
    this.bglTex = dev.createBindGroupLayout({ entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } }
    ] });

    this.ubuf = dev.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.bind0 = dev.createBindGroup({
      layout: this.bgl0, entries: [{ binding: 0, resource: { buffer: this.ubuf } }]
    });
    this.sampler = dev.createSampler({
      magFilter: 'linear', minFilter: 'linear',
      addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge'
    });

    const layouts = [[this.bgl0], [this.bgl0, this.bglTex]].map(l => dev.createPipelineLayout({ bindGroupLayouts: l }));
    const mods = [WGSL_2D, WGSL_TEX].map(code => dev.createShaderModule({ code }));
    const buffers = [
      { arrayStride: 24, attributes: [
        { shaderLocation: 0, offset: 0, format: 'float32x2' },
        { shaderLocation: 1, offset: 8, format: 'float32x4' }] },
      { arrayStride: 32, attributes: [
        { shaderLocation: 0, offset: 0,  format: 'float32x2' },
        { shaderLocation: 1, offset: 8,  format: 'float32x2' },
        { shaderLocation: 2, offset: 16, format: 'float32x4' }] }
    ];
    // k: 0 color, 1 texture, 2 clip shape (stencil +1), 3 clear stencil
    this._makePipe = (kind, bm) => {
      const k = kind === 1 ? 1 : 0, face = { compare: kind === 3 ? 'always' : 'equal', passOp: kind === 2 ? 'increment-clamp' : kind === 3 ? 'zero' : 'keep' };
      const [cs, cd, as, ad] = BLEND[bm];
      return dev.createRenderPipeline({
        layout: layouts[k],
        vertex: { module: mods[k], entryPoint: 'vs', buffers: [buffers[k]] },
        fragment: { module: mods[k], entryPoint: 'fs', targets: [{ format: this.format, writeMask: kind > 1 ? 0 : 15, blend: {
          color: { srcFactor: cs, dstFactor: cd }, alpha: { srcFactor: as, dstFactor: ad } } }] },
        primitive: { topology: 'triangle-list' },
        depthStencil: { format: 'stencil8', stencilFront: face, stencilBack: face },
        multisample: { count: this.samples }
      });
    };
    this.pipe(0, 'blend'); this.pipe(1, 'blend');

    this.inited = true; this.ready = true;
    for (const sh of this.queued.splice(0)) this.prepare(sh);
    return this;
  }

  pipe(k, bm) { return this._pipes[k + bm] || (this._pipes[k + bm] = this._makePipe(k, bm)); }

  // Write data to a named vertex buffer; the buffer grows (x1.5, multiples of 256) when needed.
  _upload(name, f32) {
    const dev = this.device;
    let b = this._bufs[name];
    if (!b || b.cap < f32.byteLength) {
      if (b) b.buf.destroy();
      const cap = Math.ceil(f32.byteLength * 1.5 / 256) * 256;
      b = this._bufs[name] = {
        cap, buf: dev.createBuffer({ size: cap, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
      };
    }
    dev.queue.writeBuffer(b.buf, 0, f32.buffer, f32.byteOffset, f32.byteLength);
    return b.buf;
  }

  _fit(el, w, h) { return _fitElement(el, w, h, this.device.limits.maxTextureDimension2D, this.warn); }
  // Canvases never drawn to and cross-origin images throw here, not later as a GPU error.
  _copy(source, texture, w, h) {
    try { this.device.queue.copyExternalImageToTexture({ source }, { texture, premultipliedAlpha: !source.__gfxRaw }, [w, h]); return true; }
    catch (e) {
      if (typeof source.getContext === 'function' && !source.getContext('webgl2') && !source.getContext('2d')) return false;
      try { this.device.queue.copyExternalImageToTexture({ source }, { texture, premultipliedAlpha: !source.__gfxRaw }, [w, h]); return true; }
      catch (q) { if (this.warn) this.warn('E_IMAGE_LOAD', 'image', 'the GPU cannot use this image: ' + q.message, 'Images from other domains need a CORS header.'); return false; }
    }
  }
  // Get (or upload) the texture for an image/canvas element. null when not ready.
  texture(el) {
    let e = this._texCache.get(el);
    const [w, h] = _elementSize(el), ver = _elementVersion(el);
    if (e && (e.w !== w || e.h !== h)) { // the element changed size -> create again
      e.tex.destroy(); this._texCache.delete(el); e = null;
    }
    if (e) {
      if (e.ver !== ver) { // content changed, same size -> copy into the existing texture
        const f = this._fit(el, w, h); this._copy(f.src, e.tex, f.w, f.h);
        e.ver = ver;
      }
      this._texCache.delete(el); this._texCache.set(el, e); // refresh LRU
      return e;
    }
    if (!w || !h) return null;
    const dev = this.device, f = this._fit(el, w, h);
    const tex = dev.createTexture({
      size: [f.w, f.h], format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    });
    if (!this._copy(f.src, tex, f.w, f.h)) { tex.destroy(); return null; }
    const bind = dev.createBindGroup({ layout: this.bglTex, entries: [
      { binding: 0, resource: this.sampler },
      { binding: 1, resource: tex.createView() }
    ] });
    e = { tex, bind, w, h, ver };
    this._texCache.set(el, e);
    return e;
  }

  // Persistent target texture: frames are drawn here (load/clear), then copied
  // to the canvas texture. A WebGPU canvas texture does not survive between frames.
  _ensureTarget() {
    const w = this.canvas.width, h = this.canvas.height;
    if (this._target && this._tw === w && this._th === h) return false;
    if (this._target) this._target.destroy();
    if (this._ms) { this._ms.destroy(); this._ms = null; }
    if (this._st) { this._st.destroy(); this._st = null; }
    this._target = this.device.createTexture({
      size: [w, h], format: this.format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING // read by filter()
    });
    if (this.samples > 1) this._ms = this.device.createTexture({ // persistent as well so accumulation stays smooth
      size: [w, h], format: this.format, sampleCount: this.samples, usage: GPUTextureUsage.RENDER_ATTACHMENT
    });
    if (this._ms) { // Direct3D 12 needs a clear before the first antialiasing resolve: without it, Firefox on AMD keeps the texture black
      const enc = this.device.createCommandEncoder();
      enc.beginRenderPass({ colorAttachments: [{ view: this._target.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] }).end();
      this.device.queue.submit([enc.finish()]);
    }
    this._tw = w; this._th = h;
    return true; // new texture -> must be cleared
  }

  render2D(segments, clearColor, proj, doClear = true) {
    const dev = this.device;
    const fresh = this._ensureTarget();
    if (!this._st) this._st = dev.createTexture({ size: [this._tw, this._th], format: 'stencil8', sampleCount: this.samples, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    let { col, tex, draws } = pack2DSegments(segments), full = 0;
    if (draws.some(d => d.k === 2)) { // add a full-canvas quad to clear the stencil mid pass
      full = col.length / 6;
      const c = new Float32Array(col.length + 36); c.set(col); col = c;
      [[-1e5, -1e5], [1e5, -1e5], [1e5, 1e5], [-1e5, -1e5], [1e5, 1e5], [-1e5, 1e5]].forEach((p, i) => col.set(p, (full + i) * 6));
    }

    // Finish every texture upload BEFORE encoding the pass.
    for (const d of draws) if (d.k === 1) d.entry = this.texture(d.el);

    const vbCol = col.length ? this._upload('col', col) : null;
    const vbTex = tex.length ? this._upload('tex', tex) : null;
    dev.queue.writeBuffer(this.ubuf, 0, proj.buffer, proj.byteOffset, 64);

    const enc = dev.createCommandEncoder();
    const pass = enc.beginRenderPass({
      colorAttachments: [{
        view: (this._ms || this._target).createView(),
        ...(this._ms ? { resolveTarget: this._target.createView() } : {}),
        clearValue: { r: clearColor[0], g: clearColor[1], b: clearColor[2], a: 1 },
        loadOp: (doClear || fresh) ? 'clear' : 'load',
        storeOp: 'store'
      }],
      depthStencilAttachment: { view: this._st.createView(), stencilClearValue: 0, stencilLoadOp: 'clear', stencilStoreOp: 'discard' }
    });
    pass.setBindGroup(0, this.bind0);
    let cur = -1, bm = null;
    let dirty = false;
    pass.setStencilReference(0);
    for (const d of draws) {
      if (d.k === 2) {
        pass.setVertexBuffer(0, vbCol); cur = -1;
        if (dirty) { pass.setPipeline(this.pipe(3, 'blend')); pass.draw(6, 1, full); }
        dirty = d.chain.length > 0;
        if (dirty) pass.setPipeline(this.pipe(2, 'blend'));
        d.chain.forEach((m, i) => { pass.setStencilReference(i); if (m.count) pass.draw(m.count, 1, m.first); });
        pass.setStencilReference(d.chain.length);
        continue;
      }
      if (d.k && !d.entry) continue; // image not ready yet
      if (cur !== d.k) pass.setVertexBuffer(0, d.k ? vbTex : vbCol);
      if (cur !== d.k || bm !== d.bm) pass.setPipeline(this.pipe(d.k, d.bm));
      cur = d.k; bm = d.bm;
      if (d.k) pass.setBindGroup(1, d.entry.bind);
      pass.draw(d.count, 1, d.first);
    }
    pass.end();
    if (this.ctx) enc.copyTextureToTexture(
      { texture: this._target }, { texture: this.ctx.getCurrentTexture() }, [this._tw, this._th]);
    dev.queue.submit([enc.finish()]);
    // Evict AFTER submit: textures still used by this frame must not be destroyed.
    while (this._texCache.size > this._texMax) {
      const [oldEl, old] = this._texCache.entries().next().value;
      old.tex.destroy(); this._texCache.delete(oldEl);
    }
  }

  // Copy the persistent target to the canvas again so it can be read (drawImage/toBlob) in this task.
  present() {
    if (!this._target || !this.ctx) return;
    const enc = this.device.createCommandEncoder();
    enc.copyTextureToTexture(
      { texture: this._target }, { texture: this.ctx.getCurrentTexture() }, [this._tw, this._th]);
    this.device.queue.submit([enc.finish()]);
  }
}

/* ---------------------------- WebGPU: 3D and filters ---------------------------- */
Object.assign(GPUBackend.prototype, {
  _init3D() {
    if (this._3d) return this._3d;
    const dev = this.device, V = GPUShaderStage.VERTEX, Fr = GPUShaderStage.FRAGMENT, tex = (binding, x) => ({ binding, visibility: Fr, texture: x || {} }), L = (entries) => dev.createBindGroupLayout({ entries });
    const samp = (mode) => dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: mode, addressModeV: mode, maxAnisotropy: 8 });
    const depth = { sampleType: 'depth', viewDimension: '2d-array' };
    const q = this._3d = {
      dyn: L([{ binding: 0, visibility: V | Fr, buffer: { type: 'uniform', hasDynamicOffset: true } }]),
      frame: L([{ binding: 0, visibility: V | Fr, buffer: {} }, tex(1), { binding: 2, visibility: Fr, sampler: {} }, tex(3, depth), tex(4, depth), { binding: 5, visibility: Fr, sampler: { type: 'comparison' } }]),
      mats: new Map(), samp: new Map(),
      rep: samp('repeat'), cla: samp('clamp-to-edge'), cmp: dev.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' }),
      fbuf: dev.createBuffer({ size: 1920, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      white: dev.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }),
      ones: dev.createBuffer({ size: 16, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
    };
    dev.queue.writeTexture({ texture: q.white }, new Uint8Array([255, 255, 255, 255]), { bytesPerRow: 4 }, [1, 1]);
    dev.queue.writeBuffer(q.ones, 0, new Float32Array([1, 1, 1, 1]));
    q.whiteE = { view: q.white.createView(), id: 0, w: 1, h: 1 };
    q.vb = [[0, 12, 'float32x3'], [1, 12, 'float32x3'], [2, 8, 'float32x2'], [3, 16, 'float32x4']].map(([l, s, format]) => ({ arrayStride: s, attributes: [{ shaderLocation: l, offset: 0, format }] }));
    q.vbOne = { arrayStride: 0, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }] };
    q.inst = { arrayStride: 96, stepMode: 'instance', attributes: [0, 1, 2, 3, 4, 5].map(i => ({ shaderLocation: 4 + i, offset: i * 16, format: 'float32x4' })) };
    return q;
  },
  _module(name, code) { this._mods = this._mods || {}; return this._mods[name] || (this._mods[name] = this.device.createShaderModule({ code: code() })); },
  _blendOf(bm) { const [cs, cd, as, ad] = BLEND[bm]; return { color: { srcFactor: cs, dstFactor: cd }, alpha: { srcFactor: as, dstFactor: ad } }; },
  _userLayout(sh) { // uniforms + samplers + textures of the user shader
    let P = this._user.get(sh); if (P) return P;
    const vis = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    P = { bgl: this.device.createBindGroupLayout({ entries: [{ binding: 0, visibility: vis, buffer: { type: 'uniform', hasDynamicOffset: true } }, { binding: 1, visibility: vis, sampler: {} }, ...sh.samplers().map((_, i) => ({ binding: i + 2, visibility: vis, texture: {} }))] }), pipes: {}, mods: {} };
    this._user.set(sh, P); return P;
  },
  /* Mesh pipelines. kind: 'main' | 'depth'. Created once per state combination. */
  _matLayout(n) {
    const q = this._init3D(), vis = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT; let L = q.mats.get(n);
    if (!L) q.mats.set(n, L = this.device.createBindGroupLayout({ entries: Array.from({ length: 2 * n }, (_, i) => i % 2 ? { binding: i, visibility: vis, sampler: {} } : { binding: i, visibility: vis, texture: {} }) }));
    return L;
  },
  _sampler3(code) {
    const q = this._init3D(); let p = q.samp.get(code); if (p) return p;
    const W = { r: 'repeat', c: 'clamp-to-edge', m: 'mirror-repeat' }, l = code[2] === 'l', N = code[2] === 'N';
    q.samp.set(code, p = this.device.createSampler({ addressModeU: W[code[0]], addressModeV: W[code[1]], magFilter: l ? 'linear' : 'nearest', minFilter: N ? 'nearest' : 'linear', mipmapFilter: N ? 'nearest' : 'linear', lodMaxClamp: N ? 0 : 32, maxAnisotropy: l ? 8 : 1 }));
    return p;
  },
  _meshPipe(kind, K, sh, bm, write, face, vcol) {
    const q = this._init3D(), own = sh ? this._userLayout(sh) : null, key = [kind, K.key, bm, write, face, vcol].join('/'), store = own ? own.pipes : this._pipes;
    if (store['m' + key]) return store['m' + key];
    const dev = this.device, depth = kind === 'depth', move = sh && sh.displace, surf = sh && sh.surface;
    const cached = (k, code) => { k += K.key; return own ? own.mods[k] || (own.mods[k] = dev.createShaderModule({ code: code() })) : this._module(k, code); };
    const vm = cached(depth ? 'd:' : 'v:', () => { const u = move && _wgslUser(sh, 'vertex', 3), body = u ? u.code + WGSL_MOVE(u.entry) : ''; return depth ? _wgslDepth(K, body, !!u) : WGSL_FRAME + _wgslDraw(K) + _wgslVI(K) + body + _wgslVS(K, !!u); });
    const fm = depth ? vm : cached('f:', () => { const u = surf && _wgslUser(sh, 'fragment', 3); return WGSL_FRAME + _wgslDraw(K) + _wgslVI(K) + (u ? u.code : '') + _wgslFS(K, u && u.entry); });
    const layout = dev.createPipelineLayout({ bindGroupLayouts: [depth ? q.dyn : q.frame, q.dyn, this._matLayout(K.n), ...(own ? [own.bgl] : [])] });
    return (store['m' + key] = dev.createRenderPipeline({
      layout, vertex: { module: vm, entryPoint: 'vs', buffers: [q.vb[0], q.vb[1], q.vb[2], vcol ? q.vb[3] : q.vbOne, q.inst, ...(K.uv2 ? [{ arrayStride: 8, attributes: [{ shaderLocation: 10, offset: 0, format: 'float32x2' }] }] : [])] },
      fragment: { module: fm, entryPoint: 'fs', targets: depth ? [] : [{ format: this.format, blend: this._blendOf(bm) }] },
      primitive: { topology: 'triangle-list', cullMode: face ? 'back' : 'none', frontFace: face < 0 ? 'cw' : 'ccw' },
      depthStencil: { format: 'depth24plus', depthCompare: 'less', depthWriteEnabled: write, ...(depth ? { depthBias: 4, depthBiasSlopeScale: 1.5 } : {}) },
      multisample: { count: depth ? 1 : this.samples }
    }));
  },
  _linePipe(bm, write) {
    const q = this._init3D(), key = 'l' + bm + write; if (this._pipes[key]) return this._pipes[key];
    const m = this._module('line', () => WGSL_LINE);
    return (this._pipes[key] = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [q.dyn] }),
      vertex: { module: m, entryPoint: 'vs', buffers: [{ arrayStride: 24, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }] }] },
      fragment: { module: m, entryPoint: 'fs', targets: [{ format: this.format, blend: this._blendOf(bm) }] },
      primitive: { topology: 'triangle-list' }, depthStencil: { format: 'depth24plus', depthCompare: 'less', depthWriteEnabled: write }, multisample: { count: this.samples }
    }));
  },
  _skyPipe() {
    const q = this._init3D(); if (this._pipes.sky) return this._pipes.sky;
    const m = this._module('sky', () => WGSL_SKY);
    return (this._pipes.sky = this.device.createRenderPipeline({ layout: this.device.createPipelineLayout({ bindGroupLayouts: [q.frame] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: this.format }] },
      depthStencil: { format: 'depth24plus', depthCompare: 'always', depthWriteEnabled: false }, multisample: { count: this.samples } }));
  },

  /* Compile user shaders early, in createShader(). WGSL errors arrive late (async),
     so `ready` is held until the result is known; on failure the backend owner moves to WebGL2. */
  prepare(sh, hold = true) { // hold = false: created inside draw(), this frame is still drawn
    const dev = this.device; if (!dev || this._user.has(sh)) return;
    if (hold) { this.ready = false; this._wait++; }
    dev.pushErrorScope('validation');
    let err = null;
    try { if (sh.effect) this._effectPipe(sh); if (sh.surface || sh.displace) { this._meshPipe('main', _LOOK0.V, sh, 'blend', true, 0, false); if (sh.displace) this._meshPipe('depth', _LOOK0.V, sh, 'blend', true, 0, false); } } catch (e) { err = e; }
    dev.popErrorScope().then(e => { if (this.device !== dev || this._gone) return; if (hold) this._wait--; if (err || e) this.onFail && this.onFail('the shader cannot be translated to WGSL: ' + String((err || e).message).split('\n')[0].slice(0, 200)); else if (hold && !this._wait && this.inited) { this.ready = true; if (this.onReady) this.onReady(); } }, () => { /* device lost: handled by dev.lost */ });
  },

  /* ---- resources ---- */
  // 3D textures with mipmaps; kept apart from the 2D cache, which does not use them.
  texture3(el) {
    let e = this._tex3.get(el); const [w0, h0] = _elementSize(el), ver = _elementVersion(el), dev = this.device;
    if (e && (e.w !== w0 || e.h !== h0)) { this._trash.push(e.tex); this._tex3.delete(el); e = null; }
    if (e && e.ver === ver) { e.used = this._tick; return e; }
    if (!w0 || !h0) return null;
    const f = this._fit(el, w0, h0); if (!f) return null;
    const { src, w, h } = f;
    if (!e) {
      const levels = 1 + Math.floor(Math.log2(Math.max(w, h)));
      const tex = dev.createTexture({ size: [w, h], format: 'rgba8unorm', mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
      e = { tex, w: w0, h: h0, levels, view: tex.createView(), id: ++this._ids };
      this._tex3.set(el, e);
    }
    if (!this._copy(src, e.tex, w, h)) { this._trash.push(e.tex); this._tex3.delete(el); return null; }
    e.ver = ver; e.used = this._tick; this._mips(e);
    return e;
  },
  _hdr3(img) {
    let e = this._tex3.get(img); if (e) { e.used = this._tick; return e; }
    const L = img._levels, { w, h } = L[0], tex = this.device.createTexture({ size: [w, h], format: 'rgba16float', mipLevelCount: L.length, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    L.forEach((q, i) => this.device.queue.writeTexture({ texture: tex, mipLevel: i }, q.half, { bytesPerRow: q.w * 8 }, [q.w, q.h]));
    e = { tex, w, h, view: tex.createView(), id: ++this._ids, used: this._tick }; this._tex3.set(img, e); return e;
  },
  _mips(e) {
    const dev = this.device;
    if (!this._mip) { const m = dev.createShaderModule({ code: WGSL_MIP }); this._mip = { p: dev.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } }) }; }
    if (e.levels < 2) return;
    const enc = dev.createCommandEncoder(), v = (i) => e.tex.createView({ baseMipLevel: i, mipLevelCount: 1 });
    for (let i = 1; i < e.levels; i++) {
      const pass = enc.beginRenderPass({ colorAttachments: [{ view: v(i), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
      pass.setPipeline(this._mip.p); pass.setBindGroup(0, dev.createBindGroup({ layout: this._mip.p.getBindGroupLayout(0), entries: [{ binding: 0, resource: v(i - 1) }, { binding: 1, resource: this.sampler }] }));
      pass.draw(3); pass.end();
    }
    dev.queue.submit([enc.finish()]);
  },
  _buf(data, usage) {
    const n = (data.byteLength + 3) & ~3, b = this.device.createBuffer({ size: Math.max(4, n), usage: usage | GPUBufferUsage.COPY_DST });
    this._fill(b, data); return b;
  },
  _fill(b, data) { // writeBuffer requires multiples of 4 bytes
    let d = data; if (d.byteLength % 4) { d = new Uint8Array((d.byteLength + 3) & ~3); d.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)); }
    if (d.byteLength) this.device.queue.writeBuffer(b, 0, d.buffer, d.byteOffset, d.byteLength);
  },
  geom(g) {
    let e = this._geos.get(g);
    if (!e) {
      const U = GPUBufferUsage;
      e = { b: [this._buf(g.positions, U.VERTEX), this._buf(g.normals, U.VERTEX), this._buf(g.uvs, U.VERTEX), g.colors ? this._buf(g.colors, U.VERTEX) : null, g.uvs2 ? this._buf(g.uvs2, U.VERTEX) : null], i: this._buf(g.indices, U.INDEX), n: g.indices.length, f: g.indices instanceof Uint32Array ? 'uint32' : 'uint16', ver: g._ver, lines: null };
      this._geos.set(g, e);
    } else if (e.ver !== g._ver) { e.ver = g._ver; this._fill(e.b[0], g.positions); this._fill(e.b[1], g.normals); if (e.lines) { this._trash.push(e.lines.b); e.lines = null; } }
    e.used = this._tick; return e;
  },
  _shadowTex(slot, size, layers) {
    const o = this._sm[slot]; if (o && o.size === size && o.layers >= layers) return o;
    if (o) this._trash.push(o.tex);
    const tex = this.device.createTexture({ size: [size, size, layers], format: 'depth24plus', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
    return (this._sm[slot] = { tex, size, layers, id: ++this._ids, view: tex.createView({ dimension: '2d-array' }), at: Array.from({ length: layers }, (_, i) => tex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 })) });
  },
  // All uniforms of one render: each record is 256-byte aligned, sent once.
  _rec(data) {
    const n = Math.ceil(data.length / 64) * 64; let A = this._arena;
    if (this._at + n > A.length) { const B = new Float32Array(Math.max(A.length * 2, this._at + n)); B.set(A); this._arena = A = B; }
    A.set(data, this._at); const o = this._at * 4; this._at += n; return o;
  },
  _group(key, layout, entries) {
    let g = this._binds.get(key); if (!g) { if (this._binds.size > 2000) this._binds.clear(); this._binds.set(key, g = this.device.createBindGroup({ layout, entries: entries().map((resource, binding) => ({ binding, resource })) })); }
    return g;
  },
  _userRec(c) {
    const B = c.shb, v = [B.time, B.frame, 0, 0, B.w, B.h, B.mx, B.my], T = [];
    for (const [t, x] of Object.values(c.shu)) if (t === 'sampler2D') { if (T.length < 8) T.push((x && this.texture3(x)) || this._3d.whiteE); } else for (let i = 0; i < 4; i++) v.push(x[i] || 0);
    return { o: this._rec(v), n: v.length * 4, T };
  },
  _userBind(sh, r) { const q = this._3d, P = this._userLayout(sh); return this._group(['u', sh.id, this._abuf.id, r.n, ...r.T.map(t => t.id)].join(), P.bgl, () => [{ buffer: this._abuf.b, size: r.n }, q.rep, ...r.T.map(t => t.view)]); },
  _flushArena() {
    const n = this._at * 4;
    if (!this._abuf || this._abuf.cap < n) { if (this._abuf) this._trash.push(this._abuf.b); const cap = Math.max(65536, n * 2); this._abuf = { cap, id: ++this._ids, b: this.device.createBuffer({ size: cap, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }) }; }
    this.device.queue.writeBuffer(this._abuf.b, 0, this._arena.buffer, 0, n);
  },

  /* ---- one 3D render ---- */
  render3D({ cmds, cam, L, S, shadow, clear, doClear, clearDepth }) {
    const q = this._init3D(), dev = this.device, fresh = this._ensureTarget(), W = this._tw, H = this._th;
    if (!this._dp || this._dp.w !== W || this._dp.h !== H) { if (this._dp) this._trash.push(this._dp.t); this._dp = { w: W, h: H, t: dev.createTexture({ size: [W, H], format: 'depth24plus', sampleCount: this.samples, usage: GPUTextureUsage.RENDER_ATTACHMENT }) }; clearDepth = true; }
    this._at = 0; const inst = []; let nInst = 0;
    const group = (list, merge) => { const { out, data } = _groupCmds(list, merge); for (const g of out) { g.first = nInst + g.at / 96; } inst.push(data); nInst += list.length; return out; };
    const hdr = S.env && S.env.src.hdr, E = S.env && (hdr ? this._hdr3(hdr) : this.texture3(S.env.src.el)), lit = L.on || !!E;
    const setup = (g) => {
      const c = g.c, lk = c.lk, w = q.whiteE, X = lk.slots.map(t => this.texture3(t.el) || w), bb = lk.V.proj ? _bounds(c.geom) : [0, 0, 0, 0, 0, 0];
      g.geo = this.geom(c.geom); g.n = 4 * 28 + lk.uv.length * 4;
      g.o = this._rec([...c.emis.slice(0, 3), 0, lit && !c.flat ? 1 : 0, _geomEps(c.geom), 0, 0, ...lk.mp, bb[0], bb[1], bb[2], 0, bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2], 0, ...lk.uv]);
      g.b = this._group('m' + X.map((x, i) => x.id + lk.slots[i].samp).join(), this._matLayout(X.length), () => X.flatMap((x, i) => [x.view, this._sampler3(lk.slots[i].samp)]));
      if (c.sh) g.u = this._userRec(c);
      return g;
    };
    // shadows
    let map = null; const jobs = [];
    if (shadow) {
      const list = _casters(cmds), J = _shadowJobs(list, L, shadow, dev.limits.maxTextureDimension2D, true);
      if (J) { map = J.out; const G = group(list, true).map(setup); if (J.vps.length) jobs.push([this._shadowTex('map', J.N, J.vps.length), J.vps, G]); if (J.cube) jobs.push([this._shadowTex('cube', J.n, 6), J.cube, G]); for (const j of jobs) j[1] = j[1].map(vp => this._rec(vp)); }
    }
    const { solid, glass } = _split3(cmds, cam.view), vp = M4.mul(cam.proj, cam.view);
    const G1 = group(solid.filter(c => !c.line), true).map(setup), G2 = group(glass.filter(c => !c.line), false).map(setup);
    const pts = []; let nPts = 0;
    const line = (c) => { const r = { c, o: this._rec([...(c.geom ? M4.mul(vp, c.model) : vp), ...c.color, W, H, Math.max(1, c.width), 0]) }; if (c.geom) { const e = this.geom(c.geom); if (!e.lines) { const d = _edges(c.geom); e.lines = { b: this._buf(d, GPUBufferUsage.VERTEX), n: d.length / 6 }; } r.e = e.lines; } else { r.at = nPts; r.n = c.pts.length / 6; nPts += c.pts.length; pts.push(c.pts); } return r; };
    const L1 = solid.filter(c => c.line).map(line), L2 = new Map(glass.filter(c => c.line).map(c => [c, line(c)]));
    // data frame
    const f = new Float32Array(480), put = (o, a) => { if (a) f.set(a, o); }, vv = M4.clone(cam.view); vv[12] = vv[13] = vv[14] = 0;
    put(0, cam.view); put(16, cam.proj); put(32, M4.invert(M4.mul(cam.proj, vv)));
    put(48, [cam.eye[0], cam.eye[1], cam.eye[2], cam.proj[15]]); put(52, [S.tone ? (S.tone.mode === 'linear' ? 2 : 1) : 0, S.tone ? S.tone.exposure : 1, hdr ? 1 : 0]); put(56, E ? [1, S.env.intensity, hdr ? hdr._levels.length + 0.5 : Math.log2(Math.max(E.w, E.h)), S.env.rot] : [0, 0, 0]);
    put(60, map ? [map.strength, map.soft, map.dir] : [0, 0, -1]); put(64, L.ambient); put(68, L.sky); put(72, L.ground); put(76, [L.nDir, L.nPt, S.fog ? S.fog.far : 0]); if (S.fog) put(80, [...S.fog.color.slice(0, 3), S.fog.near]);
    for (let i = 0; i < L.nDir; i++) { put(84 + i * 4, L.dirDir.subarray(i * 3, i * 3 + 3)); put(100 + i * 4, L.dirCol.subarray(i * 3, i * 3 + 3)); }
    for (let i = 0; i < L.nPt; i++) { put(116 + i * 4, [...L.ptPos.subarray(i * 3, i * 3 + 3), L.ptIn[i]]); put(148 + i * 4, [...L.ptCol.subarray(i * 3, i * 3 + 3), map ? map.pt[i] : -1]); put(180 + i * 4, L.ptCone.subarray(i * 4, i * 4 + 4)); }
    if (map) { put(212, map.mats); for (let i = 0; i < 4; i++) put(276 + i * 4, map.tex.subarray(i * 2, i * 2 + 2)); put(292, map.pmats); put(388, map.ptex); }
    if (hdr) for (let i = 0; i < 9; i++) put(392 + i * 4, hdr._sh.subarray(i * 3, i * 3 + 3));
    dev.queue.writeBuffer(q.fbuf, 0, f, 0, 428);
    this._flushArena();
    let ib = null; if (nInst) { const d = new Float32Array(nInst * 24); let o = 0; for (const a of inst) { d.set(a, o); o += a.length; } ib = this._upload('inst', d); }
    let lb = null; if (nPts) { const d = new Float32Array(nPts); let o = 0; for (const a of pts) { d.set(a, o); o += a.length; } lb = this._upload('line', d); }
    const sm = this._sm.map || this._shadowTex('map', 1, 1), sc = this._sm.cube || this._shadowTex('cube', 1, 1), env = E || q.whiteE, ab = this._abuf;
    const b0 = this._group('f' + [env.id, sm.id, sc.id], q.frame, () => [{ buffer: q.fbuf }, env.view, this._sampler3('rcl'), sm.view, sc.view, q.cmp]);
    const dyn = (n) => this._group('d' + ab.id + '/' + n, q.dyn, () => [{ buffer: ab.b, size: n }]);
    const enc = dev.createCommandEncoder();
    const mesh = (pass, g, pipe) => {
      const c = g.c, e = g.geo; pass.setPipeline(pipe); pass.setBindGroup(1, dyn(g.n), [g.o]); pass.setBindGroup(2, g.b);
      if (g.u) pass.setBindGroup(3, this._userBind(c.sh, g.u), [g.u.o]);
      for (let i = 0; i < 4; i++) pass.setVertexBuffer(i, e.b[i] || q.ones); pass.setVertexBuffer(4, ib); if (c.lk.V.uv2) pass.setVertexBuffer(5, e.b[4] || e.b[2]); pass.setIndexBuffer(e.i, e.f);
      pass.drawIndexed(e.n, g.list.length, 0, 0, g.first); this.draws++;
    };
    this.draws = 0;
    for (const [T, vps, G] of jobs) vps.forEach((o, i) => {
      const pass = enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: T.at[i], depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
      pass.setBindGroup(0, dyn(64), [o]);
      for (const g of G) mesh(pass, g, this._meshPipe('depth', g.c.lk.V, g.c.sh && g.c.sh.displace ? g.c.sh : null, 'blend', true, 0, !!g.c.geom.colors));
      pass.end();
    });
    const drawnShadow = this.draws; const a = clear[3] === undefined ? 1 : clear[3];
    const pass = enc.beginRenderPass({
      colorAttachments: [{ view: (this._ms || this._target).createView(), ...(this._ms ? { resolveTarget: this._target.createView() } : {}), clearValue: { r: clear[0] * a, g: clear[1] * a, b: clear[2] * a, a: 1 }, loadOp: doClear || fresh ? 'clear' : 'load', storeOp: 'store' }],
      depthStencilAttachment: { view: this._dp.t.createView(), depthClearValue: 1, depthLoadOp: clearDepth ? 'clear' : 'load', depthStoreOp: 'store' }
    });
    if (E && S.env.background && clearDepth) { pass.setPipeline(this._skyPipe()); pass.setBindGroup(0, b0); pass.draw(3); }
    const main = (g, write) => { pass.setBindGroup(0, b0); mesh(pass, g, this._meshPipe('main', g.c.lk.V, g.c.sh, g.c.bm, write, g.c.face || 0, !!g.c.geom.colors)); };
    const stroke = (r, write) => { pass.setPipeline(this._linePipe(r.c.bm, write)); pass.setBindGroup(0, dyn(96), [r.o]); if (r.e) { if (!r.e.n) return; pass.setVertexBuffer(0, r.e.b); pass.draw(6, r.e.n); } else { pass.setVertexBuffer(0, lb, r.at * 4); pass.draw(6, r.n); } };
    for (const g of G1) main(g, true);
    for (const r of L1) stroke(r, true);
    let gi = 0, left = 0;
    for (const c of glass) {
      const w = c.color[3] >= 1 && c.bm === 'blend' && !c.flat;
      if (c.line) { stroke(L2.get(c), w); continue; }
      if (left > 0) { left--; continue; }
      const g = G2[gi++]; main(g, w); left = g.list.length - 1;
    }
    pass.end(); this.draws -= drawnShadow;
    this._toCanvas(enc); dev.queue.submit([enc.finish()]);
  },
  _toCanvas(enc) { if (this.ctx) enc.copyTextureToTexture({ texture: this._target }, { texture: this.ctx.getCurrentTexture() }, [this._tw, this._th]); },

  /* ---- filter ---- */
  _effectPipe(sh) {
    const P = this._userLayout(sh); if (P.pipes.effect) return P.pipes.effect;
    const dev = this.device, F = this._filterInit(), u = _wgslUser(sh, 'effect', 1);
    const m = dev.createShaderModule({ code: 'diagnostic(off, derivative_uniformity);' + WGSL_FULL + `
@group(0) @binding(0) var tSrc : texture_2d<f32>;
@group(0) @binding(1) var tKeep : texture_2d<f32>;
@group(0) @binding(2) var sSrc : sampler;
fn gfx_tex(uv : vec2f) -> vec4f { return vec4f(textureSampleLevel(tSrc, sSrc, uv, 0.0).rgb, 1.0); }
${u.code}
@fragment fn fs(i : FO) -> @location(0) vec4f { gfx_fc = vec4f(i.pos.x, gfx_b.r.y - i.pos.y, i.pos.zw); gfx_ff = true;
  let c = clamp(${u.entry}(i.uv, gfx_tex(i.uv)), vec4f(0.0), vec4f(1.0)); return vec4f(c.rgb * c.a, 1.0); }` });
    return (P.pipes.effect = dev.createRenderPipeline({ layout: dev.createPipelineLayout({ bindGroupLayouts: [F.src, P.bgl] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: this.format }] } }));
  },
  _filterInit() {
    if (this._flt) return this._flt;
    const q = this._init3D(), dev = this.device, Fr = GPUShaderStage.FRAGMENT, m = dev.createShaderModule({ code: WGSL_FILTER });
    const src = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: Fr, texture: {} }, { binding: 1, visibility: Fr, texture: {} }, { binding: 2, visibility: Fr, sampler: {} }] });
    const mk = (count) => dev.createRenderPipeline({ layout: dev.createPipelineLayout({ bindGroupLayouts: [src, q.dyn] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: this.format }] }, multisample: { count } });
    return (this._flt = { src, one: mk(1), ms: this.samples > 1 ? mk(this.samples) : null });
  },
  // passes as in GLBackend.filter: [kind, a, b, c] or ['user', shader, { shu, shb }].
  filter(passes) {
    this._ensureTarget(); const dev = this.device, F = this._filterInit(), W = this._tw, H = this._th; this._at = 0;
    if (!this._ping || this._ping.w !== W || this._ping.h !== H) { if (this._ping) this._trash.push(...this._ping.t); this._ping = { w: W, h: H, t: [0, 1].map(() => dev.createTexture({ size: [W, H], format: this.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING })) }; }
    const R = passes.map(p => p[0] === 'user' ? { u: this._userRec(p[2]), sh: p[1] } : { o: this._rec([p[1] || 0, p[2] || 0, p[3] || 0, p[0], 1 / W, 1 / H, H, 0]) }), copy = this._rec([0, 0, 0, 12, 1 / W, 1 / H, H, 0]);
    this._flushArena();
    const enc = dev.createCommandEncoder(), keep = this._target.createView(); let src = keep;
    const run = (view, resolveTarget, pipe, from, bind, off) => {
      const pass = enc.beginRenderPass({ colorAttachments: [{ view, ...(resolveTarget ? { resolveTarget } : {}), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
      pass.setPipeline(pipe); pass.setBindGroup(0, dev.createBindGroup({ layout: F.src, entries: [from, keep, this.sampler].map((resource, binding) => ({ binding, resource })) })); pass.setBindGroup(1, bind, [off]); pass.draw(3); pass.end();
    };
    const dyn = this._group('d' + this._abuf.id + '/32', this._3d.dyn, () => [{ buffer: this._abuf.b, size: 32 }]);
    R.forEach((r, i) => { const out = this._ping.t[i % 2].createView(); if (r.u) run(out, null, this._effectPipe(r.sh), src, this._userBind(r.sh, r.u), r.u.o); else run(out, null, F.one, src, dyn, r.o); src = out; });
    // The result is also written back to the MSAA texture, so later drawings stack on top of it.
    const pass = enc.beginRenderPass({ colorAttachments: [{ view: this._ms ? this._ms.createView() : keep, ...(this._ms ? { resolveTarget: keep } : {}), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
    pass.setPipeline(this._ms ? F.ms : F.one); pass.setBindGroup(0, dev.createBindGroup({ layout: F.src, entries: [src, this._3d.whiteE.view, this.sampler].map((resource, binding) => ({ binding, resource })) })); pass.setBindGroup(1, dyn, [copy]); pass.draw(3); pass.end();
    this._toCanvas(enc); dev.queue.submit([enc.finish()]); this._empty();
  },

  _empty() { for (const t of this._trash) t.destroy(); this._trash = []; }, // after submit: nothing refers to them anymore
  sweep() {
    this._empty();
    if (++this._tick % 60) return;
    const old = this._tick - 120; let hit = false;
    for (const [k, e] of this._tex3) if (e.used < old) { e.tex.destroy(); this._tex3.delete(k); hit = true; }
    for (const [k, e] of this._geos) if (e.used < old) { for (const b of e.b) if (b) b.destroy(); e.i.destroy(); if (e.lines) e.lines.b.destroy(); this._geos.delete(k); }
    if (hit || this._binds.size > 500) this._binds.clear(); // the bind group holds textures that were already released
  },
  dispose() { this.ready = false; this._gone = true; if (this.device) this.device.destroy(); }
});

// Headless mode: read the target texture, then paint it on the canvas through a 2D context.
GPUBackend.prototype.readback = async function () {
  if (!this._target) return;
  const dev = this.device, w = this._tw, h = this._th, bpr = Math.ceil(w * 4 / 256) * 256;
  const buf = dev.createBuffer({ size: bpr * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = dev.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: this._target }, { buffer: buf, bytesPerRow: bpr }, [w, h]);
  dev.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const src = new Uint8Array(buf.getMappedRange()), img = new ImageData(w, h), out = img.data;
  const R = this.format === 'bgra8unorm' ? 2 : 0;
  for (let y = 0, o = 0; y < h; y++) for (let x = 0, i = y * bpr; x < w; x++, i += 4, o += 4) {
    out[o] = src[i + R]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2 - R]; out[o + 3] = 255;
  }
  buf.unmap(); buf.destroy(); this._read = true;
  this.canvas.getContext('2d').putImageData(img, 0, 0);
};

// Backend without GPU/DOM: runs the sketch and only records the scene (see Grafika.run).
class NullBackend { constructor() { this.name = 'null'; this.ready = true; } }

/* =========================================================================
 * MAIN CLASS: Grafika
 * A p5.js-style immediate mode API on top of a batched command list.
 * ========================================================================= */
/* =========================================================================
 * TEXT RASTERIZATION
 * Text is rendered in white to an offscreen canvas (Canvas2D), cached (LRU), then
 * drawn as a textured quad tinted with the current fill() color.
 * One raster is reused for every color and every instance.
 * ========================================================================= */

let _txtMeasure = null;
function _measureCtx() {
  if (_txtMeasure === null) {
    _txtMeasure = (typeof document !== 'undefined')
      ? document.createElement('canvas').getContext('2d')
      : false;
  }
  return _txtMeasure;
}

// Write the print resolution into PNG (pHYs chunk) or JPEG (JFIF header) bytes. Pixels are untouched.
function _withDpi(b, dpi) {
  if (b[0] === 0x89 && b[1] === 0x50 && b.length > 33) {
    const c = new Uint8Array(21), v = new DataView(c.buffer), ppm = Math.round(dpi / 0.0254);
    v.setUint32(0, 9); c.set([0x70, 0x48, 0x59, 0x73], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); c[16] = 1;
    let crc = -1; for (let i = 4; i < 17; i++) { crc ^= c[i]; for (let k = 0; k < 8; k++) crc = crc >>> 1 ^ (crc & 1 ? 0xEDB88320 : 0); } v.setUint32(17, ~crc >>> 0);
    const out = new Uint8Array(b.length + 21); out.set(b.subarray(0, 33)); out.set(c, 33); out.set(b.subarray(33), 54); return out; // right after IHDR
  }
  if (b[0] === 0xFF && b[1] === 0xD8 && b[3] === 0xE0 && b[6] === 0x4A && b[7] === 0x46) { const d = Math.round(dpi), out = b.slice(); out[13] = 1; out[14] = out[16] = d >> 8; out[15] = out[17] = d & 255; return out; }
  return b;
}
const _txtCache = new Map(), _wrapCache = new Map();
const TXT_CACHE_MAX = 256;
// A web font that finished loading late: older rasters used the fallback font, drop them.
if (typeof document !== 'undefined' && document.fonts && document.fonts.addEventListener) {
  document.fonts.addEventListener('loadingdone', () => { _txtCache.clear(); _wrapCache.clear(); });
}

function _rasterizeText(str, fontCSS, sizePx) {
  const key = fontCSS + '\u0001' + str;
  let r = _txtCache.get(key);
  if (r) { // refresh the LRU position
    _txtCache.delete(key); _txtCache.set(key, r);
    return r;
  }
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  ctx.font = fontCSS;
  const m = ctx.measureText(str);
  const pad = 2;
  const left  = Math.ceil(m.actualBoundingBoxLeft  !== undefined ? m.actualBoundingBoxLeft  : 0);
  const right = Math.ceil(m.actualBoundingBoxRight !== undefined ? m.actualBoundingBoxRight : m.width);
  const asc   = Math.ceil(m.actualBoundingBoxAscent  !== undefined ? m.actualBoundingBoxAscent  : sizePx * 0.83);
  const desc  = Math.ceil(m.actualBoundingBoxDescent !== undefined ? m.actualBoundingBoxDescent : sizePx * 0.24);
  cv.width  = Math.max(1, left + right + pad * 2);
  cv.height = Math.max(1, asc + desc + pad * 2);
  // resizing resets the context: set the font again
  ctx.font = fontCSS;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(str, pad + left, pad + asc);
  r = { canvas: cv, originX: pad + left, originY: pad + asc, adv: m.width };
  _txtCache.set(key, r);
  if (_txtCache.size > TXT_CACHE_MAX) {
    _txtCache.delete(_txtCache.keys().next().value); // drop the oldest entry
  }
  return r;
}

// White text raster colored by a gradient. Position snapped to 1/4 pixel so the cache stays useful while text moves.
function _tintText(r, G, dx, dy, k, id) {
  const p = G.geo.map((v, i) => G.kind === 'radial' && i === 2 ? v * k : Math.round((v - (i % 2 ? dy : dx)) * k * 4) / 4), key = 'g\u0001' + G.kind + p.join() + JSON.stringify(G.stops) + id;
  let q = _txtCache.get(key);
  if (!q) {
    const cv = document.createElement('canvas'); cv.width = r.canvas.width; cv.height = r.canvas.height;
    const x = cv.getContext('2d'), g = G.kind === 'linear' ? x.createLinearGradient(...p) : x.createRadialGradient(p[0], p[1], 0, p[0], p[1], p[2]);
    for (const [t, c] of G.stops) g.addColorStop(t, 'rgba(' + c.slice(0, 3).map(v => Math.round(v * 255)).join() + ',' + c[3] + ')');
    x.drawImage(r.canvas, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = g; x.fillRect(0, 0, cv.width, cv.height);
    q = { canvas: cv };
    if (_txtCache.size >= TXT_CACHE_MAX) _txtCache.delete(_txtCache.keys().next().value);
  } else _txtCache.delete(key);
  _txtCache.set(key, q);
  return q.canvas;
}

/*
 * Glyph outlines from TrueType files (.ttf, .woff): for textPoints() and text-to-curves in SVG.
 * All reads go through DataView, so a broken file gives a RangeError, not garbage.
 */
class Outline {
  constructor(buf) {
    const d = this.d = new DataView(buf), n = d.getUint16(4), T = this.T = {};
    if (![0x00010000, 0x74727565].includes(d.getUint32(0))) throw new Error('not TrueType');
    for (let i = 0; i < n; i++) { const o = 12 + i * 16; T[String.fromCharCode(...new Uint8Array(buf, o, 4))] = d.getUint32(o + 8); }
    if (T.glyf === undefined || T.loca === undefined || T.cmap === undefined) throw new Error('no TrueType outlines');
    this.upm = d.getUint16(T.head + 18) || 1000; this.long = d.getInt16(T.head + 50); this.count = d.getUint16(T.maxp + 4);
    let best = 0;
    for (let i = 0, k = d.getUint16(T.cmap + 2); i < k; i++) {
      const o = T.cmap + 4 + i * 8, pid = d.getUint16(o), eid = d.getUint16(o + 2), at = T.cmap + d.getUint32(o + 4), f = d.getUint16(at), s = (pid === 3 && (eid === 1 || eid === 10)) || pid === 0 ? (f === 12 ? 2 : f === 4 ? 1 : 0) : 0;
      if (s > best) { best = s; this.cmap = [f, at]; }
    }
    if (!best) throw new Error('no Unicode table');
    this.cache = new Map();
  }
  id(c) {
    const d = this.d, [f, o] = this.cmap;
    if (f === 12) { for (let lo = 0, hi = d.getUint32(o + 12) - 1; lo <= hi;) { const m = (lo + hi) >> 1, q = o + 16 + m * 12; if (c < d.getUint32(q)) hi = m - 1; else if (c > d.getUint32(q + 4)) lo = m + 1; else return d.getUint32(q + 8) + c - d.getUint32(q); } return 0; }
    if (c > 65535) return 0;
    const n = d.getUint16(o + 6) / 2;
    for (let i = 0; i < n; i++) {
      if (c > d.getUint16(o + 14 + i * 2)) continue;
      const s = d.getUint16(o + 16 + n * 2 + i * 2); if (c < s) return 0;
      const dl = d.getUint16(o + 16 + n * 4 + i * 2), ro = o + 16 + n * 6 + i * 2, r = d.getUint16(ro);
      if (!r) return (c + dl) & 65535;
      const g = d.getUint16(ro + r + (c - s) * 2); return g ? (g + dl) & 65535 : 0;
    }
    return 0;
  }
  // Contours of one glyph: array of contours holding { x, y, on } in font units (y up).
  glyph(g, left = { n: 256 }, depth = 0) {
    if (this.cache.has(g)) return this.cache.get(g);
    if (g >= this.count || depth > 6 || left.n-- <= 0) return [];
    const d = this.d, L = this.T.loca, a = this.long ? d.getUint32(L + g * 4) : d.getUint16(L + g * 2) * 2, b = this.long ? d.getUint32(L + g * 4 + 4) : d.getUint16(L + g * 2 + 2) * 2, out = [];
    if (b > a) {
      let o = this.T.glyf + a; const nc = d.getInt16(o); o += 10;
      if (nc >= 0) {
        const ends = []; for (let i = 0; i < nc; i++, o += 2) ends.push(d.getUint16(o));
        const n = nc ? ends[nc - 1] + 1 : 0, F = []; o += 2 + d.getUint16(o);
        while (F.length < n) { const f = d.getUint8(o++); F.push(f); if (f & 8) for (let r = d.getUint8(o++); r > 0 && F.length < n; r--) F.push(f); }
        const read = (short, same) => { let v = 0; return F.map(f => { if (f & short) { const q = d.getUint8(o++); v += f & same ? q : -q; } else if (!(f & same)) { v += d.getInt16(o); o += 2; } return v; }); };
        const X = read(2, 16), Y = read(4, 32); let s = 0;
        for (const e of ends) { const c = []; for (let i = s; i <= e; i++) c.push({ x: X[i], y: Y[i], on: !!(F[i] & 1) }); s = e + 1; if (c.length > 1) out.push(c); }
      } else for (let f = 32; f & 32;) { // composite glyphs, e.g. é
        f = d.getUint16(o); const id = d.getUint16(o + 2); o += 4;
        let x, y; if (f & 1) { x = d.getInt16(o); y = d.getInt16(o + 2); o += 4; } else { x = d.getInt8(o); y = d.getInt8(o + 1); o += 2; }
        if (!(f & 2)) x = y = 0;
        const q = () => { const v = d.getInt16(o) / 16384; o += 2; return v; }; let m = [1, 0, 0, 1];
        if (f & 8) { m[0] = m[3] = q(); } else if (f & 64) { m[0] = q(); m[3] = q(); } else if (f & 128) m = [q(), q(), q(), q()];
        for (const c of this.glyph(id, left, depth + 1)) out.push(c.map(p => ({ x: p.x * m[0] + p.y * m[2] + x, y: p.x * m[1] + p.y * m[3] + y, on: p.on })));
      }
    }
    this.cache.set(g, out);
    return out;
  }
  // Contours as segments: a starting [x, y], then [x, y] or [cx, cy, x, y].
  segments(c) {
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true }), n = c.length;
    let i0 = c.findIndex(p => p.on), start = i0 < 0 ? mid(c[n - 1], c[0]) : c[i0]; if (i0 < 0) i0 = n - 1;
    const out = [[start.x, start.y]]; let ctl = null;
    for (let k = 1; k <= n; k++) {
      const p = k === n ? start : c[(i0 + k) % n];
      if (p.on) { out.push(ctl ? [ctl.x, ctl.y, p.x, p.y] : [p.x, p.y]); ctl = null; }
      else { if (ctl) { const m = mid(ctl, p); out.push([ctl.x, ctl.y, m.x, m.y]); } ctl = p; }
    }
    if (ctl) out.push([ctl.x, ctl.y, start.x, start.y]);
    return out;
  }
}
async function _unwoff(buf) { // WOFF 1 -> TrueType
  const d = new DataView(buf); if (d.getUint32(0) !== 0x774F4646) return buf;
  const n = d.getUint16(12), T = []; let size = 12 + n * 16;
  for (let i = 0; i < n; i++) { const o = 44 + i * 20, t = { tag: d.getUint32(o), off: d.getUint32(o + 4), comp: d.getUint32(o + 8), len: d.getUint32(o + 12) }; t.at = size; size += (t.len + 3) & ~3; T.push(t); }
  if (size > 64e6) throw new Error('font is too large');
  const out = new Uint8Array(size), v = new DataView(out.buffer); v.setUint32(0, d.getUint32(4)); v.setUint16(4, n);
  for (const [i, t] of T.entries()) {
    let b = new Uint8Array(buf, t.off, t.comp);
    if (t.comp < t.len) { // stop as soon as it exceeds the promised size (zip bomb)
      const r = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), parts = new Uint8Array(t.len); let at = 0;
      for (;;) { const { done, value } = await r.read(); if (done) break; if (at + value.length > t.len) { r.cancel(); throw new Error('broken font data'); } parts.set(value, at); at += value.length; }
      b = parts;
    }
    out.set(b, t.at); v.setUint32(12 + i * 16, t.tag); v.setUint32(20 + i * 16, t.at); v.setUint32(24 + i * 16, t.len);
  }
  return out.buffer;
}
class Font { constructor(family, outline) { this.family = family; this._o = outline; } get outlines() { return !!this._o; } toString() { return this.family; } }
let _fontId = 0;

class Grafika {
  constructor(opts = {}) {
    this._opts = opts;
    this._handlers = {};
    this._backend = null;
    this._mode = '2d';
    this._density = opts.pixelDensity ||
      (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1);

    // Constants
    this.PI = Math.PI; this.TWO_PI = Math.PI * 2; this.TAU = Math.PI * 2;
    this.HALF_PI = Math.PI / 2; this.QUARTER_PI = Math.PI / 4;
    this.LEFT = 'left'; this.RIGHT = 'right'; this.CENTER = 'center';
    this.TOP = 'top'; this.BOTTOM = 'bottom'; this.BASELINE = 'baseline';
    this.CLOSE = 'close';
    this.ROUND = 'round'; this.SQUARE = 'square'; this.PROJECT = 'project';
    this.MITER = 'miter'; this.BEVEL = 'bevel';
    this.PIE = 'pie'; this.CHORD = 'chord'; this.OPEN = 'open';
    this.BLEND = 'blend'; this.ADD = 'add'; this.MULTIPLY = 'multiply'; this.SCREEN = 'screen'; this.ERASE = 'erase';

    // Size and time
    this.width = 0; this.height = 0;
    this.frameCount = 0; this.deltaTime = 16.6;

    // Input
    this.mouseX = 0; this.mouseY = 0; this.pmouseX = 0; this.pmouseY = 0;
    this.mouseIsPressed = false;
    this.key = ''; this.keyIsPressed = false;

    // Style (persists between frames, as in p5)
    this._fill = [1, 1, 1, 1]; this._doFill = true;
    this._stroke = [0, 0, 0, 1]; this._doStroke = true;
    this._fillG = null; this._strokeG = null; // gradient (null = plain color)
    this._bm = 'blend';
    this._sw = 1;
    this._cap = 'round'; this._join = 'miter'; // default p5
    this._shin = 32; this._spec = 0;
    this._tex = null; this._uvm = null; this._ntex = null; this._bump = 1; this._tm = null; this._tw = null; this._tf = 'l'; this._proj = 'uv'; this._psize = 0; this._refr = null; this._lkm = null;
    this._pbr = null; this._wire = false; this._tag = null; this._env = null; this._fog = null; this._tone = null;
    this._clip = null; this._inClip = false; this._keys = new Set(); this.mouseButton = ''; this.wheelDelta = 0;
    this._svg = opts.svg ? { els: [], defs: [], grads: new Map() } : null;
    this._emis = _BLACK; this._cast = null; // null = automatic: everything except plane()
    this._dash = null;
    this._tint = [1, 1, 1, 1];

    // Text
    this._txtSize = 16; this._txtFont = 'sans-serif'; this._txtStyle = 'normal';
    this._txtAlignH = 'left'; this._txtAlignV = 'baseline';
    this._txtLeading = null; // default: textSize * 1.25

    // Clear color (persistent). The canvas is only cleared when _needsClear is set:
    // first frame, background()/clear(), or a canvas size change.
    // Offscreen buffers (createGraphics) start transparent, as in p5.
    this._clear = this._opts.offscreen ? [0, 0, 0, 0] : [0.08, 0.08, 0.09, 1];
    this._needsClear = true;
    this._graphics = [];

    // RNG instance
    this._rng = Math.random;

    // Camera and geometry cache
    this._fov = Math.PI / 3;
    this._viewM = null; this._projM = null; this._eye = null;
    this._orb = null;
    this._geoCache = new Map();

    this._looping = true;
    this._rafId = 0;
    this._lastT = 0;
    this._targetFPS = 0;
    this._pendingSaves = [];
    this._inDraw = false;
    this._loopActive = false;
    this._failed = false;
    this._removed = false;
    this._users = new Set();      // sketches with pending commands that use this buffer
    this._depthCleared = false;   // 3D: the z-buffer was already cleared in this frame
    this._parentG = null;
    this._abort = null;

    // Diagnostics and agent mode (see the DIAGNOSTICS section)
    this.params = {};
    this.diagnostics = [];
    this.error = null;
    this._diagIndex = new Map();
    this._manual = !!opts._manual; // driven by Grafika.run(): virtual time, no rAF
    this._time = 0; this._t0 = null; this._nextT = 0;
    this._saved = [];
    this._approx = new Set();
    this._trace = null;
    this._sh = null; this._shu = null;
    this._passId = 0; this._pickFrame = -1; this._pickCmds = [];
    if (opts.inspect) this._enableTrace();

    this._resetFrame();
  }

  /* ------------------------- Canvas & loop ------------------------- */

  createCanvas(w, h, mode = '2d') {
    if (mode === 'webgl' || mode === 'WEBGL') mode = '3d';
    this._checkSize('createCanvas', w, h);
    if (mode !== '2d' && mode !== '3d') {
      this._issue('W_MODE', 'createCanvas', 'mode "' + mode + '" is unknown, using "2d"', 'Use "2d" or "3d".');
    }
    if (this.canvas) this._detachCanvas(); // a second createCanvas() replaces the first
    this._mode = mode === '3d' ? '3d' : '2d';
    if (this._mode === '3d') this._svg = null;
    this.width = w; this.height = h;
    this._abort = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (this._opts.backend === 'null') {
      this.canvas = { width: Math.round(w * this._density), height: Math.round(h * this._density), style: {} };
      this._backend = new NullBackend();
      return this;
    }

    const canvas = this._opts.canvas || document.createElement('canvas');
    this.canvas = canvas;
    this._applySize();
    if (!this._opts.canvas) {
      const parent = typeof this._opts.parent === 'string'
        ? document.querySelector(this._opts.parent)
        : this._opts.parent;
      (parent || document.body).appendChild(canvas);
    }

    let backendName = this._opts.backend || 'auto';
    if (backendName === 'webgpu') {
      if (!GPUBackend.supported()) {
        this._issue('W_BACKEND_FALLBACK', 'createCanvas', 'WebGPU is not available in this browser; using WebGL2', '');
        this._backend = new GLBackend(canvas, this._opts); this._backend.warn = (...a) => { if (!this._removed) this._issue(...a); };
      } else {
        const bk = this._backend = new GPUBackend(canvas, this._manual && !this._opts.canvas, this._opts.antialias !== false, {
          warn: (...a) => { if (!this._removed) this._issue(...a); },
          fail: (why) => { if (this._backend === bk) this._toWebGL(why); },
          ready: () => { if (!this._looping && !this._inDraw && !this._manual && this.frameCount) this.redraw(); },
          lost: (why) => this._gpuLost(bk, why)
        });
        bk.init().catch(err => { if (this._backend === bk) this._toWebGL('WebGPU initialization failed (' + err.message + ')'); });
      }
    } else {
      this._backend = new GLBackend(canvas, this._opts); this._backend.warn = (...a) => { if (!this._removed) this._issue(...a); };
    }

    if (!this._opts.offscreen) this._attachInput();
    this._watchContext();
    return this;
  }

  // Move to WebGL2 when WebGPU cannot do it. A canvas that already called getContext() for
  // WebGPU cannot be used by WebGL: replace it with a new one of the same size and style, reattach input.
  _toWebGL(why) {
    const old = this._backend; if (this._removed || !old || old.name !== 'webgpu') return;
    this._issue('W_BACKEND_FALLBACK', 'createCanvas', why + '; using WebGL2', '');
    let cv = this.canvas;
    if (old.ctx || old._read) {
      const fresh = cv.cloneNode(false);
      if (cv.parentNode) cv.parentNode.replaceChild(fresh, cv);
      cv = this.canvas = fresh;
      this._winInput = true; // the window listeners are already attached
      this._attachInput();
      this._watchContext();
    }
    old.dispose();
    let gl; // right after a GPU process crash WebGL may refuse for a moment too: retry
    try { gl = new GLBackend(cv, this._opts); } catch (e) {
      if ((this._glTry = (this._glTry || 0) + 1) > 6) { this._issue('E_GPU', null, 'neither WebGPU nor WebGL2 is available: ' + e.message, 'Reload the page. If it happens again, enable hardware acceleration in the browser.'); return; }
      setTimeout(() => this._toWebGL(why), 400 * this._glTry); return;
    }
    this._glTry = 0; this._backend = gl; this._backend.warn = (...a) => { if (!this._removed) this._issue(...a); };
    this._needsClear = true; this._depthCleared = false;
    if (!this._looping && !this._manual && this.frameCount) this.redraw();
  }
  _gpuLost(bk, why) {
    if (this._removed || this._backend !== bk) return;
    this._issue('W_CONTEXT_LOST', null, 'WebGPU device lost (' + String(why).slice(0, 100) + '); rebuilt, accumulated canvas content is gone', 'Reduce the canvas size or the GPU load.');
    if ((this._lostN = (this._lostN || 0) + 1) > 3) { this._toWebGL('the WebGPU device was lost repeatedly'); return; }
    bk.init().then(() => { if (this._removed || this._backend !== bk) return; this._needsClear = true; this._depthCleared = false; if (!this._looping && !this._manual && this.frameCount) this.redraw(); }, err => this._toWebGL('WebGPU did not recover (' + err.message + ')'));
  }

  _checkSize(api, w, h) {
    if (!(w > 0 && h > 0)) {
      throw new GrafikaError('E_CANVAS_SIZE', 'canvas size must be > 0, got ' + w + 'x' + h, 'Example: ' + api + '(800, 600).');
    }
    const pw = w * this._density, ph = h * this._density;
    if (Math.max(pw, ph) > 16384 || pw * ph > 268435456) {
      this._issue('W_CANVAS_TOO_LARGE', api, 'canvas ' + Math.round(pw) + 'x' + Math.round(ph) + ' pixels exceeds what most browsers allow (16384 per side, 268 million in total)',
        'Reduce the size or pixelDensity, or render it in parts.');
    }
  }

  _detachCanvas() {
    if (this._abort) this._abort.abort();
    const gl = this._backend && this._backend.gl;
    // user-owned canvases (opts.canvas) are reused, so their context is not released
    if (gl && !this._opts.canvas) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    if (!this._opts.canvas && this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this._backend = null; this._winInput = false; this._orb = null;
  }

  // GPU reset / too many contexts: rebuild the backend, never leave the canvas blank.
  _watchContext() {
    const cv = this.canvas, sig = this._abort ? { signal: this._abort.signal } : undefined;
    if (!cv || !cv.addEventListener) return;
    cv.addEventListener('webglcontextlost', (e) => {
      if (this._removed || !this._backend) return;
      e.preventDefault();
      this._backend.ready = false;
      this._issue('W_CONTEXT_LOST', null, 'WebGL context lost; rebuilt when it returns, accumulated canvas content is gone',
        'Use fewer createGraphics() (call pg.remove()) or a smaller canvas.');
    }, sig);
    cv.addEventListener('webglcontextrestored', () => {
      if (this._removed) return;
      this._backend = new GLBackend(cv, this._opts); this._backend.warn = (...a) => { if (!this._removed) this._issue(...a); };
      this._needsClear = true;
      if (!this._looping && !this._opts.offscreen) this.redraw();
    }, sig);
  }

  _applySize() {
    this._needsClear = true; // resizing a canvas erases its content
    const d = this._density;
    this.canvas.width = Math.round(this.width * d);
    this.canvas.height = Math.round(this.height * d);
    if (this._backend && this._backend.name === 'null') return;
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
  }

  // Round and clamp values that decide the amount of geometry; report when changed.
  _limit(api, name, v, lo, hi) {
    const n = Math.min(hi, Math.max(lo, Math.round(v)));
    if (n !== v) this._issue('W_LIMIT', api, name + ' = ' + v + ' was adjusted to ' + n, 'Supported range: integers ' + lo + '..' + hi + '.');
    return n;
  }

  resizeCanvas(w, h) {
    this._checkSize('resizeCanvas', w, h);
    this.width = w; this.height = h;
    this._applySize();
    return this;
  }

  pixelDensity(d) {
    if (d === undefined) return this._density;
    if (!(d > 0)) return this._badValue('pixelDensity', 'd', d, '> 0');
    this._density = d;
    if (this.canvas) this._applySize();
    return this;
  }

  frameRate(fps) {
    if (fps === undefined) return 1000 / Math.max(this.deltaTime, 0.001);
    if (!(fps > 0)) return this._badValue('frameRate', 'fps', fps, '> 0');
    this._targetFPS = fps; this._nextT = 0;
    return this;
  }

  noLoop() { this._looping = false; return this; }
  loop() {
    this._looping = true;
    this._startLoop(); // do not duplicate a loop that is still running
    return this;
  }
  // SYNCHRONOUS as in p5: draw() runs and is rendered before redraw() returns.
  // so the batch pattern `for (...) { set parameters; redraw(); save(); }` works.
  // If the backend is not ready (WebGPU is async), the frame is scheduled for when it is.
  redraw(n = 1) {
    n = this._limit('redraw', 'n', n, 0, 10000);
    if (this._inDraw) return this; // redraw() inside draw() is ignored
    if (this._backend && this._backend.ready) {
      for (let i = 0; i < n; i++) {
        if (!this._safeFrame(this._manual ? this._time : _now(), true)) break;
      }
    } else {
      const tryDraw = (t) => { if (!this._safeFrame(t, true) && !this._failed) requestAnimationFrame(tryDraw); };
      requestAnimationFrame(tryDraw);
    }
    return this;
  }

  // Saves the canvas as PNG/JPG. Outside draw() (setup, keyPressed, batch loops)
  // the save happens IMMEDIATELY; inside draw() it waits until that frame is rendered.
  // Several save() calls in a row each produce a file.
  save(filename = 'grafika.png', { dpi } = {}) {
    if (!this.canvas) return this;
    if (dpi !== undefined && !(dpi >= 1 && dpi <= 10000)) { this._badValue('save', 'dpi', dpi, '1..10000'); dpi = undefined; }
    if (this._inDraw || !this._backend || !this._backend.ready) {
      this._pendingSaves.push([filename, dpi]);
      return this;
    }
    this._pendingSaves.push([filename, dpi]);
    this._flush(true); // render pending commands (e.g. from setup), then save
    return this;
  }

  _download(name, dpi) {
    if (this._manual) { this._saved.push(name); return; } // Grafika.run(): recorded in the report, not downloaded
    const type = /\.jpe?g$/i.test(name) ? 'image/jpeg' : 'image/png';
    // toBlob takes a snapshot of the canvas when called (right after rendering)
    this.canvas.toBlob(async blob => {
      if (!blob) { console.error('grafika.js: could not create the file ' + name); return; }
      if (dpi) blob = new Blob([_withDpi(new Uint8Array(await blob.arrayBuffer()), dpi)], { type });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, type, 0.95);
  }

  // Errors in setup()/draw(): stop the loop, report ONCE in the console and on the page.
  _fail(where, err) {
    this._failed = true;
    this._looping = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._loopActive = false;
    if (this.error) return;
    const d = this.error = this._describeError(where, err);
    if (!(err && err.reported)) this.diagnostics.push({ severity: 'error', code: d.code, api: null, message: d.message, hint: d.hint, at: d.at, frame: this.frameCount, count: 1 });
    if (this._manual) return; // Grafika.run() reports it through report.error
    console.error('grafika.js [' + d.code + '] error in ' + where + '(): ' + d.message + (d.hint ? '\n  → ' + d.hint : ''), err);
    if (typeof document === 'undefined' || this._opts.offscreen) return;
    const box = document.createElement('div');
    box.textContent = 'grafika.js v' + Grafika.version + ' — error in ' + where + '(): ' +
      d.message + (d.at ? '  [' + d.at + ']' : '') + (d.hint ? '\n→ ' + d.hint : '');
    box.style.cssText = 'font:12px/1.5 ui-monospace,Consolas,monospace;color:#ffb4a8;background:#3a1714;' +
      'border:1px solid #7a2c24;padding:8px 10px;margin:6px 0;border-radius:4px;white-space:pre-wrap;line-height:1.5';
    const cv = this.canvas;
    if (cv && cv.parentNode) cv.parentNode.insertBefore(box, cv.nextSibling);
    else {
      const p = typeof this._opts.parent === 'string' ? document.querySelector(this._opts.parent) : this._opts.parent;
      (p || document.body).appendChild(box);
    }
  }

  // _frame with error handling. Returns true when the frame was rendered.
  _safeFrame(t, force) {
    if (this._failed) return false;
    try { return this._frame(t, force); }
    catch (e) { this._inDraw = false; this._fail('draw', e); return false; }
  }

  /* ------------------------- Buffer offscreen ------------------------- */

  // A separate drawing buffer (layer), transparent by default. Draw into it with
  // the usual methods (pg.circle(...)), then show it with image(pg, x, y).
  // Always uses WebGL2 (synchronous), whatever the main canvas backend is.
  // opts: { pixelDensity, antialias }: decide here for large buffers, so they
  // are not first allocated at screen density (e.g. 2x).
  createGraphics(w, h, mode = '2d', opts = {}) {
    const isNull = this._opts.backend === 'null';
    if (typeof document === 'undefined' && !isNull) {
      throw new GrafikaError('E_NEEDS_BROWSER', 'createGraphics() needs a browser', 'In Node use Grafika.run(def, { backend: "null" }).');
    }
    const pg = new Grafika({
      offscreen: true, canvas: isNull ? undefined : document.createElement('canvas'),
      backend: isNull ? 'null' : undefined, strict: this._opts.strict, svg: !!this._svg && mode === '2d', _manual: this._manual,
      pixelDensity: opts.pixelDensity || this._density,
      antialias: opts.antialias !== undefined ? opts.antialias : this._opts.antialias
    });
    pg._handlers = {};
    pg._parentG = this;
    pg.createCanvas(w, h, mode);
    this._graphics.push(pg);
    if (this._graphics.length === 9) {
      console.warn('grafika.js: more than 8 active createGraphics(). Each buffer uses its own WebGL context ' +
        'and browsers limit how many can exist (~16); for an image that no longer changes: const t = pg.toImage(); pg.remove();');
    }
    return pg;
  }

  // Render pending commands to this buffer's canvas. Called automatically by
  // image(pg)/texture(pg)/pg.save(). Buffer transforms are not reset (as in p5.Graphics).
  _flush(force = false) {
    if (!this._backend) return this;
    const pending = this._cmds3.length || this._segs.some(sg => !Array.isArray(sg) || sg.length);
    if (!(force || pending || this._needsClear)) return this;
    // A sketch already called image(this buffer) but has not rendered yet: render it first
    // while the buffer still holds the old content, so drawing order follows call order.
    if (this._users.size && (pending || this._needsClear)) {
      const users = [...this._users]; this._users.clear();
      for (const u of users) u._renderPending();
    }
    if (!this._backend.ready) return this;
    this._render();
    this._resetCommands();
    if (this._mode === '3d') this._lights = _noLights();
    return this;
  }

  // Render the collected commands right now, without ending the frame.
  _renderPending() {
    if (!this._backend || !this._backend.ready) return;
    this._render(true);
    this._resetCommands();
  }

  // Stop the sketch / release the buffer: loop, listeners, canvas, WebGL context, and child buffers.
  remove() {
    if (this._removed) return this;
    for (const u of this._users) u._renderPending(); // an image(pg) not rendered yet still needs the content
    this._users.clear();
    this._removed = true;
    this._looping = false; this._loopActive = false;
    if (this._rafId && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(this._rafId);
    for (const pg of this._graphics.slice()) pg.remove();
    if (this._parentG) this._parentG._graphics = this._parentG._graphics.filter(p => p !== this);
    if (this._abort) this._abort.abort();
    const gl = this._backend && this._backend.gl;
    if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    if (this._backend && this._backend.dispose) this._backend.dispose(); // without this the WebGPU device and all its textures would stay behind
    if (!this._opts.offscreen && this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this._backend = null;
    return this;
  }

  // Mark the content of a source image/canvas as changed (e.g. your own Canvas2D canvas),
  // so it is uploaded to the GPU again on next use.
  updateImage(img) {
    const el = img && (img.element || img);
    if (!el || typeof el !== 'object') return this._badValue('updateImage', 'img', typeof el, 'a <canvas> or an image');
    // commands that already use the old content are rendered first
    if (this._segs.some(sg => sg.src === el) || this._cmds3.some(c => c.lk && c.lk.slots.some(q => q.el === el || q.el.__gfxOf === el))) this._renderPending();
    el.__gfxVer = (el.__gfxVer || 0) + 1;
    if (_dataCanvas.has(el)) _paintData(el, _dataCanvas.get(el));
    return this;
  }
  saveCanvas(filename, opts) { return this.save(filename, opts); }

  _startLoop() {
    if (this._loopActive || this._failed || this._manual || this._removed) return;
    this._loopActive = true;
    const step = (t) => {
      this._rafId = requestAnimationFrame(step);
      const rendered = this._safeFrame(t);
      if (this._failed || this._removed) { cancelAnimationFrame(this._rafId); return; }
      // Stop only after at least one frame was REALLY rendered: the WebGPU
      // backend becomes ready asynchronously, and noLoop() in setup must not leave a blank canvas.
      if (!rendered && this.frameCount === 0) return;
      // Static sketch (no draw): render once, then stop
      if (!this._handlers.draw) this._looping = false;
      if (!this._looping) { cancelAnimationFrame(this._rafId); this._loopActive = false; }
    };
    this._rafId = requestAnimationFrame(step);
  }

  // Returns true when the frame was rendered.
  _frame(t, force = false) {
    if (!this._backend || !this._backend.ready) return false;
    if (this._targetFPS > 0 && !force) {
      // Fixed schedule (not "since the last frame"), so the average is exact, e.g. 25 fps on a 60 Hz screen.
      const interval = 1000 / this._targetFPS;
      if (t < this._nextT - 1) return false;
      this._nextT = Math.max(this._nextT + interval, t);
    }
    this.deltaTime = this._lastT ? Math.max(0, t - this._lastT) : 16.6;
    this._lastT = t; this._passId = (this._passId || 0) + 1;
    if (this._manual) this.deltaTime = this._opts._dt;
    if (this._t0 === null) this._t0 = t;
    this._time = Math.max(0, t - this._t0);
    if (this._trace && this.frameCount > 0) this._trace.reset();

    // Transforms and lights are reset BEFORE draw (as in p5); the command list is reset
    // AFTER rendering, so anything drawn in setup() shows up too.
    if (this._handlers.draw) {
      this._resetTransforms();
      this._inDraw = true;
      let r;
      try { r = this._handlers.draw.call(this, this); }
      finally { this._inDraw = false; }
      if (this._removed) return false;
      if (r && typeof r.then === 'function') {
        r.then(null, e => this._fail('draw', e));
        this._issue('W_ASYNC_DRAW', 'draw', 'draw() returns a Promise; anything drawn after an await misses this frame',
          'Move the await to async setup() and keep draw() synchronous.');
      }
      if (this._stack.length) {
        this._issue('W_PUSH_POP', 'push', this._stack.length + ' push() without pop() at the end of draw()', 'Match every push() with a pop().');
      }
    }
    this.frameCount++;
    this._render();
    this._resetCommands();
    if (this.frameCount === 1) this._checkShadow();
    this.pmouseX = this.mouseX;
    this.pmouseY = this.mouseY;
    return true;
  }

  _resetFrame() { this._resetCommands(); this._resetTransforms(); }
  _resetCommands() { this._segs = [[]]; this._cmds3 = []; }
  _resetTransforms() {
    this._m2 = [1, 0, 0, 1, 0, 0];
    this._m3 = M4.ident();
    this._stack = []; this._clip = null;
    this._shape = null;
    this._lights = _noLights();
  }

  /* ------------------------- Render frame ------------------------- */

  _render(partial = false) {
    const bk = this._backend;
    const doClear = this._needsClear;
    this._needsClear = false;
    const depth = !this._depthCleared;
    this._depthCleared = partial;
    if (this._mode === '3d' && this._trace) { this._lastCam = this._computeCamera(); this._lastLights = this._lights; }
    if (bk.name === 'null') {
      if (this._lights.shadow) this._checkShadows();
      if (this._mode === '3d') this._keepPick(this._cmds3, this._computeCamera());
    }
    else if (bk.name === 'webgpu') {
      const lim = bk.device.limits.maxTextureDimension2D;
      if (this.canvas.width > lim || this.canvas.height > lim) { this._needsClear = doClear; this._toWebGL('canvas ' + this.canvas.width + 'x' + this.canvas.height + ' exceeds the WebGPU device limit of ' + lim + ' px'); return this._render(partial); }
      if (this._mode === '3d') {
        const { cam, L, S } = this._prep3(this._cmds3);
        bk.render3D({ cmds: this._cmds3, cam, L, S, shadow: this._lights.shadow, clear: this._clear, doClear, clearDepth: depth });
      } else bk.render2D(this._segs, this._clear, ortho2D(this.width, this.height), doClear);
    } else {
      const gl = bk.gl;
      if (gl.drawingBufferWidth !== this.canvas.width || gl.drawingBufferHeight !== this.canvas.height) {
        this._issue('W_CANVAS_TOO_LARGE', 'createCanvas', 'canvas ' + this.canvas.width + 'x' + this.canvas.height +
          ' exceeds the GPU limit; the browser shrank it to ' + gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight,
          'Try pixelDensity 1 and the option { antialias: false }, or render it in parts.');
      }
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      if (this._mode === '3d') {
        gl.enable(gl.DEPTH_TEST);
        bk.clear(this._clear, doClear, depth); // depth is cleared once per frame
        const cmds = this._cmds3, { cam, L, S } = this._prep3(cmds), sh = this._lights.shadow, v = cam.view, vp = M4.mul(cam.proj, v);
        if (sh) {
          L.map = bk.renderShadows(_casters(cmds), L, sh);
          gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        }
        if (this._env && this._env.background && depth) bk.drawSky(v, cam.proj, S);
        bk.beginMeshes(v, cam.proj, L, cam.eye, S);
        const { solid, glass: seq } = _split3(cmds, v);
        for (const g of bk.group(solid.filter(c => !c.line), true)) bk.drawGroup(g);
        for (const c of solid) if (c.line) bk.drawLines(c, vp);
        if (seq.length) {
          const groups = bk.group(seq.filter(c => !c.line), false); let gi = 0, left = 0;
          for (const c of seq) {
            gl.depthMask(c.color[3] >= 1 && c.bm === 'blend' && !c.flat);
            if (c.line) { bk.drawLines(c, vp); continue; }
            if (left > 0) { left--; continue; }
            const g = groups[gi++]; bk.drawGroup(g); left = g.list.length - 1;
          }
        }
        gl.depthMask(true);
        bk._unbind();
        gl.bindVertexArray(null);
      } else {
        gl.disable(gl.DEPTH_TEST);
        bk.clear(this._clear, doClear, false);
        bk.render2D(this._segs, ortho2D(this.width, this.height));
      }
    }
    if (bk.sweep) bk.sweep();
    // Offscreen buffer: mark the content as changed so texture caches upload it again.
    if (this._opts.offscreen) this.canvas.__gfxVer = (this.canvas.__gfxVer || 0) + 1;
    // Save right after rendering, in the same task (required for WebGPU canvases).
    if (!partial && this._pendingSaves.length) {
      const names = this._pendingSaves;
      this._pendingSaves = [];
      for (const [n, dpi] of names) this._download(n, dpi);
    }
  }

  // Camera, lights, and billboards: the same for both backends.
  _prep3(cmds) {
    const cam = this._computeCamera(), L = this._packLights(), S = { env: this._env, tone: this._tone, fog: this._fog };
    const v = cam.view;
    if (this._env && this._env.src.owner) this._env.src.owner._flush();
    for (const c of cmds) if (c.bill) { // facing the camera: object x/y axes = camera x/y axes
      const { p, w, h, ox, oy } = c.bill, R = [v[0], v[4], v[8]], U = [v[1], v[5], v[9]], F = [v[2], v[6], v[10]], q = p.map((a, k) => a + R[k] * ox + U[k] * oy);
      c.model = new Float32Array([R[0]*w, R[1]*w, R[2]*w, 0, U[0]*h, U[1]*h, U[2]*h, 0, F[0], F[1], F[2], 0, q[0], q[1], q[2], 1]);
    }
    this._keepPick(cmds, cam);
    this._hdrTone();
    if (this._lights.shadow) this._checkShadows();
    return { cam, L, S };
  }

  // One frame may render in several passes (filter(), reused buffers): collect them all.
  _keepPick(cmds, cam) {
    if (this._pickFrame === this._passId) this._pickCmds = this._pickCmds.concat(cmds); else this._pickCmds = cmds;
    this._pickFrame = this._passId; this._pickCam = cam;
  }
  _checkShadows() {
    const L = this._lights;
    if (L.dirs.length || L.ptIn.some(v => v !== -2) || (L.shadow.point && L.pts.length)) return;
    this._issue('W_NO_SHADOW', 'shadows', 'no light casts shadows', L.pts.length ? 'Point lights must be enabled: shadows({ point: true }).' : 'Call directionalLight(...) or spotLight(...) in draw().');
  }

  _computeCamera() {
    const w = this.width, h = this.height;
    const z0 = (h / 2) / Math.tan(this._fov / 2);
    let eye, view;
    if (this._viewM) { view = this._viewM; eye = this._eye; }
    else { eye = [0, 0, z0]; view = M4.lookAt(eye, [0, 0, 0], [0, 1, 0]); }
    const proj = this._projM || M4.perspective(this._fov, w / h, z0 / 100, z0 * 100);
    return { view, proj, eye };
  }

  _packLights() {
    const L = this._lights;
    return {
      on: L.on,
      ambient: new Float32Array(L.ambient),
      nDir: Math.min(L.dirs.length / 3, 4) | 0,
      dirDir: new Float32Array(L.dirs.slice(0, 12)),
      dirCol: new Float32Array(L.dirCols.slice(0, 12)),
      nPt: Math.min(L.pts.length / 3, 8) | 0,
      ptPos: new Float32Array(L.pts.slice(0, 24)),
      ptCol: new Float32Array(L.ptCols.slice(0, 24)),
      ptCone: new Float32Array(L.ptCone.slice(0, 32)), ptIn: new Float32Array(L.ptIn.slice(0, 8)),
      sky: new Float32Array(L.sky), ground: new Float32Array(L.ground),
      map: null
    };
  }

  /* ------------------------- Style & color ------------------------- */

  // Clears the canvas with a color; without background() every frame, drawings accumulate (trails).
  // Alpha < 255 does NOT give a fade effect: use a semi-transparent fill + a full rect.
  background(...a) {
    const c = parseColorArgs(a);
    this._clear = [c[0], c[1], c[2], 1];
    this._needsClear = true;
    if (this._trace) this._trace.reset(_hex(this._clear));
    if (this._svg) { this._svgReset(); this._svg.els.push('<rect width="100%" height="100%" fill="' + _hex(this._clear) + '"/>'); }
    this._resetCommands();
    return this;
  }
  _svgReset() { this._svg = { els: [], defs: [], grads: new Map() }; }
  // Clears to transparent (meaningful for createGraphics; the main canvas shows black).
  clear() {
    this._clear = [0, 0, 0, 0];
    this._needsClear = true;
    if (this._trace) this._trace.reset('transparent');
    if (this._svg) this._svgReset();
    this._resetCommands();
    return this;
  }
  // Gradients: _fill/_stroke keep the first color as a fallback for text and 3D.
  _paint(a) {
    if (!(a[0] instanceof Gradient)) return [parseColorArgs(a), null];
    if (a.length > 1) throw new GrafikaError('E_COLOR', 'alpha cannot be combined with a gradient', 'Put the alpha in the gradient colors, e.g. "#ff000080".');
    return [a[0].colors[0].slice(), a[0]];
  }
  fill(...a) { [this._fill, this._fillG] = this._paint(a); this._doFill = true; return this; }
  noFill() { this._doFill = false; return this; }
  stroke(...a) { [this._stroke, this._strokeG] = this._paint(a); this._doStroke = true; return this; }
  linearGradient(x0, y0, x1, y1, colors) {
    if (x0 === x1 && y0 === y1) throw new GrafikaError('E_COLOR', 'the gradient starts and ends at the same point', 'Give two different points.');
    return new Gradient('linear', [x0, y0, x1, y1], colors);
  }
  radialGradient(x, y, r, colors) {
    if (!(r > 0)) throw new GrafikaError('E_COLOR', 'gradient radius must be > 0', '');
    return new Gradient('radial', [x, y, r], colors);
  }
  blendMode(mode) {
    this._bm = mode;
    if (mode === 'multiply' && this._clear[3] === 0) {
      this._issue('W_BLEND', 'blendMode', 'multiply over a transparent area gives black/nothing', 'Call pg.background(...) first, or use multiply on the main canvas.');
    }
    if (mode === 'erase' && !this._opts.offscreen) {
      this._issue('W_BLEND', 'blendMode', 'erase on the main canvas gives black because the main canvas is not transparent', 'Erase inside a createGraphics() buffer, then image(pg).');
    }
    return this;
  }
  noStroke() { this._doStroke = false; return this; }
  strokeWeight(w) {
    if (w < 0) return this._badValue('strokeWeight', 'w', w, '>= 0');
    this._sw = w; return this;
  }
  _badValue(api, name, v, want) {
    this._issue('E_ARG', api, 'argument "' + name + '" must be ' + want + ', got ' + v + '; call ignored', 'Signature: ' + API.get(api).signature);
    return this;
  }
  shininess(s = 32, intensity = 0.6) { this._shin = s; this._spec = intensity; return this; }
  color(...a) { return parseColorArgs(a).map(v => Math.round(v * 255)); }
  lerpColor(c1, c2, t) {
    const a = parseColorArgs([c1]), b = parseColorArgs([c2]);
    return a.map((v, i) => Math.round((v + (b[i] - v) * t) * 255));
  }

  /* ------------------------- Transforms ------------------------- */

  push() {
    this._stack.push({
      m2: this._m2.slice(), m3: M4.clone(this._m3),
      fill: this._fill.slice(), stroke: this._stroke.slice(), fg: this._fillG, sg: this._strokeG, bm: this._bm,
      doF: this._doFill, doS: this._doStroke, sw: this._sw, cap: this._cap, join: this._join,
      shin: this._shin, spec: this._spec, tex: this._tex, uvm: this._uvm, nt: this._ntex, bump: this._bump, tm: this._tm, tw: this._tw, tfl: this._tf, prj: this._proj, psz: this._psize, rfr: this._refr, lkm: this._lkm, em: this._emis, cast: this._cast, dash: this._dash, sh: this._sh, shu: this._shu, pbr: this._pbr, wire: this._wire, tag: this._tag, clip: this._clip,
      tsz: this._txtSize, tf: this._txtFont, fo: this._font, tst: this._txtStyle,
      tah: this._txtAlignH, tav: this._txtAlignV, tld: this._txtLeading,
      tint: this._tint.slice()
    });
    return this;
  }
  pop() {
    const s = this._stack.pop();
    if (!s) {
      this._issue('W_PUSH_POP', 'pop', 'pop() without a matching push()', 'Remove the extra pop() or add a push().');
      return this;
    }
    this._m2 = s.m2; this._m3 = s.m3;
    this._fill = s.fill; this._stroke = s.stroke; this._fillG = s.fg; this._strokeG = s.sg; this._bm = s.bm;
    this._doFill = s.doF; this._doStroke = s.doS; this._sw = s.sw; this._cap = s.cap; this._join = s.join;
    this._shin = s.shin; this._spec = s.spec; this._tex = s.tex;
    this._uvm = s.uvm; this._ntex = s.nt; this._bump = s.bump; this._tm = s.tm; this._tw = s.tw; this._tf = s.tfl; this._proj = s.prj; this._psize = s.psz; this._refr = s.rfr; this._lkm = s.lkm; this._emis = s.em; this._cast = s.cast; this._dash = s.dash; this._sh = s.sh; this._shu = s.shu; this._pbr = s.pbr; this._wire = s.wire; this._tag = s.tag; this._clip = s.clip;
    this._txtSize = s.tsz; this._txtFont = s.tf; this._font = s.fo; this._txtStyle = s.tst;
    this._txtAlignH = s.tah; this._txtAlignV = s.tav; this._txtLeading = s.tld;
    this._tint = s.tint;
    return this;
  }
  translate(x, y = 0, z = 0) {
    if (this._mode === '3d') this._m3 = M4.mul(this._m3, M4.translation(x, y, z));
    else {
      const m = this._m2;
      this._m2 = [m[0], m[1], m[2], m[3],
                  m[0]*x + m[2]*y + m[4],
                  m[1]*x + m[3]*y + m[5]];
    }
    return this;
  }
  rotate(a) {
    if (this._mode === '3d') return this.rotateZ(a);
    const m = this._m2, c = Math.cos(a), s = Math.sin(a);
    this._m2 = [m[0]*c + m[2]*s, m[1]*c + m[3]*s,
                -m[0]*s + m[2]*c, -m[1]*s + m[3]*c,
                m[4], m[5]];
    return this;
  }
  rotateX(a) { if (this._mode === '3d') this._m3 = M4.mul(this._m3, M4.rotX(a)); return this; }
  rotateY(a) { if (this._mode === '3d') this._m3 = M4.mul(this._m3, M4.rotY(a)); return this; }
  rotateZ(a) {
    if (this._mode === '3d') this._m3 = M4.mul(this._m3, M4.rotZ(a));
    else this.rotate(a);
    return this;
  }
  scale(x, y, z) {
    if (y === undefined) y = x;
    if (z === undefined) z = x;
    if (this._mode === '3d') this._m3 = M4.mul(this._m3, M4.scaling(x, y, z));
    else {
      const m = this._m2;
      this._m2 = [m[0]*x, m[1]*x, m[2]*y, m[3]*y, m[4], m[5]];
    }
    return this;
  }

  /* ------------------------- 2D primitives ------------------------- */

  // Target segment for the current paint: plain color (array) or gradient (textured segment).
  _seg(g) {
    const last = this._segs[this._segs.length - 1], bm = this._bm;
    if (g) {
      this._uv = g.uv(this._m2);
      if (last && last.grad && last.img === g.img && last.bm === bm && last.cl === this._clip) return last;
      const s = { img: g.img, grad: true, tri: [], tint: [1, 1, 1, 1], bm, cl: this._clip };
      this._segs.push(s);
      return s;
    }
    if (Array.isArray(last) && ((last.bm === bm && last.cl === this._clip) || !last.length)) { last.bm = bm; last.cl = this._clip; return last; }
    const s = []; s.bm = bm; s.cl = this._clip;
    this._segs.push(s);
    return s;
  }
  _tx(x, y) {
    const m = this._m2;
    return [m[0]*x + m[2]*y + m[4], m[1]*x + m[3]*y + m[5]];
  }
  _pushTri(seg, ax, ay, bx, by, cx, cy, col) {
    if (seg.grad) {
      const m = this._uv, t = seg.tri;
      t.push(ax, ay, m[0]*ax + m[2]*ay + m[4], m[1]*ax + m[3]*ay + m[5],
             bx, by, m[0]*bx + m[2]*by + m[4], m[1]*bx + m[3]*by + m[5],
             cx, cy, m[0]*cx + m[2]*cy + m[4], m[1]*cx + m[3]*cy + m[5]);
      return;
    }
    const r = col[0], g = col[1], b = col[2], a = col[3];
    seg.push(ax, ay, r, g, b, a,  bx, by, r, g, b, a,  cx, cy, r, g, b, a);
  }
  // pts: local coordinates. fan = true: known to be safe to fan from the first point.
  _fillPoly(local, fan, holes) {
    if (!this._doFill || local.length < 3) return;
    const seg = this._seg(this._fillG), c = this._fill;
    const pts = local.map(p => this._tx(p[0], p[1]));
    if (!holes && (fan || pts.length === 3 || _isConvex(pts))) {
      const [ox, oy] = pts[0];
      for (let i = 1; i < pts.length - 1; i++) {
        this._pushTri(seg, ox, oy, pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1], c);
      }
      return;
    }
    const rings = [pts];
    if (holes) for (const h of holes) rings.push(h.map(p => this._tx(p[0], p[1])));
    _fillRings(rings, (ax, ay, bx, by, cx, cy) => this._pushTri(seg, ax, ay, bx, by, cx, cy, c), this._density);
  }
  // Points of a cubic Bezier after p0 (error <= 0.25 px on screen).
  _cubic(out, x0, y0, x1, y1, x2, y2, x3, y3) {
    const M = Math.max(Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2), Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3));
    const n = Math.min(512, Math.max(1, Math.ceil(Math.sqrt(3 * M * this._scaleFactor() * (this._density || 1)))));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
      out.push([a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3]);
    }
  }
  // Scale factor of the active 2D transform (for adaptive tessellation).
  _scaleFactor() {
    const m = this._m2;
    return Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]), 1e-6);
  }
  // Arc segment count that keeps the edge error <= 0.25 px ON SCREEN (radius x scale x density).
  _arcSteps(r, angle) {
    const rs = Math.abs(r) * this._scaleFactor() * (this._density || 1);
    const full = rs < 1 ? 8 : Math.min(1024, Math.max(8, Math.ceil(Math.PI / Math.acos(1 - 0.25 / Math.max(rs, 0.25)))));
    return Math.max(1, Math.ceil(full * Math.abs(angle) / (Math.PI * 2)));
  }
  // Triangle fan centered on c from angle a0 to a1 (local coordinates), for round caps/joins.
  _fan(seg, c, cx, cy, r, a0, a1) {
    const n = this._arcSteps(r, a1 - a0);
    const ctr = this._tx(cx, cy);
    let prev = this._tx(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    for (let i = 1; i <= n; i++) {
      const a = a0 + (a1 - a0) * i / n;
      const p = this._tx(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      this._pushTri(seg, ctr[0], ctr[1], prev[0], prev[1], p[0], p[1], c);
      prev = p;
    }
  }

  /*
   * Polyline stroker. Every join uses a shared MITER point (no overlap, so
   * semi-transparent strokes have no dark spots); very sharp corners
   * (miter ratio > 4) fall back to bevel. strokeJoin: 'miter' | 'bevel' | 'round'.
   * strokeCap for open paths: 'round' | 'square' (flat) | 'project' (extends by hw).
   */
  strokeDash(dash, gap = dash, offset = 0) {
    if (dash < 0 || gap < 0) return this._badValue('strokeDash', 'dash/gap', dash + '/' + gap, '>= 0');
    this._dash = dash > 0 && gap > 0 ? [dash, gap, offset] : null; // strokeDash(0) = solid line again
    return this;
  }
  _dashPath(pts, closed) {
    const [dash, gap, offset] = this._dash, T = dash + gap, P = closed ? [...pts, pts[0]] : pts;
    let total = 0;
    for (let i = 1; i < P.length; i++) total += Math.hypot(P[i][0] - P[i-1][0], P[i][1] - P[i-1][1]);
    if (!(total > 0)) return false;
    if (total / T > 20000) {
      this._issue('W_LIMIT', 'strokeDash', 'more than 20000 dashes; drawn as a solid line', 'Increase dash/gap.');
      return false;
    }
    const keep = this._dash; this._dash = null;
    let phase = ((offset % T) + T) % T, cur = phase < dash ? [P[0]] : null;
    for (let i = 1; i < P.length; i++) {
      const [x0, y0] = P[i-1], [x1, y1] = P[i], L = Math.hypot(x1 - x0, y1 - y0);
      let at = 0;
      while (L - at > 1e-9) {
        const left = (cur ? dash : T) - phase, step = Math.min(left, L - at);
        at += step; phase += step;
        const q = [x0 + (x1 - x0) * at / L, y0 + (y1 - y0) * at / L];
        if (cur) cur.push(q);
        if (step < left) continue;
        if (cur) { this._strokePath(cur, false); cur = null; phase = dash; } else { cur = [q]; phase = 0; }
      }
    }
    if (cur && cur.length > 1) this._strokePath(cur, false);
    this._dash = keep;
    return true;
  }

  _strokePath(pts, closed) {
    if (!this._doStroke || !(this._sw > 0)) return;
    if (this._dash && this._dashPath(pts, closed)) return;
    const P = [];
    for (const p of pts) {
      const q = P[P.length - 1];
      if (!q || Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) > 1e-9) P.push(p);
    }
    if (closed && P.length > 2) {
      const a = P[0], b = P[P.length - 1];
      if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) <= 1e-9) P.pop();
    }
    const n = P.length, hw = this._sw / 2, seg = this._seg(this._strokeG), c = this._stroke;
    // Lines thinner than ~2 px on screen: round caps are invisible, use projecting caps (2 vs 10 triangles).
    const cap = this._cap === 'round' && n > 1 && hw * this._scaleFactor() * this._density <= 1 ? 'project' : this._cap;
    if (n < 2) { // zero-length path: a round dot (unless the cap is flat)
      if (n === 1 && this._cap !== 'square') this._fan(seg, c, P[0][0], P[0][1], hw, 0, Math.PI * 2);
      return;
    }
    closed = closed && n > 2;
    const segs = closed ? n : n - 1;
    const dx = new Float64Array(segs), dy = new Float64Array(segs);
    for (let i = 0; i < segs; i++) {
      const a = P[i], b = P[(i + 1) % n];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      dx[i] = (b[0] - a[0]) / L; dy[i] = (b[1] - a[1]) / L;
    }
    const start = new Array(segs), end = new Array(segs); // [lx, ly, rx, ry] (local)
    const tri = (a, b, d) => {
      const A = this._tx(a[0], a[1]), B = this._tx(b[0], b[1]), D = this._tx(d[0], d[1]);
      this._pushTri(seg, A[0], A[1], B[0], B[1], D[0], D[1], c);
    };
    const MITER_LIMIT = 4;
    for (let v = 0; v < n; v++) {
      const p = P[v];
      if (!closed && (v === 0 || v === n - 1)) { // ends of an open path
        const i = v === 0 ? 0 : segs - 1, sgn = v === 0 ? -1 : 1; // outward direction
        const ox = -dy[i] * hw, oy = dx[i] * hw;
        let px = p[0], py = p[1];
        if (cap === 'project') { px += sgn * dx[i] * hw; py += sgn * dy[i] * hw; }
        const e = [px + ox, py + oy, px - ox, py - oy];
        if (v === 0) start[0] = e; else end[segs - 1] = e;
        if (cap === 'round') {
          const ang = Math.atan2(sgn * dy[i], sgn * dx[i]);
          this._fan(seg, c, p[0], p[1], hw, ang - Math.PI / 2, ang + Math.PI / 2);
        }
        continue;
      }
      const ip = (v - 1 + segs) % segs, io = v % segs;         // incoming & outgoing segments
      const n1x = -dy[ip], n1y = dx[ip], n2x = -dy[io], n2y = dx[io];
      const mx = n1x + n2x, my = n1y + n2y, ml = Math.hypot(mx, my);
      const cosHalf = ml / 2;
      if (this._join === 'miter' && cosHalf > 1 / MITER_LIMIT) {
        const k = hw / (cosHalf * ml);
        const e = [p[0] + mx * k, p[1] + my * k, p[0] - mx * k, p[1] - my * k];
        end[ip] = e; start[io] = e;
      } else {
        const cross = dx[ip] * dy[io] - dy[ip] * dx[io];
        const s = cross > 0 ? -1 : 1;                       // outer side of the bend
        const A = [p[0] + s * n1x * hw, p[1] + s * n1y * hw]; // outer edge of the incoming segment
        const B = [p[0] + s * n2x * hw, p[1] + s * n2y * hw]; // outer edge of the outgoing segment
        // Inner side: a shared miter point (no overlap) as long as it stays within the
        // segment length; otherwise (short segments + sharp corners) each uses its own normal.
        const lenIn = Math.hypot(p[0] - P[(v - 1 + n) % n][0], p[1] - P[(v - 1 + n) % n][1]);
        const lenOut = Math.hypot(P[(v + 1) % n][0] - p[0], P[(v + 1) % n][1] - p[1]);
        const inner = ml > 1e-6 && hw / cosHalf <= Math.min(lenIn, lenOut)
          ? [p[0] - s * mx / ml * (hw / cosHalf), p[1] - s * my / ml * (hw / cosHalf)] : null;
        const I1 = inner || [p[0] - s * n1x * hw, p[1] - s * n1y * hw];
        const I2 = inner || [p[0] - s * n2x * hw, p[1] - s * n2y * hw];
        // store in [left, right] order; s = -1 means outer side = right
        end[ip]   = s > 0 ? [A[0], A[1], I1[0], I1[1]] : [I1[0], I1[1], A[0], A[1]];
        start[io] = s > 0 ? [B[0], B[1], I2[0], I2[1]] : [I2[0], I2[1], B[0], B[1]];
        if (Math.abs(cross) < 1e-12 && dx[ip] * dx[io] + dy[ip] * dy[io] > 0) continue; // straight
        if (this._join === 'round') {
          let a0 = Math.atan2(s * n1y, s * n1x), a1 = Math.atan2(s * n2y, s * n2x);
          let d = a1 - a0;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          if (inner) { tri(inner, A, p); tri(inner, p, B); }
          this._fan(seg, c, p[0], p[1], hw, a0, a0 + d);
        } else if (inner) {
          tri(inner, A, B);
        } else {
          tri(p, A, B);
        }
      }
    }
    for (let i = 0; i < segs; i++) {
      const S = start[i], E = end[i];
      tri([S[0], S[1]], [E[0], E[1]], [E[2], E[3]]);
      tri([S[0], S[1]], [E[2], E[3]], [S[2], S[3]]);
    }
  }

  point(x, y) {
    const d = Math.max(this._sw, 1);
    const keep = { g: this._fillG, f: this._fill, doF: this._doFill, doS: this._doStroke };
    this._fill = this._stroke; this._fillG = this._strokeG; this._doFill = true; this._doStroke = false;
    this.circle(x, y, d);
    this._fill = keep.f; this._fillG = keep.g; this._doFill = keep.doF; this._doStroke = keep.doS;
    return this;
  }

  line(x1, y1, x2, y2) {
    this._strokePath([[x1, y1], [x2, y2]], false);
    if (this._svg) this._vec('M' + _n(x1) + ' ' + _n(y1) + 'L' + _n(x2) + ' ' + _n(y2), false);
    return this;
  }
  strokeCap(c) { if (c === 'round' || c === 'square' || c === 'project') this._cap = c; return this; }
  strokeJoin(j) { if (j === 'miter' || j === 'bevel' || j === 'round') this._join = j; return this; }

  rect(x, y, w, h, tl, tr, br, bl) {
    let local = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    if (tl || tr || br || bl) { // rounded corners; a single value applies to all corners
      const max = Math.min(Math.abs(w), Math.abs(h)) / 2, sx = Math.sign(w), sy = Math.sign(h);
      const r = [tl, tr ?? tl, br ?? tl, bl ?? tl].map(v => Math.max(0, Math.min(max, v || 0)));
      const dir = [[1, 1], [-1, 1], [-1, -1], [1, -1]], path = [];
      local.forEach((p, i) => {
        if (!r[i]) { path.push(p); return; }
        const cx = p[0] + dir[i][0] * sx * r[i], cy = p[1] + dir[i][1] * sy * r[i], n = Math.max(2, this._arcSteps(r[i], Math.PI / 2));
        for (let k = 0; k <= n; k++) {
          const a = Math.PI + (i + k / n) * Math.PI / 2;
          path.push([cx + Math.cos(a) * r[i] * sx, cy + Math.sin(a) * r[i] * sy]);
        }
      });
      if (this._svg) {
        const [a, b, c, d] = r, q = (e, dx, dy) => e ? 'a' + _n(e) + ' ' + _n(e) + ' 0 0 1 ' + _n(dx * e) + ' ' + _n(dy * e) : '', X = Math.min(x, x + w), Y = Math.min(y, y + h), W = Math.abs(w), H = Math.abs(h);
        const z = sx < 0 && sy < 0 ? [c, d, a, b] : sx < 0 ? [b, a, d, c] : sy < 0 ? [d, c, b, a] : [a, b, c, d];
        this._vec('M' + _n(X + z[0]) + ' ' + _n(Y) + 'H' + _n(X + W - z[1]) + q(z[1], 1, 1) + 'V' + _n(Y + H - z[2]) + q(z[2], -1, 1) + 'H' + _n(X + z[3]) + q(z[3], -1, -1) + 'V' + _n(Y + z[0]) + q(z[0], 1, -1) + 'z');
      }
      local = path;
    }
    if (this._svg && local.length === 4) this._vec(this._pts(local, true));
    this._fillPoly(local);
    this._strokePath(local, true);
    return this;
  }
  square(x, y, s) { return this.rect(x, y, s, s); }

  quad(x1, y1, x2, y2, x3, y3, x4, y4) {
    const local = [[x1, y1], [x2, y2], [x3, y3], [x4, y4]];
    if (this._svg) this._vec(this._pts(local, true));
    this._fillPoly(local);
    this._strokePath(local, true);
    return this;
  }

  triangle(x1, y1, x2, y2, x3, y3) {
    const local = [[x1, y1], [x2, y2], [x3, y3]];
    if (this._svg) this._vec(this._pts(local, true));
    this._fillPoly(local);
    this._strokePath(local, true);
    return this;
  }

  ellipse(x, y, w, h) {
    if (h === undefined) h = w;
    const rx = w / 2, ry = h / 2;
    const n = Math.max(8, this._arcSteps(Math.max(Math.abs(rx), Math.abs(ry)), Math.PI * 2));
    const u = _unitCircle(n);
    if (this._doFill) { // hot path: no temporary arrays
      const seg = this._seg(this._fillG), c = this._fill, m = this._m2;
      const ax = m[0] * rx, bx = m[2] * ry, cx = m[0] * x + m[2] * y + m[4], ay = m[1] * rx, by = m[3] * ry, cy = m[1] * x + m[3] * y + m[5];
      const x0 = cx + ax, y0 = cy + ay;
      let px = cx + ax * u[2] + bx * u[3], py = cy + ay * u[2] + by * u[3];
      for (let i = 4; i < n * 2; i += 2) {
        const qx = cx + ax * u[i] + bx * u[i + 1], qy = cy + ay * u[i] + by * u[i + 1];
        this._pushTri(seg, x0, y0, px, py, qx, qy, c);
        px = qx; py = qy;
      }
    }
    if (this._svg) this._vec(this._ell(x, y, rx, ry));
    if (this._doStroke) {
      const local = [];
      for (let i = 0; i < n * 2; i += 2) local.push([x + u[i] * rx, y + u[i + 1] * ry]);
      this._strokePath(local, true);
    }
    return this;
  }
  circle(x, y, d) { return this.ellipse(x, y, d, d); }
  _ell(x, y, rx, ry) { rx = Math.abs(rx); ry = Math.abs(ry); return 'M' + _n(x - rx) + ' ' + _n(y) + 'a' + _n(rx) + ' ' + _n(ry) + ' 0 1 1 ' + _n(rx * 2) + ' 0a' + _n(rx) + ' ' + _n(ry) + ' 0 1 1 ' + _n(-rx * 2) + ' 0z'; }
  _pts(p, close) { return 'M' + p.map(q => _n(q[0]) + ' ' + _n(q[1])).join('L') + (close ? 'z' : ''); }

  arc(x, y, w, h, start, stop, mode) {
    const rx = w / 2, ry = h / 2, T = Math.PI * 2;
    // always clockwise from start to stop, passing 0 when needed; >= 360 degrees = full
    let span = stop - start;
    if (span < 0) span = ((span % T) + T) % T;
    if (span >= T - 1e-9) return this.ellipse(x, y, w, h);
    const n = Math.max(2, this._arcSteps(Math.max(Math.abs(rx), Math.abs(ry)), span));
    const local = [];
    for (let i = 0; i <= n; i++) {
      const a = start + span * i / n;
      local.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]);
    }
    const pie = [[x, y], ...local];
    if (this._svg) {
      const p = local[0], q = local[n], A = 'A' + _n(Math.abs(rx)) + ' ' + _n(Math.abs(ry)) + ' 0 ' + (span > Math.PI ? 1 : 0) + ' ' + (rx * ry < 0 ? 0 : 1) + ' ' + _n(q[0]) + ' ' + _n(q[1]), at = _n(p[0]) + ' ' + _n(p[1]), P = 'M' + _n(x) + ' ' + _n(y) + 'L' + at + A + 'z';
      if (mode === 'pie') this._vec(P); else if (mode === 'chord') this._vec('M' + at + A + 'z'); else { this._vec(mode === 'open' ? 'M' + at + A : P, true, false); this._vec('M' + at + A, false); }
    }
    this._fillPoly(mode === 'chord' || mode === 'open' ? local : pie, true);
    this._strokePath(mode === 'pie' ? pie : local, mode === 'pie' || mode === 'chord');
    return this;
  }

  polygon(x, y, r, n, rot = -Math.PI / 2) {
    n = this._limit('polygon', 'sides', n, 3, 10000);
    const local = [];
    for (let i = 0; i < n; i++) {
      const a = rot + i / n * Math.PI * 2;
      local.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    if (this._svg) this._vec(this._pts(local, true));
    this._fillPoly(local);
    this._strokePath(local, true);
    return this;
  }

  beginShape() { this._shape = { rings: [[]], curve: [], count: 0, d: [''] }; return this; }
  _d(cmd, ...v) { const D = this._shape.d; D[D.length - 1] += (D[D.length - 1] ? cmd : 'M') + v.map(_n).join(' '); }
  // The active path between beginShape()/endShape(); Bezier curves need a starting point.
  _path(name, needStart) {
    const s = this._shape;
    if (!s) {
      this._issue('W_SHAPE', name, name + '() outside beginShape()/endShape() is ignored', 'Call beginShape() first.');
      return null;
    }
    const r = s.rings[s.rings.length - 1];
    if (needStart && !r.length) {
      this._issue('W_SHAPE', name, name + '() needs a starting point; call ignored', 'Call vertex(x, y) before ' + name + '().');
      return null;
    }
    s.count++;
    if (name !== 'curveVertex') this._endCurve(s);
    return r;
  }
  _endCurve(s) {
    if (s.curve.length && s.curve.length < 4) {
      this._issue('W_SHAPE', 'curveVertex', 'a curve with ' + s.curve.length + ' point(s) is not visible; it needs at least 4', 'The first and last points are only controls: repeat both.');
    }
    s.curve = [];
  }
  vertex(x, y) { const r = this._path('vertex'); if (r) { r.push([x, y]); this._d('L', x, y); } return this; }
  bezierVertex(x1, y1, x2, y2, x, y) {
    const r = this._path('bezierVertex', true);
    if (r) { const p = r[r.length - 1]; this._cubic(r, p[0], p[1], x1, y1, x2, y2, x, y); this._d('C', x1, y1, x2, y2, x, y); }
    return this;
  }
  quadraticVertex(cx, cy, x, y) {
    const r = this._path('quadraticVertex', true);
    if (r) {
      const p = r[r.length - 1], k = 2 / 3;
      this._cubic(r, p[0], p[1], p[0] + (cx - p[0]) * k, p[1] + (cy - p[1]) * k, x + (cx - x) * k, y + (cy - y) * k, x, y);
      this._d('Q', cx, cy, x, y);
    }
    return this;
  }
  curveVertex(x, y) {
    const r = this._path('curveVertex');
    if (r) {
      const c = this._shape.curve; c.push([x, y]);
      const n = c.length;
      if (n >= 4) {
        const [a, b, d, e] = c.slice(n - 4);
        if (n === 4) { r.push(b.slice()); this._d('L', b[0], b[1]); }
        const c1 = [b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6], c2 = [d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6];
        this._cubic(r, b[0], b[1], ...c1, ...c2, d[0], d[1]);
        this._d('C', ...c1, ...c2, d[0], d[1]);
      }
    }
    return this;
  }
  beginContour() {
    if (this._path('beginContour')) { this._shape.rings.push([]); this._shape.d.push(''); this._shape.open = true; }
    return this;
  }
  endContour() {
    const s = this._shape;
    if (!s || !s.open) { this._issue('W_SHAPE', 'endContour', 'endContour() without beginContour()', 'Match every beginContour() with an endContour().'); return this; }
    this._endCurve(s); s.open = false;
    return this;
  }
  endShape(close) {
    const s = this._shape;
    this._shape = null;
    if (!s) {
      this._issue('W_SHAPE', 'endShape', 'endShape() without beginShape()', 'Call beginShape() before vertex()/endShape().');
      return this;
    }
    this._endCurve(s);
    const outer = s.rings[0], holes = s.rings.slice(1).filter(r => r.length > 2);
    if (!outer.length && s.rings.length > 1) {
      this._issue('W_SHAPE', 'beginContour', 'the shape only has holes', 'Draw the outer edge with vertex() before beginContour().');
    }
    if (outer.length < 2) return this;
    const closed = close === true || close === 'close' || close === 'CLOSE';
    if (this._svg) {
      const h = s.d.slice(1).filter((_, i) => s.rings[i + 1].length > 2).map(q => q + 'z').join('');
      if (closed || !h) this._vec(s.d[0] + (closed ? 'z' : '') + h, true, true, !!h);
      else { this._vec(s.d[0] + 'z' + h, true, false, true); this._vec(s.d[0] + h, false); }
    }
    this._fillPoly(outer, false, holes.length ? holes : null); // open shapes are filled too, as in p5
    this._strokePath(outer, closed);
    for (const h of holes) this._strokePath(h, true);
    return this;
  }
  bezier(x1, y1, x2, y2, x3, y3, x4, y4) {
    const p = [[x1, y1]];
    this._cubic(p, x1, y1, x2, y2, x3, y3, x4, y4);
    if (this._svg) this._vec('M' + [x1, y1].map(_n).join(' ') + 'C' + [x2, y2, x3, y3, x4, y4].map(_n).join(' '));
    this._fillPoly(p); this._strokePath(p, false);
    return this;
  }

  /* ------------------------- Images/textures ------------------------- */

  /* ------------------------- Clip & filter ------------------------- */

  // Everything drawn inside fn becomes the clip shape for later drawings, until pop()/noClip().
  clip(fn) {
    if (typeof fn !== 'function') { this._issue('E_ARG', 'clip', 'the argument must be a function that draws the clip shape', 'Example: push(); clip(() => this.circle(100, 100, 80)); ... pop();'); return this; }
    if (this._inClip) { this._issue('W_CLIP', 'clip', 'clip() inside clip() is ignored', 'Call the second clip() after the first; the result is their intersection.'); return this; }
    const keep = [this._segs, this._bm, this._clip, this._doFill, this._fillG, this._strokeG, this._trace && this._trace.depth], svg = this._svg, els = svg && svg.els;
    this._segs = [[]]; this._bm = 'blend'; this._clip = null; this._doFill = true; this._fillG = this._strokeG = null; this._inClip = true;
    if (this._trace) this._trace.depth++;
    if (svg) svg.els = [];
    let mask = [], made = null;
    try {
      fn.call(this, this);
      for (const s of this._segs) if (Array.isArray(s)) for (const v of s) mask.push(v); else this._issue('W_CLIP', 'clip', 'images and text cannot be clip shapes', 'Use shapes: rect, circle, beginShape, and so on.');
      if (svg) made = svg.els;
    } finally {
      [this._segs, this._bm, this._clip, this._doFill, this._fillG, this._strokeG] = keep; this._inClip = false;
      if (this._trace) this._trace.depth = keep[6];
      if (svg) svg.els = els;
    }
    if (!mask.length) this._issue('W_CLIP', 'clip', 'the clip shape is empty; nothing will be visible', 'Draw at least one shape inside the clip() function.');
    this._clip = { parent: this._clip, verts: new Float32Array(mask), id: null };
    if (svg) {
      this._clip.id = 'g' + ++_svgId;
      svg.defs.push('<clipPath id="' + this._clip.id + '"' + (this._clip.parent ? ' clip-path="url(#' + this._clip.parent.id + ')"' : '') + '>' + made.join('') + '</clipPath>');
    }
    return this;
  }
  noClip() { this._clip = null; return this; }

  createShader(code) {
    const sh = new Shader(code), bk = this._backend;
    if (!bk || bk.name === 'null') { // no GPU: syntax and types are still checked
      this._approx.add('createShader'); const e = sh.check();
      if (e && !e.unsupported) { sh.error = 'line ' + Math.max(1, e.line) + ': ' + e.message; this._shaderError(sh); }
      return sh;
    }
    if (bk.name === 'webgpu') {
      const e = sh.check();
      if (e && !e.unsupported) { sh.error = 'line ' + Math.max(1, e.line) + ': ' + e.message; this._shaderError(sh); }
      else if (e) this._toWebGL('the shader uses GLSL features that cannot be translated to WGSL yet (line ' + e.line + ': ' + e.message + ')');
      else if (bk.inited) bk.prepare(sh, !this._inDraw); else bk.queued.push(sh);
      return sh;
    }
    if (bk.gl && bk.ready) this._compile(sh, sh.surface || sh.displace ? 'main' : 'effect');
    return sh;
  }
  _compile(sh, kind) {
    const bk = this._backend, p = kind === 'main' ? bk._mesh3(_LOOK0.V, sh) : bk._userProg(sh, kind);
    if (!p) this._shaderError(sh);
    return p;
  }
  _shaderError(sh) { this._issue('E_SHADER', 'createShader', 'shader failed to compile: ' + sh.error, 'Line numbers refer to the code passed to createShader(). GLSL ES 3.00: fractional numbers need a decimal point (1.0), and call texture(), not texture2D().'); }
  shader(sh, uniforms) {
    if (!(sh instanceof Shader)) return this._badValue('shader', 's', typeof sh, 'the result of createShader()');
    if (this._mode !== '3d') { this._issue('E_3D_IN_2D', 'shader', 'shader() is only for 3D objects; skipped', 'In 2D mode write an effect function and call filter(sh, {...}) after drawing.'); return this; }
    if (!sh.surface && !sh.displace) { this._issue('E_ARG', 'shader', 'this shader only has an effect function', 'Use filter(sh, {...}), or write a surface/displace function.'); return this; }
    if (sh.error || (this._backend && this._backend.gl && !this._compile(sh, 'main'))) return this;
    this._shu = this._uniforms('shader', sh, uniforms); this._sh = sh;
    return this;
  }
  noShader() { this._sh = this._shu = null; return this; }
  _builtins() { const D = this._density; return { time: this._time / 1000, frame: this.frameCount, w: this.width * D, h: this.height * D, mx: this.width ? this.mouseX / this.width : 0, my: this.height ? this.mouseY / this.height : 0 }; }
  _uniforms(api, sh, U = {}) {
    const out = {};
    for (const k of Object.keys(U || {})) if (!Object.prototype.hasOwnProperty.call(sh.uniforms, k)) this._issue('E_ARG', api, 'uniform "' + k.slice(0, 40) + '" does not exist in the shader', Object.keys(sh.uniforms).length ? 'Available: ' + Object.keys(sh.uniforms).join(', ') + '.' : 'Write "uniform float ' + k.slice(0, 40) + ';" in the shader code.');
    for (const [k, type] of Object.entries(sh.uniforms)) {
      const v = U && U[k], n = SH_TYPES[type];
      if (v === undefined) this._issue('W_UNIFORM', api, 'uniform "' + k + '" has no value; treated as 0', 'Pass it through ' + api + '(sh, { ' + k + ': ... }).');
      if (type === 'sampler2D') { const src = v === undefined ? null : this._source(api, v); out[k] = [type, src && src.el]; continue; }
      let a = v === undefined ? new Array(n).fill(0) : typeof v === 'number' || typeof v === 'boolean' ? [+v] : typeof v === 'string' && n >= 3 ? parseColorArgs([v]).slice(0, n) : Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v) : [NaN];
      if (a.length !== n || !a.every(Number.isFinite)) { this._issue('E_ARG', api, 'uniform "' + k + '" has type ' + type + ' must be ' + (n === 1 ? 'one number' : 'array ' + n + ' numbers' + (n >= 3 ? ' or a color' : '')), ''); a = new Array(n).fill(0); }
      out[k] = [type, a];
    }
    return out;
  }

  filter(type, amount) {
    if (type instanceof Shader) {
      const sh = type;
      if (!sh.effect) { this._issue('E_ARG', 'filter', 'this shader has no effect function', 'Add: vec4 effect(vec2 uv, vec4 color) { ... }'); return this; }
      if (this._svg) this._issue('W_SVG', 'filter', 'filters are not included in SVG', 'Save as PNG if the filter matters.');
      const shu = this._uniforms('filter', sh, amount), bk = this._backend;
      if (sh.error) return this;
      this._renderPending();
      if (!bk || !bk.filter || !bk.ready) return this;
      if (bk.name === 'webgpu') { bk.filter([['user', sh, { shu, shb: this._builtins() }]]); return this; }
      const p = this._compile(sh, 'effect'); if (!p) return this;
      bk.filter([['user', p, { shu, shb: this._builtins() }]], bk.gl.drawingBufferWidth, bk.gl.drawingBufferHeight);
      if (this._opts.offscreen) this.canvas.__gfxVer = (this.canvas.__gfxVer || 0) + 1;
      return this;
    }
    const F = { blur: [8, 0, 200], bloom: [0.6, 0, 3], gray: [1, 0, 1], invert: [1, 0, 1], threshold: [0.5, 0, 1], posterize: [4, 2, 64], brightness: [1.2, 0, 4], contrast: [1.2, 0, 4], saturate: [1.4, 0, 4], grain: [0.12, 0, 1], vignette: [0.5, 0, 1], pixelate: [8, 1, 500] }[type];
    const v = amount === undefined ? F[0] : amount;
    if (!(v >= F[1] && v <= F[2])) return this._badValue('filter', 'amount', v, F[1] + '..' + F[2] + ' for "' + type + '"');
    if (this._svg) this._issue('W_SVG', 'filter', 'filters are not included in SVG', 'Save as PNG if the filter matters.');
    this._renderPending();
    const bk = this._backend;
    if (!bk || !bk.filter || !bk.ready) return this;
    const w = bk.gl ? bk.gl.drawingBufferWidth : this.canvas.width, h = bk.gl ? bk.gl.drawingBufferHeight : this.canvas.height, D = this._density;
    // Large blurs: smooth a little first, then take spaced samples. Always 2-4 passes, whatever the size.
    const blur = (px) => { const step = Math.max(1, px / 32), one = (q, t) => [[0, t, 0, q], [0, 0, t, q]]; return step > 1 ? [...one(step, 1), ...one(px, step)] : one(px, 1); };
    const k = { gray: 1, invert: 2, threshold: 3, posterize: 4, grain: 8, vignette: 9, saturate: 11 }[type];
    let passes;
    if (type === 'blur') { if (v * D < 0.1) return this; passes = blur(v * D); }
    else if (type === 'bloom') passes = [[6, 0.7], ...blur(Math.max(w, h) * 0.012), [7, v * 1.6]];
    else if (type === 'brightness') passes = [[5, v, 1]];
    else if (type === 'contrast') passes = [[5, 1, v]];
    else if (type === 'pixelate') passes = [[10, Math.max(1, Math.round(v * D))]];
    else if (type === 'posterize') passes = [[4, Math.round(v)]];
    else passes = [[k, v, this.frameCount % 997]];
    bk.filter(passes, w, h);
    if (this._opts.offscreen) this.canvas.__gfxVer = (this.canvas.__gfxVer || 0) + 1;
    return this;
  }

  // Pixel color [r, g, b, a] 0-255 of what is drawn so far. Expensive: not thousands of times per frame.
  get(x, y) {
    const bk = this._backend;
    if (!bk || !bk.gl) {
      if (bk && bk.name === 'null') this._approx.add('get');
      else this._issue('E_FILTER_BACKEND', 'get', 'get() is not available on a WebGPU canvas', 'Read from a createGraphics() buffer, or use the webgl backend.');
      return [0, 0, 0, 0];
    }
    this._renderPending();
    const gl = bk.gl, px = new Uint8Array(4), D = this._density;
    gl.readPixels(Math.floor(x * D), gl.drawingBufferHeight - 1 - Math.floor(y * D), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const a = px[3];
    return a ? [Math.round(px[0] * 255 / a), Math.round(px[1] * 255 / a), Math.round(px[2] * 255 / a), a] : [0, 0, 0, 0];
  }

  // this.pixels: RGBA 0-255 at the physical canvas size (width * density), top row first.
  toImage() { // a still copy; the buffer's GPU context can be released afterwards
    const D = this._density, w = Math.max(1, Math.round(this.width * D)), h = Math.max(1, Math.round(this.height * D)), bk = this._backend;
    if (typeof document === 'undefined' || !bk || bk.name === 'null') { this._approx.add('toImage'); return { element: { width: w, height: h }, ready: true, width: this.width, height: this.height }; }
    const el = document.createElement('canvas'); el.width = w; el.height = h;
    if (bk.headless) this._issue('E_FILTER_BACKEND', 'toImage', 'toImage() is not available for an offscreen main WebGPU canvas', 'Use a createGraphics() buffer, or the webgl backend.');
    else { this._renderPending(); if (bk.present) bk.present(); el.getContext('2d').drawImage(this.canvas, 0, 0, w, h); }
    return { element: el, ready: true, width: this.width, height: this.height };
  }
  loadPixels() {
    const D = this._density, w = Math.round(this.width * D), h = Math.round(this.height * D), bk = this._backend;
    if (!bk || !bk.gl) {
      if (bk && bk.name === 'null') this._approx.add('loadPixels');
      else this._issue('E_FILTER_BACKEND', 'loadPixels', 'loadPixels() is not available on a WebGPU canvas', 'Use a createGraphics() buffer, or the webgl backend.');
      this.pixels = new Uint8ClampedArray(w * h * 4);
      return this;
    }
    this._renderPending();
    const gl = bk.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, raw = new Uint8Array(W * H * 4), out = new Uint8ClampedArray(raw.length);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    for (let y = 0; y < H; y++) out.set(raw.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    for (let i = 3; i < out.length; i += 4) { const a = out[i]; if (a > 0 && a < 255) for (let k = i - 3; k < i; k++) out[k] = Math.round(out[k] * 255 / a); }
    this.pixels = out;
    return this;
  }
  updatePixels() {
    const P = this.pixels, D = this._density, bk = this._backend, w = bk && bk.gl ? bk.gl.drawingBufferWidth : Math.round(this.width * D), h = bk && bk.gl ? bk.gl.drawingBufferHeight : Math.round(this.height * D);
    if (!P || P.length !== w * h * 4) { this._issue('E_ARG', 'updatePixels', P ? 'pixels length ' + P.length + ', expected ' + w * h * 4 : 'pixels is still empty', 'Call loadPixels() first, change this.pixels[i], then updatePixels().'); return this; }
    if (this._svg) this._issue('W_SVG', 'updatePixels', 'pixel changes are not included in SVG', 'Save as PNG.');
    if (typeof document === 'undefined') return this;
    if (!bk || !bk.gl) { this._issue('E_FILTER_BACKEND', 'updatePixels', 'updatePixels() is not available on a WebGPU canvas', 'Use a createGraphics() buffer, or the webgl backend.'); return this; }
    this._renderPending();
    const pre = new Uint8Array(P.length);
    for (let y = 0; y < h; y++) for (let x = 0, i = y * w * 4, o = (h - 1 - y) * w * 4; x < w; x++, i += 4, o += 4) {
      const a = P[i + 3]; pre[o + 3] = a;
      if (a === 255) { pre[o] = P[i]; pre[o + 1] = P[i + 1]; pre[o + 2] = P[i + 2]; }
      else for (let k = 0; k < 3; k++) pre[o + k] = Math.round(P[i + k] * a / 255);
    }
    bk.putPixels(pre, w, h);
    if (this._opts.offscreen) this.canvas.__gfxVer = (this.canvas.__gfxVer || 0) + 1;
    return this;
  }

  /* ------------------------- SVG export ------------------------- */

  // Record one shape (local path) as an SVG element; called by primitives when { svg: true }.
  _vec(d, fill = true, stroke = true, evenodd = false) {
    const f = fill && this._doFill, s = stroke && this._doStroke && this._sw > 0;
    if (!f && !s) return;
    const paint = (kind, c, g) => {
      if (g) return ' ' + kind + '="url(#' + this._svgGrad(g) + ')"';
      return ' ' + kind + '="' + _hex(c.slice(0, 3)) + '"' + (c[3] < 1 ? ' ' + kind + '-opacity="' + _n(c[3]) + '"' : '');
    };
    let a = f ? paint('fill', this._fill, this._fillG) + (evenodd ? ' fill-rule="evenodd"' : '') : ' fill="none"';
    if (s) {
      a += paint('stroke', this._stroke, this._strokeG) + ' stroke-width="' + _n(this._sw) + '" stroke-linecap="' + { round: 'round', square: 'butt', project: 'square' }[this._cap] + '" stroke-linejoin="' + this._join + '"';
      if (this._dash) a += ' stroke-dasharray="' + _n(this._dash[0]) + ' ' + _n(this._dash[1]) + '" stroke-dashoffset="' + _n(this._dash[2]) + '"';
    }
    this._svgPut('<path d="' + d + '"' + a + this._svgTx() + '/>');
  }
  _svgTx() { const m = this._m2; return m.some((v, i) => v !== [1, 0, 0, 1, 0, 0][i]) ? ' transform="matrix(' + m.map(_n).join(' ') + ')"' : ''; }
  _svgPut(el) {
    const S = this._svg;
    if (S.els.length >= 200000) { this._issue('W_LIMIT', 'toSVG', 'more than 200000 shapes; the rest is missing from the SVG', 'Use fewer shapes, or save as PNG.'); return; }
    const mix = { multiply: 'multiply', screen: 'screen', add: 'plus-lighter' }[this._bm];
    if (this._bm === 'erase') { this._issue('W_SVG', 'blendMode', 'erase cannot be exported to SVG; the shape is skipped', 'Use clip() to cut shapes.'); return; }
    if (this._clip && !this._inClip) el = '<g clip-path="url(#' + this._clip.id + ')"' + (mix ? ' style="mix-blend-mode:' + mix + '"' : '') + '>' + el + '</g>';
    else if (mix) el = el.replace(/^<(\w+)/, '<$1 style="mix-blend-mode:' + mix + '"');
    S.els.push(el);
  }
  _svgGrad(g) {
    const S = this._svg; let id = S.grads.get(g);
    if (id) return id;
    S.grads.set(g, id = 'g' + ++_svgId);
    const [a, b, c, d] = g.geo.map(_n), tag = g.kind + 'Gradient';
    S.defs.push('<' + tag + ' id="' + id + '" gradientUnits="userSpaceOnUse" ' + (g.kind === 'linear' ? 'x1="' + a + '" y1="' + b + '" x2="' + c + '" y2="' + d + '"' : 'cx="' + a + '" cy="' + b + '" r="' + c + '"') + '>' +
      g.stops.map(([t, q]) => '<stop offset="' + _n(t) + '" stop-color="' + _hex(q.slice(0, 3)) + '"' + (q[3] < 1 ? ' stop-opacity="' + _n(q[3]) + '"' : '') + '/>').join('') + '</' + tag + '>');
    return id;
  }
  _svgImage(src, x, y, w, h, sx, sy, sw, sh) {
    const t = this._tint, tail = (t[3] < 1 ? ' opacity="' + _n(t[3]) + '"' : '') + this._svgTx(), at = ' x="' + _n(x) + '" y="' + _n(y) + '" width="' + _n(w) + '" height="' + _n(h) + '" preserveAspectRatio="none"';
    const colored = t[0] < 1 || t[1] < 1 || t[2] < 1, pg = src.owner;
    if (pg && pg._svg && !colored) { // buffers are included as vectors
      const S = this._svg; S.from = S.from || new Map(); // buffer definitions are copied once
      for (const d of pg._svg.defs) if (!S.from.has(d)) { S.from.set(d, 1); S.defs.push(d); }
      const inner = '<svg' + at + ' viewBox="' + [sx, sy, sw, sh].map(_n).join(' ') + '">' + pg._svg.els.join('') + '</svg>';
      this._svgPut(tail ? '<g' + tail + '>' + inner + '</g>' : inner);
      return;
    }
    if (typeof document === 'undefined') { this._approx.add('svg-image'); this._issue('W_SVG', 'image', 'images are not included in SVG without a browser', 'Run it through the CLI (svg) with Playwright installed.'); return; }
    const [pw, ph] = _elementSize(src.el), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(pw * sw / src.w)); c.height = Math.max(1, Math.round(ph * sh / src.h));
    const k = c.getContext('2d'); k.drawImage(src.el, -pw * sx / src.w, -ph * sy / src.h);
    if (colored) { k.globalCompositeOperation = 'multiply'; k.fillStyle = _hex(t.slice(0, 3)); k.fillRect(0, 0, c.width, c.height); k.globalCompositeOperation = 'destination-in'; k.drawImage(src.el, -pw * sx / src.w, -ph * sy / src.h); }
    let url; try { url = c.toDataURL(); } catch { this._issue('W_SVG', 'image', 'images from other domains cannot be embedded', 'Serve the image from the same domain or with a CORS header.'); return; }
    this._svgPut('<image href="' + url + '"' + at + tail + '/>');
  }
  toSVG() {
    const S = this._svg;
    if (!S) throw new GrafikaError('E_SVG_OFF', this._mode === '3d' ? 'SVG is only for 2D mode' : 'SVG recording is not enabled', 'Create a 2D sketch with the option { svg: true }, or use the CLI: grafika-agent.mjs svg sketch.js.');
    const w = _n(this.width), h = _n(this.height);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + (S.defs.length ? '<defs>' + S.defs.join('') + '</defs>' : '') + '\n' + S.els.join('\n') + '\n</svg>\n';
  }
  // Records the sketch again from the start in the background; the visible canvas is not disturbed.
  async saveVideo(filename = 'grafika.webm', { seconds = 4, fps = 30, seed = 1, pixelDensity = 1, bitrate, onProgress } = {}) {
    if (this._manual || typeof document === 'undefined') { this._saved.push(filename); return null; }
    if (this._recording) { this._issue('E_VIDEO', 'saveVideo', 'the previous recording has not finished', 'Wait for it: await this.saveVideo(...).'); return null; }
    this._recording = true;
    try {
      const { blob, report } = await Grafika.video(this._handlers, { seconds, fps, seed, pixelDensity, bitrate, onProgress, params: this.params, global: false, backend: this._backend && this._backend.name === 'webgpu' ? 'webgpu' : 'webgl', pixels: false });
      report.sketch.remove();
      if (!blob) { this._issue('E_VIDEO', 'saveVideo', 'video failed: ' + (report.error ? report.error.message : 'no frames'), 'Sketches in global mode or using outside variables must be able to run again from setup().'); return null; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return report.video;
    } catch (e) { this._issue(e.code || 'E_VIDEO', 'saveVideo', e.message, e.hint || ''); return null; } finally { this._recording = false; }
  }
  saveSVG(filename = 'grafika.svg') {
    const text = this.toSVG();
    if (this._manual || typeof document === 'undefined') { this._saved.push(filename); return this; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return this;
  }

  keyIsDown(key) { return this._keys.has(String(key).toLowerCase()); }
  randomGaussian(mean = 0, sd = 1) { return mean + sd * Math.sqrt(-2 * Math.log(1 - this._rng())) * Math.cos(Math.PI * 2 * this._rng()); }
  shuffle(list) {
    if (!list || typeof list[Symbol.iterator] !== 'function') { this._badValue('shuffle', 'list', typeof list, 'an array'); return []; }
    const a = Array.from(list); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this._rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  loadImage(url) {
    if (/\.(hdr|exr)([?#]|$)/i.test(String(url))) throw new GrafikaError('E_IMAGE_LOAD', 'loadImage() cannot read .hdr/.exr', 'Use await loadHDR(url), then environment(hdr).');
    if (typeof Image === 'undefined') { // Node (null backend): a 100x100 stand-in image
      this._approx.add('loadImage');
      return { element: { width: 100, height: 100 }, ready: true, width: 100, height: 100 };
    }
    const img = { element: new Image(), ready: false, width: 0, height: 0 };
    img.element.crossOrigin = 'anonymous';
    // The inner promise resolves with a non-thenable value. Resolving it with
    // img (a thenable) would make the promise adopt itself and never settle.
    const loaded = new Promise((res, rej) => {
      img.element.onload = () => {
        img.ready = true;
        img.width = img.element.naturalWidth;
        img.height = img.element.naturalHeight;
        res();
      };
      img.element.onerror = () => {
        const err = new GrafikaError('E_IMAGE_LOAD', 'failed to load image "' + String(url).slice(0, 200) + '"',
          'Check the path (relative to the HTML page) and the CORS header for other domains, and do not open the page through file://.');
        this._issue(err.code, 'loadImage', err.message, err.hint, true);
        rej(err);
      };
    });
    // `await img` -> img. `then` is removed for a moment while img is handed to the resolver,
    // so the resolver does not treat img as a thenable again (endless recursion).
    const thenFn = (onOk, onErr) => loaded.then(() => {
      delete img.then;
      try { return onOk ? onOk(img) : img; } finally { img.then = thenFn; }
    }, onErr);
    img.then = thenFn;
    img.promise = loaded.then(() => ({ image: img })); // non-thenable, for Promise.all etc.
    img.promise.catch(() => {}); // the failure was already reported as an E_IMAGE_LOAD diagnostic
    img.element.src = url;
    return img;
  }
  loadTexture(url) { return this.loadImage(url); }

  // Accepts the result of loadImage() or a raw element (<img>, <canvas>, <video>, ImageBitmap).
  // sx, sy, sw, sh (optional): source crop, e.g. one cell of a sprite sheet.
  image(img, x, y, w, h, sx, sy, sw, sh) {
    const src = this._source('image', img);
    if (!src) return this;
    let { el } = src;
    const { w: iw, h: ih } = src;
    if (!iw || !ih) return this;
    if (sx === undefined) sx = 0;
    if (sy === undefined) sy = 0;
    if (sw === undefined) sw = iw - sx;
    if (sh === undefined) sh = ih - sy;
    if (w === undefined) w = sw;
    if (h === undefined) h = sh * (w / sw);
    const a = this._tx(x, y), b = this._tx(x + w, y), c = this._tx(x + w, y + h), d = this._tx(x, y + h);
    if (typeof document !== 'undefined') {
      const [pw, ph] = _elementSize(el), D = this._density;
      const rx = pw * sw / iw / (Math.hypot(b[0] - a[0], b[1] - a[1]) * D || 1), ry = ph * sh / ih / (Math.hypot(d[0] - a[0], d[1] - a[1]) * D || 1);
      const k = 2 ** Math.floor(Math.log2(Math.max(1, Math.min(rx, ry)))); // 2, 4, 8, ...
      if (k >= 2) el = _minified(el, pw, ph, k);
    }
    this._segs.push({ img: el, src: src.el, tri: _quadTri(a, b, c, d, sx / iw, sy / ih, (sx + sw) / iw, (sy + sh) / ih), tint: this._tint.slice(), bm: this._bm, cl: this._clip });
    if (this._svg) this._svgImage(src, x, y, w, h, sx, sy, sw, sh);
    return this;
  }

  // Normalize image sources: a Grafika buffer, the result of loadImage(), or a raw element.
  _source(api, img) {
    if (img instanceof Grafika) {
      if (!img._backend) return null;
      img._flush();
      img._users.add(this);
      return { el: img.canvas, w: img.width, h: img.height, owner: img }; // logical size, not pixels
    }
    if (img && typeof img === 'object' && !img.element && img.data && img.width > 0 && img.height > 0) return this._dataSource(api, img);
    const el = img && (img.element || img);
    if (!el || typeof el !== 'object' || (!img.element && !_elementSize(el)[0] && el.videoWidth === undefined && el.naturalWidth === undefined)) {
      this._issue('E_ARG', api, 'argument "img" is not an image: ' + (img && typeof img === 'object' ? 'empty object' : typeof img === 'function' ? 'function' : String(img).slice(0, 60)) + '; call ignored',
        'Pass the result of await loadImage(), createGraphics(), <canvas>, <video>, or ImageBitmap.');
      return null;
    }
    if (img.element && !img.ready) {
      this._issue('W_IMAGE_NOT_READY', api, 'image has not finished loading; skipped', 'Use await loadImage(url) in async setup().');
      return null;
    }
    const [w, h] = _elementSize(el);
    return { el, w, h };
  }

  // Texture from numbers (ImageData or { data, width, height }); data 0-255 holds 1, 3, or 4 values per pixel.
  _dataSource(api, img) {
    const { width: w, height: h } = img, k = img.data.length / (w * h);
    if (!(Number.isInteger(w) && Number.isInteger(h) && w * h <= 2 ** 28 && [1, 3, 4].includes(k))) { this._issue('E_ARG', api, 'texture data ' + w + 'x' + h + ' does not match the data length ' + img.data.length, 'The data length must be width * height * 1, 3, or 4.'); return null; }
    let el = _dataCanvas.get(img);
    if (!el || el.width !== w || el.height !== h) {
      if (typeof document === 'undefined') el = { width: w, height: h };
      else { el = document.createElement('canvas'); el.width = w; el.height = h; _paintData(img, el); }
      el.__gfxOf = img; _dataCanvas.set(img, el);
    }
    return { el, w, h };
  }

  // Tint for image(): tint(255, 128) = semi-transparent, tint('#ff8800') = colored.
  tint(...a) { this._tint = parseColorArgs(a); return this; }
  noTint() { this._tint = [1, 1, 1, 1]; return this; }

  /* ---- 3D textures: every change invalidates the stored look ---- */
  _dirty() { this._lkm = null; return this; }
  texture(img) {
    if (Array.isArray(img)) { // per-face textures: box() 6 images, cylinder() 3 images
      if (![3, 6].includes(img.length)) { this._issue('E_ARG', 'texture', 'per-face textures need 6 images (box) or 3 images (cylinder), got ' + img.length, 'box: [right, left, top, bottom, front, back]; cylinder: [side, top, bottom]. null = a face without texture.'); return this; }
      this._tex = { list: img.map(v => { const q = v ? this._source('texture', v) : null; return { el: q && q.el, owner: q && q.owner }; }) };
      return this._dirty();
    }
    const src = this._source('texture', img);
    if (!src || (this._tex && this._tex.el === src.el)) return this;
    this._tex = { el: src.el, owner: src.owner };
    return this._dirty();
  }
  noTexture() { this._tex = null; this._uvm = null; this._tw = null; this._tf = 'l'; this._proj = 'uv'; this._psize = 0; return this._dirty(); }
  textureRepeat(u, v = u, du = 0, dv = 0) { this._uvm = [u, 0, 0, v, du, dv]; return this._dirty(); }
  textureTransform(o) {
    const extra = Object.keys(o || {}).filter(k => !['repeat', 'offset', 'rotation', 'center'].includes(k)), M = o && !extra.length ? _uvMatrix(o) : null;
    if (!M) { this._issue('E_ARG', 'textureTransform', extra.length ? 'unknown option: ' + extra.join(', ') : 'the value must be a number or [u, v]', 'Example: textureTransform({ repeat: [2, 1], rotation: 0.5, center: 0.5 }).'); return this; }
    this._uvm = M; return this._dirty();
  }
  textureWrap(u, v = u) { this._tw = u[0] + v[0]; return this._dirty(); }
  textureFilter(mode) { this._tf = mode === 'nearest' ? 'n' : 'l'; return this._dirty(); }
  textureMapping(mode, { size = 0 } = {}) {
    if (!(size >= 0 && Number.isFinite(size))) return this._badValue('textureMapping', 'size', size, 'a number > 0 (width of one tile, px)');
    this._proj = mode; this._psize = size; return this._dirty();
  }
  normalMap(img, strength = 1) {
    const src = this._source('normalMap', img);
    if (src) { this._ntex = { el: src.el, owner: src.owner }; this._bump = Math.max(0, strength); }
    return this._dirty();
  }
  noNormalMap() { this._ntex = null; return this._dirty(); }
  // Material maps with the same names as three.js. Replaces the whole previous set.
  textureMaps(maps) {
    if (maps === null || maps === undefined) { this._tm = null; return this._dirty(); }
    if (typeof maps !== 'object' || Array.isArray(maps) || maps.width || maps.element) return this._badValue('textureMaps', 'maps', typeof maps, 'an object, e.g. { roughnessMap: img }, or null');
    const slots = {}, num = {}, all = [...Object.keys(MAP_NAMES), ...Object.keys(MAP_NUMS)];
    for (const [k, v] of Object.entries(maps)) {
      if (v === undefined || v === null) continue;
      if (MAP_NUMS[k]) { if (Number.isFinite(v)) num[MAP_NUMS[k]] = v; else this._badValue('textureMaps', k, v, 'a number'); continue; }
      const s = MAP_NAMES[k];
      if (!s) { const near = all.find(n => n.toLowerCase() === k.toLowerCase()) || all.find(n => n.toLowerCase().startsWith(k.toLowerCase())); this._issue('E_ARG', 'textureMaps', 'map "' + k.slice(0, 40) + '" is unknown', near ? 'Did you mean ' + near + '?' : 'Available: ' + all.join(', ') + '.'); continue; }
      if (k === 'gradientMap' && typeof v === 'number') { // number of brightness steps
        if (!(Number.isInteger(v) && v >= 2 && v <= 16)) { this._badValue('textureMaps', k, v, 'an integer 2..16, or a gradient image'); continue; }
        const d = GRADS[v] || (GRADS[v] = { width: v, height: 1, data: Uint8Array.from({ length: v }, (_, i) => Math.round(255 * (i + 1) / v)) }); slots.toon = { ...this._dataSource(k, d), samp: 'ccN' }; continue;
      }
      const o = v && typeof v === 'object' && !(v instanceof Grafika) && v.image ? v : { image: v }, extra = Object.keys(o).filter(q => !['image', 'channel', 'repeat', 'offset', 'rotation', 'center', 'wrap', 'filter'].includes(q));
      const q = this._source('textureMaps', o.image); if (!q) continue;
      if (extra.length && o === v) this._issue('E_ARG', 'textureMaps', k + ': unknown option: ' + extra.join(', '), 'Available: image, channel, repeat, offset, rotation, center, wrap, filter.');
      const e = { el: q.el, owner: q.owner };
      if (['repeat', 'offset', 'rotation', 'center'].some(n => o[n] !== undefined)) { e.uv = _uvMatrix(o); if (!e.uv) { this._badValue('textureMaps', k, 'transform', 'a number or [u, v]'); e.uv = _UVID; } e.samp = 'rrl'; }
      if (o.channel !== undefined) { if (o.channel === 0 || o.channel === 1) e.ch = o.channel; else this._badValue('textureMaps', k + '.channel', o.channel, '0 (uvs) or 1 (uvs2)'); }
      if (o.wrap !== undefined || o.filter !== undefined) {
        const w = [].concat(o.wrap ?? 'repeat'), okW = w.every(n => ['repeat', 'clamp', 'mirror'].includes(n)), f = o.filter ?? 'linear';
        if (!okW || !['linear', 'nearest'].includes(f)) this._badValue('textureMaps', k, JSON.stringify([o.wrap, o.filter]), 'wrap: repeat|clamp|mirror, filter: linear|nearest');
        else e.samp = w[0][0] + (w[1] || w[0])[0] + f[0];
      }
      if (s === 'toon') e.samp = 'ccN'; if (s === 'matcap') e.samp = 'ccl';
      slots[s] = e;
    }
    this._tm = { slots, num }; return this._dirty();
  }
  // Combine the current texture state with the model material (mat) into one Look.
  _texLook(mat, face) {
    const M = this._lkm || (this._lkm = new Map()), key = face || mat || this; let L = M.get(key); if (L) return L;
    const slots = {}, uv = this._uvm || _UVID, tiled = this._uvm || this._proj !== 'uv', samp = (this._tw || (tiled ? 'rr' : 'cc')) + this._tf;
    const put = (s, q) => { slots[s] = { el: q.el, owner: q.owner, uv: q.uv || uv, ch: q.ch || 0, samp: q.samp || samp }; };
    const num = mat ? { ...mat.num } : {};
    if (mat) for (const s in mat.slots) { const q = mat.slots[s]; slots[s] = { ...q, uv: this._uvm || q.uv, samp: this._tw || this._tf !== 'l' ? (this._tw || q.samp.slice(0, 2)) + this._tf : q.samp }; }
    if (this._tm) { for (const s in this._tm.slots) put(s, this._tm.slots[s]); Object.assign(num, this._tm.num); }
    const t = face || this._tex; if (t && t.el) put('color', t); else if (t && t.list && t.list[0].el) put('color', t.list[0]);
    if (this._ntex) { put('normal', this._ntex); num.nrm = this._bump; } else if (mat && slots.normal && this._tm && this._tm.num.nrm !== undefined) num.nrm = this._tm.num.nrm;
    if (this._refr) Object.assign(num, this._refr);
    for (const s in slots) if (slots[s].owner) slots[s].owner._users.add(this);
    const plain = !Object.keys(slots).length && !Object.keys(num).length && this._proj === 'uv' && uv === _UVID;
    M.set(key, L = plain ? _LOOK0 : new Look(slots, num, this._proj, this._psize, uv));
    return L;
  }
  emissive(...a) { this._emis = parseColorArgs(a).slice(0, 3); return this; }
  castShadow(on = true) { this._cast = !!on; return this; }
  shadows({ softness = 1, strength = 1, size = 2048, point = false } = {}) {
    if (!(softness >= 0 && softness <= 8 && strength >= 0 && strength <= 1)) return this._badValue('shadows', 'softness/strength', softness + '/' + strength, 'softness 0..8 and strength 0..1');
    this._lights.shadow = { softness, strength, point: !!point, size: this._limit('shadows', 'size', size, 256, 8192) };
    return this;
  }

  /* ------------------------- 3D material & atmosphere ------------------------- */

  // Realistic material (PBR). material(null) returns to the default material.
  material(m) {
    if (m === null) { this._pbr = null; this._refr = null; return this._dirty(); }
    const { roughness = 0.5, metalness = 0, refraction = 0, ior = 1.5, ...lain } = m && typeof m === 'object' ? m : { x: 1 };
    const extra = Object.keys(lain);
    if (extra.length || !(roughness >= 0 && roughness <= 1 && metalness >= 0 && metalness <= 1 && refraction >= 0 && refraction <= 1 && ior >= 1 && ior <= 4)) {
      this._issue('E_ARG', 'material', extra.length ? 'unknown option: ' + extra.join(', ') : 'roughness, metalness, and refraction must be 0..1, ior 1..4; got ' + [roughness, metalness, refraction, ior].join(', '),
        'Example: material({ roughness: 0.3, metalness: 1 }). Color comes from fill(), images from texture()/textureMaps().');
      return this;
    }
    this._pbr = [roughness, metalness];
    const old = this._refr; this._refr = refraction > 0 ? { refr: refraction, ior } : null;
    return old || this._refr ? this._dirty() : this;
  }
  environment(src, { background = true, intensity = 1, rotation = 0 } = {}) {
    let s;
    if (!Number.isFinite(rotation)) { this._badValue('environment', 'rotation', rotation, 'radian'); rotation = 0; }
    if (Array.isArray(src)) { // cube map
      const L = src.length === 6 ? src.map(v => this._source('environment', v)) : [];
      if (L.length !== 6 || L.some(q => !q)) { if (L.length !== 6) this._issue('E_ARG', 'environment', 'a cube map needs 6 images, got ' + src.length, 'Order: [px, nx, py, ny, pz, nz], as in three.js CubeTextureLoader.'); return this; }
      if (typeof document === 'undefined') { this._approx.add('environment'); src = L[0].el; s = L[0]; }
      else {
        const els = L.map(q => q.el), ver = els.map(_elementVersion).join(); let C = _cubeCache.get(els[0]);
        if (!C || C.ver !== ver || C.els.some((e, i) => e !== els[i])) {
          try { C = { els, ver, el: _cubeToPano(els) }; } catch (e) { this._issue('E_IMAGE_LOAD', 'environment', 'the cube images could not be read: ' + e.message, 'Images from other domains need a CORS header.'); return this; }
          _cubeCache.set(els[0], C);
        }
        s = { el: C.el };
      }
    } else
    if (src instanceof HDRImage) s = { el: src.element, hdr: src._levels ? src : null, isHDR: true, name: 'HDR ' + src.width + 'x' + src.height };
    else if (typeof src === 'string') {
      const now = new Map([['siang', 'day'], ['senja', 'sunset'], ['malam', 'night']]).get(src); // names used before 1.0
      if (now) { this._issue('W_RENAMED', 'environment', 'environment "' + src + '" is now called "' + now + '"', 'Use environment("' + now + '").'); src = now; }
      if (!Object.prototype.hasOwnProperty.call(ENV_PRESETS, src)) {
        this._issue('E_ARG', 'environment', 'environment "' + src.slice(0, 40) + '" is unknown', (/\.(hdr|exr)$/i.test(src) ? 'Load it first in async setup(): this.env = await this.loadHDR(url). ' : '') + 'Built in: ' + Object.keys(ENV_PRESETS).join(', ') + '; or a 2:1 panorama from await loadImage(url) / loadHDR(url).');
        return this;
      }
      s = { el: _envPreset(src), name: src };
    } else if (!(s = this._source('environment', src))) return this;
    if (s.owner) s.owner._users.add(this);
    this._env = { src: s, background, intensity, rot: -rotation / (2 * Math.PI) };
    return this;
  }
  noEnvironment() { this._env = null; return this; }
  hemisphereLight(sky, ground = 0) {
    const a = parseColorArgs([sky]), b = parseColorArgs([ground]), L = this._lights;
    for (let i = 0; i < 3; i++) { L.sky[i] += a[i]; L.ground[i] += b[i]; }
    L.on = true;
    return this;
  }
  fog(color, near, far) {
    if (!(near >= 0 && far > near)) return this._badValue('fog', 'near, far', near + ', ' + far, '0 <= near < far');
    this._fog = { color: parseColorArgs([color]), near, far };
    return this;
  }
  noFog() { this._fog = null; return this; }
  toneMapping(mode, exposure = 1) { this._tone = mode === 'none' ? null : { exposure, mode }; return this; }
  wireframe(on = true) { this._wire = !!on; return this; }
  tag(label) { this._tag = label === undefined || label === null ? null : String(label).slice(0, 80); return this; }

  /* ------------------------- 3D lines, text, sprites ------------------------- */

  line3D(x1, y1, z1, x2, y2, z2) { return this.path3D([[x1, y1, z1], [x2, y2, z2]]); }
  path3D(points, close = false) {
    if (!Array.isArray(points) || points.length < 2 || !points.every(p => Array.isArray(p) && p.length >= 3 && p.slice(0, 3).every(Number.isFinite))) {
      this._issue('E_ARG', 'path3D', 'points must be an array of at least 2 points [x, y, z]', 'Example: path3D([[0,0,0], [50,80,0], [100,0,0]]).');
      return this;
    }
    if (!this._doStroke) return this;
    const m = this._m3, q = points.map(([x, y, z]) => [m[0]*x+m[4]*y+m[8]*z+m[12], m[1]*x+m[5]*y+m[9]*z+m[13], m[2]*x+m[6]*y+m[10]*z+m[14]]);
    if (close && q.length > 2) q.push(q[0]);
    const pts = new Float32Array((q.length - 1) * 6);
    for (let i = 0; i + 1 < q.length; i++) { pts.set(q[i], i * 6); pts.set(q[i + 1], i * 6 + 3); }
    this._cmds3.push({ line: true, pts, color: this._stroke.slice(), width: this._sw * this._density, bm: this._bm, tag: this._tag });
    return this;
  }
  // A plane unaffected by lights; billboard = always faces the camera.
  _flatPlane(src, x, y, z, w, h, ox, oy, billboard, color) {
    const geom = this._cachedGeom('plane', planeGeometry);
    const c = { geom, model: null, color, lk: src ? new Look({ color: { el: src.element, uv: _UVID, ch: 0, samp: 'ccl' } }) : _LOOK0, emis: _BLACK, cast: false, flat: true, pbr: null, shin: 1, spec: 0, bm: this._bm, tag: this._tag };
    if (src && src.owner) src.owner._users.add(this);
    if (billboard) {
      const m = this._m3, s = Math.cbrt(Math.abs(m[0]*(m[5]*m[10]-m[6]*m[9]) - m[4]*(m[1]*m[10]-m[2]*m[9]) + m[8]*(m[1]*m[6]-m[2]*m[5]))) || 1;
      c.bill = { p: [m[0]*x+m[4]*y+m[8]*z+m[12], m[1]*x+m[5]*y+m[9]*z+m[13], m[2]*x+m[6]*y+m[10]*z+m[14]], w: w * s, h: h * s, ox: ox * s, oy: oy * s };
      c.model = M4.translation(...c.bill.p);
    } else c.model = M4.mul(this._m3, M4.mul(M4.translation(x + ox, y + oy, z), M4.scaling(w, h, 1)));
    this._cmds3.push(c);
    return this;
  }
  sprite(img, x, y, z, w, h) {
    const s = this._source('sprite', img);
    if (!s || !s.w) return this;
    if (w === undefined) w = s.w;
    if (h === undefined) h = w * s.h / s.w;
    return this._flatPlane({ element: s.el, ready: true, owner: s.owner }, x, y, z, w, h, 0, 0, true, this._tint.slice());
  }
  text3D(str, x, y, z = 0, { billboard = false } = {}) {
    str = String(str ?? '');
    if (!str || !this._doFill) return this;
    const lines = str.split('\n'), lead = this._txtLeading || this._txtSize * 1.25, fm = this._fontMetrics(), H = lead * (lines.length - 1) + fm.asc + fm.desc;
    const top = { top: 0, center: H / 2, bottom: H, baseline: fm.asc }[this._txtAlignV];
    const k = Math.min(Math.max(1, 96 / this._txtSize), 1024 / this._txtSize, 8); // raster ~96 px high, enough for close views
    lines.forEach((t, i) => {
      if (!t) return;
      const base = top - fm.asc - i * lead, w = this.textWidth(t), left = this._txtAlignH === 'center' ? -w / 2 : this._txtAlignH === 'right' ? -w : 0;
      const r = _rasterizeText(t, this._fontCSS(this._txtSize * k), this._txtSize * k);
      if (!r) { this._approx.add('text'); this._flatPlane(null, x, y, z, w, fm.asc + fm.desc, left + w / 2, base + (fm.asc - fm.desc) / 2, billboard, this._fill.slice()); return; }
      const rw = r.canvas.width / k, rh = r.canvas.height / k;
      this._flatPlane({ element: r.canvas, ready: true }, x, y, z, rw, rh, left - r.originX / k + rw / 2, base + r.originY / k - rh / 2, billboard, this._fill.slice());
    });
    return this;
  }

  /* ------------------------- More primitives ------------------------- */

  ellipsoid(rx = 25, ry = rx, rz = rx, detail = 24) { this.push(); this.scale(rx, ry, rz); this.sphere(1, detail); this.pop(); return this; }
  capsule(r = 20, h = 60, detail = 24) {
    detail = this._limit('capsule', 'detail', detail, 3, 512);
    const n = Math.max(3, detail >> 2), prof = [], s = Math.max(0, h / 2 - r);
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI / 2; prof.push([Math.cos(a) * r, Math.sin(a) * r - s]); }
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; prof.push([Math.cos(a) * r, Math.sin(a) * r + s]); }
    this._mesh(this._cachedGeom('caps' + [r, h, detail], () => _makeMesh(_latheData(prof, detail)).geom), M4.clone(this._m3));
    return this;
  }
  disc(r = 25, inner = 0, detail = 48) {
    detail = this._limit('disc', 'detail', detail, 3, 512);
    if (!(inner >= 0 && inner < r)) return this._badValue('disc', 'inner', inner, '0 <= inner < r');
    this._mesh(this._cachedGeom('disc' + [r, inner, detail], () => {
      const P = [], N = [], U = [], I = [];
      for (let i = 0; i <= detail; i++) { const a = i / detail * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (const q of [inner, r]) { P.push(c * q, s * q, 0); N.push(0, 0, 1); U.push(0.5 + c * q / r / 2, 0.5 - s * q / r / 2); } if (i < detail) { const k = i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
      return flatGeometry(P, N, U, I);
    }), M4.clone(this._m3));
    return this;
  }
  polyhedron(faces = 20, r = 25) {
    if (![4, 8, 12, 20].includes(faces)) return this._badValue('polyhedron', 'faces', faces, 'one of 4, 8, 12, 20');
    this._mesh(this._cachedGeom('poly' + faces, () => _polyhedron(faces)), M4.mul(this._m3, M4.scaling(r, r, r)));
    return this;
  }
  torusKnot(r = 40, tube = 10, p = 2, q = 3, detail = 128) {
    detail = this._limit('torusKnot', 'detail', detail, 16, 1024);
    p = this._limit('torusKnot', 'p', p, 1, 32); q = this._limit('torusKnot', 'q', q, 1, 32);
    this._mesh(this._cachedGeom('knot' + [r, tube, p, q, detail], () => {
      const pts = Array.from({ length: detail }, (_, i) => { const u = i / detail * Math.PI * 2 * p, c = Math.cos(q / p * u); return [r * (2 + c) * 0.5 * Math.cos(u), r * (2 + c) * 0.5 * Math.sin(u), r * Math.sin(q / p * u) * 0.5]; });
      return _makeMesh(_tubeData(pts, tube, 16, true)).geom;
    }), M4.clone(this._m3));
    return this;
  }
  _points(api, pts, dim, min) {
    if (!Array.isArray(pts) || pts.length < min || pts.length > 1e5 || !pts.every(p => Array.isArray(p) && p.length >= dim && p.slice(0, dim).every(Number.isFinite))) {
      throw new GrafikaError('E_MESH', 'points must be an array of at least ' + min + ' points [' + ['x', 'y', 'z'].slice(0, dim).join(', ') + ']', API.get(api).signature);
    }
    return pts;
  }
  extrude(shape, depth) {
    const rings = Array.isArray(shape) && Array.isArray(shape[0]) && Array.isArray(shape[0][0]) ? shape : [shape];
    rings.forEach(r => this._points('extrude', r, 2, 3));
    return _makeMesh(_extrudeData(rings, depth));
  }
  _meshSize(api, n) {
    if (n > 2e6) throw new GrafikaError('E_MESH', 'the result is too large: about ' + Math.round(n / 1e6) + ' million vertices (at most 2 million)', 'Use fewer points or less detail.');
  }
  lathe(profile, detail = 48) { this._meshSize('lathe', (profile?.length || 0) * Math.min(detail, 512)); return _makeMesh(_latheData(this._points('lathe', profile, 2, 2), this._limit('lathe', 'detail', detail, 3, 512))); }
  tube(points, r, detail = 12, close = false) { this._meshSize('tube', (points?.length || 0) * Math.min(detail, 128)); return _makeMesh(_tubeData(this._points('tube', points, 3, 2), r, this._limit('tube', 'detail', detail, 3, 128), close)); }

  /* ------------------------- Picking objects ------------------------- */

  worldToScreen(x, y, z) {
    const c = this._computeCamera(), m = M4.mul(c.proj, c.view), w = m[3]*x + m[7]*y + m[11]*z + m[15];
    return [((m[0]*x + m[4]*y + m[8]*z + m[12]) / w + 1) / 2 * this.width, (1 - (m[1]*x + m[5]*y + m[9]*z + m[13]) / w) / 2 * this.height, w];
  }
  // Frontmost object at screen point (x, y) in the last frame: { index, tag, point, distance } or null.
  pick(x, y) {
    const cam = this._pickCam; if (!cam || !this._pickCmds) return null;
    const inv = M4.invert(M4.mul(cam.proj, cam.view)), nx = x / this.width * 2 - 1, ny = 1 - y / this.height * 2;
    const un = (z) => { const w = inv[3]*nx + inv[7]*ny + inv[11]*z + inv[15]; return [0, 1, 2].map(i => (inv[i]*nx + inv[4+i]*ny + inv[8+i]*z + inv[12+i]) / w); };
    const o = un(-1), e = un(1); let best = null, bt = 1;
    this._pickCmds.forEach((c, index) => {
      if (c.line) return;
      const I = M4.invert(c.model), lo = (p, w) => [0, 1, 2].map(i => I[i]*p[0] + I[4+i]*p[1] + I[8+i]*p[2] + I[12+i]*w), a = lo(o, 1), b = lo(e, 1), d = [b[0]-a[0], b[1]-a[1], b[2]-a[2]];
      const B = _bounds(c.geom); let t0 = 0, t1 = bt;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-12) { if (a[i] < B[i] - 1e-6 || a[i] > B[i+3] + 1e-6) return; continue; }
        let u = (B[i] - a[i]) / d[i], v = (B[i+3] - a[i]) / d[i]; if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u - 1e-6); t1 = Math.min(t1, v + 1e-6); if (t0 > t1) return;
      }
      const P = c.geom.positions, X = c.geom.indices;
      for (let k = 0; k < X.length; k += 3) {
        const A = X[k]*3, Q = X[k+1]*3, C = X[k+2]*3, ux = P[Q]-P[A], uy = P[Q+1]-P[A+1], uz = P[Q+2]-P[A+2], vx = P[C]-P[A], vy = P[C+1]-P[A+1], vz = P[C+2]-P[A+2];
        const px = d[1]*vz - d[2]*vy, py = d[2]*vx - d[0]*vz, pz = d[0]*vy - d[1]*vx, det = ux*px + uy*py + uz*pz; if (Math.abs(det) < 1e-14) continue;
        const sx = a[0]-P[A], sy = a[1]-P[A+1], sz = a[2]-P[A+2], u = (sx*px + sy*py + sz*pz) / det; if (u < 0 || u > 1) continue;
        const qx = sy*uz - sz*uy, qy = sz*ux - sx*uz, qz = sx*uy - sy*ux, v = (d[0]*qx + d[1]*qy + d[2]*qz) / det; if (v < 0 || u + v > 1) continue;
        const t = (vx*qx + vy*qy + vz*qz) / det; if (t < 0 || t >= bt) continue;
        bt = t; const G = c.geom.uvs, i0 = X[k] * 2, i1 = X[k+1] * 2, i2 = X[k+2] * 2; best = { index, tag: c.tag, uv: [0, 1].map(q => +(G[i0+q] * (1 - u - v) + G[i1+q] * u + G[i2+q] * v).toFixed(5)) };
      }
    });
    if (!best) return null;
    best.point = [0, 1, 2].map(i => _r1(o[i] + (e[i] - o[i]) * bt));
    best.distance = _r1(Math.hypot(...best.point.map((v, i) => v - cam.eye[i])));
    return best;
  }

  createMesh(data, opts = {}) { return _makeMesh(data, opts.size); }
  async loadModel(url, opts = {}) {
    if (this._opts.backend === 'null') { // no network/DOM: a stand-in box
      this._approx.add('loadModel');
      const g = boxGeometry(), s = opts.size || 100;
      const m = _makeMesh({ positions: g.positions.map(v => v * s), normals: g.normals, uvs: g.uvs, indices: g.indices });
      m._stub = true;
      return m;
    }
    let buf;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      buf = await r.arrayBuffer();
      if (buf.byteLength > 512e6) throw new Error('file is too large');
    } catch (e) {
      throw new GrafikaError('E_MODEL_LOAD', 'failed to load model "' + String(url).slice(0, 200) + '": ' + e.message, 'Check the path and do not open the page through file://.');
    }
    const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
    if (String.fromCharCode(...head) === 'glTF' || /\.gltf([?#]|$)/i.test(url)) return _loadGLTF(buf, url, opts.size);
    return _makeMesh(_parseOBJ(new TextDecoder().decode(buf)), opts.size);
  }
  mesh(m, pose) {
    if (!(m instanceof Mesh)) {
      const p = m && typeof m.then === 'function';
      this._issue('E_ARG', 'mesh', p ? 'model has not finished loading' : 'argument "m" is not a mesh: ' + (m && typeof m === 'object' ? 'a plain object' : String(m)), p ? 'Use await loadModel(url) in async setup().' : 'Create it with createMesh({...}) or await loadModel(url).');
      return this;
    }
    const parts = pose ? this._pose(m, pose) : m.parts;
    for (const p of parts) this._mesh(p.geom, p.matrix ? M4.mul(this._m3, p.matrix) : M4.clone(this._m3), p.mat);
    return this;
  }
  _pose(m, o) {
    if (m._stub) return m.parts; // Node: stand-in model, clips are unknown
    const names = m.clips.map(c => c.name);
    const norm = (q) => {
      const i = q.clip === undefined ? (names.length && q !== o ? 0 : q.time !== undefined && names.length ? 0 : -1) : typeof q.clip === 'number' ? q.clip : names.indexOf(q.clip);
      if (q.clip !== undefined && !m.clips[i]) {
        this._issue('E_ARG', 'mesh', 'clip "' + String(q.clip).slice(0, 60) + '" does not exist; the model is drawn at rest', names.length ? 'Available clips: ' + names.slice(0, 20).join(', ') + '.' : 'This model has no animations.');
        return { clip: -1, time: 0 };
      }
      const t = q.time === undefined ? this._time / 1000 : q.time;
      if (!Number.isFinite(t)) { this._badValue('mesh', 'time', t, 'seconds (a number)'); return { clip: -1, time: 0 }; }
      return { clip: i, time: t, loop: q.loop !== false };
    };
    if (!m._rig) { norm(o); if (o.morph) this._issue('E_ARG', 'mesh', 'this model has no morph targets', 'Remove the morph option.'); return m.parts; }
    const a = norm(o);
    if (o.blend && typeof o.blend === 'object') { const k = +o.blend.amount; a.blend = { ...norm(o.blend), amount: Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0.5 }; if (a.blend.clip < 0) delete a.blend; }
    if (o.morph) { if (Array.isArray(o.morph) && o.morph.every(Number.isFinite)) a.morph = o.morph.slice(0, 256); else this._badValue('mesh', 'morph', typeof o.morph, 'an array of numbers, one per morph target'); }
    // Pose containers are reused between frames; the ones this frame's commands still need are untouched.
    const key = JSON.stringify(a), pool = m._pool || (m._pool = []);
    let p = pool.find(q => q.owner === this && q.list === this._cmds3 && q.key === key);
    if (p) return p.parts;
    p = pool.find(q => q.owner._removed || (q.owner === this && q.list !== this._cmds3));
    if (!p) pool.push(p = { geoms: new Map() });
    p.owner = this; p.list = this._cmds3; p.key = key;
    p.parts = m._rig.parts(a, (prim) => { let g = p.geoms.get(prim); if (!g) p.geoms.set(prim, g = Rig.wadah(prim)); return g; });
    return p.parts;
  }

  /* ------------------------------- 2D text ------------------------------- */

  textSize(s) {
    if (s === undefined) return this._txtSize;
    this._txtSize = s; return this;
  }
  async loadHDR(url, { size = 2048 } = {}) {
    if (![512, 1024, 2048, 4096].includes(size)) { this._badValue('loadHDR', 'size', size, '512, 1024, 2048, or 4096'); size = 2048; }
    if (this._opts.backend === 'null' || typeof fetch === 'undefined') { this._approx.add('loadHDR'); return new HDRImage(size, size / 2, null, null); }
    let buf; try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); buf = await r.arrayBuffer(); }
    catch (e) { _hdrBad('failed to load "' + String(url).slice(0, 200) + '": ' + e.message, 'Check the path. Do not open the page through file://.'); }
    let img; try { img = await _makeHDR(buf, size); } catch (e) { if (e instanceof GrafikaError) throw e; _hdrBad('"' + String(url).slice(0, 200) + '" is broken: ' + e.message); }
    if (Math.abs(img.width / img.height - 2) > 0.05) this._issue('W_HDR_RATIO', 'loadHDR', 'image ' + img.width + 'x' + img.height + ' is not a 2:1 panorama; it will look stretched', 'Use an equirectangular panorama, e.g. from Poly Haven.');
    return img;
  }
  async loadFont(url) {
    const family = 'gfx-font-' + ++_fontId;
    if (typeof FontFace === 'undefined') { this._approx.add('loadFont'); const f = new Font(family, null); f._stub = true; return f; }
    let buf, o = null;
    try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); buf = await r.arrayBuffer(); const ff = new FontFace(family, buf); await ff.load(); document.fonts.add(ff); }
    catch (e) { throw new GrafikaError('E_FONT_LOAD', 'failed to load font "' + String(url).slice(0, 200) + '": ' + e.message, 'Check the path; formats: .ttf, .otf, .woff, .woff2. Do not open the page through file://.'); }
    try { o = new Outline(await _unwoff(buf)); } catch { /* .otf (CFF) and .woff2: can write text, no outlines */ }
    return new Font(family, o);
  }
  // Text outlines as contours of segments in sketch coordinates; null when the font does not support it.
  _textContours(str, x, y) {
    const F = this._font, o = F && F._o; if (!o || this._txtStyle !== 'normal') return null;
    const k = this._txtSize / o.upm, ld = this._txtLeading || this._txtSize * 1.25, lines = String(str).split('\n'), fm = this._fontMetrics(), H = ld * (lines.length - 1) + fm.asc + fm.desc, out = [];
    const y0 = y + ({ top: fm.asc, center: fm.asc - H / 2, bottom: fm.asc - H, baseline: 0 })[this._txtAlignV];
    lines.forEach((line, i) => {
      const W = this.textWidth(line), x0 = x - (this._txtAlignH === 'center' ? W / 2 : this._txtAlignH === 'right' ? W : 0); let done = '';
      for (const ch of line) { // positions come from the browser, so kerning is included
        done += ch; const gx = x0 + this.textWidth(done) - this.textWidth(ch), gy = y0 + i * ld;
        let g = []; try { g = o.glyph(o.id(ch.codePointAt(0))); } catch { /* broken glyphs are skipped */ }
        for (const c of g) out.push(o.segments(c).map(s => s.map((v, j) => j % 2 ? gy - v * k : gx + v * k)));
      }
    });
    return out;
  }
  textPoints(str, x, y, step = 6) {
    if (!(step > 0)) { this._badValue('textPoints', 'step', step, '> 0'); return []; }
    let C = this._textContours(str, x, y);
    if (!C) {
      if (!this._font || !this._font._stub) { this._issue('E_FONT', 'textPoints', this._font ? (this._txtStyle !== 'normal' ? 'outlines only work with textStyle("normal")' : 'this font has no TrueType outlines') : 'textPoints() needs a font from loadFont()', 'In setup(): this.f = await this.loadFont("font.ttf"); then textFont(this.f). Formats: .ttf or .woff.'); return []; }
      const w = this.textWidth(String(str)), h = this._txtSize * 0.7; this._approx.add('textPoints'); C = [[[x, y], [x + w, y], [x + w, y - h], [x, y - h], [x, y]]]; // Node: a stand-in box
    }
    const out = [];
    C.forEach((c, contour) => {
      const P = [c[0]]; for (let i = 1; i < c.length; i++) { const s = c[i], a = P[P.length - 1]; if (s.length === 2) P.push(s); else for (let t = 1; t <= 12; t++) { const u = t / 12, v = 1 - u; P.push([v*v*a[0] + 2*v*u*s[0] + u*u*s[2], v*v*a[1] + 2*v*u*s[1] + u*u*s[3]]); } }
      let total = 0; for (let i = 1; i < P.length; i++) total += Math.hypot(P[i][0] - P[i-1][0], P[i][1] - P[i-1][1]);
      const n = Math.max(3, Math.round(total / step)); if (out.length + n > 200000) { this._issue('W_LIMIT', 'textPoints', 'limited to 200,000 points', 'Increase step.'); return; }
      let i = 1, at = 0;
      for (let q = 0; q < n; q++) { // even spacing along the contour
        const want = total * q / n; let l = Math.hypot(P[i][0] - P[i-1][0], P[i][1] - P[i-1][1]);
        while (at + l < want && i < P.length - 1) { at += l; i++; l = Math.hypot(P[i][0] - P[i-1][0], P[i][1] - P[i-1][1]); }
        const u = l ? (want - at) / l : 0, [ax, ay] = P[i-1], [bx, by] = P[i];
        out.push({ x: ax + (bx - ax) * u, y: ay + (by - ay) * u, angle: Math.atan2(by - ay, bx - ax), contour });
      }
    });
    return out;
  }
  textFont(f) {
    if (f === undefined) return this._txtFont;
    this._txtFont = f instanceof Font ? f.family : f; this._font = f instanceof Font ? f : null; return this;
  }
  textStyle(st) {
    if (st === undefined) return this._txtStyle;
    st = String(st).toLowerCase();
    if (st === 'normal' || st === 'bold' || st === 'italic' || st === 'bolditalic') this._txtStyle = st;
    return this;
  }
  textLeading(l) {
    if (l === undefined) return this._txtLeading || this._txtSize * 1.25;
    this._txtLeading = l; return this;
  }
  textAlign(h, v) {
    if (h === 'left' || h === 'center' || h === 'right') this._txtAlignH = h;
    if (v === 'top' || v === 'center' || v === 'bottom' || v === 'baseline') this._txtAlignV = v;
    return this;
  }

  // Font families containing spaces are quoted automatically.
  _fontCSS(sizePx) {
    const st = this._txtStyle === 'normal' ? ''
             : this._txtStyle === 'bolditalic' ? 'italic bold ' : this._txtStyle + ' ';
    const fam = /[ ]/.test(this._txtFont) && !/['"]/.test(this._txtFont)
      ? '"' + this._txtFont + '"' : this._txtFont;
    return st + sizePx + 'px ' + fam;
  }

  // Font metrics (logical): font-level ascent/descent, for vertical alignment.
  _fontMetrics() {
    const ctx = _measureCtx();
    if (!ctx) return { asc: this._txtSize * 0.8, desc: this._txtSize * 0.25 };
    ctx.font = this._fontCSS(this._txtSize);
    const m = ctx.measureText('Mgj|');
    return {
      asc:  m.fontBoundingBoxAscent  !== undefined ? m.fontBoundingBoxAscent  :
            (m.actualBoundingBoxAscent  !== undefined ? m.actualBoundingBoxAscent  : this._txtSize * 0.8),
      desc: m.fontBoundingBoxDescent !== undefined ? m.fontBoundingBoxDescent :
            (m.actualBoundingBoxDescent !== undefined ? m.actualBoundingBoxDescent : this._txtSize * 0.25)
    };
  }

  textWidth(str) {
    if (str === undefined || str === null) return 0;
    str = String(str);
    const ctx = _measureCtx();
    if (!ctx) return Math.max(...str.split('\n').map(l => l.length)) * this._txtSize * 0.6; // approximation without a DOM
    ctx.font = this._fontCSS(this._txtSize);
    let w = 0;
    for (const line of str.split('\n')) w = Math.max(w, ctx.measureText(line).width);
    return w;
  }
  textAscent()  { return this._fontMetrics().asc; }
  textDescent() { return this._fontMetrics().desc; }

  // Break text into lines at most maxW wide; words longer than the box are split by letter.
  _wrap(str, maxW) {
    const key = this._fontCSS(this._txtSize) + '|' + maxW + '|' + str, hit = _wrapCache.get(key);
    if (hit) return hit;
    const out = [];
    for (const para of str.split('\n')) {
      let line = '';
      for (let word of para.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (this.textWidth(next) <= maxW) { line = next; continue; }
        if (line) out.push(line);
        while (word.length > 1 && this.textWidth(word) > maxW) {
          let n = 1;
          while (n < word.length && this.textWidth(word.slice(0, n + 1)) <= maxW) n++;
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        line = word;
      }
      out.push(line);
    }
    if (_wrapCache.size > 256) _wrapCache.clear();
    _wrapCache.set(key, out.join('\n'));
    return out.join('\n');
  }

  text(str, x, y, w, h) {
    if (str === undefined || str === null || !this._doFill) return this;
    str = String(str);
    let alignV = this._txtAlignV;
    if (w !== undefined) { // box mode: (x, y) = top left corner, alignment applies inside the box
      if (!(w > 0)) return this._badValue('text', 'w', w, '> 0');
      str = this._wrap(str, w);
      const fm = this._fontMetrics(), need = (this._txtLeading || this._txtSize * 1.25) * (str.split('\n').length - 1) + fm.asc + fm.desc;
      if (h !== undefined && need > h + 0.5) {
        this._issue('W_TEXT_OVERFLOW', 'text', 'text with a height of ' + Math.ceil(need) + ' px does not fit in the box of ' + Math.round(w) + 'x' + Math.round(h), 'Use a smaller textSize(), a larger box, or shorter text.');
      }
      if (alignV === 'baseline') alignV = 'top';
      x += this._txtAlignH === 'center' ? w / 2 : this._txtAlignH === 'right' ? w : 0;
      if (h !== undefined) y += alignV === 'center' ? h / 2 : alignV === 'bottom' ? h : 0;
      else alignV = 'top';
    }
    if (str.length === 0) return this;
    const curves = this._svg && this._font && !w ? this._textContours(str, x, y) : null;
    if (curves) this._vec(curves.map(c => c.map((q, i) => (i ? q.length === 2 ? 'L' : 'Q' : 'M') + q.map(_n).join(' ')).join('') + 'Z').join(''), true, false); // font from loadFont(): becomes curves
    else if (this._svg) {
      if (this._font) this._issue('W_SVG', 'text', 'this text cannot become curves; the font must be installed where the SVG is opened', 'Use .ttf/.woff, textStyle("normal"), and text() without a box width.');
      const fm = this._fontMetrics(), ls = str.split('\n'), ld = this._txtLeading || this._txtSize * 1.25, H = ld * (ls.length - 1) + fm.asc + fm.desc;
      const y0 = y + ({ top: fm.asc, center: fm.asc - H / 2, bottom: fm.asc - H, baseline: 0 })[alignV], st = this._txtStyle, c = this._fill;
      if (alignV !== 'baseline') this._approx.add('svg-text');
      ls.forEach((t, i) => t && this._svgPut('<text x="' + _n(x) + '" y="' + _n(y0 + i * ld) + '" font-family="' + _esc(this._txtFont) + '" font-size="' + _n(this._txtSize) + '"' + (/bold/.test(st) ? ' font-weight="bold"' : '') + (/italic/.test(st) ? ' font-style="italic"' : '') +
        (this._txtAlignH === 'left' ? '' : ' text-anchor="' + (this._txtAlignH === 'center' ? 'middle' : 'end') + '"') + (this._fillG ? ' fill="url(#' + this._svgGrad(this._fillG) + ')"' : ' fill="' + _hex(c.slice(0, 3)) + '"' + (c[3] < 1 ? ' fill-opacity="' + _n(c[3]) + '"' : '')) + ' xml:space="preserve"' + this._svgTx() + '>' + _esc(t) + '</text>'));
    }
    if (typeof document === 'undefined') {
      this._approx.add('text'); // no DOM: only record an estimated text box
      const ls = str.split('\n'), lead = this._txtLeading || this._txtSize * 1.25, fm = this._fontMetrics();
      const tw = this.textWidth(str), th = lead * (ls.length - 1) + fm.asc + fm.desc;
      const x0 = x - (this._txtAlignH === 'center' ? tw / 2 : this._txtAlignH === 'right' ? tw : 0);
      const y0 = y - ({ top: 0, center: th / 2, bottom: th, baseline: fm.asc })[alignV];
      this._segs.push({ tri: _quadTri(this._tx(x0, y0), this._tx(x0 + tw, y0), this._tx(x0 + tw, y0 + th), this._tx(x0, y0 + th)) });
      return this;
    }

    const size = this._txtSize;
    const pd = this._density || 1;
    // Rasterize at device resolution + the transform's scale factor so text stays sharp.
    const m = this._m2;
    const sc = Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]), 0.01);
    // Rounded to 1/16 so rotation/scale animations do not create a new raster every frame;
    // capped at 4x, or more for small enlarged text (up to 512 px high).
    let rasterScale = Math.max(1 / 16, Math.round(Math.min(pd * sc, Math.max(4, 512 / size)) * 16) / 16, 1e-6);
    const widest = Math.max(size * 1.5, this.textWidth(str));
    if (widest * rasterScale > 8192) rasterScale = 8192 / widest; // a raster canvas that is too large turns out blank or hangs
    const fontDev = this._fontCSS(size * rasterScale);

    const lines = str.split('\n');
    const leading = this._txtLeading || size * 1.25;
    const fm = this._fontMetrics();
    const blockH = leading * (lines.length - 1) + fm.asc + fm.desc;

    let by = y; // baseline of the first line
    if (alignV === 'top')         by = y + fm.asc;
    else if (alignV === 'center') by = y + fm.asc - blockH / 2;
    else if (alignV === 'bottom') by = y + fm.asc - blockH;

    const tint = this._fill.slice();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length === 0) continue;
      const r = _rasterizeText(line, fontDev, size * rasterScale);
      if (!r) continue;
      const adv = r.adv / rasterScale;
      let x0 = x;
      if (this._txtAlignH === 'center')     x0 = x - adv / 2;
      else if (this._txtAlignH === 'right') x0 = x - adv;

      const dx = x0 - r.originX / rasterScale;
      const dy = (by + i * leading) - r.originY / rasterScale;
      const w = r.canvas.width / rasterScale, h = r.canvas.height / rasterScale;
      const p1 = this._tx(dx, dy),         p2 = this._tx(dx + w, dy),
            p3 = this._tx(dx + w, dy + h), p4 = this._tx(dx, dy + h);
      const G = this._fillG, img = G ? _tintText(r, G, dx, dy, rasterScale, fontDev + '\u0001' + line) : r.canvas;
      this._segs.push({ img, tri: _quadTri(p1, p2, p3, p4), tint: G ? [1, 1, 1, 1] : tint, bm: this._bm, cl: this._clip });
    }
    return this;
  }

  /* ------------------------- 3D primitives & scene ------------------------- */

  _mesh(geom, model, mat, face) {
    if (this._wire) { this._cmds3.push({ line: true, geom, model, color: this._stroke.slice(), width: this._sw * this._density, bm: this._bm, tag: this._tag }); return; }
    if (this._fillG) this._issue('W_GRADIENT', 'fill', 'gradients do not apply to 3D primitives; using the first color', 'Draw the gradient into createGraphics(), then use texture(pg).');
    const tm = this._tm && this._tm.slots, lk = this._texLook(mat, face);
    let pbr = this._pbr || (mat && mat.pbr) || null;
    if (!pbr && tm && (tm.rough || tm.metal)) pbr = [1, tm.metal ? 1 : 0]; // PBR maps without material(): use defaults that make the maps visible
    if (geom.noUV && this._proj === 'uv' && lk.slots.length && !(lk.V.n === 1 && lk.V.has('matcap'))) this._issue('W_NO_UV', 'createMesh', 'this mesh has no uvs, so the texture shows a single color', 'Call textureMapping("box") or "sphere"/"cylinder"/"planar", or pass uvs to createMesh().');
    if (lk.V.has('disp') && geom.positions.length < 300) this._issue('W_FLAT_DISPLACE', 'textureMaps', 'displacementMap moves vertices, but this shape only has ' + geom.positions.length / 3 + ' vertex', 'Add detail: plane(w, h, 128), box(w, h, d, 32), or sphere(r, 96).');
    if (tm && tm.metal && pbr && pbr[1] === 0) this._issue('W_MAP_ZERO', 'textureMaps', 'metalnessMap is multiplied by metalness 0, so it is invisible', 'Use material({ metalness: 1 }); the map decides which parts are metal.');
    if (pbr && pbr[1] > 0.5 && !(mat && mat.flat) && !lk.V.has('metal') && !lk.V.has('matcap') && !lk.V.has('toon') && !this._env && !this._lights.sky.some(v => v) && !this._lights.ground.some(v => v)) {
      this._issue('W_DARK_METAL', 'material', 'metal without an environment looks dark because there is nothing to reflect', 'Add environment("studio") or hemisphereLight(sky, ground).');
    }
    const glow = this._emis.some(v => v) ? this._emis : mat ? mat.emis : this._emis;
    this._cmds3.push({
      geom, model, lk,
      color: mat ? this._fill.map((v, i) => v * mat.color[i]) : this._fill.slice(),
      face: mat && mat.two === false ? (_det3(model) < 0 ? -1 : 1) : 0, // back faces of single-sided materials are not drawn
      emis: tm && tm.emis && !glow.some(v => v) ? _WHITE3 : glow,
      cast: this._cast === null ? !geom.flat || lk.V.has('disp') : this._cast,
      pbr, flat: !!(mat && mat.flat), shin: this._shin, spec: this._spec, bm: this._bm, tag: this._tag,
      sh: this._sh, shu: this._shu, shb: this._sh ? this._builtins() : null
    });
  }
  _cachedGeom(key, maker) {
    let g = this._geoCache.get(key);
    if (!g) {
      if (this._geoCache.size > 64) this._geoCache.clear();
      g = maker();
      this._geoCache.set(key, g);
    }
    return g;
  }

  box(w = 50, h, d, detail = 1) {
    if (h === undefined) h = w;
    if (d === undefined) d = w;
    detail = this._limit('box', 'detail', detail, 1, 256);
    const geom = detail > 1 ? this._cachedGeom('box' + detail, () => gridGeometry(BOX_FACES.map(f => [...f, 0.5]), detail, detail)) : this._cachedGeom('box', boxGeometry), m = M4.mul(this._m3, M4.scaling(w, h, d)), n = geom.indices.length / 6;
    this._sides('box', geom, m, [2, 3, 4, 5, 0, 1].map(i => [i * n, i * n + n]));
    return this;
  }
  // One texture for the whole shape, or one image per face when texture() got an array.
  _sides(name, geom, m, parts) {
    const T = this._tex && this._tex.list;
    if (!T) { this._mesh(geom, m); return; }
    if (T.length !== parts.length) { this._issue('E_ARG', 'texture', name + '() needs ' + parts.length + ' face images, got ' + T.length + '; using the first image', 'box: 6 images, cylinder: 3 images.'); this._mesh(geom, m); return; }
    const S = geom.sides || (geom.sides = parts.map(([a, b]) => _subGeom(geom, a, b)));
    S.forEach((g, i) => { if (g.indices.length) this._mesh(g, m, null, T[i]); });
  }
  sphere(r = 25, detail = 24) {
    detail = this._limit('sphere', 'detail', detail, 3, 512);
    const geom = this._cachedGeom('sphere' + detail,
      () => sphereGeometry(detail, Math.max(8, detail * 2 / 3 | 0)));
    this._mesh(geom, M4.mul(this._m3, M4.scaling(r, r, r)));
    return this;
  }
  plane(w = 50, h = 50, detail = 1) {
    detail = this._limit('plane', 'detail', detail, 1, 512);
    const geom = detail > 1 ? this._cachedGeom('plane' + detail, () => Object.assign(gridGeometry([[[0, 0, 1], [1, 0, 0], [0, 1, 0], 0]], detail, detail), { flat: true })) : this._cachedGeom('plane', planeGeometry);
    this._mesh(geom, M4.mul(this._m3, M4.scaling(w, h, 1)));
    return this;
  }
  cylinder(r = 25, h = 50, detail = 24) {
    detail = this._limit('cylinder', 'detail', detail, 3, 512);
    const n = detail * 6, c = detail * 3; // index: side, bottom cap, top cap
    this._sides('cylinder', this._cachedGeom('cyl' + detail, () => cylinderGeometry(1, detail)), M4.mul(this._m3, M4.scaling(r, h, r)), [[0, n], [n + c, n + 2 * c], [n, n + c]]);
    return this;
  }
  cone(r = 25, h = 50, detail = 24) {
    detail = this._limit('cone', 'detail', detail, 3, 512);
    this._mesh(this._cachedGeom('cone' + detail, () => cylinderGeometry(0, detail)), M4.mul(this._m3, M4.scaling(r, h, r)));
    return this;
  }
  torus(r = 50, tube = 15, detail = 32) {
    detail = this._limit('torus', 'detail', detail, 3, 512);
    const key = 'torus' + r + '_' + tube + '_' + detail;
    const geom = this._cachedGeom(key,
      () => torusGeometry(r, tube, detail, Math.max(8, detail * 2 / 3 | 0)));
    this._mesh(geom, M4.clone(this._m3));
    return this;
  }

  /* ------------------------- Lighting ------------------------- */

  ambientLight(...a) {
    const c = parseColorArgs(a);
    const L = this._lights;
    L.ambient[0] += c[0]; L.ambient[1] += c[1]; L.ambient[2] += c[2];
    L.on = true;
    return this;
  }
  // Separate the color (1 value or r, g, b) from the numbers after it, and make sure they are valid.
  _lightArgs(api, a, need, opt = 0) {
    const n = typeof a[0] === 'number' && a.length >= need + 3 ? 3 : 1, v = a.slice(n);
    const col = parseColorArgs(a.slice(0, n));
    if (v.length < need || v.length > need + opt || !v.every(Number.isFinite)) {
      this._issue('E_ARG', api, 'after the color the arguments must be ' + need + (opt ? '-' + (need + opt) : '') + ' numbers, got (' + v.map(String).join(', ') + '); light ignored', API.get(api).description);
      return null;
    }
    return [col, v];
  }
  directionalLight(...a) {
    const r = this._lightArgs('directionalLight', a, 3);
    if (!r) return this;
    const [c, d] = r, len = Math.hypot(d[0], d[1], d[2]), L = this._lights;
    if (!len) return this._badValue('directionalLight', 'dx, dy, dz', '0, 0, 0', 'a non-zero direction');
    if (L.dirs.length >= 12) this._issue('W_LIMIT', 'directionalLight', 'more than 4 directional lights; the rest is ignored', 'Combine lights or use ambientLight().');
    L.dirs.push(d[0] / len, d[1] / len, d[2] / len);
    L.dirCols.push(c[0], c[1], c[2]);
    L.on = true;
    return this;
  }
  _addPoint(api, c, p, cone, inner) {
    const L = this._lights;
    if (L.pts.length >= 24) this._issue('W_LIMIT', api, 'more than 8 point/spot lights; the rest is ignored', 'Combine lights or use ambientLight().');
    L.pts.push(p[0], p[1], p[2]);
    L.ptCols.push(c[0], c[1], c[2]);
    L.ptCone.push(...cone); L.ptIn.push(inner);
    L.on = true;
    return this;
  }
  pointLight(...a) {
    const r = this._lightArgs('pointLight', a, 3);
    return r ? this._addPoint('pointLight', r[0], r[1], [0, 0, 0, -2], -2) : this;
  }
  spotLight(...a) {
    const r = this._lightArgs('spotLight', a, 6, 2);
    if (!r) return this;
    const [c, v] = r, len = Math.hypot(v[3], v[4], v[5]), angle = v[6] ?? Math.PI / 6, soft = Math.min(1, Math.max(0, v[7] ?? 0.2));
    if (!len) return this._badValue('spotLight', 'dx, dy, dz', '0, 0, 0', 'a non-zero direction');
    if (!(angle > 0 && angle <= Math.PI / 2)) return this._badValue('spotLight', 'angle', angle, 'between 0 and PI/2 (radians, half the opening)');
    const out = Math.cos(angle);
    return this._addPoint('spotLight', c, v, [v[3] / len, v[4] / len, v[5] / len, out], Math.max(out + 1e-4, Math.cos(angle * (1 - soft))));
  }
  lights() { // a quick preset, as in p5
    this.ambientLight(90);
    this.directionalLight(200, 200, 200, -0.4, -0.6, -1);
    return this;
  }
  noLights() {
    this._lights = _noLights();
    return this;
  }

  /* ------------------------- Camera ------------------------- */

  camera(ex, ey, ez, cx = 0, cy = 0, cz = 0, ux = 0, uy = 1, uz = 0) {
    if (ex === cx && ey === cy && ez === cz) return this._badValue('camera', 'ex, ey, ez', [ex, ey, ez].join(', '), 'different from the target point');
    this._eye = [ex, ey, ez]; this._look = [cx, cy, cz];
    this._viewM = M4.lookAt(this._eye, [cx, cy, cz], [ux, uy, uz]);
    return this;
  }
  perspective(fov, aspect, near, far) {
    if (near !== undefined && !(near > 0)) return this._badValue('perspective', 'near', near, '> 0');
    if (far !== undefined && !(far > (near ?? 0.1))) return this._badValue('perspective', 'far', far, '> near');
    if (fov !== undefined && !(fov > 0 && fov < Math.PI)) return this._badValue('perspective', 'fov', fov, 'between 0 and PI (radians)');
    if (fov !== undefined) this._fov = fov;
    this._projM = (aspect !== undefined)
      ? M4.perspective(this._fov, aspect, near ?? 0.1, far ?? 10000)
      : null;
    return this;
  }
  ortho(l, r, b, t, n, f) {
    const w = this.width, h = this.height;
    this._projM = M4.ortho(l ?? -w / 2, r ?? w / 2, b ?? -h / 2, t ?? h / 2, n ?? -2000, f ?? 2000);
    return this;
  }
  orbitControl(sensitivity = 1) {
    if (!this._orb) {
      // Start from the camera() already set (e.g. in setup()), or from the default camera.
      const c = this._look || [0, 0, 0], e = this._eye || [0, 0, (this.height / 2) / Math.tan(this._fov / 2)];
      const x = e[0] - c[0], y = e[1] - c[1], z = e[2] - c[2], radius = Math.hypot(x, y, z);
      this._orb = { theta: Math.atan2(x, z), phi: Math.max(0.01, Math.min(Math.PI - 0.01, Math.acos(y / radius))), radius, c };
      if (this.canvas.addEventListener) this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        this._orb.radius *= 1 + e.deltaY * 0.001;
        this._orb.radius = Math.max(10, Math.min(this._orb.radius, 1e6));
      }, { passive: false, signal: this._abort ? this._abort.signal : undefined });
      this.canvas.style.touchAction = 'none'; // touch dragging turns the camera instead of scrolling the page
    }
    const o = this._orb;
    if (this.mouseIsPressed) {
      o.theta -= (this.mouseX - this.pmouseX) * 0.01 * sensitivity;
      o.phi -= (this.mouseY - this.pmouseY) * 0.01 * sensitivity;
      o.phi = Math.max(0.01, Math.min(Math.PI - 0.01, o.phi));
    }
    const c = o.c, ex = c[0] + o.radius * Math.sin(o.phi) * Math.sin(o.theta);
    const ey = c[1] + o.radius * Math.cos(o.phi);
    const ez = c[2] + o.radius * Math.sin(o.phi) * Math.cos(o.theta);
    this.camera(ex, ey, ez, c[0], c[1], c[2]);
    return this;
  }

  /* ------------------------- Math utilities ------------------------- */

  random(a, b) {
    const r = this._rng();
    if (a === undefined) return r;
    if (Array.isArray(a)) return a[Math.floor(r * a.length)];
    if (b === undefined) return r * a;
    return a + r * (b - a);
  }
  randomSeed(seed) { this._rng = mulberry32(seed); return this; }
  // noiseSeed() per sketch: does not affect other sketches on the same page.
  noise(x, y = 0, z = 0) { return perlin(x, y, z, this._perm); }
  noiseSeed(seed) { this._perm = _makePerm(mulberry32(seed)); return this; }
  map(v, a, b, c, d, clamp) {
    let r = c + (v - a) / (b - a) * (d - c);
    if (clamp) r = c < d ? Math.max(c, Math.min(d, r)) : Math.max(d, Math.min(c, r));
    return r;
  }
  lerp(a, b, t) { return a + (b - a) * t; }
  constrain(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  dist(...a) {
    if (!a.every(Number.isFinite) || (a.length !== 4 && a.length !== 6)) { this._badValue('dist', 'coords', a.length + ' values (' + a.map(String).join(', ').slice(0, 60) + ')', '4 numbers (2D) or 6 numbers (3D)'); return NaN; }
    // dist(x1, y1, x2, y2) or dist(x1, y1, z1, x2, y2, z2)
    return a.length >= 6 ? Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2]) : Math.hypot(a[2] - a[0], a[3] - a[1]);
  }
  radians(deg) { return deg * Math.PI / 180; }
  degrees(rad) { return rad * 180 / Math.PI; }

  /* ------------------------- Input ------------------------- */

  _attachInput() {
    const canvas = this.canvas, sig = this._abort ? { signal: this._abort.signal } : undefined;
    const upd = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) * (this.width / r.width);
      this.mouseY = (e.clientY - r.top) * (this.height / r.height);
    };
    canvas.addEventListener('pointermove', (e) => {
      upd(e);
      const h = this._handlers;
      if (this.mouseIsPressed && h.mouseDragged) h.mouseDragged.call(this, this);
      else if (h.mouseMoved) h.mouseMoved.call(this, this);
    }, sig);
    canvas.addEventListener('pointerdown', (e) => {
      upd(e);
      this.mouseButton = ['left', 'center', 'right'][e.button] || '';
      this.mouseIsPressed = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* synthetic events (automated tests) */ }
      if (this._handlers.mousePressed) this._handlers.mousePressed.call(this, this);
    }, sig);
    canvas.addEventListener('pointerup', (e) => {
      upd(e);
      this.mouseIsPressed = false;
      if (this._handlers.mouseReleased) this._handlers.mouseReleased.call(this, this);
    }, sig);
    // touch gestures cancelled by the browser do not send pointerup
    if (this._handlers.mouseWheel) canvas.addEventListener('wheel', (e) => {
      upd(e); e.preventDefault();
      this.wheelDelta = e.deltaY;
      this._handlers.mouseWheel.call(this, this);
    }, sig ? { ...sig, passive: false } : { passive: false });
    if (this._handlers.doubleClicked) canvas.addEventListener('dblclick', (e) => { upd(e); this._handlers.doubleClicked.call(this, this); }, sig);
    canvas.addEventListener('pointercancel', () => { this.mouseIsPressed = false; }, sig);
    if (this._winInput) return; // window listeners are attached only once
    this._winInput = true;
    window.addEventListener('keydown', (e) => {
      this.key = e.key;
      this._keys.add(String(e.key).toLowerCase());
      this.keyIsPressed = true;
      if (this._handlers.keyPressed) this._handlers.keyPressed.call(this, this);
    }, sig);
    if (this._handlers.windowResized) window.addEventListener('resize', () => this._handlers.windowResized.call(this, this), sig);
    window.addEventListener('blur', () => { this._keys.clear(); this.keyIsPressed = false; this.mouseIsPressed = false; }, sig); // keyup/pointerup will never arrive
    window.addEventListener('keyup', (e) => {
      this._keys.delete(String(e.key).toLowerCase());
      this.keyIsPressed = this._keys.size > 0;
      if (this._handlers.keyReleased) this._handlers.keyReleased.call(this, this);
    }, sig);
  }

  /* ------------------------- Global mode (optional) ------------------------- */

  _exposeGlobals() {
    const g = typeof globalThis !== 'undefined' ? globalThis : window;
    for (const m of API.keys()) g[m] = (...a) => this[m](...a);
    for (const p of API_PROPS) {
      Object.defineProperty(g, p, { get: () => this[p], configurable: true });
    }
    for (const c of API_CONSTS) g[c] = this[c];
  }
}

/* =========================================================================
 * API MANIFEST: the single source of truth. Argument validation, global mode,
 * Grafika.api(), and the TypeScript types are all derived from this table.
 * Format: name(param: type, optional?: type) [=> result] :: description
 * Without "=>", the method returns `this` (chainable).
 * ========================================================================= */
const API_TABLE = `
# canvas
createCanvas(w: number, h: number, mode?: '2d' | '3d') :: Required in setup(). 2D: origin top left, y down. 3D: origin in the center, y UP (the opposite of p5).
resizeCanvas(w: number, h: number) :: Change the size; canvas content is erased.
pixelDensity(d?: number) => number | this :: Physical pixels per logical pixel. No argument: read the value.
background(...color: Color) :: Clear the canvas and drop what was drawn earlier in this frame. Without it every frame, drawings accumulate.
clear() :: Clear to transparent (for createGraphics buffers).
createGraphics(w: number, h: number, mode?: '2d' | '3d', opts?: { pixelDensity?: number; antialias?: boolean }) => Grafika :: Transparent buffer/layer; show it with image(pg, x, y).
save(filename?: string, opts?: { dpi?: number }) :: Download PNG/JPG. Outside draw(): immediately. dpi is written into the file so print software knows its physical size; it does not change the pixels.
saveCanvas(filename?: string, opts?: { dpi?: number }) :: Alias of save().
toSVG() => string :: The 2D canvas content as SVG text (vector). Needs the option { svg: true }.
saveSVG(filename?: string) :: Download SVG. Needs the option { svg: true }.
saveVideo(filename?: string, opts?: { seconds?: number; fps?: number; seed?: number; pixelDensity?: number; bitrate?: number; onProgress?: (p: number) => void }) => Promise<any> :: Record the sketch again from the first frame into a .webm, no dropped frames. Call it from keyPressed(), not draw().
filter(type: 'blur' | 'bloom' | 'gray' | 'invert' | 'threshold' | 'posterize' | 'brightness' | 'contrast' | 'saturate' | 'grain' | 'vignette' | 'pixelate' | Shader, amount?: number | Uniforms) :: Process everything drawn so far, 2D or 3D; call it at the end of draw(). blur: standard deviation in pixels (an edge fades over about 2.5 times that); pixelate: block size. Also takes your own shader: filter(sh, { uniform: value }).
toImage() => GrafikaImage :: Copy the canvas/buffer into a still image. For textures: const t = pg.toImage(); pg.remove(). Browsers allow about 16 active createGraphics().
loadPixels() :: Fill this.pixels with RGBA 0-255 (top row first; row width = width * pixelDensity). Change it, then updatePixels().
updatePixels() :: Write this.pixels back to the canvas.
get(x: number, y: number) => number[] :: Color [r, g, b, a] at that point; expensive, not thousands of times per frame.
toDataURL(type?: string) => string :: Canvas content as a data URL (synchronous, outside draw()).
remove() :: Stop the sketch/buffer and release its context, canvas, and listeners.
# loop
frameRate(fps?: number) => number | this :: Limit the FPS. No argument: measured FPS.
noLoop() :: Render a single frame (static work).
loop() :: Continue the animation.
redraw(n?: number) :: Run draw() and render now (synchronous).
millis() => number :: Frame time in ms since the first frame; deterministic in Grafika.run().
setParams(values: object) :: Change this.params (validated), then redraw if noLoop().
# style
fill(...color: Color) :: Fill color, or a gradient from linearGradient()/radialGradient().
noFill() :: No fill.
stroke(...color: Color) :: Line color or gradient. The default is a black 1 px stroke that is ON; use noStroke() when you do not want it.
noStroke() :: No stroke.
linearGradient(x0: number, y0: number, x1: number, y1: number, colors: GradientStops) => Gradient :: Straight gradient in local coordinates. colors: ["#123", "gold"] or [[0, "#123"], [0.3, "gold"], [1, "tomato"]].
radialGradient(x: number, y: number, r: number, colors: GradientStops) => Gradient :: Gradient from the center (x, y) out to radius r.
blendMode(mode: 'blend' | 'add' | 'multiply' | 'screen' | 'erase') :: Blend mode for later drawings. multiply needs an opaque background; erase only in createGraphics().
strokeWeight(w: number) :: Line width (scaled by scale()).
strokeCap(cap: 'round' | 'square' | 'project') :: Line ends.
strokeJoin(join: 'miter' | 'bevel' | 'round') :: Line joins.
strokeDash(dash: number, gap?: number, offset?: number) :: Dashed lines; strokeDash(0) = solid again. Round caps lengthen dashes: use strokeCap('square') for exact lengths.
shininess(power?: number, intensity?: number) :: Specular shine of 3D materials; intensity 0 = off.
material(opts: { roughness?: number; metalness?: number; refraction?: number; ior?: number } | null) :: Realistic material (PBR); both are 0..1. refraction 0..1: see-through like glass (refracts environment(), not other objects), ior 1.5 = glass. Metal needs environment() or hemisphereLight(). null = default material.
wireframe(on?: boolean) :: Draw 3D primitives as wireframes using stroke() and strokeWeight().
tag(label?: string | null) :: Name the next objects/shapes; shown in inspect() and pick().
emissive(...color: Color) :: Self-emitted light of a 3D material, unaffected by lights; emissive(0) = off.
color(...color: Color) => number[] :: [r, g, b, a] 0-255.
lerpColor(c1: string | number[], c2: string | number[], t: number) => number[] :: Interpolate colors; the result can go straight into fill().
# transform
push() :: Save the transform and style.
pop() :: Restore the transform and style.
translate(x: number, y?: number, z?: number) :: Move.
rotate(rad: number) :: Rotate (radians).
rotateX(rad: number) :: Rotate around the X axis (3D).
rotateY(rad: number) :: Rotate around the Y axis (3D).
rotateZ(rad: number) :: Rotate around the Z axis.
scale(x: number, y?: number, z?: number) :: Scale.
clip(fn: () => void) :: Shapes drawn inside fn clip later drawings until pop() or noClip(). Stacked clip() = intersection.
noClip() :: Remove every clip.
# 2d
point(x: number, y: number) :: A dot of size strokeWeight in the stroke color.
line(x1: number, y1: number, x2: number, y2: number) :: A line.
rect(x: number, y: number, w: number, h: number, tl?: number, tr?: number, br?: number, bl?: number) :: From the top left corner. One radius (tl) = all corners rounded.
square(x: number, y: number, s: number) :: A square.
quad(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number) :: A quadrilateral.
triangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) :: A triangle.
ellipse(x: number, y: number, w: number, h?: number) :: An ellipse from its center; w and h are diameters.
circle(x: number, y: number, d: number) :: A circle from its center; d = DIAMETER, not radius.
arc(x: number, y: number, w: number, h: number, start: number, stop: number, mode?: 'pie' | 'chord' | 'open') :: Clockwise arc from start to stop (radians). Filled as a pie by default; mode also closes the outline.
bezier(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number) :: Cubic Bezier curve; use noFill() for the line only.
polygon(x: number, y: number, radius: number, sides: number, rot?: number) :: Regular n-gon; RADIUS, not diameter.
beginShape() :: Start a free shape.
vertex(x: number, y: number) :: A point of a free shape (2D).
bezierVertex(x1: number, y1: number, x2: number, y2: number, x: number, y: number) :: Cubic curve from the last point to (x, y).
quadraticVertex(cx: number, cy: number, x: number, y: number) :: Quadratic curve from the last point to (x, y).
curveVertex(x: number, y: number) :: Smooth curve through points (Catmull-Rom), at least 4. The first and last points are only controls: repeat both.
beginContour() :: Start a hole inside the shape (any winding).
endContour() :: End the hole.
endShape(close?: 'close' | true) :: Finish. Any shape fills correctly: concave, self-intersecting (nonzero), with holes.
# image
loadImage(url: string) => LoadingImage :: Use await in async setup().
loadTexture(url: string) => LoadingImage :: Alias loadImage().
loadHDR(url: string, opts?: { size?: number }) => Promise<HDRImage> :: Load a .hdr or .exr panorama for environment(); await it in async setup(). Use with toneMapping('aces'). size: maximum width on the GPU (2048).
image(img: ImageSource, x: number, y: number, w?: number, h?: number, sx?: number, sy?: number, sw?: number, sh?: number) :: Draw an img/canvas/video/buffer. Only w: height is proportional. sx..sh: source crop.
tint(...color: Color) :: Color/fade image().
noTint() :: Remove the tint.
updateImage(img: ImageSource) :: Mark the content of a source canvas as changed.
texture(img: ImageSource | (ImageSource | null)[]) :: Color texture for the next 3D primitives (multiplied by fill(); use fill(255) for original colors). Array: box() [right, left, top, bottom, front, back], cylinder() [side, top, bottom].
textureRepeat(u: number, v?: number, du?: number, dv?: number) :: Repeat the texture u x v times per surface, shifted by du, dv. noTexture() resets it.
textureTransform(opts: { repeat?: number | number[]; offset?: number | number[]; rotation?: number; center?: number | number[] }) :: Texture transform with the same meaning as three.js; rotation in radians around center (0.5 = middle of the image).
textureWrap(u: 'repeat' | 'clamp' | 'mirror', v?: 'repeat' | 'clamp' | 'mirror') :: What fills the area outside 0..1: repeat, stretch the edge, or repeat mirrored.
textureFilter(mode: 'linear' | 'nearest') :: 'nearest' = crisp pixels for pixel art.
textureMapping(mode: 'uv' | 'planar' | 'box' | 'cylinder' | 'sphere', opts?: { size?: number }) :: How the image is applied. Everything except 'uv' needs no UVs: planar (from the front), box (triplanar), cylinder, sphere. size: width of one tile (px); without size it fits the shape (box: 100).
textureMaps(maps: TextureMaps | null) :: Material maps with three.js names: roughnessMap, metalnessMap, emissiveMap, aoMap, lightMap, alphaMap, bumpMap, displacementMap, specularMap, matcap, gradientMap, map, normalMap. Each value is an image or { image, repeat, rotation, wrap, channel, ... }. Replaces the previous set; null = remove.
normalMap(img: ImageSource, strength?: number) :: Surface relief from a normal map (OpenGL convention, green up); needs a light.
noNormalMap() :: Remove the normal map.
noTexture() :: Remove the texture with its repeat, wrap, filter, and projection. textureMaps() is not affected.
createShader(glsl: string) => Shader :: A GLSL ES 3.00 shader with one or more of: vec4 effect(vec2 uv, vec4 color) | void surface(inout Surface s) | vec3 displace(vec3 p, vec3 n, vec2 uv). Available: time, frame, resolution, mouse, rand(), noise(), and tex(uv) in effect. Create it in setup().
shader(s: Shader, uniforms?: Uniforms) :: Use surface/displace for the next 3D objects; lights and shadows still work.
noShader() :: Back to the ordinary material.
# text
text(str: any, x: number, y: number, w?: number, h?: number) :: 2D text using fill() (color or gradient); \\n for a new line. With w: wrapped in a box, (x, y) = top left corner.
textSize(px?: number) => number | this :: Text size.
textFont(family?: string | Font) => string | this :: A CSS font, or the result of loadFont().
loadFont(url: string) => Promise<Font> :: Load .ttf/.otf/.woff/.woff2; await it in setup(), then textFont(f). With .ttf/.woff, text becomes curves in SVG and textPoints() works.
textPoints(str: string, x: number, y: number, step?: number) => TextPoint[] :: Evenly spaced points (step px) on glyph outlines: { x, y, angle, contour }. For particles, lines, and patterns made from letters.
textStyle(style?: 'normal' | 'bold' | 'italic' | 'bolditalic') => string | this :: Font style.
textLeading(px?: number) => number | this :: Line spacing.
textAlign(h: 'left' | 'center' | 'right', v?: 'top' | 'center' | 'bottom' | 'baseline') :: Alignment relative to (x, y). Vertically, center uses the line height of the font, not the visible letters.
textWidth(str: any) => number :: Width of the widest line.
textAscent() => number :: Height above the baseline.
textDescent() => number :: Depth below the baseline.
# 3d
box(w?: number, h?: number, d?: number, detail?: number) :: A box at the local origin.
sphere(r?: number, detail?: number) :: A sphere.
plane(w?: number, h?: number, detail?: number) :: An XY plane facing +z. detail: cells per side, for displacementMap.
torus(r?: number, tube?: number, detail?: number) :: Torus.
cylinder(r?: number, h?: number, detail?: number) :: A capped cylinder, Y axis.
cone(r?: number, h?: number, detail?: number) :: A cone, tip toward +y.
createMesh(data: MeshData, opts?: { size?: number }) => Mesh :: Your own geometry: { positions, indices?, normals?, uvs?, uvs2?, colors? } (colors 0-255 per vertex). Create it once in setup(). size: center and scale.
loadModel(url: string, opts?: { size?: number }) => Promise<Mesh> :: Load .glb, .gltf (with materials), or .obj; await it in async setup(). Pass size to fit the canvas.
mesh(m: Mesh, pose?: { clip?: string | number; time?: number; loop?: boolean; blend?: { clip: string | number; time?: number; amount: number }; morph?: number[] }) :: Draw a mesh at the local origin. pose plays a GLB animation: mesh(m, { clip: 'Run', time: seconds }); clip names are in m.clips. blend mixes two clips.
ellipsoid(rx?: number, ry?: number, rz?: number, detail?: number) :: An ellipsoid.
capsule(r?: number, h?: number, detail?: number) :: A capsule; h = total height, Y axis.
disc(r?: number, inner?: number, detail?: number) :: A flat disc/ring facing +z.
polyhedron(faces?: number, r?: number) :: A regular polyhedron: 4, 8, 12, or 20 faces.
torusKnot(r?: number, tube?: number, p?: number, q?: number, detail?: number) :: A torus knot.
extrude(shape: number[][] | number[][][], depth: number) => Mesh :: Extrude a 2D shape [[x, y], ...]; with holes: [outerEdge, hole1, ...]. Create it in setup().
lathe(profile: number[][], detail?: number) => Mesh :: Revolve a profile [[r, y], ...] (bottom to top) around the Y axis. Create it in setup().
tube(points: number[][], r: number, detail?: number, close?: boolean) => Mesh :: A tube through points [[x, y, z], ...]. Create it in setup().
line3D(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) :: A 3D line; the width is strokeWeight() in screen pixels.
path3D(points: number[][], close?: boolean) :: A connected line through points [[x, y, z], ...].
text3D(str: any, x: number, y: number, z?: number, opts?: { billboard?: boolean }) :: Text in 3D space, unaffected by lights. billboard = always faces the camera. Height = textSize() in world units.
sprite(img: ImageSource, x: number, y: number, z: number, w?: number, h?: number) :: An image that always faces the camera.
pick(x: number, y: number) => PickResult | null :: The frontmost 3D object at a screen point in the last frame: { index, tag, point, distance }.
worldToScreen(x: number, y: number, z: number) => number[] :: World point to screen [x, y]; a third element <= 0 means behind the camera.
# light
ambientLight(...color: Color) :: Reset every frame: call it in draw().
directionalLight(...args: any[]) :: (r, g, b, dx, dy, dz) or (color, dx, dy, dz). Max 4.
pointLight(...args: any[]) :: (r, g, b, x, y, z) or (color, x, y, z). Max 8.
spotLight(...args: any[]) :: (r, g, b, x, y, z, dx, dy, dz, angle?, softness?) or (color, x, y, z, dx, dy, dz, ...). angle = half the opening in radians (PI/6). Shares 8 slots with pointLight.
shadows(opts?: { softness?: number; strength?: number; size?: number; point?: boolean }) :: Shadows from the first directionalLight and up to 3 spotLights; point: true adds one pointLight. Call it every frame in draw(). softness 0..8, strength 0..1, size = map resolution (2048).
castShadow(on?: boolean) :: Whether the next objects cast shadows. Default: everything except plane() and disc().
lights() :: Standard lighting.
hemisphereLight(sky: string | number | number[], ground?: string | number | number[]) :: Ambient light: sky color from above, ground color from below.
environment(src: string | HDRImage | ImageSource | ImageSource[], opts?: { background?: boolean; intensity?: number; rotation?: number }) :: Reflections and light from a panorama: "studio", "day", "sunset", "night", the result of loadHDR(), a 2:1 image, or 6 cube images [px, nx, py, ny, pz, nz]. Persists; calling it in setup() is enough.
noEnvironment() :: Remove the environment.
fog(color: string | number | number[], near: number, far: number) :: Fog by distance from the camera; match its color with background(). Persists.
noFog() :: Remove the fog.
toneMapping(mode: 'none' | 'linear' | 'aces', exposure?: number) :: 'linear' = linear light math like the three.js default; 'aces' = plus a film look. Persists.
noLights() :: Turn lights off (flat color).
# camera
camera(ex: number, ey: number, ez: number, cx?: number, cy?: number, cz?: number, ux?: number, uy?: number, uz?: number) :: Eye position, target, up vector.
perspective(fov?: number, aspect?: number, near?: number, far?: number) :: Perspective projection. fov in radians, default PI / 3; the default camera stands at z = 0.866 * height, where one unit at z = 0 is one pixel.
ortho(l?: number, r?: number, b?: number, t?: number, near?: number, far?: number) :: Orthographic projection. Without arguments: the canvas size, so one unit is one pixel.
orbitControl(sensitivity?: number) :: Call it in draw(): drag to rotate, scroll to zoom. Starting position = camera(...) in setup().
# math
random(a?: number | any[], b?: number) => any :: random() 0..1, random(max), random(min, max), random(array).
randomSeed(seed: number) :: Seed random() per sketch.
noise(x: number, y?: number, z?: number) => number :: Perlin 0..1 per sketch. Exactly 0.5 at integer coordinates: use a scale and a fractional offset.
noiseSeed(seed: number) :: Seed noise() per sketch.
randomGaussian(mean?: number, sd?: number) => number :: Normally distributed random number.
shuffle(list: any[]) => any[] :: A copy of the array in random order.
keyIsDown(key: string) => boolean :: Whether a key is held, e.g. keyIsDown("ArrowLeft"); supports several keys at once.
map(v: number, a: number, b: number, c: number, d: number, clamp?: boolean) => number :: Map the range a..b to c..d.
lerp(a: number, b: number, t: number) => number :: Linear interpolation.
constrain(v: number, lo: number, hi: number) => number :: Clamp a value.
dist(...coords: number[]) => number :: 2D (4 numbers) or 3D (6 numbers) distance.
radians(deg: number) => number :: Degrees to radians.
degrees(rad: number) => number :: Radians to degrees.
# agent
inspect(opts?: { items?: number; at?: [number, number] }) => Scene :: The last frame as data; at = which shapes are at that point (needs the option { inspect: true } or Grafika.run()).
stats(opts?: { maxSize?: number }) => PixelStats :: Pixel summary: blank, coverage, contentBBox, dominant colors, hash.
`;
const API = new Map();
{
  let cat = '';
  for (const line of API_TABLE.split('\n')) {
    if (line[0] === '#') { cat = line.slice(2); continue; }
    const m = /^(\w+)\((.*)\)(?: => (.+?))? :: (.*)$/.exec(line);
    if (!m) continue;
    const params = [];
    let depth = 0, cur = '';
    for (const ch of m[2] + ',') {
      if ('{(['.includes(ch)) depth++; else if ('})]'.includes(ch)) depth--;
      if (ch === ',' && !depth) {
        const p = /^(\.\.\.)?(\w+)(\?)?: (.+)$/.exec(cur.trim());
        if (p) params.push({ name: p[2], type: p[4], optional: !!p[3], rest: !!p[1] });
        cur = '';
      } else cur += ch;
    }
    API.set(m[1], { name: m[1], category: cat, signature: m[1] + '(' + m[2] + ')', returns: m[3] || 'this', description: m[4], params });
  }
}
const API_PROPS = ['width', 'height', 'mouseX', 'mouseY', 'pmouseX', 'pmouseY', 'mouseIsPressed', 'mouseButton', 'wheelDelta', 'key', 'keyIsPressed',
  'frameCount', 'deltaTime', 'params'];
const API_CONSTS = ['PI', 'TWO_PI', 'TAU', 'HALF_PI', 'QUARTER_PI', 'LEFT', 'RIGHT', 'CENTER', 'TOP', 'BOTTOM', 'BASELINE',
  'CLOSE', 'ROUND', 'SQUARE', 'PROJECT', 'MITER', 'BEVEL', 'PIE', 'CHORD', 'OPEN', 'BLEND', 'ADD', 'MULTIPLY', 'SCREEN', 'ERASE'];
const NOT_DRAWN = ['createMesh', 'loadModel', 'extrude', 'lathe', 'tube', 'pick', 'worldToScreen']; // 3d category, but draws nothing
const HANDLERS = ['setup', 'draw', 'mousePressed', 'mouseReleased', 'mouseMoved', 'mouseDragged', 'keyPressed', 'keyReleased', 'mouseWheel', 'doubleClicked', 'windowResized'];

const P5_HANDLERS = ['preload', 'mouseClicked', 'keyTyped', 'touchStarted', 'touchMoved', 'touchEnded', 'deviceMoved'];

// Names people guess from p5.js or three.js that do not exist here -> what to use instead.
const HINTS = {
  colorMode: 'There is no colorMode(). For HSB/HSL write fill("hsl(210, 80%, 50%)").',
  rectMode: 'There is no rectMode(). A centered rect: rect(x - w/2, y - h/2, w, h).',
  ellipseMode: 'There is no ellipseMode(). ellipse()/circle() always use the center and diameter.',
  imageMode: 'There is no imageMode(). A centered image: image(img, x - w/2, y - h/2, w, h).',
  angleMode: 'There is no angleMode(). Angles are always radians; convert with radians(deg).',
  curve: 'Use beginShape(); curveVertex(...) at least 4 times; endShape().',
  splineVertex: 'It is called curveVertex(x, y) here.', spline: 'Use beginShape(); curveVertex(...); endShape().',
  drawingContext: 'There is no drawingContext (this is not Canvas2D). Gradients: linearGradient(); blend modes: blendMode().',
  createLinearGradient: 'Use fill(linearGradient(x0, y0, x1, y1, ["#123", "gold"])).',
  createRadialGradient: 'Use fill(radialGradient(x, y, r, ["#123", "gold"])).',
  setLineDash: 'Use strokeDash(dash, gap, offset).', model: 'Use mesh(m) with m from createMesh() or await loadModel(url).', textWrap: 'Use text(str, x, y, width, height).',
  emissiveMaterial: 'Use emissive(color).', textureWrap: 'Use textureRepeat(u, v).', textureMode: 'Use textureRepeat(u, v) to repeat a texture.', enableShadow: 'Use shadows() in draw() together with directionalLight().',
  buildGeometry: 'Use createMesh({ positions, indices }).',   noiseDetail: 'There is no noiseDetail(). Add several octaves of noise() yourself.',
      createVector: 'There is no p5.Vector. Use plain { x, y } objects and dist()/lerp().',
  set: 'Use point(x, y), or loadPixels(), change this.pixels, then updatePixels().',
      roughness: 'Use material({ roughness: 0.3 }).', metalness: 'Use material({ metalness: 1 }) together with environment().', hemisphere: 'Use hemisphereLight(sky, ground).', imageLight: 'Use environment(image).', panorama: 'Use environment(image).',
  raycast: 'Use pick(x, y).', scene: 'There is no scene graph: draw everything each frame in draw(), group with push()/pop().', beginClip: 'Use clip(() => { ... }).', endClip: 'Use clip(() => { ... }) and noClip().',
  instances: 'Not needed: objects with the same geometry and material merge into one draw call automatically.',
  normalMaterial: 'There is no normalMaterial(). Use fill() + lights().',
  ambientMaterial: 'There is no ambientMaterial(). Use fill() + ambientLight().',
  specularMaterial: 'There is no specularMaterial(). Use fill() + shininess(power, intensity).',
  windowWidth: 'Use window.innerWidth.', windowHeight: 'Use window.innerHeight.',
  print: 'Use console.log().', createSlider: 'Declare params: { name: { type, min, max, default } } in the sketch.',
  createDiv: 'Use the ordinary DOM outside the sketch.', saveFrames: 'Use the CLI: grafika-agent.mjs batch.',
    strokeColor: 'Use stroke().', fillColor: 'Use fill().',
  floor: 'Use Math.floor().', ceil: 'Use Math.ceil().', round: 'Use Math.round().', abs: 'Use Math.abs().',
  sin: 'Use Math.sin().', cos: 'Use Math.cos().', tan: 'Use Math.tan().', atan2: 'Use Math.atan2().',
  sqrt: 'Use Math.sqrt().', pow: 'Use Math.pow().', min: 'Use Math.min().', max: 'Use Math.max().',
  preload: 'Use async setup() { this.img = await this.loadImage(url); }.',
  mouseClicked: 'Use mousePressed or mouseReleased.',   keyTyped: 'Use keyPressed and this.key.',
    touchStarted: 'Use mousePressed (it uses pointer events, touch included).',
  touchMoved: 'Use mouseDragged.', touchEnded: 'Use mouseReleased.', deviceMoved: 'Not supported.'
};
function _suggest(name) {
  if (Object.prototype.hasOwnProperty.call(HINTS, name)) return HINTS[name];
  const lev = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      row = next;
    }
    return row[b.length];
  };
  let best = null, bd = 3;
  const low = name.toLowerCase();
  for (const k of [...API.keys(), ...API_PROPS, ...API_CONSTS]) {
    const d = lev(low, k.toLowerCase());
    if (d < bd && d < name.length / 2) { bd = d; best = k; }
  }
  return best ? 'Did you mean ' + (API.has(best) ? API.get(best).signature : best) + '.' : '';
}

/* =========================================================================
 * DIAGNOSTICS: every problem has a stable code, a hint, and a location in the sketch code.
 * E_* = the result is definitely wrong; W_* = suspicious. strict: true throws on E_*.
 * ========================================================================= */
// URL/path of this file, so reported locations point at user code.
const _FRAME = /((?:https?|file|blob):[^\s()]+|\/?[^\s():]+|[A-Za-z]:[^\s():]+):(\d+):(\d+)\)?$/;
const _SELF = (() => {
  for (const l of String(new Error().stack).split('\n')) { const m = _FRAME.exec(l.trim()); if (m) return m[1]; }
  return null;
})();
function _where(err) {
  for (const l of String(err && err.stack || '').split('\n').slice(0, 30)) {
    const m = _FRAME.exec(l.trim());
    if (m && m[1] !== _SELF && !/^node:|node_modules|^internal/.test(m[1])) {
      return m[1].split(/[?#]/)[0].split(/[\\/]/).pop() + ':' + m[2] + ':' + m[3];
    }
  }
  return null;
}
const _hex = (c) => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').replace(/^(.{6})ff$/, '$1');
const _r1 = (v) => Math.round(v * 10) / 10;

Object.assign(Grafika.prototype, {
  // Record a problem. The same problem is printed once, then only counted.
  _hdrTone() { if (this._env && this._env.src.isHDR && !this._tone) this._issue('W_HDR_NO_TONE', 'environment', 'HDR panorama without toneMapping(): bright areas are clipped to white', 'Call toneMapping("aces"), or "linear" if that is intended.'); },
  _issue(code, api, message, hint, noThrow) {
    const key = code + '|' + api + '|' + (code === 'E_COLOR' || code === 'E_PARAM' ? message : '');
    let d = this._diagIndex.get(key);
    if (d) { d.count++; if (this._trace && d.severity === 'error') this._trace.rejected = true; if (!(this._opts.strict && d.severity === 'error' && !noThrow)) return d; }
    else {
      d = { severity: code[0] === 'E' ? 'error' : 'warning', code, api: api || null, message, hint: hint || '',
            at: api ? _where(new Error()) : null, frame: this.frameCount, count: 1 };
      this._diagIndex.set(key, d);
      let root = this; while (root._parentG) root = root._parentG;
      if (root !== this) d.inGraphics = true;
      if (root.diagnostics.length < 100) root.diagnostics.push(d);
      if (!this._manual && !(this._opts.strict && d.severity === 'error')) {
        console.warn('grafika.js [' + code + '] ' + (api ? api + '(): ' : '') + message + (hint ? '\n  → ' + hint : '') + (d.at ? '\n  at ' + d.at : ''));
      }
    }
    if (this._trace && d.severity === 'error' && api) this._trace.rejected = true;
    if (this._opts.strict && d.severity === 'error' && !noThrow) {
      const e = new GrafikaError(code, (api ? api + '(): ' : '') + message, hint);
      e.reported = d;
      throw e;
    }
    return d;
  },

  // An error that stops the sketch -> { code, message, hint, at, phase }.
  _describeError(phase, err) {
    let code = err && err.code && /^[EW]_/.test(err.code) ? err.code : 'E_RUNTIME';
    const message = err && err.message ? err.message : String(err);
    let hint = err && err.hint || '';
    const src = String(this._handlers[phase] || '');
    if (code === 'E_RUNTIME' && /^(async\s*)?(\([^)]*\)|\w+)\s*=>/.test(src) && /\bthis\b/.test(src)) {
      return { code: 'E_ARROW_THIS', message, at: _where(err), phase,
        hint: '`this` is not bound in an arrow function. Write ' + phase + '() { ... } or use the argument: ' + phase + ': (g) => g.circle(...).' };
    }
    const m = code === 'E_RUNTIME' && (/(?:^|[\s.])([A-Za-z_$][\w$]*) is not a function/.exec(message) || /^([A-Za-z_$][\w$]*) is not defined/.exec(message));
    if (m) {
      const n = m[1];
      if (/^(window|document|localStorage|Image|Audio|navigator|location)$/.test(n) && typeof window === 'undefined') {
        return { code: 'E_NEEDS_BROWSER', message, at: _where(err), phase,
          hint: n + ' only exists in a browser. Check this sketch with the render command, or avoid ' + n + ' (e.g. a fixed canvas size or one from params).' };
      }
      if (API.has(n) && /not a function/.test(message) && Object.prototype.hasOwnProperty.call(this, n) && typeof this[n] !== 'function') {
        code = 'E_SHADOWED'; hint = 'this.' + n + ' was overwritten by your sketch data. Rename the property, e.g. this.my' + n[0].toUpperCase() + n.slice(1) + '.';
      } else if (API.has(n) || API_PROPS.includes(n) || API_CONSTS.includes(n)) {
        code = 'E_NOT_GLOBAL'; hint = 'Call it on the sketch: this.' + n + ' (inside a plain function `this` is not the sketch: use an arrow function or the g argument), or use the option { global: true }.';
      } else { const h = _suggest(n); if (h) { code = 'E_UNKNOWN_API'; hint = h; } }
    }
    return { code, message, hint, at: _where(err), phase };
  },

  // Sketch data that overwrites a library method (e.g. this.color = '#f00').
  _checkShadow() {
    for (const k of ['width', 'height', 'frameCount', 'deltaTime']) if (typeof this[k] !== 'number') { // state every sketch relies on
      this._issue('E_SHADOWED', k, 'this.' + k + ' belongs to the library and was overwritten by your sketch', 'Rename that sketch property.');
    }
    for (const k of Object.keys(this)) {
      if (!API.has(k) || (this._wrapped && this._wrapped[k] === this[k])) continue;
      this._issue('W_SHADOW', k, 'this.' + k + ' belongs to the sketch and overwrites the library method ' + k + '()', 'Rename that sketch property.');
    }
  },

  millis() { return this._time; },

  toDataURL(type = 'image/png') {
    if (!this._inDraw) this._flush();
    if (!this.canvas || !this.canvas.toDataURL) throw new GrafikaError('E_NEEDS_BROWSER', 'toDataURL() needs a browser', 'Render in a browser or with the CLI: grafika-agent.mjs render.');
    if (this._backend.present) this._backend.present();
    return this.canvas.toDataURL(type, 0.95);
  },

  /* ------------------------- Parameter ------------------------- */
  setParams(values) {
    this.params = _resolveParams(this._handlers.params, Object.assign({}, this.params, values), this, this.params);
    if (!this._looping && this._backend) this.redraw();
    return this;
  },

  /* ------------------------- Scene inspection ------------------------- */
  // Wraps primitives on this instance only; ordinary sketches pay nothing.
  _enableTrace() {
    const self = this;
    const T = this._trace = {
      items: [], ops: {}, bg: null, depth: 0, total: 0,
      reset(bg) { this.items = []; this.ops = {}; this.total = 0; if (bg !== undefined) this.bg = bg; }
    };
    this._wrapped = {};
    for (const [name, d] of API) {
      if (!(d.category === '2d' || d.category === '3d' || name === 'image' || name === 'text') || /^begin|Vertex$|^vertex$|^endContour$/.test(name) || NOT_DRAWN.includes(name)) continue;
      const fn = this[name];
      this._wrapped[name] = this[name] = function (...a) {
        if (T.depth) return fn.apply(self, a);
        const segs = self._segs, si = segs.length - 1, li = Array.isArray(segs[si]) ? segs[si].length : segs[si] && segs[si].grad ? segs[si].tri.length : 0;
        const cmds = self._cmds3, ci = cmds.length, shape = name === 'endShape' && self._shape;
        T.depth++; T.rejected = false;
        let r;
        try { r = fn.apply(self, a); } finally { T.depth--; }
        if (T.rejected) return r; // call rejected by validation: not part of the scene
        const sameS = self._segs === segs, box = [Infinity, Infinity, -Infinity, -Infinity];
        const add = (x, y) => { if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; };
        for (let i = sameS ? Math.max(0, si) : 0; i < self._segs.length; i++) {
          const s = self._segs[i];
          if (Array.isArray(s)) for (let j = sameS && i === si ? li : 0; j < s.length; j += 6) add(s[j], s[j + 1]);
          else for (let j = sameS && i === si ? li : 0; j < s.tri.length; j += 4) add(s.tri[j], s.tri[j + 1]);
        }
        T.ops[name] = (T.ops[name] || 0) + 1; T.total++;
        if (T.items.length < 5000) {
          const it = { i: T.total - 1, op: name, args: shape ? ['<' + shape.count + ' vertex>'] :
            a.map(v => typeof v === 'number' ? _r1(v) : typeof v === 'string' ? v.slice(0, 60) : v instanceof Grafika ? '<graphics>' : v instanceof Mesh ? '<mesh ' + v.triangles + ' triangles>' : v && typeof v === 'object' ? '<image>' : v) };
          if (box[0] <= box[2]) it.box = box;
          if (self._cmds3.length > (self._cmds3 === cmds ? ci : 0)) it.cmds = self._cmds3.slice(self._cmds3 === cmds ? ci : 0);
          if (self._tag) it.tag = self._tag;
          if (!['image', 'sprite'].includes(name)) {
            if (self._doFill && !['line', 'point', 'line3D', 'path3D'].includes(name) && !(self._wire && d.category === '3d')) it.fill = self._fillG && name !== 'text' && d.category === '2d' ? self._fillG.label : _hex(self._fill);
            if (self._doStroke && (d.category === '2d' || ['line3D', 'path3D'].includes(name) || (self._wire && d.category === '3d' && name !== 'text3D'))) { it.stroke = self._strokeG ? self._strokeG.label : _hex(self._stroke); it.strokeWeight = _r1(self._sw); }
          }
          if (self._bm !== 'blend') it.blend = self._bm;
          T.items.push(it);
        }
        return r;
      };
    }
  },

  // Screen box of a 3D mesh: project the 8 corners of its bounding box.
  _screenBox(cmds) {
    const cam = this._lastCam;
    if (!cam) return null;
    const vp = M4.mul(cam.proj, cam.view), box = [Infinity, Infinity, -Infinity, -Infinity];
    let front = 0;
    const add = (m, x, y, z) => {
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w <= 0) return;
      front++;
      const sx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2 * this.width,
            sy = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2 * this.height;
      box[0] = Math.min(box[0], sx); box[1] = Math.min(box[1], sy); box[2] = Math.max(box[2], sx); box[3] = Math.max(box[3], sy);
    };
    for (const c of cmds) {
      if (c.pts) { for (let i = 0; i < c.pts.length; i += 3) add(vp, c.pts[i], c.pts[i + 1], c.pts[i + 2]); continue; }
      const m = M4.mul(vp, c.model), b = _bounds(c.geom);
      for (let i = 0; i < 8; i++) add(m, b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]);
    }
    return front ? box : null;
  },

  inspect({ items = 20, at } = {}) {
    const T = this._trace;
    if (!T) throw new GrafikaError('E_INSPECT_OFF', 'inspect() is not enabled', 'Create the sketch with the option { inspect: true } or run it through Grafika.run().');
    const W = this.width, H = this.height, out = [], colors = {}, hits = [];
    let off = 0, clipped = 0, u = null;
    for (const it of T.items) {
      const box = it.cmds ? this._screenBox(it.cmds) : it.box;
      const o = { i: it.i, op: it.op, ...(it.tag ? { tag: it.tag } : {}), args: it.args };
      if (box) {
        o.bbox = [_r1(box[0]), _r1(box[1]), _r1(box[2] - box[0]), _r1(box[3] - box[1])];
        const vis = box[2] > 0 && box[3] > 0 && box[0] < W && box[1] < H;
        if (!vis) { off++; o.visible = false; }
        else {
          if (box[0] < -0.5 || box[1] < -0.5 || box[2] > W + 0.5 || box[3] > H + 0.5) { clipped++; o.clipped = true; }
          const c = [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(W, box[2]), Math.min(H, box[3])];
          u = u ? [Math.min(u[0], c[0]), Math.min(u[1], c[1]), Math.max(u[2], c[2]), Math.max(u[3], c[3])] : c;
        }
      } else { off++; o.visible = false; }
      for (const k of ['fill', 'stroke']) if (it[k]) { o[k] = it[k]; colors[it[k]] = (colors[it[k]] || 0) + 1; }
      if (it.stroke) o.strokeWeight = it.strokeWeight;
      if (it.blend) o.blend = it.blend;
      if (at && box && at[0] >= box[0] && at[0] <= box[2] && at[1] >= box[1] && at[1] <= box[3]) hits.push(o);
      if (out.length < items) out.push(o);
    }
    const Li = this._lastLights;
    return {
      background: T.bg, total: T.total,
      ...(this._mode === '3d' && Li ? { lights: { on: Li.on, ambient: _hex(Li.ambient.map(v => Math.min(1, v))), directional: Li.dirs.length / 3, point: Li.ptIn.filter(v => v === -2).length, spot: Li.ptIn.filter(v => v !== -2).length, shadows: !!Li.shadow, hemisphere: Li.sky.some(v => v) || Li.ground.some(v => v), environment: this._env ? this._env.src.name || 'image' : null, fog: !!this._fog } } : {}), ops: Object.assign({}, T.ops), offCanvas: off, clipped,
      contentBBox: u && [_r1(u[0]), _r1(u[1]), _r1(u[2] - u[0]), _r1(u[3] - u[1])],
      colors: Object.entries(colors).sort((a, b) => b[1] - a[1]).slice(0, 12).map(e => e[0]),
      items: out, itemsOmitted: Math.max(0, T.total - out.length),
      // based on bounding boxes; the last one drawn (topmost) comes first
      ...(at ? { at: { point: at, count: hits.length, topFirst: hits.reverse().slice(0, 10) } } : {})
    };
  },

  stats(opts) {
    if (!this.canvas || typeof document === 'undefined' || this._backend.name === 'null') {
      throw new GrafikaError('E_NEEDS_BROWSER', 'stats() needs pixels (a browser)', 'Use inspect() in Node, or the CLI: grafika-agent.mjs render.');
    }
    if (!this._inDraw) this._flush();
    if (this._backend.present) this._backend.present();
    const s = _pixelStats(this.canvas, opts), k = this.width / s._w;
    if (s.contentBBox) s.contentBBox = s.contentBBox.map(v => _r1(v * k));
    delete s._w;
    return s;
  }
});

function _readCanvas(cv, maxSize) {
  const W = cv.naturalWidth || cv.width, H = cv.naturalHeight || cv.height, k = Math.min(1, maxSize / Math.max(W, H));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(cv, 0, 0, c.width, c.height);
  return { w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height).data };
}
function _pixelStats(cv, { maxSize = 1024 } = {}) {
  const { w, h, data } = _readCanvas(cv, maxSize), px = new Uint32Array(data.buffer), hist = new Map();
  let lum = 0, hash = 2166136261;
  for (let i = 0; i < px.length; i++) {
    const v = px[i];
    hist.set(v, (hist.get(v) || 0) + 1);
    hash = Math.imul(hash ^ v, 16777619); hash ^= hash >>> 15;
    const j = i * 4;
    lum += (0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2]) * data[j + 3] / 255;
  }
  const top = [...hist].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const hex = v => _hex([(v & 255) / 255, (v >>> 8 & 255) / 255, (v >>> 16 & 255) / 255, (v >>> 24) / 255]);
  const bg = top[0][0], b = [bg & 255, bg >>> 8 & 255, bg >>> 16 & 255, bg >>> 24];
  let n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j += 4) {
    if (Math.abs(data[j] - b[0]) + Math.abs(data[j + 1] - b[1]) + Math.abs(data[j + 2] - b[2]) + Math.abs(data[j + 3] - b[3]) > 6) {
      n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return {
    blank: n === 0, background: hex(bg), coverage: +(n / px.length).toFixed(4),
    contentBBox: n ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : null,
    uniqueColors: hist.size, dominant: top.map(([c, k]) => ({ color: hex(c), share: +(k / px.length).toFixed(4) })),
    meanLuminance: +(lum / px.length / 255).toFixed(4), hash: (hash >>> 0).toString(16).padStart(8, '0'), sampledAt: [w, h], _w: w
  };
}

/* ------------------------- Argument validation ------------------------- */
// Built once from the manifest. NaN/undefined/text passed as a number is reported
// instead of silently producing a blank canvas.
for (const [name, d] of API) {
  const fn = Grafika.prototype[name];
  const nums = [];
  d.params.forEach((p, i) => { if (p.type === 'number' && !p.rest) nums.push(i, p.optional ? 1 : 0); });
  const enumAt = [], objAt = [];
  d.params.forEach((p, i) => { if (p.type[0] === '{' && p.optional) objAt.push(i); });
  d.params.forEach((p, i) => { if (/^'/.test(p.type) && !['endShape', 'createCanvas', 'createGraphics'].includes(name)) enumAt.push([i, p.type.match(/'([^']+)'/g).map(s => s.slice(1, -1)), p.optional]); });
  const need = d.category === '3d' ? (NOT_DRAWN.includes(name) ? null : '3d') : d.category === '2d' || name === 'image' || name === 'text' ? '2d' : null;
  const colorish = d.params.some(p => p.type === 'Color') || name === 'directionalLight' || name === 'pointLight' || name === 'spotLight' || ['createMesh', 'hemisphereLight', 'fog', 'extrude', 'lathe', 'tube'].includes(name) || name === 'lerpColor' || /Gradient$/.test(name);
  const pure = d.returns === 'number' || d.returns === 'number[]';
  const maxArgs = d.params.some(p => p.rest) ? Infinity : d.params.length;
  const guarded = function (...a) {
    for (let i = 0; i < a.length; i++) if (typeof a[i] === 'symbol' || typeof a[i] === 'bigint') {
      this._issue('E_ARG', name, 'argument ' + (i + 1) + ' has type ' + typeof a[i] + '; call ignored', 'Signature: ' + d.signature);
      return pure ? NaN : this;
    }
    for (const i of objAt) {
      if (a[i] === null) a[i] = undefined;
      else if (a[i] !== undefined && typeof a[i] !== 'object') {
        this._issue('E_ARG', name, 'argument "' + d.params[i].name + '" must be an options object, got ' + String(a[i]).slice(0, 40) + '; options ignored', 'Signature: ' + d.signature);
        a[i] = undefined;
      }
    }
    if (a.length > maxArgs) {
      this._issue('W_ARGS', name, (a.length - maxArgs) + ' extra argument(s) ignored', 'Signature: ' + d.signature);
    }
    if (need && this._mode !== need) {
      this._issue(need === '2d' ? 'E_2D_IN_3D' : 'E_3D_IN_2D', name, name + '() only works in mode ' + need.toUpperCase() + ', this canvas is ' + this._mode.toUpperCase(),
        need === '2d' ? 'Draw 2D into a buffer: const pg = createGraphics(w, h); pg.' + name + '(...); then texture(pg) + plane(w, h).'
                      : 'Use createCanvas(w, h, "3d").');
      return this;
    }
    for (let k = 0; k < nums.length; k += 2) {
      const i = nums[k], v = a[i];
      if (typeof v === 'number' && v - v === 0) continue;
      if (v === undefined && nums[k + 1]) continue;
      if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v)) { a[i] = +v; continue; }
      this._issue('E_ARG', name, 'argument "' + d.params[i].name + '" must be a number, got ' + (typeof v === 'string' ? '"' + v + '"' : String(v)) + '; call ignored',
        'Signature: ' + d.signature);
      return pure ? NaN : this;
    }
    for (const [i, allowed, opt] of enumAt) {
      if (name === 'filter' && a[i] instanceof Shader) continue;
      if (a[i] === undefined && opt) continue;
      const low = typeof a[i] === 'string' ? a[i].toLowerCase() : a[i];
      if (allowed.includes(low)) { a[i] = low; continue; }
      this._issue('E_ARG', name, 'argument "' + d.params[i].name + '" is unknown: ' + String(a[i]) + '; call ignored', 'Options: ' + allowed.join(' | '));
      return this;
    }
    if (!colorish) return fn.apply(this, a);
    try { return fn.apply(this, a); }
    catch (e) {
      if (!(e instanceof GrafikaError) || e.reported) throw e;
      this._issue(e.code, name, e.message + '; call ignored', e.hint);
      return pure ? [0, 0, 0, 255] : d.returns === 'Gradient' ? [0, 0, 0, 0] : d.returns === 'Mesh' ? null : this; // fallback: transparent
    }
  };
  Object.defineProperty(guarded, 'name', { value: name });
  Object.defineProperty(Grafika.prototype, name, { value: guarded, writable: true, configurable: true });
}

/* ------------------------- Parameter sketch ------------------------- */
// params: { n: 40 } or { n: { type, default, min, max, step, options, description } }
function _paramSchema(def) {
  const out = {};
  for (const [k, v] of Object.entries(def || {})) {
    const full = v && typeof v === 'object' && !Array.isArray(v);
    const p = full ? Object.assign({}, v) : { default: v };
    if (!p.type) p.type = p.options ? 'choice' : typeof p.default === 'boolean' ? 'boolean' : typeof p.default === 'number' ? 'number' : 'string';
    if (p.default === undefined) p.default = p.options ? p.options[0] : p.type === 'boolean' ? false : p.min !== undefined ? p.min : p.type === 'string' ? '' : p.type === 'color' ? '#000000' : 0;
    out[k] = p;
  }
  return out;
}
function _resolveParams(def, given, g, prev) {
  const schema = _paramSchema(def), out = {};
  const bad = (k, msg, hint) => g._issue('E_PARAM', 'params.' + k, msg, hint);
  for (const k of Object.keys(given || {})) {
    if (!Object.prototype.hasOwnProperty.call(schema, k)) bad(k, 'parameter "' + k + '" is not declared', 'Available: ' + (Object.keys(schema).join(', ') || '(none)') + '.');
  }
  for (const [k, p] of Object.entries(schema)) {
    let v = given && given[k] !== undefined ? given[k] : p.default, err = null;
    if (p.type === 'number' || p.type === 'int') {
      if (typeof v === 'string' && v.trim() !== '') v = +v;
      if (!Number.isFinite(v)) err = 'must be a number';
      else if (p.type === 'int' && !Number.isInteger(v)) err = 'must be an integer';
      else if (v < p.min || v > p.max) err = 'is outside the range ' + (p.min ?? '-∞') + '..' + (p.max ?? '∞');
    } else if (p.type === 'boolean') {
      if (v === 'true') v = true; else if (v === 'false') v = false;
      if (typeof v !== 'boolean') err = 'must be true/false';
    } else if (p.type === 'choice') {
      const hit = p.options.find(o => o === v || String(o) === String(v));
      if (hit === undefined) err = 'must be one of ' + p.options.join(' | '); else v = hit;
    } else if (p.type === 'color') {
      try { parseColorArgs([v]); } catch (e) { err = 'is not a valid color'; }
    }
    if (err) { bad(k, k + ' = ' + JSON.stringify(given && given[k] !== undefined ? given[k] : p.default) + ' ' + err + (prev ? '; the old value is kept' : '; using the default'), 'Default: ' + JSON.stringify(p.default)); v = prev && prev[k] !== undefined ? prev[k] : p.default; }
    out[k] = v;
  }
  return out;
}

// Shared preparation of Grafika.sketch() and Grafika.run().
function _prepare(g, def, opts) {
  g._handlers = def;
  if (def.params || opts.params) g.params = _resolveParams(def.params, opts.params, g);
  for (const [k, v] of Object.entries(def)) {
    if (typeof v !== 'function' || HANDLERS.includes(k)) continue;
    if (P5_HANDLERS.includes(k)) g._issue('W_HANDLER', k, k + ' is never called by the library', HINTS[k]);
    if (API.has(k) || k in g) g._issue('W_SHADOW', k, 'function ' + k + ' in the sketch definition clashes with a library name and is not attached', 'Rename it.');
    else g[k] = v; // helper functions in the sketch definition can be called as this.name()
  }
  if (opts.global) g._exposeGlobals();
}
function _needCanvas(g) {
  if (!g._backend) g._fail('setup', new GrafikaError('E_NO_CANVAS', 'there is no canvas after setup()', 'Call this.createCanvas(width, height) in setup().'));
}

/* =========================================================================
 * RUNNER SKETCH & EKSPOR
 * ========================================================================= */
Grafika.sketch = function (def, opts = {}) {
  const g = new Grafika(opts);
  if (Grafika._capture) { Grafika._capture.push({ def, opts }); return g; } // used by the CLI: capture, do not run
  // setup() may be async (e.g. await loadImage): the loop starts after it finishes.
  const start = () => {
    let r;
    try {
      _prepare(g, def, opts);
      r = def.setup ? def.setup.call(g, g) : undefined;
    } catch (e) { g._fail('setup', e); return; }
    const go = () => { if (g._removed) return; _needCanvas(g); if (!g._failed) g._startLoop(); };
    if (r && typeof r.then === 'function') {
      r.then(go, e => g._fail('setup', e));
    } else go();
  };
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', start);
  } else if (typeof document !== 'undefined') {
    start();
  }
  return g;
};

/*
 * Run a sketch deterministically and return a JSON report.
 * Virtual time, seeded Math.random/random/noise, no requestAnimationFrame.
 * The 'null' backend (default in Node) only records the scene: no browser, no GPU.
 * The whole result can be passed to JSON.stringify; the instance is report.sketch (non-enumerable).
 */
// Math.random is replaced while any run() is active; each synchronous part uses its own run's
// generator, so parallel run() calls do not affect each other.
const _rand = { active: 0, real: null, current: null };
function _withRandom(rng, fn) {
  const before = _rand.current;
  _rand.current = rng;
  try { return fn(); } finally { _rand.current = before; }
}

Grafika.run = async function (def, opts = {}) {
  const { fps = 60, seed = 1, pixels = true, items = 20, at, capture = [], onFrame, ...rest } = opts;
  const want = new Set(capture), frames = Math.max(opts.frames || 1, ...capture);
  delete rest.frames;
  const hasDom = typeof document !== 'undefined';
  const backend = rest.backend || (hasDom ? 'auto' : 'null');
  const g = new Grafika(Object.assign({ pixelDensity: 1 }, rest, { backend, inspect: true, _manual: true, _dt: 1000 / fps }));
  const dt = 1000 / fps, rng = mulberry32(seed ^ 0x9E3779B9), captured = [], shots = [];
  if (!_rand.active++) { _rand.real = Math.random; Math.random = () => (_rand.current || rng)(); }
  let stats = null, scene = null;
  try {
    g.randomSeed(seed); g.noiseSeed(seed);
    let phase = 'setup';
    try {
      _prepare(g, def, rest);
      if (def.setup) await _withRandom(rng, () => def.setup.call(g, g));
      _needCanvas(g);
      for (let i = 0; g._backend && !g._backend.ready && !g._failed; i++) { // WebGPU becomes ready asynchronously
        if (i > 1000) throw new GrafikaError('E_BACKEND_TIMEOUT', 'the backend was not ready within 10 seconds', 'Try backend "webgl".');
        await new Promise(r => setTimeout(r, 10));
      }
      phase = 'draw';
      for (let i = 0; i < frames && !g._failed && !g._removed; i++) {
        if (i > 0 && (!g._looping || !def.draw)) break; // noLoop() or a static sketch: one frame
        _withRandom(rng, () => g._safeFrame(i * dt, true));
        if (onFrame && !g._failed) {
          if (g._backend.headless) await g._backend.readback();
          if (g._backend.present) g._backend.present();
          if (await onFrame(g.canvas, i, g) === false) break;
        }
        if (want.has(g.frameCount) && !g._failed) {
          const c = { frame: g.frameCount, ms: Math.round(i * dt), shapes: g._trace.total };
          if (g._backend.name !== 'null') {
            if (g._backend.headless) await g._backend.readback();
            const shot = document.createElement('canvas');
            shot.width = g.canvas.width; shot.height = g.canvas.height;
            shot.getContext('2d').drawImage(g.canvas, 0, 0);
            const p = _pixelStats(shot, { maxSize: 512 });
            c.coverage = p.coverage; c.hash = p.hash;
            if (shots.length) c.changed = Grafika.compare(shots[shots.length - 1].canvas, shot, { maxSize: 512 }).mismatch;
            shots.push({ frame: g.frameCount, canvas: shot });
          }
          captured.push(c);
        }
      }
    } catch (e) { g._fail(phase, e); }
    if (g._backend && !g._failed) {
      scene = g.inspect({ items, at }); if (g._mode === '3d') g._hdrTone();
      const T = g._trace;
      const hasError = g.diagnostics.some(d => d.severity === 'error'); // the root cause was already reported
      if (!scene.total && !(g._env && g._env.background && g._mode === '3d')) { if (!hasError) g._issue('W_NOTHING_DRAWN', null, 'the last frame drew nothing', 'Check the conditions in draw(); background() discards what was drawn before it in the same frame.'); }
      else if (scene.total && T.total === T.items.length && scene.offCanvas === scene.total) {
        g._issue('W_OFF_CANVAS', null, 'all ' + scene.total + ' shape(s) are outside the canvas ' + g.width + 'x' + g.height + ' or have no fill/stroke',
          g._mode === '3d' ? '3D mode: origin in the center, y up.' : '2D mode: origin top left, y down. Check translate() and noFill()+noStroke().');
      }
      if (g._backend.headless) await g._backend.readback();
      if (capture.length > 1) {
        if (captured.length < want.size) g._issue('W_STATIC', null, 'stopped at frame ' + g.frameCount + '; ' + (want.size - captured.length) + ' requested frame(s) missing', 'Remove noLoop() if this sketch is an animation.');
        else if (shots.length > 1 && shots.every((_, i) => !i || captured[i].changed === 0)) g._issue('W_STATIC', null, 'all captured frames are identical', 'Move something with this.frameCount or this.millis().');
      }
      if (pixels && g._backend.name !== 'null') {
        stats = g.stats();
        if (stats.blank && scene.total) g._issue('W_BLANK', null, 'the render is a single flat color (' + stats.background + ')', 'The shapes may match the background, have alpha 0, or be covered by another shape.');
      }
    }
  } finally { if (!--_rand.active) { Math.random = _rand.real; _rand.current = null; } }
  const report = {
    schema: 'grafika.report/1', ok: !g.error && !g.diagnostics.some(d => d.severity === 'error'),
    version: Grafika.version, backend: g._backend ? g._backend.name : null,
    canvas: g.canvas ? { width: g.width, height: g.height, pixelDensity: g._density, mode: g._mode } : null,
    frames: g.frameCount, seed, params: g.params, error: g.error, diagnostics: g.diagnostics,
    scene, pixels: stats, ...(capture.length ? { captured } : {}), saved: g._saved, approximations: [...g._approx]
  };
  Object.defineProperty(report, 'sketch', { value: g, enumerable: false });
  if (g._svg && !g.error) Object.defineProperty(report, 'svg', { value: g.toSVG(), enumerable: false });
  Object.defineProperty(report, 'captures', { value: shots, enumerable: false }); // [{ frame, canvas }]
  return report;
};

/* Video export: each frame is rendered at virtual time and then encoded, so no frame is
 * dropped however heavy the sketch is. WebM (VP9/VP8) is written here, without other libraries. */
const _ebml = (() => {
  const num = (v, n) => { const a = new Uint8Array(n); for (let i = n - 1; i >= 0; i--) { a[i] = v % 256; v = Math.floor(v / 256); } return a; };
  const id = (h) => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
  const cat = (L) => { const o = new Uint8Array(L.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of L) { o.set(a, i); i += a.length; } return o; };
  const el = (h, body) => { const b = body instanceof Uint8Array ? body : Array.isArray(body) ? cat(body) : typeof body === 'string' ? new TextEncoder().encode(body) : num(body, 8), z = num(b.length, 8); z[0] = 1; return cat([id(h), z, b]); };
  const f64 = (v) => { const a = new Uint8Array(8); new DataView(a.buffer).setFloat64(0, v); return a; };
  return { num, cat, el, f64 };
})();
function _webm(chunks, w, h, fps, codec) {
  const { num, cat, el, f64 } = _ebml, ms = (us) => Math.round(us / 1000), G = [];
  for (const c of chunks) { if (c.key || !G.length || ms(c.t) - G[G.length - 1].t > 30000) G.push({ t: ms(c.t), list: [] }); G[G.length - 1].list.push(c); }
  const head = el('1A45DFA3', [el('4286', 1), el('42F7', 1), el('42F2', 4), el('42F3', 8), el('4282', 'webm'), el('4287', 4), el('4285', 2)]);
  const info = el('1549A966', [el('2AD7B1', 1000000), el('4D80', 'grafika.js'), el('5741', 'grafika.js'), el('4489', f64(chunks.length * 1000 / fps))]);
  const tracks = el('1654AE6B', el('AE', [el('D7', 1), el('73C5', 1), el('83', 1), el('86', codec), el('23E383', Math.round(1e9 / fps)), el('E0', [el('B0', w), el('BA', h)])]));
  const clusters = G.map(g => el('1F43B675', [el('E7', g.t), ...g.list.map(c => el('A3', cat([Uint8Array.from([0x81]), num((ms(c.t) - g.t + 65536) % 65536, 2), Uint8Array.from([c.key ? 0x80 : 0]), c.data])))]));
  const cues = (pos) => el('1C53BB6B', G.map((g, i) => el('BB', [el('B3', g.t), el('B7', [el('F7', 1), el('F1', pos[i])])])));
  let at = info.length + tracks.length + cues(G.map(() => 0)).length; const pos = clusters.map(c => { const p = at; at += c.length; return p; });
  return cat([head, el('18538067', [info, tracks, cues(pos), ...clusters])]); // the index size is fixed because every number uses 8 bytes
}
Grafika.video = async function (def, opts = {}) {
  const { seconds = 4, fps = 30, bitrate, onProgress, ...rest } = opts, total = Math.round(seconds * fps);
  if (!(total >= 1 && total <= 36000 && fps > 0 && fps <= 120)) throw new GrafikaError('E_VIDEO', 'unreasonable video length: ' + seconds + ' seconds at ' + fps + ' fps', 'At most 36,000 frames and 120 fps.');
  if (typeof VideoEncoder === 'undefined') throw new GrafikaError('E_VIDEO', 'this browser has no VideoEncoder', 'Use a recent Chrome/Edge/Safari/Firefox over https or localhost, or the CLI: grafika-agent.mjs video sketch.js.');
  const chunks = []; let enc = null, codec = null, err = null, W = 0, H = 0;
  const report = await Grafika.run(def, { items: 5, ...rest, fps, frames: total, onFrame: async (canvas, i) => {
    if (!enc) {
      W = canvas.width; H = canvas.height;
      const rate = bitrate || Math.min(40e6, Math.max(1e6, W * H * fps * 0.12));
      for (const [c, id] of [['vp09.00.51.08', 'V_VP9'], ['vp8', 'V_VP8']]) {
        const cfg = { codec: c, width: W, height: H, bitrate: rate, framerate: fps, latencyMode: 'quality' };
        if ((await VideoEncoder.isConfigSupported(cfg).catch(() => ({}))).supported) {
          enc = new VideoEncoder({ output: (q) => { const data = new Uint8Array(q.byteLength); q.copyTo(data); chunks.push({ t: q.timestamp, key: q.type === 'key', data }); }, error: (e) => { err = e; } });
          enc.configure(cfg); codec = id; break;
        }
      }
      if (!enc) throw new GrafikaError('E_VIDEO', 'the video encoder does not accept the size ' + W + 'x' + H, 'Reduce the canvas size or pixelDensity; usually at most 4096 px per side.');
    }
    if (err) throw new GrafikaError('E_VIDEO', 'video encoding failed: ' + err.message, 'Reduce the canvas size or the duration.');
    if (canvas.width !== W || canvas.height !== H) throw new GrafikaError('E_VIDEO', 'the canvas size changed during the video', 'Do not call resizeCanvas() while recording.');
    const f = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
    enc.encode(f, { keyFrame: i % Math.max(1, Math.round(fps * 2)) === 0 }); f.close();
    while (enc.encodeQueueSize > 4 && !err) await new Promise(r => setTimeout(r, 1));
    if (onProgress) onProgress((i + 1) / total);
  } });
  if (enc && !err && enc.state === 'configured') await enc.flush().catch(e => { err = e; });
  if (enc && enc.state !== 'closed') enc.close();
  if (err && !report.error) throw new GrafikaError('E_VIDEO', 'video encoding failed: ' + err.message, '');
  let blob = null;
  if (chunks.length && !report.error) {
    blob = new Blob([_webm(chunks, W, H, fps, codec)], { type: 'video/webm' });
    report.video = { width: W, height: H, fps, frames: chunks.length, seconds: +(chunks.length / fps).toFixed(3), codec: codec.slice(2), bytes: blob.size };
    if (chunks.length < total) report.diagnostics.push({ severity: 'warning', code: 'W_STATIC', api: 'video', message: 'only ' + chunks.length + ' of ' + total + ' frame(s); the sketch stopped (noLoop)', hint: 'Remove noLoop() if this sketch is an animation.', at: null, frame: chunks.length, count: 1 });
  }
  return { blob, report };
};

// The sketch parameter schema as JSON.
Grafika.paramsOf = (def) => _paramSchema(def.params);

// Documentation that always matches the code: api() is short, api('circle') is detailed.
Grafika.api = (name) => {
  if (name === undefined) {
    return {
      version: Grafika.version, handlers: HANDLERS.slice(), properties: API_PROPS.slice(), constants: API_CONSTS.slice(),
      methods: [...API.values()].map(({ name, category, signature, returns, description }) => ({ name, category, signature, returns, description }))
    };
  }
  return API.has(name) ? Object.assign({}, API.get(name)) : { error: 'E_UNKNOWN_API', name, hint: _suggest(name) || 'See Grafika.api() for the full list.' };
};

// Compare two canvases/images of the same size (visual regression).
Grafika.compare = (a, b, { threshold = 8, maxSize = 4096 } = {}) => {
  const A = _readCanvas(a, maxSize), B = _readCanvas(b, maxSize);
  if (A.w !== B.w || A.h !== B.h) return { same: false, sizeMatch: false, sizeA: [A.w, A.h], sizeB: [B.w, B.h], mismatch: 1, bbox: null };
  let n = 0, max = 0, x0 = A.w, y0 = A.h, x1 = -1, y1 = -1;
  for (let i = 0; i < A.data.length; i += 4) {
    const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i+1] - B.data[i+1]), Math.abs(A.data[i+2] - B.data[i+2]), Math.abs(A.data[i+3] - B.data[i+3]));
    if (d > max) max = d;
    if (d > threshold) {
      n++; const p = i / 4, x = p % A.w, y = (p - x) / A.w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { same: n === 0, sizeMatch: true, mismatch: +(n / (A.w * A.h)).toFixed(6), maxDelta: max, bbox: n ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : null };
};
Grafika.Error = GrafikaError;
Grafika.Mesh = Mesh;
// Read .hdr/.exr into linear numbers, without a GPU.
Grafika.parseHDR = async (buf) => { let o = null; await _readHDR(ArrayBuffer.isView(buf) ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf, (width, height) => { o = { width, height, data: new Float32Array(width * height * 3) }; return (y, r) => o.data.set(r, y * width * 3); }); return o; };
Grafika.parseOBJ = _parseOBJ; // OBJ text -> data for createMesh()

Grafika.version = '1.0.0';
Grafika._pack2DSegments = pack2DSegments; // internal, for tests
Grafika._GPUBackend = GPUBackend;         // internal, for tests
Grafika._parsers = { gltf: _loadGLTF, font: async (b) => new Outline(await _unwoff(b)) }; // internal, for test/fuzz.mjs
Grafika._withDpi = _withDpi;               // internal, used by the CLI
Grafika.Mat4 = M4;
Grafika.color = (...a) => parseColorArgs(a).map(v => Math.round(v * 255));
Grafika.noise = (x, y = 0, z = 0) => perlin(x, y, z);
Grafika.noiseSeed = noiseSeedGlobal;
Grafika.webgpuSupported = () => GPUBackend.supported();
Grafika.geometry = { box: boxGeometry, sphere: sphereGeometry, plane: planeGeometry, torus: torusGeometry, cylinder: cylinderGeometry };

Grafika.Grafika = Grafika.default = Grafika; // the same names as the ES module and the types
return Grafika;
});

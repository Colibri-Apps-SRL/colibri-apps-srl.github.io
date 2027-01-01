// The live surface: a board of blocks that rises into whatever the page is about. WebGL 2, no library.
//   const s = Surface(canvas, { dark, widest: () => 1500, words: ['DISCO', 'BALL'], hello: ['HELLO', 'WORLD'] }); s.show('ski'); s.word(['SOUP']); s.point(x, y); s.tap(x, y)
// It draws only while something moves, and it moves only when the visitor does something.
// Where the browser has no 3D graphics (some app viewers, a blocked graphics card), the processor draws the same picture on a flat canvas.
window.Surface = (canvas, options = {}) => {
  const M = window.MOUNTAIN; const C = M.cols; const R = M.rows; const N = C * R;
  const gl = options.flat ? null : canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  const flat = gl ? null : canvas.getContext('2d', { alpha: false }); if (!gl && !flat) return null;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const random = (seed) => { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const grain = (() => { const r = random(5); return Float32Array.from({ length: N }, r); })();
  const LOGO = ['#033896', '#3b2f9b', '#68268f', '#af0662', '#da1f65', '#da2220', '#ff731f', '#ffba0d', '#fcd535', '#9ec907', '#00bc8b', '#24aad3', '#1c5fa6'].map(hex);

  // ---- What the surface can become. Each scene fills heights (in blocks) and colors, and says where the camera stands.
  const H = new Float32Array(N); const K = new Float32Array(N * 3);
  const set = (i, h, c) => { H[i] = h; K[i * 3] = c[0]; K[i * 3 + 1] = c[1]; K[i * 3 + 2] = c[2]; };
  const tall = () => canvas.clientWidth / canvas.clientHeight < 0.8;
  let words = options.words ?? ['DISCO', 'BALL']; const hello = options.hello ?? ['HELLO', 'WORLD'];
  const letters = document.createElement('canvas'); const pen = letters.getContext('2d', { willReadFrequently: true });
  function write(lines, width, height, stretch) { // text as heights: how much of each block a letter covers
    const S = 4; letters.width = C * S; letters.height = R * S; pen.clearRect(0, 0, C * S, R * S); pen.fillStyle = '#000'; pen.textAlign = 'center'; pen.textBaseline = 'alphabetic';
    const font = (px) => { pen.font = `800 ${px}px Archivo, "Arial Black", sans-serif`; if ('fontStretch' in pen) pen.fontStretch = stretch; };
    font(100); const wide = Math.max(...lines.map((l) => pen.measureText(l).width)) / 100; const px = Math.min((width * S) / wide, (height * S) / (lines.length * 0.92 - 0.2)); font(px);
    lines.forEach((l, k) => pen.fillText(l, (C * S) / 2, (R * S) / 2 + (k - (lines.length - 1) / 2) * px * 0.92 + px * 0.35));
    const d = pen.getImageData(0, 0, C * S, R * S).data; const out = new Float32Array(N);
    for (let j = 0; j < R; j += 1) for (let i = 0; i < C; i += 1) { let a = 0; for (let y = 0; y < S; y += 1) for (let x = 0; x < S; x += 1) a += d[((j * S + y) * C * S + i * S + x) * 4 + 3]; out[j * C + i] = a / (255 * S * S); }
    return out;
  }
  // Folded planes in the colors of the logo: a loose net of points, each triangle one color.
  const folds = (() => {
    const r = random(23); const gx = 13; const gy = 9; const p = [];
    for (let j = 0; j <= gy; j += 1) for (let i = 0; i <= gx; i += 1) { const x = (i / gx - 0.5 + (r() - 0.5) * 0.055) * C; const y = (j / gy - 0.5 + (r() - 0.5) * 0.075) * R; const near = 1 - smooth(0.05, 0.31, Math.abs((y / R) + (x / C) * 0.42 + 0.02)) * 1.0; const end = 1 - smooth(0.30, 0.46, Math.abs(x / C)); p.push([x, y, near * end * (3 + r() * 21)]); }
    const tri = []; for (let j = 0; j < gy; j += 1) for (let i = 0; i < gx; i += 1) { const a = j * (gx + 1) + i; const b = a + 1; const c = a + gx + 1; const d = c + 1; (r() < 0.5 ? [[a, b, c], [b, d, c]] : [[a, b, d], [a, d, c]]).forEach((t) => { const m = t.reduce((s, q) => s + p[q][0], 0) / 3 / C + 0.5; const up = t.reduce((s, q) => s + p[q][2], 0) / 3; tri.push({ t: t.map((q) => p[q]), up, c: LOGO[clamp(Math.floor(((m - 0.16) / 0.68) * LOGO.length + (r() - 0.5) * 2.6), 0, LOGO.length - 1)] }); }); }
    const h = new Float32Array(N); const c = new Array(N).fill(null);
    for (const { t: [a, b, d], up, c: color } of tri) { const den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]); const x0 = Math.min(a[0], b[0], d[0]); const x1 = Math.max(a[0], b[0], d[0]); const y0 = Math.min(a[1], b[1], d[1]); const y1 = Math.max(a[1], b[1], d[1]);
      for (let j = Math.max(0, Math.floor(y0 + R / 2)); j < Math.min(R, y1 + R / 2 + 1); j += 1) for (let i = Math.max(0, Math.floor(x0 + C / 2)); i < Math.min(C, x1 + C / 2 + 1); i += 1) { const x = i + 0.5 - C / 2; const y = j + 0.5 - R / 2; const u = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / den; const v = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / den; if (u >= -1e-3 && v >= -1e-3 && u + v <= 1.001) { h[j * C + i] = u * a[2] + v * b[2] + (1 - u - v) * d[2]; c[j * C + i] = up > 3.4 ? color : null; } } }
    const seen = new Uint8Array(N); h.forEach((q, n) => { seen[n] = q !== 0 || c[n] ? 1 : 0; }); // a block between two triangles takes after its neighbor
    for (let n = 1; n < N - 1; n += 1) if (!seen[n] && h[n - 1] > 0 && h[n + 1] > 0) { h[n] = (h[n - 1] + h[n + 1]) / 2; c[n] = c[n - 1]; }
    return { h, c };
  })();
  const land = Uint8Array.from(atob(M.data), (x) => x.charCodeAt(0));

  const SCENES = {
    studio: {
      ground: ['#ffffff', '#111216'], shade: ['#a394b8', '#15131f'], view: () => ({ wide: tall() ? 74 : 128, pitch: 34, turn: -20, y: tall() ? 0.74 : 0.7, z: 5 }),
      fill(dark) { const flat = hex(dark ? '#24262d' : '#f1f1f4'); for (let i = 0; i < N; i += 1) set(i, folds.h[i], folds.c[i] ? folds.c[i].map((v) => clamp(v * (0.96 + grain[i] * 0.08))) : flat); },
    },
    ski: {
      ground: ['#ffdfc0', '#2a1737'], shade: ['#a5668f', '#4a2768'], view: () => ({ wide: tall() ? 92 : 160, pitch: 25, turn: 16, y: tall() ? 0.76 : 0.7, z: 17 }),
      fill(dark) {
        const [snow, warm, deep, tree, line] = (dark ? ['#ffd3a8', '#f5a88c', '#c96a86', '#3b1f55', '#ffc61a'] : ['#fffaf2', '#f9d3c2', '#dd9fae', '#4a2a5e', '#ffc61a']).map(hex);
        const at = (i) => land[i] >> 1;
        for (let j = 0; j < R; j += 1) for (let i = 0; i < C; i += 1) {
          const k = j * C + i; const e = at(k) / 127; const steep = Math.hypot(at(j * C + Math.min(C - 1, i + 1)) - at(j * C + Math.max(0, i - 1)), at(Math.min(R - 1, j + 1) * C + i) - at(Math.max(0, j - 1) * C + i)) / 14;
          const run = land[k] & 1; const forest = !run && e < 0.66 && grain[k] < 0.4 * (1 - smooth(0.36, 0.66, e));
          const face = (at(j * C + Math.max(0, i - 2)) - at(j * C + Math.min(C - 1, i + 2))) / 26; const s = clamp(steep * 0.35 - face * 0.9 + (grain[k] - 0.5) * 0.14);
          set(k, 1 + e * 42 + (forest ? 1.1 : run ? 0.35 : 0), run ? line : forest ? tree : s < 0.3 ? snow : s < 0.62 ? warm : deep);
        }
      },
    },
    mizerie: {
      ground: ['#1b0c1e', '#1b0c1e'], shade: ['#0a030c', '#0a030c'], view: () => ({ wide: tall() ? 74 : 142, pitch: 54, turn: -7, y: tall() ? 0.74 : 0.665, z: 2 }),
      fill() {
        const t = tall(); const w = t ? 58 : 92; const h = t ? 34 : 40; const text = write(words, w, h, 'normal'); const [low, face, bulb, panel] = ['#2d1633', '#fff4e4', '#ffc933', '#3f2148'].map(hex);
        const bx = Math.round(w / 2 + 6); const by = Math.round(h / 2 + 8);
        for (let j = 0; j < R; j += 1) for (let i = 0; i < C; i += 1) {
          const k = j * C + i; const x = i - C / 2; const y = j - R / 2; const a = text[k]; const inside = Math.abs(x) < bx + 3 && Math.abs(y) < by + 3;
          const beat = (q) => (((q + 600) % 6) + 6) % 6 < 2; // a bulb is two blocks by two, one every six
          const lit = (Math.abs(Math.abs(y + 0.5) - by) < 1 && Math.abs(x) <= bx && beat(x + bx)) || (Math.abs(Math.abs(x + 0.5) - bx) < 1 && Math.abs(y) <= by && beat(y + by));
          set(k, a > 0.4 ? 5.2 : lit ? 3.4 : inside ? 1.6 : grain[k] * 0.7, a > 0.4 ? face : lit ? bulb : inside ? panel : low);
        }
      },
    },
    hello: {
      ground: ['#ffffff', '#111216'], shade: ['#a394b8', '#15131f'], view: () => ({ wide: tall() ? 72 : 126, pitch: 54, turn: -9, y: tall() ? 0.74 : 0.70, z: 2, whole: true }), // whole: both words fit in the window
      fill(dark) { const text = write(hello, tall() ? 58 : 88, tall() ? 40 : 46, 'normal'); const flat = hex(dark ? '#24262d' : '#f1f1f4'); for (let j = 0; j < R; j += 1) for (let i = 0; i < C; i += 1) { const k = j * C + i; const w = tall() ? 58 : 96; const at = clamp((i - C / 2 + w / 2 + (j - R / 2) * 0.45) / w, 0, 0.999); set(k, text[k] > 0.4 ? 5.5 : 0.6 * grain[k], text[k] > 0.4 ? LOGO[Math.floor(at * LOGO.length)] : flat); } },
    },
  };

  // ---- Drawing: one box, 14,400 times.
  const live = new Float32Array(N * 4); const paint = new Uint8Array(N * 4); let draw;
  if (gl) {
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `
      layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 a; layout(location=3) in vec3 c;
      uniform mat4 m; uniform vec2 g; uniform float off; out vec3 vc; out vec2 uv; out float down; flat out vec3 vn; out float sh; out float ao; out float edge;
      void main(){ float i=float(gl_InstanceID); vec2 q=vec2(mod(i,g.x),floor(i/g.x))+.5-g*.5;
        float y=p.y>0.0?a.x:-9.0; vec3 w=vec3(q.x+p.x,y,q.y+p.z); down=a.x-y; uv=p.xz; vn=n; sh=a.y; ao=a.z; vc=c;
        edge=smoothstep(.62,1.0,length(q/(g*.5))); gl_Position=m*vec4(w,1); gl_Position.y+=off*gl_Position.w; }`));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
      in vec3 vc; in vec2 uv; in float down; flat in vec3 vn; in float sh; in float ao; in float edge; uniform vec3 ground, shade; uniform float glow; out vec4 o;
      void main(){ vec3 c; float dark;
        if(vn.y>.5){ vec2 e=abs(uv)*2.0; float rim=smoothstep(.80,1.0,max(e.x,e.y)); dark=(1.0-sh)*.62+(1.0-ao)*.55; c=mix(vc,vc*shade*1.25,clamp(dark,0.,1.)); c+=rim*(.05+.06*sh)*(uv.x>uv.y?1.0:-.4); c=mix(c,vc*shade,smoothstep(.90,.97,max(e.x,e.y))*.42); }
        else { float side=vn.x>.5?.30:vn.z>.5?.52:.72; dark=side+smoothstep(0.0,9.0,down)*.42; c=mix(vc,vc*shade*1.1,clamp(dark,0.,1.)); c+=(1.0-smoothstep(0.0,.16,down))*.07; }
        o=vec4(mix(c,ground,edge),1); }`));
    gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const box = []; const face = (a, b, c, d, n) => [a, b, c, a, c, d].forEach((p) => box.push(...p, ...n));
    const [l, r, t, b, f, k] = [-0.5, 0.5, 0.5, -0.5, 0.5, -0.5];
    face([l, t, f], [r, t, f], [r, t, k], [l, t, k], [0, 1, 0]); face([l, b, f], [r, b, f], [r, t, f], [l, t, f], [0, 0, 1]); face([r, b, f], [r, b, k], [r, t, k], [r, t, f], [1, 0, 0]); face([l, b, k], [l, b, f], [l, t, f], [l, t, k], [-1, 0, 0]);
    gl.bindVertexArray(gl.createVertexArray());
    const buffer = (data, use) => { const x = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, x); gl.bufferData(gl.ARRAY_BUFFER, data, use); return x; };
    buffer(new Float32Array(box), gl.STATIC_DRAW); [0, 1].forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); });
    const liveB = buffer(live, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
    const paintB = buffer(paint, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.UNSIGNED_BYTE, true, 4, 0); gl.vertexAttribDivisor(3, 1);
    const U = Object.fromEntries(['m', 'g', 'off', 'ground', 'shade'].map((n) => [n, gl.getUniformLocation(program, n)]));
    draw = () => {
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...now.ground, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, liveB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, live); gl.bindBuffer(gl.ARRAY_BUFFER, paintB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, paint);
      gl.uniformMatrix4fv(U.m, false, matrix.m); gl.uniform2f(U.g, C, R); gl.uniform1f(U.off, matrix.off); gl.uniform3f(U.ground, ...now.ground); gl.uniform3f(U.shade, ...now.shade);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, box.length / 6, N);
    };
  } else draw = processor();

  // The same blocks without a graphics card: filled one by one, the farthest first. Coarser while it moves, twice as fine at rest.
  function processor() {
    const sheet = document.createElement('canvas'); const ink = sheet.getContext('2d'); let img = null; let px = null; let W = 0; let Hh = 0; let L = null; let Q = null;
    const quad = (x0, y0, x1, y1, x2, y2, x3, y3, color) => {
      const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2, y3) - 0.5)); const end = Math.min(Hh - 1, Math.ceil(Math.max(y0, y1, y2, y3) - 0.5) - 1); if (end < top) return;
      for (let y = top; y <= end; y += 1) { L[y] = 1e9; Q[y] = -1e9; }
      edge(x0, y0, x1, y1, top, end); edge(x1, y1, x2, y2, top, end); edge(x2, y2, x3, y3, top, end); edge(x3, y3, x0, y0, top, end);
      for (let y = top; y <= end; y += 1) { const l = Math.max(0, Math.ceil(L[y] - 0.5)); const r = Math.min(W, Math.ceil(Q[y] - 0.5)); const o = y * W; for (let x = l; x < r; x += 1) px[o + x] = color; }
    };
    const edge = (ax, ay, bx, by, top, end) => {
      if (ay > by) { let s = ax; ax = bx; bx = s; s = ay; ay = by; by = s; } const y0 = Math.max(top, Math.ceil(ay - 0.5)); const y1 = Math.min(end, Math.ceil(by - 0.5) - 1); if (y1 < y0) return;
      const k = (bx - ax) / (by - ay); let x = ax + (y0 + 0.5 - ay) * k; for (let y = y0; y <= y1; y += 1) { if (x < L[y]) L[y] = x; if (x > Q[y]) Q[y] = x; x += k; }
    };
    let s0 = 0; let s1 = 0; let s2 = 0; let g0 = 0; let g1 = 0; let g2 = 0;
    const tone = (r, g, b, d, up, out) => { // d: how dark, up: a little added light, out: how far it fades into the ground
      const e = d > 1 ? 1 : d; r *= 1 - e + e * s0; g *= 1 - e + e * s1; b *= 1 - e + e * s2; r = (r + up) * (1 - out) + g0 * out; g = (g + up) * (1 - out) + g1 * out; b = (b + up) * (1 - out) + g2 * out;
      return (255 << 24) | ((b > 1 ? 255 : b * 255) << 16) | ((g > 1 ? 255 : g * 255) << 8) | (r > 1 ? 255 : r * 255);
    };
    const X = new Float32Array(4); const Y = new Float32Array(4); const x2 = new Float32Array(2); const y2 = new Float32Array(2);
    return (resting) => {
      const css = canvas.clientWidth * canvas.clientHeight; const k = resting ? Math.min(2, Math.sqrt(5.2e6 / css)) : Math.min(1, Math.sqrt(0.62e6 / css));
      const w = Math.round(canvas.clientWidth * k); const hh = Math.round(canvas.clientHeight * k);
      if (w !== W || hh !== Hh) { W = w; Hh = hh; sheet.width = W; sheet.height = Hh; img = ink.createImageData(W, Hh); px = new Uint32Array(img.data.buffer); L = new Float32Array(Hh); Q = new Float32Array(Hh); }
      const m = matrix.m; [s0, s1, s2] = now.shade; [g0, g1, g2] = now.ground; px.fill(tone(g0, g1, g2, 0, 0, 0));
      const put = (x, y, z, i, ax, ay) => { const cw = m[3] * x + m[7] * y + m[11] * z + m[15]; ax[i] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw * 0.5 + 0.5) * W; ay[i] = (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / cw + matrix.off) * 0.5) * Hh; };
      const middle = clamp(Math.floor(eye[0] + C / 2), 0, C - 1);
      for (let j = 0; j < R; j += 1) for (let n = 0; n < C; n += 1) {
        const i = n < middle ? n : C - 1 - (n - middle); const q = j * C + i; const y = live[q * 4]; const x = i - C / 2; const z = j - R / 2;
        const out = smooth(0.62, 1, Math.hypot((x + 0.5) / (C / 2), (z + 0.5) / (R / 2))); if (out >= 0.995) continue;
        put(x, y, z + 1, 0, X, Y); put(x + 1, y, z + 1, 1, X, Y); put(x + 1, y, z, 2, X, Y); put(x, y, z, 3, X, Y);
        if (Y[0] < -40 || Y[2] > Hh + 40 && Y[3] > Hh + 40 || X[1] < -40 && X[2] < -40 || X[0] > W + 40 && X[3] > W + 40) continue;
        const r = paint[q * 4] / 255; const g = paint[q * 4 + 1] / 255; const b = paint[q * 4 + 2] / 255; const sun = live[q * 4 + 1]; const hollow = live[q * 4 + 2];
        const side = (low, dark, p, o) => { const deep = y - low; if (deep < 0.01) return; put(p === 0 || p === 3 ? x : x + 1, low, p < 2 ? z + 1 : z, 0, x2, y2); put(o === 0 || o === 3 ? x : x + 1, low, o < 2 ? z + 1 : z, 1, x2, y2); const mid = Math.min(9, deep) / 9 * 0.5; quad(X[p], Y[p], X[o], Y[o], x2[1], y2[1], x2[0], y2[0], tone(r, g, b, (dark + mid * mid * (3 - 2 * mid) * 0.42) * 0.97, deep < 0.3 ? 0.04 : 0, out)); };
        side(j < R - 1 ? Math.min(y, live[(q + C) * 4]) : -3, 0.52, 0, 1);
        if (eye[0] > x + 1) side(i < C - 1 ? Math.min(y, live[(q + 1) * 4]) : -3, 0.30, 1, 2); else if (eye[0] < x) side(i > 0 ? Math.min(y, live[(q - 1) * 4]) : -3, 0.72, 0, 3);
        const d = (1 - sun) * 0.62 + (1 - hollow) * 0.55; const wide = Math.abs(X[1] - X[0]);
        if (wide < 5) quad(X[0], Y[0], X[1], Y[1], X[2], Y[2], X[3], Y[3], tone(r, g, b, d + 0.05, 0, out));
        else { quad(X[0], Y[0], X[1], Y[1], X[2], Y[2], X[3], Y[3], tone(r, g, b, Math.min(1, d + 0.30), 0.01, out)); const cx = (X[0] + X[1] + X[2] + X[3]) / 4; const cy = (Y[0] + Y[1] + Y[2] + Y[3]) / 4; const f = 0.93; quad(cx + (X[0] - cx) * f, cy + (Y[0] - cy) * f, cx + (X[1] - cx) * f, cy + (Y[1] - cy) * f, cx + (X[2] - cx) * f, cy + (Y[2] - cy) * f, cx + (X[3] - cx) * f, cy + (Y[3] - cy) * f, tone(r, g, b, d, 0, out)); }
      }
      ink.putImageData(img, 0, 0); flat.imageSmoothingQuality = 'high'; flat.drawImage(sheet, 0, 0, canvas.width, canvas.height);
    };
  }

  // ---- State
  const waves = []; const top = new Float32Array(N); // the heights with the waves on them
  const h = new Float32Array(N); const v = new Float32Array(N); const goal = new Float32Array(N); const color = new Float32Array(N * 3); const tint = new Float32Array(N * 3); const delay = new Float32Array(N); const done = new Uint8Array(N).fill(1);
  let scene = null; let dark = !!options.dark; let since = 1e9; let running = false; let last = 0; let calm = 0;
  let cam = null; let from = null; let to = null; let rest = 0; let line = 0; let tied = false; let drift = 0; /* rest, line: where the words end, at rest and now, in pixels from the top */ const now = { ground: [1, 1, 1], shade: [0.5, 0.5, 0.6] }; let was = null;
  const hand = { x: 0, y: 0, on: 0, want: 0, lean: 0, leanTo: 0 }; let matrix = null; let eye = null;
  const LIGHT = [0.62, 0.50]; const LS = 0.62; // the lamp stands to the upper right, as in the pictures of the phones

  function show(name, opts = {}) {
    if (scene === name && !opts.again) return;
    const first = !scene; scene = name; const s = SCENES[name]; s.fill(dark); goal.set(H); tint.set(K);
    since = 0; done.fill(0);
    for (let j = 0; j < R; j += 1) for (let i = 0; i < C; i += 1) delay[j * C + i] = (i * 0.0042 + (R - j) * 0.0038 + grain[j * C + i] * 0.10) * (opts.quick ? 0.35 : 1);
    was = { ground: [...now.ground], shade: [...now.shade] }; const y0 = first ? 0 : height(); to = { ground: hex(s.ground[+dark]), shade: hex(s.shade[+dark]) }; Object.assign(to, aim());
    if (first) { cam = { ...to }; was = { ground: [...to.ground], shade: [...to.shade] }; for (let i = 0; i < N * 3; i += 1) color[i] = to.ground[i % 3]; }
    from = { ...cam }; drift = 0; const away = !first && !opts.again && Math.abs(y0 - Math.max(to.y, (line + gap()) / canvas.clientHeight + to.crest / 2)) > 0.35;
    if (away) { Object.assign(cam, to); from = { ...to }; was = { ground: [...to.ground], shade: [...to.shade] }; color.set(tint); done.fill(1); h.fill(0); v.fill(0); waves.length = 0; } // it comes in from below, unseen until then: nothing of the last scene stays behind its words
    else if (!first && !still.matches) drift = y0 - height();
    if (still.matches) { h.set(goal); v.fill(0); color.set(tint); done.fill(1); since = 99; }
    wake();
  }
  const wake = () => { calm = 0; if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };

  // The picture stays under the words: it stands where its scene wants it, or lower, and smaller when the window is short.
  // On a phone the ground around HELLO WORLD reaches well above its letters.
  const gap = () => (scene === 'hello' && tall() ? 100 : 30); const stand = (end) => Math.max(cam.y, (end + gap()) / canvas.clientHeight + cam.crest / 2);
  const height = () => (tied ? stand(rest) + (line - rest) / canvas.clientHeight : stand(line)); // tied: the picture scrolls away with its words, as one page
  function aim() {
    const c = SCENES[scene].view(); c.wide *= Math.max(1, canvas.clientWidth / (options.widest?.() || Infinity)); const wide = c.wide; const g = to.ground;
    const seen = []; for (let i = 0; i < N; i += 1) { const out = smooth(0.62, 1, Math.hypot(((i % C) + 0.5 - C / 2) / (C / 2), (((i / C) | 0) + 0.5 - R / 2) / (R / 2))); if (Math.max(...[0, 1, 2].map((q) => Math.abs(tint[i * 3 + q] - g[q]))) * (1 - out) > 0.1) seen.push(i); }
    for (;;) { // how far up its highest block reaches, wherever the pointer leans it
      c.crest = -9; let foot = 9; for (const lean of [-1, 0, 1]) { const { m } = camera(c, lean).matrix; for (const i of seen) { const x = (i % C) + 0.5 - C / 2; const z = ((i / C) | 0) - R / 2; const y = goal[i]; const q = (m[1] * x + m[5] * y + m[9] * z + m[13]) / (m[3] * x + m[7] * y + m[11] * z + m[15]); if (q > c.crest) c.crest = q; if (q < foot) foot = q; } }
      const need = (rest + gap()) / canvas.clientHeight + c.crest / 2; const fits = need <= c.y + 0.05 && !c.whole || c.whole && Math.max(c.y, need) - foot / 2 < 0.94;
      if (fits || c.wide > wide * (c.whole ? 1.8 : 1.4)) return c; c.wide *= 1.06;
    }
  }
  function look() { ({ matrix, eye } = camera(cam, hand.lean)); matrix.off = 1 - 2 * (height() + drift); }
  function camera(cam, lean) { // as one matrix
    const a = canvas.width / canvas.height; const fov = 0.27; const dist = cam.wide / 2 / (fov * a); const turn = ((cam.turn + lean * 3) * Math.PI) / 180; const p = (cam.pitch * Math.PI) / 180;
    const back = [Math.sin(turn) * Math.cos(p), Math.sin(p), Math.cos(turn) * Math.cos(p)]; const right = [Math.cos(turn), 0, -Math.sin(turn)]; const up = [-Math.sin(turn) * Math.sin(p), Math.cos(p), -Math.cos(turn) * Math.sin(p)];
    const eye = back.map((q, i) => q * dist + (i === 1 ? cam.z : 0)); const near = dist * 0.2; const far = dist * 3 + 200; const dot = (q) => -(q[0] * eye[0] + q[1] * eye[1] + q[2] * eye[2]);
    const X = 1 / (fov * a); const Y = 1 / fov; const Z = (far + near) / (near - far); const W = (2 * far * near) / (near - far);
    return { eye, matrix: { m: new Float32Array([right[0] * X, up[0] * Y, back[0] * Z, -back[0], right[1] * X, up[1] * Y, back[1] * Z, -back[1], right[2] * X, up[2] * Y, back[2] * Z, -back[2], dot(right) * X, dot(up) * Y, dot(back) * Z + W, -dot(back)]), right, up, back, fov, a, off: 0 } };
  }
  function under(x, y) { // which block is under a point of the screen
    if (!matrix) return null; const { right, up, back, fov, a, off } = matrix; const box2 = canvas.getBoundingClientRect(); const nx = ((x - box2.left) / box2.width) * 2 - 1; const ny = 1 - ((y - box2.top) / box2.height) * 2 - off;
    const d = [0, 1, 2].map((i) => right[i] * nx * fov * a + up[i] * ny * fov - back[i]); let top = 3;
    for (let n = 0; n < 5; n += 1) { const s = (top - eye[1]) / d[1]; if (d[1] >= -0.02 || s < 0) return null; const px = eye[0] + d[0] * s + C / 2; const py = eye[2] + d[2] * s + R / 2; if (n === 4) return px < 0 || py < 0 || px >= C || py >= R ? null : [px, py]; const i = clamp(Math.floor(px), 0, C - 1); const j = clamp(Math.floor(py), 0, R - 1); top = mix(top, h[j * C + i], 0.7); }
    return null;
  }

  function frame(time) {
    const gone = Math.min(0.1, (time - last) / 1000); last = time; const dt = Math.min(0.033, gone); since += gone; /* a slow computer keeps the same pace */ let moving = 0;
    const e = smooth(0, 1.5, since); if (to) { for (const q of ['wide', 'pitch', 'turn', 'y', 'z', 'crest']) cam[q] = mix(from[q], to[q], still.matches ? 1 : e); for (const q of ['ground', 'shade']) for (let i = 0; i < 3; i += 1) now[q][i] = mix(was[q][i], to[q][i], still.matches ? 1 : smooth(0, 0.9, since)); if (e < 1) moving = 1; }
    hand.on += (hand.want - hand.on) * Math.min(1, dt * 7); hand.lean += (hand.leanTo - hand.lean) * Math.min(1, dt * 3); if (Math.abs(hand.leanTo - hand.lean) > 0.004 || Math.abs(hand.want - hand.on) > 0.01) moving = 1;
    drift *= Math.exp(-dt * 7); if (Math.abs(drift) > 0.0005) moving = 1; else drift = 0;
    for (const w of waves) w.t += dt; while (waves.length && waves[0].t > 3.4) waves.shift(); if (waves.length) moving = 1;
    const reach = 60; const ease = Math.min(1, dt * 7);
    for (let i = 0; i < N; i += 1) {
      if (since < delay[i]) { moving = 1; continue; }
      let g = goal[i];
      if (hand.on > 0.01) { const x = (i % C) + 0.5 - hand.x; const y = ((i / C) | 0) + 0.5 - hand.y; const q = x * x + y * y; if (q < reach * 6) g += hand.on * (2.6 * Math.exp(-((Math.sqrt(q) - 8.5) ** 2) / 7) - 6.5 * Math.exp(-q / 34)); /* a hollow with a raised rim */ }
      const a = (g - h[i]) * 88 - v[i] * 12.5; v[i] += a * dt; h[i] += v[i] * dt;
      if (!done[i]) { let far = 0; for (let c = i * 3; c < i * 3 + 3; c += 1) { const s = tint[c] - color[c]; color[c] += s * ease; far += Math.abs(s); } if (far < 0.006) done[i] = 1; else moving = 1; }
      if (Math.abs(v[i]) > 0.02 || Math.abs(g - h[i]) > 0.01) moving = 1;
    }
    // A click sends a gentle swell over the surface: one low ring and the hint of a second, gone before it reaches the far side.
    top.set(h);
    for (const w of waves) { const front = w.t * 34; const high = 2.2 * Math.exp(-w.t * 0.8) * smooth(0, 0.35, w.t) * (1 - smooth(2.2, 3.4, w.t)); for (let i = 0; i < N; i += 1) { const s = Math.hypot((i % C) + 0.5 - w.x, ((i / C) | 0) + 0.5 - w.y) - front; if (s < 16 && s > -40) top[i] += high * Math.cos(s * 0.36) * (s > 0 ? Math.exp((-s * s) / 40) : Math.exp(s / 9)); } }
    // Light: how much of the lamp reaches each block over its neighbors, and how deep it stands among them.
    for (let j = 0; j < R; j += 1) for (let i = 0; i < C; i += 1) {
      const n = j * C + i; const y = top[n]; let block = 0;
      for (let s = 1; s < 17; s += 1) { const d = s * (1 + s * 0.045); const x = (i + LIGHT[0] * d + 0.5) | 0; const z = (j - LIGHT[1] * d + 0.5) | 0; if (x >= C || z < 0) break; const over = top[z * C + x] - y - d * LS; if (over > block) block = over; }
      const u = Math.max(0, top[j * C + Math.max(0, i - 1)] + top[j * C + Math.min(C - 1, i + 1)] + top[Math.max(0, j - 1) * C + i] + top[Math.min(R - 1, j + 1) * C + i] - 4 * y);
      const m = n * 4; live[m] = y; live[m + 1] = 1 - Math.min(1, block * 0.75); live[m + 2] = 1 / (1 + u * 0.16);
      paint[m] = color[n * 3] * 255; paint[m + 1] = color[n * 3 + 1] * 255; paint[m + 2] = color[n * 3 + 2] * 255;
    }
    look();
    calm = moving ? 0 : calm + 1; draw(calm > 3); if (calm < 4 && !document.hidden) requestAnimationFrame(frame); else running = false;
  }
  function size() { const q = Math.min(2, devicePixelRatio || 1); const w = Math.round(canvas.clientWidth * q); const y = Math.round(canvas.clientHeight * q); if (canvas.width === w && canvas.height === y) return; const turned = canvas.width && (canvas.width / canvas.height < 0.8) !== (w / y < 0.8); canvas.width = w; canvas.height = y; if (scene) { if (turned) show(scene, { again: true }); else Object.assign(to, aim()); wake(); } }
  new ResizeObserver(size).observe(canvas); size(); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  return {
    show, blocks: N,
    theme(d) { if (d !== dark) { dark = d; if (scene) show(scene, { again: true, quick: true }); } },
    word(lines) { words = lines; if (scene === 'mizerie') show('mizerie', { again: true, quick: true }); },
    under(atRest, now2, asOne = false) { const fit = Math.abs(atRest - rest) > 1; rest = atRest; tied = asOne; if (!scene || !cam) { line = now2; return; } const y0 = height(); line = now2; if (fit) { Object.assign(to, aim()); if (since > 1.5) { from = { ...to }; Object.assign(cam, { wide: to.wide, crest: to.crest }); } } if (fit || Math.abs(height() - y0) > 1e-4) wake(); },
    refresh() { if (scene) show(scene, { again: true, quick: true }); },
    point(x, y) { const p = under(x, y); hand.leanTo = still.matches ? 0 : (x / innerWidth) * 2 - 1; if (p && !still.matches) { [hand.x, hand.y] = p; hand.want = 1; } else hand.want = 0; wake(); },
    leave() { hand.want = 0; hand.leanTo = 0; wake(); },
    tap(x, y) { const p = under(x, y); if (!p || still.matches) return; if (waves.length > 5) waves.shift(); waves.push({ x: p[0], y: p[1], t: 0 }); wake(); },
  };
};

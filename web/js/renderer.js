// A very small WebGL2 renderer: glossy lit meshes, soft unlit quads, a sky.
(function (root) {
  'use strict';

  const LIT_VS = `#version 300 es
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aNormal;
  uniform mat4 uVP, uModel;
  uniform mat3 uNormalMat;
  out vec3 vWorld, vNormal, vLocal;
  void main() {
    vec4 w = uModel * vec4(aPos, 1.0);
    vWorld = w.xyz;
    vLocal = aPos;
    vNormal = uNormalMat * aNormal;
    gl_Position = uVP * w;
  }`;

  const LIT_FS = `#version 300 es
  precision highp float;
  in vec3 vWorld, vNormal, vLocal;
  uniform vec3 uCam;
  uniform vec4 uColor;
  uniform float uGloss, uEmissive, uCrack, uMetal;
  out vec4 outColor;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }

  // Jagged cell borders make a cheap cracked-glass pattern.
  float cracks(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float d1 = 9.0, d2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y);
      vec2 o = vec2(hash(i + g), hash(i + g + 7.7));
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return 1.0 - smoothstep(0.0, 0.09, d2 - d1);
  }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(uCam - vWorld);
    vec3 l = normalize(vec3(-0.35, 0.55, 0.76));
    float diff = max(dot(n, l) * 0.75 + 0.25, 0.0);
    vec3 ambient = mix(vec3(0.34, 0.30, 0.40), vec3(0.62, 0.68, 0.80), n.y * 0.5 + 0.5);
    vec3 col = uColor.rgb * (ambient * 0.75 + diff * 0.62);

    // Fake environment reflection: a bright band overhead, like a studio soft box.
    vec3 r = reflect(-v, n);
    float env = smoothstep(0.15, 0.95, r.y) * 0.8 + smoothstep(0.55, 0.62, r.y) * 0.2;
    col += env * mix(0.20, 0.55, uMetal) * uGloss;
    col *= mix(1.0, 0.75 + 0.5 * smoothstep(-0.4, 0.4, r.y), uMetal);

    float spec = pow(max(dot(n, normalize(l + v)), 0.0), 70.0);
    col += spec * 0.85 * uGloss;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    col += rim * 0.35 * mix(uColor.rgb, vec3(1.0), 0.6) * uGloss;

    if (uCrack > 0.0) {
      float c = cracks(vLocal.xy * 2.6 + 3.0);
      float c2 = uCrack > 1.5 ? cracks(vLocal.xy * 4.1 + 11.0) : 0.0;
      col = mix(col, vec3(0.08, 0.06, 0.10), max(c, c2) * 0.7);
    }
    col = mix(col, uColor.rgb * 1.25 + 0.12, uEmissive);
    outColor = vec4(col, uColor.a);
  }`;

  const FLAT_VS = `#version 300 es
  layout(location=0) in vec2 aPos;
  uniform mat4 uVP, uModel;
  out vec2 vUv;
  void main() {
    vUv = aPos;
    gl_Position = uVP * uModel * vec4(aPos, 0.0, 1.0);
  }`;

  const FLAT_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform vec4 uColor;
  uniform int uShape;
  uniform vec2 uSize;
  uniform sampler2D uTex;
  out vec4 outColor;
  void main() {
    vec4 c = uColor;
    if (uShape == 1) {                       // soft disc
      float d = length(vUv) * 2.0;
      c.a *= pow(clamp(1.0 - d, 0.0, 1.0), 1.5);
    } else if (uShape == 2) {                // soft rounded rectangle
      vec2 p = abs(vUv * uSize) - (uSize * 0.5 - 0.45);
      float d = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - 0.2;
      c.a *= 1.0 - smoothstep(-0.2, 0.25, d);
    } else if (uShape == 3) {                // backboard with a faint grid
      vec2 p = vUv * uSize;
      vec2 g = abs(fract(p * 0.5) - 0.5);
      float line = smoothstep(0.47, 0.5, max(g.x, g.y));
      c.rgb = mix(c.rgb, vec3(0.75, 0.85, 1.0), line * 0.20);
      c.a *= 0.85 + 0.15 * line - 0.25 * (vUv.y + 0.5);
    } else if (uShape == 4) {                // texture
      c *= texture(uTex, vec2(vUv.x + 0.5, 0.5 - vUv.y));
    }
    if (c.a < 0.004) discard;
    outColor = c;
  }`;

  const SKY_VS = `#version 300 es
  out vec2 vUv;
  void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    vUv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const SKY_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform vec3 uTop, uBottom, uGlow;
  uniform float uTime, uStars;
  out vec4 outColor;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 uv = vUv * vec2(16.0 / 9.0, 1.0);
    vec3 col = mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y));
    // Slow diagonal light ribbons.
    float w = sin(uv.x * 2.1 + sin(uv.y * 3.0 + uTime * 0.21) * 0.9 + uTime * 0.13);
    col += uGlow * pow(max(w, 0.0), 6.0) * 0.10;
    // Drifting bubbles.
    for (int i = 0; i < 14; i++) {
      float f = float(i);
      vec2 c = vec2(hash(vec2(f, 1.0)) * 1.9 - 0.07,
                    fract(hash(vec2(f, 2.0)) + uTime * (0.008 + 0.016 * hash(vec2(f, 3.0)))) * 1.3 - 0.15);
      c.x += sin(uTime * 0.3 + f) * 0.03;
      float r = 0.025 + 0.09 * hash(vec2(f, 4.0));
      float d = length(uv - c) / r;
      float disc = 1.0 - smoothstep(0.96, 1.0, d);
      col += uGlow * disc * (0.03 + 0.10 * smoothstep(0.55, 1.0, d));
    }
    if (uStars > 0.0) {
      vec2 grid = vUv * vec2(64.0, 36.0);
      float s = hash(floor(grid));
      if (s > 0.91) {
        vec2 at = 0.2 + 0.6 * vec2(hash(floor(grid) + 3.1), hash(floor(grid) + 9.2));
        float dot_ = 1.0 - smoothstep(0.03, 0.12, length(fract(grid) - at));
        col += vec3(0.8) * dot_ * (0.6 + 0.4 * sin(uTime * 2.0 + s * 900.0)) * uStars;
      }
    }
    float vig = smoothstep(1.25, 0.35, length(vUv - 0.5) * 1.5);
    col *= 0.72 + 0.28 * vig;
    outColor = vec4(col, 1.0);
  }`;

  // ---- maths -------------------------------------------------------------

  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  }

  function lookAt(eye, target) {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = norm(sub(eye, target));
    const x = norm(cross([0, 1, 0], z));
    const y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  }

  function multiply(a, b) {
    const out = new Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  // ---- geometry ----------------------------------------------------------

  function roundedBoxData(w, h, d, radius, seg) {
    const half = [w / 2, h / 2, d / 2];
    const r = Math.min(radius, ...half);
    const inner = half.map((x) => x - r);
    const axis = (i) => {
      const out = [];
      for (let s = 0; s <= seg; s++) out.push(-half[i] + (r * s) / seg);
      for (let s = 0; s <= seg; s++) {
        const value = inner[i] + (r * s) / seg;
        if (value - out[out.length - 1] > 1e-6) out.push(value);
      }
      return out;
    };
    const coords = [axis(0), axis(1), axis(2)];
    const pos = [], nor = [], idx = [];
    for (let face = 0; face < 6; face++) {
      const k = face >> 1;                 // fixed axis
      const sign = face & 1 ? 1 : -1;
      const u = (k + 1) % 3, v = (k + 2) % 3;
      const base = pos.length / 3;
      const cu = coords[u], cv = coords[v];
      for (const b of cv) {
        for (const a of cu) {
          const p = [0, 0, 0];
          p[k] = sign * half[k]; p[u] = a; p[v] = b;
          const c = p.map((x, i) => Math.max(-inner[i], Math.min(inner[i], x)));
          let n = p.map((x, i) => x - c[i]);
          const len = Math.hypot(...n) || 1;
          n = n.map((x) => x / len);
          pos.push(c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r);
          nor.push(...n);
        }
      }
      for (let j = 0; j < cv.length - 1; j++) {
        for (let i = 0; i < cu.length - 1; i++) {
          const a = base + j * cu.length + i, b = a + 1, c = a + cu.length, e = c + 1;
          if (sign > 0) idx.push(a, b, e, a, e, c);
          else idx.push(a, e, b, a, c, e);
        }
      }
    }
    return { pos, nor, idx };
  }

  function sphereData(radius, lon, lat) {
    const pos = [], nor = [], idx = [];
    for (let j = 0; j <= lat; j++) {
      const t = (j / lat) * Math.PI;
      for (let i = 0; i <= lon; i++) {
        const p = (i / lon) * Math.PI * 2;
        const n = [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)];
        pos.push(n[0] * radius, n[1] * radius, n[2] * radius);
        nor.push(...n);
      }
    }
    for (let j = 0; j < lat; j++) {
      for (let i = 0; i < lon; i++) {
        const a = j * (lon + 1) + i, b = a + lon + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    return { pos, nor, idx };
  }

  // ---- renderer ----------------------------------------------------------

  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');

    function program(vs, fs) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const name = gl.getActiveUniform(p, i).name;
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    }

    const lit = program(LIT_VS, LIT_FS);
    const flat = program(FLAT_VS, FLAT_FS);
    const sky = program(SKY_VS, SKY_FS);

    function buffer(data, attrib, size) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(attrib);
      gl.vertexAttribPointer(attrib, size, gl.FLOAT, false, 0, 0);
    }

    function mesh(data) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      buffer(data.pos, 0, 3);
      buffer(data.nor, 1, 3);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.idx), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: data.idx.length };
    }

    const quad = gl.createVertexArray();
    gl.bindVertexArray(quad);
    buffer([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5], 0, 2);
    gl.bindVertexArray(null);
    const empty = gl.createVertexArray();

    let vp = null;
    let eye = [0, 0, 30];
    let current = null;

    const use = (prog) => {
      if (current === prog) return;
      current = prog;
      gl.useProgram(prog.p);
      if (prog.u.uVP) gl.uniformMatrix4fv(prog.u.uVP, false, vp);
      if (prog.u.uCam) gl.uniform3fv(prog.u.uCam, eye);
    };

    // Model matrix = translate * rotZ * rotY * rotX * scale.
    const model = new Float32Array(16);
    const normal = new Float32Array(9);
    function setModel(prog, x, y, z, rx, ry, rz, sx, sy, sz) {
      const cx = Math.cos(rx), snx = Math.sin(rx), cy = Math.cos(ry), sny = Math.sin(ry);
      const cz = Math.cos(rz), snz = Math.sin(rz);
      const r = [
        cz * cy, snz * cy, -sny,
        cz * sny * snx - snz * cx, snz * sny * snx + cz * cx, cy * snx,
        cz * sny * cx + snz * snx, snz * sny * cx - cz * snx, cy * cx,
      ];
      const s = [sx, sy, sz];
      for (let c = 0; c < 3; c++) {
        for (let k = 0; k < 3; k++) {
          model[c * 4 + k] = r[c * 3 + k] * s[c];
          normal[c * 3 + k] = r[c * 3 + k] / s[c];
        }
        model[c * 4 + 3] = 0;
      }
      model[12] = x; model[13] = y; model[14] = z; model[15] = 1;
      gl.uniformMatrix4fv(prog.u.uModel, false, model);
      if (prog.u.uNormalMat) gl.uniformMatrix3fv(prog.u.uNormalMat, false, normal);
    }

    const api = {
      gl, canvas,
      roundedBox: (w, h, d, r, seg) => mesh(roundedBoxData(w, h, d, r, seg || 4)),
      sphere: (r, lon, lat) => mesh(sphereData(r, lon || 24, lat || 16)),

      texture(source) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return tex;
      },

      /**
       * Places the camera below the field looking slightly up, then solves for
       * the distance that makes `bounds` exactly fill the screen height.
       */
      setCamera(bounds, tilt, fov) {
        const aspect = canvas.width / canvas.height;
        const proj = perspective(fov, aspect, 1, 200);
        const midY = (bounds.minY + bounds.maxY) / 2;
        const corners = [];
        for (const x of [bounds.minX, bounds.maxX]) {
          for (const y of [bounds.minY, bounds.maxY]) for (const z of [bounds.minZ, bounds.maxZ]) corners.push([x, y, z]);
        }
        let lo = 5, hi = 150, targetY = midY;
        for (let i = 0; i < 40; i++) {
          const dist = (lo + hi) / 2;
          let top = 0, bottom = 0;
          targetY = midY;
          for (let j = 0; j < 6; j++) {
            eye = [0, targetY - Math.sin(tilt) * dist, Math.cos(tilt) * dist];
            vp = multiply(proj, lookAt(eye, [0, targetY, 0]));
            top = -Infinity; bottom = Infinity;
            for (const c of corners) {
              const y = api.project(c)[3];
              top = Math.max(top, y); bottom = Math.min(bottom, y);
            }
            targetY += ((top + bottom) / 2) * dist * Math.tan(fov / 2);
          }
          if (top - bottom > 2) lo = dist; else hi = dist;
        }
      },

      /** World position to [pixelX, pixelY, ndcX, ndcY] on this canvas. */
      project([x, y, z]) {
        const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
        const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
        const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
        const nx = cx / cw, ny = cy / cw;
        return [(nx * 0.5 + 0.5) * canvas.width, (0.5 - ny * 0.5) * canvas.height, nx, ny];
      },

      begin(theme, time, stars) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        current = null;
        gl.useProgram(sky.p);
        gl.uniform3fv(sky.u.uTop, theme[0]);
        gl.uniform3fv(sky.u.uBottom, theme[1]);
        gl.uniform3fv(sky.u.uGlow, theme[2]);
        gl.uniform1f(sky.u.uTime, time);
        gl.uniform1f(sky.u.uStars, stars);
        gl.bindVertexArray(empty);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },

      /** 'opaque' | 'alpha' (depth-tested, no writes) | 'add' | 'backdrop' (no depth). */
      mode(name) {
        if (name === 'opaque') {
          gl.disable(gl.BLEND);
          gl.enable(gl.DEPTH_TEST);
          gl.enable(gl.CULL_FACE);
          gl.depthMask(true);
        } else {
          gl.enable(gl.BLEND);
          gl.disable(gl.CULL_FACE);
          gl.depthMask(false);
          if (name === 'backdrop') gl.disable(gl.DEPTH_TEST);
          else gl.enable(gl.DEPTH_TEST);
          if (name === 'add') gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }
      },

      draw(m, o) {
        use(lit);
        const rot = o.rot || [0, 0, 0];
        const sc = o.scale || [1, 1, 1];
        setModel(lit, o.x, o.y, o.z || 0, rot[0], rot[1], rot[2], sc[0], sc[1], sc[2]);
        const c = o.color;
        gl.uniform4f(lit.u.uColor, c[0], c[1], c[2], o.alpha === undefined ? 1 : o.alpha);
        gl.uniform1f(lit.u.uGloss, o.gloss === undefined ? 1 : o.gloss);
        gl.uniform1f(lit.u.uEmissive, o.emissive || 0);
        gl.uniform1f(lit.u.uCrack, o.crack || 0);
        gl.uniform1f(lit.u.uMetal, o.metal || 0);
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
      },

      /** shape: 0 solid, 1 soft disc, 2 soft rounded rect, 3 grid board, 4 texture. */
      quad(shape, x, y, z, w, h, color, alpha, texture) {
        use(flat);
        setModel(flat, x, y, z, 0, 0, 0, w, h, 1);
        gl.uniform4f(flat.u.uColor, color[0], color[1], color[2], alpha);
        gl.uniform1i(flat.u.uShape, shape);
        gl.uniform2f(flat.u.uSize, w, h);
        if (texture) gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.bindVertexArray(quad);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
    };
    return api;
  }

  root.Renderer = { create };
})(this);

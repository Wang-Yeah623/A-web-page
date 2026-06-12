/* ============================================================
   AETHER · WebGL 流体背景
   域扭曲 FBM 噪声 + 品牌调色板 + 鼠标光晕扰动
   ============================================================ */
(function () {
  const canvas = document.getElementById('fluid');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false })
          || canvas.getContext('experimental-webgl');

  // —— WebGL 不可用：CSS 渐变降级 ——
  if (!gl) {
    canvas.style.background =
      'radial-gradient(120% 120% at 30% 20%, #2a1763, #0b0a1f 55%, #05060c)';
    return;
  }

  const VERT = `
    attribute vec2 a_pos;
    void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }
  `;

  const FRAG = `
    precision highp float;
    uniform float u_time;
    uniform vec2  u_res;
    uniform vec2  u_mouse;
    uniform float u_scroll;

    float hash(vec2 p){
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p){
      vec2 i = floor(p), f = fract(p);
      float a = hash(i), b = hash(i + vec2(1.0,0.0));
      float c = hash(i + vec2(0.0,1.0)), d = hash(i + vec2(1.0,1.0));
      vec2 u = f*f*(3.0 - 2.0*f);
      return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
    }
    float fbm(vec2 p){
      float v = 0.0, amp = 0.5;
      mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
      for(int i=0;i<6;i++){ v += amp*noise(p); p = m*p; amp *= 0.5; }
      return v;
    }

    void main(){
      vec2 uv = gl_FragCoord.xy / u_res.xy;
      vec2 p  = uv;
      p.x *= u_res.x / u_res.y;
      float t = u_time * 0.045 + u_scroll * 0.6;

      // —— 域扭曲(domain warping)——
      vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3 - t)));
      vec2 r = vec2(fbm(p + 3.6*q + vec2(1.7, 9.2) + 0.15*t),
                    fbm(p + 3.6*q + vec2(8.3, 2.8) - 0.12*t));
      float f = fbm(p + 3.8*r);

      // —— 鼠标光晕 ——
      vec2 m = u_mouse; m.x *= u_res.x / u_res.y;
      float md = distance(p, m);
      float glow = exp(-md*md*2.6);
      f += glow * 0.38;

      // —— 品牌调色板 ——
      vec3 c1 = vec3(0.016, 0.018, 0.055);
      vec3 c2 = vec3(0.235, 0.110, 0.620);
      vec3 c3 = vec3(0.880, 0.235, 0.620);
      vec3 c4 = vec3(0.120, 0.820, 0.800);
      float v = clamp(f*0.95 + 0.06, 0.0, 1.0);
      vec3 col = mix(c1, c2, smoothstep(0.00, 0.45, v));
      col = mix(col, c3, smoothstep(0.40, 0.72, v));
      col = mix(col, c4, smoothstep(0.68, 1.00, v));
      col += glow * vec3(0.28, 0.16, 0.42);

      // 细微噪点 + 暗角
      col *= 0.92 + 0.08 * noise(gl_FragCoord.xy * 0.5 + u_time);
      col *= 0.78 + 0.22 * smoothstep(1.25, 0.2, length(uv - 0.5));

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // —— 编译工具 ——
  function compile(type, src){
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)){
      console.error('Shader error:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)){
    console.error('Program link error:', gl.getProgramInfoLog(prog));
    canvas.style.background = 'radial-gradient(120% 120% at 30% 20%, #2a1763, #0b0a1f 55%, #05060c)';
    return;
  }
  gl.useProgram(prog);

  // 全屏三角形
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const a_pos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(a_pos);
  gl.vertexAttribPointer(a_pos, 2, gl.FLOAT, false, 0, 0);

  const u_time   = gl.getUniformLocation(prog, 'u_time');
  const u_res    = gl.getUniformLocation(prog, 'u_res');
  const u_mouse  = gl.getUniformLocation(prog, 'u_mouse');
  const u_scroll = gl.getUniformLocation(prog, 'u_scroll');

  // —— 自适应分辨率(限制 DPR 保性能)——
  // 用 canvas 的布局尺寸而非 innerWidth,避免某些环境首帧 innerWidth=0 导致 0×0
  let W = 0, H = 0;
  function viewportSize(){
    const w = canvas.clientWidth || document.documentElement.clientWidth || window.innerWidth || 0;
    const h = canvas.clientHeight || document.documentElement.clientHeight || window.innerHeight || 0;
    return [w, h];
  }
  function resize(){
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const [w, h] = viewportSize();
    if (w === 0 || h === 0) return;            // 尚未布局,留待下一帧
    W = Math.floor(w * dpr);
    H = Math.floor(h * dpr);
    canvas.width = W; canvas.height = H;
    gl.viewport(0, 0, W, H);
  }
  resize();
  addEventListener('resize', resize);

  // —— 鼠标(带惯性平滑)——
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  addEventListener('pointermove', e => {
    mouse.tx = e.clientX / innerWidth;
    mouse.ty = 1.0 - e.clientY / innerHeight;
  }, { passive: true });

  let scrollN = 0;
  addEventListener('scroll', () => {
    const max = document.body.scrollHeight - innerHeight;
    scrollN = max > 0 ? scrollY / max : 0;
  }, { passive: true });

  // —— 绘制循环 ——
  const start = performance.now();
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; });

  function frame(now){
    requestAnimationFrame(frame);
    if (!running) return;
    // 自愈:若画布尺寸与视口不符(含首帧 0×0 的情况),重新设置
    const [vw, vh] = viewportSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (vw > 0 && vh > 0 && (Math.floor(vw * dpr) !== W || Math.floor(vh * dpr) !== H)) resize();
    if (W === 0 || H === 0) return;
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    gl.uniform1f(u_time, (now - start) * 0.001);
    gl.uniform2f(u_res, W, H);
    gl.uniform2f(u_mouse, mouse.x, mouse.y);
    gl.uniform1f(u_scroll, scrollN);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);
})();

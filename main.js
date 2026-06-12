/* ============================================================
   AETHER · 交互层
   自定义光标 · 磁吸 · 视差 · 揭示 · 计数 · 3D 倾斜
   ============================================================ */
(function () {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(max-width: 820px)').matches;
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- 截图模式 ?shot[&to=section](用于无头渲染快照) ---------- */
  const Q = new URLSearchParams(location.search);
  if (Q.has('shot')) {
    document.documentElement.style.scrollBehavior = 'auto';
    const apply = () => {
      const p = document.getElementById('preloader');
      if (p) { p.classList.add('done'); }
      document.querySelectorAll('[data-reveal]').forEach(e => e.classList.add('in'));
      const ht = document.querySelector('.hero__title'); if (ht) ht.classList.add('in');
      document.querySelectorAll('[data-count]').forEach(e => { e.textContent = e.dataset.count; });
      const to = Q.get('to'); const el = to && document.getElementById(to);
      if (el) {
        document.querySelectorAll('main > section').forEach(s => { if (s.id !== to) s.style.display = 'none'; });
        const f = document.querySelector('.footer'); if (f) f.style.display = 'none';
        el.style.marginTop = '96px';
        window.scrollTo(0, 0);
      }
    };
    document.addEventListener('DOMContentLoaded', apply);
    apply();
  }

  /* ---------- 预加载 ---------- */
  const pre = document.getElementById('preloader');
  const bar = document.getElementById('preBar');
  const cnt = document.getElementById('preCount');
  let p = 0;
  const tick = setInterval(() => {
    p = Math.min(100, p + Math.random() * 16 + 4);
    if (bar) bar.style.width = p + '%';
    if (cnt) cnt.textContent = Math.floor(p);
    if (p >= 100) {
      clearInterval(tick);
      setTimeout(() => {
        pre && pre.classList.add('done');
        document.body.classList.add('loaded');
        const ht = document.querySelector('.hero__title');
        ht && ht.classList.add('in');
      }, 250);
    }
  }, 130);

  /* ---------- 自定义光标 ---------- */
  if (!isTouch) {
    const dot = document.getElementById('cursorDot');
    const ring = document.getElementById('cursorRing');
    const m = { x: innerWidth / 2, y: innerHeight / 2 };
    const r = { x: m.x, y: m.y };
    addEventListener('pointermove', e => { m.x = e.clientX; m.y = e.clientY; }, { passive: true });
    addEventListener('mousedown', () => ring && ring.classList.add('is-down'));
    addEventListener('mouseup', () => ring && ring.classList.remove('is-down'));
    (function loop() {
      requestAnimationFrame(loop);
      if (dot) dot.style.transform = `translate(${m.x}px,${m.y}px) translate(-50%,-50%)`;
      r.x = lerp(r.x, m.x, 0.18); r.y = lerp(r.y, m.y, 0.18);
      if (ring) ring.style.transform = `translate(${r.x}px,${r.y}px) translate(-50%,-50%)`;
    })();
    document.querySelectorAll('a,button,[data-magnetic],[data-tilt],.card').forEach(el => {
      el.addEventListener('mouseenter', () => ring && ring.classList.add('is-hover'));
      el.addEventListener('mouseleave', () => ring && ring.classList.remove('is-hover'));
    });
  }

  /* ---------- 磁吸按钮 ---------- */
  if (!isTouch && !reduce) {
    document.querySelectorAll('[data-magnetic]').forEach(el => {
      const strength = 0.35;
      el.addEventListener('pointermove', e => {
        const b = el.getBoundingClientRect();
        const x = e.clientX - (b.left + b.width / 2);
        const y = e.clientY - (b.top + b.height / 2);
        el.style.transform = `translate(${x * strength}px, ${y * strength}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  /* ---------- 导航 + 滚动进度 ---------- */
  const nav = document.getElementById('nav');
  const prog = document.getElementById('scrollProgress');
  let lastY = 0;
  addEventListener('scroll', () => {
    const y = scrollY;
    const max = document.body.scrollHeight - innerHeight;
    if (prog) prog.style.width = (max > 0 ? (y / max) * 100 : 0) + '%';
    if (nav) {
      nav.classList.toggle('solid', y > 40);
      nav.classList.toggle('hide', y > lastY && y > 400);
    }
    lastY = y;
  }, { passive: true });

  /* ---------- 揭示动画(IntersectionObserver) ---------- */
  const reveals = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e, i) => {
        if (e.isIntersecting) {
          const el = e.target;
          const delay = (el.dataset.delay ? +el.dataset.delay : (i % 4) * 90);
          setTimeout(() => el.classList.add('in'), delay);
          io.unobserve(el);
        }
      });
    }, { threshold: 0.16, rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(el => io.observe(el));

    // 安全网:强制揭示当前已在视口内的元素(防止某些环境 IO 首帧不触发)
    const sweep = () => {
      reveals.forEach(el => {
        if (el.classList.contains('in')) return;
        const r = el.getBoundingClientRect();
        if (r.top < innerHeight * 0.92 && r.bottom > 0) el.classList.add('in');
      });
    };
    addEventListener('load', () => setTimeout(sweep, 200));
    setTimeout(sweep, 900);
  } else {
    reveals.forEach(el => el.classList.add('in'));
  }

  /* ---------- 数字计数 ---------- */
  const counts = document.querySelectorAll('[data-count]');
  const easeOutExpo = t => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
  function runCount(el) {
    const target = +el.dataset.count;
    const dur = 1600;
    const t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(easeOutExpo(k) * target);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  if ('IntersectionObserver' in window) {
    const co = new IntersectionObserver((entries) => {
      entries.forEach(e => { if (e.isIntersecting) { runCount(e.target); co.unobserve(e.target); } });
    }, { threshold: 0.6 });
    counts.forEach(el => co.observe(el));
  } else { counts.forEach(runCount); }

  /* ---------- 鼠标视差 ---------- */
  if (!isTouch && !reduce) {
    const layers = [...document.querySelectorAll('[data-parallax]')];
    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    addEventListener('pointermove', e => {
      target.x = (e.clientX / innerWidth - 0.5) * 2;
      target.y = (e.clientY / innerHeight - 0.5) * 2;
    }, { passive: true });
    (function loop() {
      requestAnimationFrame(loop);
      cur.x = lerp(cur.x, target.x, 0.06);
      cur.y = lerp(cur.y, target.y, 0.06);
      layers.forEach(el => {
        const d = parseFloat(el.dataset.parallax) || 0;
        el.style.transform = `translate3d(${cur.x * d}px, ${cur.y * d}px, 0)`;
      });
    })();
  }

  /* ---------- 3D 倾斜 ---------- */
  if (!isTouch && !reduce) {
    document.querySelectorAll('[data-tilt]').forEach(el => {
      const max = 12;
      el.addEventListener('pointermove', e => {
        const b = el.getBoundingClientRect();
        const px = (e.clientX - b.left) / b.width - 0.5;
        const py = (e.clientY - b.top) / b.height - 0.5;
        el.style.transform =
          `perspective(900px) rotateX(${-py * max}deg) rotateY(${px * max}deg)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transition = 'transform .6s cubic-bezier(.16,1,.3,1)';
        el.style.transform = 'perspective(900px) rotateX(0) rotateY(0)';
        setTimeout(() => { el.style.transition = ''; }, 600);
      });
    });
  }

})();

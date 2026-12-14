/* 全屏星轨和星芒，按需绘制，不接管链接或触摸事件。 */
(function (A) {
  'use strict';
  const TAU = Math.PI * 2,
    cos = Math.cos,
    sin = Math.sin;
  const clamp = (x) => Math.max(0, Math.min(1, x)),
    smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x)),
    lerp = (a, b, x) => a + (b - a) * x;
  function random(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    };
  }
  function bitmap(size, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    g.scale(size / 2, size / 2);
    draw(g);
    return c;
  }
  function soft(color) {
    return bitmap(160, (g) => {
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (let [at, k] of [
        [0, 1],
        [0.07, 0.95],
        [0.22, 0.65],
        [0.44, 0.31],
        [0.74, 0.065],
        [1, 0]
      ])
        grad.addColorStop(at, 'rgba(' + color + ',' + k + ')');
      g.fillStyle = grad;
      g.fillRect(-1, -1, 2, 2);
    });
  }
  const glow = soft('255,255,255'),
    azure = soft('27,114,255'),
    aqua = soft('87,241,255');
  function light(color, shade) {
    return bitmap(180, (g) => {
      if (shade) {
        g.globalAlpha = 0.95;
        g.drawImage(azure, -1, -1, 2, 2);
      }
      g.globalAlpha = 0.58;
      g.drawImage(glow, -0.9, -0.9, 1.8, 1.8);
      g.globalAlpha = 1;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, -1);
      for (let i = 0; i < 4; i++) {
        g.bezierCurveTo(0.075, -0.12, 0.095, -0.09, 1, 0);
        g.rotate(Math.PI / 2);
      }
      g.closePath();
      g.fill();
      g.beginPath();
      g.arc(0, 0, 0.118, 0, TAU);
      g.fill();
    });
  }
  const white = light('#ffffff', false),
    ice = light('#ffffff', true),
    ocean = light('#1172ff', false);
  function stamp(g, img, x, y, r, k = 1, h = r) {
    if (k < 0.006 || r <= 0) return;
    g.globalAlpha = Math.min(1, k);
    g.drawImage(img, x - r, y - h, 2 * r, 2 * h);
  }
  function createEffects(c) {
    const g = c.getContext('2d'),
      rng = random(993);
    let scale = 1,
      head = null,
      tracks = [],
      dust = [],
      bursts = [],
      path = null,
      hover = null,
      last = null;
    let active = false;
    const drift = [];
    function reset() {
      tracks = [];
      drift.length = 0;
      dust = [];
      bursts = [];
      head = last = path = hover = null;
      active = false;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
    }
    function resize(w, h, portrait) {
      c.width = w;
      c.height = h;
      scale = portrait ? Math.min(w / 660, h / 1200) : Math.min(w / 1600, h / 900);
      reset();
    }
    function start(x, y, t) {
      head = { x: x / scale, y: y / scale, t };
      hover = null;
      drift.length = 0;
      path = null;
      last = head;
      active = true;
    }
    function grain(x, y, t, tx, ty, fade) {
      let phase = rng() * TAU,
        radius = (2 + 22 * rng() ** 2) * fade,
        power = (0.5 + rng()) * fade,
        fling = sin(phase) * radius,
        depth = cos(phase) * radius,
        size = 0.6 + 1.7 * rng() ** 2;
      dust.push({
        x: x + ty * fling,
        y: y - tx * fling,
        z: depth,
        t,
        phase,
        vx: power * (tx * 45 + ty * fling * 3),
        vy: power * (ty * 45 - tx * fling * 3 - 13),
        vz: depth * 3.1,
        life: 0.54 + rng() * 1.23,
        size,
        kind: rng(),
        star: rng() > 0.904
      });
    }
    function move(x, y, t) {
      x /= scale;
      y /= scale;
      if (!head) {
        // 轻移时的短轨迹。离开页面或停顿后不跨越空白连线。
        if (!active || !hover || t - hover.t > 0.14) drift.length = 0;
        if (drift.length) {
          const dx = x - hover.x,
            dy = y - hover.y,
            d = Math.hypot(dx, dy);
          if (d > 300) drift.length = 0;
          else if (d > 4 && rng() > 0.46) {
            dust.push({
              x,
              y,
              z: 0,
              t,
              phase: rng() * TAU,
              vx: dx * 0.3,
              vy: dy * 0.4 - 18,
              vz: 0,
              life: 0.38 + rng() * 0.22,
              size: 0.94,
              kind: rng(),
              star: true
            });
          }
        }
        hover = { x, y, t };
        drift.push(hover);
        if (drift.length > 80) drift.shift();
        active = true;
        return;
      }
      if (!path) {
        if (Math.hypot(x - head.x, y - head.y) < 5.5) return;
        path = [{ ...head, s: 0 }];
        tracks.push(path);
        last = head;
      }
      const dx = x - last.x,
        dy = y - last.y,
        d = Math.hypot(dx, dy);
      if (d < 0.8) return;
      const gap = Math.max(0.002, t - last.t),
        steps = Math.min(120, Math.ceil(d / 3.2)),
        dn = d / steps;
      const power = 0.7 + Math.min(0.66, d / (gap * 1250));
      let s = path[path.length - 1].s,
        tx = dx / d,
        ty = dy / d;
      for (let i = 1; i <= steps; i++) {
        let u = i / steps,
          bx = last.x + dx * u,
          by = last.y + dy * u,
          tm = t - Math.min(0.048, gap) * (1 - u);
        s += dn;
        path.push({ x: bx, y: by, t: tm, s });
        if (rng() < dn * 0.32) grain(bx, by, tm, tx, ty, power);
        if (rng() < dn * 0.21) grain(bx, by, tm, tx, ty, 0.52 * power);
      }
      if (path.length > 900) path.splice(0, path.length - 900);
      if (dust.length > 1400) dust.splice(0, dust.length - 1400);
      last = { x, y, t };
    }
    function burst(x, y, t) {
      const sparks = [];
      for (let i = 0; i < 140; i++) {
        const a = i * 2.399963 + rng() * 0.19,
          z = 2 * rng() - 1,
          r = Math.sqrt(1 - z * z),
          energy = (48 + 114 * rng() ** 0.83) * (i < 10 ? 0.85 : 1),
          vx = r * cos(a) * energy,
          vy = r * sin(a) * energy;
        sparks.push({
          vx,
          vy,
          vz: z * energy,
          a,
          life: 0.75 + rng() * 0.86,
          rad: 0.82 + 1.6 * rng(),
          p: rng(),
          large: i < 10
        });
      }
      bursts.push({ x, y, t, sparks });
      if (bursts.length > 12) bursts.shift();
      active = true;
    }
    function end(x, y, t, cancel = false) {
      if (!head) return;
      if (!cancel && !path && Math.hypot(x / scale - head.x, y / scale - head.y) < 6.5)
        burst(x / scale, y / scale, t);
      head = last = path = null;
      hover = null;
    }
    function dot(x, y, r, k, color) {
      g.fillStyle = color;
      g.globalAlpha = clamp(k);
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    function shine(x, y, s, k) {
      stamp(g, azure, x, y, s * 2.5, 0.6 * k);
      stamp(g, glow, x, y, s * 1.43, 0.78 * k);
      stamp(g, white, x, y, s, k);
      stamp(g, glow, x, y, s * 1.42, k * 0.8, 0.9);
    }
    function shock(b, t) {
      const u = t - b.t,
        glint = Math.exp(-u * 3.66);
      const { x, y } = b;
      g.save();
      g.translate(x, y);
      stamp(g, azure, 0, 0, 170, glint * 0.95);
      stamp(g, aqua, 0, 0, 134, glint * 0.84);
      for (let i = 0; i < 2; i++) {
        let q = u - 0.085 * i;
        if (q < 0) continue;
        const rad = (104 + i * 38) * (1 - Math.exp(-q * 3.9)),
          k = (1 - smooth(q / 0.92)) * 0.87;
        if (k < 0.01) continue;
        const ref = g.createRadialGradient(0, 0, rad * 0.5, 0, 0, rad * 1.14);
        ref.addColorStop(0, 'rgba(116,225,255,0)');
        ref.addColorStop(0.48, 'rgba(142,231,255,.09)');
        ref.addColorStop(0.74, 'rgba(255,255,255,.45)');
        ref.addColorStop(0.8, 'rgba(23,123,255,.38)');
        ref.addColorStop(1, 'rgba(44,129,255,0)');
        dot(0, 0, rad * 1.14, k, ref);
        g.lineWidth = i ? 0.84 : 1.52;
        g.strokeStyle = 'white';
        g.beginPath();
        g.arc(0, 0, rad, 0, TAU);
        g.stroke();
      }
      for (let s of b.sparks) {
        let life = u / s.life;
        if (life > 1) continue;
        const k = 1 - smooth((life - 0.12) / 0.88),
          dz = 1 - Math.exp(-u * 4.1),
          v = 430 / (430 - s.vz * dz);
        const a = u * (s.p - 0.2) * 0.45,
          px = (s.vx * cos(a) - s.vy * sin(a)) * dz * v,
          py = (s.vy * cos(a) + s.vx * sin(a)) * dz * v + u * u * 17;
        const col = s.p > 0.68 ? '#207dfd' : s.p > 0.47 ? '#a2f9ff' : 'white';
        if (u < 0.45) {
          let z = 0.28 * Math.exp(-u * 6);
          g.globalAlpha = k * 0.81;
          g.lineWidth = 1.1 * v;
          g.strokeStyle = col;
          g.beginPath();
          g.moveTo(px * (1 - z), py * (1 - z));
          g.lineTo(px, py);
          g.stroke();
        }
        const tw = 0.66 + 0.34 * cos(s.a * 8 + life * TAU * 1.35);
        if (s.large) {
          stamp(g, azure, px, py, 22 * v, 0.89 * k);
          stamp(g, s.p > 0.72 ? ocean : white, px, py, (11 + 8 * tw) * v, k);
        } else dot(px, py, s.rad * v * (0.58 + 0.45 * tw), k * tw, col);
      }
      const fade = 1 - smooth((u - 0.12) / 1.02);
      if (fade > 0.001) {
        stamp(g, azure, 0, 0, 125, fade * 0.84);
        stamp(g, glow, 0, 0, 61, fade * 0.84);
        stamp(g, glow, 0, 0, 160, 0.88 * fade, 2.9);
        stamp(g, glow, 0, 0, 3, 0.74 * fade, 91);
        g.save();
        g.rotate(Math.PI / 4);
        stamp(g, white, 0, 0, 28 + glint * 32, fade * 0.68);
        g.restore();
        stamp(g, white, 0, 0, 47 + glint * 37, fade);
        stamp(g, glow, 0, 0, 15 + glint * 19, fade);
      }
      g.restore();
    }
    // 细蓝外缘使星光在云层、白色业务列表与夜间背景上都可见。
    function trace(t) {
      let distance = 0;
      g.lineCap = 'round';
      for (let i = drift.length - 1; i > 0; i--) {
        const p = drift[i],
          q = drift[i - 1],
          age = t - p.t;
        if (age > 0.53 || distance >= 350) break;
        const len = Math.hypot(q.x - p.x, q.y - p.y);
        const k = (1 - smooth(age / 0.53)) * (1 - smooth(distance / 350));
        if (len > 0) {
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(q.x, q.y);
          g.globalAlpha = 0.16 * k;
          g.lineWidth = 9 * k + 1;
          g.strokeStyle = '#54b9ff';
          g.stroke();
          g.globalAlpha = 0.6 * k;
          g.lineWidth = 3.6 * k + 0.4;
          g.strokeStyle = '#187afd';
          g.stroke();
          g.globalAlpha = 0.96 * k;
          g.lineWidth = 1.65 * k + 0.25;
          g.strokeStyle = '#edfeff';
          g.stroke();
          if (i % 3 === 0) stamp(g, glow, p.x, p.y, 8 * k, 0.38 * k);
        }
        distance += len;
      }
    }
    function ribbon(list, t) {
      const N = list.length;
      if (N < 2) return;
      const tip = list[N - 1],
        u = t - tip.t,
        alpha = 1 - smooth(u / 1.08);
      if (alpha <= 0) return;
      let visible = [];
      for (let i = N - 1; i >= 0; i--) {
        let p = list[i],
          age = t - p.t,
          d = tip.s - p.s;
        if (age > 1.38 || d > 735) break;
        const before = list[Math.max(0, i - 3)],
          after = list[Math.min(N - 1, i + 3)],
          dx = after.x - before.x,
          dy = after.y - before.y,
          m = Math.hypot(dx, dy) || 1;
        const k = (1 - smooth(age / 1.39)) * (1 - smooth(d / 740)) * clamp(0.18 + p.s / 42);
        const f = Math.min(1, age * 4),
          a = p.s * 0.021 - t * 6.4,
          delta = sin(a * 0.69) * f * 6;
        visible.push({
          x: p.x + (delta * dy) / m,
          y: p.y - (delta * dx) / m - 12 * age ** 2,
          tx: -dy / m,
          ty: dx / m,
          a,
          k,
          f,
          d
        });
        if (i % 3 === 0) {
          stamp(g, azure, p.x, p.y, 44 * k + 12, 0.31 * k);
          stamp(g, aqua, p.x, p.y, 24 * k + 6, 0.44 * k);
          stamp(g, glow, p.x, p.y, 15 * k + 5, 0.47 * k);
        }
      }
      if (visible.length < 2) return;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (let [band, width, col, shift] of [
        [0, 7, '#2687ff55', 0],
        [1, 1.35, '#0381f8', 1.4],
        [2, 1.25, '#e0ffff', 3.8],
        [3, 1, '#ffffff', 5.3],
        [4, 0.8, '#2187f5', 2.1],
        [5, 1.7, '#89fcff', 4.9],
        [0, 3.55, '#ffffff', 0]
      ]) {
        let x0, y0;
        g.strokeStyle = col;
        for (let i = 0; i < visible.length; i++) {
          let p = visible[i],
            offset = band ? p.f * (6 + 3.4 * band) * sin(p.a * 0.72 + shift) : 0;
          let x = p.x + p.tx * offset,
            y = p.y + p.ty * offset;
          if (i) {
            g.lineWidth = width * (0.19 + 0.81 * p.k);
            g.globalAlpha = p.k * (band ? 0.79 : 1);
            g.beginPath();
            g.moveTo(x0, y0);
            g.lineTo(x, y);
            g.stroke();
          }
          x0 = x;
          y0 = y;
        }
      }
      shine(tip.x, tip.y, 24 * alpha, alpha);
      stamp(g, glow, tip.x, tip.y, 52, alpha * 0.88, 2);
    }
    function draw(t) {
      if (!active) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.scale(scale, scale);
      tracks = tracks.filter((a) => a === path || t - a[a.length - 1].t < 1.4);
      dust = dust.filter((p) => t - p.t < p.life);
      bursts = bursts.filter((b) => t - b.t < 1.7);
      if (hover && !head) trace(t);
      for (let list of tracks) ribbon(list, t);
      for (const p of dust) {
        let u = t - p.t,
          life = u / p.life,
          k = 1 - smooth((life - 0.16) / 0.84),
          d = (1 - Math.exp(-3.4 * u)) * 0.44;
        let z = 1 + (p.z + d * p.vz) / 240;
        let x = p.x + cos(p.phase + u * 4) * u * 14 + p.vx * d,
          y = p.y + p.vy * d - 17 * u ** 2 + u * 15 * sin(p.phase + u * 3);
        let spark = 0.65 + 0.35 * cos(15 * u + p.phase),
          s = p.size * z * (1 - life * 0.4);
        if (p.star) {
          stamp(g, azure, x, y, 18 * z, 0.72 * k * spark);
          stamp(g, p.kind > 0.82 ? ocean : white, x, y, (5.2 + 6.5 * spark) * z, k);
        } else {
          dot(
            x,
            y,
            s * (0.75 + 0.25 * spark),
            k * spark,
            p.kind < 0.57 ? 'white' : p.kind < 0.81 ? '#1a7aff' : '#85fcff'
          );
        }
      }
      for (let b of bursts) shock(b, t);
      if (head && !path) shine(head.x, head.y, 18 + 6 * sin(Math.min(1, t - head.t) * 3), 1);
      if (hover && !head && t - hover.t < 0.44) {
        stamp(g, ice, hover.x, hover.y, 16, 0.92 * (1 - smooth((t - hover.t) / 0.44)));
      }
      active = Boolean(
        head || tracks.length || dust.length || bursts.length || (hover && t - hover.t < 0.56)
      );
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
    }
    return { start, move, end, resize, draw, reset, alive: () => active };
  }

  A.mountStarfield = function(root, signal) {
    const canvas = root.querySelector('#fx');
    if (!canvas || !canvas.getContext('2d')) return;
    const effects = createEffects(canvas);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const options = { capture: true, passive: true, signal };
    let frame = 0, pointer = null, ratio = 1;
    const time = () => performance.now() / 1000;
    function draw() {
      frame = 0;
      effects.draw(time());
      if (effects.alive()) wake();
    }
    function wake() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function reset() {
      pointer = null;
      cancelAnimationFrame(frame);
      frame = 0;
      effects.reset();
    }
    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      ratio = Math.min(devicePixelRatio || 1, 2, 2450 / Math.max(w, h));
      reset();
      effects.resize(Math.round(w*ratio), Math.round(h*ratio), w < h);
    }
    function coords(e) { return [e.clientX * ratio, e.clientY * ratio, time()]; }
    root.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || reduce.matches) return;
      pointer = e.pointerId;
      effects.start(...coords(e));
      wake();
    }, options);
    window.addEventListener('pointermove', e => {
      if (reduce.matches || document.hidden || !e.isPrimary || root.inert) return;
      if (pointer === null && (!root.contains(e.target) || e.pointerType === 'touch')) return;
      if (pointer !== null && e.pointerId !== pointer) return;
      effects.move(...coords(e));
      wake();
    }, options);
    function finish(e) {
      if (pointer !== e.pointerId) return;
      pointer = null;
      effects.end(...coords(e), e.type !== 'pointerup');
      wake();
    }
    window.addEventListener('pointerup', finish, options);
    window.addEventListener('pointercancel', finish, options);
    window.addEventListener('blur', reset, options);
    document.addEventListener('visibilitychange', reset, options);
    reduce.addEventListener('change', reset, {signal});
    const observer = new ResizeObserver(resize);
    resize();
    observer.observe(canvas);
    signal.addEventListener('abort', () => { observer.disconnect(); reset(); }, {once:true});
  };
})(window.AIYC);

/* 智算云创 · 首页淡蓝星空
   三维星环与星尘、拖动轨迹及单击星芒。同一组特效用于真人操作和演示。 */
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
  function createScene(root) {
    const $ = (s) => root.querySelector(s);
    const c = $('#sky'),
      g = c.getContext('2d', { alpha: false }),
      base = $('#plate'),
      rng = random(3391);
    let W, H, L, X, Y, mobile, drawWidth, shade;
    const drift = Array.from({ length: 760 }, () => [
      rng() * 1820 - 80,
      rng() * 850 - 50,
      rng(),
      rng(),
      rng() * TAU,
      rng()
    ]);
    const fixed = [
      [775, 35],
      [876, 138],
      [1115, 61],
      [1421, 85],
      [1638, 125],
      [1508, 136],
      [1600, 424],
      [947, 571],
      [810, 379],
      [836, 304],
      [937, 350],
      [830, 495],
      [1598, 256],
      [994, 248],
      [1224, 415]
    ];
    const ring = Array.from({ length: 1450 }, (_, i) => {
      let radius = 421 + 19 * (rng() + rng() + rng() - 1.5),
        thick = rng() ** 4;
      return [
        rng() * TAU,
        radius + thick * (rng() - 0.5) * 125,
        (rng() - 0.5) * (8 + thick * 56),
        rng(),
        rng() * TAU,
        i % 37 === 0
      ];
    });
    // Real particles on near-edge-on circular orbits. Positive depth crosses in front of the planet.
    const cs = cos(-0.315),
      sn = sin(-0.315),
      incl = 0.133,
      sl = Math.sqrt(1 - incl * incl);
    function position(a, r, z) {
      const x = r * cos(a),
        p = r * sin(a),
        y = p * incl - sl * z,
        d = p * sl + incl * z,
        scale = 6000 / (6000 - d);
      const px = 1226 + (cs * x - sn * y) * scale,
        py = 358 + (sn * x + cs * y) * scale;
      const k = d < 0 ? smooth((Math.hypot(px - 1277, py - 367) - 245) / 15) : 1;
      return [px, py, k, scale];
    }
    function meteor(t, begin, duration, x0, y0, x1, y1, s) {
      const p = (t - begin) / duration;
      if (p < 0 || p > 1) return;
      const k = sin(Math.PI * p) ** 1.4,
        x = lerp(x0, x1, p),
        y = lerp(y0, y1, p),
        len = s * (70 + 110 * k);
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(y0 - y, x0 - x));
      const grad = g.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, 'white');
      grad.addColorStop(0.3, 'rgba(231,250,255,.7)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = k;
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, -1.35 * s);
      g.lineTo(len, 0);
      g.lineTo(0, 1.35 * s);
      g.fill();
      stamp(g, glow, len * 0.25, 0, len * 0.69, k * 0.49, s * 4.1);
      stamp(g, glow, 0, 0, 18 * s, k);
      g.restore();
      stamp(g, white, x, y, 14 * s, k);
    }
    // Vary the perspective of wisps with depth. Only translucent cloud vapor is animated.
    const wisps = Array.from({ length: 170 }, (_, i) => {
      const z = rng() * 1.6 - 1.1,
        x = (rng() - 0.5) * 2440,
        y = 282 + sin(x * 0.004) * 57 + (rng() + rng() - 1) * 75;
      return [x, y, z, rng() * 113 + 54, rng() * TAU];
    });
    function resize(w, h, portrait) {
      W = c.width = w;
      H = c.height = h;
      mobile = portrait;
      L = mobile ? Math.max((0.627 * H) / 941, W / 1660) : Math.max(W / 1672, (H * 0.83) / 941);
      X = mobile ? Math.max(W - 1672 * L, Math.min(0, 0.5 * W - 1250 * L)) : (W - 1672 * L) * 0.87;
      Y = mobile ? 0 : Math.min(0, (H - 941 * L) * 0.26);
      if (!mobile && W / H > 2.23) {
        L = H / 747;
        X = W - 1672 * L;
        Y = 0;
      }
      drawWidth = 1672 * L;
      const bottom = 941 * L + Y,
        stop = Math.min(1, bottom / H);
      shade = g.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0, 'rgba(239,249,255,0)');
      shade.addColorStop(stop * (mobile ? 0.7 : 0.86), 'rgba(239,249,255,0)');
      shade.addColorStop(stop, bottom < H - 1 ? '#eff9ff' : 'rgba(239,249,255,.22)');
      shade.addColorStop(1, '#edf7ff');
    }
    function draw(t) {
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#eff9ff';
      g.fillRect(0, 0, W, H);
      g.drawImage(base, X, Y, drawWidth, 941 * L);
      if (X > 0) {
        let fade = g.createLinearGradient(X, 0, X + 300 * L, 0);
        fade.addColorStop(0, '#eff9ff');
        fade.addColorStop(1, 'rgba(239,249,255,0)');
        g.fillStyle = fade;
        g.fillRect(X - 1, 0, 302 * L, H);
      }
      g.setTransform(L, 0, 0, L, X, Y);
      g.fillStyle = '#ffffff';
      for (let [x, y, z, b, seed, spd] of drift) {
        const k = 1 / (1 - 0.14 * z),
          dt = (t * TAU) / 16;
        let u = 837 + (x - 837) * k + (6 + z * 14) * sin(seed + dt),
          v = 410 + (y - 410) * k + 9 * cos(seed + dt);
        let lum = (0.57 + 0.42 * cos(seed + dt * (2 + Math.floor(spd * 5)))) * smooth(u / 750);
        if (b > 0.966) {
          stamp(g, white, u, v, 3 + 8 * lum, lum);
          continue;
        }
        g.globalAlpha = lum * 0.84;
        let r = (0.6 + z * 1.8) * k;
        g.fillRect(u, v, r, r);
      }
      for (let i = 0; i < fixed.length; i++) {
        let [x, y] = fixed[i],
          k = (0.5 + 0.5 * sin(((t * TAU) / 16) * (4 + (i % 5)) + i * 1.915)) ** 3;
        stamp(g, glow, x, y, 22 + k * 27, 0.05 + k * 0.29);
        stamp(g, white, x, y, 8 + k * 13, k * 0.68);
        if (i % 3 === 1) stamp(g, glow, x, y, 65, k * 0.39, 1.3);
      }
      const tick = (TAU * t) / 16;
      for (let [start, r, alt, size, phase, big] of ring) {
        let a = start - tick,
          [x, y, k, f] = position(a, r, alt);
        if (!k) continue;
        let lumi = 0.48 + 0.46 * sin(phase + tick * 6),
          s = (0.6 + size * 1.55) * f;
        if (big) {
          stamp(g, white, x, y, (3.2 + lumi * 6) * f, k * lumi * 0.84);
          continue;
        }
        g.globalAlpha = k * lumi * 0.79;
        g.fillRect(x, y, s, s);
      }
      for (let j = 0; j < 3; j++) {
        const a = 2.32 - tick + (TAU * j) / 3;
        const [x, y, k] = position(a, 419 + j * 5, j * 2 - 1);
        const pulse = 0.68 + 0.3 * sin(5 * tick + j);
        let alpha = k * (j === 0 ? 1 : 0.7);
        for (let n = 1; n < 62; n++) {
          const [u, v, vis] = position(a + n * 0.004, 419 + j * 5, j * 2 - 1);
          stamp(g, glow, u, v, 3.7, (1 - n / 62) ** 2 * 0.57 * vis);
        }
        stamp(g, glow, x, y, 29, 0.64 * alpha);
        stamp(g, white, x, y, 12 + 11 * pulse, alpha);
        stamp(g, glow, x, y, 48, pulse * alpha * 0.67, 1.8);
      }
      const loop = t % 16;
      meteor(loop, 0.07, 2.02, 1075, 54, 645, 287, 0.95);
      meteor(loop, 3.15, 1.44, 734, 65, 493, 221, 0.7);
      meteor(loop, 12.07, 1.54, 1463, 51, 1165, 236, 0.8);
      meteor(loop, 5.9, 1.66, 1691, 253, 1405, 438, 0.72);
      meteor(loop, 8.15, 2.16, 920, 35, 482, 304, 1.13);
      meteor(loop, 8.78, 1.6, 962, 86, 631, 286, 0.56);
      meteor(loop, 13.83, 1.98, 1042, 175, 664, 384, 0.91);
      for (const [x, y, z, r, phase] of wisps) {
        const theta = tick + phase;
        const f = 3.7 / (3.7 - z),
          u = 830 + (x + 85 * sin(theta) + 26 * z) * f,
          v = 450 + (y + 22 * sin(theta + z)) * f;
        stamp(g, glow, u, v, r * 1.7 * f, 0.1 * (0.88 + 0.12 * sin(theta)), r * 0.52 * f);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.fillStyle = shade;
      g.fillRect(0, 0, W, H);
    }
    return { resize, draw };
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

  A.mountStarfield = function (root) {
    const hero = root.querySelector('.home-hero');
    const $ = (s) => hero.querySelector(s);
    const demo = $('#demo'),
      pause = $('#pause'),
      sky = $('#sky'),
      fx = root.querySelector('#fx'),
      plate = $('#plate'),
      pointer = $('#playhand');
    const menu = root.querySelector('.topbar');
    const cleanup = new AbortController();
    function listen(target, event, fn, options) {
      target.addEventListener(event, fn, { ...options, signal: cleanup.signal });
    }
    function pinned() {
      if (playback) setDemo(false);
      menu.classList.toggle('is-pinned', window.scrollY > 10);
    }
    const mouse = pointer.getContext('2d');
    if (!window.ResizeObserver || !window.IntersectionObserver) return () => cleanup.abort();
    if (!mouse || !fx.getContext('2d') || !sky.getContext('2d', { alpha: false }))
      return () => cleanup.abort();

    const scene = createScene(hero),
      effects = createEffects(fx);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let W = 0,
      H = 0,
      portrait = false,
      paused = reduce.matches || A.Store.state.ui.heroMotionPaused === true;
    let playback = false,
      pt = -1,
      pid = null,
      now = 0,
      bgTime = 0,
      visible = false,
      lastTick = 0,
      ready = false,
      lastBg = -1,
      raf = 0;
    let factorX = 1,
      factorY = 1,
      origin = null,
      blockClick = false;
    pinned();
    listen(window, 'scroll', pinned, { passive: true });

    // 背景按首屏排版，前景只分配一张视口尺寸的画布。
    function size() {
      const w = hero.clientWidth,
        h = hero.clientHeight;
      const vw = fx.clientWidth,
        vh = fx.clientHeight;
      if (!w || !h || !vw || !vh) return;
      const ratio = Math.min(devicePixelRatio || 1, 2, 2320 / Math.max(w, vw), 2160 / Math.max(h, vh));
      const width = Math.round(w * ratio),
        height = Math.round(h * ratio);
      const overlayW = Math.round(vw * ratio),
        overlayH = Math.round(vh * ratio);
      const mobile = matchMedia(
        '(max-aspect-ratio:11/10),(max-width:680px) and (orientation:portrait)'
      ).matches;
      const redraw = width !== W || height !== H || mobile !== portrait;
      if (!redraw && fx.width === overlayW && fx.height === overlayH) return;
      W = width;
      H = height;
      portrait = mobile;
      if (playback) setDemo(false);
      pid = null;
      origin = null;
      factorX = overlayW / vw;
      factorY = overlayH / vh;
      effects.resize(overlayW, overlayH, portrait);
      if (redraw && ready) paintSky();
      wake();
    }
    function paintSky() {
      scene.resize(W, H, portrait);
      scene.draw(bgTime);
      lastBg = bgTime;
      sky.hidden = false;
      plate.hidden = true;
    }
    // 演示轨迹由画面相对坐标定义，竖屏时只在上方天空演示。
    const moves = [
      [0, 0.48, 0.51],
      [1.32, 0.566, 0.306, 0.493, 0.515, 0.51, 0.32],
      [1.65, 0.566, 0.306],
      [2.74, 0.493, 0.573, 0.546, 0.316, 0.489, 0.495],
      [2.97, 0.493, 0.573],
      [4.29, 0.759, 0.274, 0.552, 0.746, 0.672, 0.301],
      [5.36, 0.691, 0.451, 0.957, 0.198, 0.866, 0.687],
      [6.73, 0.908, 0.533, 0.545, 0.239, 0.736, 0.688],
      [6.95, 0.908, 0.533],
      [8.27, 0.829, 0.322, 0.979, 0.465, 0.885, 0.29],
      [8.73, 0.829, 0.322],
      [9.64, 0.639, 0.537, 0.75, 0.324, 0.679, 0.49],
      [10.05, 0.639, 0.537],
      [10.88, 0.507, 0.36, 0.59, 0.518, 0.555, 0.367],
      [11.02, 0.507, 0.36],
      [12.27, 0.811, 0.596, 0.638, 0.236, 0.702, 0.673],
      [13.14, 0.765, 0.384, 0.97, 0.492, 0.904, 0.268],
      [14.53, 0.493, 0.64, 0.613, 0.497, 0.594, 0.721],
      [14.8, 0.493, 0.64],
      [15.75, 0.435, 0.77, 0.526, 0.714, 0.466, 0.765],
      [16, 0.435, 0.77]
    ];
    const events = [
      [1.33, 1],
      [1.46, 0],
      [2.86, 1],
      [6.85, 0],
      [8.34, 1],
      [8.48, 0],
      [9.7, 1],
      [9.83, 0],
      [10.95, 1],
      [14.66, 0]
    ];
    function point(t) {
      let i = 1;
      while (i < moves.length - 1 && t > moves[i][0]) i++;
      let a = moves[i - 1],
        b = moves[i],
        u = clamp((t - a[0]) / (b[0] - a[0])),
        v = 1 - u;
      function coord(j) {
        return (
          v * v * v * a[j] +
          3 * v * v * u * (b[j + 2] ?? a[j]) +
          3 * v * u * u * (b[j + 4] ?? b[j]) +
          u * u * u * b[j]
        );
      }
      const x = coord(1),
        y = coord(2);
      return portrait ? [(0.07 + (x - 0.42) * 1.62) * W, (0.104 + (y - 0.18) * 0.64) * H] : [x * W, y * H];
    }
    function cursor(x, y, t, pressed) {
      mouse.clearRect(0, 0, W, H);
      let a = smooth((t - 0.38) / 0.64) * (1 - smooth((t - 14.98) / 0.66));
      if (a <= 0) return;
      const f = portrait ? W / 544 : W / 1550;
      mouse.save();
      mouse.translate(x, y);
      mouse.scale(f, f);
      mouse.globalAlpha = a;
      mouse.shadowColor = '#0f43884a';
      mouse.shadowBlur = 5 * f;
      mouse.shadowOffsetY = 2 * f;
      if (portrait) {
        mouse.strokeStyle = '#0c69dd';
        mouse.fillStyle = pressed ? '#ffffffac' : '#ffffff5c';
        mouse.lineWidth = 1.2;
        mouse.beginPath();
        mouse.arc(0, 0, pressed ? 12 : 16, 0, TAU);
        mouse.fill();
        mouse.stroke();
      } else {
        if (pressed) mouse.scale(0.88, 0.88);
        mouse.fillStyle = pressed ? '#1064d9' : '#153665';
        mouse.strokeStyle = '#fff';
        mouse.lineJoin = 'round';
        mouse.lineWidth = 1.75;
        mouse.beginPath();
        mouse.moveTo(0.2, 0);
        mouse.lineTo(3.5, 22);
        mouse.lineTo(8.2, 16.1);
        mouse.lineTo(12.8, 25.5);
        mouse.lineTo(17.2, 23.3);
        mouse.lineTo(12.4, 14);
        mouse.lineTo(20, 13.2);
        mouse.closePath();
        mouse.fill();
        mouse.stroke();
      }
      mouse.restore();
    }
    function simulate(t, clock) {
      // 演示指针属于首屏，投射到独立的前景时需考虑页面滚动。
      const r = hero.getBoundingClientRect();
      const project = ([x, y]) => [
        (r.left + (x * r.width) / W) * factorX,
        (r.top + (y * r.height) / H) * factorY
      ];
      let down = false;
      for (const [at, pressed] of events) {
        if (t < at) break;
        if (pt < at) {
          let [x, y] = project(point(at));
          if (pressed) effects.start(x, y, clock + at - t);
          else effects.end(x, y, clock + at - t);
        }
        down = !!pressed;
      }
      const [x, y] = point(t);
      if (t > 0.48 && t < 15.4) effects.move(...project([x, y]), clock);
      cursor(x, y, t, down);
      pt = t;
    }

    function setDemo(flag) {
      playback = flag;
      pt = 0;
      effects.reset();
      pid = null;
      pointer.hidden = !flag;
      pointer.width = flag ? W : 1;
      pointer.height = flag ? H : 1;
      demo.innerHTML =
        A.icon(flag ? 'stop' : 'play', 16) + '<span>' + (flag ? '停止演示' : '星空演示') + '</span>';
      demo.setAttribute('aria-pressed', String(flag));
      if (flag) wake();
    }
    function setPause(p) {
      paused = p;
      pause.title = p ? '播放星空动画' : '暂停星空动画';
      pause.setAttribute('aria-label', pause.title);
      pause.innerHTML = A.icon(p ? 'play' : 'pause', 18);
      if (p) {
        if (playback) setDemo(false);
        effects.reset();
        pid = null;
        origin = null;
      }
      hero.classList.toggle('paused', p);
      wake();
    }
    // 首屏离开视口时仅停绘背景。下方页面按需启动短暂的指针动画。
    function needsFrame() {
      return !document.hidden && (playback || (!paused && ((ready && visible) || effects.alive())));
    }
    function wake() {
      if (raf || !needsFrame()) return;
      lastTick = performance.now();
      raf = requestAnimationFrame(tick);
    }
    function tick(ms) {
      raf = 0;
      if (!needsFrame()) return;
      const dt = Math.max(0, Math.min(0.1, (ms - lastTick) * 0.001));
      lastTick = ms;
      now += dt;
      if (!paused && ready && visible) {
        bgTime += dt;
        if (bgTime - lastBg >= 0.031) {
          scene.draw(bgTime);
          lastBg = bgTime;
        }
      }
      if (playback) {
        if (pt + dt >= 16) setDemo(false);
        else simulate(pt + dt, now);
      }
      effects.draw(now);
      if (needsFrame()) raf = requestAnimationFrame(tick);
    }
    function local(e) {
      return [e.clientX * factorX, e.clientY * factorY, now];
    }
    const observe = { capture: true, passive: true };
    function cancel() {
      if (pid !== null) effects.end(0, 0, now, true);
      pid = origin = null;
      if (playback) setDemo(false);
    }
    // 被动监听，不把指针捕获到画布。按键、表单和链接仍收到原事件。
    listen(
      root,
      'pointerdown',
      (e) => {
        blockClick = false;
        if (!e.isPrimary || e.button !== 0) return;
        if (playback && !demo.contains(e.target)) setDemo(false);
        if (paused || playback || demo.contains(e.target) || pause.contains(e.target)) return;
        pid = e.pointerId;
        origin = { x: e.clientX, y: e.clientY, control: e.target.closest('a,button') };
        effects.start(...local(e));
        wake();
      },
      observe
    );
    listen(
      window,
      'pointermove',
      (e) => {
        if (paused || playback || !e.isPrimary || document.hidden) return;
        if (pid !== null && e.pointerId !== pid) return;
        if (pid === null && (e.pointerType === 'touch' || !root.contains(e.target))) return;
        if (origin && origin.control && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 9)
          blockClick = true;
        effects.move(...local(e));
        wake();
      },
      observe
    );
    function finish(e) {
      if (e.pointerId !== pid) return;
      effects.end(...local(e), e.type !== 'pointerup');
      pid = origin = null;
      wake();
    }
    listen(window, 'pointerup', finish, observe);
    listen(window, 'pointercancel', finish, observe);
    // 部分浏览器在原生滚动开始后取消 PointerEvent，继续采样单指坐标而不阻断滚动。
    listen(
      root,
      'touchmove',
      (e) => {
        if (e.touches.length !== 1 || paused || playback || pid !== null) return;
        effects.move(...local(e.touches[0]));
        wake();
      },
      observe
    );
    listen(root, 'dragstart', (e) => {
      if (pid !== null && e.target.closest('a,img')) e.preventDefault();
    });
    listen(
      root,
      'click',
      (e) => {
        if (!blockClick || !e.detail) return;
        blockClick = false;
        e.preventDefault();
        e.stopPropagation();
      },
      { capture: true }
    );
    listen(window, 'blur', cancel);
    listen(document, 'keydown', (e) => {
      if (e.key === 'Escape') cancel();
    });
    listen(demo, 'click', () => setDemo(!playback));
    listen(pause, 'click', () => {
      cancel();
      setPause(!paused);
      A.Store.state.ui.heroMotionPaused = paused;
      A.Store.save();
    });
    listen(reduce, 'change', () => setPause(reduce.matches || A.Store.state.ui.heroMotionPaused === true));
    listen(document, 'visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        cancel();
        effects.reset();
      } else wake();
    });
    const resizeObserver = new ResizeObserver(size);
    const viewing = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible && playback) setDemo(false);
      wake();
    });
    function start() {
      if (ready || cleanup.signal.aborted || !plate.naturalWidth) return;
      ready = true;
      paintSky();
      wake();
    }
    size();
    setPause(paused);
    $('.star-controls').hidden = false;
    resizeObserver.observe(hero);
    resizeObserver.observe(fx);
    viewing.observe(hero);
    if (plate.complete) start();
    else listen(plate, 'load', start);
    return function () {
      cleanup.abort();
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      viewing.disconnect();
    };
  };
})(window.AIYC);

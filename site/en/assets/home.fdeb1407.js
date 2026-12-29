(() => {
if (!navigation) return;

(function () {
  'use strict';

  const format = new Intl.NumberFormat('en-US');
  const inset = 18;
  const clamp = value => Math.max(0, Math.min(1, value));
  const easeOut = t => 1 - (1 - t) ** 3;
  const ramp = (t, start, duration) => clamp((t - start) / duration);

  function translate(node, x) {
    node.setAttribute('transform', 'translate(' + x + ' 0)');
  }

  function createRuler(svg) {
    const parts = {};
    svg.querySelectorAll('[data-ig38-part]').forEach(node => { parts[node.dataset.ig38Part] = node; });
    const actual = svg.querySelector('[data-ig38-value="actual"]');
    const limit = svg.querySelector('[data-ig38-value="limit"]');
    const actualText = actual.parentNode;
    const clip = svg.querySelector('#ig36-chart-clip rect');
    const ticks = svg.querySelector('#ig38-ticks');
    const strokes = [[], [], []];
    for (let i = 0; i <= 100; i++) {
      const type = i % 25 === 0 ? 2 : i % 5 === 0 ? 1 : 0;
      strokes[type].push('M' + i + ' 116v' + [4, 8, 12][type]);
    }
    Array.from(ticks.children).forEach((path, i) => path.setAttribute('d', strokes[i].join('')));
    let width = 0;

    function resize(nextWidth) {
      width = Math.max(0, nextWidth - inset * 2);
      if (!width) return;
      const end = inset + width;
      svg.setAttribute('viewBox', '0 0 ' + nextWidth + ' 150');
      for (const node of [clip, parts.track, parts.texture]) {
        node.setAttribute('x', inset);
        node.setAttribute('width', width);
      }
      parts.axis.setAttribute('x1', inset);
      parts.axis.setAttribute('x2', end);
      parts.measured.setAttribute('x', inset);
      parts.highlight.setAttribute('x1', inset);
      ticks.setAttribute('transform', 'translate(' + inset + ' 0) scale(' + (width / 100) + ' 1)');
      Array.from(parts['tick-labels'].children).forEach((node, i) => node.setAttribute('x', inset + width * i / 4));
      translate(parts.wall, end);
    }

    function setModel(model) {
      actual.textContent = format.format(model.measured);
      limit.textContent = format.format(model.limit);
      svg.dataset.model = model.key;
      svg.dataset.extent = model.limit;
    }

    function draw(ratio, progress) {
      if (!width) return;
      const measuredX = inset + width * ratio;
      const fill = easeOut(ramp(progress, 0, .75));
      const front = inset + width * ratio * fill;
      const glintWidth = Math.min(front - inset, 42);
      const energy = 1 - ramp(progress, .51, .42);
      const impact = ramp(progress, .68, .32);

      translate(parts['tick-light'], front);
      parts['tick-sweep'].style.opacity = energy;
      parts.measured.setAttribute('width', front - inset);
      parts.highlight.setAttribute('x2', front);
      translate(parts.probe, front);
      parts.probe.style.opacity = fill ? 1 : 0;
      parts.glint.setAttribute('x', front - glintWidth);
      parts.glint.setAttribute('width', glintWidth);
      parts.glint.style.opacity = energy;

      translate(parts['actual-caption'], measuredX);
      parts['actual-caption'].style.opacity = ramp(progress, .4, .35);
      const left = inset + 49;
      const right = Math.max(left, inset + width - 49);
      actualText.setAttribute('x', Math.max(left, Math.min(right, measuredX)) - measuredX);

      parts.ring.setAttribute('transform', 'scale(' + (1 + 2.4 * easeOut(impact)) + ')');
      parts.ring.style.opacity = .82 * Math.sin(impact * Math.PI) * (1 - impact);
    }

    return { setModel, resize, draw };
  }

  function mountDesign(design, doc, view, media, options) {
    const figures = [...design.querySelectorAll('.ig36-design-unit')];
    const inView = new Set();
    function syncFigures() {
      if (options.signal.aborted) return;
      figures.forEach(figure => {
        const playing = (!view.IntersectionObserver || inView.has(figure)) && !doc.hidden && !media.matches;
        figure.classList.toggle('ig36-playing', playing);
      });
    }
    const observer = view.IntersectionObserver && new view.IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && entry.intersectionRatio >= .32) inView.add(entry.target);
        else inView.delete(entry.target);
      });
      syncFigures();
    }, { threshold: [.32] });
    if (observer) figures.forEach(figure => observer.observe(figure));
    doc.addEventListener('visibilitychange', syncFigures, options);
    media.addEventListener('change', syncFigures, options);
    syncFigures();

    return function () {
      if (observer) observer.disconnect();
      figures.forEach(figure => figure.classList.remove('ig36-playing'));
    };
  }

  function mountLimit(section, doc, view, media, options) {
    const query = selector => section.querySelector(selector);
    const scope = query('.ig36-scope');
    const chart = query('.ig36-chart');
    const replayButton = query('.ig36-replay');
    const reading = query('[data-ig36-reading]');
    const fraction = query('[data-ig36-fraction]');
    const measured = query('[data-ig36-value="measured"]');
    const limit = query('[data-ig36-value="limit"]');
    const status = query('[data-ig36-status]');
    const buttons = [...section.querySelectorAll('[data-ig36-model]')];
    const models = buttons.map(button => {
      const measured = Number(button.dataset.measured);
      const limit = Number(button.dataset.limit);
      const ratio = measured / limit;
      button.style.setProperty('--ig-model-fill', ratio * 100 + '%');
      button.querySelector('.ig36-model-ratio').textContent = Math.round(ratio * 100) + '%';
      return { key: button.dataset.ig36Model, name: button.querySelector('.ig36-model-name').textContent,
        measured, limit, ratio };
    });
    const ruler = createRuler(chart);
    let model;
    let visible = !view.IntersectionObserver;
    let animation = null;
    let frame = 0;
    let lastFrame = null;
    let progress = 1;
    let disposed = false;

    function draw() {
      ruler.draw(model.ratio, progress);
    }

    function select(index) {
      model = models[index];
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      const percent = Math.round(model.ratio * 100);
      reading.textContent = percent;
      measured.textContent = format.format(model.measured);
      limit.textContent = format.format(model.limit);
      fraction.textContent = measured.textContent + ' / ' + limit.textContent;
      status.textContent = model.name + ': latest measured throughput is about ' + percent + '% of the theoretical physical limit.';
      ruler.setModel(model);
    }

    function cancelFrame() {
      if (frame) view.cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = null;
    }

    function settle() {
      cancelFrame();
      animation = null;
      progress = 1;
      section.dataset.ig38Motion = 'idle';
      draw();
    }

    function schedule() {
      if (!animation || frame || !visible || doc.hidden || media.matches || disposed) return;
      if (lastFrame === null) lastFrame = view.performance.now();
      frame = view.requestAnimationFrame(advance);
    }

    function advance(now) {
      frame = 0;
      if (!animation || !visible || doc.hidden || media.matches || disposed) return;
      animation.elapsed += Math.max(0, now - lastFrame);
      lastFrame = now;
      if (animation.elapsed >= animation.duration) {
        settle();
        return;
      }
      progress = animation.elapsed / animation.duration;
      draw();
      schedule();
    }

    function animate(kind, duration) {
      if (media.matches) return settle();
      cancelFrame();
      section.dataset.ig38Motion = kind;
      animation = { elapsed: 0, duration };
      progress = 0;
      draw();
      schedule();
    }

    buttons.forEach((button, index) => {
      button.addEventListener('click', () => {
        if (models[index] === model) return;
        select(index);
        if (visible) animate('model', 590);
        else settle();
      }, options);
      button.addEventListener('keydown', event => {
        const next = {
          ArrowLeft: (index - 1 + buttons.length) % buttons.length,
          ArrowRight: (index + 1) % buttons.length,
          Home: 0,
          End: buttons.length - 1
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        buttons[next].focus();
        buttons[next].click();
      }, options);
    });
    replayButton.addEventListener('click', () => animate('replay', 940), options);

    let introPending = !media.matches;
    const observer = view.IntersectionObserver && new view.IntersectionObserver(entries => {
      if (disposed) return;
      visible = entries[0].isIntersecting && entries[0].intersectionRatio >= .32;
      if (!visible) {
        cancelFrame();
      } else if (introPending) {
        introPending = false;
        if (!animation) animate('intro', 940);
        else schedule();
      } else {
        schedule();
      }
    }, { threshold: [.32] });

    function resize(width) {
      ruler.resize(width);
      draw();
    }
    const resizeObserver = view.ResizeObserver && new view.ResizeObserver(entries => {
      if (!disposed) resize(entries[0].contentRect.width);
    });
    if (resizeObserver) resizeObserver.observe(chart);
    else view.addEventListener('resize', () => resize(chart.getBoundingClientRect().width), options);

    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) cancelFrame();
      else schedule();
    }, options);
    function syncMotion() {
      replayButton.hidden = media.matches;
      if (media.matches) {
        introPending = false;
        settle();
      }
    }
    media.addEventListener('change', syncMotion, options);

    const initiallySelected = buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true');
    select(Math.max(0, initiallySelected));
    resize(chart.getBoundingClientRect().width);
    settle();
    syncMotion();
    if (observer) observer.observe(scope);
    else if (introPending) animate('intro', 940);

    return function () {
      disposed = true;
      if (observer) observer.disconnect();
      if (resizeObserver) resizeObserver.disconnect();
      cancelFrame();
    };
  }

  window.igStory36 = function (main) {
    const doc = main.ownerDocument;
    const view = doc.defaultView;
    const media = view.matchMedia('(prefers-reduced-motion: reduce)');
    const signals = new view.AbortController();
    const options = { signal: signals.signal };
    const design = main.querySelector('.ig36-design');
    const limit = main.querySelector('.ig36-limit');
    const cleanupDesign = design && mountDesign(design, doc, view, media, options);
    const cleanupLimit = limit && mountLimit(limit, doc, view, media, options);
    return function () {
      signals.abort();
      if (cleanupDesign) cleanupDesign();
      if (cleanupLimit) cleanupLimit();
    };
  };
})();



/* InferGround v3.6 · Hero 计算阵列光场（自包含，无外部依赖）
 * window.makeIGField(canvas) -> { setModel(our, ref, index), replay(), pause(bool), destroy() }
 * 宿主需以 CSS 给定 canvas 尺寸（如 width:100%;height:100%;display:block），画布本身透明，底色由页面提供（#061411）。
 */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;
  var NP = 8, SP = 0.52, PH = 1.72, PW = 1.22, SLOPE = 0.10, THK = 0.05;
  var PX = [];
  for (var pi = 0; pi < NP; pi++) PX.push((pi - 3.5) * SP);
  var XIN = PX[0] - 0.04, XOUT = PX[NP - 1] + 0.04;
  var X0 = -7.6, X1 = 7.6, SPAN = X1 - X0;
  var BY = [0.31, -0.31], BZ = [0.07, -0.07], BR = [0.13, 0.118];
  var PSI0 = 0.76, PHI0 = 0.25, DCAM = 11;
  var BASEV = 1.85, POOL = 3000, NPART = POOL * 2, NS = 12;
  var XP0 = -5.4, VPK = 2.3, PK_EVERY = 3.8;
  var XS0 = PX[0] - 0.5, VS = 3.0;
  var TWS = [0.85, 1.12, 0.68, 1.32];

  var C_MINT = '114,246,189', C_MINT_HI = '206,255,234', C_PORC = '214,230,222', C_PORC_HI = '246,250,247';
  var C_ORG = '255,121,59', C_ORG_HI = '255,182,140';
  var TA = [0.08, 0.17, 0.33, 0.62], HA = [0.42, 0.72, 1.0];
  var TC = [C_MINT, C_PORC, C_ORG], HC = [C_MINT_HI, C_PORC_HI, C_ORG_HI], LW = [1.0, 0.85, 1.15];
  var TSTY = [], HSTY = [];
  for (var ci = 0; ci < 3; ci++) {
    for (var li = 0; li < 4; li++) TSTY.push('rgba(' + TC[ci] + ',' + TA[li] + ')');
    for (li = 0; li < 3; li++) HSTY.push('rgba(' + HC[ci] + ',' + HA[li] + ')');
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, seed) {
    var h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, seed) {
    return vnoise(x, y, seed) * 0.58 + vnoise(x * 2.03, y * 2.03, seed + 7) * 0.28 + vnoise(x * 4.1, y * 4.1, seed + 13) * 0.14;
  }
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  function chamfer(g, x, y, w, h, a, b) {
    g.beginPath();
    g.moveTo(x + a, y); g.lineTo(x + w - b, y); g.lineTo(x + w, y + b);
    g.lineTo(x + w, y + h - a); g.lineTo(x + w - a, y + h); g.lineTo(x + b, y + h);
    g.lineTo(x, y + h - b); g.lineTo(x, y + a); g.closePath();
  }
  function glowSprite(size, rgb, core) {
    var c = mk(size, size), g = c.getContext('2d'), r = size / 2;
    var gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(' + core + ',1)');
    gr.addColorStop(0.1, 'rgba(' + core + ',0.8)');
    gr.addColorStop(0.32, 'rgba(' + rgb + ',0.3)');
    gr.addColorStop(0.66, 'rgba(' + rgb + ',0.07)');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return c;
  }

  // 共享精灵（首个实例时生成）
  var SPR = null;
  function sprites() {
    if (SPR) return SPR;
    var halo = mk(256, 256), hg = halo.getContext('2d');
    var gr = hg.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(34,128,98,0.30)');
    gr.addColorStop(0.35, 'rgba(20,84,64,0.16)');
    gr.addColorStop(0.7, 'rgba(10,46,36,0.05)');
    gr.addColorStop(1, 'rgba(10,46,36,0)');
    hg.fillStyle = gr; hg.fillRect(0, 0, 256, 256);
    var gm = glowSprite(128, C_MINT, '236,255,246');
    var gw = glowSprite(128, '200,224,214', '255,255,255');
    var go = glowSprite(64, C_ORG, '255,214,190');
    var soft = mk(128, 128), sg = soft.getContext('2d');
    var sgr = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
    sgr.addColorStop(0, 'rgba(114,246,189,0.5)'); sgr.addColorStop(0.55, 'rgba(114,246,189,0.22)');
    sgr.addColorStop(0.8, 'rgba(114,246,189,0.06)'); sgr.addColorStop(1, 'rgba(114,246,189,0)');
    sg.fillStyle = sgr; sg.fillRect(0, 0, 128, 128);
    var streak = mk(256, 14), stg = streak.getContext('2d');
    stg.drawImage(gw, 0, 0, 256, 14);
    stg.globalCompositeOperation = 'lighter';
    stg.drawImage(gm, 64, 0, 128, 14);
    var band = mk(8, 96), bg = band.getContext('2d');
    var bgr = bg.createLinearGradient(0, 0, 0, 96);
    bgr.addColorStop(0, 'rgba(114,246,189,0)');
    bgr.addColorStop(0.72, 'rgba(114,246,189,0.20)');
    bgr.addColorStop(0.93, 'rgba(232,255,246,0.95)');
    bgr.addColorStop(1, 'rgba(232,255,246,0)');
    bg.fillStyle = bgr; bg.fillRect(0, 0, 8, 96);
    SPR = { halo: halo, gm: gm, gw: gw, go: go, soft: soft, streak: streak, band: band };
    return SPR;
  }

  function makeIGField(canvas) {
    var noop = { setModel: function () {}, replay: function () {}, pause: function () {}, destroy: function () {} };
    if (!canvas || !canvas.getContext) return noop;
    var ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return noop;
    var S = sprites();

    var destroyed = false, sized = false;
    var W = 0, H = 0, dpr = 1;
    var F = 1, CX = 0, CY = 0, kMid = 0.1;
    var cps = Math.cos(PSI0), sps = Math.sin(PSI0), cph = Math.cos(PHI0), sph = Math.sin(PHI0);
    var qx = 0, qy = 0, qk = 0, ly = 0, lz = 0;
    var T = 0, T0 = 0, nextPk = 0;
    var camX = 0, camY = 0, tgtX = 0, tgtY = 0;
    var frac = [0.5, 0.25], vO = VPK * 2, vR = VPK, tw = TWS[0], twT = TWS[0], swFlash = 0;
    var packets = [];
    var flash = new Float32Array(NP * 2);
    var edgeA = new Float32Array(NP), reveal = new Float32Array(NP);
    var userPaused = false, hiddenDoc = !!document.hidden, onScreen = true, reduced = false;
    var raf = 0, last = 0;

    // ---------- 粒子 ----------
    var pb = new Uint8Array(NPART), pcl = new Uint8Array(NPART);
    var px = new Float32Array(NPART), pspd = new Float32Array(NPART), prank = new Float32Array(NPART);
    var pv = new Float32Array(NPART), pbr = new Float32Array(NPART), plen = new Float32Array(NPART);
    var pth = new Float32Array(NPART), prho = new Float32Array(NPART), pfan = new Float32Array(NPART);
    var pzf = new Float32Array(NPART), pph = new Float32Array(NPART);
    (function initStatic() {
      var R = rng(20261212);
      for (var b = 0; b < 2; b++) {
        var sTh = [], sRho = [], sFan = [], sZf = [], sPh = [];
        for (var k = 0; k < NS; k++) {
          sTh.push(R() * TAU);
          sRho.push(0.22 + 0.78 * Math.sqrt(R()));
          sFan.push((b ? -0.40 : -0.34) + (b ? 0.58 : 0.68) * (k / (NS - 1)) + (R() - 0.5) * 0.03);
          sZf.push((R() - 0.5) * 0.28);
          sPh.push(k * 0.23 + R() * 0.2);
        }
        for (var j = 0; j < POOL; j++) {
          var p = b * POOL + j, loose = R() < 0.08, k2 = (R() * NS) | 0;
          pb[p] = b;
          prank[p] = R();
          pspd[p] = 0.84 + 0.36 * R();
          pbr[p] = R() < 0.04 ? 1.35 : 0.32 + 0.66 * Math.pow(R(), 0.7);
          plen[p] = 0.26 + 0.52 * R();
          if (loose) {
            pth[p] = R() * TAU; prho[p] = Math.sqrt(R()) * 1.25; pfan[p] = (R() - 0.5) * 0.7;
            pzf[p] = (R() - 0.5) * 0.4; pph[p] = R() * TAU;
          } else {
            pth[p] = sTh[k2] + (R() - 0.5) * 0.2; prho[p] = clamp(sRho[k2] + (R() - 0.5) * 0.06, 0, 1.15);
            pfan[p] = sFan[k2] + (R() - 0.5) * 0.025; pzf[p] = sZf[k2] + (R() - 0.5) * 0.04; pph[p] = sPh[k2] + (R() - 0.5) * 0.12;
          }
          pcl[p] = b ? 1 : (R() < 0.006 ? 2 : 0);
        }
      }
    })();
    function placeParticles(intro) {
      for (var p = 0; p < NPART; p++) {
        px[p] = intro ? -4.2 - Math.random() * (SPAN - 3.2) : X0 + Math.random() * SPAN;
        pv[p] = prank[p] < frac[pb[p]] ? 1 : 0;
      }
    }

    // 背景尘埃与近景虚焦
    var dust = [], bokeh = [];
    (function () {
      var R = rng(77);
      for (var i = 0; i < 170; i++) dust.push([-6 + R() * 12.5, -1.7 + R() * 3.8, -3 + R() * 6, 0.3 + R() * 0.7]);
      for (i = 0; i < 6; i++) bokeh.push([-6.4 + R() * 1.6, -1.2 + R() * 2.6, -1.8 + R() * 3.0, 0.5 + R() * 0.5]);
    })();

    // ---------- 投影 ----------
    function setCam(psi, phi) { cps = Math.cos(psi); sps = Math.sin(psi); cph = Math.cos(phi); sph = Math.sin(phi); }
    function P3(x, y, z) {
      var xr = x * cps - z * sps, zr = x * sps + z * cps;
      var yv = y * cph + zr * sph, zv = zr * cph - y * sph;
      var k = F / (DCAM + zv);
      qx = CX + xr * k; qy = CY - yv * k; qk = k;
    }
    function lat(x, b, th0, rho, fan, zf, ph) {
      var R = BR[b], cy = SLOPE * x + BY[b], cz = BZ[b], amp = 0.07, fy = 0, fz = 0, e;
      if (x < XIN) {
        e = XIN - x;
        cy += (b ? -0.036 : 0.05) * e * Math.sqrt(e);
        cz += (b ? 0.10 : -0.12) * e;
        R += 0.05 * e; amp += 0.022 * e;
      } else if (x > XOUT) {
        e = x - XOUT;
        R += 0.025 * e; fy = fan * Math.pow(e, 1.28); fz = zf * e;
      }
      var th = th0 + x * tw + T * (b ? 0.33 : -0.38);
      ly = cy + R * rho * Math.sin(th) + amp * Math.sin(1.6 * x - 2.0 * T + ph + b * 1.3) + fy;
      lz = cz + R * rho * Math.cos(th) + fz;
    }

    // ---------- 晶片纹理 ----------
    var texW = 0, texH = 0, pad = 0, edgeTex = null, detTex = [], chA = 0, chB = 0;
    var A = new Float64Array(6);

    function paintEdge() {
      var c = mk(texW + pad * 2, texH + pad * 2), g = c.getContext('2d');
      var w = texW, h = texH, s = h / 600, a = chA, b = chB;
      g.translate(pad, pad);
      g.save(); g.shadowColor = 'rgba(114,246,189,0.9)'; g.shadowBlur = 20 * s;
      chamfer(g, 0, 0, w, h, a, b); g.strokeStyle = 'rgba(114,246,189,0.45)'; g.lineWidth = 2.6 * s; g.stroke();
      g.restore();
      g.save(); g.shadowColor = 'rgba(160,255,215,0.95)'; g.shadowBlur = 6 * s;
      chamfer(g, 0, 0, w, h, a, b); g.strokeStyle = 'rgba(150,255,212,0.7)'; g.lineWidth = 1.5 * s; g.stroke();
      g.restore();
      chamfer(g, 0, 0, w, h, a, b); g.strokeStyle = 'rgba(238,255,248,0.95)'; g.lineWidth = 0.8 * s; g.stroke();
      // 主光高光：上沿与左沿
      var hl = g.createLinearGradient(0, 0, w, 0);
      hl.addColorStop(0, 'rgba(255,255,255,0.95)'); hl.addColorStop(0.45, 'rgba(230,255,245,0.45)'); hl.addColorStop(1, 'rgba(230,255,245,0)');
      g.beginPath(); g.moveTo(a, 0); g.lineTo(w - b, 0); g.strokeStyle = hl; g.lineWidth = 2.0 * s; g.stroke();
      var vl = g.createLinearGradient(0, 0, 0, h);
      vl.addColorStop(0, 'rgba(255,255,255,0.9)'); vl.addColorStop(0.5, 'rgba(230,255,245,0.25)'); vl.addColorStop(1, 'rgba(230,255,245,0)');
      g.beginPath(); g.moveTo(0, a); g.lineTo(0, h - b); g.strokeStyle = vl; g.lineWidth = 1.7 * s; g.stroke();
      // 角标
      var o = 7 * s, L = 0.08 * w;
      g.strokeStyle = 'rgba(190,255,228,0.85)'; g.lineWidth = 1.2 * s;
      g.beginPath();
      g.moveTo(-o, -o + L); g.lineTo(-o, -o); g.lineTo(-o + L, -o);
      g.moveTo(w + o - L, h + o); g.lineTo(w + o, h + o); g.lineTo(w + o, h + o - L);
      g.moveTo(w - b * 0.5 + o * 0.7 - L * 0.7, -o * 0.7 - L * 0.0); g.lineTo(w + o * 0.7, b * 0.5 - o * 0.7 + L * 0.0);
      g.moveTo(-o * 0.7, h - b * 0.5 + o * 0.7); g.lineTo(b * 0.5 - o * 0.7, h + o * 0.7);
      g.stroke();
      // 上沿外刻度
      g.strokeStyle = 'rgba(160,240,205,0.4)'; g.lineWidth = 0.7 * s;
      g.beginPath();
      for (var k = 0; k <= 28; k++) {
        var x = w * 0.12 + k * (w * 0.62 / 28), len = k % 7 === 0 ? 6 * s : 2.6 * s;
        g.moveTo(x, -4 * s); g.lineTo(x, -4 * s - len);
      }
      g.stroke();
      return c;
    }

    function paintDetail(i) {
      var c = mk(texW + pad * 2, texH + pad * 2), g = c.getContext('2d');
      var R = rng(1013 + i * 7919), seed = 31 + i * 17;
      var w = texW, h = texH, s = h / 600, a = chA, b = chB;
      g.translate(pad, pad);
      // 翡翠体
      g.save(); chamfer(g, 0, 0, w, h, a, b); g.clip();
      var gr = g.createLinearGradient(0, 0, w * 0.6, h);
      gr.addColorStop(0, 'rgba(120,255,200,0.085)'); gr.addColorStop(0.5, 'rgba(60,190,150,0.025)'); gr.addColorStop(1, 'rgba(40,150,115,0.06)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      var sh = g.createLinearGradient(0, 0, w, h * 0.7);
      var so = 0.18 + 0.05 * (i % 3);
      sh.addColorStop(0, 'rgba(200,255,232,0)'); sh.addColorStop(so, 'rgba(200,255,232,0)');
      sh.addColorStop(so + 0.06, 'rgba(200,255,232,0.075)'); sh.addColorStop(so + 0.09, 'rgba(200,255,232,0.02)');
      sh.addColorStop(so + 0.2, 'rgba(200,255,232,0)'); sh.addColorStop(1, 'rgba(200,255,232,0)');
      g.fillStyle = sh; g.fillRect(0, 0, w, h);
      g.restore();

      var m = 0.075 * w, iw = w - 2 * m, ih = h - 2 * m;
      var cols = 30 + (i % 3) * 3, p = iw / cols, rows = Math.floor(ih / p);
      var oy = m + (ih - rows * p) / 2;
      // 分区
      var cuts = [0], nc = 2 + (R() * 2 | 0);
      for (var k = 0; k < nc; k++) cuts.push(Math.round((0.15 + 0.7 * R()) * rows));
      cuts.push(rows); cuts.sort(function (u, v) { return u - v; });
      var blocks = [];
      for (k = 0; k < cuts.length - 1; k++) {
        if (cuts[k + 1] - cuts[k] < 3) continue;
        var r0 = cuts[k], r1 = cuts[k + 1];
        if (R() < 0.55) {
          var cc = Math.round((0.3 + 0.4 * R()) * cols);
          blocks.push([0, r0, cc, r1], [cc, r0, cols, r1]);
        } else blocks.push([0, r0, cols, r1]);
      }
      g.lineWidth = 0.7 * s;
      for (k = 0; k < blocks.length; k++) {
        var bk = blocks[k], bx = m + bk[0] * p + p * 0.3, by = oy + bk[1] * p + p * 0.3;
        var bw = (bk[2] - bk[0]) * p - p * 0.6, bh = (bk[3] - bk[1]) * p - p * 0.6;
        g.fillStyle = 'rgba(114,246,189,' + (0.012 + 0.03 * R()).toFixed(3) + ')';
        g.fillRect(bx, by, bw, bh);
        g.strokeStyle = 'rgba(114,246,189,0.17)'; g.strokeRect(bx, by, bw, bh);
        g.strokeStyle = 'rgba(200,255,230,0.45)';
        g.beginPath();
        var t = 5 * s;
        g.moveTo(bx, by + t); g.lineTo(bx, by); g.lineTo(bx + t, by);
        g.moveTo(bx + bw - t, by + bh); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw, by + bh - t);
        g.stroke();
        if (R() < 0.45) { // 细分子格
          g.fillStyle = 'rgba(160,255,215,0.13)';
          for (var yy = by + p * 0.5; yy < by + bh - 1; yy += p * 0.5)
            for (var xx = bx + p * 0.5; xx < bx + bw - 1; xx += p * 0.5) g.fillRect(xx - 0.35 * s, yy - 0.35 * s, 0.7 * s, 0.7 * s);
        }
      }
      // 光束孔位
      var hu = [], hv = [], hr = [];
      for (var bb = 0; bb < 2; bb++) {
        hu.push((PW / 2 - BZ[bb]) / PW * w); hv.push((PH / 2 - BY[bb]) / PH * h); hr.push(BR[bb] / PH * h * 1.25);
      }
      // 针尖点阵
      for (var gy = 0; gy <= rows; gy++) {
        for (var gx = 0; gx <= cols; gx++) {
          var X = m + gx * p, Y = oy + gy * p;
          var n = fbm(X / w * 3.4 + i * 1.7, Y / h * 3.4, seed);
          var bv = clamp((n - 0.33) * 2.6, 0, 1); bv = bv * bv;
          for (bb = 0; bb < 2; bb++) {
            var dd = Math.hypot(X - hu[bb], Y - hv[bb]) / hr[bb];
            if (dd < 1.15) { bv = -1; break; }
            if (dd < 2.6) bv = Math.max(bv, 0.55 * (1 - (dd - 1.15) / 1.45));
          }
          if (bv < 0) continue;
          if (R() < 0.022) bv = 1;
          bv = 0.14 + 0.86 * bv;
          var r = (0.55 + 0.9 * bv) * s;
          g.fillStyle = 'rgba(190,255,228,' + (0.16 + 0.84 * bv).toFixed(3) + ')';
          g.fillRect(X - r, Y - r, 2 * r, 2 * r);
          if (bv > 0.7 && R() < 0.6) {
            g.globalAlpha = 0.32 * bv; var gs = 11 * s;
            g.drawImage(S.gm, X - gs, Y - gs, gs * 2, gs * 2); g.globalAlpha = 1;
            if (R() < 0.18) {
              g.strokeStyle = 'rgba(230,255,245,0.45)'; g.lineWidth = 0.6 * s;
              g.beginPath(); g.moveTo(X - 6 * s, Y); g.lineTo(X + 6 * s, Y); g.moveTo(X, Y - 6 * s); g.lineTo(X, Y + 6 * s); g.stroke();
            }
          }
        }
      }
      // 蚀刻线路
      var DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
      function inside(x, y) { return x > m && x < w - m && y > oy && y < oy + rows * p; }
      for (k = 0; k < 24; k++) {
        var x0 = m + ((R() * cols) | 0) * p + p / 2, y0 = oy + ((R() * rows) | 0) * p + p / 2;
        var d = ((R() * 4) | 0) * 2, segs = 3 + ((R() * 4) | 0), bright = R() < 0.25;
        g.beginPath(); g.moveTo(x0, y0);
        var cx = x0, cy = y0;
        for (var sgi = 0; sgi < segs; sgi++) {
          var len = (2 + ((R() * 6) | 0)) * p, nx = cx + DIRS[d][0] * len, ny = cy + DIRS[d][1] * len;
          if (!inside(nx, ny)) { d = (d + 4) % 8; nx = cx + DIRS[d][0] * len * 0.5; ny = cy + DIRS[d][1] * len * 0.5; if (!inside(nx, ny)) break; }
          g.lineTo(nx, ny); cx = nx; cy = ny;
          d = (d + (R() < 0.5 ? 1 : 7) * (R() < 0.6 ? 1 : 2)) % 8;
          if (d % 2 === 1 && R() < 0.5) d = (d + 1) % 8;
        }
        g.strokeStyle = bright ? 'rgba(170,255,220,0.6)' : 'rgba(114,246,189,' + (0.18 + 0.16 * R()).toFixed(3) + ')';
        g.lineWidth = (bright ? 1.0 : 0.75) * s; g.stroke();
        g.fillStyle = bright ? 'rgba(230,255,245,0.9)' : 'rgba(150,250,210,0.55)';
        var ps = 1.7 * s; g.fillRect(cx - ps, cy - ps, ps * 2, ps * 2);
        g.beginPath(); g.arc(x0, y0, 1.8 * s, 0, TAU); g.strokeStyle = 'rgba(150,250,210,0.45)'; g.lineWidth = 0.6 * s; g.stroke();
      }
      // 总线束
      for (k = 0; k < 3; k++) {
        var n0 = 4 + ((R() * 4) | 0), sp = 3.2 * s, yb = oy + (0.1 + 0.8 * R()) * rows * p, xt = m + (0.25 + 0.4 * R()) * iw;
        var dn = R() < 0.5 ? 1 : -1, run = (0.06 + 0.1 * R()) * ih;
        g.strokeStyle = 'rgba(130,250,200,0.30)'; g.lineWidth = 0.6 * s;
        g.beginPath();
        for (var q = 0; q < n0; q++) {
          var yo = yb + q * sp, xo = xt + q * sp * 0.414 * dn;
          g.moveTo(m + p * 0.3, yo); g.lineTo(xo, yo); g.lineTo(xo + run, yo + run * dn); g.lineTo(w - m - p * 0.3, yo + run * dn);
        }
        g.stroke();
      }
      // 光束孔位刻环
      for (bb = 0; bb < 2; bb++) {
        var col = bb ? '226,238,232' : '150,255,212', u = hu[bb], v = hv[bb], r1 = hr[bb];
        g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.75)';
        g.beginPath(); g.arc(u, v, r1, 0, TAU); g.fill(); g.restore();
        g.strokeStyle = 'rgba(' + col + ',0.6)'; g.lineWidth = 1.0 * s;
        g.beginPath(); g.arc(u, v, r1, 0, TAU); g.stroke();
        g.strokeStyle = 'rgba(' + col + ',0.28)'; g.lineWidth = 0.7 * s;
        g.beginPath(); g.arc(u, v, r1 * 1.42, 0, TAU); g.stroke();
        g.beginPath();
        for (k = 0; k < 72; k++) {
          var an = k / 72 * TAU, r2 = r1 * 1.5, r3 = r1 * (k % 6 === 0 ? 1.78 : 1.6);
          g.moveTo(u + Math.cos(an) * r2, v + Math.sin(an) * r2); g.lineTo(u + Math.cos(an) * r3, v + Math.sin(an) * r3);
        }
        g.strokeStyle = 'rgba(' + col + ',0.32)'; g.lineWidth = 0.6 * s; g.stroke();
        g.beginPath();
        for (k = 0; k < 4; k++) {
          var aa = k * Math.PI / 2;
          g.moveTo(u + Math.cos(aa) * r1 * 1.95, v + Math.sin(aa) * r1 * 1.95); g.lineTo(u + Math.cos(aa) * r1 * 2.5, v + Math.sin(aa) * r1 * 2.5);
        }
        g.strokeStyle = 'rgba(' + col + ',0.55)'; g.lineWidth = 0.9 * s; g.stroke();
      }
      // 内框与边刻度
      var ins = 0.024 * w;
      chamfer(g, ins, ins, w - ins * 2, h - ins * 2, a * 0.7, b * 0.8);
      g.strokeStyle = 'rgba(114,246,189,0.2)'; g.lineWidth = 0.7 * s; g.stroke();
      g.beginPath();
      for (k = 0; ins + 8 * s + k * p * 0.5 < h - b - ins; k++) {
        var ty = ins + 8 * s + k * p * 0.5, tl = (k % 5 === 0 ? 7 : 3.2) * s;
        g.moveTo(ins, ty); g.lineTo(ins + tl, ty);
      }
      g.strokeStyle = 'rgba(160,250,210,0.32)'; g.lineWidth = 0.6 * s; g.stroke();
      // 序号刻痕
      g.fillStyle = 'rgba(214,255,236,0.6)';
      for (k = 0; k <= i; k++) g.fillRect(w - m - k * 3.4 * s, h - ins - 9 * s, 1.5 * s, 5.5 * s);
      // 橙色基准点（少量）
      if (i % 3 === 0) {
        var fx = ins + 9 * s, fy = ins + 9 * s;
        g.fillStyle = 'rgba(255,121,59,0.95)'; g.fillRect(fx - 1.7 * s, fy - 1.7 * s, 3.4 * s, 3.4 * s);
        g.beginPath(); g.arc(fx, fy, 5.5 * s, 0, TAU); g.strokeStyle = 'rgba(255,121,59,0.45)'; g.lineWidth = 0.6 * s; g.stroke();
      }
      return c;
    }

    function buildTextures(hPx) {
      texH = hPx; texW = Math.round(hPx * PW / PH); pad = Math.round(hPx * 0.09);
      chA = 0.018 * texW; chB = 0.075 * texW;
      edgeTex = paintEdge();
      for (var i = 0; i < NP; i++) { if (detTex[i]) { detTex[i].width = 1; } detTex[i] = null; }
    }
    function paintPending(all) {
      for (var i = 0; i < NP; i++) {
        if (!detTex[i]) { detTex[i] = paintDetail(i); if (!all) return; }
      }
    }

    // ---------- 尺寸 ----------
    function fit() {
      setCam(PSI0, PHI0);
      F = 1; CX = 0; CY = 0;
      var mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, h0 = 0;
      for (var i = 0; i < NP; i++) {
        var yc = SLOPE * PX[i];
        for (var c = 0; c < 4; c++) {
          P3(PX[i], yc + (c < 2 ? PH / 2 : -PH / 2), (c % 2 ? -PW / 2 : PW / 2));
          if (qx < mnx) mnx = qx; if (qx > mxx) mxx = qx; if (qy < mny) mny = qy; if (qy > mxy) mxy = qy;
        }
      }
      F = Math.min(0.74 * W / (mxx - mnx), 0.84 * H / (mxy - mny));
      CX = W * 0.45 - F * (mnx + mxx) / 2;
      CY = H * 0.5 - F * (mny + mxy) / 2;
      kMid = F / DCAM;
      P3(PX[0], PH / 2, PW / 2); var t = qy; P3(PX[0], -PH / 2, PW / 2); h0 = Math.abs(qy - t);
      return h0;
    }
    function resize() {
      if (destroyed) return;
      var r = canvas.getBoundingClientRect();
      var nw = Math.round(r.width), nh = Math.round(r.height);
      var nd = Math.min(2, Math.max(1, global.devicePixelRatio || 1));
      if (nw < 2 || nh < 2) { sized = false; return; }
      var changed = nw !== W || nh !== H || nd !== dpr;
      W = nw; H = nh; dpr = nd; sized = true;
      if (changed || canvas.width !== Math.round(W * dpr)) {
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      }
      var h0 = fit();
      var want = Math.round(clamp(h0 * dpr * 0.95, 260, 900));
      if (!edgeTex || Math.abs(want - texH) / texH > 0.18) buildTextures(want);
      if (reduced) renderStatic();
      else if (!raf) { paintPending(true); render(0); }
      kick();
    }

    // ---------- 模型 ----------
    function applyModel(our, ref, idx) {
      our = +our; ref = +ref;
      if (!(our > 0) || !(ref > 0)) return false;
      var f = 0.46 + 0.54 * clamp((Math.log(our) - Math.log(5000)) / (Math.log(25000) - Math.log(5000)), 0, 1);
      var r = ref / our, fo = f * 0.96, fr = fo * r;
      if (fr > 0.98) { fo *= 0.98 / fr; fr = 0.98; }
      frac[0] = fo; frac[1] = fr;
      var ratio = our / ref;
      vR = VPK; vO = VPK * clamp(ratio, 0.4, 2.6);
      idx = idx | 0;
      twT = TWS[((idx % 4) + 4) % 4];
      return true;
    }
    function launch() {
      packets.push({ t0: T, v0: vO, v1: vR, l0: 1.0 + 0.45 * (vO / VPK - 1), l1: 1.0, p0: XP0, p1: XP0 });
      if (packets.length > 4) packets.shift();
      nextPk = T + PK_EVERY;
    }

    // ---------- 绘制 ----------
    var TP = new Array(9 * 12), HP = new Array(9 * 9);
    function segOf(x) { return x < PX[0] ? 0 : x >= PX[NP - 1] ? 8 : 1 + Math.floor((x - PX[0]) / SP); }

    var floorPts = [];
    (function () {
      for (var x = -5.2; x <= 6.4; x += 0.4) for (var z = -2.6; z <= 2.6; z += 0.4) floorPts.push(x, z);
    })();
    var FLOORY = -1.34;

    function updateAndBuild(dt, it) {
      var m = 1 + 2.5 * Math.exp(-Math.max(0, it) / 0.8);
      var visE = dt > 0 ? 1 - Math.exp(-dt * 3.2) : 0;
      var i, n = TP.length;
      for (i = 0; i < n; i++) TP[i] = null;
      for (i = 0; i < HP.length; i++) HP[i] = null;
      var npk = packets.length, pkx0 = [], pkx1 = [], pkl0 = [], pkl1 = [];
      for (i = 0; i < npk; i++) {
        var pk = packets[i], age = T - pk.t0;
        pkx0.push(XP0 + pk.v0 * age); pkx1.push(XP0 + pk.v1 * age); pkl0.push(pk.l0); pkl1.push(pk.l1);
      }
      var lstr = 1 + 0.55 * (m - 1);
      for (var p = 0; p < NPART; p++) {
        var b = pb[p];
        var tg = prank[p] < frac[b] ? 1 : 0, v = pv[p];
        if (v !== tg) { v += (tg - v) * visE; if (Math.abs(v - tg) < 0.004) v = tg; pv[p] = v; }
        var x = px[p];
        if (dt > 0) {
          x += pspd[p] * BASEV * m * dt;
          if (x > X1) x -= SPAN + Math.random() * 0.6;
          px[p] = x;
        }
        if (v < 0.01 || x < X0) continue;
        var fade = smooth(X0, X0 + 1.6, x) * (1 - smooth(X1 - 2.8, X1, x));
        if (fade <= 0.01) continue;
        var L = plen[p] * lstr, th0 = pth[p], rho = prho[p], fan = pfan[p], zf = pzf[p], ph = pph[p];
        lat(x, b, th0, rho, fan, zf, ph); P3(x, ly, lz);
        var hx = qx, hy = qy, hk = qk;
        lat(x - L * 0.5, b, th0, rho, fan, zf, ph); P3(x - L * 0.5, ly, lz);
        var mx = qx, my = qy;
        var boost = 0;
        for (i = 0; i < npk; i++) {
          var xf = b ? pkx1[i] : pkx0[i], pl = b ? pkl1[i] : pkl0[i], d = xf - x;
          if (d > -0.06 && d < pl) { var q = d < 0 ? 1 : 1 - d / pl; boost += q * q; }
        }
        var kf = hk / kMid;
        var bb = pbr[p] * v * fade * clamp(0.5 + 0.5 * kf, 0.5, 1.5) * (1 + boost * 1.8);
        var lvl = bb > 0.8 ? 3 : bb > 0.5 ? 2 : bb > 0.24 ? 1 : 0;
        var cl = pcl[p], seg = segOf(x), base = seg * 12 + cl * 4;
        var path = TP[base + lvl] || (TP[base + lvl] = new Path2D());
        path.moveTo(mx, my); path.lineTo(hx, hy);
        if (lvl > 0) {
          lat(x - L, b, th0, rho, fan, zf, ph); P3(x - L, ly, lz);
          var tp = TP[base + lvl - 1] || (TP[base + lvl - 1] = new Path2D());
          tp.moveTo(qx, qy); tp.lineTo(mx, my);
          var hi = seg * 9 + cl * 3 + lvl - 1, hp = HP[hi] || (HP[hi] = new Path2D());
          var r = clamp(0.62 * kf * (lvl === 3 ? 1.35 : 1) * (cl === 2 ? 1.4 : 1), 0.45, 2.2);
          hp.rect(hx - r, hy - r, r * 2, r * 2);
        }
      }
      // 脉冲穿片检测
      if (dt > 0) {
        for (i = 0; i < npk; i++) {
          var pk2 = packets[i];
          for (var j = 0; j < NP; j++) {
            if (pk2.p0 < PX[j] && pkx0[i] >= PX[j]) flash[j * 2] = 1;
            if (pk2.p1 < PX[j] && pkx1[i] >= PX[j]) flash[j * 2 + 1] = 1;
          }
          pk2.p0 = pkx0[i]; pk2.p1 = pkx1[i];
        }
        for (i = packets.length - 1; i >= 0; i--) if (Math.min(pkx0[i], pkx1[i]) > X1 + 1) packets.splice(i, 1);
      }
      return [pkx0, pkx1];
    }

    function drawSweep(xs, a) {
      var yc = SLOPE * xs, hh = PH / 2 + 0.22, ww = PW / 2 + 0.2;
      P3(xs, yc + hh, ww); var ax = qx, ay = qy;
      P3(xs, yc + hh, -ww); var bx = qx, by = qy;
      P3(xs, yc - hh, -ww); var cx = qx, cy = qy;
      P3(xs, yc - hh, ww); var dx = qx, dy = qy;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.lineTo(dx, dy); ctx.closePath();
      ctx.fillStyle = 'rgba(114,246,189,' + (0.05 * a).toFixed(3) + ')'; ctx.fill();
      ctx.strokeStyle = 'rgba(190,255,228,' + (0.5 * a).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.stroke();
    }

    var SPINE_STY = [['rgba(114,246,189,0.05)', 'rgba(150,255,212,0.16)', 'rgba(220,255,240,0.32)'], ['rgba(214,230,222,0.04)', 'rgba(230,240,235,0.12)', 'rgba(250,252,250,0.26)']];
    function drawSpine(s, it) {
      var xa = s === 0 ? X0 + 1.2 : PX[s - 1], xb = s === 8 ? XOUT + 1.6 : PX[s];
      var on = smooth(0.0, 0.9, it);
      if (on <= 0) return;
      for (var b = 0; b < 2; b++) {
        var lim = X0 + 1.2 + (XOUT + 1.6 - X0 - 1.2) * on;
        var xe = Math.min(xb, lim);
        if (xe <= xa) continue;
        ctx.beginPath();
        var n = Math.max(2, Math.ceil((xe - xa) / 0.12));
        for (var k = 0; k <= n; k++) {
          var x = xa + (xe - xa) * k / n;
          lat(x, b, 0, 0, 0, 0, 0); P3(x, ly, lz);
          if (k) ctx.lineTo(qx, qy); else ctx.moveTo(qx, qy);
        }
        var st = SPINE_STY[b], amp = 0.6 + 0.4 * frac[b] / 0.96;
        ctx.globalAlpha = amp;
        ctx.strokeStyle = st[0]; ctx.lineWidth = 7; ctx.stroke();
        ctx.strokeStyle = st[1]; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.strokeStyle = st[2]; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    function drawSeg(s, pkx, sweepX, sweepA, it) {
      if (sweepA > 0.01 && segOf(sweepX) === s) drawSweep(sweepX, sweepA);
      drawSpine(s, it);
      ctx.lineCap = 'round';
      for (var cl = 0; cl < 3; cl++) {
        ctx.lineWidth = LW[cl];
        var base = s * 12 + cl * 4;
        for (var l = 0; l < 4; l++) {
          var pth2 = TP[base + l];
          if (pth2) { ctx.strokeStyle = TSTY[cl * 4 + l]; ctx.stroke(pth2); }
        }
        for (l = 0; l < 3; l++) {
          var hp = HP[s * 9 + cl * 3 + l];
          if (hp) { ctx.fillStyle = HSTY[cl * 3 + l]; ctx.fill(hp); }
        }
      }
      // 脉冲头
      for (var i = 0; i < pkx[0].length; i++) {
        for (var b = 0; b < 2; b++) {
          var xf = pkx[b][i];
          if (xf < X0 + 1 || xf > X1 - 1 || segOf(xf) !== s) continue;
          var e = 1 - smooth(X1 - 3.2, X1 - 1, xf);
          lat(xf, b, 0, 0, 0, 0, 0); P3(xf, ly, lz);
          var kf = qk / kMid, r = 16 * kf;
          ctx.globalAlpha = 0.75 * e;
          ctx.drawImage(b ? S.gw : S.gm, qx - r, qy - r, r * 2, r * 2);
          ctx.globalAlpha = 0.35 * e;
          ctx.drawImage(S.streak, qx - 46 * kf, qy - 3 * kf, 92 * kf, 6 * kf);
          if (b === 0) { ctx.globalAlpha = e; var o = 4.5 * kf; ctx.drawImage(S.go, qx - o, qy - o, o * 2, o * 2); }
          ctx.globalAlpha = 1;
        }
      }
    }

    function plateAff(x) {
      var yc = SLOPE * x;
      P3(x, yc + PH / 2, PW / 2); var tlx = qx, tly = qy;
      P3(x, yc + PH / 2, -PW / 2); var trx = qx, tr_y = qy;
      P3(x, yc - PH / 2, PW / 2); var blx = qx, bly = qy;
      A[0] = (trx - tlx) / texW; A[1] = (tr_y - tly) / texW;
      A[2] = (blx - tlx) / texH; A[3] = (bly - tly) / texH;
      A[4] = tlx - (A[0] + A[2]) * pad; A[5] = tly - (A[1] + A[3]) * pad;
      ctx.setTransform(dpr * A[0], dpr * A[1], dpr * A[2], dpr * A[3], dpr * A[4], dpr * A[5]);
    }

    function drawPlate(i, it) {
      var x = PX[i], ea = edgeA[i], rv = reveal[i];
      var gw = 0.84 + 0.16 * Math.sin(T * 1.5 - i * 0.8);
      var f0 = flash[i * 2], f1 = flash[i * 2 + 1], fl = Math.max(f0, f1);
      var s = texH / 600, cx0 = pad + texW / 2, cy0 = pad + texH / 2;
      // 厚度背棱
      plateAff(x + THK);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.32 * ea;
      ctx.drawImage(edgeTex, 0, 0);
      // 前片
      plateAff(x);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      chamfer(ctx, pad, pad, texW, texH, chA, chB);
      ctx.fillStyle = 'rgba(4,18,15,0.36)'; ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      var dtx = detTex[i];
      if (dtx && rv > 0) {
        if (rv < 1) {
          var e = 1 - rv, sc = 1 + 0.14 * e * e * e;
          ctx.globalAlpha = Math.pow(rv, 1.3);
          ctx.translate(cx0, cy0); ctx.scale(sc, sc); ctx.translate(-cx0, -cy0);
          ctx.drawImage(dtx, 0, 0);
          plateAff(x);
          var sc2 = 1 + 0.32 * e;
          ctx.globalAlpha = 0.5 * rv * e;
          ctx.translate(cx0, cy0); ctx.scale(sc2, sc2); ctx.translate(-cx0, -cy0);
          ctx.drawImage(dtx, 0, 0);
          plateAff(x);
          // 扫描光带
          var by = pad + texH * smooth(0, 1, rv), bh = texH * 0.22;
          ctx.save(); ctx.beginPath(); ctx.rect(pad, pad, texW, texH); ctx.clip();
          ctx.globalAlpha = Math.sin(Math.PI * rv);
          ctx.drawImage(S.band, pad, by - bh, texW, bh);
          ctx.restore();
        } else {
          ctx.globalAlpha = Math.min(1, gw * (0.94 + 0.3 * fl));
          ctx.drawImage(dtx, 0, 0);
        }
      }
      // 能量波带：点阵在移动带内二次点亮
      if (dtx && rv >= 1) {
        var wv = ((T * 0.3 - i * 0.085) % 1.4 + 1.4) % 1.4 - 0.2, bh2 = texH * 0.2, wy = pad + wv * texH;
        if (wy > pad - bh2 && wy < pad + texH + bh2 * 0.2) {
          ctx.save();
          ctx.beginPath(); ctx.rect(pad, Math.max(pad, wy - bh2), texW, Math.min(wy, pad + texH) - Math.max(pad, wy - bh2)); ctx.clip();
          ctx.globalAlpha = 0.9; ctx.drawImage(dtx, 0, 0);
          ctx.globalAlpha = 0.2; ctx.drawImage(S.band, pad, wy - bh2, texW, bh2);
          ctx.restore();
        }
      }
      // 光束热点
      for (var b = 0; b < 2; b++) {
        var hu = pad + (PW / 2 - BZ[b]) / PW * texW, hv = pad + (PH / 2 - BY[b]) / PH * texH;
        var fb = b ? f1 : f0, dens = frac[b];
        var r = BR[b] / PH * texH * (2.4 + 1.2 * fb);
        ctx.globalAlpha = Math.min(1, ea * (0.12 + 0.55 * dens * smooth(0.2, 1.2, it)) + fb * 0.85);
        ctx.drawImage(b ? S.gw : S.gm, hu - r, hv - r, r * 2, r * 2);
      }
      // 亮边
      ctx.globalAlpha = Math.min(1, ea * (0.8 + 0.2 * gw + 0.45 * fl + 0.3 * swFlash));
      ctx.drawImage(edgeTex, 0, 0);
      // 沿边游走高光
      var u = (T * 0.15 + i * 0.137) % 1, gs = 34 * s;
      ctx.globalAlpha = 0.55 * Math.sin(Math.PI * u) * ea;
      ctx.drawImage(S.gw, pad + chA + u * (texW - chA - chB) - gs, pad - gs, gs * 2, gs * 2);
      if (i % 3 === 0 && fl > 0.02) {
        var fo = pad + 0.024 * texW + 9 * s, og = 16 * s;
        ctx.globalAlpha = fl; ctx.drawImage(S.go, fo - og, fo - og, og * 2, og * 2);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // 穿片闪光（屏幕空间横向拉丝）
      for (b = 0; b < 2; b++) {
        var fb2 = b ? f1 : f0;
        if (fb2 < 0.03) continue;
        P3(x, SLOPE * x + BY[b], BZ[b]);
        var kf = qk / kMid, sw = 130 * kf * (0.6 + 0.4 * fb2);
        ctx.globalAlpha = 0.6 * fb2;
        ctx.drawImage(S.streak, qx - sw, qy - 3.5 * kf, sw * 2, 7 * kf);
      }
      ctx.globalAlpha = 1;
    }

    function drawBackdrop() {
      ctx.globalCompositeOperation = 'lighter';
      P3(0.2, 0.05, 0);
      var rw = W * 0.62, rh = H * 0.62;
      ctx.globalAlpha = 1; ctx.drawImage(S.halo, qx - rw, qy - rh, rw * 2, rh * 2);
      ctx.globalAlpha = 0.6; ctx.drawImage(S.halo, qx - rw * 0.45, qy - rh * 0.35, rw * 0.9, rh * 0.7);
      ctx.globalAlpha = 1;
      // 地面点阵
      var p1 = new Path2D(), p2 = new Path2D();
      for (var i = 0; i < floorPts.length; i += 2) {
        var x = floorPts[i], z = floorPts[i + 1];
        var f = (1 - smooth(1.0, 2.7, Math.abs(z))) * (1 - smooth(2.5, 6.2, Math.abs(x - 0.3)));
        if (f < 0.05) continue;
        P3(x, FLOORY + SLOPE * x, z);
        var r = 0.55 * qk / kMid;
        (f > 0.5 ? p1 : p2).rect(qx - r, qy - r, r * 2, r * 2);
      }
      ctx.fillStyle = 'rgba(114,246,189,0.30)'; ctx.fill(p1);
      ctx.fillStyle = 'rgba(114,246,189,0.13)'; ctx.fill(p2);
      // 地面基准线与晶片落位
      ctx.beginPath();
      P3(-4.6, FLOORY - 0.46, 0); ctx.moveTo(qx, qy);
      P3(5.8, FLOORY + 0.58, 0); ctx.lineTo(qx, qy);
      ctx.strokeStyle = 'rgba(114,246,189,0.09)'; ctx.lineWidth = 0.8; ctx.stroke();
      // 浮尘
      var d1 = new Path2D();
      for (i = 0; i < dust.length; i++) {
        var dd = dust[i], dx = dd[0] + ((T * 0.05 * dd[3]) % 12.5);
        if (dx > 6.5) dx -= 12.5;
        P3(dx, dd[1], dd[2]);
        var rr = 0.5 * qk / kMid * dd[3];
        d1.rect(qx - rr, qy - rr, rr * 2, rr * 2);
      }
      ctx.fillStyle = 'rgba(190,240,220,0.22)'; ctx.fill(d1);
    }
    function drawBokeh() {
      for (var i = 0; i < bokeh.length; i++) {
        var bk = bokeh[i];
        P3(bk[0], bk[1], bk[2]);
        var r = 0.22 * qk * bk[3];
        ctx.globalAlpha = 0.07 * bk[3];
        ctx.drawImage(S.soft, qx - r, qy - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    }

    function render(dt) {
      if (!sized || !edgeTex) return;
      var ce = dt > 0 ? 1 - Math.exp(-dt * 2.6) : 0;
      camX += (tgtX - camX) * ce; camY += (tgtY - camY) * ce;
      tw += (twT - tw) * (dt > 0 ? 1 - Math.exp(-dt * 1.6) : 0);
      setCam(PSI0 + camX * 0.07, PHI0 + camY * 0.045);
      var it = T - T0, i;
      for (i = 0; i < NP; i++) {
        edgeA[i] = 0.25 + 0.75 * smooth(0.02 * i, 0.3 + 0.02 * i, it);
        var ti = 0.12 + (PX[i] - XS0) / VS;
        reveal[i] = clamp((it - ti) / 1.0, 0, 1);
      }
      var sweepX = XS0 + VS * (it - 0.12), sweepA = smooth(0.1, 0.3, it) * (1 - smooth(1.55, 2.0, it));
      if (dt > 0) {
        var dec = Math.exp(-dt * 2.4);
        for (i = 0; i < flash.length; i++) flash[i] *= dec;
        swFlash *= Math.exp(-dt * 2.0);
        if (T >= nextPk) launch();
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBackdrop();
      var pkx = updateAndBuild(dt, it);
      for (var s = 8; s >= 0; s--) {
        ctx.globalCompositeOperation = 'lighter';
        drawSeg(s, pkx, sweepX, sweepA, it);
        if (s > 0) drawPlate(s - 1, it);
      }
      ctx.globalCompositeOperation = 'lighter';
      drawBokeh();
      ctx.globalCompositeOperation = 'source-over';
    }

    function renderStatic() {
      if (!sized) return;
      if (!edgeTex) return;
      paintPending(true);
      T = 7.3; T0 = T - 100; tw = twT; camX = camY = 0;
      placeParticles(false);
      var tau = (3.3 - XP0) / vO;
      packets = [{ t0: T - tau, v0: vO, v1: vR, l0: 1.0 + 0.45 * (vO / VPK - 1), l1: 1.0, p0: 99, p1: 99 }];
      for (var i = 0; i < NP; i++) {
        for (var b = 0; b < 2; b++) {
          var xf = XP0 + (b ? vR : vO) * tau, d = xf - PX[i];
          flash[i * 2 + b] = d > 0 ? Math.exp(-d / 0.9) : 0;
        }
      }
      swFlash = 0;
      render(0);
    }

    // ---------- 循环 ----------
    function wantRun() { return !destroyed && sized && !userPaused && !hiddenDoc && onScreen && !reduced; }
    function frame(now) {
      raf = 0;
      if (!wantRun()) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      paintPending(false);
      T += dt;
      render(dt);
      raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (wantRun() && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    }
    function halt() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    // ---------- 事件 ----------
    var mq = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    reduced = !!(mq && mq.matches);
    function onMQ() {
      var was = reduced; reduced = !!(mq && mq.matches);
      if (reduced && !was) { halt(); renderStatic(); }
      else if (!reduced && was) { doReplay(); }
    }
    function onVis() { hiddenDoc = !!document.hidden; if (hiddenDoc) halt(); else kick(); }
    function onMove(e) {
      if (!sized) return;
      var r = canvas.getBoundingClientRect();
      tgtX = clamp((e.clientX - (r.left + r.width / 2)) / (r.width * 0.75), -1, 1);
      tgtY = clamp((e.clientY - (r.top + r.height / 2)) / (r.height * 0.9), -1, 1);
    }
    function onLeave() { tgtX = 0; tgtY = 0; }
    var ro = null, io = null;
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', onMQ); else if (mq.addListener) mq.addListener(onMQ); }
    document.addEventListener('visibilitychange', onVis);
    global.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    global.addEventListener('resize', resize);
    if (global.ResizeObserver) { ro = new ResizeObserver(function () { resize(); }); ro.observe(canvas); }
    if (global.IntersectionObserver) {
      io = new IntersectionObserver(function (ents) {
        var e = ents[ents.length - 1];
        onScreen = e.isIntersecting;
        if (onScreen) kick(); else halt();
      }, { threshold: 0 });
      io.observe(canvas);
    }

    function doReplay() {
      T0 = T; packets = []; flash.fill(0); swFlash = 0; tw = twT;
      placeParticles(true);
      launch();
      if (reduced) { renderStatic(); return; }
      if (!raf && sized) render(0);
      kick();
    }

    // 初始：Hy4
    applyModel(5222, 2613, 0); tw = twT;
    placeParticles(true);
    launch();
    resize();

    return {
      setModel: function (our, ref, index) {
        if (destroyed) return;
        if (!applyModel(our, ref, index)) return;
        swFlash = 1;
        if (reduced) { renderStatic(); return; }
        launch();
        if (!raf && sized) render(0);
      },
      replay: function () { if (!destroyed) doReplay(); },
      pause: function (on) {
        if (destroyed) return;
        userPaused = on === undefined ? true : !!on;
        if (userPaused) halt(); else kick();
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true; halt();
        if (mq) { if (mq.removeEventListener) mq.removeEventListener('change', onMQ); else if (mq.removeListener) mq.removeListener(onMQ); }
        document.removeEventListener('visibilitychange', onVis);
        global.removeEventListener('pointermove', onMove);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        global.removeEventListener('resize', resize);
        if (ro) ro.disconnect();
        if (io) io.disconnect();
        for (var i = 0; i < NP; i++) { if (detTex[i]) detTex[i].width = 1; detTex[i] = null; }
        if (edgeTex) edgeTex.width = 1;
        edgeTex = null; packets = [];
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
  }

  global.makeIGField = makeIGField;
})(window);


const BY = {"/": {"title": "Home", "meta": {"路径": "/", "搜索标题": "inferground | Open-source LLM inference engine", "搜索摘要": "Open-source LLM inference engine built for each device and model. Our first four models run at least 12% faster than the fastest other open-source engine on the same 8×B200."}, "sections": [{"h": "首屏", "blocks": [{"t": "kv", "pairs": [["主标题", "Exploring the physical limits of inference"]]}, {"t": "kv", "pairs": [["副标题", "inferground is an open-source LLM inference engine, purpose-built for every device and every model. It pushes the chip’s compute and bandwidth to the limit, so the same hardware generates more tokens."]]}, {"t": "kv", "pairs": [["主按钮", "View source"], ["次按钮", "Contact us"]]}, {"t": "kv", "pairs": [["首屏图表", "Compared with the fastest other open-source engine on the same machine"]]}, {"t": "table", "rows": [["Model", "inferground latest release (tokens/s)", "Fastest other open-source engine on the same machine (tokens/s)", "Lead"], ["Hy4", "5,222", "2,613 (vLLM 5790aa81)", "+100%"], ["GLM-5.3", "8,851", "5,927 (TensorRT-LLM 1.3.0)", "+49%"], ["DeepSeek-V4-Pro", "8,656", "7,430 (SGLang 0.5.23)", "+16%"], ["DeepSeek-V4.1-Flash", "24,799", "22,120 (DeepInfer 774ce244)", "+12%"]]}, {"t": "kv", "pairs": [["图表脚注", "Latest inferground release on one node of 8×NVIDIA B200; 256 concurrent requests, each with 8,192 input and 1,024 output tokens; every engine runs the same weights in its own best configuration. For GLM-5.3 and DeepSeek-V4.1-Flash, both sides were re-measured on the same machine shortly before release 2026.12.28. For Hy4 and DeepSeek-V4-Pro, our numbers are from release 2026.12.14 and the other engines were measured on the same machine at the first release. Hy4 was measured with two optimizations turned on. They may affect accuracy, so they are off by default in the release until that is fixed. DeepInfer has no formal version number, so we list its commit hash; the vLLM used for the Hy4 comparison comes from the official Hy4 image, so we list that image’s commit hash."]]}, {"t": "kv", "pairs": [["链接", "See full method and data"]]}, {"t": "kv", "pairs": [["卖点", ""]]}, {"t": "list", "items": [{"lead": "Open source, free for commercial use", "text": "Apache-2.0 licensed. The source code, benchmark method, each model’s test results, and the commands to reproduce them are public on GitHub."}, {"lead": "Purpose-built for the device", "text": "One model, one device, one codebase: every chip pushed to its limit."}, {"lead": "No accuracy trade-off", "text": "Every model is checked for accuracy against a reference engine, and the differences are within statistical noise."}, {"lead": "A single binary", "text": "Written in Rust. The server process starts no Python interpreter and depends on no other inference framework."}]}]}, {"h": "Design choice", "blocks": [{"t": "kv", "pairs": [["模块标题", "Why it’s faster: one model, one device, one codebase"]]}, {"t": "p", "text": "General-purpose inference frameworks have to serve many models and many kinds of hardware, so every shared module has to account for all of its users. inferground takes a different path: each model on each device has its own codebase, fixed at build time."}, {"t": "list", "items": [{"lead": "Purpose-built for each combination", "text": "Each build serves only “this model × this device.” Its kernels, scheduling, and memory layout are all tailored to it."}, {"lead": "Optimization cost doesn’t grow with scale", "text": "A change touches one combination and only needs to be validated on that one, so every combination can keep closing in on its limit."}, {"lead": "Lightweight deployment", "text": "The server is a single binary: the front end and the worker process on each GPU all start from it. The server process starts no Python interpreter and depends on no other inference framework."}]}, {"t": "kv", "pairs": [["链接", "Learn about the technology"]]}]}, {"h": "Physical limits and open source", "blocks": [{"t": "kv", "pairs": [["模块标题", "Work out the limit, open the code, and close in on it together"]]}, {"t": "p", "text": "How much data a chip can read and write per second, how many operations it can perform, and how much data it can exchange with its neighbors are fixed physical quantities. Together they set how fast a model can possibly run on a machine. We care not only about “how much faster than the last release” but about “how far from the limit.” Every optimization starts by measuring how much of each resource is in use and working out the ceiling, then goes after the largest gap first."}, {"t": "p", "text": "Even the closest model is only halfway to its theoretical bound, and there is still a long way to go. The theoretical bound is set only by the chip’s compute, memory bandwidth, interconnect, and power; it leaves out scheduling, host overhead, and load imbalance between GPUs."}, {"t": "kv", "pairs": [["图表", "How far from the physical limit (latest measured throughput as a share of each model’s theoretical bound, one node of 8×B200, official method)"]]}, {"t": "p", "text": "No one team can cover this distance by itself. inferground is open source under Apache-2.0: free to use and modify, including for commercial use. Build on it with a different parallel layout, a better kernel, or a new scheduling approach. Each combination’s code is independent, so changing one combination does not affect the others."}, {"t": "kv", "pairs": [["按钮", "Contribute on GitHub"]]}]}, {"h": "Supported models and hardware", "blocks": [{"t": "kv", "pairs": [["模块标题", "From the first release to more mainstream models and chips"]]}, {"t": "p", "text": "inferground currently supports eight models on NVIDIA B200: GLM-5.3, GLM-5.3-Flash, DeepSeek-V4-Pro, DeepSeek-V4.1-Flash, Hy4, Hy4-Flash, MiMo-V2.6-Flash, and MiniMax-H3 for video generation. Next, we will use the same method to add more mainstream models and data-center chips over time, with a focus on emerging inference chips. For every combination we add, we will push that device’s inference performance as far as it goes and publish the measured results and the commands to reproduce them."}, {"t": "p", "text": "We’re looking for our first chip vendor partners. If you’d like us to prioritize a particular model or chip, [contact us](#/contact)."}]}, {"h": "Enterprise services", "blocks": [{"t": "kv", "pairs": [["模块标题", "Run inferground in production, backed by us"]]}, {"t": "p", "text": "The open-source version is free to download and deploy yourself. If you plan to run inferground in production for the long term, or need support for new models and chips, the InferGround team offers the following services."}, {"t": "list", "items": [{"lead": "Benchmark in your environment first", "text": "Run inferground on your own hardware with your real production workload, compare it with your current engine under the same conditions, and let the data decide whether to switch. 链接：Request a benchmark"}, {"lead": "Production Subscription", "text": "For models and hardware we already support: deployment checks, load rehearsals, and rollback testing for your first go-live, then version updates, regression testing, and technical support after that. When something goes wrong, someone owns it. 链接：Learn about the Production Subscription"}, {"lead": "Custom Porting & Optimization", "text": "If your model or chip isn’t supported yet, we take it on as a project: we build and optimize specifically for it and see it all the way into production. We push your hardware’s inference performance as far as it goes, helping you raise revenue and cut costs. Once the project is done, you can move to a production subscription. 链接：Learn about custom porting"}]}]}, {"h": "Who it’s for", "blocks": [{"t": "kv", "pairs": [["模块标题", "Different teams, one goal: get more out of the hardware"]]}, {"t": "list", "items": [{"lead": "AI data centers and cloud providers", "text": "Take on more inference business with the same hardware, at a lower unit cost for your model APIs."}, {"lead": "Chip vendors", "text": "Get outstanding performance from your chips on mainstream LLMs. The port ships as open source with inferground, helping you build an ecosystem of mainstream models on your hardware."}, {"lead": "Enterprise on-premises deployment", "text": "Serve more requests on the hardware you already have, and put off adding capacity.", "linkTo": "Enterprise on-premises inference"}, {"lead": "Model developers", "text": "Inference code written just for your model, fast and accurate. The port is open source, so your users can download and deploy it for free."}, {"lead": "Server OEMs and appliances", "text": "Ship every system with an inference engine tuned to the limit, along with its configuration and validation reports."}]}, {"t": "kv", "pairs": [["链接", "View all solutions"]]}]}, {"h": "How we benchmark", "blocks": [{"t": "kv", "pairs": [["模块标题", "Every number states its conditions and source"]]}, {"t": "p", "text": "Same machine, same weights, same requests. Every engine is tuned to its own best configuration and started independently at least twice. We confirm there is no accuracy trade-off before we compare speed, and where other engines do better than ours, we list that too. Our test tool, testkit, is open source along with the code, so you can download it and test your own inference engine."}, {"t": "kv", "pairs": [["链接", "See the method"]]}, {"t": "globalcta"}]}], "path": "/"}};
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
let benchmarkSeen311 = false;
function homeModels37(hero) {
  const rows = hero.blocks.find(block => block.t === 'table').rows;
  return rows.slice(1).map(([name, value, comparison, gain]) => {
    const [, baseline, engine] = comparison.match(/^([\d,]+)\s*[（(](.+)[）)]$/);
    return {
      name, value, baseline, engine, gain,
      currentValue: Number(value.replaceAll(',', '')),
      baselineValue: Number(baseline.replaceAll(',', '')),
    };
  });
}
function homeFieldLabels37(hero) {
  const [, current, , gainLabel] = hero.blocks.find(block => block.t === 'table').rows[0];
  return {currentLabel: current.replace(/\s*[（(]tokens?\/(?:s|秒)[）)]/, ''), gainLabel};
}
function homeReadout37(model, {currentLabel, gainLabel}) {
  return `<div class="ig36-reading"><span class="ig36-beam-key ig36-beam-current">${esc(currentLabel)}</span><strong>${model.value}</strong></div>
    <div class="ig36-reading"><span class="ig36-beam-key ig36-beam-baseline">${esc(model.engine)}</span><strong>${model.baseline}</strong></div>
    <div class="ig36-reading ig36-gain"><span>${esc(gainLabel)}</span><strong>${model.gain}</strong></div>`;
}
function jumpHome37(main, anchor, behavior = 'auto') {
  const target = anchor && document.getElementById(anchor);
  if (!target || !main.contains(target)) {
    window.scrollTo(0, 0);
    return;
  }
  const headerHeight = document.querySelector('header.site').offsetHeight;
  const extra = anchor === 'ig36-limit-title' ? 48 : 0;
  if (extra) target.style.scrollMarginTop = extra + 'px';
  const top = target.getBoundingClientRect().top + window.scrollY - headerHeight - extra;
  window.scrollTo({top, behavior});
}
function bindHomeIndex37(buttons, select, axis, signal) {
  const [previous, next] = axis === 'vertical' ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => select(index), {signal});
    button.addEventListener('keydown', event => {
      const target = {
        [previous]: (index + buttons.length - 1) % buttons.length,
        [next]: (index + 1) % buttons.length,
        Home: 0,
        End: buttons.length - 1,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      select(target);
      buttons[target].focus();
    }, {signal});
  });
}
function mountField36(section, signal) {
  const [hero] = BY['/'].sections;
  const models = homeModels37(hero);
  const labels = homeFieldLabels37(hero);
  const optics = section.querySelector('.ig36-optics');
  const canvas = optics.querySelector('.ig36-field');
  const field = window.makeIGField?.(canvas);
  const tabs = [...optics.querySelectorAll('[data-model]')];
  const readout = optics.querySelector('.ig36-readout');
  const status = optics.querySelector('[role="status"]');
  let selected = -1;

  function selectModel(index) {
    if (index === selected) return;
    const model = models[index];
    tabs.forEach((tab, tabIndex) => {
      const active = index === tabIndex;
      tab.setAttribute('aria-pressed', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    readout.innerHTML = homeReadout37(model, labels);
    if (selected !== -1) {
      status.textContent = `${model.name}: ${labels.currentLabel} ${model.value} tokens/s, ${model.engine} ${model.baseline} tokens/s, ${labels.gainLabel} ${model.gain}`;
    }
    selected = index;
    field?.setModel(model.currentValue, model.baselineValue, index);
  }

  bindHomeIndex37(tabs, selectModel, 'horizontal', signal);
  selectModel(0);
  if (!field) {
    canvas.classList.add('ig36-field-preview');
    return;
  }

  const headerHeight = document.querySelector('header.site').offsetHeight;
  const bounds = canvas.getBoundingClientRect();
  let fieldVisible = bounds.bottom > headerHeight && bounds.top < window.innerHeight;
  function syncFieldPlayback() {
    field.pause(document.hidden || !fieldVisible);
  }

  const fieldObserver = new IntersectionObserver(([entry]) => {
    fieldVisible = entry.isIntersecting;
    syncFieldPlayback();
  }, {rootMargin: `-${headerHeight}px 0px 0px`});
  fieldObserver.observe(canvas);
  document.addEventListener('visibilitychange', syncFieldPlayback, {signal});
  syncFieldPlayback();

  return () => {
    fieldObserver.disconnect();
    field.destroy();
  };
}
function observeBenchmark311(benchmark, reducedMotion, signal) {
  if (benchmarkSeen311) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    benchmarkSeen311 = true;
    observer.disconnect();
    if (reducedMotion.matches) return;
    const lastBar = benchmark.querySelector('tr:last-child .ig37-bench-peer .ig37-bench-bar');
    const finish = () => benchmark.classList.remove('ig37-bench-enter');
    lastBar.addEventListener('animationend', finish, {once: true, signal});
    reducedMotion.addEventListener('change', finish, {once: true, signal});
    benchmark.classList.add('ig37-bench-enter');
  });
  observer.observe(benchmark.querySelector('tbody'));
  return observer;
}
function mountHome37(main) {
  const events = new AbortController();
  const {signal} = events;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cleanupHero = mountField36(main.querySelector('.ig37-hero'), signal);
  const benchmarkObserver = observeBenchmark311(main.querySelector('#benchmark'), reducedMotion, signal);

  const customers = [...main.querySelectorAll('[data-customer]')];
  const panels = [...main.querySelectorAll('.ig37-customer-panel')];
  bindHomeIndex37(customers, selectedIndex => {
    customers.forEach((button, index) => {
      const active = index === selectedIndex;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      panels[index].hidden = !active;
    });
  }, 'vertical', signal);

  const mountStory = window.igStory37 || window.igStory36;
  const cleanupStory = main.querySelector('.ig36-limit, .ig36-design') && mountStory?.(main);
  return () => {
    events.abort();
    benchmarkObserver?.disconnect();
    cleanupHero?.();
    if (typeof cleanupStory === 'function') cleanupStory();
  };
}

const main = document.getElementById('main');
function home37Anchor(hash) {
  const value = hash.replace(/^#\/?(?:#)?/, '');
  return main.contains(document.getElementById(value)) ? value : '';
}

mountHome37(main);
const anchor = home37Anchor(location.hash);
if (anchor) jumpHome37(main, anchor);
window.addEventListener('hashchange', () => {
  navigation.dismiss();
  jumpHome37(main, home37Anchor(location.hash));
});

})();

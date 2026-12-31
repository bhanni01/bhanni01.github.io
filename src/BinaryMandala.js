import { useEffect, useRef } from 'react';

// A mandala in the thangka tradition, drawn in light grey 0s and 1s in the
// hero, cropped by the right edge of the screen.
//
// The mandala is an original drawing made here in code, following the usual
// thangka layout from the outside in: a ring of flames, a ring of lotus
// petals, a band of dots, a square palace with a stepped gate on each side,
// and an eight-petal lotus at the center. No figures.
//
// It plays one short story on load, the way a thangka is made: the
// construction lines (thig tse) draw in first, then a scatter of random
// digits settles into the mandala from the center out. Noise into order.
// After that it holds still and only a few digits flicker.
//
// How: the drawing is painted once into an offscreen stencil. A grid of small
// mono digits covers the mandala's square, and each cell keeps a digit
// wherever it falls on the drawing, darker where the drawing is denser.
// Two canvases: the hairline grid underneath, the digits on top.
//
// Without canvas or matchMedia (tests) it draws nothing. With reduced motion
// the finished mandala shows at once and nothing moves. Flicker stops while
// the hero is off screen or the tab is hidden.

const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';
const STENCIL = 1200; // stencil size in pixels
const DIGIT = 8; // digit size in css pixels
const CELL_W = DIGIT * 0.62;
const CELL_H = DIGIT * 0.92;
// where in a cell the stencil is sampled, as a share of the cell
const SAMPLES = [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
];
// strokes are drawn this many times their nominal width, so every line in the
// drawing is two or three digits thick on screen and holds together
const WEIGHT = 2.6;
// stencil coverage (0-255) below this shows no digit: it drops the light
// fills, which only read as noise once broken into digits
const KEEP = 90;
const MAX_ALPHA = 0.13; // the darkest a digit gets: light grey on the page
const NOISE_ALPHA = 0.07; // the brightest a stray digit gets before settling
const NOISE_SHARE = 0.45; // share of cells that start as stray digits
const GRID_ALPHA = 0.09;

// timings, in ms from the moment the fonts are ready
const GRID_STAGGER = 70; // between one construction line and the next
const GRID_DRAW = 650; // how long one line takes to draw in
const SETTLE_START = 350;
const SETTLE_SPREAD = 1000; // center to rim
const SETTLE_JITTER = 350;
const SETTLE_EACH = 650; // how long one digit takes to settle
const SETTLE_FRAME = 33; // about 30 frames a second while settling
const FLICKER_FRAME = 120;
const FLICKER_SHARE = 0.015; // share of digits that flip each flicker frame

const TAU = Math.PI * 2;
const easeOut = (k) => 1 - (1 - k) ** 3;
const clamp01 = (k) => Math.min(1, Math.max(0, k));

// ---------- the drawing, in units where the mandala's radius is 1 ----------

function ring(ctx, r, width) {
  ctx.lineWidth = width * WEIGHT;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
}

// a petal pointing outward at angle a, from radius r0 to its tip at r1
function petal(ctx, a, r0, r1, halfAngle, bulge) {
  const mid = r0 + (r1 - r0) * 0.55;
  const side = halfAngle * bulge;
  ctx.beginPath();
  ctx.moveTo(Math.cos(a - halfAngle) * r0, Math.sin(a - halfAngle) * r0);
  ctx.quadraticCurveTo(
    Math.cos(a - side) * mid,
    Math.sin(a - side) * mid,
    Math.cos(a) * r1,
    Math.sin(a) * r1
  );
  ctx.quadraticCurveTo(
    Math.cos(a + side) * mid,
    Math.sin(a + side) * mid,
    Math.cos(a + halfAngle) * r0,
    Math.sin(a + halfAngle) * r0
  );
  ctx.closePath();
}

function outline(ctx, width, fill = 0) {
  if (fill) {
    ctx.globalAlpha = fill;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.lineWidth = width * WEIGHT;
  ctx.stroke();
}

// the corners of a square palace of half-size h with a stepped gate in the
// middle of each side, going round clockwise from the top left corner
export function palacePoints(h) {
  const g1 = h * 0.24; // gate opening, half-width
  const g2 = h * 0.36; // gate cap, half-width
  const d1 = h * 0.1; // first step out
  const d2 = h * 0.18; // cap depth
  // one side, from its left corner toward its right, on the line y = -h
  const side = [
    [-h, -h],
    [-g2, -h],
    [-g2, -h - d1],
    [-g1, -h - d1],
    [-g1, -h - d2],
    [g1, -h - d2],
    [g1, -h - d1],
    [g2, -h - d1],
    [g2, -h],
  ];
  const points = [];
  for (let s = 0; s < 4; s += 1) {
    const a = (s * Math.PI) / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    side.forEach(([x, y]) =>
      points.push([x * cos - y * sin, x * sin + y * cos])
    );
  }
  return points;
}

function palace(ctx, h) {
  ctx.beginPath();
  palacePoints(h).forEach(([x, y], i) =>
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
  );
  ctx.closePath();
}

function paintMandala(ctx) {
  // outer rim
  ring(ctx, 0.985, 0.012);
  ring(ctx, 0.955, 0.005);

  // flames: tongues that lean the same way, like the fire ring of a thangka
  const flames = 40;
  for (let i = 0; i < flames; i += 1) {
    const a = (i / flames) * TAU;
    const w = (TAU / flames) * 0.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - w) * 0.83, Math.sin(a - w) * 0.83);
    ctx.quadraticCurveTo(
      Math.cos(a - w * 0.2) * 0.9,
      Math.sin(a - w * 0.2) * 0.9,
      Math.cos(a + w * 0.9) * 0.94,
      Math.sin(a + w * 0.9) * 0.94
    );
    ctx.quadraticCurveTo(
      Math.cos(a + w * 0.6) * 0.87,
      Math.sin(a + w * 0.6) * 0.87,
      Math.cos(a + w) * 0.83,
      Math.sin(a + w) * 0.83
    );
    ctx.closePath();
    outline(ctx, 0.006, 0.45);
  }
  ring(ctx, 0.82, 0.009);

  // the outer lotus: thirty-two petals
  const outerPetals = 32;
  for (let i = 0; i < outerPetals; i += 1) {
    const a = (i / outerPetals) * TAU;
    petal(ctx, a, 0.68, 0.8, (TAU / outerPetals) * 0.46, 1.25);
    outline(ctx, 0.006);
  }
  ring(ctx, 0.67, 0.01);

  // a band of dots
  const dots = 56;
  ctx.globalAlpha = 0.8;
  for (let i = 0; i < dots; i += 1) {
    const a = (i / dots) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 0.63, Math.sin(a) * 0.63, 0.018, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ring(ctx, 0.595, 0.006);

  // the palace walls: three nested outlines
  palace(ctx, 0.4);
  outline(ctx, 0.009);
  palace(ctx, 0.365);
  outline(ctx, 0.006);
  palace(ctx, 0.335);
  outline(ctx, 0.005);

  // the inner lotus, the center the whole drawing is built around
  ring(ctx, 0.3, 0.008);
  const petals = 8;
  for (let i = 0; i < petals; i += 1) {
    const a = (i / petals) * TAU - Math.PI / 2;
    petal(ctx, a, 0.1, 0.285, (TAU / petals) * 0.44, 1.35);
    outline(ctx, 0.006);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 0.13, Math.sin(a) * 0.13);
    ctx.lineTo(Math.cos(a) * 0.25, Math.sin(a) * 0.25);
    outline(ctx, 0.004);
  }
  ring(ctx, 0.1, 0.008);
  ctx.beginPath();
  ctx.arc(0, 0, 0.075, 0, TAU);
  ctx.fill();
}

function makeStencil() {
  const canvas = document.createElement('canvas');
  canvas.width = STENCIL;
  canvas.height = STENCIL;
  const ctx = canvas.getContext('2d');
  ctx.translate(STENCIL / 2, STENCIL / 2);
  ctx.scale(STENCIL / 2, STENCIL / 2);
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#000';
  ctx.lineJoin = 'round';
  paintMandala(ctx);
  const rgba = ctx.getImageData(0, 0, STENCIL, STENCIL).data;
  const alpha = new Uint8Array(STENCIL * STENCIL);
  for (let i = 0; i < alpha.length; i += 1) alpha[i] = rgba[i * 4 + 3];
  return alpha;
}

// ---------- the construction grid, in css pixels ----------

// the lines a thangka painter would rule first: axes, diagonals, the main
// circles and the palace square, in the order they draw in
function gridLines(size) {
  const c = size / 2;
  const r = size / 2;
  const d = r * Math.SQRT1_2;
  return [
    { line: [c, c - r, c, c + r] },
    { line: [c - r, c, c + r, c] },
    { line: [c - d, c - d, c + d, c + d] },
    { line: [c + d, c - d, c - d, c + d] },
    { circle: r * 0.985 },
    { circle: r * 0.595 },
    { square: r * 0.4 },
    { circle: r * 0.3 },
  ];
}

function drawGrid(ctx, size, t) {
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  ctx.lineWidth = 0.75;
  ctx.globalAlpha = GRID_ALPHA;
  gridLines(size).forEach((item, i) => {
    const p = easeOut(clamp01((t - i * GRID_STAGGER) / GRID_DRAW));
    if (p === 0) return;
    ctx.beginPath();
    if (item.line) {
      const [x0, y0, x1, y1] = item.line;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + (x1 - x0) * p, y0 + (y1 - y0) * p);
      ctx.stroke();
    } else if (item.circle) {
      ctx.arc(c, c, item.circle, -Math.PI / 2, -Math.PI / 2 + TAU * p);
      ctx.stroke();
    } else {
      const h = item.square;
      ctx.setLineDash([8 * h * p, 8 * h]);
      ctx.strokeRect(c - h, c - h, h * 2, h * 2);
      ctx.setLineDash([]);
    }
  });
  ctx.globalAlpha = 1;
}

// '0' and '1' drawn once, then stamped: much faster than fillText per cell
function makeGlyphs(dpr, color) {
  return ['0', '1'].map((bit) => {
    const glyph = document.createElement('canvas');
    glyph.width = Math.ceil(CELL_W * dpr);
    glyph.height = Math.ceil(CELL_H * dpr);
    const g = glyph.getContext('2d');
    g.scale(dpr, dpr);
    g.font = `400 ${DIGIT}px ${MONO}`;
    g.textBaseline = 'top';
    g.fillStyle = color;
    g.fillText(bit, 0, 0);
    return glyph;
  });
}

// every cell inside the mandala's circle, with the alpha it settles to (zero
// off the drawing) and the alpha it starts at as a stray digit
function makeCells(stencil, size) {
  const scale = STENCIL / size;
  const r = size / 2;
  const cells = [];
  for (let y = 0; y + CELL_H <= size; y += CELL_H) {
    for (let x = 0; x + CELL_W <= size; x += CELL_W) {
      const dist = Math.hypot(x + CELL_W / 2 - r, y + CELL_H / 2 - r);
      if (dist > r) continue;
      let cover = 0;
      for (let k = 0; k < SAMPLES.length; k += 1) {
        const u = Math.floor((x + CELL_W * SAMPLES[k][0]) * scale);
        const v = Math.floor((y + CELL_H * SAMPLES[k][1]) * scale);
        cover += stencil[v * STENCIL + u];
      }
      cover /= SAMPLES.length;
      const target = cover >= KEEP ? (MAX_ALPHA * cover) / 255 : 0;
      const noise =
        Math.random() < NOISE_SHARE
          ? NOISE_ALPHA * (0.25 + 0.75 * Math.random())
          : 0;
      if (target === 0 && noise === 0) continue;
      cells.push({
        x,
        y,
        target,
        noise,
        // the center settles first, then outward, a little ragged
        delay:
          SETTLE_START +
          (dist / r) * SETTLE_SPREAD +
          Math.random() * SETTLE_JITTER,
        bit: Math.random() < 0.5 ? 0 : 1,
      });
    }
  }
  return cells;
}

const SETTLED_BY = SETTLE_START + SETTLE_SPREAD + SETTLE_JITTER + SETTLE_EACH;
const GRID_DONE_BY = 7 * GRID_STAGGER + GRID_DRAW;

function BinaryMandala() {
  const root = useRef(null);
  const gridRef = useRef(null);
  const digitsRef = useRef(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const box = root.current;
    const gridCanvas = gridRef.current;
    const digitsCanvas = digitsRef.current;
    const grid = gridCanvas.getContext ? gridCanvas.getContext('2d') : null;
    const ctx = digitsCanvas.getContext ? digitsCanvas.getContext('2d') : null;
    if (!grid || !ctx) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let stencil;
    let glyphs;
    let cells = [];
    let live = []; // the settled digits that flicker
    let size = 0;
    let start = 0;
    let settled = still;
    let raf = 0;
    let last = 0;
    let onScreen = true;
    let alive = true;

    function stamp(cell, alpha) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(glyphs[cell.bit], cell.x, cell.y, CELL_W, CELL_H);
    }

    function drawSettled() {
      ctx.clearRect(0, 0, size, size);
      live.forEach((cell) => stamp(cell, cell.target));
      ctx.globalAlpha = 1;
    }

    function build() {
      const next = Math.round(box.getBoundingClientRect().width);
      if (!next || next === size) return;
      size = next;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      [gridCanvas, digitsCanvas].forEach((canvas) => {
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      });
      grid.strokeStyle = getComputedStyle(box).color;
      glyphs = makeGlyphs(dpr, getComputedStyle(box).color);
      cells = makeCells(stencil, size);
      live = cells.filter((cell) => cell.target > 0);
      // a resize after the intro just redraws the finished mandala
      if (settled) {
        drawGrid(grid, size, GRID_DONE_BY);
        drawSettled();
      }
    }

    function drawIntro(t) {
      drawGrid(grid, size, t);
      ctx.clearRect(0, 0, size, size);
      for (let i = 0; i < cells.length; i += 1) {
        const cell = cells[i];
        const k = easeOut(clamp01((t - cell.delay) / SETTLE_EACH));
        // stray digits keep scrambling until they settle
        if (k < 1 && Math.random() < 0.2) cell.bit = cell.bit ? 0 : 1;
        const alpha = cell.noise * (1 - k) + cell.target * k;
        if (alpha > 0.003) stamp(cell, alpha);
      }
      ctx.globalAlpha = 1;
    }

    function flicker() {
      const flips = Math.ceil(live.length * FLICKER_SHARE);
      for (let k = 0; k < flips; k += 1) {
        const cell = live[(Math.random() * live.length) | 0];
        cell.bit = cell.bit ? 0 : 1;
        ctx.clearRect(cell.x, cell.y, CELL_W, CELL_H);
        stamp(cell, cell.target);
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      const t = now - start;
      if (!settled) {
        if (now - last < SETTLE_FRAME) return;
        last = now;
        if (t >= SETTLED_BY) {
          settled = true;
          drawGrid(grid, size, GRID_DONE_BY);
          drawSettled();
        } else {
          drawIntro(t);
        }
        return;
      }
      if (!onScreen || document.hidden || now - last < FLICKER_FRAME) return;
      last = now;
      flicker();
    }

    const resize = new (
      window.ResizeObserver ||
      class {
        observe() {}

        disconnect() {}
      }
    )(() => build());
    const visibility = new (
      window.IntersectionObserver ||
      class {
        observe() {}

        disconnect() {}
      }
    )(([entry]) => {
      onScreen = entry.isIntersecting;
    });

    const fonts = document.fonts
      ? document.fonts.load(`400 10px ${MONO}`)
      : Promise.resolve();
    fonts
      .catch(() => {})
      .then(() => {
        if (!alive) return;
        stencil = makeStencil();
        build();
        box.classList.add('is-ready');
        resize.observe(box);
        visibility.observe(box);
        if (still) return;
        start = performance.now();
        raf = requestAnimationFrame(frame);
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      resize.disconnect();
      visibility.disconnect();
    };
  }, []);

  return (
    <div ref={root} className="mandala" aria-hidden="true">
      <canvas ref={gridRef} className="mandala-grid" />
      <canvas ref={digitsRef} className="mandala-digits" />
    </div>
  );
}

// the same mandala as a small line drawing: a maker's mark for the footer
export function MandalaSeal() {
  const gates = palacePoints(0.4)
    .map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`)
    .join(' ');
  return (
    <svg
      className="seal"
      viewBox="-1 -1 2 2"
      width="22"
      height="22"
      aria-hidden="true"
      focusable="false"
    >
      {/* at 22px one viewBox unit is 11px, so 0.08 draws about 0.9px */}
      <g fill="none" stroke="currentColor" strokeWidth="0.08">
        <circle r="0.94" />
        <circle r="0.66" strokeDasharray="0.1 0.1" />
        <polygon points={gates} strokeLinejoin="round" />
        <circle r="0.27" />
      </g>
      <circle r="0.08" fill="currentColor" />
    </svg>
  );
}

export default BinaryMandala;

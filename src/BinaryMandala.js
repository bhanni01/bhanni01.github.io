import { useEffect, useRef } from 'react';

// A mandala in the thangka tradition, drawn in light grey 0s and 1s behind
// the whole page. It turns slowly and its digits flicker.
//
// The mandala is an original drawing made here in code, following the usual
// thangka layout from the outside in: a ring of flames, a ring of lotus
// petals, a band of dots, a square palace with a stepped gate on each side,
// and an eight-petal lotus at the center.
//
// How: the drawing is painted once into two offscreen stencils, the outer
// rings and the palace with its lotus. Each stencil is covered with a grid of
// small mono digits, and a digit stays wherever it falls on the drawing,
// darker where the drawing is denser. Each layer is its own canvas; CSS turns
// the outer one way and the palace the other, so turning costs the page
// nothing. Each frame only redraws the few digits that flip.
//
// Without canvas or matchMedia (tests) it draws nothing. With reduced motion
// it neither turns nor flickers.

const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';
const STENCIL = 1200; // stencil size in pixels
const FRAME_MS = 90;
const FLIP_SHARE = 0.025; // share of digits that flip each frame
const MAX_ALPHA = 0.11; // the darkest a digit gets: light grey on the page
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

const TAU = Math.PI * 2;

// ---------- the drawing, in units where the mandala's radius is 1 ----------

function ring(ctx, r, width, alpha = 1) {
  ctx.globalAlpha = alpha;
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

function paintOuter(ctx) {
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
  const petals = 32;
  for (let i = 0; i < petals; i += 1) {
    petal(ctx, (i / petals) * TAU, 0.68, 0.8, (TAU / petals) * 0.46, 1.25);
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
}

// the outline of a square palace of half-size h with a stepped gate in the
// middle of each side
function palace(ctx, h) {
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
  ctx.beginPath();
  for (let s = 0; s < 4; s += 1) {
    const a = (s * Math.PI) / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    side.forEach(([x, y], i) => {
      const px = x * cos - y * sin;
      const py = x * sin + y * cos;
      if (s === 0 && i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
  }
  ctx.closePath();
}

function paintInner(ctx) {
  // walls: three nested outlines
  palace(ctx, 0.4);
  outline(ctx, 0.009);
  palace(ctx, 0.365);
  outline(ctx, 0.006);
  palace(ctx, 0.335);
  outline(ctx, 0.005);

  // the inner lotus
  ring(ctx, 0.3, 0.008);
  const petals = 8;
  for (let i = 0; i < petals; i += 1) {
    const a = (i / petals) * TAU - Math.PI / 2;
    petal(ctx, a, 0.1, 0.285, (TAU / petals) * 0.44, 1.35);
    outline(ctx, 0.006);
    // a midrib down each petal
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 0.13, Math.sin(a) * 0.13);
    ctx.lineTo(Math.cos(a) * 0.25, Math.sin(a) * 0.25);
    outline(ctx, 0.004);
  }
  ring(ctx, 0.1, 0.008);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(0, 0, 0.075, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function makeStencil(paint) {
  const canvas = document.createElement('canvas');
  canvas.width = STENCIL;
  canvas.height = STENCIL;
  const ctx = canvas.getContext('2d');
  ctx.translate(STENCIL / 2, STENCIL / 2);
  ctx.scale(STENCIL / 2, STENCIL / 2);
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#000';
  ctx.lineJoin = 'round';
  paint(ctx);
  const rgba = ctx.getImageData(0, 0, STENCIL, STENCIL).data;
  const alpha = new Uint8Array(STENCIL * STENCIL);
  for (let i = 0; i < alpha.length; i += 1) alpha[i] = rgba[i * 4 + 3];
  return alpha;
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

// lay the digit grid over one stencil and draw it into its canvas
function buildLayer(canvas, stencil, size, dpr, glyphs) {
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const scale = STENCIL / size;
  const cells = [];
  for (let y = 0; y + CELL_H <= size; y += CELL_H) {
    for (let x = 0; x + CELL_W <= size; x += CELL_W) {
      let cover = 0;
      for (let k = 0; k < SAMPLES.length; k += 1) {
        const u = Math.floor((x + CELL_W * SAMPLES[k][0]) * scale);
        const v = Math.floor((y + CELL_H * SAMPLES[k][1]) * scale);
        cover += stencil[v * STENCIL + u];
      }
      cover /= SAMPLES.length;
      if (cover >= KEEP) {
        cells.push({
          x,
          y,
          alpha: (MAX_ALPHA * cover) / 255,
          bit: Math.random() < 0.5 ? 0 : 1,
        });
      }
    }
  }

  const stamp = (cell) => {
    ctx.globalAlpha = cell.alpha;
    ctx.drawImage(glyphs[cell.bit], cell.x, cell.y, CELL_W, CELL_H);
  };
  cells.forEach(stamp);

  return {
    flip(count) {
      for (let k = 0; k < count && cells.length; k += 1) {
        const cell = cells[(Math.random() * cells.length) | 0];
        cell.bit = cell.bit ? 0 : 1;
        ctx.clearRect(cell.x, cell.y, CELL_W, CELL_H);
        stamp(cell);
      }
    },
    size: cells.length,
  };
}

function BinaryMandala() {
  const root = useRef(null);
  const outerRef = useRef(null);
  const innerRef = useRef(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const outerCanvas = outerRef.current;
    if (!outerCanvas.getContext || !outerCanvas.getContext('2d')) {
      return undefined;
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let outer;
    let inner;
    let stencils;
    let sizeKey = 0;
    let raf = 0;
    let resizeRaf = 0;
    let last = 0;
    let alive = true;

    function build() {
      // the mandala sits in the space below the top bar (the CSS insets the
      // container by the bar's height), filling most of that space's height
      // on a laptop; on a phone it overflows the sides a little so it stays
      // big enough to read
      const box = root.current.getBoundingClientRect();
      const radius = Math.min(box.height * 0.46, box.width * 0.75);
      const size = Math.round(radius * 2);
      // phone toolbars change the height as you scroll: ignore small changes
      const key = Math.round(size / 24);
      if (key === sizeKey) return;
      sizeKey = key;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const glyphs = makeGlyphs(dpr, getComputedStyle(root.current).color);
      outer = buildLayer(outerCanvas, stencils[0], size, dpr, glyphs);
      inner = buildLayer(innerRef.current, stencils[1], size, dpr, glyphs);
    }

    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden || now - last < FRAME_MS) return;
      last = now;
      outer.flip(Math.ceil(outer.size * FLIP_SHARE));
      inner.flip(Math.ceil(inner.size * FLIP_SHARE));
    }

    function onResize() {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(build);
    }

    const fonts = document.fonts
      ? document.fonts.load(`400 10px ${MONO}`)
      : Promise.resolve();
    fonts
      .catch(() => {})
      .then(() => {
        if (!alive) return;
        stencils = [makeStencil(paintOuter), makeStencil(paintInner)];
        build();
        root.current.classList.add('is-ready');
        window.addEventListener('resize', onResize);
        if (!still) raf = requestAnimationFrame(frame);
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeRaf);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div ref={root} className="mandala" aria-hidden="true">
      <canvas ref={outerRef} className="mandala-outer" />
      <canvas ref={innerRef} className="mandala-inner" />
    </div>
  );
}

export default BinaryMandala;

import { useEffect, useRef } from 'react';

// The name in the hero, drawn as a field of 0s and 1s in the shape of its
// letters, with the digits flickering.
//
// How: the name is painted once, offscreen, in the heading's own font, size
// and letter spacing. That picture is a stencil. A grid of small mono digits
// is laid over it, and each cell that falls inside a letter keeps a digit,
// fainter where the stencil only partly covers the cell (edges, hairlines).
// A canvas on top of the heading draws those digits and flips a few of them
// every frame.
//
// The real text stays in the heading, transparent once the canvas is up, so
// screen readers, search, copy and paste, and the layout all use it. Without
// canvas or matchMedia (tests) it just shows as text. With reduced motion the
// digits are drawn once and stay still.

const SERIF = '"Instrument Serif", Georgia, serif';
const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';
const FRAME_MS = 70; // about 14 flicker frames a second
const FLIP_SHARE = 0.05; // share of digits that flip each frame
const DIM_SHARE = 0.012; // share that blink off for a moment each frame

// stands in for ResizeObserver / IntersectionObserver in old browsers
class NoopObserver {
  observe() {}

  disconnect() {}
}

const randomBit = () => (Math.random() < 0.5 ? '0' : '1');

function BinaryName({ text }) {
  const heading = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const h1 = heading.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches;

    let cells = [];
    let width = 0;
    let height = 0;
    let layoutKey = '';
    let raf = 0;
    let resizeRaf = 0;
    let last = 0;
    let start = 0;
    let onScreen = true;
    let alive = true;

    function build() {
      const style = getComputedStyle(h1);
      const size = parseFloat(style.fontSize);
      const spacing = parseFloat(style.letterSpacing) || 0;
      const box = h1.getBoundingClientRect();
      const bleed = Math.round(size * 0.2);
      width = Math.ceil(box.width) + bleed * 2;
      height = Math.ceil(box.height) + bleed * 2;
      layoutKey = `${Math.round(box.width)}|${Math.round(box.height)}|${size}`;

      // the stencil, at twice the resolution for cleaner edges
      const scale = 2;
      const stencil = document.createElement('canvas');
      stencil.width = width * scale;
      stencil.height = height * scale;
      const s = stencil.getContext('2d');
      s.scale(scale, scale);
      s.font = `400 ${size}px ${SERIF}`;
      s.textBaseline = 'alphabetic';
      const ascent = s.measureText(text).fontBoundingBoxAscent ?? size * 0.8;
      // where each word actually sits, so the digits follow the text even
      // when the name wraps onto two lines
      const node = h1.querySelector('.binary-text').firstChild;
      const words = [];
      const range = document.createRange();
      for (const match of text.matchAll(/\S+/g)) {
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const rect = range.getClientRects()[0];
        if (rect) {
          words.push({
            str: match[0],
            x: bleed + rect.left - box.left,
            // a text rect starts one ascent above the baseline
            baseline: bleed + rect.top - box.top + ascent,
          });
        }
      }
      // a thin outline thickens the hairlines so they survive the grid
      s.lineWidth = size * 0.022;
      s.lineJoin = 'round';
      const paint = (str, x, baseline) => {
        s.fillText(str, x, baseline);
        s.strokeText(str, x, baseline);
      };
      const spaced = 'letterSpacing' in s;
      if (spaced) s.letterSpacing = `${spacing}px`;
      for (const word of words) {
        if (spaced) {
          paint(word.str, word.x, word.baseline);
        } else {
          let x = word.x;
          for (const char of word.str) {
            paint(char, x, word.baseline);
            x += s.measureText(char).width + spacing;
          }
        }
      }
      const alpha = s.getImageData(0, 0, stencil.width, stencil.height).data;

      // the digit grid
      const digit = Math.max(4, Math.min(8, size / 22));
      const cellW = digit * 0.6;
      const cellH = digit * 0.86;
      const sample = (x, y) =>
        alpha[(Math.floor(y * scale) * stencil.width + Math.floor(x * scale)) * 4 + 3];
      cells = [];
      for (let y = 0; y + cellH <= height; y += cellH) {
        for (let x = 0; x + cellW <= width; x += cellW) {
          let sum = 0;
          for (let sy = 0; sy < 3; sy += 1) {
            for (let sx = 0; sx < 3; sx += 1) {
              sum += sample(x + (cellW * (sx + 0.5)) / 3, y + (cellH * (sy + 0.5)) / 3);
            }
          }
          const cover = sum / (9 * 255);
          if (cover > 0.3) {
            cells.push({
              x,
              y,
              cover,
              bit: randomBit(),
              // the intro sweeps left to right, a little ragged
              born: (x / width) * 650 + Math.random() * 350,
              dimUntil: 0,
            });
          }
        }
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      canvas.style.left = `${-bleed}px`;
      canvas.style.top = `${-bleed}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `400 ${digit}px ${MONO}`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = style.color;
      h1.classList.add('is-binary');
    }

    function draw(now) {
      ctx.clearRect(0, 0, width, height);
      const age = now - start;
      for (const cell of cells) {
        const shown = still
          ? 1
          : Math.min(1, Math.max(0, (age - cell.born) / 220));
        if (shown === 0) continue;
        const dim = now < cell.dimUntil ? 0.15 : 1;
        ctx.globalAlpha = shown * dim * (0.15 + 0.85 * cell.cover);
        ctx.fillText(cell.bit, cell.x, cell.y);
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      if (!onScreen || document.hidden || now - last < FRAME_MS) return;
      last = now;
      const n = cells.length;
      if (n === 0) return;
      for (let k = 0; k < Math.ceil(n * FLIP_SHARE); k += 1) {
        const cell = cells[(Math.random() * n) | 0];
        cell.bit = cell.bit === '0' ? '1' : '0';
      }
      for (let k = 0; k < Math.ceil(n * DIM_SHARE); k += 1) {
        cells[(Math.random() * n) | 0].dimUntil = now + 120 + Math.random() * 220;
      }
      draw(now);
    }

    const resize = new (window.ResizeObserver || NoopObserver)(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        const box = h1.getBoundingClientRect();
        const size = parseFloat(getComputedStyle(h1).fontSize);
        const key = `${Math.round(box.width)}|${Math.round(box.height)}|${size}`;
        if (key === layoutKey) return;
        build();
        draw(performance.now());
      });
    });
    const visibility = new (window.IntersectionObserver || NoopObserver)(([entry]) => {
      onScreen = entry.isIntersecting;
    });

    const fonts = document.fonts
      ? Promise.all([
          document.fonts.load(`400 100px ${SERIF}`),
          document.fonts.load(`400 10px ${MONO}`),
        ])
      : Promise.resolve();
    fonts
      .catch(() => {})
      .then(() => {
        if (!alive) return;
        build();
        start = performance.now();
        draw(start);
        resize.observe(h1);
        visibility.observe(h1);
        if (!still) raf = requestAnimationFrame(frame);
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeRaf);
      resize.disconnect();
      visibility.disconnect();
      h1.classList.remove('is-binary');
    };
  }, [text]);

  return (
    <h1 ref={heading} className="binary-name">
      <span className="binary-text">{text}</span>
      <canvas ref={canvasRef} className="binary-canvas" aria-hidden="true" />
    </h1>
  );
}

export default BinaryName;

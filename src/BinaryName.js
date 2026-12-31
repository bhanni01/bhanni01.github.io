import { useEffect, useRef } from 'react';

// The name, drawn as a field of 0s and 1s in the shape of its letters, with
// the digits flickering. Used twice: the big heading in the hero and the small
// link in the top bar.
//
// How: the name is painted once, offscreen, in the element's own font, size
// and letter spacing. That picture is a stencil. A grid of small mono digits
// is laid over it, and each cell that falls inside a letter keeps a digit,
// fainter where the stencil only partly covers the cell (edges, hairlines).
// A canvas on top of the element draws those digits and flips a few of them
// every frame.
//
// The real text stays in the element, transparent once the canvas is up, so
// screen readers, search, copy and paste, and the layout all use it. Without
// canvas or matchMedia (tests) it just shows as text. With reduced motion the
// digits are drawn once and stay still.

const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';
const FRAME_MS = 70; // about 14 flicker frames a second
const FLIP_SHARE = 0.05; // share of digits that flip each frame
const DIM_SHARE = 0.012; // share that blink off for a moment each frame

// the digits move out of the pointer's way and spring back. distances are in
// units of the font size, so the feel is the same at any size.
const PUSH_RADIUS = 1.1; // how far from the pointer digits feel it
const PUSH = 0.03; // how hard they're pushed at the pointer itself
const RIPPLE_RADIUS = 2.6; // a tap's reach
const RIPPLE = 0.22; // a tap's kick
const MAX_PUSH = 0.3; // the farthest a digit can be moved
const SPRING = 0.14; // pull back toward its place, per frame
const DAMPING = 0.78; // velocity kept per frame

// stands in for ResizeObserver / IntersectionObserver in old browsers
class NoopObserver {
  observe() {}

  disconnect() {}
}

const randomBit = () => (Math.random() < 0.5 ? '0' : '1');

// density: font size divided by digit size. a small name needs a denser grid
// so its letters still read, even though the digits are then too small to.
function BinaryName({
  text,
  as: Tag = 'h1',
  className = '',
  density = 22,
  minDigit = 4,
  ...rest
}) {
  const host = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const el = host.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let cells = [];
    let width = 0;
    let height = 0;
    let layoutKey = '';
    let small = false;
    let floor = 0.15;
    let raf = 0;
    let resizeRaf = 0;
    let last = 0;
    let start = 0;
    let onScreen = true;
    let alive = true;
    let size = 0;
    let pointer = null; // in canvas pixels, while the pointer is over the name
    let moving = false;

    function build() {
      const style = getComputedStyle(el);
      size = parseFloat(style.fontSize);
      const spacing = parseFloat(style.letterSpacing) || 0;
      const box = el.getBoundingClientRect();
      // room around the text for strokes, and for digits pushed outward
      const bleed = Math.round(size * (0.2 + MAX_PUSH));
      width = Math.ceil(box.width) + bleed * 2;
      height = Math.ceil(box.height) + bleed * 2;
      layoutKey = `${Math.round(box.width)}|${Math.round(box.height)}|${size}`;

      const digit = Math.max(minDigit, Math.min(8, size / density));
      // small digits lose much of their ink to anti-aliasing, so a small name
      // gets heavier digits and a higher floor on opacity
      small = digit < 5;
      floor = small ? 0.45 : 0.15;

      // the stencil, at a higher resolution for cleaner edges (more for small
      // text, where a pixel is a big share of a letter)
      const scale = Math.max(2, Math.ceil(48 / size));
      const stencil = document.createElement('canvas');
      stencil.width = width * scale;
      stencil.height = height * scale;
      const s = stencil.getContext('2d');
      s.scale(scale, scale);
      s.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
      s.textBaseline = 'alphabetic';
      const ascent = s.measureText(text).fontBoundingBoxAscent ?? size * 0.8;
      // where each word actually sits, so the digits follow the text even
      // when the name wraps onto two lines
      const node = el.querySelector('.binary-text').firstChild;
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
      // an outline thickens the strokes so they survive the grid. a small name
      // gets a much thicker one: there its stems are thinner than one digit.
      s.lineWidth = size * (small ? 0.035 : 0.022);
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
      const cellW = digit * 0.6;
      const cellH = digit * 0.86;
      const sample = (x, y) =>
        alpha[
          (Math.floor(y * scale) * stencil.width + Math.floor(x * scale)) * 4 +
            3
        ];
      cells = [];
      for (let y = 0; y + cellH <= height; y += cellH) {
        for (let x = 0; x + cellW <= width; x += cellW) {
          let sum = 0;
          for (let sy = 0; sy < 3; sy += 1) {
            for (let sx = 0; sx < 3; sx += 1) {
              sum += sample(
                x + (cellW * (sx + 0.5)) / 3,
                y + (cellH * (sy + 0.5)) / 3
              );
            }
          }
          const cover = sum / (9 * 255);
          // a small name keeps only cells well inside a stroke, so the holes
          // in letters like a and e stay open
          if (cover > (small ? 0.4 : 0.3)) {
            cells.push({
              x,
              y,
              cover,
              bit: randomBit(),
              // the intro sweeps left to right, a little ragged
              born: (x / width) * 650 + Math.random() * 350,
              dimUntil: 0,
              // displacement and velocity, for moving out of the pointer's way
              ox: 0,
              oy: 0,
              vx: 0,
              vy: 0,
              glow: 0,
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
      ctx.font = `${small ? 500 : 400} ${digit}px ${MONO}`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = style.color;
      el.classList.add('is-binary');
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
        const base = floor + (1 - floor) * cell.cover;
        // digits near the pointer light up
        const alpha = base + (1 - base) * cell.glow;
        ctx.globalAlpha = shown * Math.max(dim, cell.glow) * alpha;
        ctx.fillText(cell.bit, cell.x + cell.ox, cell.y + cell.oy);
      }
      ctx.globalAlpha = 1;
    }

    // one physics step: push from the pointer, spring home, damp. returns
    // whether anything is still moving, so the loop can rest when it isn't.
    function step() {
      const reach = size * PUSH_RADIUS;
      const maxPush = size * MAX_PUSH;
      let any = false;
      for (const cell of cells) {
        let near = 0;
        if (pointer) {
          const dx = cell.x + cell.ox - pointer.x;
          const dy = cell.y + cell.oy - pointer.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < reach) {
            near = 1 - d / reach;
            const force = near * near * size * PUSH;
            cell.vx += (dx / d) * force;
            cell.vy += (dy / d) * force;
          }
        }
        cell.vx = (cell.vx - cell.ox * SPRING) * DAMPING;
        cell.vy = (cell.vy - cell.oy * SPRING) * DAMPING;
        cell.ox = Math.max(-maxPush, Math.min(maxPush, cell.ox + cell.vx));
        cell.oy = Math.max(-maxPush, Math.min(maxPush, cell.oy + cell.vy));
        cell.glow = Math.max(near, cell.glow * 0.88);
        if (
          Math.abs(cell.vx) > 0.01 ||
          Math.abs(cell.vy) > 0.01 ||
          cell.glow > 0.01
        ) {
          any = true;
        } else {
          cell.glow = 0;
        }
      }
      return any;
    }

    // a tap sends a ring of digits outward from where it landed
    function ripple(x, y) {
      const reach = size * RIPPLE_RADIUS;
      for (const cell of cells) {
        const dx = cell.x - x;
        const dy = cell.y - y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < reach) {
          const kick = (1 - d / reach) * size * RIPPLE;
          cell.vx += (dx / d) * kick;
          cell.vy += (dy / d) * kick;
          cell.glow = Math.max(cell.glow, 1 - d / reach);
        }
      }
    }

    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      if (!onScreen || document.hidden || cells.length === 0) return;
      let dirty = false;
      if (moving) {
        moving = step();
        dirty = true;
      }
      if (now - last >= FRAME_MS) {
        last = now;
        const n = cells.length;
        for (let k = 0; k < Math.ceil(n * FLIP_SHARE); k += 1) {
          const cell = cells[(Math.random() * n) | 0];
          cell.bit = cell.bit === '0' ? '1' : '0';
        }
        for (let k = 0; k < Math.ceil(n * DIM_SHARE); k += 1) {
          cells[(Math.random() * n) | 0].dimUntil =
            now + 120 + Math.random() * 220;
        }
        dirty = true;
      }
      if (dirty) draw(now);
    }

    const local = (event) => {
      const r = canvas.getBoundingClientRect();
      return { x: event.clientX - r.left, y: event.clientY - r.top };
    };
    const onMove = (event) => {
      if (event.pointerType !== 'mouse') return;
      pointer = local(event);
      moving = true;
    };
    const onLeave = () => {
      pointer = null;
      moving = true;
    };
    const onDown = (event) => {
      const at = local(event);
      ripple(at.x, at.y);
      moving = true;
    };

    // follow a switch between light and dark without a reload
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => {
      ctx.fillStyle = getComputedStyle(el).color;
      draw(performance.now());
    };

    const resize = new (window.ResizeObserver || NoopObserver)(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        const size = parseFloat(getComputedStyle(el).fontSize);
        const key = `${Math.round(box.width)}|${Math.round(box.height)}|${size}`;
        if (key === layoutKey) return;
        build();
        draw(performance.now());
      });
    });
    const visibility = new (window.IntersectionObserver || NoopObserver)(
      ([entry]) => {
        onScreen = entry.isIntersecting;
      }
    );

    const { fontWeight, fontFamily } = getComputedStyle(el);
    const fonts = document.fonts
      ? Promise.all([
          document.fonts.load(`${fontWeight} 100px ${fontFamily}`),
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
        resize.observe(el);
        visibility.observe(el);
        scheme.addEventListener?.('change', onScheme);
        if (still) return;
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerleave', onLeave);
        el.addEventListener('pointerdown', onDown);
        raf = requestAnimationFrame(frame);
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeRaf);
      resize.disconnect();
      visibility.disconnect();
      scheme.removeEventListener?.('change', onScheme);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointerdown', onDown);
      el.classList.remove('is-binary');
    };
  }, [text, density, minDigit]);

  return (
    <Tag ref={host} className={`binary-name ${className}`.trim()} {...rest}>
      <span className="binary-text">{text}</span>
      <canvas ref={canvasRef} className="binary-canvas" aria-hidden="true" />
    </Tag>
  );
}

export default BinaryName;

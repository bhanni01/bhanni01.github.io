import { useEffect, useState } from 'react';

// Writes a name out of flickering 0s and 1s. On load every letter starts as
// a bit and settles, left to right. After that, every few seconds one or two
// letters flick back to binary for a moment.
//
// Each letter keeps its own width while it shows a bit (the bit sits on top
// of the hidden letter), so nothing around it moves. With reduced motion, or
// where matchMedia is missing (tests), the name just shows.

const STEP = 55; // ms between flicker frames
const randomBit = () => (Math.random() < 0.5 ? '0' : '1');

function useFlicker(text, { intro, idle }) {
  const [bits, setBits] = useState(() => Array(text.length).fill(null));

  useEffect(() => {
    const motionOK =
      typeof window.matchMedia === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!motionOK) return undefined;

    const timers = new Set();
    let frame = null;
    const later = (fn, ms) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };
    const letters = [...text]
      .map((char, i) => (char === ' ' ? -1 : i))
      .filter((i) => i >= 0);

    function scheduleIdle() {
      if (!idle) return;
      later(() => {
        if (!document.hidden) {
          const picks = new Set();
          const count = Math.random() < 0.3 ? 2 : 1;
          while (picks.size < count) {
            picks.add(letters[Math.floor(Math.random() * letters.length)]);
          }
          const flips = 2 + Math.floor(Math.random() * 2);
          for (let k = 0; k < flips; k += 1) {
            later(
              () =>
                setBits((prev) =>
                  prev.map((b, i) => (picks.has(i) ? randomBit() : b))
                ),
              k * 80
            );
          }
          later(
            () =>
              setBits((prev) => prev.map((b, i) => (picks.has(i) ? null : b))),
            flips * 80 + 60
          );
        }
        scheduleIdle();
      }, idle * (0.6 + Math.random() * 0.8));
    }

    if (intro) {
      const settled = new Set();
      setBits([...text].map((char) => (char === ' ' ? null : randomBit())));
      frame = setInterval(() => {
        setBits((prev) =>
          prev.map((b, i) => (b === null || settled.has(i) ? null : randomBit()))
        );
      }, STEP);
      letters.forEach((i, n) =>
        later(() => settled.add(i), 300 + n * STEP + Math.random() * 140)
      );
      later(() => {
        clearInterval(frame);
        frame = null;
        setBits(Array(text.length).fill(null));
        scheduleIdle();
      }, 300 + letters.length * STEP + 200);
    } else {
      scheduleIdle();
    }

    return () => {
      timers.forEach(clearTimeout);
      if (frame) clearInterval(frame);
    };
  }, [text, intro, idle]);

  return bits;
}

function BinaryName({ text, intro = true, idle = 2600 }) {
  const bits = useFlicker(text, { intro, idle });
  let index = 0;

  return text.split(' ').map((word, w) => {
    const chars = [...word].map((char) => {
      const i = index;
      index += 1;
      const bit = bits[i];
      return (
        <span key={i} className={bit ? 'binary-char is-bit' : 'binary-char'}>
          <span className="binary-glyph">{char}</span>
          {bit && <span className="binary-bit">{bit}</span>}
        </span>
      );
    });
    index += 1; // the space
    return (
      <span key={w}>
        {w > 0 && ' '}
        <span className="binary-word">{chars}</span>
      </span>
    );
  });
}

export default BinaryName;

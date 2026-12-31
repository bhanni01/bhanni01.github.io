// Press feedback in the spirit of an iphone: a soft tick on every press, and
// a light haptic on phones that let the web ask for one.
//
// The tick is synthesized, not a recording. On iphones the audio session is
// set to "ambient", so the silent switch mutes it like the keyboard clicks.
//
// Haptics: android has navigator.vibrate. iOS has no vibration api, but since
// iOS 18 toggling an <input type="checkbox" switch> plays the system haptic,
// so a hidden one is toggled on each press.

const PRESSABLE = 'a[href], button, summary';

let ctx;
let tickBuffer;

function audio() {
  if (ctx) return ctx;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  try {
    // phones only: macs have no silent switch to follow
    if (
      navigator.audioSession &&
      window.matchMedia?.('(pointer: coarse)').matches
    )
      navigator.audioSession.type = 'ambient';
  } catch {
    // older safari: no audio session control, the tick still plays
  }
  ctx = new AudioContext();
  tickBuffer = makeTick(ctx);
  return ctx;
}

// 40ms of sound: a noise snap that dies in about a millisecond over a short
// knock, which together read as a click rather than a beep. the knock sits
// near 1.9kHz, where laptop speakers are clear.
function makeTick(context) {
  const rate = context.sampleRate;
  const length = Math.floor(rate * 0.04);
  const buffer = context.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const t = i / rate;
    const snap = (Math.random() * 2 - 1) * Math.exp(-t / 0.0014);
    const knock = Math.sin(2 * Math.PI * 1900 * t) * Math.exp(-t / 0.006);
    data[i] = (snap + knock) * 0.5;
  }
  return buffer;
}

function play(context) {
  const source = context.createBufferSource();
  source.buffer = tickBuffer;
  // a slightly different pitch each time, so fast taps don't sound looped
  source.playbackRate.value = 0.96 + Math.random() * 0.08;
  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 800;
  const gain = context.createGain();
  gain.gain.value = 0.6;
  source.connect(highpass).connect(gain).connect(context.destination);
  source.start();
}

// browsers only let audio start inside a click or key press, so this is
// called from those. the first call wakes the context and the tick plays as
// soon as it's running.
export function tick() {
  const context = audio();
  if (!context) return;
  if (context.state === 'suspended') context.resume();
  play(context);
}

let hapticLabel;

export function haptic() {
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(10);
    return;
  }
  if (!window.matchMedia?.('(pointer: coarse)').matches) return;
  if (!hapticLabel) {
    hapticLabel = document.createElement('label');
    hapticLabel.setAttribute('aria-hidden', 'true');
    hapticLabel.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    hapticLabel.append(input);
    document.body.append(hapticLabel);
  }
  hapticLabel.click();
}

export function installPressFeedback() {
  // the element whose press already ticked on the way down
  let ticked = null;

  function onPointerDown(event) {
    ticked = null;
    if (event.button !== 0) return;
    const target = event.target.closest?.(PRESSABLE);
    if (!target) return;
    if (event.pointerType === 'mouse') {
      // a mouse or trackpad press counts as a gesture, so audio can start
      // right here, even on the first click
      tick();
    } else if (ctx?.state === 'running') {
      play(ctx);
    } else {
      // a first touch can't start audio yet: the click that follows does
      return;
    }
    ticked = target;
  }

  function onClick(event) {
    const target = event.target.closest?.(PRESSABLE);
    if (!target) return;
    if (ticked !== target) tick();
    ticked = null;
    haptic();
  }

  // iOS safari only shows :active press states when the page listens for
  // touches
  const noop = () => {};

  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('touchstart', noop, { passive: true });
  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('touchstart', noop);
  };
}

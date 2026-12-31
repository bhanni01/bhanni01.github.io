import { useEffect, useState } from 'react';

// Small things that only show up when someone looks for them.

// ---------- the time in cambridge, live ----------

const cambridge = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
});

function cambridgeTime() {
  const parts = cambridge.formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
  return {
    hour: get('hour'),
    minute: get('minute'),
    period: get('dayPeriod').toLowerCase(),
  };
}

// "cambridge, ma · 9:41 pm", ticking over on the minute. the colon blinks
// once a second, like a clock on a nightstand (not with reduced motion).
export function LocalTime() {
  const [time, setTime] = useState(cambridgeTime);

  useEffect(() => {
    let interval = 0;
    // wait for the next whole minute, then update once a minute
    const first = setTimeout(
      () => {
        setTime(cambridgeTime());
        interval = setInterval(() => setTime(cambridgeTime()), 60000);
      },
      60000 - (Date.now() % 60000)
    );
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, []);

  return (
    <span className="local-time">
      cambridge, ma
      <span className="local-time-sep" aria-hidden="true">
        ·
      </span>
      <time>
        {time.hour}
        <span className="local-time-colon">:</span>
        {time.minute} {time.period}
      </time>
    </span>
  );
}

// ---------- the email copies itself ----------

// a click copies the address and says so for a moment. cmd- or ctrl-click,
// or a browser without clipboard access, still opens the mail app.
export function CopyEmail({ email }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const done = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(done);
  }, [copied]);

  function onClick(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    if (!navigator.clipboard?.writeText) return;
    event.preventDefault();
    navigator.clipboard.writeText(email).then(
      () => setCopied(true),
      () => {
        window.location.href = `mailto:${email}`;
      }
    );
  }

  return (
    <span className="copy-email">
      <a href={`mailto:${email}`} onClick={onClick}>
        {email}
      </a>
      <span
        className={copied ? 'copied is-shown' : 'copied'}
        aria-live="polite"
      >
        {copied ? 'copied' : ''}
      </span>
    </span>
  );
}

// ---------- a note for whoever opens the console ----------

export function consoleNote(email) {
  if (process.env.NODE_ENV !== 'production') return;
  const name = 'font: 400 26px "Instrument Serif", Georgia, serif;';
  const body =
    'font: 12px "Geist Mono", ui-monospace, monospace; color: #8f8e89; line-height: 1.7;';
  // eslint-disable-next-line no-console
  console.log(
    `%cnischal bhandari%c\n01101000 01101001\n\nyou opened the console, so you probably like seeing how things work.\nthis site's code: https://github.com/bhanni01/bhanni01.github.io\nsay hi: ${email}`,
    name,
    body
  );
}

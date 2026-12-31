// A small line drawing of a thangka-style mandala, used as a maker's mark in
// the footer: an outer ring, a dotted ring, a square palace with a stepped
// gate on each side, an inner ring and a center point. Original, drawn here.

// the corners of a square palace of half-size h with a stepped gate in the
// middle of each side, going round clockwise from the top left corner
function palacePoints(h) {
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

function MandalaSeal() {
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

export default MandalaSeal;

// Skeleton overlay, matching the tutorial video's overlay (pipeline/tutorialgen/render/overlay.py).
const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
const TIPS = new Set([4, 8, 12, 16, 20]);
const COLORS = { Right: '#d6e879', Left: '#5c96ff' };
const OUTLINE = '#292733';

/** Draw on a canvas laid over the mirrored preview: x is flipped here, so labels stay readable. */
export function drawHands(canvas, hands) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  const line = Math.max(2, w / 220);
  ctx.lineCap = 'round';
  for (const hand of hands) {
    const pts = hand.landmarks.map(([x, y]) => [(1 - x) * w, y * h]);
    for (const [color, width] of [[OUTLINE, line * 2.2], [COLORS[hand.handedness], line]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const [a, b] of CONNECTIONS) { ctx.moveTo(...pts[a]); ctx.lineTo(...pts[b]); }
      ctx.stroke();
    }
    pts.forEach(([x, y], i) => {
      ctx.beginPath();
      ctx.arc(x, y, line * (TIPS.has(i) ? 1.5 : 1.1), 0, Math.PI * 2);
      ctx.fillStyle = COLORS[hand.handedness];
      ctx.fill();
      ctx.lineWidth = line / 2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    });
    ctx.font = `700 ${Math.round(line * 6)}px 'Space Grotesk', system-ui, sans-serif`;
    const [wx, wy] = pts[0];
    ctx.lineWidth = line * 1.5;
    ctx.strokeText(hand.handedness, wx - line * 8, wy + line * 8);
    ctx.fillStyle = COLORS[hand.handedness];
    ctx.fillText(hand.handedness, wx - line * 8, wy + line * 8);
  }
}

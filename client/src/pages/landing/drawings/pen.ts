/** The one filled shape in a drawing. On a coloured band, set `--sketch-accent`. */
export const accentFill = 'var(--sketch-accent, var(--signal))';

/**
 * A circle drawn the way a pen draws one: the stroke runs a little past where
 * it began and does not quite meet it.
 */
export const penCircle = (cx: number, cy: number, r: number, startDeg = 205) => {
  const TURN = 368;
  const STEP = 8;
  const points: string[] = [];
  for (let travelled = 0; travelled <= TURN; travelled += STEP) {
    // The hand drifts outward by a few percent over the turn.
    const radius = r * (1 + 0.035 * (travelled / TURN));
    const rad = ((startDeg + travelled) * Math.PI) / 180;
    points.push(`${(cx + radius * Math.cos(rad)).toFixed(1)} ${(cy + radius * Math.sin(rad)).toFixed(1)}`);
  }
  return `M${points.join(' L')}`;
};

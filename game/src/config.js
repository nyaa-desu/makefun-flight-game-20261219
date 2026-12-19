// Lantern Skies — shared constants, palette and a tiny seeded RNG.
// Everything in the vale is deterministic from SEED, so screenshots and
// autotest runs see exactly the same world as a player does.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const SEED = 20261219;

// World extents in metres. x runs east, z runs north, y is up.
export const WORLD = {
  half: 3200,          // playable square is 2*half on a side
  seaLevel: 0,
  ceiling: 950,        // soft ceiling, metres
};

// Mothwing, Wren Halloway's little red-and-cream biplane.
export const PLANE = {
  minSpeed: 17,        // m/s, below this she stalls
  cruiseSpeed: 42,
  maxSpeed: 74,
  stallSpeed: 21,
  maxPitch: 0.62,      // radians
  maxRoll: 1.05,
  turnRate: 0.85,      // rad/s at full bank
  climbRate: 16,       // m/s vertical at full pitch and cruise
  fuelBurn: 0.55,      // units/s at full throttle (tank holds 100)
};

export const COLOURS = {
  ink: '#17202e',
  cream: '#f6ead2',
  planeRed: '#b33a2b',
  planeRedDark: '#8c2a1f',
  brass: '#d9a441',
  amber: '#ffb454',
  teal: '#57e6c9',
  hudBg: 'rgba(13, 20, 32, 0.72)',
  panelBg: '#1d2735',
  panelEdge: '#0d141f',
};

// Deterministic RNG (mulberry32) so the vale is identical every load.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Small helpers used across modules.
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
export const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// Display conversions for the HUD: the vale is metric inside, the
// instruments speak feet, knots and compass degrees like a real panel.
export const toFeet = (m) => Math.round(m * 3.28084);
export const toKnots = (ms) => Math.round(ms * 1.94384);
export const toHeadingDeg = (rad) => {
  // heading 0 = north (+z), growing clockwise seen from above
  let deg = Math.round((rad * 180) / Math.PI) % 360;
  if (deg < 0) deg += 360;
  return deg;
};

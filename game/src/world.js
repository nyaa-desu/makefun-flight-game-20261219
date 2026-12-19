// Aurel Vale — the world Wren flies the dawn post over.
// A river valley between pine ridges, patchwork farms on the floor,
// the village of Aurel with its lit windows, a grass-and-gravel strip,
// a windmill on Bramble Hill and a lighthouse where the river meets
// the sea. All of it is generated deterministically from the seed.

import { SEED, WORLD, clamp, lerp, makeRng } from './config.js';

// --- value noise -----------------------------------------------------------
function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + SEED;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise2(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sz);
}
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// The River Aurel wanders down the middle of the vale to the sea.
export function riverX(z) {
  return -180 + 340 * Math.sin(z / 950) + 120 * Math.sin(z / 410 + 1.7);
}

// Named places, also used by missions and the minimap.
export const PLACES = {
  village: { name: 'Aurel Village', x: 330, z: -330 },
  runway: { name: 'Aurel Strip', x: 760, z: -980, heading: 0, length: 760, width: 48 },
  lighthouse: { name: 'Gullspire Light', x: 1560, z: -1980 },
  windmill: { name: 'Bramble Hill Mill', x: -720, z: 560 },
  chapel: { name: 'St. Swithun Chapel', x: 90, z: 780 },
};

function flatten(h, x, z, cx, cz, radius, target) {
  const d = Math.hypot(x - cx, z - cz);
  if (d >= radius) return h;
  return lerp(target, h, smooth((d - radius * 0.45) / (radius * 0.55)));
}

export function heightAt(x, z) {
  // Valley floor with gentle undulation.
  let h = 16 + noise2(x, z, 620) * 26 + noise2(x, z, 210) * 7;
  // The river carves its bed.
  const rd = Math.abs(x - riverX(z));
  h = lerp(2.5, h, smooth((rd - 26) / 130));
  // West ridge (the pine wall) and north ridge (snow caps).
  const west = smooth((-x - 1250) / 1500);
  h += west * west * (300 + noise2(x, z, 480) * 190);
  const north = smooth((z - 1650) / 1350);
  h += north * north * (340 + noise2(x + 900, z, 520) * 210);
  // East hills, lower and rounder.
  const east = smooth((x - 1750) / 1400);
  h += east * east * (150 + noise2(x, z + 700, 560) * 110);
  // The sea takes the south-east corner; the river mouth opens into it.
  const coast = smooth((-z - 1750 + (x - 600) * 0.22) / 520);
  h = lerp(h, -14 - noise2(x, z, 300) * 8, coast);
  // Bramble Hill, home of the windmill.
  const bd = Math.hypot(x - PLACES.windmill.x, z - PLACES.windmill.z);
  h += 68 * Math.exp(-(bd * bd) / (2 * 330 * 330));
  // Gullspire headland so the lighthouse stands proud of the water.
  const gd = Math.hypot(x - PLACES.lighthouse.x, z - PLACES.lighthouse.z);
  h = lerp(h, 34, Math.exp(-(gd * gd) / (2 * 210 * 210)));
  // Worked-flat ground: village green, the strip, chapel yard.
  h = flatten(h, x, z, PLACES.village.x, PLACES.village.z, 430, 21);
  h = flatten(h, x, z, PLACES.chapel.x, PLACES.chapel.z, 200, 30);
  const rw = PLACES.runway;
  const along = Math.abs(z - rw.z), across = Math.abs(x - rw.x);
  const rwD = Math.max(along - rw.length / 2, across - rw.width / 2);
  h = lerp(19, h, smooth(rwD / 280));
  return h;
}

// --- ground colour ---------------------------------------------------------
const FIELD_PALETTE = [
  [106, 160, 74], [128, 176, 82], [86, 140, 66], [196, 172, 92],
  [214, 190, 110], [96, 150, 88], [150, 178, 96], [176, 160, 84],
];
function mixc(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// Colour of a terrain cell, before dawn light and distance haze.
export function groundColour(x, z, h) {
  if (h < 1.2) return [46, 104, 138];                       // sea / river deep
  if (h < 4.5) return [222, 204, 158];                      // sand and shingle
  const rd = Math.abs(x - riverX(z));
  if (rd < 30 && h < 9) return [58, 122, 152];               // river water
  // Patchwork farms on the valley floor, 260 m blocks with hedgerows.
  const bx = Math.floor(x / 260), bz = Math.floor(z / 260);
  const fx = ((x / 260) % 1 + 1) % 1, fz = ((z / 260) % 1 + 1) % 1;
  let col = FIELD_PALETTE[Math.floor(hash2(bx * 3 + 11, bz * 5 + 7) * FIELD_PALETTE.length) % FIELD_PALETTE.length];
  if (fx < 0.035 || fz < 0.035) col = mixc(col, [52, 96, 52], 0.65);   // hedgerow
  // Grass takes over with height, then pine-dark slopes, rock, snow.
  col = mixc(col, [92, 148, 78], smooth((h - 55) / 70));
  col = mixc(col, [46, 92, 62], smooth((h - 130) / 90));
  col = mixc(col, [116, 112, 108], smooth((h - 250) / 80));
  col = mixc(col, [240, 244, 248], smooth((h - 330) / 70));
  // Village lanes and the strip apron read as pale gravel.
  const vd = Math.hypot(x - PLACES.village.x, z - PLACES.village.z);
  if (vd < 300) col = mixc(col, [168, 156, 128], 0.35 * smooth((300 - vd) / 160));
  return col;
}

export function isRunway(x, z) {
  const rw = PLACES.runway;
  return Math.abs(x - rw.x) <= rw.width / 2 && Math.abs(z - rw.z) <= rw.length / 2;
}

// --- built things ----------------------------------------------------------
const rng = makeRng(SEED);

// Aurel village: cottages around the green, a bakery, the post office
// (where Wren's parcels are bound), and St. Swithun's chapel up-valley.
export const HOUSES = [];
{
  const v = PLACES.village;
  const roofs = ['#8c4a38', '#6e4a3a', '#7a5a44', '#5d6b74', '#93523c'];
  for (let i = 0; i < 46; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 60 + Math.pow(rng(), 0.7) * 300;
    const x = v.x + Math.cos(ang) * rad * 1.15;
    const z = v.z + Math.sin(ang) * rad * 0.85;
    if (Math.abs(x - riverX(z)) < 70) continue;
    HOUSES.push({
      x, z, y: heightAt(x, z),
      w: 16 + rng() * 14, d: 14 + rng() * 12, h: 9 + rng() * 7,
      rot: Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.3,
      roof: roofs[Math.floor(rng() * roofs.length)],
      wall: ['#e8dcc2', '#dfd0ae', '#e3d5c0', '#d8c8a8'][Math.floor(rng() * 4)],
      lit: 0.45 + rng() * 0.55,
    });
  }
  // The post office: bigger, cream, beside the green.
  HOUSES.push({ x: v.x + 40, z: v.z + 30, y: heightAt(v.x + 40, v.z + 30),
    w: 34, d: 24, h: 15, rot: 0, roof: '#7a3b2e', wall: '#f2e6c8', lit: 1, postOffice: true });
  // Chapel with a little spire, up the valley.
  const c = PLACES.chapel;
  HOUSES.push({ x: c.x, z: c.z, y: heightAt(c.x, c.z), w: 20, d: 34, h: 16,
    rot: 0.2, roof: '#5d6b74', wall: '#ddd6c4', lit: 0.9, chapel: true });
}

// Pine and oak scatter; kept off water, the strip and the village lanes.
export const TREES = [];
{
  let guard = 0;
  while (TREES.length < 900 && guard++ < 9000) {
    const x = (rng() * 2 - 1) * WORLD.half;
    const z = (rng() * 2 - 1) * WORLD.half;
    const h = heightAt(x, z);
    if (h < 7 || h > 240) continue;
    if (Math.abs(x - riverX(z)) < 46) continue;
    if (Math.hypot(x - PLACES.village.x, z - PLACES.village.z) < 330) continue;
    if (isRunway(x, z)) continue;
    const slope = Math.abs(heightAt(x + 24, z) - h) + Math.abs(heightAt(x, z + 24) - h);
    if (slope > 15) continue;
    TREES.push({ x, z, y: h, s: 0.75 + rng() * 0.9, pine: h > 80 || rng() < 0.45, tone: rng() });
  }
}

// Clouds drift slowly east; positions only, drawn as soft billboards.
export const CLOUDS = [];
for (let i = 0; i < 42; i++) {
  CLOUDS.push({
    x: (rng() * 2 - 1) * WORLD.half * 1.15,
    z: (rng() * 2 - 1) * WORLD.half * 1.15,
    y: 430 + rng() * 260,
    s: 130 + rng() * 260,
    drift: 2.2 + rng() * 2.4,
    puff: 3 + Math.floor(rng() * 3),
    seed: rng() * 100,
  });
}

// --- mission furniture -----------------------------------------------------
// Eight golden rings for the Ring Run, threaded over the vale's sights:
// river bend, chapel, windmill, village, lighthouse and home to the strip.
export const RINGS = [
  { x: -60,   z: 1150, y: 210, name: 'North Bend' },
  { x: 90,    z: 800,  y: 190, name: 'Chapel Gate' },
  { x: -720,  z: 600,  y: 240, name: 'Bramble Mill' },
  { x: -420,  z: 60,   y: 170, name: 'River Sluice' },
  { x: 330,   z: -300, y: 200, name: 'Village Green' },
  { x: 1050,  z: -1250, y: 230, name: 'Gullspire Reach' },
  { x: 1560,  z: -1900, y: 260, name: 'Lighthouse Turn' },
  { x: 760,   z: -560, y: 180, name: 'Strip Approach' },
].map((r) => ({ ...r, radius: 34 }));

// Three lit delivery pads for Valley Post.
export const PADS = [
  { x: PLACES.village.x + 120, z: PLACES.village.z - 90, name: 'Post Office Green' },
  { x: PLACES.chapel.x + 70,    z: PLACES.chapel.z - 60,  name: 'Chapel Yard' },
  { x: PLACES.lighthouse.x - 130, z: PLACES.lighthouse.z + 90, name: 'Gullspire Cottages' },
].map((p) => ({ ...p, y: heightAt(p.x, p.z), radius: 42 }));

// Where Mothwing starts each sortie: airborne over the south vale,
// heading north up the river with the sun coming up on her right.
export const SPAWN = { x: 420, z: -1750, y: 300, heading: -0.12, speed: 44 };

// Rendering Aurel Vale at dawn: a perspective-projected patchwork of
// terrain under a gradient sky, the village and its lit windows, pine
// ridges with snow, the river, the strip, rings and pads — and
// Mothwing herself, large in the lower frame, scarf streaming.
// Plain canvas 2D, painter's algorithm, no libraries.

import { VIEW_W, VIEW_H, clamp, lerp } from './config.js';
import {
  heightAt, groundColour, riverX, HOUSES, TREES, CLOUDS, RINGS, PADS, PLACES,
} from './world.js';

const FOCAL = 620;

// Camera basis from heading/pitch, with a gentle roll into the bank
// so the horizon leans the way a pilot's head would.
function makeCamera(p) {
  const camPitch = p.pitch * 0.55 - 0.045;
  const sh = Math.sin(p.heading), ch = Math.cos(p.heading);
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  const f = [sh * cp, sp, ch * cp];
  let r = [ch, 0, -sh];
  let u = [
    f[1] * r[2] - f[2] * r[1],
    f[2] * r[0] - f[0] * r[2],
    f[0] * r[1] - f[1] * r[0],
  ];
  const tilt = p.roll * 0.38;
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const r2 = [r[0] * ct + u[0] * st, r[1] * ct + u[1] * st, r[2] * ct + u[2] * st];
  const u2 = [u[0] * ct - r[0] * st, u[1] * ct - r[1] * st, u[2] * ct - r[2] * st];
  r = r2; u = u2;
  return {
    x: p.x - sh * 26, y: p.y + 8.5, z: p.z - ch * 26,
    f, r, u, heading: p.heading,
  };
}

function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
  if (cz < 2.5) return null;
  const cx = dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2];
  const cy = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2];
  return {
    x: VIEW_W / 2 + (cx / cz) * FOCAL,
    y: VIEW_H / 2 - (cy / cz) * FOCAL,
    depth: cz,
    scale: FOCAL / cz,
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// Dawn palette, shifting slowly toward morning as dayT goes 0 → 1.
function skyColours(dayT) {
  const mix = (a, b) => a.map((v, i) => Math.round(lerp(v, b[i], dayT)));
  return {
    zenith: mix([38, 52, 96], [74, 128, 190]),
    mid: mix([110, 96, 140], [140, 180, 220]),
    horizon: mix([250, 166, 96], [252, 214, 150]),
    haze: mix([238, 176, 128], [214, 226, 238]),
    sun: mix([255, 190, 110], [255, 232, 180]),
  };
}
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function drawSky(ctx, cam, dayT, t) {
  const sky = skyColours(dayT);
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.72);
  g.addColorStop(0, rgb(sky.zenith));
  g.addColorStop(0.55, rgb(sky.mid));
  g.addColorStop(1, rgb(sky.horizon));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Last stars, fading as the sun climbs.
  if (dayT < 0.55) {
    ctx.fillStyle = `rgba(255,250,235,${0.75 * (1 - dayT / 0.55)})`;
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 137.5) % VIEW_W + VIEW_W) % VIEW_W;
      const sy = ((i * 89.3) % (VIEW_H * 0.42));
      const tw = 0.6 + 0.4 * Math.sin(t * 2 + i * 1.7);
      ctx.globalAlpha = tw;
      ctx.fillRect(sx, sy, 1.8, 1.8);
    }
    ctx.globalAlpha = 1;
  }

  // The sun, low in the east, with a warm glow.
  const sunDir = { x: cam.x + 4000, y: 260 + dayT * 700, z: cam.z + 900 };
  const s = project(cam, sunDir.x, sunDir.y, sunDir.z);
  if (s) {
    const glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, 340);
    glow.addColorStop(0, rgb(sky.sun, 0.95));
    glow.addColorStop(0.18, rgb(sky.sun, 0.45));
    glow.addColorStop(1, rgb(sky.sun, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(s.x - 340, s.y - 340, 680, 680);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 30, 0, Math.PI * 2);
    ctx.fillStyle = rgb([255, 240, 205]);
    ctx.fill();
  }
  return sky;
}

// Terrain: a heading-aligned grid patch around the plane, drawn far to
// near, coloured by field/height and hazed with distance.
function drawTerrain(ctx, cam, sky) {
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const STEP = 58, LAT = 27, FWD = 42;
  // Vertex heights + projections, computed once per frame.
  const verts = [];
  for (let j = -2; j <= FWD; j++) {
    const row = [];
    for (let i = -LAT; i <= LAT; i++) {
      const lx = i * STEP, lz = j * STEP;
      const wx = cam.x + ch * lx + sh * lz;
      const wz = cam.z - sh * lx + ch * lz;
      const h = Math.max(heightAt(wx, wz), -2);
      row.push({ wx, wz, h, p: project(cam, wx, h, wz) });
    }
    verts.push(row);
  }
  for (let j = FWD - 1; j >= 0; j--) {
    const far = verts[j + 3], near = verts[j + 2];
    for (let i = 0; i < LAT * 2; i++) {
      const a = near[i], b = near[i + 1], c = far[i + 1], d = far[i];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      if (a.p.x < -160 && b.p.x < -160) continue;
      if (a.p.x > VIEW_W + 160 && b.p.x > VIEW_W + 160) continue;
      const cx = (a.wx + c.wx) / 2, cz = (a.wz + c.wz) / 2;
      const chH = (a.h + b.h + c.h + d.h) / 4;
      let col = groundColour(cx, cz, chH);
      // Slope shading: faces tilted toward the eastern sun catch light.
      const slopeE = (b.h + c.h - a.h - d.h) / (2 * STEP);
      const shade = clamp(1 + slopeE * 0.55, 0.72, 1.22);
      col = col.map((v) => clamp(v * shade, 0, 255));
      // Dawn haze swallows the far ridges.
      const depth = (a.p.depth + c.p.depth) / 2;
      const hazeT = clamp((depth - 700) / 2100, 0, 0.82);
      col = col.map((v, k) => lerp(v, sky.haze[k], hazeT));
      poly(ctx, [a.p, b.p, c.p, d.p], rgb(col.map(Math.round)));
    }
  }
}

// The river gets a dawn sparkle ribbon over its carved bed.
function drawRiver(ctx, cam, t) {
  const pts = [];
  for (let z = -3200; z <= 3200; z += 90) {
    const x = riverX(z);
    const h = Math.max(heightAt(x, z), 0.5);
    pts.push({ x, z, h });
  }
  for (let i = pts.length - 2; i >= 0; i--) {
    const a = pts[i], b = pts[i + 1];
    const w = 21;
    const quad = [
      project(cam, a.x - w, a.h + 0.6, a.z), project(cam, a.x + w, a.h + 0.6, a.z),
      project(cam, b.x + w, b.h + 0.6, b.z), project(cam, b.x - w, b.h + 0.6, b.z),
    ];
    if (quad.some((q) => !q)) continue;
    if (quad[0].depth > 2600) continue;
    if (Math.min(...quad.map((q) => q.depth)) < 70) continue;
    const glint = 0.5 + 0.5 * Math.sin(t * 1.6 + a.z * 0.02);
    poly(ctx, quad, `rgba(${86 + glint * 60},${150 + glint * 50},${190 + glint * 40},0.85)`);
  }
}

// --- things standing on the vale -------------------------------------------
function drawRunway(ctx, cam, t) {
  const rw = PLACES.runway;
  const y = 19.4, hw = rw.width / 2, hl = rw.length / 2;
  const corners = [
    project(cam, rw.x - hw, y, rw.z - hl), project(cam, rw.x + hw, y, rw.z - hl),
    project(cam, rw.x + hw, y, rw.z + hl), project(cam, rw.x - hw, y, rw.z + hl),
  ];
  if (corners.some((c) => !c)) return;
  poly(ctx, corners, '#4a4f57');
  // Threshold bars and centreline dashes.
  ctx.fillStyle = '#e9e4d2';
  for (let i = -2; i <= 2; i++) {
    const a = project(cam, rw.x + i * 8 - 2, y + 0.2, rw.z - hl + 14);
    const b = project(cam, rw.x + i * 8 + 2, y + 0.2, rw.z - hl + 14);
    const c = project(cam, rw.x + i * 8 + 2, y + 0.2, rw.z - hl + 52);
    const d = project(cam, rw.x + i * 8 - 2, y + 0.2, rw.z - hl + 52);
    if (a && b && c && d) poly(ctx, [a, b, c, d], '#e9e4d2');
  }
  for (let z = -hl + 90; z < hl - 60; z += 64) {
    const a = project(cam, rw.x - 1.4, y + 0.2, rw.z + z);
    const b = project(cam, rw.x + 1.4, y + 0.2, rw.z + z);
    const c = project(cam, rw.x + 1.4, y + 0.2, rw.z + z + 34);
    const d = project(cam, rw.x - 1.4, y + 0.2, rw.z + z + 34);
    if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(233,228,210,0.9)');
  }
  // Amber edge lights, still burning at dawn.
  for (let z = -hl; z <= hl; z += 76) {
    for (const side of [-1, 1]) {
      const p = project(cam, rw.x + side * (hw + 3), y + 1.2, rw.z + z);
      if (!p || p.depth > 2200) continue;
      const r = clamp(2.6 * p.scale, 1.2, 5);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
      glow.addColorStop(0, 'rgba(255,190,90,0.95)');
      glow.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Windsock by the threshold, streaming with the sea breeze.
  const base = project(cam, rw.x + hw + 26, y, rw.z - hl + 60);
  const top = project(cam, rw.x + hw + 26, y + 11, rw.z - hl + 60);
  if (base && top && base.depth < 1600) {
    ctx.strokeStyle = '#d8d2c2'; ctx.lineWidth = Math.max(1, base.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const flap = Math.sin(t * 5) * 0.12;
    const tip = project(cam, rw.x + hw + 26 + 13, y + 10 + flap * 6, rw.z - hl + 64);
    if (tip) {
      ctx.strokeStyle = '#e8763a'; ctx.lineWidth = Math.max(1.5, base.scale * 1.6);
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    }
  }
}

function drawHouse(ctx, cam, house, t) {
  const p = project(cam, house.x, house.y, house.z);
  if (!p || p.depth > 2400) return;
  const w = house.w * p.scale, h = house.h * p.scale;
  if (w < 2) return;
  // Walls.
  ctx.fillStyle = house.wall;
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  // Roof prism.
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h);
  ctx.lineTo(p.x, p.y - h - h * 0.55);
  ctx.lineTo(p.x + w * 0.62, p.y - h);
  ctx.closePath();
  ctx.fillStyle = house.roof;
  ctx.fill();
  if (house.chapel) {
    ctx.fillStyle = '#5d6b74';
    ctx.fillRect(p.x - w * 0.12, p.y - h * 2.1, w * 0.24, h * 1.2);
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.18, p.y - h * 2.1);
    ctx.lineTo(p.x, p.y - h * 2.9);
    ctx.lineTo(p.x + w * 0.18, p.y - h * 2.1);
    ctx.closePath(); ctx.fill();
  }
  // Lit windows — somebody is up, putting the kettle on.
  if (w > 9) {
    const cols = Math.max(1, Math.floor(house.w / 9));
    const rows = Math.max(1, Math.floor(house.h / 7));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const lit = ((i * 7 + j * 13 + Math.floor(house.x)) % 10) / 10 < house.lit;
        ctx.fillStyle = lit ? 'rgba(255,196,96,0.95)' : 'rgba(40,52,70,0.8)';
        const wx = p.x - w / 2 + (i + 0.5) * (w / cols);
        const wy = p.y - h + (j + 0.55) * (h / (rows + 0.4));
        ctx.fillRect(wx - w * 0.045, wy - h * 0.07, w * 0.09, h * 0.14);
      }
    }
  }
  if (house.postOffice && w > 26) {
    ctx.fillStyle = '#7a3b2e';
    ctx.font = `bold ${Math.max(8, w * 0.13)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('POST', p.x, p.y - h * 0.82);
  }
}

function drawTree(ctx, cam, tree) {
  const p = project(cam, tree.x, tree.y, tree.z);
  if (!p || p.depth > 1750) return;
  const s = tree.s * p.scale;
  if (s < 0.7) return;
  if (tree.pine) {
    ctx.fillStyle = tree.tone > 0.5 ? '#2e5d3e' : '#35684a';
    for (let tier = 0; tier < 3; tier++) {
      const tw = (7.5 - tier * 1.9) * s, ty = p.y - tier * 5.2 * s;
      ctx.beginPath();
      ctx.moveTo(p.x - tw / 2, ty);
      ctx.lineTo(p.x, ty - 8.5 * s);
      ctx.lineTo(p.x + tw / 2, ty);
      ctx.closePath(); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(p.x - 0.7 * s, p.y - 5 * s, 1.4 * s, 5 * s);
    ctx.fillStyle = tree.tone > 0.5 ? '#4d7d3c' : '#5d8a44';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 8.5 * s, 5.4 * s, 0, Math.PI * 2);
    ctx.arc(p.x - 3.6 * s, p.y - 6 * s, 3.8 * s, 0, Math.PI * 2);
    ctx.arc(p.x + 3.6 * s, p.y - 6 * s, 3.8 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLighthouse(ctx, cam, t) {
  const L = PLACES.lighthouse;
  const baseY = heightAt(L.x, L.z);
  const base = project(cam, L.x, baseY, L.z);
  const top = project(cam, L.x, baseY + 46, L.z);
  if (!base || !top || base.depth > 3200) return;
  const w = 11 * base.scale;
  // Rotating beam, sweeping the water.
  const beamAng = t * 0.45;
  const bx = L.x + Math.cos(beamAng) * 900, bz = L.z + Math.sin(beamAng) * 900;
  const beamEnd = project(cam, bx, baseY + 30, bz);
  if (beamEnd) {
    const g = ctx.createLinearGradient(top.x, top.y, beamEnd.x, beamEnd.y);
    g.addColorStop(0, 'rgba(255,236,170,0.5)');
    g.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(beamEnd.x, beamEnd.y - 26 * beamEnd.scale);
    ctx.lineTo(beamEnd.x, beamEnd.y + 26 * beamEnd.scale);
    ctx.closePath(); ctx.fill();
  }
  // Striped tower.
  for (let i = 0; i < 5; i++) {
    const y0 = lerp(base.y, top.y, i / 5), y1 = lerp(base.y, top.y, (i + 1) / 5);
    const w0 = w * (1 - i * 0.09), w1 = w * (1 - (i + 1) * 0.09);
    ctx.beginPath();
    ctx.moveTo(base.x - w0 / 2, y0); ctx.lineTo(base.x + w0 / 2, y0);
    ctx.lineTo(base.x + w1 / 2, y1); ctx.lineTo(base.x - w1 / 2, y1);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#f2ead8' : '#b33a2b';
    ctx.fill();
  }
  // Lamp room + glow.
  ctx.fillStyle = '#2c3542';
  ctx.fillRect(top.x - w * 0.34, top.y - w * 0.5, w * 0.68, w * 0.5);
  const glow = ctx.createRadialGradient(top.x, top.y - w * 0.25, 0, top.x, top.y - w * 0.25, w * 2.4);
  glow.addColorStop(0, 'rgba(255,240,180,0.95)');
  glow.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(top.x, top.y - w * 0.25, w * 2.4, 0, Math.PI * 2); ctx.fill();
}

function drawWindmill(ctx, cam, t) {
  const M = PLACES.windmill;
  const baseY = heightAt(M.x, M.z);
  const base = project(cam, M.x, baseY, M.z);
  const hub = project(cam, M.x, baseY + 34, M.z);
  if (!base || !hub || base.depth > 3000) return;
  const w = 15 * base.scale;
  ctx.beginPath();
  ctx.moveTo(base.x - w / 2, base.y);
  ctx.lineTo(base.x + w / 2, base.y);
  ctx.lineTo(hub.x + w * 0.28, hub.y + w * 0.2);
  ctx.lineTo(hub.x - w * 0.28, hub.y + w * 0.2);
  ctx.closePath();
  ctx.fillStyle = '#e6dbc2'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hub.x - w * 0.42, hub.y + w * 0.2);
  ctx.lineTo(hub.x, hub.y - w * 0.55);
  ctx.lineTo(hub.x + w * 0.42, hub.y + w * 0.2);
  ctx.closePath();
  ctx.fillStyle = '#7a5a44'; ctx.fill();
  // Four sails, turning in the morning breeze.
  const R = 26 * base.scale;
  ctx.strokeStyle = '#f0e6ce';
  ctx.lineWidth = Math.max(1.2, 2.2 * base.scale);
  for (let i = 0; i < 4; i++) {
    const a = t * 0.55 + (i * Math.PI) / 2 + 0.4;
    const ex = hub.x + Math.cos(a) * R, ey = hub.y + Math.sin(a) * R;
    ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex + Math.cos(a + 1.35) * R * 0.34, ey + Math.sin(a + 1.35) * R * 0.34);
    ctx.lineTo(hub.x + Math.cos(a) * R * 0.62 + Math.cos(a + 1.35) * R * 0.34,
               hub.y + Math.sin(a) * R * 0.62 + Math.sin(a + 1.35) * R * 0.34);
    ctx.closePath();
    ctx.fillStyle = 'rgba(246,234,210,0.85)'; ctx.fill();
  }
}

// Golden rings: billboard circles with a beacon on the next one.
function drawRing(ctx, cam, ring, state, t) {
  const p = project(cam, ring.x, ring.y, ring.z);
  if (!p || p.depth > 3400) return;
  const r = ring.radius * p.scale;
  if (state === 'next') {
    // Light pillar so Wren can pick it out of the dawn.
    const foot = project(cam, ring.x, Math.max(heightAt(ring.x, ring.z), 0), ring.z);
    if (foot) {
      const g = ctx.createLinearGradient(0, p.y, 0, foot.y);
      g.addColorStop(0, 'rgba(255,205,90,0.4)');
      g.addColorStop(1, 'rgba(255,205,90,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - Math.max(2, r * 0.16), p.y, Math.max(4, r * 0.32), foot.y - p.y);
    }
  }
  const pulse = state === 'next' ? 1 + Math.sin(t * 4) * 0.05 : 1;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = state === 'done' ? 'rgba(120,220,170,0.35)'
    : state === 'next' ? '#ffd35c' : 'rgba(255,211,92,0.55)';
  ctx.lineWidth = clamp(r * 0.13, 2, 16);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = state === 'next' ? 'rgba(255,246,210,0.95)' : 'rgba(255,246,210,0.4)';
  ctx.lineWidth = clamp(r * 0.045, 1, 5);
  ctx.stroke();
  // Sparkles around the rim of the next ring.
  if (state === 'next') {
    ctx.fillStyle = 'rgba(255,240,190,0.95)';
    for (let i = 0; i < 8; i++) {
      const a = t * 1.8 + (i * Math.PI) / 4;
      const sx = p.x + Math.cos(a) * r * pulse, sy = p.y + Math.sin(a) * r * pulse;
      const s = clamp(r * 0.07, 1.5, 6) * (0.7 + 0.3 * Math.sin(t * 6 + i * 2));
      ctx.beginPath();
      ctx.moveTo(sx, sy - s); ctx.lineTo(sx + s * 0.35, sy); ctx.lineTo(sx, sy + s); ctx.lineTo(sx - s * 0.35, sy);
      ctx.closePath(); ctx.fill();
    }
  }
}

// Delivery pads: a glowing disc, corner lanterns and a beacon.
function drawPad(ctx, cam, pad, done, t) {
  const pts = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const x = pad.x + Math.cos(a) * pad.radius, z = pad.z + Math.sin(a) * pad.radius;
    pts.push(project(cam, x, heightAt(x, z) + 0.8, z));
  }
  if (pts.some((q) => !q)) return;
  const centre = project(cam, pad.x, pad.y + 1, pad.z);
  if (!centre || centre.depth > 3000) return;
  poly(ctx, pts, done ? 'rgba(110,220,165,0.4)' : 'rgba(255,180,84,0.38)');
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.closePath();
  ctx.strokeStyle = done ? '#7fe6b0' : '#ffb454';
  ctx.lineWidth = clamp(centre.scale * 1.6, 1.5, 5);
  ctx.stroke();
  if (!done) {
    const top = project(cam, pad.x, pad.y + 130, pad.z);
    if (top) {
      const g = ctx.createLinearGradient(0, top.y, 0, centre.y);
      g.addColorStop(0, 'rgba(255,180,84,0)');
      g.addColorStop(1, 'rgba(255,180,84,0.45)');
      ctx.fillStyle = g;
      const w = clamp(centre.scale * 7, 3, 26);
      ctx.fillRect(centre.x - w / 2, top.y, w, centre.y - top.y);
    }
  }
  // Corner lanterns.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const x = pad.x + Math.cos(a) * pad.radius, z = pad.z + Math.sin(a) * pad.radius;
    const p = project(cam, x, heightAt(x, z) + 3, z);
    if (!p) continue;
    const r = clamp(2.2 * p.scale, 1.2, 5) * (1 + Math.sin(t * 3 + i) * 0.15);
    ctx.fillStyle = done ? '#a9f2c6' : '#ffd28a';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCloud(ctx, cam, cloud, t, dayT) {
  const x = cloud.x + ((t * cloud.drift) % 700);
  const p = project(cam, x, cloud.y, cloud.z);
  if (!p || p.depth > 4200) return;
  const s = cloud.s * p.scale;
  if (s < 6) return;
  const warm = 1 - dayT * 0.5;
  for (let i = 0; i < cloud.puff; i++) {
    const off = (i - (cloud.puff - 1) / 2) * s * 0.42;
    const wob = Math.sin(cloud.seed + i * 2.3) * s * 0.08;
    const r = s * (0.34 - Math.abs(i - (cloud.puff - 1) / 2) * 0.05);
    const g = ctx.createRadialGradient(p.x + off, p.y + wob - r * 0.3, r * 0.1, p.x + off, p.y + wob, r);
    g.addColorStop(0, `rgba(255,${Math.round(238 - warm * 30)},${Math.round(228 - warm * 55)},0.88)`);
    g.addColorStop(1, 'rgba(255,225,205,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p.x + off, p.y + wob, r * 1.5, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Dawn chorus: little flocks crossing the vale.
function drawBirds(ctx, cam, t) {
  for (let flock = 0; flock < 3; flock++) {
    const fx = Math.sin(t * 0.045 + flock * 2.2) * 1900;
    const fz = Math.cos(t * 0.038 + flock * 1.6) * 1700;
    const fy = 330 + flock * 70 + Math.sin(t * 0.5 + flock) * 14;
    for (let i = 0; i < 7; i++) {
      const bx = fx + (i % 4) * 26 - 40, bz = fz + Math.floor(i / 4) * 30;
      const p = project(cam, bx, fy + Math.sin(t * 3 + i) * 3, bz);
      if (!p || p.depth > 2600) continue;
      const s = clamp(3.4 * p.scale, 1.6, 9);
      const flap = Math.sin(t * 9 + i * 1.3) * s * 0.55;
      ctx.strokeStyle = 'rgba(38,44,60,0.85)';
      ctx.lineWidth = Math.max(1, s * 0.16);
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y + flap);
      ctx.quadraticCurveTo(p.x - s * 0.3, p.y - s * 0.35, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.3, p.y - s * 0.35, p.x + s, p.y + flap);
      ctx.stroke();
    }
  }
}

function drawParcel(ctx, cam, parcel) {
  const p = project(cam, parcel.x, parcel.y, parcel.z);
  if (!p || p.depth > 2400) return;
  const s = clamp(4.2 * p.scale, 2, 26);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(parcel.landed ? 0.2 : Math.sin(parcel.spin) * 0.5);
  // Little parachute canopy while it falls.
  if (!parcel.landed) {
    ctx.beginPath();
    ctx.arc(0, -s * 1.15, s * 1.25, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = '#e8763a'; ctx.fill();
    ctx.strokeStyle = 'rgba(60,44,30,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-s * 1.25, -s * 1.15); ctx.lineTo(0, -s * 0.2);
    ctx.moveTo(s * 1.25, -s * 1.15); ctx.lineTo(0, -s * 0.2);
    ctx.stroke();
  }
  ctx.fillStyle = '#c9a35f';
  ctx.fillRect(-s / 2, -s / 2, s, s * 0.8);
  ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = Math.max(1, s * 0.08);
  ctx.strokeRect(-s / 2, -s / 2, s, s * 0.8);
  ctx.beginPath();
  ctx.moveTo(0, -s / 2); ctx.lineTo(0, s * 0.3);
  ctx.moveTo(-s / 2, -s * 0.1); ctx.lineTo(s / 2, -s * 0.1);
  ctx.stroke();
  ctx.restore();
}

// Particles: prop wash, dust, ring sparkle. Owned by main, drawn here.
export function drawParticles(ctx, cam, particles) {
  for (const pt of particles) {
    const p = project(cam, pt.x, pt.y, pt.z);
    if (!p) continue;
    const r = clamp(pt.size * p.scale, 0.8, 30);
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1) * pt.alpha;
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- Mothwing herself -------------------------------------------------------
// Chase view from behind and above: cream wings with red tips and
// roundels, red fuselage, spinning prop, Wren's scarf streaming.
function wingShape(ctx, span, y, chord, dihedral) {
  ctx.beginPath();
  ctx.moveTo(-span, y - dihedral);
  ctx.quadraticCurveTo(-span * 0.55, y - chord * 0.62, 0, y - chord * 0.55);
  ctx.quadraticCurveTo(span * 0.55, y - chord * 0.62, span, y - dihedral);
  ctx.quadraticCurveTo(span * 1.01, y + chord * 0.1, span * 0.97, y + chord * 0.42);
  ctx.quadraticCurveTo(0, y + chord * 0.62, -span * 0.97, y + chord * 0.42);
  ctx.quadraticCurveTo(-span * 1.01, y + chord * 0.1, -span, y - dihedral);
  ctx.closePath();
}

function drawWing(ctx, span, y, chord, dihedral, label) {
  const g = ctx.createLinearGradient(0, y - chord, 0, y + chord);
  g.addColorStop(0, '#f8eeda');
  g.addColorStop(0.55, '#efdfba');
  g.addColorStop(1, '#dcc491');
  wingShape(ctx, span, y, chord, dihedral);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(122,90,52,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Red tips.
  for (const side of [-1, 1]) {
    ctx.save();
    wingShape(ctx, span, y, chord, dihedral);
    ctx.clip();
    ctx.fillStyle = '#b33a2b';
    ctx.fillRect(side > 0 ? span * 0.8 : -span, y - chord, span * 0.2, chord * 2);
    // Rib stitching.
    ctx.strokeStyle = 'rgba(150,118,70,0.35)'; ctx.lineWidth = 1;
    for (let i = 1; i < 12; i++) {
      const x = side * (i / 12) * span;
      ctx.beginPath();
      ctx.moveTo(x, y - chord * 0.55 - dihedral * (i / 12));
      ctx.lineTo(x, y + chord * 0.5);
      ctx.stroke();
    }
    ctx.restore();
    // Roundel.
    const rx = side * span * 0.62, ry = y - dihedral * 0.62;
    ctx.beginPath(); ctx.arc(rx, ry, chord * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#33506e'; ctx.fill();
    ctx.beginPath(); ctx.arc(rx, ry, chord * 0.21, 0, Math.PI * 2);
    ctx.fillStyle = '#f2ead8'; ctx.fill();
    ctx.beginPath(); ctx.arc(rx, ry, chord * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#b33a2b'; ctx.fill();
  }
  if (label) {
    ctx.fillStyle = 'rgba(122,58,44,0.85)';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, y + 5);
  }
}

export function drawPlane(ctx, p, t) {
  const cx = VIEW_W / 2 + p.roll * 40;
  const cy = VIEW_H * 0.635 - p.pitch * 52 + Math.sin(t * 7.3) * 1.6;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.roll * 0.82);
  const squash = 1 - Math.abs(p.pitch) * 0.12;
  ctx.scale(1, squash);

  // Propeller blur disc at the nose, far end of the fuselage.
  const propY = -128;
  ctx.beginPath();
  ctx.ellipse(0, propY, 96, 21, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(70,58,48,0.28)'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,72,54,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const a = p.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(0, propY);
    ctx.lineTo(Math.cos(a) * 94, propY + Math.sin(a) * 20);
    ctx.strokeStyle = 'rgba(84,62,40,0.75)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.lineCap = 'butt';

  // Lower wing, then tailplane.
  drawWing(ctx, 198, 22, 34, 12, null);
  drawWing(ctx, 96, 122, 24, 4, null);

  // Fuselage: red teardrop from cowl to tail.
  const fg = ctx.createLinearGradient(-34, 0, 34, 0);
  fg.addColorStop(0, '#8c2a1f'); fg.addColorStop(0.5, '#c4452f'); fg.addColorStop(1, '#8c2a1f');
  ctx.beginPath();
  ctx.moveTo(-27, -122);
  ctx.quadraticCurveTo(-36, -60, -30, -6);
  ctx.quadraticCurveTo(-24, 62, -9, 126);
  ctx.lineTo(9, 126);
  ctx.quadraticCurveTo(24, 62, 30, -6);
  ctx.quadraticCurveTo(36, -60, 27, -122);
  ctx.quadraticCurveTo(0, -134, -27, -122);
  ctx.closePath();
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(80,26,18,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Cream cheatline and engine cowl band.
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(-29, -96, 58, 9);
  ctx.beginPath();
  ctx.ellipse(0, propY + 4, 15, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#d9a441'; ctx.fill();

  // Fin and rudder, striped.
  ctx.beginPath();
  ctx.moveTo(-4, 74);
  ctx.quadraticCurveTo(-3, 116, -7, 134);
  ctx.lineTo(7, 134);
  ctx.quadraticCurveTo(3, 112, 4, 74);
  ctx.quadraticCurveTo(0, 66, -4, 74);
  ctx.closePath();
  ctx.fillStyle = '#b33a2b'; ctx.fill();
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(-6, 104, 12, 7);
  ctx.fillRect(-6.5, 120, 13, 7);

  // Landing gear: legs, axle, spatted wheels.
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 18, 34); ctx.lineTo(side * 54, 84); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 8, 58); ctx.lineTo(side * 54, 84); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(-54, 84); ctx.lineTo(54, 84);
  ctx.lineWidth = 4; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 58, 88, 13, 19, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2c2c30'; ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 58, 88, 6, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#d9c9a0'; ctx.fill();
  }

  // Interplane struts and rigging wires.
  ctx.strokeStyle = '#6e4a30'; ctx.lineWidth = 4.5;
  for (const side of [-1, 1]) {
    for (const sx of [86, 152]) {
      ctx.beginPath();
      ctx.moveTo(side * sx, 16); ctx.lineTo(side * (sx + 8), -66); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(40,36,32,0.4)'; ctx.lineWidth = 1;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 86, 16); ctx.lineTo(side * 160, -66);
    ctx.moveTo(side * 152, 16); ctx.lineTo(side * 94, -66);
    ctx.stroke();
  }

  // Upper wing, carrying her name.
  drawWing(ctx, 218, -72, 38, 14, 'M O T H W I N G');

  // Wren: leather helmet, goggles pushed up, scarf streaming aft.
  const scarfWave = Math.sin(t * 9) * 7;
  ctx.beginPath();
  ctx.moveTo(4, -34);
  ctx.quadraticCurveTo(20 + scarfWave, -6, 14 + scarfWave * 1.6, 30);
  ctx.quadraticCurveTo(8 + scarfWave, 34, 2, 8);
  ctx.quadraticCurveTo(-2, -16, -3, -32);
  ctx.closePath();
  ctx.fillStyle = '#e8b23a'; ctx.fill();
  ctx.strokeStyle = 'rgba(150,104,20,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -40, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#7a5230'; ctx.fill();               // helmet
  ctx.beginPath(); ctx.arc(0, -34, 12.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.fillStyle = '#e8b48c'; ctx.fill();               // face, chin up
  ctx.fillStyle = '#3a2c1e';
  ctx.fillRect(-15, -50, 30, 6);                       // goggle strap
  ctx.beginPath(); ctx.arc(-7, -47, 5.5, 0, Math.PI * 2); ctx.arc(7, -47, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#9fd4e0'; ctx.fill();
  ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(-7, -47, 5.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(7, -47, 5.5, 0, Math.PI * 2); ctx.stroke();
  // Cockpit rim.
  ctx.beginPath();
  ctx.ellipse(0, -26, 21, 9, 0, 0, Math.PI);
  ctx.strokeStyle = '#5d3a24'; ctx.lineWidth = 4; ctx.stroke();

  ctx.restore();
}

// The whole scene, back to front.
export function renderScene(ctx, state) {
  const { plane: p, mission: m, t, dayT, particles } = state;
  const cam = makeCamera(p);
  const sky = drawSky(ctx, cam, dayT, t);
  drawTerrain(ctx, cam, sky);
  drawRiver(ctx, cam, t);
  drawRunway(ctx, cam, t);

  // Everything standing up gets depth-sorted together.
  const items = [];
  const add = (x, z, draw) => {
    const dx = x - cam.x, dz = z - cam.z;
    const depth = dx * cam.f[0] + dz * cam.f[2];
    if (depth > 4) items.push({ depth, draw });
  };
  for (const tree of TREES) {
    if (Math.abs(tree.x - p.x) > 1800 || Math.abs(tree.z - p.z) > 1800) continue;
    add(tree.x, tree.z, () => drawTree(ctx, cam, tree));
  }
  for (const house of HOUSES) add(house.x, house.z, () => drawHouse(ctx, cam, house, t));
  add(PLACES.lighthouse.x, PLACES.lighthouse.z, () => drawLighthouse(ctx, cam, t));
  add(PLACES.windmill.x, PLACES.windmill.z, () => drawWindmill(ctx, cam, t));
  if (m.id === 'rings' || m.id === 'free') {
    RINGS.forEach((ring, i) => {
      const st = m.id === 'free' ? 'later' : i < m.ringIndex ? 'done' : i === m.ringIndex ? 'next' : 'later';
      add(ring.x, ring.z, () => drawRing(ctx, cam, ring, st, t));
    });
  }
  if (m.id === 'post' || m.id === 'free') {
    PADS.forEach((pad, i) => add(pad.x, pad.z, () => drawPad(ctx, cam, pad, !!m.padsHit[i], t)));
  }
  for (const parcel of m.parcels) add(parcel.x, parcel.z, () => drawParcel(ctx, cam, parcel));
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();

  drawBirds(ctx, cam, t);
  // Clouds last among the world, soft over everything distant.
  const clouds = CLOUDS
    .map((c) => ({ c, d: Math.hypot(c.x - cam.x, c.z - cam.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { c } of clouds) drawCloud(ctx, cam, c, t, dayT);

  drawParticles(ctx, cam, particles);
  drawPlane(ctx, p, t);
  return cam;
}

// Where a world point lands on screen — for HUD arrows and markers.
export function screenPoint(state, x, y, z) {
  return project(makeCamera(state.plane), x, y, z);
}

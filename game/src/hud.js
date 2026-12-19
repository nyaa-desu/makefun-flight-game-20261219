// Instruments and overlays: the lit panel along the bottom (artificial
// horizon, airspeed, altimeter, compass card, throttle and fuel),
// the HUD strip up top, a minimap of the vale, objective arrows,
// banners, and the menu / round-complete screens.

import {
  VIEW_W, VIEW_H, COLOURS, clamp, toFeet, toKnots, toHeadingDeg, wrapAngle,
} from './config.js';
import { RINGS, PADS, PLACES, riverX } from './world.js';
import { objective, MISSIONS } from './missions.js';
import { bearingTo, distanceTo } from './flight.js';
import { screenPoint } from './render.js';

const PANEL_H = 118;
export const PANEL_TOP = VIEW_H - PANEL_H;

function panelBox(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = COLOURS.hudBg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,84,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function gaugeFace(ctx, cx, cy, r, label) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#141e2c'; ctx.fill();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,180,84,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(246,234,210,0.75)';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r - 9);
}

function needle(ctx, cx, cy, r, angle, colour = '#ffb454') {
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(angle) * r * 0.82, cy + Math.sin(angle) * r * 0.82);
  ctx.strokeStyle = colour; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#d9a441'; ctx.fill();
}

function drawInstruments(ctx, p) {
  const y0 = PANEL_TOP;
  const g = ctx.createLinearGradient(0, y0, 0, VIEW_H);
  g.addColorStop(0, '#26334a'); g.addColorStop(0.12, '#1d2735'); g.addColorStop(1, '#131c29');
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, VIEW_W, PANEL_H);
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(0, y0, VIEW_W, 2.5);
  // Rivets along the panel edge.
  ctx.fillStyle = 'rgba(217,164,65,0.7)';
  for (let x = 18; x < VIEW_W; x += 46) {
    ctx.beginPath(); ctx.arc(x, y0 + 9, 2.2, 0, Math.PI * 2); ctx.fill();
  }

  const cy = y0 + PANEL_H / 2 + 6;
  const R = 44;

  // Airspeed, knots.
  let cx = 92;
  gaugeFace(ctx, cx, cy, R, 'KNOTS');
  const kt = toKnots(p.speed);
  for (let v = 0; v <= 160; v += 20) {
    const a = Math.PI * 0.75 + (v / 160) * Math.PI * 1.5;
    const x1 = cx + Math.cos(a) * (R - 9), y1 = cy + Math.sin(a) * (R - 9);
    const x2 = cx + Math.cos(a) * (R - 15), y2 = cy + Math.sin(a) * (R - 15);
    ctx.strokeStyle = v < 45 ? '#e05a4a' : '#f6ead2'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (v % 40 === 0) {
      ctx.fillStyle = '#f6ead2'; ctx.font = 'bold 10px Verdana, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(v), cx + Math.cos(a) * (R - 24), cy + Math.sin(a) * (R - 24) + 3);
    }
  }
  needle(ctx, cx, cy, R, Math.PI * 0.75 + (clamp(kt, 0, 160) / 160) * Math.PI * 1.5);

  // Artificial horizon.
  cx = 218;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-p.roll);
  const pitchPx = clamp(p.pitch, -0.6, 0.6) * 64;
  ctx.fillStyle = '#4a7fb5'; ctx.fillRect(-R - 8, -R - 8 + pitchPx, (R + 8) * 2, R + 8);
  ctx.fillStyle = '#7a5a38'; ctx.fillRect(-R - 8, pitchPx, (R + 8) * 2, R + 8);
  ctx.fillStyle = '#f6ead2'; ctx.fillRect(-R - 8, pitchPx - 1, (R + 8) * 2, 2);
  ctx.strokeStyle = 'rgba(246,234,210,0.8)'; ctx.lineWidth = 1.6;
  for (const d of [-24, -12, 12, 24]) {
    ctx.beginPath();
    ctx.moveTo(-16, pitchPx + d); ctx.lineTo(16, pitchPx + d);
    ctx.stroke();
  }
  ctx.restore();
  gaugeFace(ctx, cx, cy, R, '');
  ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 9, cy); ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + 9, cy); ctx.lineTo(cx + 26, cy);
  ctx.stroke();
  ctx.fillStyle = 'rgba(246,234,210,0.75)';
  ctx.font = 'bold 9px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('HORIZON', cx, cy + R - 9);

  // Altimeter, feet (long needle hundreds, short thousands).
  cx = 344;
  gaugeFace(ctx, cx, cy, R, 'FEET');
  const ft = toFeet(Math.max(0, p.y));
  for (let v = 0; v < 10; v++) {
    const a = -Math.PI / 2 + (v / 10) * Math.PI * 2;
    ctx.fillStyle = '#f6ead2'; ctx.font = 'bold 11px Verdana, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(v), cx + Math.cos(a) * (R - 15), cy + Math.sin(a) * (R - 15) + 4);
  }
  needle(ctx, cx, cy, R * 0.62, -Math.PI / 2 + ((ft / 1000) % 10) / 10 * Math.PI * 2, '#57e6c9');
  needle(ctx, cx, cy, R, -Math.PI / 2 + ((ft % 1000) / 1000) * Math.PI * 2);

  // Compass card.
  cx = 470;
  gaugeFace(ctx, cx, cy, R, 'COMPASS');
  const hdg = toHeadingDeg(p.heading);
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  points.forEach((label, i) => {
    const a = -Math.PI / 2 + (i / 8) * Math.PI * 2 - (hdg * Math.PI) / 180;
    ctx.fillStyle = label === 'N' ? '#e05a4a' : '#f6ead2';
    ctx.font = `bold ${label.length === 1 ? 14 : 10}px Verdana, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, cx + Math.cos(a) * (R - 16), cy + Math.sin(a) * (R - 16) + 4);
  });
  ctx.beginPath();
  ctx.moveTo(cx, cy - R + 5); ctx.lineTo(cx - 6, cy - R + 16); ctx.lineTo(cx + 6, cy - R + 16);
  ctx.closePath(); ctx.fillStyle = '#ffb454'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#141e2c'; ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#ffb454';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.fillText(`${String(hdg).padStart(3, '0')}°`, cx, cy + 4);

  // Centre placard.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d9a441';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('MOTHWING', VIEW_W / 2 + 40, cy - 16);
  ctx.fillStyle = 'rgba(246,234,210,0.7)';
  ctx.font = '11px Georgia, serif';
  ctx.fillText('Aurel Vale Dawn Post · est. 1927', VIEW_W / 2 + 40, cy + 3);
  ctx.fillText('W. Halloway, pilot', VIEW_W / 2 + 40, cy + 20);

  // Throttle, fuel and hull bars on the right.
  const bars = [
    ['THROTTLE', p.throttle, '#57e6c9'],
    ['FUEL', p.fuel / 100, p.fuel < 20 ? '#e05a4a' : '#ffb454'],
    ['HULL', p.hull / 100, p.hull < 35 ? '#e05a4a' : '#8fd47a'],
  ];
  bars.forEach(([label, frac, colour], i) => {
    const bx = 880, bw = 300, by = y0 + 30 + i * 30;
    ctx.fillStyle = 'rgba(246,234,210,0.85)';
    ctx.font = 'bold 11px Verdana, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(label, bx - 12, by + 11);
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 14, 7);
    ctx.fillStyle = '#0f1622'; ctx.fill();
    ctx.strokeStyle = 'rgba(217,164,65,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    if (frac > 0.01) {
      ctx.beginPath(); ctx.roundRect(bx + 2, by + 2, (bw - 4) * clamp(frac, 0, 1), 10, 5);
      ctx.fillStyle = colour; ctx.fill();
    }
    ctx.fillStyle = '#f6ead2'; ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(frac * 100)}%`, bx + bw + 10, by + 11);
  });
}

function drawTopHud(ctx, state) {
  const { plane: p, mission: m } = state;
  panelBox(ctx, 16, 14, 398, 64);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb454';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText(objective(m), 32, 40);
  ctx.fillStyle = 'rgba(246,234,210,0.9)';
  ctx.font = '13px Verdana, sans-serif';
  const mm = String(Math.floor(m.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(m.time % 60)).padStart(2, '0');
  ctx.fillText(`SCORE ${m.score}    TIME ${mm}:${ss}` +
    (state.best[m.id] ? `    BEST ${state.best[m.id]}` : ''), 32, 64);

  // ALT / SPD / HDG readout, centre top.
  panelBox(ctx, VIEW_W / 2 - 205, 14, 410, 64);
  const cells = [
    ['ALT', `${toFeet(Math.max(0, p.y))} ft`],
    ['SPD', `${toKnots(p.speed)} kt`],
    ['HDG', `${String(toHeadingDeg(p.heading)).padStart(3, '0')}°`],
    ['V/S', `${p.vy >= 0 ? '+' : ''}${Math.round(p.vy * 196.85)} fpm`],
  ];
  cells.forEach(([label, value], i) => {
    const x = VIEW_W / 2 - 205 + 22 + i * 100;
    ctx.fillStyle = 'rgba(87,230,201,0.85)';
    ctx.font = 'bold 11px Verdana, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, x, 38);
    ctx.fillStyle = '#f6ead2';
    ctx.font = 'bold 19px Verdana, sans-serif';
    ctx.fillText(value, x, 64);
  });
}

// Minimap of the vale: river, village, strip, rings, pads, Mothwing.
function drawMinimap(ctx, state) {
  const { plane: p, mission: m } = state;
  const size = 196, x0 = VIEW_W - size - 16, y0 = 14;
  panelBox(ctx, x0, y0, size, size, 12);
  const scale = (size - 18) / 6800;
  const mx = (x) => x0 + size / 2 + x * scale;
  const my = (z) => y0 + size / 2 - z * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0 + 3, y0 + 3, size - 6, size - 6, 10); ctx.clip();
  ctx.fillStyle = 'rgba(38,58,44,0.9)';
  ctx.fillRect(x0, y0, size, size);
  // Sea corner.
  ctx.fillStyle = 'rgba(46,104,138,0.9)';
  ctx.beginPath();
  ctx.moveTo(mx(200), my(-3400)); ctx.lineTo(mx(3400), my(-3400));
  ctx.lineTo(mx(3400), my(-900)); ctx.lineTo(mx(1500), my(-1750));
  ctx.closePath(); ctx.fill();
  // River.
  ctx.strokeStyle = 'rgba(110,180,220,0.95)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let z = -3200; z <= 3200; z += 160) {
    const px = mx(riverX(z)), py = my(z);
    if (z === -3200) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // Places.
  const dot = (x, z, colour, r = 3.4) => {
    ctx.beginPath(); ctx.arc(mx(x), my(z), r, 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.fill();
  };
  dot(PLACES.village.x, PLACES.village.z, '#ffd28a', 4.4);
  dot(PLACES.lighthouse.x, PLACES.lighthouse.z, '#f2ead8', 3.6);
  dot(PLACES.windmill.x, PLACES.windmill.z, '#e8b23a', 3.6);
  ctx.strokeStyle = '#e9e4d2'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(mx(PLACES.runway.x), my(PLACES.runway.z - PLACES.runway.length / 2));
  ctx.lineTo(mx(PLACES.runway.x), my(PLACES.runway.z + PLACES.runway.length / 2));
  ctx.stroke();
  if (m.id === 'rings' || m.id === 'free') {
    RINGS.forEach((ring, i) => {
      const done = m.id === 'rings' && i < m.ringIndex;
      const next = m.id === 'rings' && i === m.ringIndex;
      dot(ring.x, ring.z, done ? '#7fe6b0' : '#ffd35c', next ? 5 : 3.4);
      if (next) {
        ctx.beginPath(); ctx.arc(mx(ring.x), my(ring.z), 8.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffd35c'; ctx.lineWidth = 1.6; ctx.stroke();
      }
    });
  }
  if (m.id === 'post' || m.id === 'free') {
    PADS.forEach((pad, i) => dot(pad.x, pad.z, m.padsHit[i] ? '#7fe6b0' : '#ffb454', 4.2));
  }
  // Mothwing, a little red arrow.
  ctx.save();
  ctx.translate(mx(p.x), my(p.z));
  ctx.rotate(p.heading);
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath();
  ctx.fillStyle = '#e05a4a'; ctx.fill();
  ctx.strokeStyle = '#f6ead2'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = 'rgba(246,234,210,0.85)';
  ctx.font = 'bold 10px Verdana, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('AUREL VALE', x0 + 10, y0 + 17);
  ctx.fillStyle = '#e05a4a'; ctx.textAlign = 'right';
  ctx.fillText('N', x0 + size - 12, y0 + 17);
}

// Arrow + distance to the current objective, when it is off-centre.
function drawObjectiveMarker(ctx, state) {
  const { plane: p, mission: m, t } = state;
  let target = null;
  if (m.id === 'rings' && RINGS[m.ringIndex]) {
    const r = RINGS[m.ringIndex];
    target = { x: r.x, y: r.y, z: r.z, label: r.name };
  } else if (m.id === 'post') {
    const i = m.padsHit.findIndex((h) => !h);
    if (i >= 0) target = { x: PADS[i].x, y: PADS[i].y + 6, z: PADS[i].z, label: PADS[i].name };
  } else if (m.id === 'landing') {
    target = { x: PLACES.runway.x, y: 24, z: PLACES.runway.z - 300, label: 'Aurel Strip' };
  }
  if (!target) return;
  const dist = Math.round(distanceTo(p, target.x, target.z));
  const sp = screenPoint(state, target.x, target.y, target.z);
  const onScreen = sp && sp.x > 70 && sp.x < VIEW_W - 70 && sp.y > 100 && sp.y < PANEL_TOP - 40;
  if (onScreen) {
    const bob = Math.sin(t * 3.2) * 4;
    ctx.fillStyle = '#ffd35c';
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y - 52 + bob);
    ctx.lineTo(sp.x - 10, sp.y - 70 + bob);
    ctx.lineTo(sp.x + 10, sp.y - 70 + bob);
    ctx.closePath(); ctx.fill();
    ctx.font = 'bold 13px Verdana, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(13,20,32,0.65)';
    const label = `${target.label} · ${dist} m`;
    const w = ctx.measureText(label).width + 18;
    ctx.beginPath(); ctx.roundRect(sp.x - w / 2, sp.y - 102 + bob, w, 24, 8); ctx.fill();
    ctx.fillStyle = '#f6ead2';
    ctx.fillText(label, sp.x, sp.y - 86 + bob);
  } else {
    // Edge arrow pointing the way.
    const rel = bearingTo(p, target.x, target.z);
    const cx = VIEW_W / 2, cy = VIEW_H * 0.42;
    const ax = cx + Math.sin(rel) * 330, ay = cy - Math.cos(rel) * 190;
    ctx.save();
    ctx.translate(clamp(ax, 60, VIEW_W - 60), clamp(ay, 110, PANEL_TOP - 60));
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 4); ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,211,92,0.95)'; ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,10,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
    ctx.font = 'bold 13px Verdana, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#f6ead2';
    ctx.fillText(`${target.label} · ${dist} m`,
      clamp(ax, 90, VIEW_W - 90), clamp(ay, 110, PANEL_TOP - 60) + 34);
  }
}

function drawBanner(ctx, state) {
  const { mission: m, t, warning } = state;
  if (m.message && t < m.messageUntil) {
    ctx.font = 'bold 24px Georgia, serif';
    const w = ctx.measureText(m.message).width + 56;
    panelBox(ctx, VIEW_W / 2 - w / 2, 96, w, 48, 14);
    ctx.fillStyle = '#ffd9a0'; ctx.textAlign = 'center';
    ctx.fillText(m.message, VIEW_W / 2, 128);
  }
  if (warning && Math.floor(t * 2.4) % 2 === 0) {
    ctx.font = 'bold 26px Verdana, sans-serif';
    const w = ctx.measureText(warning).width + 52;
    ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - w / 2, PANEL_TOP - 64, w, 46, 12);
    ctx.fillStyle = 'rgba(150,32,22,0.85)'; ctx.fill();
    ctx.strokeStyle = '#ffb0a0'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fff0e8'; ctx.textAlign = 'center';
    ctx.fillText(warning, VIEW_W / 2, PANEL_TOP - 33);
  }
}

export function drawHud(ctx, state) {
  drawTopHud(ctx, state);
  drawMinimap(ctx, state);
  drawObjectiveMarker(ctx, state);
  drawBanner(ctx, state);
  drawInstruments(ctx, state.plane);
  // Controls reminder, small, above the panel.
  ctx.fillStyle = 'rgba(246,234,210,0.55)';
  ctx.font = '12px Verdana, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('↑↓ pitch · ←→ / A D bank · W S throttle · SPACE drop · P pause · R restart · M mute',
    18, PANEL_TOP - 12);
}

// --- screens -----------------------------------------------------------------
export function drawMenu(ctx, state) {
  const { t, selected } = state;
  ctx.fillStyle = 'rgba(10,16,28,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillText('LANTERN SKIES', VIEW_W / 2, 118);
  ctx.font = 'italic 25px Georgia, serif';
  ctx.fillStyle = '#f6ead2';
  ctx.fillText('Dawn Patrol over Aurel Vale', VIEW_W / 2, 156);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = 'rgba(246,234,210,0.92)';
  ctx.fillText('Wren Halloway flies the dawn post in Mothwing, her little red-and-cream biplane.', VIEW_W / 2, 192);
  ctx.fillText('The village is waking, the river is gold, and the round will not fly itself.', VIEW_W / 2, 216);

  MISSIONS.forEach((mission, i) => {
    const y = 252 + i * 86;
    const active = i === selected;
    panelBox(ctx, VIEW_W / 2 - 360, y, 720, 74, 14);
    if (active) {
      ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 360, y, 720, 74, 14);
      ctx.strokeStyle = '#ffd35c'; ctx.lineWidth = 2.6; ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = active ? '#ffd35c' : '#ffb454';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(`${mission.key}.  ${mission.name}`, VIEW_W / 2 - 330, y + 32);
    ctx.fillStyle = '#f6ead2';
    ctx.font = '15px Verdana, sans-serif';
    ctx.fillText(mission.brief, VIEW_W / 2 - 330, y + 56);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(246,234,210,0.65)';
    ctx.font = '12.5px Verdana, sans-serif';
    ctx.fillText(mission.detail, VIEW_W / 2 + 330, y + 56);
    if (state.best[mission.id]) {
      ctx.fillStyle = '#7fe6b0';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillText(`BEST ${state.best[mission.id]}`, VIEW_W / 2 + 330, y + 30);
    }
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255,217,160,${0.75 + Math.sin(t * 3) * 0.25})`;
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillText('Press 1–4 or ↑ ↓ to choose · ENTER to take off', VIEW_W / 2, 622);
  ctx.fillStyle = 'rgba(246,234,210,0.75)';
  ctx.font = '13.5px Verdana, sans-serif';
  ctx.fillText('Arrows / A D fly · W S throttle · hold mouse to steer · SPACE drop parcel · P pause · M mute',
    VIEW_W / 2, 652);
}

export function drawEndScreen(ctx, state) {
  const { mission: m } = state;
  ctx.fillStyle = 'rgba(10,16,28,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelBox(ctx, VIEW_W / 2 - 330, 196, 660, 300, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = m.state === 'won' ? '#7fe6b0' : '#ff9a86';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(m.state === 'won' ? 'Round Flown Clean' : 'Round Over', VIEW_W / 2, 262);
  ctx.fillStyle = '#f6ead2';
  ctx.font = '18px Georgia, serif';
  const line = m.id === 'landing' && m.grade
    ? `Touchdown grade: ${m.grade}`
    : m.message || objective(m);
  ctx.fillText(line, VIEW_W / 2, 302);
  ctx.font = 'bold 30px Verdana, sans-serif';
  ctx.fillStyle = '#ffd35c';
  ctx.fillText(`SCORE ${m.score}`, VIEW_W / 2, 356);
  const mm = String(Math.floor(m.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(m.time % 60)).padStart(2, '0');
  ctx.font = '16px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(246,234,210,0.9)';
  ctx.fillText(`Time ${mm}:${ss}   ·   Hull ${Math.round(state.plane.hull)}%   ·   Fuel ${Math.round(state.plane.fuel)}%`,
    VIEW_W / 2, 392);
  if (state.best[m.id]) {
    ctx.fillStyle = '#7fe6b0';
    ctx.fillText(`Best on this round: ${state.best[m.id]}`, VIEW_W / 2, 422);
  }
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText('R — fly it again      ESC — back to the hangar', VIEW_W / 2, 466);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,16,28,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('Holding Pattern', VIEW_W / 2, VIEW_H / 2 - 12);
  ctx.fillStyle = '#f6ead2';
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillText('P to resume · R to restart · ESC for the hangar', VIEW_W / 2, VIEW_H / 2 + 28);
}

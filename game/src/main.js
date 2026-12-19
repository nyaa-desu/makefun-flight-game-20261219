// Lantern Skies — game loop and state.
// Menu over a living vale, three dawn-post sorties plus free flight,
// pause / restart, particles, and deterministic screenshot scenes
// (?shot=cover|ring|post|landing&seed=1) and a logic autotest
// (?autotest=1) for headless verification.

import { VIEW_W, VIEW_H, clamp } from './config.js';
import { SPAWN, heightAt } from './world.js';
import { createPlane, stepFlight } from './flight.js';
import { MISSIONS, createMission, updateMission, dropParcel, noteTouchdown } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { renderScene } from './render.js';
import { drawHud, drawMenu, drawEndScreen, drawPause } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();

function fitCanvas() {
  // Screenshot/autotest scenes render at exact frame size.
  const exact = /[?&](shot|autotest)=/.test(window.location.search);
  const s = exact ? 1 : Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * s)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * s)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const state = {
  mode: 'menu',            // menu | flying | paused | ended
  selected: 0,
  plane: createPlane(SPAWN),
  mission: createMission('free'),
  particles: [],
  t: 0,
  dayT: 0.1,
  best: {},
  warning: '',
  endAt: 0,
  stallBeepAt: 0,
};

function startMission(id) {
  state.plane = createPlane(SPAWN);
  state.mission = createMission(id);
  state.particles = [];
  state.mode = 'flying';
  state.dayT = 0.08;
  state.mission.message = {
    rings: 'Ring Run — follow the golden beacons!',
    post: 'Valley Post — SPACE drops a parcel. Lead the pad!',
    landing: 'Dawn Landing — the strip is north, past the village.',
    free: 'Free flight. The vale is yours, Wren.',
  }[id];
  state.mission.messageUntil = state.t + 4;
  audio.unlock();
}

function spawnParticles(kind, x, y, z, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = kind === 'sparkle' ? 6 + Math.random() * 14 : 2 + Math.random() * 6;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * sp, vy: (Math.random() - 0.3) * sp, vz: Math.sin(a) * sp,
      life: 0, maxLife: kind === 'dust' ? 1.6 : 0.9,
      size: kind === 'dust' ? 3.4 : 1.1,
      alpha: kind === 'dust' ? 0.4 : 0.95,
      colour: kind === 'sparkle' ? '#ffd35c' : kind === 'dust' ? '#cbb98a' : '#ffffff',
    });
  }
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.life += dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= dt * 1.5;
  }
  state.particles = state.particles.filter((pt) => pt.life < pt.maxLife);
}

function handleEvents(events) {
  const p = state.plane, m = state.mission;
  for (const e of events) {
    if (e === 'ring') { audio.ring(); spawnParticles('sparkle', p.x, p.y, p.z, 26); }
    if (e === 'delivered') audio.delivered();
    if (e === 'parcel-land') audio.thump();
    if (e === 'win') audio.win();
    if (e === 'lose') audio.lose();
    if (e === 'touchdown') {
      noteTouchdown(m, Math.abs(p.vy) + 0.6);
      spawnParticles('dust', p.x, p.y - 2, p.z, 18);
      audio.thump();
    }
    if (e === 'hard-arrival') {
      m.message = 'That arrival rattled her rivets!';
      m.messageUntil = state.t + 3;
      spawnParticles('dust', p.x, p.y - 2, p.z, 30);
      audio.crash();
    }
    if (e === 'crash') {
      spawnParticles('dust', p.x, p.y, p.z, 46);
      audio.crash();
      if (m.state === 'flying') {
        m.state = 'lost';
        m.message = 'Mothwing is down in the vale. Wren walks home.';
        m.messageUntil = state.t + 4;
      }
    }
    if (e === 'fuel-empty') {
      m.message = 'Tank dry — glide her home, Wren!';
      m.messageUntil = state.t + 4;
    }
  }
}

function update(dt) {
  state.t += dt;
  const p = state.plane, m = state.mission;

  if (state.mode === 'menu') {
    // Attract flight: a lazy circuit over the vale behind the menu.
    const axes = { pitch: Math.sin(state.t * 0.24) * 0.16, roll: 0.34, throttleDelta: 0 };
    p.throttle = 0.6;
    stepFlight(p, axes, dt, state.t);
    if (p.y < 240) p.pitch = Math.max(p.pitch, 0.12);
    state.dayT = 0.12 + Math.sin(state.t * 0.02) * 0.05;
    if (input.wasPressed('arrowdown')) state.selected = (state.selected + 1) % MISSIONS.length;
    if (input.wasPressed('arrowup')) state.selected = (state.selected + MISSIONS.length - 1) % MISSIONS.length;
    MISSIONS.forEach((mission, i) => {
      if (input.wasPressed(mission.key)) { state.selected = i; startMission(mission.id); }
    });
    if (input.wasPressed('enter') || input.wasPressed('mouse')) {
      startMission(MISSIONS[state.selected].id);
    }
    updateParticles(dt);
    return;
  }

  if (input.wasPressed('m')) audio.toggleMute();
  if (input.wasPressed('p') && (state.mode === 'flying' || state.mode === 'paused')) {
    state.mode = state.mode === 'paused' ? 'flying' : 'paused';
  }
  if (input.wasPressed('r')) { startMission(m.id); return; }
  if (input.wasPressed('escape')) {
    state.mode = 'menu';
    state.plane = createPlane(SPAWN);
    state.mission = createMission('free');
    return;
  }
  if (state.mode === 'paused' || state.mode === 'ended') return;

  // Flying.
  state.dayT = clamp(0.08 + m.time / 480, 0, 1);
  const axes = input.axes();
  const sinkBefore = -p.vy;
  const flightEvents = stepFlight(p, axes, dt, state.t);
  if (flightEvents.includes('touchdown')) noteTouchdown(m, Math.max(0.4, sinkBefore));
  handleEvents(flightEvents);

  if (input.wasPressed(' ')) {
    if (dropParcel(m, p)) audio.drop();
  }
  handleEvents(updateMission(m, p, dt, state.t));

  // Prop wash and low-pass dust.
  if (!p.onGround && Math.random() < 0.5) {
    spawnParticles('wash',
      p.x - Math.sin(p.heading) * 8, p.y - 1, p.z - Math.cos(p.heading) * 8, 1);
  }
  const agl = p.y - Math.max(heightAt(p.x, p.z), 0);
  if (agl < 26 && p.speed > 30 && Math.random() < 0.7) {
    spawnParticles('dust', p.x, p.y - agl + 3, p.z, 2);
  }
  updateParticles(dt);

  // Warnings, most urgent first.
  state.warning = '';
  if (p.stalled) {
    state.warning = 'STALL — nose down, add power!';
    if (state.t > state.stallBeepAt) { audio.stall(); state.stallBeepAt = state.t + 0.55; }
  } else if (p.fuel <= 0) state.warning = 'FUEL EMPTY — gliding';
  else if (p.fuel < 18) state.warning = 'LOW FUEL';
  else if (Math.abs(p.x) > 3400 || Math.abs(p.z) > 3400) state.warning = 'TURN BACK — edge of the vale';
  else if (agl < 34 && p.vy < -7 && !p.onGround) state.warning = 'PULL UP';

  audio.update(p.throttle, p.speed, true);

  if (m.state !== 'flying' && state.mode === 'flying') {
    if (!state.endAt) state.endAt = state.t + 1.6;
    if (state.t >= state.endAt) {
      state.mode = 'ended';
      state.endAt = 0;
      if (m.state === 'won' && (!state.best[m.id] || m.score > state.best[m.id])) {
        state.best[m.id] = m.score;
      }
      audio.update(0, 0, false);
    }
  }
}

function draw() {
  renderScene(ctx, state);
  if (state.mode === 'menu') drawMenu(ctx, state);
  else {
    drawHud(ctx, state);
    if (state.mode === 'paused') drawPause(ctx);
    if (state.mode === 'ended') drawEndScreen(ctx, state);
  }
}

// --- deterministic screenshot scenes -----------------------------------------
function setupShot(name) {
  const p = state.plane, m = state.mission;
  state.mode = 'flying';
  state.t = 14.25;
  if (name === 'cover') {
    // Banking toward the Village Green ring at sunrise, river below.
    Object.assign(p, { x: 208, y: 194, z: -422, heading: 0.6, pitch: 0.06, roll: 0.48, speed: 47, throttle: 0.72, fuel: 86, hull: 100, propAngle: 0.7 });
    Object.assign(m, { id: 'rings', ringIndex: 4, score: 2000, time: 97 });
    m.message = 'Village Green ring — thread it clean, Wren!';
    m.messageUntil = state.t + 99;
    state.dayT = 0.1;
  } else if (name === 'ring') {
    Object.assign(p, { x: -6, y: 186, z: 548, heading: 0.2, pitch: 0.03, roll: -0.32, speed: 44, throttle: 0.64, fuel: 91, hull: 100, propAngle: 2.1 });
    Object.assign(m, { id: 'rings', ringIndex: 1, score: 500, time: 41 });
    m.message = 'North Bend — clean through! Next: Chapel Gate';
    m.messageUntil = state.t + 99;
    state.dayT = 0.16;
  } else if (name === 'post') {
    Object.assign(p, { x: 212, y: 226, z: -694, heading: 0.64, pitch: -0.06, roll: 0.24, speed: 41, throttle: 0.55, fuel: 78, hull: 100, propAngle: 4.0 });
    Object.assign(m, { id: 'post', score: 820, time: 128, parcelsLeft: 3 });
    m.padsHit = [false, true, false];
    m.parcels = [{ x: 298, y: 152, z: -548, vx: 0, vz: 0, vy: 0, spin: 1.2, landed: false }];
    m.message = 'Chapel Yard — delivered! Next: Post Office Green';
    m.messageUntil = state.t + 99;
    state.dayT = 0.22;
  } else if (name === 'landing') {
    Object.assign(p, { x: 684, y: 72, z: -1535, heading: 0.15, pitch: -0.09, roll: 0.14, speed: 33, throttle: 0.34, fuel: 64, hull: 100, propAngle: 5.3 });
    Object.assign(m, { id: 'landing', score: 0, time: 74 });
    m.message = 'Final approach — slow, level, northbound.';
    m.messageUntil = state.t + 99;
    state.dayT = 0.28;
  }
  p.vy = Math.sin(p.pitch) * p.speed * 0.6;
  // A few sparkles/dust for life in the still frame.
  spawnParticles('sparkle', p.x + Math.sin(p.heading) * 60, p.y, p.z + Math.cos(p.heading) * 60, 10);
  for (const pt of state.particles) pt.life = pt.maxLife * 0.35;
}

// --- headless logic autotest ---------------------------------------------------
function runAutotest() {
  const results = [];
  const check = (name, ok) => results.push([name, !!ok]);
  const near = (a, b, eps) => Math.abs(a - b) <= eps;

  // World sanity.
  check('village ground is dry land', heightAt(330, -330) > 10);
  check('sea corner is water', heightAt(2400, -2600) < 0);
  check('north ridge is high', heightAt(-600, 2900) > 200);
  check('runway is flat', near(heightAt(760, -980), 19, 2.5));

  // Flight: throttle accelerates, pitch climbs, bank turns.
  const p = createPlane(SPAWN);
  const startSpeed = p.speed;
  for (let i = 0; i < 240; i++) stepFlight(p, { pitch: 0, roll: 0, throttleDelta: 1 }, 1 / 60, i / 60);
  check('full throttle speeds her up', p.speed > startSpeed + 8);
  check('fuel burns', p.fuel < 100);
  const y0 = p.y;
  for (let i = 0; i < 180; i++) stepFlight(p, { pitch: 0.8, roll: 0, throttleDelta: 0 }, 1 / 60, i / 60);
  check('pitch up climbs', p.y > y0 + 12);
  const h0 = p.heading;
  for (let i = 0; i < 180; i++) stepFlight(p, { pitch: 0, roll: 1, throttleDelta: 0 }, 1 / 60, i / 60);
  check('bank right turns right', p.heading > h0 + 0.5);

  // Stall: slow flight drops the nose.
  const slow = createPlane({ ...SPAWN, speed: 14 });
  slow.throttle = 0;
  let sawStall = false;
  for (let i = 0; i < 120; i++) {
    const ev = stepFlight(slow, { pitch: 1, roll: 0, throttleDelta: -1 }, 1 / 60, i / 60);
    if (ev.includes('stall')) sawStall = true;
  }
  check('slow flight stalls', sawStall && slow.stalled);

  // Ground: gentle runway arrival rolls, steep arrival hurts.
  const lander = createPlane({ x: 760, y: 22.4, z: -1200, heading: 0, speed: 30 });
  lander.throttle = 0.3; lander.vy = -1.5;
  let touched = false;
  for (let i = 0; i < 300 && !touched; i++) {
    const ev = stepFlight(lander, { pitch: 0.02, roll: 0, throttleDelta: 0 }, 1 / 60, i / 60);
    if (ev.includes('touchdown')) touched = true;
  }
  check('gentle arrival touches down', touched && lander.hull === 100);
  const diver = createPlane({ x: 330, y: 60, z: -330, heading: 0, speed: 60 });
  diver.pitch = -0.6;
  for (let i = 0; i < 300 && !diver.onGround; i++) {
    stepFlight(diver, { pitch: -1, roll: 0, throttleDelta: 0 }, 1 / 60, i / 60);
  }
  check('steep arrival damages hull', diver.hull < 100);

  // Missions: ring pass, parcel delivery, landing grade.
  const rm = createMission('rings');
  const rp = createPlane({ x: -60, y: 210, z: 1150, heading: 0, speed: 44 });
  const ringEv = updateMission(rm, rp, 1 / 60, 0);
  check('flying through ring scores', ringEv.includes('ring') && rm.ringIndex === 1 && rm.score === 500);

  const pm = createMission('post');
  const pp = createPlane({ x: 450, y: 120, z: -420, heading: 0, speed: 40 });
  check('parcel drops', dropParcel(pm, pp) && pm.parcelsLeft === 4);
  pm.parcels[0].x = 450; pm.parcels[0].z = -420; pm.parcels[0].y = heightAt(450, -420) + 2;
  pm.parcels[0].vx = 0; pm.parcels[0].vz = 0; pm.parcels[0].vy = -6;
  let delivered = false;
  for (let i = 0; i < 240; i++) {
    if (updateMission(pm, pp, 1 / 60, i / 60).includes('delivered')) delivered = true;
  }
  check('parcel on pad delivers', delivered && pm.padsHit[0] && pm.score > 0);

  const lm = createMission('landing');
  const lp = createPlane({ x: 760, y: 21.2, z: -900, heading: 0, speed: 6 });
  lp.onGround = true;
  noteTouchdown(lm, 0.8);
  const landEv = updateMission(lm, lp, 1 / 60, 0);
  check('butter landing wins', landEv.includes('win') && lm.grade === 'Butter' && lm.score >= 2000);

  const passed = results.filter(([, ok]) => ok).length;
  const verdict = passed === results.length
    ? `AUTOTEST PASS ${passed}/${results.length}`
    : `AUTOTEST FAIL ${passed}/${results.length}: ` +
      results.filter(([, ok]) => !ok).map(([n]) => n).join('; ');
  document.title = verdict;
  const div = document.createElement('div');
  div.id = 'autotest-result';
  div.textContent = verdict;
  document.body.appendChild(div);
  setupShot('cover');
  draw();
}

// --- boot ----------------------------------------------------------------------
const params = new URLSearchParams(window.location.search);
if (params.has('autotest')) {
  runAutotest();
} else if (params.has('shot')) {
  setupShot(params.get('shot'));
  draw();
  requestAnimationFrame(() => draw());
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 1 / 20);
    last = now;
    update(dt);
    draw();
    input.endFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

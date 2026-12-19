// Mothwing's flight model — arcade-true rather than simulator-true,
// but honest about the things that matter at dawn in a biplane:
// throttle, pitch, banked turns, the stall, fuel, gusts off the
// ridges, and the ground arriving all at once.

import { PLANE, WORLD, clamp, lerp, wrapAngle } from './config.js';
import { heightAt, isRunway, PLACES } from './world.js';

export function createPlane(spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z,
    heading: spawn.heading,   // 0 = north, clockwise from above
    pitch: 0,                  // + nose up
    roll: 0,                   // + banked right
    speed: spawn.speed,        // m/s
    throttle: 0.62,
    vy: 0,                     // vertical speed m/s
    fuel: 100,
    hull: 100,
    stalled: false,
    onGround: false,
    crashed: false,
    propAngle: 0,
    gustPhase: Math.random() * 100,
  };
}

// input: { pitch:-1..1 (up positive), roll:-1..1 (right positive),
//          throttleDelta:-1..1 } already smoothed by the caller.
export function stepFlight(p, input, dt, t) {
  const events = [];
  if (p.crashed) return events;

  // Throttle lever.
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;
  p.fuel = Math.max(0, p.fuel - PLANE.fuelBurn * p.throttle * dt);
  if (p.fuel === 0 && !p._fuelWarned) { p._fuelWarned = true; events.push('fuel-empty'); }

  // Controls bite less at low speed, like real airflow over fabric wings.
  const authority = clamp(p.speed / PLANE.cruiseSpeed, 0.25, 1.15);
  const targetPitch = input.pitch * PLANE.maxPitch;
  const targetRoll = input.roll * PLANE.maxRoll;
  p.pitch = lerp(p.pitch, targetPitch, clamp(dt * 3.2 * authority, 0, 1));
  p.roll = lerp(p.roll, targetRoll, clamp(dt * 3.6 * authority, 0, 1));

  // The stall: too slow and the nose drops whether Wren likes it or not.
  p.stalled = p.speed < PLANE.stallSpeed && !p.onGround;
  if (p.stalled) {
    p.pitch = lerp(p.pitch, -0.42, clamp(dt * 2.2, 0, 1));
    events.push('stall');
  }

  // Banked turn, plus a whisper of adverse yaw wobble for character.
  p.heading = wrapAngle(p.heading + Math.sin(p.roll) * PLANE.turnRate * authority * dt);

  // Speed: engine pulls toward a throttle-set target, gravity trades
  // height for pace in a dive and steals it back in a climb.
  const targetSpeed = lerp(PLANE.minSpeed, PLANE.maxSpeed, p.throttle);
  p.speed += (targetSpeed - p.speed) * dt * 0.45;
  p.speed -= Math.sin(p.pitch) * 9.5 * dt;
  p.speed = clamp(p.speed, 6, 92);

  // Vertical speed from pitch and lift; stalled wings sink.
  const lift = clamp((p.speed - PLANE.stallSpeed) / 14, 0, 1);
  p.vy = Math.sin(p.pitch) * p.speed * 0.62 * lift - (1 - lift) * 11;
  if (p.onGround) p.vy = Math.max(0, p.vy);

  // Ridge gusts and gentle morning turbulence.
  const groundHere = heightAt(p.x, p.z);
  const agl = p.y - groundHere;
  const gust = Math.sin(t * 0.7 + p.gustPhase) * Math.sin(t * 0.23 + p.x * 0.001);
  const gustAmp = agl < 160 ? 2.6 : 1.1;
  p.y += (p.vy + gust * gustAmp * 0.35) * dt;
  p.heading = wrapAngle(p.heading + gust * 0.012 * dt * (agl < 160 ? 2 : 1));

  // Forward motion along heading; a crosswind off the sea pushes east.
  const windX = 2.4, windZ = 0.8;
  p.x += (Math.sin(p.heading) * p.speed + windX) * dt;
  p.z += (Math.cos(p.heading) * p.speed + windZ) * dt;

  // Soft world edge and ceiling: the vale is home, stay in it.
  const edge = WORLD.half + 500;
  if (Math.abs(p.x) > edge || Math.abs(p.z) > edge) events.push('edge');
  p.x = clamp(p.x, -edge, edge);
  p.z = clamp(p.z, -edge, edge);
  if (p.y > WORLD.ceiling) { p.y = WORLD.ceiling; p.pitch = Math.min(p.pitch, 0); }

  // Ground contact.
  const ground = Math.max(heightAt(p.x, p.z), WORLD.seaLevel);
  const gearY = ground + 2.2;
  if (p.y <= gearY) {
    const sink = -p.vy;
    const gentle = sink < 4.5 && Math.abs(p.roll) < 0.28 && p.speed < 46;
    if (gentle && (isRunway(p.x, p.z) || ground > 6)) {
      if (!p.onGround) events.push('touchdown');
      p.onGround = true;
      p.y = gearY;
      p.pitch = lerp(p.pitch, 0.02, clamp(dt * 5, 0, 1));
      p.roll = lerp(p.roll, 0, clamp(dt * 5, 0, 1));
      // Rolling: drag slows her unless Wren opens the throttle again.
      p.speed = Math.max(0, p.speed - dt * (p.throttle > 0.75 ? -2 : 7));
      if (p.speed > 30 && input.pitch > 0.35) { p.onGround = false; p.y += 3; events.push('liftoff'); }
    } else {
      // Arrival, not landing. Hull takes the argument.
      const damage = clamp(18 + sink * 7 + Math.max(0, p.speed - 40), 15, 100);
      p.hull = Math.max(0, p.hull - damage);
      p.y = gearY;
      p.speed *= 0.35;
      p.onGround = true;
      events.push(p.hull <= 0 ? 'crash' : 'hard-arrival');
      if (p.hull <= 0) p.crashed = true;
    }
  } else if (p.y > gearY + 6) {
    p.onGround = false;
  }

  p.propAngle += dt * (6 + p.throttle * 46);
  return events;
}

// Distance and bearing helpers the missions and HUD lean on.
export function bearingTo(p, x, z) {
  return wrapAngle(Math.atan2(x - p.x, z - p.z) - p.heading);
}
export function distanceTo(p, x, z) {
  return Math.hypot(x - p.x, z - p.z);
}
export { PLACES };

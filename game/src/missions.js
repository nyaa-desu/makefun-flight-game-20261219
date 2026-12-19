// The dawn post round — three sorties and free flight.
// 1. Ring Run: thread 8 golden rings over the vale, in order.
// 2. Valley Post: drop parcels onto 3 lit pads; 5 parcels aboard.
// 3. Dawn Landing: bring Mothwing home to Aurel Strip and grease it.
// Score rewards clean flying: time, accuracy and a gentle touchdown.

import { clamp, dist2d, wrapAngle } from './config.js';
import { RINGS, PADS, PLACES, heightAt } from './world.js';

export const MISSIONS = [
  {
    id: 'rings', key: '1', name: 'Ring Run',
    brief: 'Thread 8 golden rings over Aurel Vale, in order.',
    detail: 'Next ring glows with a beacon. +500 a ring, time bonus at the end.',
  },
  {
    id: 'post', key: '2', name: 'Valley Post',
    brief: 'Drop the dawn post onto 3 lit village pads.',
    detail: 'SPACE releases a parcel — lead the pad, mind the wind. 5 parcels aboard.',
  },
  {
    id: 'landing', key: '3', name: 'Dawn Landing',
    brief: 'Bring Mothwing home to Aurel Strip.',
    detail: 'Land northbound on the strip, slow and level. Butter is best.',
  },
  {
    id: 'free', key: '4', name: 'Free Flight',
    brief: 'No round to fly. The vale is yours until breakfast.',
    detail: 'Chase the river, buzz the windmill, watch the sun come up.',
  },
];

export function createMission(id) {
  return {
    id,
    state: 'flying',          // flying | won | lost
    score: 0,
    time: 0,
    ringIndex: 0,
    parcelsLeft: 5,
    padsHit: [false, false, false],
    parcels: [],              // falling / landed parcels
    grade: null,
    message: '',
    messageUntil: 0,
  };
}

export function objective(m) {
  if (m.state === 'won') return 'Round complete — lovely flying, Wren.';
  if (m.state === 'lost') return 'Round over. R to fly it again.';
  switch (m.id) {
    case 'rings': {
      const r = RINGS[m.ringIndex];
      return r ? `Ring ${m.ringIndex + 1}/8 — ${r.name}` : 'All rings threaded!';
    }
    case 'post': {
      const left = m.padsHit.filter((h) => !h).length;
      return `Deliver to ${left} pad${left === 1 ? '' : 's'} — ${m.parcelsLeft} parcels aboard`;
    }
    case 'landing': return 'Land northbound on Aurel Strip';
    default: return 'Free flight over Aurel Vale';
  }
}

function say(m, text, t) { m.message = text; m.messageUntil = t + 3.2; }

// Called every frame while flying. Returns event names for sound/particles.
export function updateMission(m, p, dt, t) {
  const events = [];
  if (m.state !== 'flying') return events;
  m.time += dt;

  if (m.id === 'rings') {
    const r = RINGS[m.ringIndex];
    if (r) {
      const d = Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z);
      if (d < r.radius) {
        m.score += 500;
        m.ringIndex += 1;
        events.push('ring');
        if (m.ringIndex >= RINGS.length) {
          m.score += Math.max(0, Math.round(2400 - m.time * 8));
          m.state = 'won';
          say(m, 'All eight rings! The vale salutes you.', t);
          events.push('win');
        } else {
          say(m, `${r.name} — clean through! Next: ${RINGS[m.ringIndex].name}`, t);
        }
      }
    }
  }

  if (m.id === 'post') {
    for (const parcel of m.parcels) {
      if (parcel.landed) continue;
      parcel.vy -= 22 * dt;
      parcel.x += parcel.vx * dt;
      parcel.z += parcel.vz * dt;
      parcel.y += parcel.vy * dt;
      parcel.spin += dt * 4;
      const ground = Math.max(heightAt(parcel.x, parcel.z), 0);
      if (parcel.y <= ground + 1) {
        parcel.y = ground + 1;
        parcel.landed = true;
        events.push('parcel-land');
        let best = -1, bestD = Infinity;
        PADS.forEach((pad, i) => {
          const d = dist2d(parcel.x, parcel.z, pad.x, pad.z);
          if (d < bestD) { bestD = d; best = i; }
        });
        if (best >= 0 && bestD <= PADS[best].radius && !m.padsHit[best]) {
          m.padsHit[best] = true;
          const pts = Math.round(900 - (bestD / PADS[best].radius) * 500);
          m.score += pts;
          say(m, `${PADS[best].name} — delivered! +${pts}`, t);
          events.push('delivered');
          if (m.padsHit.every(Boolean)) {
            m.score += m.parcelsLeft * 150 + Math.max(0, Math.round(1500 - m.time * 6));
            m.state = 'won';
            events.push('win');
          }
        } else if (best >= 0 && m.padsHit[best] && bestD <= PADS[best].radius) {
          say(m, 'That pad already has its post, Wren.', t);
        } else {
          say(m, bestD < 140 ? 'So close — a hedge away!' : 'Into the fields it goes…', t);
        }
        if (m.state === 'flying' && m.parcelsLeft === 0 &&
            m.parcels.every((q) => q.landed) && !m.padsHit.every(Boolean)) {
          m.state = 'lost';
          say(m, 'Out of parcels. The post office will tut.', t);
          events.push('lose');
        }
      }
    }
  }

  if (m.id === 'landing' && p.onGround && p.speed < 9) {
    const rw = PLACES.runway;
    const onStrip = Math.abs(p.x - rw.x) <= rw.width / 2 + 6 &&
                    Math.abs(p.z - rw.z) <= rw.length / 2;
    const aligned = Math.abs(wrapAngle(p.heading - rw.heading)) < 0.45;
    if (onStrip && aligned) {
      const sink = m._touchSink ?? 2;
      m.grade = sink < 1.2 ? 'Butter' : sink < 2.6 ? 'Smooth' : sink < 4.2 ? 'Firm' : 'Hard';
      const pts = { Butter: 2000, Smooth: 1500, Firm: 900, Hard: 450 }[m.grade];
      m.score += pts + Math.max(0, Math.round(1200 - m.time * 5));
      m.state = 'won';
      say(m, `${m.grade} landing. Mothwing purrs.`, t);
      events.push('win');
    } else if (p.speed < 3) {
      m.state = 'lost';
      say(m, onStrip ? 'Down, but facing the wrong way down the strip.' : 'Down in a field. The farmer waves, slowly.', t);
      events.push('lose');
    }
  }
  return events;
}

// SPACE: let a parcel go with the plane's momentum and a little drag.
export function dropParcel(m, p) {
  if (m.id !== 'post' || m.parcelsLeft <= 0 || p.onGround) return false;
  m.parcelsLeft -= 1;
  m.parcels.push({
    x: p.x, y: p.y - 3, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.82 + 2.4,
    vz: Math.cos(p.heading) * p.speed * 0.82 + 0.8,
    vy: Math.min(0, p.vy),
    spin: 0, landed: false,
  });
  return true;
}

// Record how hard the wheels met the ground, for the landing grade.
export function noteTouchdown(m, sinkRate) {
  m._touchSink = clamp(sinkRate, 0, 12);
}

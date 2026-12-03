// Dawn Canyon GP — ai.js
// One job: drive the rival cars. Each one chases a point a little ahead on
// the racing line, brakes for the corner it can see coming, and rubber-bands:
// a rival far ahead of you eases off, one far behind finds a little extra.
// That is what keeps the field close for a whole race.

import { pointAt, curvatureAhead } from './track.js';
import { PIT_BOX } from './config.js';

export function makeRival(spec, x, y, heading, lane, skill) {
  return {
    spec,
    x, y,
    angle: heading,
    speed: 0,
    slide: 0,
    // Rivals never run dry: fuel strategy is the player's game, not theirs.
    fuel: Infinity,
    width: 34,
    length: 54,
    offTrack: false,
    skidding: false,
    lane, // lateral offset from the centreline, its own line through corners
    skill, // 0.86..1.0, its pace
    dist: 0, // distance along the loop, kept by the race
    wobble: Math.random() * Math.PI * 2,
  };
}

// Returns a control { throttle, brake, steer, windX, windY } for this rival.
// `cars` lets it overtake: a car sitting on its line ahead gets gone around,
// not rammed.
export function driveRival(rival, track, playerDist, dt, time, cars) {
  // Pit stop: a car with a real tank (rivals carry an infinite one) heads
  // for the pit box when the tank runs low and the box is coming up, and
  // stays on that plan until the tank is full again. It follows the racing
  // line until it is on the start straight, then ducks into the box — no
  // cutting across the infield.
  const loopPos = ((rival.dist % track.total) + track.total) % track.total;
  const needsFuel = Number.isFinite(rival.fuel) && rival.fuel < 40;
  // Latch when the box is coming up, or right after the line when it is
  // right beside the car.
  if (needsFuel && (loopPos > track.total - 1200 || loopPos < 1600)) rival.pitting = true;
  if (rival.pitting && loopPos > 1600 && loopPos < track.total - 1200) rival.pitting = false;
  if (rival.pitting && rival.fuel > 95) rival.pitting = false;
  // On the straight or just past the line, the box is beside the car: duck in.
  if (rival.pitting && (loopPos > track.total - 500 || loopPos < 1600)) {
    const px = PIT_BOX.x + PIT_BOX.w / 2;
    const py = PIT_BOX.y + PIT_BOX.h / 2;
    const dx = px - rival.x;
    const dy = py - rival.y;
    const want = Math.atan2(dy, dx);
    let dh = want - rival.angle;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, dh * 2.4));
    // Slow enough to refuel: the box only fills the tank under 130.
    const throttle = rival.speed < 115 ? 1 : 0;
    const brake = rival.speed > 130;
    return { throttle, brake, steer, windX: 0, windY: 0 };
  }

  const look = 130 + Math.max(0, rival.speed) * 0.45;

  // Its own lane, plus a slow weave so the field never looks parked in a row.
  // The player has no lane; autopilot drives the centreline.
  const wob = Math.sin(time * 0.5 + (rival.wobble ?? 0)) * 14;
  let lat = (rival.lane ?? 0) + wob;

  // Overtake: a car on my line just ahead gets gone around, not rammed.
  if (cars) {
    for (const other of cars) {
      if (other === rival) continue;
      const dx = other.x - rival.x;
      const dy = other.y - rival.y;
      const ahead = dx * Math.cos(rival.angle) + dy * Math.sin(rival.angle);
      const side = -dx * Math.sin(rival.angle) + dy * Math.cos(rival.angle);
      if (ahead > 0 && ahead < 150 && Math.abs(side) < 55) {
        lat = side >= 0 ? lat - 80 : lat + 80;
        break;
      }
    }
  }

  const target = pointAt(track, rival.dist + look);
  const tx = target.x - Math.sin(target.heading) * lat;
  const ty = target.y + Math.cos(target.heading) * lat;

  const dx = tx - rival.x;
  const dy = ty - rival.y;
  const want = Math.atan2(dy, dx);
  let dh = want - rival.angle;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, dh * 2.2));

  // Brake early for a sharp corner ahead; the faster it comes, the sooner.
  const sharp = curvatureAhead(track, rival.dist, 170);
  // The player has no skill rating; autopilot drives at full pace.
  const skill = rival.skill ?? 1;
  let top = rival.spec.topSpeed * skill;
  if (sharp > 0.35) top *= 1 - (sharp - 0.35) * 0.85;

  // Rubber-band, strong enough to matter: a rival a quarter lap behind
  // finds real pace, one a quarter lap ahead eases off. The field stays
  // close for the whole race instead of stringing out.
  const gap = playerDist - rival.dist;
  if (gap > 3000) top *= 1.25;
  else if (gap > 1200) top *= 1.15;
  else if (gap > 500) top *= 1.07;
  else if (gap < -3000) top *= 0.82;
  else if (gap < -1200) top *= 0.88;
  else if (gap < -500) top *= 0.95;

  const throttle = rival.speed < top ? 1 : 0;
  const brake = rival.speed > top + 60;
  return { throttle, brake, steer, windX: 0, windY: 0 };
}

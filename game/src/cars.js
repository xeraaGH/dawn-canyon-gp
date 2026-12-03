// Dawn Canyon GP — cars.js
// One job: how a car moves. Arcade physics with real trade-offs — grip
// decides how much speed a corner keeps, top speed decides the straights —
// plus the surfaces: tarmac, sand, and the shortcut's deep sand.

import { RACE } from './config.js';

export function makeCar(spec, x, y, heading) {
  return {
    spec,
    x, y,
    angle: heading,
    speed: 0,
    // Lateral velocity, killed by grip each step. Low grip = the car slides.
    slide: 0,
    fuel: RACE.fuelMax,
    width: 34,
    length: 54,
    offTrack: false,
    skidding: false,
  };
}

// ctl: { throttle 0..1, brake bool, steer -1..1, windX, windY }
// surface: 'tarmac' | 'sand' | 'shortcut'
export function stepCar(car, ctl, dt, surface) {
  const s = car.spec;
  const onTarmac = surface === 'tarmac';
  const sand = surface !== 'tarmac';

  // Engine. Sand drags the top speed down; an empty tank crawls.
  let top = s.topSpeed;
  if (surface === 'sand') top *= 0.55;
  if (surface === 'shortcut') top *= 0.48;
  if (car.fuel <= 0) top = Math.min(top, RACE.emptyMaxSpeed);

  if (ctl.throttle > 0 && car.speed < top) {
    car.speed += s.accel * ctl.throttle * dt * (sand ? 0.6 : 1);
  }
  if (ctl.brake) {
    car.speed -= s.brake * dt;
    if (car.speed < -90) car.speed = -90;
  }
  // Rolling drag + sand drag.
  car.speed -= car.speed * (sand ? 0.9 : 0.22) * dt;
  if (Math.abs(car.speed) < 4 && ctl.throttle === 0 && !ctl.brake) car.speed = 0;

  // Steering bites harder the faster you go, then washes out at the top.
  const steerAuthority = Math.min(1, Math.abs(car.speed) / 130);
  const steerRate = 2.5 * steerAuthority * (car.speed >= 0 ? 1 : -1);
  car.angle += ctl.steer * steerRate * dt;

  // Forward motion plus the slide the steering kicked up, bled off by grip.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const gripBleed = Math.exp(-s.grip * dt);
  car.slide *= gripBleed;
  car.slide += ctl.steer * car.speed * 0.35 * dt * (onTarmac ? 1 : 1.6);
  const maxSlide = onTarmac ? 90 : 170;
  if (car.slide > maxSlide) car.slide = maxSlide;
  if (car.slide < -maxSlide) car.slide = -maxSlide;
  car.skidding = Math.abs(car.slide) > 55 && Math.abs(car.speed) > 150;

  const px = -fy; // perpendicular
  const py = fx;
  car.x += (fx * car.speed + px * car.slide) * dt;
  car.y += (fy * car.speed + py * car.slide) * dt;

  // A dust gust shoves the car sideways. You feel it, you correct for it.
  if (ctl.windX || ctl.windY) {
    car.x += ctl.windX * dt * dt * 0.5;
    car.y += ctl.windY * dt * dt * 0.5;
    car.slide += (ctl.windX * px + ctl.windY * py) * dt * 0.12;
  }

  // Fuel only burns while the throttle is down; sand burns it faster.
  if (ctl.throttle > 0 && car.fuel > 0) {
    const burn = RACE.fuelDrain * ctl.throttle * dt * (sand ? RACE.fuelDrainSand : 1);
    car.fuel = Math.max(0, car.fuel - burn);
  }
  car.offTrack = sand;
  return car;
}

// Two cars that touch push apart and scrub a little speed each. No speed
// averaging: a rear-end shunt must not rob the car that was catching up.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 44;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  a.speed *= 0.96;
  b.speed *= 0.96;
}

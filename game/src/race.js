// Dawn Canyon GP — race.js
// One job: the race itself. Phases (title, countdown, racing, finished),
// lap counting with a halfway checkpoint, positions from distance along the
// loop, fuel and the pit box, and the dust gusts that roll through.

import { RACE, CARS, RIVAL_COLORS, RIVAL_NAMES } from './config.js';
import { buildTrack, trackInfo, pointAt } from './track.js';
import { makeCar, stepCar, collideCars } from './cars.js';
import { makeRival, driveRival } from './ai.js';

export function createRace(carIndex, laps) {
  const track = buildTrack();
  const start = pointAt(track, 0);
  const cars = [];
  // Grid: two columns, staggered back from the line, player at the back of
  // the front row so the first corner is a fight, not a parade.
  const grid = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) grid.push([row, col]);
  }
  const playerSpec = CARS[carIndex];
  const specs = [playerSpec];
  for (let i = 0; i < RACE.rivals; i++) {
    specs.push({ ...playerSpec, color: RIVAL_COLORS[i], dark: '#222222', topSpeed: playerSpec.topSpeed * (0.94 + i * 0.008), accel: 300, grip: 3.2, brake: 500, shape: 'coupe', name: RIVAL_NAMES[i] });
  }
  // The player starts fifth, mid-pack, so the first lap is a fight, not a parade.
  const playerGrid = 4;
  grid.forEach(([row, col], i) => {
    const back = 70 + row * 78;
    const side = col === 0 ? -42 : 42;
    const p = pointAt(track, -back);
    const x = p.x - Math.sin(p.heading) * side;
    const y = p.y + Math.cos(p.heading) * side;
    if (i === playerGrid) {
      const car = makeCar(specs[0], x, y, p.heading);
      car.isPlayer = true;
      car.name = 'You';
      // Lap-adjusted distance from the start, so the AI driver and the
      // positions have a sane value before the first race step.
      car.dist = track.total - back;
      car.lap = 1;
      car.prevDist = track.total - back;
      car.halfwayPassed = false;
      cars.push(car);
    } else {
      const ri = i < playerGrid ? i : i - 1;
      const lane = (ri % 2 === 0 ? -1 : 1) * (18 + (ri % 3) * 22);
      const rival = makeRival(specs[ri + 1], x, y, p.heading, lane, 0.93 + (ri % 5) * 0.013);
      rival.isPlayer = false;
      rival.name = RIVAL_NAMES[ri];
      rival.dist = track.total - back;
      rival.lap = 1;
      rival.prevDist = track.total - back;
      rival.halfwayPassed = false;
      cars.push(rival);
    }
  });

  return {
    track,
    cars,
    player: cars.find((c) => c.isPlayer),
    laps: laps || RACE.laps,
    phase: 'title',
    countdown: 0,
    countShown: '',
    time: 0,
    raceTime: 0,
    playerLap: 1,
    playerProgress: 0,
    playerDist: track.total - 70,
    halfwayPassed: false,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    positions: cars.map((c, i) => ({ car: c, pos: i + 1 })),
    gust: { active: false, until: 0, next: RACE.gustEvery, angle: 0, strength: 0 },
    message: '',
    messageUntil: 0,
    results: null,
    selectedCar: carIndex,
    dust: [],
    skidMarks: [],
  };
}

export function startCountdown(race) {
  race.phase = 'countdown';
  race.countdown = 3.6;
  race.countShown = '3';
}

export function raceStep(race, input, dt) {
  race.time += dt;
  const player = race.player;

  // --- dust gusts: a warning, then a shove across the track ---
  const g = race.gust;
  if (!g.active && race.phase === 'racing' && race.raceTime > g.next) {
    g.active = true;
    g.until = race.raceTime + RACE.gustLength;
    g.angle = Math.random() * Math.PI * 2;
    g.strength = RACE.gustForce * (0.8 + Math.random() * 0.5);
    // No centre message for the gust: the banner above the road says it,
    // and the two would print over each other.
  }
  if (g.active && race.raceTime > g.until) {
    g.active = false;
    g.next = race.raceTime + RACE.gustEvery;
  }
  const windX = g.active ? Math.cos(g.angle) * g.strength : 0;
  const windY = g.active ? Math.sin(g.angle) * g.strength : 0;

  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const n = Math.ceil(race.countdown - 0.6);
    race.countShown = race.countdown > 0.6 ? String(Math.max(1, n)) : 'GO!';
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.raceTime = 0;
      race.lapStart = 0;
      race.message = 'GO!';
      race.messageUntil = race.time + 1;
    }
    return;
  }
  if (race.phase !== 'racing') return;
  race.raceTime += dt;

  // --- player ---
  const pInfo = trackInfo(race.track, player.x, player.y, player.hintIdx || 0);
  player.hintIdx = pInfo.idx;
  // Accepts either shape: keyboard input {up,down,left,right} or a driver
  // control {throttle,brake,steer} from the AI / autopilot.
  const ctl = {
    throttle: input.throttle !== undefined ? input.throttle : (input.up ? 1 : 0),
    brake: input.brake !== undefined ? input.brake : !!input.down,
    steer: input.steer !== undefined ? input.steer : ((input.left ? -1 : 0) + (input.right ? 1 : 0)),
    windX, windY,
  };
  stepCar(player, ctl, dt, pInfo.surface);
  updateProgress(race, player, pInfo);

  // Pit box: slow through it and the tank fills back up.
  if (pInfo.inPit && Math.abs(player.speed) < RACE.pitMaxSpeed) {
    player.fuel = Math.min(RACE.fuelMax, player.fuel + RACE.pitRefuelRate * dt);
    if (player.fuel >= RACE.fuelMax - 1) race.message = 'TANK FULL — GO GO GO';
    else race.message = 'PIT — REFUELLING';
    race.messageUntil = race.time + 0.6;
  }
  if (player.fuel <= 0 && race.messageUntil < race.time) {
    race.message = 'TANK EMPTY — LIMP TO THE PITS';
    race.messageUntil = race.time + 2;
  } else if (player.fuel < RACE.fuelLowAt && race.messageUntil < race.time) {
    race.message = 'FUEL LOW — PIT LANE ON THE MAIN STRAIGHT';
    race.messageUntil = race.time + 2;
  }

  // --- rivals ---
  for (const car of race.cars) {
    if (car.isPlayer) continue;
    const info = trackInfo(race.track, car.x, car.y, car.hintIdx || 0);
    car.hintIdx = info.idx;
    const rctl = driveRival(car, race.track, race.playerDist, dt, race.time, race.cars);
    rctl.windX = windX;
    rctl.windY = windY;
    stepCar(car, rctl, dt, info.surface);
    updateProgress(race, car, info);
  }

  // --- car-to-car contact ---
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      collideCars(race.cars[i], race.cars[j]);
    }
  }

  // --- skid marks where a car slides ---
  for (const car of race.cars) {
    if (car.skidding) {
      race.skidMarks.push({ x: car.x, y: car.y, a: car.angle, life: 5 });
      if (race.skidMarks.length > 400) race.skidMarks.shift();
    }
  }
  for (const m of race.skidMarks) m.life -= dt;
  race.skidMarks = race.skidMarks.filter((m) => m.life > 0);

  // --- dust motes, thicker in a gust ---
  const spawn = g.active ? 6 : 1;
  for (let i = 0; i < spawn; i++) {
    race.dust.push({
      x: player.x + (Math.random() - 0.5) * 1400,
      y: player.y + (Math.random() - 0.5) * 900,
      vx: windX * 0.6 + (Math.random() - 0.5) * 30,
      vy: windY * 0.6 + (Math.random() - 0.5) * 30,
      r: 2 + Math.random() * 5,
      life: 1.2 + Math.random(),
    });
  }
  for (const d of race.dust) {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.life -= dt;
  }
  race.dust = race.dust.filter((d) => d.life > 0).slice(-260);

  // --- positions: distance along the loop decides, lap first ---
  // car.dist is already lap-adjusted (it keeps growing past the line).
  const scored = race.cars.map((car) => ({
    car,
    score: car.dist,
  }));
  scored.sort((a, b) => b.score - a.score);
  scored.forEach((s, i) => { s.car.position = i + 1; });
  race.positions = scored;

  // --- finish: player crosses the line on the last lap ---
  if (player.lap > race.laps) {
    finishRace(race);
  }
}

// Lap counting: the line only counts once the halfway checkpoint was passed
// since the last crossing, so weaving over the line cannot farm laps.
function updateProgress(race, car, info) {
  if (car.lap === undefined) car.lap = 1;
  if (car.prevDist === undefined) car.prevDist = info.dist;
  const crossed = car.prevDist > race.track.total * 0.75 && info.dist < race.track.total * 0.25;
  const halfway = car.prevDist < race.track.total * 0.5 && info.dist >= race.track.total * 0.5;
  if (halfway) car.halfwayPassed = true;
  if (crossed && car.halfwayPassed) {
    car.lap += 1;
    car.halfwayPassed = false;
    if (car.isPlayer) {
      const lapTime = race.raceTime - race.lapStart;
      race.lapTimes.push(lapTime);
      if (!race.bestLap || lapTime < race.bestLap) race.bestLap = lapTime;
      race.lapStart = race.raceTime;
      if (car.lap <= race.laps) {
        race.playerLap = car.lap;
        race.message = car.lap === race.laps ? 'FINAL LAP' : `LAP ${car.lap}/${race.laps}`;
        race.messageUntil = race.time + 1.6;
      }
    }
  }
  car.prevDist = info.dist;
  // Lap-adjusted distance: keeps growing past the line, so positions and
  // the AI's gap to the player stay right across laps.
  car.dist = info.dist + (car.lap - 1) * race.track.total;
  if (car.isPlayer) race.playerDist = car.dist;
}

function finishRace(race) {
  race.phase = 'finished';
  const order = [...race.cars].sort((a, b) => b.dist - a.dist);
  race.results = order.map((car, i) => ({
    pos: i + 1,
    name: car.name,
    color: car.spec.color,
    isPlayer: !!car.isPlayer,
    totalTime: car.isPlayer ? race.raceTime : null,
  }));
  race.message = '';
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

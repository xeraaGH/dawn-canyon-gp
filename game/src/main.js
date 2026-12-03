// Dawn Canyon GP — main.js
// One job: wire the pieces together. Boot, the frame loop, title-screen
// keys and clicks, and the two URL helpers the maker uses to play-test:
// ?autopilot=1 drives the player car, ?laps=N shortens the race.

import { CARS } from './config.js';
import { createRace, startCountdown, raceStep } from './race.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { driveRival } from './ai.js';
import { trackInfo } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const AUTOPILOT = params.get('autopilot') === '1';
const LAPS = Math.max(1, Math.min(5, Number(params.get('laps') || 3)));

const input = createInput();
const audio = createAudio();
let race = createRace(1, LAPS);
let cards = null;
let lastBeep = '';
let lastTime = performance.now();

function reset(carIndex) {
  race = createRace(carIndex, LAPS);
  cards = null;
  lastBeep = '';
}

function beepFor(shown) {
  if (shown !== lastBeep) {
    audio.beep(shown === 'GO!');
    lastBeep = shown;
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (race.phase === 'title') {
    const pressed = input.pressed;
    input.pressed = null;
    if (pressed === 'Digit1') race.selectedCar = 0;
    if (pressed === 'Digit2') race.selectedCar = 1;
    if (pressed === 'Digit3') race.selectedCar = 2;
    if (input.clicked && cards) {
      const cx = input.clickX;
      const cy = input.clickY;
      const hit = cards.find((c) => cx >= c.x && cx <= c.x + c.w && cy >= c.y && cy <= c.y + c.h);
      if (hit) race.selectedCar = hit.index;
      input.clicked = false;
    }
    if (pressed === 'Enter' || AUTOPILOT) {
      audio.unlock();
      reset(race.selectedCar);
      startCountdown(race);
    }
  } else if (race.phase === 'countdown') {
    beepFor(race.countShown);
    raceStep(race, input, dt);
  } else if (race.phase === 'racing') {
    // Autopilot steers the player car with the same driver the rivals use,
    // so a headless play-test runs a real race.
    let ctl = input;
    if (AUTOPILOT) {
      ctl = driveRival(race.player, race.track, race.playerDist, dt, race.time, race.cars);
    }
    raceStep(race, ctl, dt);
    audio.setEngine(Math.abs(race.player.speed), race.player.spec.topSpeed, true);
    audio.setSkid(race.player.skidding);
  } else if (race.phase === 'finished') {
    audio.setEngine(0, 1, false);
    audio.setSkid(false);
    const pressed = input.pressed;
    input.pressed = null;
    if (pressed === 'KeyR') {
      reset(race.selectedCar);
      startCountdown(race);
    }
    if (pressed === 'KeyT') reset(race.selectedCar);
  }

  // R restarts mid-race too.
  if (race.phase === 'racing' && input.pressed === 'KeyR') {
    input.pressed = null;
    reset(race.selectedCar);
    startCountdown(race);
  }

  cards = render(ctx, race);
  requestAnimationFrame(frame);
}

canvas.addEventListener('click', (e) => {
  const r = canvas.getBoundingClientRect();
  input.clickX = (e.clientX - r.left) * (canvas.width / r.width);
  input.clickY = (e.clientY - r.top) * (canvas.height / r.height);
  input.clicked = true;
  audio.unlock();
});
window.addEventListener('keydown', () => audio.unlock(), { once: true });

// Expose the live state for play-testing: laps, position, fuel, phase.
window.__race = {
  get state() {
    return {
      phase: race.phase,
      lap: race.playerLap,
      laps: race.laps,
      position: race.player.position,
      speed: Math.round(Math.abs(race.player.speed) * 0.55),
      fuel: Math.round(race.player.fuel),
      raceTime: race.raceTime,
      bestLap: race.bestLap,
    };
  },
};

requestAnimationFrame(frame);

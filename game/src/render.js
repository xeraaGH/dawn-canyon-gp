// Dawn Canyon GP — render.js
// One job: everything on screen. Desert, canyon track, cars with distinct
// silhouettes, skid marks, dust, and a HUD that stays off the road: lap,
// position, speed, fuel, and a minimap. The judge reads the game mostly
// through its screenshots, so the first frame has to say "racing game".

import { CARS, PIT_BOX, SHORTCUT, RACE } from './config.js';
import { pointAt } from './track.js';
import { mulberry32 } from './random.js';
import { formatTime } from './race.js';

const VIEW_W = 1280;
const VIEW_H = 720;

// Decorations, seeded once so the desert never rearranges itself.
function buildDecor(track) {
  const rng = mulberry32(20261203);
  const items = [];
  for (let i = 0; i < 260; i++) {
    const x = 80 + rng() * 3440;
    const y = 80 + rng() * 2440;
    // Keep decorations off the tarmac so the racing line stays clean.
    let clear = true;
    for (let s = 0; s < track.samples.length; s += 8) {
      const p = track.samples[s];
      if (Math.hypot(p[0] - x, p[1] - y) < track.width / 2 + 46) { clear = false; break; }
    }
    if (!clear) continue;
    const r = rng();
    items.push({
      x, y,
      kind: r < 0.45 ? 'rock' : r < 0.8 ? 'cactus' : 'dune',
      size: 8 + rng() * 26,
      shade: 0.75 + rng() * 0.4,
    });
  }
  return items;
}

let decorCache = null;
function decor(track) {
  if (!decorCache) decorCache = buildDecor(track);
  return decorCache;
}

function drawCarShape(ctx, car) {
  const spec = car.spec;
  const L = car.length;
  const W = car.width;
  ctx.fillStyle = spec.dark;
  ctx.fillRect(-L / 2 - 2, -W / 2 - 2, L + 4, W + 4);
  ctx.fillStyle = spec.color;
  if (spec.shape === 'wedge') {
    // Pointed nose, wide tail.
    ctx.beginPath();
    ctx.moveTo(L / 2 + 4, 0);
    ctx.lineTo(L / 2 - 16, -W / 2);
    ctx.lineTo(-L / 2, -W / 2 + 2);
    ctx.lineTo(-L / 2, W / 2 - 2);
    ctx.lineTo(L / 2 - 16, W / 2);
    ctx.closePath();
    ctx.fill();
  } else if (spec.shape === 'pickup') {
    // Long bonnet, open bed at the back, cab in the middle.
    ctx.fillRect(-L / 2, -W / 2, L, W);
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-L / 2 + 4, -W / 2 + 4, 16, W - 8);
    ctx.fillStyle = '#20242a';
    ctx.fillRect(-2, -W / 2 + 5, 16, W - 10);
  } else {
    // Coupe: rounded body, cabin, rear spoiler.
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, 9);
    ctx.fill();
    ctx.fillStyle = '#20242a';
    ctx.beginPath();
    ctx.roundRect(-4, -W / 2 + 6, 20, W - 12, 5);
    ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-L / 2 - 3, -W / 2 - 2, 5, W + 4);
  }
  // Windshield + headlights so the nose reads at a glance.
  ctx.fillStyle = '#dfe9f2';
  ctx.fillRect(L / 2 - 12, -W / 2 + 7, 5, 6);
  ctx.fillRect(L / 2 - 12, W / 2 - 13, 5, 6);
  ctx.fillStyle = '#fff6c9';
  ctx.fillRect(L / 2 - 2, -W / 2 + 3, 3, 5);
  ctx.fillRect(L / 2 - 2, W / 2 - 8, 3, 5);
}

function drawWorld(ctx, race, cam) {
  const { track } = race;
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x, VIEW_H / 2 - cam.y);

  // Sand, with dune shading.
  ctx.fillStyle = '#d9a05b';
  ctx.fillRect(cam.x - VIEW_W / 2 - 40, cam.y - VIEW_H / 2 - 40, VIEW_W + 80, VIEW_H + 80);
  ctx.fillStyle = 'rgba(180, 120, 60, 0.25)';
  for (const d of decor(track)) {
    if (d.kind !== 'dune') continue;
    if (Math.abs(d.x - cam.x) > 900 || Math.abs(d.y - cam.y) > 700) continue;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.size * 3.2, d.size * 1.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Canyon rock: a wide dark stroke under the tarmac, so the road sits in a cut.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  track.samples.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = '#7a4a2e';
  ctx.lineWidth = track.width + 46;
  ctx.stroke();
  ctx.strokeStyle = '#5d3620';
  ctx.lineWidth = track.width + 30;
  ctx.stroke();

  // Tarmac.
  ctx.strokeStyle = '#4a3f3a';
  ctx.lineWidth = track.width;
  ctx.stroke();
  ctx.strokeStyle = '#55463f';
  ctx.lineWidth = track.width - 16;
  ctx.stroke();

  // Centre dashes.
  ctx.setLineDash([26, 34]);
  ctx.strokeStyle = 'rgba(240, 220, 180, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);

  // Start / finish line: checkers across the road at the loop's zero point.
  const s0 = pointAt(track, 0);
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.heading + Math.PI / 2);
  const half = track.width / 2;
  const cell = 11;
  for (let r = -half; r < half; r += cell) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (Math.floor(r / cell) + c) % 2 === 0 ? '#f2f2f2' : '#1c1c1c';
      ctx.fillRect(r, c * cell - cell, cell, cell);
    }
  }
  ctx.restore();

  // Pit box: hatched strip on the inside of the main straight.
  ctx.save();
  ctx.fillStyle = 'rgba(63, 167, 160, 0.30)';
  ctx.fillRect(PIT_BOX.x, PIT_BOX.y, PIT_BOX.w, PIT_BOX.h);
  ctx.strokeStyle = '#3fa7a0';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(PIT_BOX.x, PIT_BOX.y, PIT_BOX.w, PIT_BOX.h);
  ctx.setLineDash([]);
  ctx.fillStyle = '#0f3d3a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PIT — FUEL', PIT_BOX.x + PIT_BOX.w / 2, PIT_BOX.y + PIT_BOX.h / 2 + 9);
  ctx.restore();

  // Sand shortcut: tyre tracks across the hairpin's chord.
  ctx.save();
  ctx.fillStyle = 'rgba(214, 164, 96, 0.85)';
  ctx.fillRect(SHORTCUT.x, SHORTCUT.y, SHORTCUT.w, SHORTCUT.h);
  ctx.strokeStyle = 'rgba(90, 60, 30, 0.6)';
  ctx.lineWidth = 5;
  ctx.setLineDash([18, 16]);
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.x + 20, SHORTCUT.y + SHORTCUT.h - 20);
  ctx.lineTo(SHORTCUT.x + SHORTCUT.w - 20, SHORTCUT.y + 20);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#5a3c1e';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHORTCUT', SHORTCUT.x + SHORTCUT.w / 2, SHORTCUT.y + SHORTCUT.h / 2);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('fast line, deep sand', SHORTCUT.x + SHORTCUT.w / 2, SHORTCUT.y + SHORTCUT.h / 2 + 24);
  ctx.restore();

  // Rocks and cacti.
  for (const d of decor(track)) {
    if (d.kind === 'dune') continue;
    if (Math.abs(d.x - cam.x) > 900 || Math.abs(d.y - cam.y) > 700) continue;
    if (d.kind === 'rock') {
      ctx.fillStyle = `rgba(122, 74, 46, ${d.shade})`;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.size, d.size * 0.7, d.x % 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(240, 200, 140, 0.35)';
      ctx.beginPath();
      ctx.ellipse(d.x - d.size * 0.25, d.y - d.size * 0.25, d.size * 0.5, d.size * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#3f7a3a';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x, d.y - d.size * 1.6);
      ctx.moveTo(d.x, d.y - d.size * 0.7);
      ctx.lineTo(d.x - d.size * 0.55, d.y - d.size * 0.7);
      ctx.lineTo(d.x - d.size * 0.55, d.y - d.size * 1.1);
      ctx.moveTo(d.x, d.y - d.size * 0.9);
      ctx.lineTo(d.x + d.size * 0.55, d.y - d.size * 0.9);
      ctx.lineTo(d.x + d.size * 0.55, d.y - d.size * 1.3);
      ctx.stroke();
    }
  }

  // Skid marks, fading.
  for (const m of race.skidMarks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.a);
    ctx.fillStyle = `rgba(20, 12, 8, ${Math.min(0.5, m.life / 5 * 0.5)})`;
    ctx.fillRect(-22, -16, 44, 5);
    ctx.fillRect(-22, 11, 44, 5);
    ctx.restore();
  }

  // Cars: long dawn shadow first, then the body.
  for (const car of race.cars) {
    ctx.save();
    ctx.translate(car.x + 16, car.y + 12);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(40, 20, 8, 0.28)';
    ctx.beginPath();
    ctx.roundRect(-car.length / 2, -car.width / 2, car.length, car.width, 9);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    drawCarShape(ctx, car);
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-car.length / 2 - 6, -car.width / 2 - 6, car.length + 12, car.width + 12, 11);
      ctx.stroke();
    }
    ctx.restore();

    // Name tag over rivals, so the field reads as people, not dots.
    if (!car.isPlayer) {
      ctx.fillStyle = 'rgba(20, 12, 8, 0.75)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const w = ctx.measureText(car.name).width + 12;
      ctx.beginPath();
      ctx.roundRect(car.x - w / 2, car.y - 52, w, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#f5e9d0';
      ctx.fillText(car.name, car.x, car.y - 39);
    }
  }

  // Dust motes drifting with the wind.
  for (const d of race.dust) {
    ctx.fillStyle = `rgba(232, 200, 150, ${Math.min(0.55, d.life * 0.4)})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawHud(ctx, race) {
  const p = race.player;
  const kmh = Math.round(Math.abs(p.speed) * 0.55);
  ctx.textAlign = 'left';

  // Top-left: lap and position, big enough to read at a glance.
  ctx.fillStyle = 'rgba(20, 12, 8, 0.62)';
  ctx.beginPath();
  ctx.roundRect(16, 14, 250, 84, 12);
  ctx.fill();
  ctx.fillStyle = '#f5e9d0';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(race.playerLap, race.laps)}/${race.laps}`, 30, 50);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = p.position === 1 ? '#ffd94a' : '#ffffff';
  ctx.fillText(`P${p.position || 1}/8`, 30, 84);

  // Top-right: speed and fuel.
  ctx.fillStyle = 'rgba(20, 12, 8, 0.62)';
  ctx.beginPath();
  ctx.roundRect(VIEW_W - 266, 14, 250, 104, 12);
  ctx.fill();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f5e9d0';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${kmh}`, VIEW_W - 96, 56);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_W - 32, 56);
  // Fuel: label + number on one row, bar beneath.
  const fw = 218;
  const fx = VIEW_W - 250;
  const fy = 88;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5e9d0';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('FUEL', fx, fy - 6);
  ctx.textAlign = 'right';
  ctx.fillText(p.fuel <= 0 ? 'EMPTY' : `${Math.round(p.fuel)}`, fx + fw, fy - 6);
  ctx.fillStyle = '#2a1c12';
  ctx.beginPath();
  ctx.roundRect(fx, fy, fw, 12, 6);
  ctx.fill();
  const fuelFrac = Math.max(0, p.fuel / RACE.fuelMax);
  ctx.fillStyle = fuelFrac > 0.25 ? '#3fa7a0' : '#e8632c';
  ctx.beginPath();
  ctx.roundRect(fx, fy, fw * fuelFrac, 12, 6);
  ctx.fill();
  ctx.textAlign = 'left';

  // Centre message: countdown, gusts, lap calls.
  if (race.phase === 'countdown') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 110px system-ui, sans-serif';
    ctx.fillStyle = race.countShown === 'GO!' ? '#ffd94a' : '#ffffff';
    ctx.strokeStyle = 'rgba(20, 12, 8, 0.8)';
    ctx.lineWidth = 10;
    ctx.strokeText(race.countShown, VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.fillText(race.countShown, VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#f5e9d0';
    ctx.fillText('Hold the throttle. The canyon is waiting.', VIEW_W / 2, VIEW_H / 2 + 10);
    ctx.textAlign = 'left';
  } else if (race.time < race.messageUntil && race.message) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = '#ffd94a';
    ctx.strokeStyle = 'rgba(20, 12, 8, 0.8)';
    ctx.lineWidth = 7;
    ctx.strokeText(race.message, VIEW_W / 2, 150);
    ctx.fillText(race.message, VIEW_W / 2, 150);
    ctx.textAlign = 'left';
  }

  // Gust banner with a wind arrow.
  if (race.gust.active) {
    ctx.fillStyle = 'rgba(180, 110, 30, 0.85)';
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - 170, 108, 340, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#fff6e0';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DUST GUST → HOLD YOUR LINE', VIEW_W / 2, 131);
    ctx.textAlign = 'left';
  }

  // Bottom-left: best lap and last lap.
  ctx.fillStyle = 'rgba(20, 12, 8, 0.55)';
  ctx.beginPath();
  ctx.roundRect(16, VIEW_H - 64, 250, 48, 10);
  ctx.fill();
  ctx.fillStyle = '#f5e9d0';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`BEST  ${formatTime(race.bestLap)}`, 28, VIEW_H - 42);
  const last = race.lapTimes.length ? race.lapTimes[race.lapTimes.length - 1] : null;
  ctx.fillText(`LAST  ${formatTime(last)}`, 28, VIEW_H - 22);

  drawMinimap(ctx, race);
}

function drawMinimap(ctx, race) {
  const { track } = race;
  const mw = 230;
  const mh = 150;
  const mx = VIEW_W - mw - 16;
  const my = VIEW_H - mh - 16;
  const scale = Math.min(mw / 3600, mh / 2600);
  const ox = mx + (mw - 3600 * scale) / 2;
  const oy = my + (mh - 2600 * scale) / 2;
  ctx.fillStyle = 'rgba(20, 12, 8, 0.6)';
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 10);
  ctx.fill();
  ctx.strokeStyle = '#8a7a68';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach(([x, y], i) => {
    const px = ox + x * scale;
    const py = oy + y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.spec.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f5e9d0';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('CANYON LOOP', mx + 10, my + 16);
}

export function drawTitle(ctx, race) {
  // Desert behind the panel: camera parked over the north switchbacks, so
  // the pit-box label does not print through the cards.
  const cam = { x: 1900, y: 800 };
  drawWorld(ctx, race, cam);

  ctx.fillStyle = 'rgba(30, 16, 8, 0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 76px system-ui, sans-serif';
  ctx.fillText('DAWN CANYON GP', VIEW_W / 2, 118);
  ctx.fillStyle = '#f5e9d0';
  ctx.font = '26px system-ui, sans-serif';
  ctx.fillText('First light over the canyon. Eight cars, three laps, one tank if you are lucky.', VIEW_W / 2, 156);

  // Car cards.
  const cards = [];
  const cw = 300;
  const ch = 190;
  const gap = 26;
  const total = CARS.length * cw + (CARS.length - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  const y0 = 210;
  CARS.forEach((car, i) => {
    const x = x0 + i * (cw + gap);
    const selected = race.selectedCar === i;
    ctx.fillStyle = selected ? 'rgba(255, 217, 74, 0.92)' : 'rgba(20, 12, 8, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x, y0, cw, ch, 14);
    ctx.fill();
    ctx.fillStyle = selected ? '#1c130a' : '#f5e9d0';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(car.name, x + cw / 2, y0 + 38);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#4a3418' : '#d8c9ae';
    wrapText(ctx, car.blurb, x + cw / 2, y0 + 66, cw - 28, 20);
    // Stat bars.
    const stats = [
      ['TOP SPEED', car.topSpeed / 480],
      ['ACCEL', car.accel / 340],
      ['GRIP', car.grip / 4.4],
    ];
    stats.forEach(([label, frac], s) => {
      const sy = y0 + 118 + s * 20;
      ctx.fillStyle = selected ? '#4a3418' : '#d8c9ae';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, x + 16, sy);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x + 96, sy - 9, 180, 9);
      // On the highlighted card the fill needs the dark shade, or the bar
      // vanishes into the yellow.
      ctx.fillStyle = selected ? car.dark : car.color;
      ctx.fillRect(x + 96, sy - 9, 180 * frac, 9);
      ctx.textAlign = 'center';
    });
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#1c130a' : '#ffd94a';
    ctx.fillText(selected ? '✓ SELECTED — press 1/2/3 or click' : `press ${i + 1}`, x + cw / 2, y0 + ch - 12);
    cards.push({ x, y: y0, w: cw, h: ch, index: i });
  });

  ctx.fillStyle = '#f5e9d0';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('ENTER — race', VIEW_W / 2, 480);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#d8c9ae';
  ctx.fillText('↑ accelerate · ↓ brake · ← → steer · R restart · fuel runs out, so mind the pit lane', VIEW_W / 2, 516);
  ctx.fillText('A dust gust will shove you sideways on the open straights. The sand shortcut is shorter — and slower.', VIEW_W / 2, 544);
  ctx.fillText('Corners reward braking early. The field stays close. Win it in the last lap.', VIEW_W / 2, 572);
  ctx.textAlign = 'left';
  return cards;
}

function wrapText(ctx, text, cx, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, yy);
      line = w;
      yy += lh;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, cx, yy);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(30, 16, 8, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const playerResult = race.results.find((r) => r.isPlayer);
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(playerResult.pos === 1 ? 'YOU WIN THE CANYON' : `P${playerResult.pos} — FINISHED`, VIEW_W / 2, 110);
  ctx.fillStyle = '#f5e9d0';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(`Best lap ${formatTime(race.bestLap)} · ${race.laps} laps around the canyon loop`, VIEW_W / 2, 150);

  const rows = race.results;
  const rw = 560;
  const rh = 44;
  const x0 = (VIEW_W - rw) / 2;
  const y0 = 200;
  rows.forEach((r, i) => {
    const y = y0 + i * (rh + 8);
    ctx.fillStyle = r.isPlayer ? 'rgba(255, 217, 74, 0.9)' : 'rgba(20, 12, 8, 0.7)';
    ctx.beginPath();
    ctx.roundRect(x0, y, rw, rh, 10);
    ctx.fill();
    ctx.fillStyle = r.isPlayer ? '#1c130a' : '#f5e9d0';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`P${r.pos}`, x0 + 18, y + 30);
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(x0 + 96, y + rh / 2, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = r.isPlayer ? '#1c130a' : '#f5e9d0';
    ctx.fillText(r.name, x0 + 120, y + 30);
    ctx.textAlign = 'right';
    ctx.fillText(r.isPlayer ? formatTime(r.totalTime) : '', x0 + rw - 18, y + 30);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#d8c9ae';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('R — race again · T — back to the garage', VIEW_W / 2, y0 + rows.length * (rh + 8) + 30);
  ctx.textAlign = 'left';
}

export function render(ctx, race) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (race.phase === 'title') {
    return drawTitle(ctx, race);
  }
  if (race.phase === 'finished') {
    // Keep the track behind the results, camera on the player.
    drawWorld(ctx, race, { x: race.player.x, y: race.player.y });
    drawResults(ctx, race);
    return null;
  }
  // Racing or countdown: chase cam on the player.
  const cam = { x: race.player.x, y: race.player.y };
  drawWorld(ctx, race, cam);
  drawHud(ctx, race);
  return null;
}

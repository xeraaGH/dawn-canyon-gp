// Dawn Canyon GP — config.js
// One job: every tunable number in one place. Track shape, car roster,
// race rules, fuel and dust-gust tuning. Nothing here draws or steps physics.

export const WORLD = { width: 3600, height: 2600 };

// Canyon loop, clockwise. Long start straight along the bottom, a hairpin
// at the east end, switchbacks climbing the north wall, a fast sweeper home.
export const TRACK_POINTS = [
  [420, 2080], [1150, 2130], [2050, 2100], [2750, 1980],
  [3180, 1780], [3220, 1480], [2960, 1280], [2680, 1180],
  [2880, 920], [2620, 620], [2080, 470], [1500, 480],
  [1020, 640], [760, 940], [620, 1340], [480, 1720],
];

export const TRACK_WIDTH = 176;
export const TRACK_SAMPLES = 1400;

// Pit box: a marked strip on the inside of the start straight. Drive through
// it slow and the tank fills. It sits on sand, so the stop costs time.
export const PIT_BOX = { x: 820, y: 1870, w: 980, h: 150 };

// Sand shortcut: a chord that cuts the east hairpin. Shorter, but deep sand
// eats speed and fuel. Marked on the ground with tyre tracks.
export const SHORTCUT = { x: 2740, y: 1290, w: 420, h: 560 };

export const RACE = {
  laps: 3,
  rivals: 7,
  fuelMax: 100,
  fuelDrain: 2.6, // per second at full throttle, on tarmac: three laps need a pit stop
  fuelDrainSand: 1.6, // multiplier on sand / in the shortcut
  fuelLowAt: 25,
  pitRefuelRate: 45, // per second, only while slow in the pit box
  pitMaxSpeed: 130,
  emptyMaxSpeed: 42,
  gustEvery: 22, // seconds between gusts
  gustLength: 7,
  gustForce: 150, // lateral push, units / s^2
};

// Three cars that genuinely drive differently. Pick on the title screen.
export const CARS = [
  {
    id: 'dune',
    name: 'Dune Runner',
    blurb: 'Balanced. Forgiving on the sand, steady everywhere.',
    color: '#e8632c',
    dark: '#8f3410',
    topSpeed: 430,
    accel: 300,
    grip: 3.4,
    brake: 520,
    shape: 'coupe',
  },
  {
    id: 'sidewinder',
    name: 'Sidewinder',
    blurb: 'Fastest on the straight, loosest in the corners. Drift it.',
    color: '#f2c230',
    dark: '#8a6d0d',
    topSpeed: 480,
    accel: 275,
    grip: 2.5,
    brake: 470,
    shape: 'wedge',
  },
  {
    id: 'mesa',
    name: 'Mesa Hauler',
    blurb: 'Grips like it is bolted down. Slower top end, quicker out.',
    color: '#3fa7a0',
    dark: '#1d5c57',
    topSpeed: 395,
    accel: 340,
    grip: 4.4,
    brake: 560,
    shape: 'pickup',
  },
];

export const RIVAL_COLORS = [
  '#c93b4a', '#7d5fd0', '#4a90d9', '#69b34c',
  '#d97fb0', '#e08a3c', '#8a8f96',
];

export const RIVAL_NAMES = [
  'Vex', 'Mara', 'Kito', 'Sable', 'Rook', 'Inez', 'Dario',
];

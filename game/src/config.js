// Every tuning number and colour in one place. The pitch is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the stands. */
export const PITCH = { x: 96, y: 96, w: 1088, h: 528 };

/** Goal mouths: centred on the left and right pitch edges. */
export const GOAL = { mouth: 150, depth: 36 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match is two halves of this many seconds. */
export const HALF_SECONDS = 90;
export const GOAL_PAUSE_SECONDS = 2.4;
export const HALFTIME_SECONDS = 3.5;

export const BALL = {
  radius: 9,
  friction: 0.35, // per-second velocity decay while rolling
  stopSpeed: 12,
  shootSpeed: 780,
  passSpeed: 520,
  dribbleSpeed: 300,
  trapRadius: 26,
};

export const PLAYER = {
  radius: 15,
  runSpeed: 265,
  sprintSpeed: 345,
  accel: 2400,
  staminaDrain: 26, // per second while sprinting
  staminaRegen: 13, // per second while not sprinting
  tackleRange: 24,
  tackleCooldown: 0.9,
};

export const TEAMS = [
  { name: 'AZURE', short: 'AZU', kit: '#2f7fe0', trim: '#bfe0ff', keeper: '#f2c94c' },
  { name: 'EMBER', short: 'EMB', kit: '#e04b2f', trim: '#ffd2c2', keeper: '#37c978' },
];

/** Formation home spots, as fractions of the pitch (x from the team's own goal, y across). */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.26, y: 0.26 },
  { role: 'DF', x: 0.26, y: 0.74 },
  { role: 'MF', x: 0.48, y: 0.5 },
  { role: 'FW', x: 0.68, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0d1f14',
  stand: '#12291a',
  crowdA: '#d8c9a3',
  crowdB: '#7fb3d5',
  crowdC: '#e07a5f',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  net: 'rgba(255,255,255,0.55)',
  ball: '#f5f5f0',
  ballMark: '#22242a',
  shadow: 'rgba(0,0,0,0.28)',
  panel: 'rgba(10,18,14,0.88)',
  text: '#f2f5f0',
  muted: '#a8b8ac',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-cup.best';

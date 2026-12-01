// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  accel: 2400,
  maxSpeed: 360,
  damping: 3.2,
  fireInterval: 0.125,
  invulnerable: 2.0,
};

export const BULLET = { speed: 780, life: 0.85, radius: 4 };

export const LIVES = 3;

export const ENEMY = {
  rock: { hp: 1, speed: 95, radius: 22, score: 5, orbs: 1, weight: 1 },
  dart: { hp: 1, speed: 175, radius: 15, score: 10, orbs: 2, weight: 2 },
  split: { hp: 3, speed: 70, radius: 30, score: 15, orbs: 2, weight: 3 },
};

/** Wave n fields a budget of points spent on enemies; darts join from wave 1, splitters from wave 2. */
export const WAVE = {
  budget: (wave) => 6 + 4 * wave,
  spawnInterval: (wave) => Math.max(0.28, 0.85 - wave * 0.05),
  clearBonus: (wave) => 25 * wave + 50,
  betweenWaves: 1.8,
};

export const ORB = {
  salvageValue: 10,
  goldValue: 50,
  magnetRadius: 120,
  collectRadius: 28,
  life: 9,
  comboWindow: 3.5,
  comboStep: 5,
  comboMax: 8,
};

export const NEAR_MISS_RADIUS = 54;
export const NEAR_MISS_POINTS = 5;

export const POOLS = { bullets: 96, enemies: 64, orbs: 96, particles: 320, texts: 32 };

export const PALETTE = {
  spaceTop: '#070a1c',
  spaceBottom: '#0d1330',
  nebulaA: 'rgba(88, 60, 180, 0.20)',
  nebulaB: 'rgba(20, 140, 160, 0.16)',
  nebulaC: 'rgba(190, 60, 120, 0.12)',
  star: '#dfe8ff',
  player: '#5fe8ff',
  playerCore: '#eafcff',
  bullet: '#ffe9a8',
  rock: '#ff7a6b',
  rockDark: '#a03a30',
  dart: '#ffcf4d',
  split: '#c77dff',
  splitCore: '#f3e8ff',
  salvage: '#39e6a3',
  gold: '#ffd94d',
  text: '#eef1f5',
  muted: '#8b93a3',
  danger: '#ff5d5d',
  panel: 'rgba(10, 14, 30, 0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'voidlight-salvage.best';
export const MUTE_KEY = 'voidlight-salvage.muted';

// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (flee the nearest
// hazard, chase the nearest salvage, aim at the nearest enemy), so the frame is what a real game
// looks like and the same seed always gives the same frame. The end scene's pilot never flees,
// so it is caught out once the waves speed up, as a hurried player is.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const WAVE_SECONDS = 60;
const END_LIMIT_SECONDS = 600;
/** After the fatal hit, seconds of harmless settling so floating texts fade before the frame. */
const END_SETTLE_SECONDS = 1.5;

/** The autopilot's move: flee hazards closer than this, otherwise chase salvage. */
const FLEE_RADIUS = 180;

function nearest(state, pool, kind) {
  const player = state.player;
  let found = null;
  let foundD2 = Infinity;
  for (const item of pool) {
    if (!item.active) continue;
    if (kind !== undefined && item.kind !== kind) continue;
    const dx = item.x - player.x;
    const dy = item.y - player.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < foundD2) {
      foundD2 = d2;
      found = item;
    }
  }
  return found === null ? null : { item: found, d2: foundD2 };
}

function autopilot(state, reckless) {
  const player = state.player;
  const threat = nearest(state, state.enemies);
  const orb = nearest(state, state.orbs);
  let mx = 0;
  let my = 0;
  if (reckless) {
    // A reckless pilot rams the nearest hazard instead of dodging it: it dies young.
    if (threat !== null) {
      const d = Math.sqrt(threat.d2) || 1;
      mx = (threat.item.x - player.x) / d;
      my = (threat.item.y - player.y) / d;
    }
  } else if (threat !== null && threat.d2 < FLEE_RADIUS * FLEE_RADIUS) {
    // Flee, with a sideways bias so the ship circles instead of backing into a wall.
    const d = Math.sqrt(threat.d2) || 1;
    mx = (player.x - threat.item.x) / d;
    my = (player.y - threat.item.y) / d + 0.5;
  } else if (orb !== null) {
    const d = Math.sqrt(orb.d2) || 1;
    mx = (orb.item.x - player.x) / d;
    my = (orb.item.y - player.y) / d;
  } else {
    mx = (FIELD.width / 2 - player.x) / FIELD.width;
    my = (FIELD.height / 2 - player.y) / FIELD.height;
  }
  const length = Math.hypot(mx, my) || 1;
  mx /= length;
  my /= length;
  const target = threat === null ? orb : threat.item;
  const aimX = target === null ? player.x : target.x;
  const aimY = target === null ? player.y - 100 : target.y;
  return { mx, my, aimX, aimY, firing: target !== null };
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilot(world.state, false), true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const reckless = name === 'end';
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'wave' ? WAVE_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state, reckless), false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  if (over) {
    // Let the death burst and floating scores fade before the frame is taken.
    world.state.player.invulnerable = 0;
    const idle = { mx: 0, my: 0, aimX: world.state.player.x, aimY: world.state.player.y - 100, firing: false };
    for (let index = 0; index < END_SETTLE_SECONDS / STEP; index += 1) {
      world.step(STEP, idle, true);
    }
  }
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}

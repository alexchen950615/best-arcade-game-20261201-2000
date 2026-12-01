// The game's rules and state, with no drawing and no browser in it: the salvage ship, its
// bullets, three kinds of void hazard, salvage orbs, waves, combo scoring and lives. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// (sounds, announcements) without the world knowing about screens or sound. The pools are
// allocated once, at boot; nothing here allocates after createWorld returns.
import {
  BULLET,
  ENEMY,
  FIELD,
  LIVES,
  NEAR_MISS_POINTS,
  NEAR_MISS_RADIUS,
  ORB,
  PLAYER,
  POOLS,
  WAVE,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_PICKUP = 4;
export const EVENT_WAVE_CLEAR = 8;
export const EVENT_WAVE_START = 16;
export const EVENT_NEAR_MISS = 32;
export const EVENT_KILL = 64;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: PLAYER.radius,
    invulnerable: 0,
    fireCooldown: 0,
    thrusting: false,
  };

  const bullets = [];
  for (let i = 0; i < POOLS.bullets; i += 1) {
    bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }
  const enemies = [];
  for (let i = 0; i < POOLS.enemies; i += 1) {
    enemies.push({
      active: false,
      kind: 'rock',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      hp: 1,
      radius: 20,
      angle: 0,
      spin: 0,
      hitFlash: 0,
      nearMissed: false,
      verts: [1, 1, 1, 1, 1, 1, 1, 1],
    });
  }
  const orbs = [];
  for (let i = 0; i < POOLS.orbs; i += 1) {
    orbs.push({ active: false, kind: 'salvage', x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }
  const particles = [];
  for (let i = 0; i < POOLS.particles; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff', drag: 2 });
  }
  const texts = [];
  for (let i = 0; i < POOLS.texts; i += 1) {
    texts.push({ active: false, x: 0, y: 0, life: 0, text: '', color: '#ffffff', size: 16 });
  }
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      layer: 1 + Math.floor(random() * 3),
      size: 0.6 + random() * 1.6,
      phase: random() * Math.PI * 2,
    });
  }
  const nebulae = [];
  const nebulaColors = ['A', 'B', 'C', 'A', 'B'];
  for (let i = 0; i < 5; i += 1) {
    nebulae.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      radius: 180 + random() * 220,
      color: nebulaColors[i],
    });
  }

  const state = {
    player,
    bullets,
    enemies,
    orbs,
    particles,
    texts,
    stars,
    nebulae,
    score: 0,
    lives: LIVES,
    wave: 0,
    waveState: 'intro',
    waveTimer: 0,
    spawnQueue: [],
    spawnTimer: 0,
    combo: 0,
    comboTimer: 0,
    comboMult: 1,
    kills: 0,
    orbsCollected: 0,
    shotsFired: 0,
    shotsHit: 0,
    shake: 0,
    banner: null,
    elapsed: 0,
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function addText(x, y, text, color, size) {
    const slot = free(texts);
    if (slot === null) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.life = 1.1;
    slot.text = text;
    slot.color = color;
    slot.size = size;
  }

  function burst(x, y, color, count, speed, size) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const velocity = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * velocity;
      p.vy = Math.sin(angle) * velocity;
      p.maxLife = 0.4 + random() * 0.5;
      p.life = p.maxLife;
      p.size = size * (0.6 + random() * 0.8);
      p.color = color;
      p.drag = 2.5;
    }
  }

  function buildQueue(wave) {
    const queue = [];
    let budget = WAVE.budget(wave);
    const kinds = ['rock'];
    if (wave >= 1) kinds.push('dart');
    if (wave >= 2) kinds.push('split');
    while (budget > 0) {
      const kind = kinds[Math.floor(random() * kinds.length)];
      const cost = ENEMY[kind].weight;
      if (cost > budget && queue.length > 0) break;
      queue.push(kind);
      budget -= cost;
    }
    // Interleave so the wave never opens with three splitters in a row.
    for (let i = queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = queue[i];
      queue[i] = queue[j];
      queue[j] = tmp;
    }
    return queue;
  }

  function startWave(wave) {
    state.wave = wave;
    state.spawnQueue = buildQueue(wave);
    state.waveState = 'intro';
    state.waveTimer = 1.2;
    state.spawnTimer = 0.6;
    state.banner = { title: `WAVE ${wave}`, sub: wave === 1 ? 'Salvage what falls. Dodge the rest.' : '', timer: 1.2 };
    return EVENT_WAVE_START;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = -Math.PI / 2;
    player.invulnerable = 0;
    player.fireCooldown = 0;
    for (const pool of [bullets, enemies, orbs, particles, texts]) {
      for (const item of pool) item.active = false;
    }
    state.score = 0;
    state.lives = LIVES;
    state.combo = 0;
    state.comboTimer = 0;
    state.comboMult = 1;
    state.kills = 0;
    state.orbsCollected = 0;
    state.shotsFired = 0;
    state.shotsHit = 0;
    state.shake = 0;
    state.elapsed = 0;
    state.banner = null;
    startWave(1);
  }

  function spawnEnemy(kind) {
    const enemy = free(enemies);
    if (enemy === null) return;
    const spec = ENEMY[kind];
    // Pick an edge point at least 260px from the ship, a few tries at most.
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const edge = Math.floor(random() * 4);
      if (edge === 0) {
        x = random() * FIELD.width;
        y = -40;
      } else if (edge === 1) {
        x = FIELD.width + 40;
        y = random() * FIELD.height;
      } else if (edge === 2) {
        x = random() * FIELD.width;
        y = FIELD.height + 40;
      } else {
        x = -40;
        y = random() * FIELD.height;
      }
      if (dist2(x, y, player.x, player.y) > 260 * 260) break;
    }
    enemy.active = true;
    enemy.kind = kind;
    enemy.x = x;
    enemy.y = y;
    const inward = Math.atan2(FIELD.height / 2 - y, FIELD.width / 2 - x);
    const heading = inward + (random() - 0.5) * 1.2;
    const speed = spec.speed * (0.85 + random() * 0.3) * (1 + (state.wave - 1) * 0.04);
    enemy.vx = Math.cos(heading) * speed;
    enemy.vy = Math.sin(heading) * speed;
    enemy.hp = spec.hp;
    enemy.radius = spec.radius;
    enemy.angle = random() * Math.PI * 2;
    enemy.spin = (random() - 0.5) * 2.4;
    enemy.hitFlash = 0;
    enemy.nearMissed = false;
    for (let i = 0; i < enemy.verts.length; i += 1) enemy.verts[i] = 0.75 + random() * 0.45;
  }

  function dropOrbs(x, y, kind) {
    const spec = ENEMY[kind];
    for (let i = 0; i < spec.orbs; i += 1) {
      const orb = free(orbs);
      if (orb === null) return;
      orb.active = true;
      orb.kind = 'salvage';
      orb.x = x;
      orb.y = y;
      const angle = random() * Math.PI * 2;
      orb.vx = Math.cos(angle) * (40 + random() * 80);
      orb.vy = Math.sin(angle) * (40 + random() * 80);
      orb.life = ORB.life;
    }
    if (kind === 'split') {
      const gold = free(orbs);
      if (gold !== null) {
        gold.active = true;
        gold.kind = 'gold';
        gold.x = x;
        gold.y = y;
        gold.vx = (random() - 0.5) * 60;
        gold.vy = (random() - 0.5) * 60;
        gold.life = ORB.life;
      }
    }
  }

  function killEnemy(enemy, awardScore) {
    enemy.active = false;
    state.kills += 1;
    const colors = { rock: '#ff7a6b', dart: '#ffcf4d', split: '#c77dff' };
    burst(enemy.x, enemy.y, colors[enemy.kind], enemy.kind === 'split' ? 26 : 14, 260, 3.5);
    if (awardScore) state.score += ENEMY[enemy.kind].score;
    dropOrbs(enemy.x, enemy.y, enemy.kind);
    if (enemy.kind === 'split') {
      for (let i = 0; i < 2; i += 1) {
        const child = free(enemies);
        if (child === null) break;
        const spec = ENEMY.rock;
        child.active = true;
        child.kind = 'rock';
        child.x = enemy.x + (random() - 0.5) * 30;
        child.y = enemy.y + (random() - 0.5) * 30;
        const angle = random() * Math.PI * 2;
        child.vx = Math.cos(angle) * spec.speed;
        child.vy = Math.sin(angle) * spec.speed;
        child.hp = spec.hp;
        child.radius = spec.radius;
        child.angle = random() * Math.PI * 2;
        child.spin = (random() - 0.5) * 2.4;
        child.hitFlash = 0;
        child.nearMissed = false;
        for (let v = 0; v < child.verts.length; v += 1) child.verts[v] = 0.75 + random() * 0.45;
      }
    }
  }

  function fireBullet() {
    const bullet = free(bullets);
    if (bullet === null) return;
    const nose = player.radius + 8;
    bullet.active = true;
    bullet.x = player.x + Math.cos(player.angle) * nose;
    bullet.y = player.y + Math.sin(player.angle) * nose;
    bullet.vx = Math.cos(player.angle) * BULLET.speed + player.vx * 0.4;
    bullet.vy = Math.sin(player.angle) * BULLET.speed + player.vy * 0.4;
    bullet.life = BULLET.life;
    state.shotsFired += 1;
    burst(bullet.x, bullet.y, '#ffe9a8', 2, 90, 2);
  }

  /**
   * One fixed step. `input` is { mx, my, aimX, aimY, firing }. With `harmless` set (the title
   * screen's backdrop) the ship flies and shoots and things explode, but nothing can hurt it and
   * nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.8);
    if (state.banner !== null) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0) state.banner = null;
    }

    // --- player ---
    const mx = input.mx ?? 0;
    const my = input.my ?? 0;
    player.vx += mx * PLAYER.accel * dt;
    player.vy += my * PLAYER.accel * dt;
    const damp = Math.max(0, 1 - PLAYER.damping * dt);
    player.vx *= damp;
    player.vy *= damp;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > PLAYER.maxSpeed) {
      player.vx = (player.vx / speed) * PLAYER.maxSpeed;
      player.vy = (player.vy / speed) * PLAYER.maxSpeed;
    }
    player.x = Math.min(FIELD.width - player.radius - 8, Math.max(player.radius + 8, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - player.radius - 8, Math.max(player.radius + 8, player.y + player.vy * dt));
    player.thrusting = mx !== 0 || my !== 0;
    const aimDx = (input.aimX ?? player.x) - player.x;
    const aimDy = (input.aimY ?? player.y) - player.y;
    if (aimDx * aimDx + aimDy * aimDy > 4) player.angle = Math.atan2(aimDy, aimDx);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.fireCooldown > 0) player.fireCooldown -= dt;
    if (input.firing && player.fireCooldown <= 0) {
      fireBullet();
      player.fireCooldown = PLAYER.fireInterval;
    }

    // --- waves ---
    if (state.waveState === 'intro') {
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) state.waveState = 'fighting';
    } else if (state.waveState === 'fighting') {
      if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnEnemy(state.spawnQueue.shift());
          state.spawnTimer = WAVE.spawnInterval(state.wave);
        }
      } else {
        let anyEnemy = false;
        for (const enemy of enemies) if (enemy.active) { anyEnemy = true; break; }
        if (!anyEnemy) {
          const bonus = WAVE.clearBonus(state.wave);
          if (!harmless) state.score += bonus;
          state.banner = { title: `WAVE ${state.wave} CLEAR`, sub: `+${bonus} salvage bonus`, timer: WAVE.betweenWaves };
          state.waveState = 'clear';
          state.waveTimer = WAVE.betweenWaves;
          events |= EVENT_WAVE_CLEAR;
        }
      }
    } else if (state.waveState === 'clear') {
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) events |= startWave(state.wave + 1);
    }

    // --- combo clock ---
    if (state.combo > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.comboMult = 1;
      }
    }

    // --- enemies ---
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      enemy.angle += enemy.spin * dt;
      if (enemy.hitFlash > 0) enemy.hitFlash -= dt;
      if (enemy.kind === 'dart') {
        const want = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        const have = Math.atan2(enemy.vy, enemy.vx);
        let turn = want - have;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        const limited = Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
        const heading = have + limited;
        const spd = Math.hypot(enemy.vx, enemy.vy);
        enemy.vx = Math.cos(heading) * spd;
        enemy.vy = Math.sin(heading) * spd;
      } else if (enemy.kind === 'split') {
        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        const d = Math.hypot(dx, dy) || 1;
        enemy.vx += (dx / d) * 26 * dt;
        enemy.vy += (dy / d) * 26 * dt;
      }
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      if (enemy.x < -90 || enemy.x > FIELD.width + 90 || enemy.y < -90 || enemy.y > FIELD.height + 90) {
        enemy.active = false;
      }
    }

    // --- bullets ---
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
        continue;
      }
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const rr = enemy.radius + BULLET.radius;
        if (dist2(bullet.x, bullet.y, enemy.x, enemy.y) > rr * rr) continue;
        bullet.active = false;
        state.shotsHit += 1;
        enemy.hp -= 1;
        enemy.hitFlash = 0.09;
        burst(bullet.x, bullet.y, '#ffffff', 4, 160, 2);
        if (enemy.hp <= 0) {
          killEnemy(enemy, !harmless);
          events |= EVENT_KILL;
        }
        break;
      }
    }

    // --- orbs ---
    for (const orb of orbs) {
      if (!orb.active) continue;
      orb.life -= dt;
      if (orb.life <= 0) {
        orb.active = false;
        continue;
      }
      const d2 = dist2(orb.x, orb.y, player.x, player.y);
      if (d2 < ORB.magnetRadius * ORB.magnetRadius) {
        const d = Math.sqrt(d2) || 1;
        const pull = 900 * (1 - d / ORB.magnetRadius) + 200;
        orb.vx += ((player.x - orb.x) / d) * pull * dt;
        orb.vy += ((player.y - orb.y) / d) * pull * dt;
      }
      orb.vx *= Math.max(0, 1 - 1.6 * dt);
      orb.vy *= Math.max(0, 1 - 1.6 * dt);
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      if (d2 < ORB.collectRadius * ORB.collectRadius) {
        orb.active = false;
        if (harmless) continue;
        const value = (orb.kind === 'gold' ? ORB.goldValue : ORB.salvageValue) * state.comboMult;
        state.score += value;
        state.combo += 1;
        state.comboTimer = ORB.comboWindow;
        state.comboMult = Math.min(ORB.comboMax, 1 + Math.floor(state.combo / ORB.comboStep));
        state.orbsCollected += 1;
        addText(orb.x, orb.y - 12, `+${value}`, orb.kind === 'gold' ? '#ffd94d' : '#39e6a3', orb.kind === 'gold' ? 20 : 15);
        burst(orb.x, orb.y, orb.kind === 'gold' ? '#ffd94d' : '#39e6a3', 5, 120, 2);
        events |= EVENT_PICKUP;
      }
    }

    // --- near misses and hits ---
    if (!harmless) {
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const rr = enemy.radius + player.radius;
        const d2 = dist2(enemy.x, enemy.y, player.x, player.y);
        if (d2 < rr * rr) {
          if (player.invulnerable > 0) continue;
          enemy.active = false;
          burst(enemy.x, enemy.y, '#ff7a6b', 18, 300, 3.5);
          state.lives -= 1;
          state.combo = 0;
          state.comboMult = 1;
          player.invulnerable = PLAYER.invulnerable;
          state.shake = 0.5;
          addText(player.x, player.y - 30, 'HULL HIT!', '#ff5d5d', 22);
          // Mercy blast: clear everything touching the ship so the next second is survivable.
          for (const other of enemies) {
            if (other.active && dist2(other.x, other.y, player.x, player.y) < 150 * 150) {
              killEnemy(other, false);
            }
          }
          burst(player.x, player.y, '#5fe8ff', 22, 320, 3.5);
          events |= EVENT_HIT;
          if (state.lives <= 0) {
            events |= EVENT_OVER;
            break;
          }
          continue;
        }
        if (!enemy.nearMissed && d2 < NEAR_MISS_RADIUS * NEAR_MISS_RADIUS) {
          enemy.nearMissed = true;
          state.score += NEAR_MISS_POINTS;
          addText(enemy.x, enemy.y - 18, `CLOSE +${NEAR_MISS_POINTS}`, '#8b93a3', 13);
          events |= EVENT_NEAR_MISS;
        }
      }
    }

    // --- particles and floating text ---
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.max(0, 1 - p.drag * dt);
      p.vy *= Math.max(0, 1 - p.drag * dt);
    }
    for (const t of texts) {
      if (!t.active) continue;
      t.life -= dt;
      t.y -= 34 * dt;
      if (t.life <= 0) t.active = false;
    }

    return events;
  }

  reset();
  return { state, reset, step };
}

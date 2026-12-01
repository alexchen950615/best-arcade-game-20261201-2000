// Everything drawn: the starfield and nebulae, the ship, hazards, salvage, bullets and
// particles, then the HUD (score top-centre, lives top-left, wave top-right) and the four
// screens (title, play, paused, game over). The playfield is 1280x720 logical; the canvas
// scales it to the window and letterboxes, so the HUD never depends on the screen size.
import { FIELD, ORB, PALETTE, FONT } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const NEBULA_COLORS = {
  A: PALETTE.nebulaA,
  B: PALETTE.nebulaB,
  C: PALETTE.nebulaC,
};

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    scale = Math.min(width / FIELD.width, height / FIELD.height);
    offsetX = (width - FIELD.width * scale) / 2;
    offsetY = (height - FIELD.height * scale) / 2;
  }

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - offsetX) / scale,
      y: (clientY - rect.top - offsetY) / scale,
    };
  }

  function drawShip(ctx2d, x, y, angle, color, core, radius, flame) {
    ctx2d.save();
    ctx2d.translate(x, y);
    ctx2d.rotate(angle);
    if (flame) {
      ctx2d.fillStyle = '#ff9a3d';
      ctx2d.beginPath();
      ctx2d.moveTo(-radius * 0.7, 5);
      ctx2d.lineTo(-radius - 10 - Math.random() * 8, 0);
      ctx2d.lineTo(-radius * 0.7, -5);
      ctx2d.closePath();
      ctx2d.fill();
    }
    ctx2d.fillStyle = color;
    ctx2d.beginPath();
    ctx2d.moveTo(radius + 6, 0);
    ctx2d.lineTo(-radius * 0.8, radius * 0.75);
    ctx2d.lineTo(-radius * 0.4, 0);
    ctx2d.lineTo(-radius * 0.8, -radius * 0.75);
    ctx2d.closePath();
    ctx2d.fill();
    ctx2d.fillStyle = core;
    ctx2d.beginPath();
    ctx2d.arc(radius * 0.25, 0, radius * 0.28, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.restore();
  }

  function drawBackground(state, time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.spaceTop);
    gradient.addColorStop(1, PALETTE.spaceBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const px = state.player.x - FIELD.width / 2;
    const py = state.player.y - FIELD.height / 2;
    for (const nebula of state.nebulae) {
      const g = ctx.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius);
      g.addColorStop(0, NEBULA_COLORS[nebula.color]);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    for (const star of state.stars) {
      const drift = 0.02 * star.layer;
      const x = star.x - px * drift;
      const y = star.y - py * drift;
      if (x < 0 || x > FIELD.width || y < 0 || y > FIELD.height) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2 + star.phase);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = PALETTE.star;
      ctx.fillRect(x, y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawOrbs(state, time) {
    for (const orb of state.orbs) {
      if (!orb.active) continue;
      const blink = orb.life < 2 ? (Math.sin(time * 14) > 0 ? 1 : 0.35) : 1;
      ctx.globalAlpha = blink;
      const color = orb.kind === 'gold' ? PALETTE.gold : PALETTE.salvage;
      const size = orb.kind === 'gold' ? 11 : 8;
      ctx.save();
      ctx.translate(orb.x, orb.y);
      ctx.rotate(time * 2);
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.7, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  function drawEnemies(state) {
    for (const enemy of state.enemies) {
      if (!enemy.active) continue;
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      if (enemy.hitFlash > 0) {
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#ffffff';
      }
      if (enemy.kind === 'rock') {
        ctx.rotate(enemy.angle);
        ctx.fillStyle = enemy.hitFlash > 0 ? '#ffffff' : PALETTE.rock;
        ctx.strokeStyle = PALETTE.rockDark;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const r = enemy.radius * enemy.verts[i];
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(-enemy.radius * 0.25, -enemy.radius * 0.2, enemy.radius * 0.28, 0, Math.PI * 2);
        ctx.arc(enemy.radius * 0.3, enemy.radius * 0.3, enemy.radius * 0.18, 0, Math.PI * 2);
        ctx.fill();
      } else if (enemy.kind === 'dart') {
        ctx.rotate(Math.atan2(enemy.vy, enemy.vx));
        ctx.fillStyle = enemy.hitFlash > 0 ? '#ffffff' : PALETTE.dart;
        ctx.beginPath();
        ctx.moveTo(enemy.radius + 6, 0);
        ctx.lineTo(-enemy.radius, enemy.radius * 0.8);
        ctx.lineTo(-enemy.radius * 0.4, 0);
        ctx.lineTo(-enemy.radius, -enemy.radius * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#7a5b00';
        ctx.beginPath();
        ctx.arc(2, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.rotate(enemy.angle);
        ctx.fillStyle = enemy.hitFlash > 0 ? '#ffffff' : PALETTE.split;
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const r = enemy.radius;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = enemy.hitFlash > 0 ? '#ffffff' : PALETTE.splitCore;
        ctx.beginPath();
        ctx.arc(0, 0, enemy.radius * 0.3, 0, Math.PI * 2);
        ctx.fill();
        // Health pips: a splitter takes three hits.
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < enemy.hp; i += 1) {
          ctx.fillRect(-12 + i * 10, -enemy.radius - 12, 7, 4);
        }
      }
      ctx.restore();
    }
  }

  function drawBullets(state) {
    ctx.fillStyle = PALETTE.bullet;
    ctx.shadowColor = PALETTE.bullet;
    ctx.shadowBlur = 10;
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      const angle = Math.atan2(bullet.vy, bullet.vx);
      ctx.save();
      ctx.translate(bullet.x, bullet.y);
      ctx.rotate(angle);
      roundRect(ctx, -9, -2.5, 18, 5, 2.5);
      ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur = 0;
  }

  function drawPlayer(state, time) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.sin(time * 30) > 0) return; // blink while invulnerable
    drawShip(ctx, p.x, p.y, p.angle, PALETTE.player, PALETTE.playerCore, p.radius, p.thrusting);
    if (p.invulnerable > 0) {
      ctx.strokeStyle = 'rgba(95, 232, 255, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTexts(state) {
    ctx.textAlign = 'center';
    for (const t of state.texts) {
      if (!t.active) continue;
      ctx.globalAlpha = Math.min(1, t.life);
      ctx.font = `700 ${t.size}px ${FONT}`;
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state, best, muted) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Lives, top-left: little ships.
    for (let i = 0; i < state.lives; i += 1) {
      drawShip(ctx, 34 + i * 30, 34, 0, PALETTE.player, PALETTE.playerCore, 11, false);
    }
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('HULL', 24, 62);
    // Score, top-centre.
    ctx.textAlign = 'center';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(state.score).padStart(6, '0'), FIELD.width / 2, 44);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SCORE', FIELD.width / 2, 62);
    // Combo meter under the score.
    if (state.combo > 0) {
      const mult = state.comboMult;
      ctx.font = `800 17px ${FONT}`;
      ctx.fillStyle = mult >= 4 ? PALETTE.gold : PALETTE.salvage;
      ctx.fillText(`COMBO x${mult}  (${state.combo})`, FIELD.width / 2, 88);
      const width = 120 * Math.max(0, state.comboTimer / ORB.comboWindow);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(FIELD.width / 2 - 60, 94, 120, 4);
      ctx.fillStyle = mult >= 4 ? PALETTE.gold : PALETTE.salvage;
      ctx.fillRect(FIELD.width / 2 - 60, 94, width, 4);
    }
    // Wave, top-right.
    ctx.textAlign = 'right';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`WAVE ${state.wave}`, FIELD.width - 24, 42);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`BEST ${best}`, FIELD.width - 24, 62);
    // Bottom hints.
    ctx.textAlign = 'left';
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD / ARROWS move · MOUSE aim · HOLD CLICK / SPACE fire · P pause · M sound', 24, FIELD.height - 16);
    ctx.textAlign = 'right';
    ctx.fillText(muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', FIELD.width - 24, FIELD.height - 16);
    // Wave banner, centre.
    if (state.banner !== null) {
      const alpha = Math.min(1, state.banner.timer * 2);
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.font = `800 52px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.shadowColor = 'rgba(95, 232, 255, 0.8)';
      ctx.shadowBlur = 24;
      ctx.fillText(state.banner.title, FIELD.width / 2, FIELD.height / 2 - 60);
      ctx.shadowBlur = 0;
      if (state.banner.sub) {
        ctx.font = `600 18px ${FONT}`;
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(state.banner.sub, FIELD.width / 2, FIELD.height / 2 - 28);
      }
      ctx.globalAlpha = 1;
    }
  }

  function panel(x, y, width, height) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, width, height, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(95, 232, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(4, 6, 16, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = `800 64px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.shadowColor = 'rgba(95, 232, 255, 0.9)';
    ctx.shadowBlur = 30;
    ctx.fillText('VOIDLIGHT', FIELD.width / 2, 218);
    ctx.fillText('SALVAGE', FIELD.width / 2, 288);
    ctx.shadowBlur = 0;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillStyle = PALETTE.player;
    ctx.fillText('Shoot the void. Keep what falls. Don\'t get hit.', FIELD.width / 2, 330);
    panel(FIELD.width / 2 - 330, 372, 660, 148);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('WASD or ARROWS — fly the salvage ship', FIELD.width / 2, 408);
    ctx.fillText('MOUSE — aim · HOLD CLICK or SPACE — fire', FIELD.width / 2, 438);
    ctx.fillText('Catch green salvage for points · gold cores pay 5x', FIELD.width / 2, 468);
    ctx.fillText('Chain pickups to raise the combo · near misses pay too', FIELD.width / 2, 498);
    if (best > 0) {
      ctx.font = `700 18px ${FONT}`;
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(`BEST SCORE  ${best}`, FIELD.width / 2, 556);
    }
    ctx.font = `800 22px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
    ctx.globalAlpha = pulse;
    ctx.fillText('CLICK OR PRESS SPACE TO LAUNCH', FIELD.width / 2, 612);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 6, 16, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = `800 48px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or click to keep flying', FIELD.width / 2, FIELD.height / 2 + 28);
  }

  function drawOver(state, best, isNewBest) {
    ctx.fillStyle = 'rgba(10, 4, 8, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = `800 58px ${FONT}`;
    ctx.fillStyle = PALETTE.danger;
    ctx.shadowColor = 'rgba(255, 93, 93, 0.8)';
    ctx.shadowBlur = 26;
    ctx.fillText('SIGNAL LOST', FIELD.width / 2, 210);
    ctx.shadowBlur = 0;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Your salvage ship broke apart in the void.', FIELD.width / 2, 248);
    panel(FIELD.width / 2 - 260, 288, 520, 168);
    ctx.font = `800 44px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(state.score), FIELD.width / 2, 348);
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('FINAL SCORE', FIELD.width / 2, 372);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    const accuracy = state.shotsFired > 0 ? Math.round((state.shotsHit / state.shotsFired) * 100) : 0;
    ctx.fillText(`Wave ${state.wave}  ·  ${state.kills} destroyed  ·  ${state.orbsCollected} salvaged  ·  ${accuracy}% accuracy`, FIELD.width / 2, 414);
    if (isNewBest) {
      ctx.font = `800 20px ${FONT}`;
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText('★ NEW BEST SCORE ★', FIELD.width / 2, 444);
    } else {
      ctx.font = `600 15px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best score  ${best}`, FIELD.width / 2, 436);
    }
    ctx.font = `800 22px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
    ctx.globalAlpha = pulse;
    ctx.fillText('PRESS R OR CLICK TO FLY AGAIN', FIELD.width / 2, 540);
    ctx.globalAlpha = 1;
  }

  function draw(state, screen, best, isNewBest, muted) {
    resize();
    const time = performance.now() / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
    if (state.shake > 0) {
      const magnitude = state.shake * 14;
      ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
    }
    drawBackground(state, time);
    drawOrbs(state, time);
    drawEnemies(state);
    drawBullets(state);
    if (screen !== SCREEN_TITLE) drawPlayer(state, time);
    drawParticles(state);
    drawTexts(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(state, best, muted);
      drawPaused();
    } else if (screen === SCREEN_OVER) {
      drawHud(state, best, muted);
      drawOver(state, best, isNewBest);
    } else {
      drawHud(state, best, muted);
    }
  }

  window.addEventListener('resize', resize);
  resize();

  return { draw, toLogical };
}

/**
 * Zombie Survival Arena
 * Production architecture: pooled entities, spatial hash collisions,
 * delta-time loop, single-init input, full restart reset.
 */

// ─── Constants ───────────────────────────────────────────────────────────────
const STORAGE_KEYS = {
  HIGH_SCORE: 'zsa_highScore',
  SETTINGS: 'zsa_settings',
};

const GAME_STATE = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'gameOver',
};

const MAX_DELTA = 0.05;
const CELL_SIZE = 80;
const MIN_SPAWN_DIST_PLAYER = 180;
const MIN_SPAWN_DIST_ENEMY = 40;
const BOSS_WAVE_INTERVAL = 5;

const DIFFICULTY = {
  easy: { enemyHp: 0.7, enemyDmg: 0.7, spawnRate: 0.85, scoreMult: 0.8 },
  normal: { enemyHp: 1, enemyDmg: 1, spawnRate: 1, scoreMult: 1 },
  hard: { enemyHp: 1.3, enemyDmg: 1.2, spawnRate: 1.15, scoreMult: 1.25 },
  nightmare: { enemyHp: 1.8, enemyDmg: 1.5, spawnRate: 1.4, scoreMult: 1.5 },
};

const WEAPONS = [
  { id: 'pistol', name: 'Pistol', damage: 12, fireRate: 0.35, speed: 520, spread: 0.04, bullets: 1, pierce: 0, unlockLevel: 1 },
  { id: 'smg', name: 'SMG', damage: 8, fireRate: 0.1, speed: 600, spread: 0.08, bullets: 1, pierce: 0, unlockLevel: 3 },
  { id: 'shotgun', name: 'Shotgun', damage: 10, fireRate: 0.7, speed: 480, spread: 0.25, bullets: 6, pierce: 0, unlockLevel: 5 },
  { id: 'rifle', name: 'Rifle', damage: 28, fireRate: 0.55, speed: 750, spread: 0.02, bullets: 1, pierce: 1, unlockLevel: 8 },
  { id: 'plasma', name: 'Plasma', damage: 45, fireRate: 0.4, speed: 680, spread: 0.06, bullets: 2, pierce: 2, unlockLevel: 12 },
];

const POWERUP_TYPES = ['speed', 'damage', 'shield', 'magnet'];
const PICKUP_TYPES = ['health', 'powerup'];

/** Visual theme — wasteland dusk (canvas + particles) */
const THEME = {
  clear: '#14100e',
  grid: 'rgba(212, 148, 66, 0.07)',
  arenaBorder: 'rgba(196, 92, 58, 0.45)',
  bullet: '#e8b86d',
  bulletGlow: '#d49442',
  zombie: '#3d4a38',
  zombieFlash: '#e8dcc8',
  zombieEyes: '#c9a66b',
  zombieGlow: '#5c6e54',
  boss: '#4a2828',
  bossStroke: '#c45c3a',
  bossBar: '#c45c3a',
  playerBody: '#2e3642',
  playerGun: '#d49442',
  playerGlow: '#e8b86d',
  shield: 'rgba(201, 166, 107, 0.55)',
  hitParticle: '#c9a66b',
  deathParticle: '#6b5a48',
  bossDeath: '#c45c3a',
  healthPickup: '#c45c3a',
  powerups: { speed: '#7eb8a8', damage: '#c45c3a', shield: '#c9a66b', magnet: '#d49442' },
  zombieSkin: ['#3d4a38', '#4a4035', '#354238', '#463a32'],
  zombieRot: '#2a2218',
  zombieBone: '#8a7d6a',
  zombieBlood: '#6b2828',
  zombieMouth: '#1a1210',
  eyeGlow: '#e8c040',
  eyeCore: '#ff4444',
  playerVest: '#3a4555',
  playerSkin: '#c4a882',
  playerHelmet: '#4a5568',
  gunMetal: '#5a6472',
  gunDark: '#2e3642',
  gunWood: '#5c4030',
  plasmaCore: '#7eb8d4',
  plasmaGlow: '#a8e8ff',
};

/** Procedural sprites — zombies, guns, projectiles */
class GameArt {
  static drawBullet(ctx, bullet, weaponId) {
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const spd = Math.hypot(bullet.vx, bullet.vy);
    ctx.save();
    ctx.translate(bullet.x, bullet.y);
    ctx.rotate(angle);

    switch (weaponId) {
      case 'shotgun': {
        ctx.fillStyle = '#c9a66b';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(i * 2.5, 0, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'rifle': {
        const grad = ctx.createLinearGradient(-10, 0, 6, 0);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(0.4, THEME.bullet);
        grad.addColorStop(1, '#fff8e0');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-12 - spd * 0.008, 0);
        ctx.lineTo(5, 0);
        ctx.stroke();
        ctx.fillStyle = '#fff8e0';
        ctx.beginPath();
        ctx.arc(4, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'plasma': {
        const pulse = 0.85 + Math.sin(performance.now() * 0.02) * 0.15;
        ctx.shadowBlur = 14;
        ctx.shadowColor = THEME.plasmaGlow;
        ctx.fillStyle = THEME.plasmaCore;
        ctx.beginPath();
        ctx.arc(0, 0, 5 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = THEME.plasmaGlow;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 7 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.ellipse(-8, 0, 10, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'smg': {
        ctx.fillStyle = THEME.bullet;
        ctx.fillRect(-4, -1.5, 8, 3);
        ctx.fillStyle = '#fff5d0';
        ctx.beginPath();
        ctx.arc(3, 0, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default: {
        ctx.fillStyle = THEME.gunDark;
        ctx.beginPath();
        ctx.ellipse(-2, 0, 4, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = THEME.bullet;
        ctx.beginPath();
        ctx.arc(3, 0, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff8e8';
        ctx.beginPath();
        ctx.arc(4.5, 0, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  static drawWeapon(ctx, weaponId, firing = false) {
    const recoil = firing ? -2 : 0;
    ctx.save();
    ctx.translate(recoil, 0);

    const metal = THEME.gunMetal;
    const dark = THEME.gunDark;
    const accent = THEME.playerGun;

    const stroke = (w = 1) => {
      ctx.strokeStyle = dark;
      ctx.lineWidth = w;
      ctx.stroke();
    };

    switch (weaponId) {
      case 'pistol':
        ctx.fillStyle = dark;
        ctx.fillRect(6, -2, 10, 4);
        ctx.fillStyle = metal;
        ctx.fillRect(14, -3, 12, 6);
        ctx.fillStyle = accent;
        ctx.fillRect(22, -2, 4, 4);
        ctx.fillStyle = THEME.gunWood;
        ctx.fillRect(8, -1, 5, 5);
        ctx.fillStyle = '#1a1210';
        ctx.fillRect(16, -1, 6, 2);
        break;

      case 'smg':
        ctx.fillStyle = dark;
        ctx.fillRect(4, -3, 14, 8);
        ctx.fillStyle = metal;
        ctx.fillRect(16, -2, 18, 5);
        ctx.fillStyle = '#3a4555';
        ctx.beginPath();
        ctx.arc(6, 4, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.fillRect(30, -1.5, 3, 3);
        ctx.fillStyle = dark;
        ctx.fillRect(2, -1, 6, 10);
        break;

      case 'shotgun':
        ctx.fillStyle = THEME.gunWood;
        ctx.fillRect(2, -2, 16, 5);
        ctx.fillStyle = metal;
        ctx.fillRect(16, -4, 22, 8);
        ctx.fillStyle = dark;
        ctx.fillRect(20, -3, 2, 6);
        ctx.fillRect(32, -3, 2, 6);
        ctx.fillStyle = '#4a3828';
        ctx.fillRect(36, -2, 6, 4);
        if (firing) {
          ctx.fillStyle = 'rgba(255, 180, 80, 0.9)';
          ctx.beginPath();
          ctx.moveTo(42, 0);
          ctx.lineTo(52, -4);
          ctx.lineTo(52, 4);
          ctx.closePath();
          ctx.fill();
        }
        break;

      case 'rifle':
        ctx.fillStyle = THEME.gunWood;
        ctx.fillRect(0, -1.5, 12, 4);
        ctx.fillStyle = metal;
        ctx.fillRect(10, -3, 28, 6);
        ctx.fillStyle = '#2a3540';
        ctx.fillRect(18, -5, 8, 3);
        ctx.fillStyle = dark;
        ctx.fillRect(36, -2, 8, 4);
        ctx.fillStyle = accent;
        ctx.fillRect(42, -1, 2, 2);
        ctx.fillStyle = '#1a2030';
        ctx.fillRect(8, 2, 10, 6);
        break;

      case 'plasma':
        ctx.fillStyle = dark;
        ctx.fillRect(4, -4, 12, 10);
        ctx.fillStyle = metal;
        ctx.fillRect(14, -3, 20, 8);
        ctx.fillStyle = THEME.plasmaCore;
        ctx.shadowBlur = firing ? 16 : 8;
        ctx.shadowColor = THEME.plasmaGlow;
        ctx.fillRect(22, -2, 10, 4);
        ctx.beginPath();
        ctx.arc(36, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = THEME.plasmaGlow;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(18, -6);
        ctx.lineTo(26, -6);
        ctx.moveTo(18, 6);
        ctx.lineTo(26, 6);
        ctx.stroke();
        ctx.shadowBlur = 0;
        if (firing) {
          ctx.fillStyle = 'rgba(168, 232, 255, 0.7)';
          ctx.beginPath();
          ctx.arc(40, 0, 6 + Math.random() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        break;

      default:
        ctx.fillStyle = metal;
        ctx.fillRect(8, -3, 16, 6);
    }
    ctx.restore();
  }

  static drawPlayer(ctx, player, weapon, firing) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    if (player.invulnTimer > 0 && Math.floor(Date.now() / 80) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const r = player.radius;
    const walk = Math.sin(performance.now() * 0.012) * 2;

    if (player.shieldHp > 0 || player.powerups.shield > 0) {
      ctx.strokeStyle = THEME.shield;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.shadowBlur = 10;
    ctx.shadowColor = THEME.playerGlow;

    ctx.fillStyle = THEME.playerSkin;
    ctx.beginPath();
    ctx.arc(0, -2, r * 0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = THEME.playerHelmet;
    ctx.beginPath();
    ctx.arc(0, -4, r * 0.5, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-r * 0.35, -6, r * 0.7, 4);

    ctx.fillStyle = THEME.playerVest;
    ctx.beginPath();
    ctx.ellipse(0, 2, r * 0.75, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = THEME.gunDark;
    ctx.lineWidth = 1;
    ctx.strokeRect(-r * 0.3, 0, r * 0.6, r * 0.35);

    ctx.fillStyle = THEME.playerSkin;
    ctx.fillRect(r * 0.5, -2 + walk, 5, 8);
    ctx.fillRect(r * 0.5, 6 - walk, 5, 8);

    GameArt.drawWeapon(ctx, weapon.id, firing);

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.9, r * 0.5, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  static drawZombie(ctx, enemy, time) {
    const { x, y, radius: r, variant, facingAngle, animPhase, hitFlash, isBoss, hp, maxHp } = enemy;
    const flash = hitFlash > 0;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facingAngle || 0);

    const sway = Math.sin(animPhase) * 0.08;
    const lurch = Math.sin(animPhase * 2) * 2;
    ctx.rotate(sway);

    if (isBoss) {
      GameArt._drawBossZombie(ctx, r, flash, hp, maxHp, animPhase, time);
      ctx.restore();
      return;
    }

    const skin = flash ? THEME.zombieFlash : THEME.zombieSkin[variant % 4];
    const scale = r / 16;

    ctx.scale(scale, scale);
    ctx.shadowBlur = 8;
    ctx.shadowColor = THEME.zombieGlow;

    switch (variant) {
      case 1:
        GameArt._drawCrawlerZombie(ctx, skin, flash, animPhase, lurch);
        break;
      case 2:
        GameArt._drawBloatedZombie(ctx, skin, flash, animPhase);
        break;
      case 3:
        GameArt._drawScreamerZombie(ctx, skin, flash, animPhase);
        break;
      default:
        GameArt._drawShamblerZombie(ctx, skin, flash, animPhase, lurch);
    }

    ctx.restore();
  }

  static _drawEyes(ctx, y, wide = false) {
    const glow = ctx.createRadialGradient(-5, y, 0, -5, y, wide ? 6 : 4);
    glow.addColorStop(0, THEME.eyeCore);
    glow.addColorStop(0.5, THEME.eyeGlow);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-5, y, wide ? 5 : 4, 0, Math.PI * 2);
    ctx.arc(5, y, wide ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = THEME.zombieMouth;
    ctx.beginPath();
    ctx.arc(-5, y, 2, 0, Math.PI * 2);
    ctx.arc(5, y, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  static _drawShamblerZombie(ctx, skin, flash, animPhase, lurch) {
    const armSwing = Math.sin(animPhase) * 0.4;

    ctx.fillStyle = THEME.zombieRot;
    ctx.beginPath();
    ctx.ellipse(0, 10 + lurch * 0.3, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, 2, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = THEME.zombieBlood;
    ctx.fillRect(-6, 4, 4, 8);
    ctx.fillRect(3, 6, 3, 5);

    ctx.strokeStyle = THEME.zombieRot;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(-18 - armSwing * 4, -6 + lurch);
    ctx.moveTo(8, 0);
    ctx.lineTo(18 + armSwing * 4, -6 + lurch);
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(-18 - armSwing * 4, -6 + lurch, 4, 0, Math.PI * 2);
    ctx.arc(18 + armSwing * 4, -6 + lurch, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -10, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = THEME.zombieBone;
    ctx.beginPath();
    ctx.arc(0, -12, 7, Math.PI * 1.1, Math.PI * 1.9);
    ctx.fill();

    GameArt._drawEyes(ctx, -10);

    ctx.fillStyle = THEME.zombieMouth;
    ctx.beginPath();
    ctx.ellipse(0, -5, 4, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = THEME.zombieBlood;
    ctx.fillRect(-1, -4, 2, 4);

    if (flash) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  static _drawCrawlerZombie(ctx, skin, flash, animPhase, lurch) {
    const drag = Math.sin(animPhase * 1.5) * 3;

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, 6, 14, 8, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = THEME.zombieRot;
    ctx.fillRect(-12, 8, 24, 6);

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(8, -4, 8, 0, Math.PI * 2);
    ctx.fill();

    GameArt._drawEyes(ctx, -5, true);

    ctx.strokeStyle = skin;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-10, 2);
    ctx.lineTo(-20 + drag, 10 + lurch);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(16, -8 + lurch);
    ctx.stroke();

    ctx.fillStyle = THEME.zombieMouth;
    ctx.beginPath();
    ctx.arc(10, 0, 5, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = THEME.zombieBlood;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(6 + i * 2, 1, 1.5, 4);
    }

    if (flash) {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#fff';
      ctx.fillRect(-18, -10, 36, 28);
    }
  }

  static _drawBloatedZombie(ctx, skin, flash, animPhase) {
    const pulse = 1 + Math.sin(animPhase * 0.8) * 0.05;

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, 4, 14 * pulse, 16 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(126, 184, 168, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(0, 8, 6, 0);
    ctx.moveTo(-4, 10);
    ctx.lineTo(4, 12);
    ctx.stroke();

    ctx.fillStyle = THEME.zombieBlood;
    ctx.beginPath();
    ctx.arc(0, 8, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -12, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = THEME.zombieRot;
    ctx.fillRect(-7, -14, 14, 4);

    GameArt._drawEyes(ctx, -11);

    ctx.strokeStyle = skin;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-12, 2);
    ctx.lineTo(-20, -4);
    ctx.moveTo(12, 2);
    ctx.lineTo(20, -4);
    ctx.stroke();

    if (flash) {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  static _drawScreamerZombie(ctx, skin, flash, animPhase) {
    const jaw = Math.abs(Math.sin(animPhase * 3)) * 5;

    ctx.fillStyle = THEME.zombieRot;
    ctx.beginPath();
    ctx.ellipse(0, 8, 8, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, 2, 7, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -11, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = THEME.zombieMouth;
    ctx.beginPath();
    ctx.ellipse(0, -4 + jaw * 0.3, 5, 4 + jaw, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = THEME.zombieBlood;
    ctx.fillRect(-3, -2, 6, 3 + jaw);

    GameArt._drawEyes(ctx, -12, true);

    ctx.strokeStyle = skin;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(-16, -10);
    ctx.moveTo(7, 0);
    ctx.lineTo(16, -10);
    ctx.stroke();

    if (flash) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  static _drawBossZombie(ctx, r, flash, hp, maxHp, animPhase, time) {
    const pulse = 1 + Math.sin(time * 0.004) * 0.03;
    const skin = flash ? THEME.zombieFlash : THEME.boss;

    ctx.scale(pulse, pulse);
    ctx.shadowBlur = 24;
    ctx.shadowColor = THEME.bossStroke;

    ctx.fillStyle = THEME.zombieRot;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.35, r * 0.85, r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.75, r * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = THEME.zombieBlood;
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(i * 8 - 2, -r * 0.2, 5, r * 0.5);
    }

    ctx.fillStyle = THEME.zombieBone;
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(i * 12 - 4, -r * 0.75);
      ctx.lineTo(i * 12 + 4, -r * 0.55);
      ctx.lineTo(i * 12, -r * 0.45);
    }
    ctx.fill();

    const eyePulse = 0.8 + Math.sin(time * 0.008) * 0.2;
    ctx.fillStyle = `rgba(255, 60, 40, ${eyePulse})`;
    ctx.shadowBlur = 20;
    ctx.shadowColor = '#ff2200';
    [-r * 0.25, 0, r * 0.25].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, -r * 0.45, 5 * eyePulse, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.shadowBlur = 24;
    ctx.shadowColor = THEME.bossStroke;

    ctx.strokeStyle = THEME.bossStroke;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const armWave = Math.sin(animPhase) * 0.15;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.1);
    ctx.lineTo(-r * 1.1, -r * 0.5 + armWave * 20);
    ctx.moveTo(r * 0.6, -r * 0.1);
    ctx.lineTo(r * 1.1, -r * 0.5 - armWave * 20);
    ctx.stroke();

    ctx.fillStyle = THEME.bossStroke;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.6);
    ctx.lineTo(-r * 0.2, -r * 0.9);
    ctx.lineTo(0, -r * 0.75);
    ctx.lineTo(r * 0.2, -r * 0.9);
    ctx.lineTo(r * 0.5, -r * 0.6);
    ctx.closePath();
    ctx.fill();

    const barW = r * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(-barW / 2, -r - 18, barW, 8);
    ctx.fillStyle = THEME.bossBar;
    ctx.fillRect(-barW / 2, -r - 18, barW * (hp / maxHp), 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-barW / 2, -r - 18, barW, 8);
  }
}

/** Slower, smaller hordes */
const SPAWN_CONFIG = {
  basePerWave: 4,
  perWaveGrowth: 2,
  minSpawnInterval: 0.55,
  baseSpawnInterval: 1.5,
  intervalDecayPerWave: 0.02,
  maxOnScreenBase: 8,
  maxOnScreenPerWave: 0.6,
  maxOnScreenCap: 18,
  zombieSpeedBase: 32,
  zombieSpeedPerWave: 0.8,
  bossSpeed: 28,
};

// ─── Utilities ─────────────────────────────────────────────────────────────────
const Utils = {
  clamp(v, min, max) { return Math.max(min, Math.min(max, v)); },
  lerp(a, b, t) { return a + (b - a) * t; },
  dist(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.hypot(dx, dy);
  },
  distSq(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
  },
  angle(x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); },
  randomRange(min, max) { return min + Math.random() * (max - min); },
  randomInt(min, max) { return Math.floor(this.randomRange(min, max + 1)); },
  circleOverlap(ax, ay, ar, bx, by, br) {
    const r = ar + br;
    return this.distSq(ax, ay, bx, by) < r * r;
  },
};

// ─── Object Pool ───────────────────────────────────────────────────────────────
class ObjectPool {
  constructor(factory, initialSize = 32) {
    this._factory = factory;
    this._pool = [];
    this._active = [];
    for (let i = 0; i < initialSize; i++) {
      this._pool.push(factory());
    }
  }

  acquire() {
    const obj = this._pool.length ? this._pool.pop() : this._factory();
    this._active.push(obj);
    return obj;
  }

  release(obj) {
    const idx = this._active.indexOf(obj);
    if (idx !== -1) this._active.splice(idx, 1);
    obj.reset?.();
    this._pool.push(obj);
  }

  releaseAll() {
    while (this._active.length) {
      const obj = this._active.pop();
      obj.reset?.();
      this._pool.push(obj);
    }
  }

  get active() { return this._active; }

  forEachActive(fn) {
    const arr = this._active;
    for (let i = arr.length - 1; i >= 0; i--) {
      fn(arr[i], i);
    }
  }
}

// ─── Spatial Hash (broad-phase collision) ──────────────────────────────────────
class SpatialHash {
  constructor(cellSize = CELL_SIZE) {
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  clear() {
    this.cells.clear();
  }

  _key(cx, cy) { return `${cx},${cy}`; }

  insert(id, x, y, radius) {
    const cs = this.cellSize;
    const minCx = Math.floor((x - radius) / cs);
    const maxCx = Math.floor((x + radius) / cs);
    const minCy = Math.floor((y - radius) / cs);
    const maxCy = Math.floor((y + radius) / cs);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const key = this._key(cx, cy);
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(id);
      }
    }
  }

  query(x, y, radius, out = []) {
    out.length = 0;
    const cs = this.cellSize;
    const minCx = Math.floor((x - radius) / cs);
    const maxCx = Math.floor((x + radius) / cs);
    const minCy = Math.floor((y - radius) / cs);
    const maxCy = Math.floor((y + radius) / cs);
    const seen = new Set();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = this.cells.get(this._key(cx, cy));
        if (!bucket) continue;
        for (const id of bucket) {
          if (!seen.has(id)) {
            seen.add(id);
            out.push(id);
          }
        }
      }
    }
    return out;
  }
}

// ─── Storage ───────────────────────────────────────────────────────────────────
class StorageManager {
  static getHighScore() {
    return parseInt(localStorage.getItem(STORAGE_KEYS.HIGH_SCORE) || '0', 10) || 0;
  }

  static setHighScore(score) {
    const current = this.getHighScore();
    if (score > current) {
      localStorage.setItem(STORAGE_KEYS.HIGH_SCORE, String(score));
      return true;
    }
    return false;
  }

  static getSettings() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}') || {};
    } catch {
      return {};
    }
  }

  static saveSettings(settings) {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }
}

// ─── Sound (synthesized — no external assets) ────────────────────────────────
class SoundManager {
  constructor() {
    this.enabled = true;
    this.musicEnabled = true;
    this._ctx = null;
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    try {
      this._ctx = new (window.AudioContext || window.webkitAudioContext)();
      this._initialized = true;
    } catch {
      this._initialized = false;
    }
  }

  resume() {
    if (this._ctx?.state === 'suspended') this._ctx.resume();
  }

  play(type) {
    if (!this.enabled || !this._ctx) return;
    this.resume();
    const t = this._ctx.currentTime;
    const osc = this._ctx.createOscillator();
    const gain = this._ctx.createGain();
    osc.connect(gain);
    gain.connect(this._ctx.destination);

    switch (type) {
      case 'shoot':
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(80, t + 0.08);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.start(t);
        osc.stop(t + 0.08);
        break;
      case 'hit':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, t);
        gain.gain.setValueAtTime(0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.start(t);
        osc.stop(t + 0.05);
        break;
      case 'enemyDeath':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(80, t);
        osc.frequency.exponentialRampToValueAtTime(30, t + 0.15);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.start(t);
        osc.stop(t + 0.15);
        break;
      case 'playerHit':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(60, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.start(t);
        osc.stop(t + 0.2);
        break;
      case 'pickup':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, t);
        osc.frequency.exponentialRampToValueAtTime(800, t + 0.1);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.start(t);
        osc.stop(t + 0.15);
        break;
      case 'levelUp':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, t);
        osc.frequency.setValueAtTime(500, t + 0.1);
        osc.frequency.setValueAtTime(700, t + 0.2);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.start(t);
        osc.stop(t + 0.35);
        break;
      case 'wave':
        osc.type = 'square';
        osc.frequency.setValueAtTime(100, t);
        osc.frequency.setValueAtTime(200, t + 0.15);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      default:
        osc.stop(t);
    }
  }
}

// ─── Input Manager (single registration) ───────────────────────────────────────
class InputManager {
  static _instance = null;

  constructor(canvas) {
    if (InputManager._instance) return InputManager._instance;
    InputManager._instance = this;

    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, down: false };
    this.moveStick = { x: 0, y: 0, active: false };
    this.aimStick = { x: 0, y: 0, active: false };
    this.isMobile = false;
    this._bound = {};
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;
    this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    this._bound.keydown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.key.toLowerCase());
    };
    this._bound.keyup = (e) => this.keys.delete(e.key.toLowerCase());
    this._bound.mousemove = (e) => this._updateMouse(e);
    this._bound.mousedown = () => { this.mouse.down = true; };
    this._bound.mouseup = () => { this.mouse.down = false; };
    this._bound.contextmenu = (e) => e.preventDefault();
    this._bound.blur = () => {
      this.keys.clear();
      this.mouse.down = false;
      this.moveStick.active = false;
      this.aimStick.active = false;
    };

    window.addEventListener('keydown', this._bound.keydown);
    window.addEventListener('keyup', this._bound.keyup);
    this.canvas.addEventListener('mousemove', this._bound.mousemove);
    this.canvas.addEventListener('mousedown', this._bound.mousedown);
    window.addEventListener('mouseup', this._bound.mouseup);
    this.canvas.addEventListener('contextmenu', this._bound.contextmenu);
    window.addEventListener('blur', this._bound.blur);

    this._setupMobileJoysticks();
  }

  _updateMouse(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - rect.left;
    this.mouse.y = e.clientY - rect.top;
  }

  _setupMobileJoysticks() {
    const moveZone = document.getElementById('moveJoystick');
    const aimZone = document.getElementById('aimJoystick');
    const moveKnob = document.getElementById('moveKnob');
    const aimKnob = document.getElementById('aimKnob');
    if (!moveZone || !aimZone) return;

    const setupStick = (zone, knob, stick, maxDist = 36) => {
      let touchId = null;
      let centerX = 0;
      let centerY = 0;

      const updateKnob = (dx, dy) => {
        const dist = Math.hypot(dx, dy);
        const clamped = dist > maxDist ? maxDist / dist : 1;
        const nx = dx * clamped;
        const ny = dy * clamped;
        knob.style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`;
        stick.x = dist > 8 ? nx / maxDist : 0;
        stick.y = dist > 8 ? ny / maxDist : 0;
        stick.active = dist > 8;
      };

      const reset = () => {
        touchId = null;
        stick.x = 0;
        stick.y = 0;
        stick.active = false;
        knob.style.transform = 'translate(-50%, -50%)';
      };

      zone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (touchId !== null) return;
        const t = e.changedTouches[0];
        touchId = t.identifier;
        const rect = zone.getBoundingClientRect();
        centerX = rect.left + rect.width / 2;
        centerY = rect.top + rect.height / 2;
        updateKnob(t.clientX - centerX, t.clientY - centerY);
      }, { passive: false });

      zone.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === touchId) {
            updateKnob(t.clientX - centerX, t.clientY - centerY);
            break;
          }
        }
      }, { passive: false });

      const endHandler = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === touchId) reset();
        }
      };
      zone.addEventListener('touchend', endHandler);
      zone.addEventListener('touchcancel', endHandler);
    };

    setupStick(moveZone, moveKnob, this.moveStick);
    setupStick(aimZone, aimKnob, this.aimStick);
  }

  getMovement() {
    let mx = 0;
    let my = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) my -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) my += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;

    if (this.moveStick.active) {
      mx = this.moveStick.x;
      my = this.moveStick.y;
    }

    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    return { x: mx, y: my };
  }

  getAimAngle(playerX, playerY, camera) {
    if (this.aimStick.active) {
      const ax = this.aimStick.x;
      const ay = this.aimStick.y;
      if (Math.hypot(ax, ay) > 0.2) return Math.atan2(ay, ax);
    }
    const wx = this.mouse.x - camera.width / 2 + camera.x;
    const wy = this.mouse.y - camera.height / 2 + camera.y;
    return Utils.angle(playerX, playerY, wx, wy);
  }

  wantsShoot() {
    return this.mouse.down || (this.aimStick.active && Math.hypot(this.aimStick.x, this.aimStick.y) > 0.35);
  }

  isPressed(key) {
    return this.keys.has(key);
  }
}

// ─── Particle ──────────────────────────────────────────────────────────────────
class Particle {
  reset() {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.life = 0;
    this.maxLife = 1;
    this.radius = 2;
    this.color = '#fff';
    this.active = false;
  }

  init(x, y, vx, vy, life, radius, color) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.radius = radius;
    this.color = color;
    this.active = true;
  }

  update(dt) {
    if (!this.active) return false;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= 0.96;
    this.vy *= 0.96;
    this.life -= dt;
    if (this.life <= 0) {
      this.active = false;
      return false;
    }
    return true;
  }

  draw(ctx) {
    const alpha = this.life / this.maxLife;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius * alpha, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ─── Bullet ────────────────────────────────────────────────────────────────────
class Bullet {
  reset() {
    this.x = 0;
    this.y = 0;
    this.prevX = 0;
    this.prevY = 0;
    this.vx = 0;
    this.vy = 0;
    this.damage = 0;
    this.radius = 4;
    this.speed = 500;
    this.pierceLeft = 0;
    this.active = false;
    this.hitIds = new Set();
    this.weaponId = 'pistol';
  }

  init(x, y, angle, damage, speed, pierce, weaponId = 'pistol') {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.damage = damage;
    this.speed = speed;
    this.pierceLeft = pierce;
    this.weaponId = weaponId;
    this.active = true;
    this.hitIds.clear();
  }

  update(dt, worldW, worldH) {
    if (!this.active) return false;
    this.prevX = this.x;
    this.prevY = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.x < -50 || this.x > worldW + 50 || this.y < -50 || this.y > worldH + 50) {
      this.active = false;
      return false;
    }
    return true;
  }

  draw(ctx) {
    GameArt.drawBullet(ctx, this, this.weaponId);
  }
}

// ─── Enemy ─────────────────────────────────────────────────────────────────────
class Enemy {
  reset() {
    this.x = 0;
    this.y = 0;
    this.radius = 16;
    this.hp = 30;
    this.maxHp = 30;
    this.speed = 60;
    this.damage = 10;
    this.xpValue = 10;
    this.scoreValue = 10;
    this.active = false;
    this.isBoss = false;
    this.id = 0;
    this.hitFlash = 0;
    this.contactCooldown = 0;
    this.variant = 0;
    this.facingAngle = 0;
    this.animPhase = 0;
  }

  init(config) {
    Object.assign(this, config);
    this.variant = config.variant ?? (config.id % 4);
    this.facingAngle = 0;
    this.animPhase = Math.random() * Math.PI * 2;
    this.active = true;
    this.hitFlash = 0;
    this.contactCooldown = 0;
  }

  update(dt, playerX, playerY) {
    if (!this.active) return;
    const angle = Utils.angle(this.x, this.y, playerX, playerY);
    this.facingAngle = angle;
    this.animPhase += dt * (this.isBoss ? 4 : 6);
    const spd = this.speed * (this.isBoss ? 0.8 : 0.92);
    this.x += Math.cos(angle) * spd * dt;
    this.y += Math.sin(angle) * spd * dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;
    if (this.contactCooldown > 0) this.contactCooldown -= dt;
  }

  takeDamage(amount) {
    this.hp -= amount;
    this.hitFlash = 0.1;
    return this.hp <= 0;
  }

  draw(ctx) {
    GameArt.drawZombie(ctx, this, performance.now());
  }
}

// ─── Pickup ──────────────────────────────────────────────────────────────────────
class Pickup {
  reset() {
    this.x = 0;
    this.y = 0;
    this.radius = 14;
    this.type = 'health';
    this.subType = '';
    this.healAmount = 25;
    this.active = false;
    this.bobPhase = 0;
    this.magnetized = false;
  }

  init(x, y, type, subType = '', healAmount = 25) {
    this.x = x;
    this.y = y;
    this.type = type;
    this.subType = subType;
    this.healAmount = healAmount;
    this.active = true;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.magnetized = false;
  }

  update(dt, playerX, playerY, magnetRange) {
    if (!this.active) return false;
    this.bobPhase += dt * 4;
    const dist = Utils.dist(this.x, this.y, playerX, playerY);
    if (dist < magnetRange) {
      this.magnetized = true;
      const angle = Utils.angle(this.x, this.y, playerX, playerY);
      const pull = 200 + (magnetRange - dist) * 3;
      this.x += Math.cos(angle) * pull * dt;
      this.y += Math.sin(angle) * pull * dt;
    }
    return true;
  }

  draw(ctx) {
    const bob = Math.sin(this.bobPhase) * 3;
    const y = this.y + bob;
    ctx.save();
    if (this.type === 'health') {
      ctx.fillStyle = THEME.healthPickup;
      ctx.shadowBlur = 12;
      ctx.shadowColor = THEME.healthPickup;
      ctx.fillRect(this.x - 8, y - 3, 16, 6);
      ctx.fillRect(this.x - 3, y - 8, 6, 16);
    } else {
      ctx.fillStyle = THEME.powerups[this.subType] || THEME.powerups.magnet;
      ctx.shadowBlur = 12;
      ctx.shadowColor = ctx.fillStyle;
      ctx.beginPath();
      ctx.moveTo(this.x, y - 10);
      ctx.lineTo(this.x + 10, y);
      ctx.lineTo(this.x, y + 10);
      ctx.lineTo(this.x - 10, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

// ─── Player ────────────────────────────────────────────────────────────────────
class Player {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 0;
    this.y = 0;
    this.radius = 18;
    this.speed = 220;
    this.maxHealth = 100;
    this.health = 100;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 100;
    this.weaponIndex = 0;
    this.fireCooldown = 0;
    this.angle = 0;
    this.invulnTimer = 0;
    this.powerups = { speed: 0, damage: 0, shield: 0, magnet: 0 };
    this.damageMult = 1;
    this.speedMult = 1;
    this.shieldHp = 0;
    this.muzzleFlash = 0;
  }

  init(x, y) {
    this.reset();
    this.x = x;
    this.y = y;
  }

  getWeapon() {
    const unlocked = WEAPONS.filter((w) => w.unlockLevel <= this.level);
    const idx = Utils.clamp(this.weaponIndex, 0, unlocked.length - 1);
    return unlocked[idx] || WEAPONS[0];
  }

  addXp(amount) {
    this.xp += amount;
    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.floor(100 * Math.pow(1.35, this.level - 1));
      this.maxHealth += 10;
      this.health = Math.min(this.health + 20, this.maxHealth);
      leveled = true;
      const unlocked = WEAPONS.filter((w) => w.unlockLevel <= this.level);
      if (this.weaponIndex < unlocked.length - 1) {
        this.weaponIndex = unlocked.length - 1;
      }
    }
    return leveled;
  }

  applyPowerup(type, duration = 8) {
    this.powerups[type] = duration;
    if (type === 'shield') this.shieldHp = 50;
    if (type === 'damage') this.damageMult = 1.5;
    if (type === 'speed') this.speedMult = 1.4;
    if (type === 'magnet') { /* handled in pickup update */ }
  }

  update(dt, input, worldW, worldH) {
    const move = input.getMovement();
    const spd = this.speed * this.speedMult;
    this.x += move.x * spd * dt;
    this.y += move.y * spd * dt;
    this.x = Utils.clamp(this.x, this.radius, worldW - this.radius);
    this.y = Utils.clamp(this.y, this.radius, worldH - this.radius);
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.muzzleFlash > 0) this.muzzleFlash -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;

    for (const key of Object.keys(this.powerups)) {
      if (this.powerups[key] > 0) {
        this.powerups[key] -= dt;
        if (this.powerups[key] <= 0) {
          if (key === 'damage') this.damageMult = 1;
          if (key === 'speed') this.speedMult = 1;
        }
      }
    }
  }

  takeDamage(amount) {
    if (this.invulnTimer > 0) return false;
    if (this.shieldHp > 0) {
      this.shieldHp -= amount;
      if (this.shieldHp < 0) {
        this.health += this.shieldHp;
        this.shieldHp = 0;
      }
      this.invulnTimer = 0.3;
      return true;
    }
    this.health -= amount;
    this.invulnTimer = 0.5;
    return true;
  }

  heal(amount) {
    this.health = Math.min(this.health + amount, this.maxHealth);
  }

  draw(ctx, weapon) {
    GameArt.drawPlayer(ctx, this, weapon, this.muzzleFlash > 0);
  }
}

// ─── Wave Manager ──────────────────────────────────────────────────────────────
class WaveManager {
  constructor(game) {
    this.game = game;
    this.wave = 0;
    this.enemiesRemaining = 0;
    this.spawnQueue = 0;
    this.spawnTimer = 0;
    this.waveActive = false;
    this.waveBreakTimer = 0;
    this.bossSpawned = false;
  }

  reset() {
    this.wave = 0;
    this.enemiesRemaining = 0;
    this.spawnQueue = 0;
    this.spawnTimer = 0;
    this.waveActive = false;
    this.waveBreakTimer = 1;
    this.bossSpawned = false;
  }

  startNextWave() {
    this.wave++;
    this.waveActive = true;
    this.bossSpawned = false;
    const diff = DIFFICULTY[this.game.difficulty] || DIFFICULTY.normal;
    const isBossWave = this.wave % BOSS_WAVE_INTERVAL === 0;
    const baseCount = SPAWN_CONFIG.basePerWave + this.wave * SPAWN_CONFIG.perWaveGrowth;
    this.spawnQueue = Math.floor(baseCount * diff.spawnRate);
    if (isBossWave) {
      this.spawnQueue += 1;
      this.bossSpawned = false;
    }
    this.enemiesRemaining = this.spawnQueue;
    this.spawnTimer = 0;
    this.game.showWaveBanner(this.wave, isBossWave);
    this.game.sound.play('wave');
  }

  update(dt) {
    if (this.waveBreakTimer > 0) {
      this.waveBreakTimer -= dt;
      if (this.waveBreakTimer <= 0) this.startNextWave();
      return;
    }

    if (!this.waveActive) return;

    const diff = DIFFICULTY[this.game.difficulty] || DIFFICULTY.normal;
    const spawnInterval = Math.max(
      SPAWN_CONFIG.minSpawnInterval,
      SPAWN_CONFIG.baseSpawnInterval - this.wave * SPAWN_CONFIG.intervalDecayPerWave
    ) / diff.spawnRate;

    const maxOnScreen = Math.min(
      SPAWN_CONFIG.maxOnScreenCap,
      SPAWN_CONFIG.maxOnScreenBase + this.wave * SPAWN_CONFIG.maxOnScreenPerWave
    );
    const aliveCount = this.game.enemyPool.active.length;

    if (this.spawnQueue > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && aliveCount < maxOnScreen) {
        const isBoss = this.wave % BOSS_WAVE_INTERVAL === 0 && !this.bossSpawned && this.spawnQueue === 1;
        if (isBoss) {
          this.game.spawnBoss();
          this.bossSpawned = true;
        } else {
          this.game.spawnEnemy(false);
        }
        this.spawnQueue--;
        this.spawnTimer = spawnInterval;
      } else if (this.spawnTimer <= 0) {
        this.spawnTimer = spawnInterval * 0.5;
      }
    }

    const aliveEnemies = this.game.enemyPool.active.length;
    if (this.spawnQueue <= 0 && aliveEnemies === 0) {
      this.waveActive = false;
      this.waveBreakTimer = 3;
      this.game.onWaveComplete();
    }
  }
}

// ─── Collision System ──────────────────────────────────────────────────────────
class CollisionSystem {
  constructor(game) {
    this.game = game;
    this.spatial = new SpatialHash(CELL_SIZE);
    this._queryBuffer = [];
  }

  rebuildSpatial() {
    this.spatial.clear();
    for (const e of this.game.enemyPool.active) {
      if (e.active) this.spatial.insert(e.id, e.x, e.y, e.radius);
    }
  }

  /** Swept circle vs circle — prevents bullet tunneling */
  segmentCircleHit(x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 0.0001) {
      return Utils.distSq(x1, y1, cx, cy) < r * r;
    }
    let t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
    t = Utils.clamp(t, 0, 1);
    const nearX = x1 + t * dx;
    const nearY = y1 + t * dy;
    return Utils.distSq(nearX, nearY, cx, cy) < r * r;
  }

  checkBullets() {
    const g = this.game;
    const bullets = g.bulletPool.active;
    this.rebuildSpatial();

    for (const bullet of bullets) {
      if (!bullet.active) continue;
      const hitRadius = 80;
      const candidates = this.spatial.query(bullet.x, bullet.y, hitRadius, this._queryBuffer);

      for (const enemyId of candidates) {
        const enemy = g.enemiesById.get(enemyId);
        if (!enemy?.active || bullet.hitIds.has(enemyId)) continue;

        const r = bullet.radius + enemy.radius;
        const hit = this.segmentCircleHit(
          bullet.prevX, bullet.prevY, bullet.x, bullet.y,
          enemy.x, enemy.y, r
        );

        if (hit) {
          bullet.hitIds.add(enemyId);
          const dmg = bullet.damage * g.player.damageMult;
          const killed = enemy.takeDamage(dmg);
          g.sound.play('hit');
          g.spawnHitParticles(enemy.x, enemy.y, enemy.isBoss ? 12 : 5);

          if (killed) {
            g.killEnemy(enemy);
          }

          if (bullet.pierceLeft > 0) {
            bullet.pierceLeft--;
          } else {
            bullet.active = false;
            g.bulletPool.release(bullet);
            break;
          }
        }
      }
    }
  }

  checkPlayerEnemy() {
    const g = this.game;
    const p = g.player;
    for (const enemy of g.enemyPool.active) {
      if (!enemy.active || enemy.contactCooldown > 0) continue;
      if (Utils.circleOverlap(p.x, p.y, p.radius, enemy.x, enemy.y, enemy.radius)) {
        if (p.takeDamage(enemy.damage)) {
          g.onPlayerHit();
          enemy.contactCooldown = 0.6;
        }
      }
    }
  }

  checkPickups() {
    const g = this.game;
    const p = g.player;
    const magnetRange = p.powerups.magnet > 0 ? 200 : 60;

    for (const pickup of g.pickupPool.active) {
      if (!pickup.active) continue;
      if (Utils.circleOverlap(p.x, p.y, p.radius + 10, pickup.x, pickup.y, pickup.radius)) {
        g.collectPickup(pickup);
      }
    }
  }

  /** Soft separation between enemies */
  separateEnemies() {
    const enemies = this.game.enemyPool.active;
    const len = enemies.length;
    for (let i = 0; i < len; i++) {
      const a = enemies[i];
      if (!a.active) continue;
      for (let j = i + 1; j < len; j++) {
        const b = enemies[j];
        if (!b.active) continue;
        const dist = Utils.dist(a.x, a.y, b.x, b.y);
        const minDist = a.radius + b.radius;
        if (dist < minDist && dist > 0.01) {
          const overlap = (minDist - dist) * 0.5;
          const nx = (a.x - b.x) / dist;
          const ny = (a.y - b.y) / dist;
          a.x += nx * overlap;
          a.y += ny * overlap;
          b.x -= nx * overlap;
          b.y -= ny * overlap;
        }
      }
    }
  }
}

// ─── Main Game ─────────────────────────────────────────────────────────────────
class Game {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.state = GAME_STATE.MENU;
    this.sound = new SoundManager();
    this.input = new InputManager(this.canvas);
    this.player = new Player();
    this.waveManager = new WaveManager(this);
    this.collision = new CollisionSystem(this);

    this.bulletPool = new ObjectPool(() => new Bullet(), 80);
    this.enemyPool = new ObjectPool(() => new Enemy(), 120);
    this.particlePool = new ObjectPool(() => new Particle(), 200);
    this.pickupPool = new ObjectPool(() => new Pickup(), 20);

    this.enemiesById = new Map();
    this._nextEnemyId = 1;

    this.worldWidth = 2400;
    this.worldHeight = 2400;
    this.camera = { x: 0, y: 0, width: 0, height: 0, scale: 1 };

    this.score = 0;
    this.difficulty = 'normal';
    this.settings = { sound: true, music: true, shake: true, particles: true };
    this.shake = { intensity: 0, duration: 0 };
    this.fps = 60;
    this._fpsFrames = 0;
    this._fpsTimer = 0;

    this._loopBound = this.loop.bind(this);
    this._running = false;
    this._lastTime = 0;
    this._uiInitialized = false;

    this._bannerTimer = 0;
    this._levelBannerTimer = 0;
  }

  init() {
    this.input.init();
    this.loadSettings();
    this.setupUI();
    this.resize();
    this.updateMenuHighScore();

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.canvas.parentElement || document.body);

    window.addEventListener('resize', () => this.resize());
    this._running = true;
    this._lastTime = performance.now();
    requestAnimationFrame(this._loopBound);
  }

  loadSettings() {
    const saved = StorageManager.getSettings();
    this.settings = { sound: true, music: true, shake: true, particles: true, difficulty: 'normal', ...saved };
    this.difficulty = this.settings.difficulty || 'normal';
    this.sound.enabled = this.settings.sound !== false;
    this.applySettingsToUI();
  }

  saveSettings() {
    this.settings.difficulty = this.difficulty;
    StorageManager.saveSettings(this.settings);
  }

  applySettingsToUI() {
    const toggles = [
      ['soundToggle', 'sound'],
      ['musicToggle', 'music'],
      ['shakeToggle', 'shake'],
      ['particlesToggle', 'particles'],
    ];
    for (const [id, key] of toggles) {
      const el = document.getElementById(id);
      if (el) {
        const on = this.settings[key] !== false;
        el.setAttribute('aria-pressed', String(on));
        el.textContent = on ? 'ON' : 'OFF';
      }
    }
    const diff = document.getElementById('difficultySelect');
    if (diff) diff.value = this.difficulty;
  }

  setupUI() {
    if (this._uiInitialized) return;
    this._uiInitialized = true;

    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    bind('btnPlay', () => this.startGame());
    bind('btnPlayAgain', () => this.startGame());
    bind('btnResume', () => this.resume());
    bind('btnRestart', () => this.restart());
    bind('btnQuit', () => this.quitToMenu());
    bind('btnGameOverMenu', () => this.quitToMenu());
    bind('btnSettings', () => this.showSettings());
    bind('btnPauseSettings', () => this.showSettings());
    bind('btnSettingsBack', () => this.hideSettings());
    bind('mobilePauseBtn', () => this.togglePause());

    document.querySelectorAll('.toggle-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.setting;
        this.settings[key] = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', String(this.settings[key]));
        btn.textContent = this.settings[key] ? 'ON' : 'OFF';
        if (key === 'sound') this.sound.enabled = this.settings.sound;
        this.saveSettings();
      });
    });

    const diffSelect = document.getElementById('difficultySelect');
    if (diffSelect) {
      diffSelect.addEventListener('change', () => {
        this.difficulty = diffSelect.value;
        this.saveSettings();
      });
    }
  }

  resize() {
    const parent = this.canvas.parentElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.width = w;
    this.camera.height = h;
    this.camera.scale = 1;
  }

  showScreen(screenId) {
    const screens = ['mainMenu', 'pauseMenu', 'settingsMenu', 'gameOverMenu', 'hud', 'mobileControls'];
    for (const id of screens) {
      const el = document.getElementById(id);
      if (!el) continue;
      const show =
        (screenId === 'menu' && id === 'mainMenu') ||
        (screenId === 'pause' && id === 'pauseMenu') ||
        (screenId === 'settings' && id === 'settingsMenu') ||
        (screenId === 'gameOver' && id === 'gameOverMenu') ||
        (screenId === 'playing' && (id === 'hud' || (id === 'mobileControls' && this.input.isMobile)));
      el.classList.toggle('hidden', !show);
      el.setAttribute('aria-hidden', String(!show));
    }
  }

  updateMenuHighScore() {
    const el = document.getElementById('menuHighScore');
    if (el) el.textContent = StorageManager.getHighScore();
  }

  startGame() {
    this.fullReset();
    this.state = GAME_STATE.PLAYING;
    this.showScreen('playing');
    this.sound.init();
    this.sound.resume();
    this.player.init(this.worldWidth / 2, this.worldHeight / 2);
    this.waveManager.reset();
    this.waveManager.waveBreakTimer = 1.5;
    this.canvas.focus?.();
  }

  fullReset() {
    this.bulletPool.releaseAll();
    this.enemyPool.releaseAll();
    this.particlePool.releaseAll();
    this.pickupPool.releaseAll();
    this.enemiesById.clear();
    this._nextEnemyId = 1;
    this.player.reset();
    this.player.init(this.worldWidth / 2, this.worldHeight / 2);
    this.waveManager.reset();
    this.score = 0;
    this.shake = { intensity: 0, duration: 0 };
    this._bannerTimer = 0;
    this._levelBannerTimer = 0;
    this.collision.spatial.clear();
  }

  restart() {
    this.fullReset();
    this.state = GAME_STATE.PLAYING;
    this.showScreen('playing');
    this.waveManager.waveBreakTimer = 1.5;
    document.getElementById('pauseMenu')?.classList.add('hidden');
  }

  quitToMenu() {
    this.fullReset();
    this.state = GAME_STATE.MENU;
    this.showScreen('menu');
    this.updateMenuHighScore();
  }

  togglePause() {
    if (this.state === GAME_STATE.PLAYING) {
      this.state = GAME_STATE.PAUSED;
      this.showScreen('pause');
    } else if (this.state === GAME_STATE.PAUSED) {
      this.resume();
    }
    // Ignore pause toggle in menu / game over
  }

  resume() {
    this.state = GAME_STATE.PLAYING;
    this.showScreen('playing');
    this._lastTime = performance.now();
  }

  showSettings() {
    this.applySettingsToUI();
    document.getElementById('settingsMenu')?.classList.remove('hidden');
  }

  hideSettings() {
    document.getElementById('settingsMenu')?.classList.add('hidden');
    if (this.state === GAME_STATE.MENU) this.showScreen('menu');
  }

  gameOver() {
    this.state = GAME_STATE.GAME_OVER;
    const isNewHigh = StorageManager.setHighScore(this.score);
    document.getElementById('finalScore').textContent = this.score;
    document.getElementById('finalWave').textContent = this.waveManager.wave;
    document.getElementById('finalLevel').textContent = this.player.level;
    const row = document.getElementById('newHighScoreRow');
    if (row) row.classList.toggle('hidden', !isNewHigh);
    this.showScreen('gameOver');
    this.updateMenuHighScore();
  }

  /** Safe spawn position — away from player and other enemies */
  findSpawnPosition(radius, isBoss = false) {
    const minPlayerDist = isBoss ? MIN_SPAWN_DIST_PLAYER + 40 : MIN_SPAWN_DIST_PLAYER;
    const margin = radius + 30;
    const maxAttempts = 40;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const x = Utils.randomRange(margin, this.worldWidth - margin);
      const y = Utils.randomRange(margin, this.worldHeight - margin);

      if (Utils.dist(x, y, this.player.x, this.player.y) < minPlayerDist) continue;

      let clear = true;
      for (const e of this.enemyPool.active) {
        if (Utils.dist(x, y, e.x, e.y) < MIN_SPAWN_DIST_ENEMY + radius + e.radius) {
          clear = false;
          break;
        }
      }
      if (clear) return { x, y };
    }

    const angle = Utils.randomRange(0, Math.PI * 2);
    const dist = minPlayerDist + 50;
    return {
      x: Utils.clamp(this.player.x + Math.cos(angle) * dist, margin, this.worldWidth - margin),
      y: Utils.clamp(this.player.y + Math.sin(angle) * dist, margin, this.worldHeight - margin),
    };
  }

  spawnEnemy(isBoss = false) {
    const diff = DIFFICULTY[this.difficulty] || DIFFICULTY.normal;
    const wave = this.waveManager.wave;
    const radius = isBoss ? 42 : 14 + Math.min(wave * 0.3, 8);
    const pos = this.findSpawnPosition(radius, isBoss);

    const enemy = this.enemyPool.acquire();
    const id = this._nextEnemyId++;
    const baseHp = isBoss ? 400 + wave * 80 : 25 + wave * 8;
    const hp = baseHp * diff.enemyHp;

    enemy.init({
      id,
      x: pos.x,
      y: pos.y,
      radius,
      hp,
      maxHp: hp,
      speed: isBoss
        ? SPAWN_CONFIG.bossSpeed
        : SPAWN_CONFIG.zombieSpeedBase + wave * SPAWN_CONFIG.zombieSpeedPerWave,
      damage: (isBoss ? 25 : 8 + wave * 0.5) * diff.enemyDmg,
      xpValue: isBoss ? 150 : 10 + wave * 2,
      scoreValue: Math.floor((isBoss ? 500 : 10 + wave * 5) * diff.scoreMult),
      isBoss,
      active: true,
    });
    this.enemiesById.set(id, enemy);
  }

  spawnBoss() {
    this.spawnEnemy(true);
  }

  killEnemy(enemy) {
    const diff = DIFFICULTY[this.difficulty] || DIFFICULTY.normal;
    this.score += Math.floor(enemy.scoreValue * diff.scoreMult);
    this.sound.play('enemyDeath');
    this.spawnDeathParticles(enemy.x, enemy.y, enemy.isBoss);

    if (this.settings.shake) {
      this.shake.intensity = enemy.isBoss ? 12 : 4;
      this.shake.duration = enemy.isBoss ? 0.35 : 0.15;
    }

    const leveled = this.player.addXp(enemy.xpValue);
    if (leveled) this.onLevelUp();

    if (Math.random() < 0.08) this.spawnPickup('health', '', 20 + Utils.randomInt(5, 15));
    if (Math.random() < 0.04) {
      const type = POWERUP_TYPES[Utils.randomInt(0, POWERUP_TYPES.length - 1)];
      this.spawnPickup('powerup', type);
    }

    this.enemiesById.delete(enemy.id);
    enemy.active = false;
    this.enemyPool.release(enemy);
    this.waveManager.enemiesRemaining = Math.max(0, this.waveManager.enemiesRemaining - 1);
  }

  spawnPickup(type, subType = '', healAmount = 25) {
    const angle = Utils.randomRange(0, Math.PI * 2);
    const dist = Utils.randomRange(20, 50);
    const pickup = this.pickupPool.acquire();
    pickup.init(
      this.player.x + Math.cos(angle) * dist,
      this.player.y + Math.sin(angle) * dist,
      type,
      subType,
      healAmount
    );
  }

  collectPickup(pickup) {
    if (pickup.type === 'health') {
      this.player.heal(pickup.healAmount);
    } else {
      this.player.applyPowerup(pickup.subType, 8);
    }
    this.sound.play('pickup');
    this.pickupPool.release(pickup);
  }

  shoot() {
    const weapon = this.player.getWeapon();
    if (this.player.fireCooldown > 0) return;
    this.player.fireCooldown = weapon.fireRate;
    this.player.muzzleFlash = Math.min(0.12, weapon.fireRate * 0.5);

    const baseAngle = this.player.angle;
    for (let i = 0; i < weapon.bullets; i++) {
      const spread = (i - (weapon.bullets - 1) / 2) * weapon.spread;
      const angle = baseAngle + spread + Utils.randomRange(-0.02, 0.02);
      const ox = this.player.x + Math.cos(angle) * 22;
      const oy = this.player.y + Math.sin(angle) * 22;
      const bullet = this.bulletPool.acquire();
      bullet.init(ox, oy, angle, weapon.damage, weapon.speed, weapon.pierce, weapon.id);
    }
    this.sound.play('shoot');
  }

  spawnHitParticles(x, y, count) {
    if (!this.settings.particles) return;
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      const a = Utils.randomRange(0, Math.PI * 2);
      const spd = Utils.randomRange(80, 200);
      p.init(x, y, Math.cos(a) * spd, Math.sin(a) * spd, Utils.randomRange(0.2, 0.5), Utils.randomRange(2, 4), THEME.hitParticle);
    }
  }

  spawnDeathParticles(x, y, isBoss) {
    if (!this.settings.particles) return;
    const count = isBoss ? 30 : 10;
    const color = isBoss ? THEME.bossDeath : THEME.deathParticle;
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      const a = Utils.randomRange(0, Math.PI * 2);
      const spd = Utils.randomRange(60, isBoss ? 280 : 160);
      p.init(x, y, Math.cos(a) * spd, Math.sin(a) * spd, Utils.randomRange(0.3, 0.8), Utils.randomRange(2, isBoss ? 8 : 5), color);
    }
  }

  onPlayerHit() {
    this.sound.play('playerHit');
    if (this.settings.shake) {
      this.shake.intensity = 8;
      this.shake.duration = 0.2;
    }
    const overlay = document.getElementById('damageOverlay');
    if (overlay) {
      overlay.classList.add('active');
      setTimeout(() => overlay.classList.remove('active'), 150);
    }
    if (this.player.health <= 0) this.gameOver();
  }

  onLevelUp() {
    this.sound.play('levelUp');
    this._levelBannerTimer = 2;
    const banner = document.getElementById('levelUpBanner');
    if (banner) banner.classList.remove('hidden');
  }

  showWaveBanner(wave, isBoss) {
    this._bannerTimer = 2.5;
    const banner = document.getElementById('waveBanner');
    const text = document.getElementById('waveBannerText');
    if (banner && text) {
      text.textContent = isBoss ? `BOSS WAVE ${wave}` : `WAVE ${wave}`;
      banner.classList.remove('hidden');
    }
  }

  onWaveComplete() {
    this.score += 50 * this.waveManager.wave;
    if (this.player.health < this.player.maxHealth) {
      this.player.heal(5 + this.waveManager.wave * 2);
    }
  }

  updateCamera() {
    const targetX = this.player.x;
    const targetY = this.player.y;
    this.camera.x = Utils.lerp(this.camera.x || targetX, targetX, 0.12);
    this.camera.y = Utils.lerp(this.camera.y || targetY, targetY, 0.12);
  }

  update(dt) {
    if (this.input.isPressed('p')) {
      this.input.keys.delete('p');
      this.togglePause();
    }
    if (this.input.isPressed('r')) {
      this.input.keys.delete('r');
      if (this.state === GAME_STATE.PLAYING || this.state === GAME_STATE.PAUSED) {
        this.restart();
      }
    }

    if (this.state !== GAME_STATE.PLAYING) return;

    this.player.update(dt, this.input, this.worldWidth, this.worldHeight);
    this.player.angle = this.input.getAimAngle(this.player.x, this.player.y, this.camera);

    if (this.input.wantsShoot()) this.shoot();

    this.waveManager.update(dt);

    for (const enemy of this.enemyPool.active) {
      enemy.update(dt, this.player.x, this.player.y);
    }
    this.collision.separateEnemies();

    for (const bullet of this.bulletPool.active) {
      if (!bullet.update(dt, this.worldWidth, this.worldHeight)) {
        this.bulletPool.release(bullet);
      }
    }

    this.collision.checkBullets();
    this.collision.checkPlayerEnemy();
    this.collision.checkPickups();

    for (const p of this.particlePool.active) {
      if (!p.update(dt)) this.particlePool.release(p);
    }

    for (const pickup of this.pickupPool.active) {
      const magnetRange = this.player.powerups.magnet > 0 ? 200 : 0;
      if (!pickup.update(dt, this.player.x, this.player.y, magnetRange)) {
        this.pickupPool.release(pickup);
      }
    }

    if (this.shake.duration > 0) {
      this.shake.duration -= dt;
      if (this.shake.duration <= 0) this.shake.intensity = 0;
    }

    if (this._bannerTimer > 0) {
      this._bannerTimer -= dt;
      if (this._bannerTimer <= 0) document.getElementById('waveBanner')?.classList.add('hidden');
    }
    if (this._levelBannerTimer > 0) {
      this._levelBannerTimer -= dt;
      if (this._levelBannerTimer <= 0) document.getElementById('levelUpBanner')?.classList.add('hidden');
    }

    this.updateCamera();
    this.updateHUD();
  }

  updateHUD() {
    const p = this.player;
    const w = p.getWeapon();
    document.getElementById('scoreDisplay').textContent = this.score;
    document.getElementById('waveDisplay').textContent = this.waveManager.wave;
    document.getElementById('levelDisplay').textContent = p.level;
    document.getElementById('healthText').textContent = `${Math.ceil(p.health)} / ${p.maxHealth}`;
    document.getElementById('xpText').textContent = `${Math.floor(p.xp)} / ${p.xpToNext}`;
    document.getElementById('healthBar').style.width = `${(p.health / p.maxHealth) * 100}%`;
    document.getElementById('xpBar').style.width = `${(p.xp / p.xpToNext) * 100}%`;
    document.getElementById('weaponName').textContent = w.name;
    const powerStr = Object.entries(p.powerups)
      .filter(([, v]) => v > 0)
      .map(([k]) => k.toUpperCase())
      .join(' · ');
    document.getElementById('ammoInfo').textContent = powerStr || 'Ready';
    document.getElementById('fpsDisplay').textContent = Math.round(this.fps);
  }

  draw() {
    const ctx = this.ctx;
    const cw = this.camera.width;
    const ch = this.camera.height;

    ctx.save();
    ctx.fillStyle = THEME.clear;
    ctx.fillRect(0, 0, cw, ch);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shake.intensity > 0 && this.settings.shake) {
      shakeX = (Math.random() - 0.5) * this.shake.intensity;
      shakeY = (Math.random() - 0.5) * this.shake.intensity;
    }

    ctx.save();
    ctx.translate(cw / 2 + shakeX, ch / 2 + shakeY);
    ctx.scale(1, 1);
    ctx.translate(-this.camera.x, -this.camera.y);

    this.drawArena(ctx);

    for (const pickup of this.pickupPool.active) {
      if (pickup.active) pickup.draw(ctx);
    }

    for (const enemy of this.enemyPool.active) {
      if (enemy.active) enemy.draw(ctx);
    }

    this.player.draw(ctx, this.player.getWeapon());

    for (const bullet of this.bulletPool.active) {
      if (bullet.active) bullet.draw(ctx);
    }

    for (const p of this.particlePool.active) {
      if (p.active) p.draw(ctx);
    }

    ctx.restore();
    ctx.restore();
  }

  drawArena(ctx) {
    const gridSize = 80;
    ctx.strokeStyle = THEME.grid;
    ctx.lineWidth = 1;
    const startX = Math.floor((this.camera.x - this.camera.width) / gridSize) * gridSize;
    const endX = Math.ceil((this.camera.x + this.camera.width) / gridSize) * gridSize;
    const startY = Math.floor((this.camera.y - this.camera.height) / gridSize) * gridSize;
    const endY = Math.ceil((this.camera.y + this.camera.height) / gridSize) * gridSize;

    for (let x = startX; x <= endX; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.worldHeight);
      ctx.stroke();
    }
    for (let y = startY; y <= endY; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.worldWidth, y);
      ctx.stroke();
    }

    ctx.strokeStyle = THEME.arenaBorder;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, this.worldWidth - 4, this.worldHeight - 4);
  }

  loop(now) {
    if (!this._running) return;
    requestAnimationFrame(this._loopBound);

    let dt = (now - this._lastTime) / 1000;
    this._lastTime = now;
    if (dt > MAX_DELTA) dt = MAX_DELTA;

    this._fpsFrames++;
    this._fpsTimer += dt;
    if (this._fpsTimer >= 0.5) {
      this.fps = this._fpsFrames / this._fpsTimer;
      this._fpsFrames = 0;
      this._fpsTimer = 0;
    }

    if (this.state === GAME_STATE.PLAYING || this.state === GAME_STATE.PAUSED) {
      this.update(dt);
    }

    if (this.state === GAME_STATE.PLAYING || this.state === GAME_STATE.PAUSED) {
      this.draw();
    }
  }
}

// ─── Bootstrap ─────────────────────────────────────────────────────────────────
const game = new Game();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => game.init());
} else {
  game.init();
}

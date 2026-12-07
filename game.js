/* NEON OVERDRIVE — Core 60FPS Neon Arcade Shooter Engine */
(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const sfx = window.soundEngine;

  // DOM Elements
  const hud = document.getElementById('hud');
  const hudBottom = document.getElementById('hudBottom');
  const hudScore = document.getElementById('hudScore');
  const hudCombo = document.getElementById('hudCombo');
  const comboWrap = document.getElementById('comboWrap');
  const hudComboBar = document.getElementById('hudComboBar');
  const hudWave = document.getElementById('hudWave');
  const hudWeapon = document.getElementById('hudWeapon');
  const hullPips = document.getElementById('hullPips');
  const dashBarFill = document.getElementById('dashBarFill');
  const overdriveBarFill = document.getElementById('overdriveBarFill');
  const overdriveStatus = document.getElementById('overdriveStatus');
  const overdriveGroup = document.querySelector('.overdrive-group');

  const bossBarWrap = document.getElementById('bossBarWrap');
  const bossNameEl = document.getElementById('bossName');
  const bossHpText = document.getElementById('bossHpText');
  const bossBarFill = document.getElementById('bossBarFill');

  const banner = document.getElementById('banner');
  const bannerSub = document.getElementById('bannerSub');
  const bannerMain = document.getElementById('bannerMain');

  const startScreen = document.getElementById('startScreen');
  const pauseScreen = document.getElementById('pauseScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');

  const startScoreList = document.getElementById('startScoreList');
  const gameOverScoreList = document.getElementById('gameOverScoreList');
  const finalScoreEl = document.getElementById('finalScore');
  const finalWaveEl = document.getElementById('finalWave');
  const finalComboEl = document.getElementById('finalCombo');
  const finalKillsEl = document.getElementById('finalKills');
  const newRecordBadge = document.getElementById('newRecordBadge');

  const btnStart = document.getElementById('btnStart');
  const btnAutoFire = document.getElementById('btnAutoFire');
  const btnMute = document.getElementById('btnMute');
  const btnPause = document.getElementById('btnPause');
  const btnResume = document.getElementById('btnResume');
  const btnRestartFromPause = document.getElementById('btnRestartFromPause');
  const btnQuitToMenu = document.getElementById('btnQuitToMenu');
  const btnPlayAgain = document.getElementById('btnPlayAgain');
  const btnBackMenu = document.getElementById('btnBackMenu');

  // Touch Controls
  const touchControls = document.getElementById('touchControls');
  const stickLeft = document.getElementById('stickLeft');
  const knobLeft = document.getElementById('knobLeft');
  const stickRight = document.getElementById('stickRight');
  const knobRight = document.getElementById('knobRight');
  const touchDashBtn = document.getElementById('touchDash');
  const touchOverdriveBtn = document.getElementById('touchOverdrive');

  const STORAGE_KEY = 'neon_overdrive_scores_v1';
  const WEAPONS = {
    PULSE: { name: 'PULSE CANNON', color: '#00f0ff', fireRate: 0.115 },
    SCATTER: { name: 'SCATTER BLASTER', color: '#ffb800', fireRate: 0.24 },
    RAIL: { name: 'PLASMA RAIL', color: '#39ff88', fireRate: 0.34 },
    SWARM: { name: 'HOMING SWARM', color: '#ff4d94', fireRate: 0.21 }
  };

  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

  // Input State
  const keys = Object.create(null);
  const mouse = { x: W / 2, y: H / 2, down: false };
  const touchInput = {
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    aiming: false,
    leftId: null,
    rightId: null
  };

  // Game State
  let state = 'MENU'; // MENU | PLAYING | PAUSED | GAMEOVER
  let autoFire = true;
  let score = 0;
  let wave = 1;
  let kills = 0;
  let combo = 1;
  let maxCombo = 1;
  let comboTimer = 0;
  const COMBO_DURATION = 3.2;

  let shakeTime = 0;
  let shakeMag = 0;
  let hitStop = 0;
  let bannerTimer = 0;

  // Overdrive State
  let overdriveCharge = 0; // 0..100
  let overdriveActive = false;
  let overdriveTimer = 0;
  const OVERDRIVE_DURATION = 6.5;

  // Wave Spawning
  let waveEnemiesRemaining = 0;
  let spawnTimer = 0;
  let waveClearDelay = 0;
  let activeBoss = null;

  // Entities
  let player = null;
  let bullets = [];
  let enemyBullets = [];
  let enemies = [];
  let particles = [];
  let shockwaves = [];
  let floatingTexts = [];
  let pickups = [];
  let stars = [];

  function initStars() {
    stars = [];
    const count = 95;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.6 + 0.4,
        depth: Math.random() * 0.7 + 0.3,
        alpha: Math.random() * 0.55 + 0.18
      });
    }
  }
  initStars();

  // High Score Persistence
  function loadScores() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveScore(newScore, waveReached) {
    const list = loadScores();
    const prevBest = list.length ? list[0].score : 0;
    list.push({ score: Math.floor(newScore), wave: waveReached });
    list.sort((a, b) => b.score - a.score);
    const trimmed = list.slice(0, 5);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage errors
    }
    return newScore > prevBest && newScore > 0;
  }

  function renderScoreList(el) {
    const list = loadScores();
    el.innerHTML = '';
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'hs-empty';
      li.textContent = '尚無紀錄 — 展開你的第一場戰鬥！';
      el.appendChild(li);
      return;
    }
    list.forEach((entry, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span><span class="hs-rank">#${i + 1}</span>${entry.score.toLocaleString()}</span><span class="hs-meta">WAVE ${entry.wave}</span>`;
      el.appendChild(li);
    });
  }
  renderScoreList(startScoreList);

  // Utility
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function showBanner(sub, main, isDanger = false, duration = 2.0) {
    bannerSub.textContent = sub;
    bannerMain.textContent = main;
    banner.classList.toggle('danger', isDanger);
    banner.classList.remove('hidden');
    bannerTimer = duration;
  }

  function addShake(mag, time = 0.18) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTime = Math.max(shakeTime, time);
  }

  function spawnParticles(x, y, color, count = 14, speed = 220, size = 3) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.95) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.25 + Math.random() * 0.42,
        maxLife: 0.65,
        size: size * (0.5 + Math.random() * 0.9),
        color
      });
    }
  }

  function spawnShockwave(x, y, maxR, color, width = 3) {
    shockwaves.push({
      x,
      y,
      r: 8,
      maxR,
      color,
      width,
      life: 0.35,
      maxLife: 0.35
    });
  }

  function spawnFloatingText(x, y, text, color = '#fff', size = 14) {
    floatingTexts.push({
      x,
      y,
      vy: -48,
      text,
      color,
      size,
      life: 0.78,
      maxLife: 0.78
    });
  }

  // Player Factory
  function createPlayer() {
    return {
      x: W / 2,
      y: H / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: 15,
      speed: 350,
      hp: 5,
      maxHp: 5,
      invuln: 0,
      fireCd: 0,
      weapon: 'PULSE',
      weaponTimer: 0,
      dashCd: 0,
      dashMaxCd: 1.5,
      dashTime: 0,
      dashDx: 0,
      dashDy: 0,
      afterimages: []
    };
  }

  function renderHullPips() {
    hullPips.innerHTML = '';
    for (let i = 0; i < player.maxHp; i++) {
      const pip = document.createElement('div');
      pip.className = 'hull-pip';
      if (i < player.hp) {
        pip.classList.add(player.hp <= 2 ? 'low' : 'filled');
      }
      hullPips.appendChild(pip);
    }
  }

  function updateHUD() {
    if (!player) return;
    hudScore.textContent = Math.floor(score).toLocaleString();
    hudWave.textContent = String(wave);
    hudCombo.textContent = `x${combo}`;
    comboWrap.classList.toggle('active', combo > 1);
    hudComboBar.style.width = `${clamp((comboTimer / COMBO_DURATION) * 100, 0, 100)}%`;

    const wInfo = WEAPONS[player.weapon] || WEAPONS.PULSE;
    hudWeapon.textContent = player.weapon === 'PULSE'
      ? wInfo.name
      : `${wInfo.name} (${Math.ceil(player.weaponTimer)}s)`;
    hudWeapon.style.color = wInfo.color;

    const dashPct = clamp(1 - player.dashCd / player.dashMaxCd, 0, 1) * 100;
    dashBarFill.style.width = `${dashPct}%`;

    if (overdriveActive) {
      const odPct = clamp((overdriveTimer / OVERDRIVE_DURATION) * 100, 0, 100);
      overdriveBarFill.style.width = `${odPct}%`;
      overdriveStatus.textContent = 'ACTIVE!';
      overdriveGroup.classList.add('ready');
    } else {
      overdriveBarFill.style.width = `${clamp(overdriveCharge, 0, 100)}%`;
      overdriveStatus.textContent = overdriveCharge >= 100 ? 'PRESS [E] READY!' : `${Math.floor(overdriveCharge)}%`;
      overdriveGroup.classList.toggle('ready', overdriveCharge >= 100);
    }

    if (activeBoss && activeBoss.hp > 0) {
      bossBarWrap.classList.remove('hidden');
      const pct = clamp((activeBoss.hp / activeBoss.maxHp) * 100, 0, 100);
      bossBarFill.style.width = `${pct}%`;
      bossHpText.textContent = `${Math.ceil(pct)}%`;
      bossNameEl.textContent = activeBoss.name;
    } else {
      bossBarWrap.classList.add('hidden');
    }
  }

  // Wave & Enemy Spawning
  function startWave(num) {
    wave = num;
    activeBoss = null;
    const isBossWave = wave % 5 === 0;

    if (isBossWave) {
      waveEnemiesRemaining = 4 + Math.floor(wave * 0.6);
      spawnTimer = 1.6;
      spawnBoss();
      sfx.playBossWarning();
      showBanner(`WARNING // WAVE ${String(wave).padStart(2, '0')}`, activeBoss.name, true, 2.5);
    } else {
      waveEnemiesRemaining = 7 + wave * 3;
      spawnTimer = 0.5;
      showBanner(`WAVE ${String(wave).padStart(2, '0')}`, wave === 1 ? 'ENGAGE' : 'HOSTILES INCOMING', false, 1.8);
    }
  }

  function randomEdgePos(pad = 40) {
    const side = Math.floor(Math.random() * 4);
    if (side === 0) return { x: Math.random() * W, y: -pad };
    if (side === 1) return { x: W + pad, y: Math.random() * H };
    if (side === 2) return { x: Math.random() * W, y: H + pad };
    return { x: -pad, y: Math.random() * H };
  }

  function spawnEnemy(forcedType = null, pos = null) {
    const p = pos || randomEdgePos();
    let type = forcedType;
    if (!type) {
      const r = Math.random();
      if (wave >= 4 && r < 0.16) type = 'PHANTOM';
      else if (wave >= 3 && r < 0.34) type = 'ORBITER';
      else if (wave >= 2 && r < 0.56) type = 'SPLITTER';
      else if (r < 0.78) type = 'SNIPER';
      else type = 'DRIFTER';
    }

    const scale = 1 + (wave - 1) * 0.12;
    const defs = {
      DRIFTER: { hp: 22 * scale, r: 14, speed: 155 + wave * 4, color: '#00f0ff', score: 100 },
      SNIPER: { hp: 30 * scale, r: 16, speed: 110, color: '#ffb800', score: 160 },
      SPLITTER: { hp: 46 * scale, r: 20, speed: 95, color: '#ff4d94', score: 210 },
      MINI: { hp: 14 * scale, r: 9, speed: 210, color: '#ff7eb3', score: 65 },
      ORBITER: { hp: 58 * scale, r: 21, speed: 85, color: '#ff2e63', score: 260 },
      PHANTOM: { hp: 40 * scale, r: 15, speed: 140, color: '#63a4ff', score: 240 }
    };

    const d = defs[type];
    enemies.push({
      type,
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      hp: d.hp,
      maxHp: d.hp,
      radius: d.r,
      speed: d.speed,
      color: d.color,
      score: d.score,
      angle: 0,
      shootCd: 1.0 + Math.random() * 1.4,
      dashState: 0,
      dashTimer: 1.4 + Math.random(),
      hitFlash: 0
    });
  }

  function spawnBoss() {
    const tier = Math.floor(wave / 5);
    const names = ['AETHER CORE', 'HYPERION NEXUS', 'SOLARIS VORTEX', 'OMEGA SINGULARITY'];
    const name = names[(tier - 1) % names.length] + (tier > names.length ? ` MK-${tier}` : '');
    const maxHp = 650 + tier * 420;
    const boss = {
      type: 'BOSS',
      name,
      x: W / 2,
      y: -90,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      radius: 46,
      speed: 78,
      color: '#ff2e63',
      score: 2500 * tier,
      angle: 0,
      phaseTimer: 0,
      shootCd: 1.2,
      spiralAngle: 0,
      hitFlash: 0
    };
    enemies.push(boss);
    activeBoss = boss;
  }

  function maybeDropPickup(x, y, isBoss = false) {
    const chance = isBoss ? 1 : 0.14;
    if (Math.random() > chance) return;

    const pool = ['SCATTER', 'RAIL', 'SWARM', 'OVERDRIVE', 'NOVA', 'REPAIR'];
    let kind;
    if (isBoss) {
      kind = player.hp < player.maxHp ? 'REPAIR' : 'NOVA';
    } else if (player.hp <= 2 && Math.random() < 0.35) {
      kind = 'REPAIR';
    } else {
      kind = pool[Math.floor(Math.random() * pool.length)];
    }

    const colors = {
      SCATTER: '#ffb800',
      RAIL: '#39ff88',
      SWARM: '#ff4d94',
      OVERDRIVE: '#00f0ff',
      NOVA: '#ff2e63',
      REPAIR: '#39ff88'
    };

    const labels = {
      SCATTER: 'SPREAD',
      RAIL: 'RAIL',
      SWARM: 'SWARM',
      OVERDRIVE: 'OD+',
      NOVA: 'EMP',
      REPAIR: '+HP'
    };

    pickups.push({
      x,
      y,
      kind,
      color: colors[kind],
      label: labels[kind],
      radius: 13,
      life: 11,
      pulse: Math.random() * Math.PI * 2
    });
  }

  // Player Actions
  function triggerDash() {
    if (!player || state !== 'PLAYING') return;
    if (player.dashCd > 0 || player.dashTime > 0) return;

    let dx = 0;
    let dy = 0;
    if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) dx += 1;
    if (Math.abs(touchInput.moveX) > 0.1 || Math.abs(touchInput.moveY) > 0.1) {
      dx = touchInput.moveX;
      dy = touchInput.moveY;
    }

    if (dx === 0 && dy === 0) {
      dx = Math.cos(player.angle);
      dy = Math.sin(player.angle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    player.dashDx = dx;
    player.dashDy = dy;
    player.dashTime = 0.17;
    player.dashCd = overdriveActive ? player.dashMaxCd * 0.55 : player.dashMaxCd;
    player.invuln = Math.max(player.invuln, 0.28);

    sfx.playDash();
    spawnShockwave(player.x, player.y, 64, '#00f0ff', 2.5);
    spawnParticles(player.x, player.y, '#00f0ff', 14, 240, 2.5);
  }

  function triggerOverdrive() {
    if (!player || state !== 'PLAYING') return;
    if (overdriveActive || overdriveCharge < 100) return;

    overdriveActive = true;
    overdriveCharge = 0;
    overdriveTimer = OVERDRIVE_DURATION;
    sfx.playOverdrive();
    sfx.setOverdrive(true);
    addShake(12, 0.35);
    spawnShockwave(player.x, player.y, Math.max(W, H) * 0.55, '#ffb800', 5);
    showBanner('MAXIMUM POWER', 'OVERDRIVE ENGAGED', false, 1.3);

    // Clear nearby enemy bullets on activation
    enemyBullets = enemyBullets.filter((b) => {
      if (dist(player.x, player.y, b.x, b.y) < 320) {
        spawnParticles(b.x, b.y, '#ffb800', 4, 100, 2);
        return false;
      }
      return true;
    });
  }

  function triggerEMP() {
    sfx.playExplosion(2.2);
    addShake(14, 0.35);
    spawnShockwave(player.x, player.y, Math.max(W, H) * 0.7, '#ff2e63', 6);
    enemyBullets.forEach((b) => spawnParticles(b.x, b.y, '#ff2e63', 3, 90, 2));
    enemyBullets = [];
    enemies.forEach((e) => {
      const dmg = e.type === 'BOSS' ? 140 : 120;
      damageEnemy(e, dmg, '#ff2e63');
    });
    spawnFloatingText(player.x, player.y - 26, 'EMP NOVA!', '#ff2e63', 18);
  }

  function fireWeapon() {
    const w = player.weapon;
    const rateMult = overdriveActive ? 0.52 : 1;
    player.fireCd = WEAPONS[w].fireRate * rateMult;

    const a = player.angle;
    const muzzleX = player.x + Math.cos(a) * 18;
    const muzzleY = player.y + Math.sin(a) * 18;
    sfx.playShoot(w);

    const dmgBoost = overdriveActive ? 1.55 : 1;
    const color = overdriveActive ? '#ffb800' : WEAPONS[w].color;

    if (w === 'PULSE') {
      const perpX = -Math.sin(a) * 6;
      const perpY = Math.cos(a) * 6;
      [-1, 1].forEach((side) => {
        bullets.push({
          x: muzzleX + perpX * side,
          y: muzzleY + perpY * side,
          vx: Math.cos(a) * 840,
          vy: Math.sin(a) * 840,
          radius: 4,
          damage: 13 * dmgBoost,
          color,
          pierce: overdriveActive ? 1 : 0,
          life: 1.1,
          homing: false
        });
      });
    } else if (w === 'SCATTER') {
      const pellets = overdriveActive ? 7 : 5;
      const spread = 0.48;
      for (let i = 0; i < pellets; i++) {
        const offset = ((i / (pellets - 1)) - 0.5) * spread;
        const ang = a + offset;
        bullets.push({
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(ang) * 760,
          vy: Math.sin(ang) * 760,
          radius: 4.5,
          damage: 14 * dmgBoost,
          color,
          pierce: 0,
          life: 0.72,
          homing: false
        });
      }
    } else if (w === 'RAIL') {
      bullets.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * 1350,
        vy: Math.sin(a) * 1350,
        radius: 6,
        damage: 44 * dmgBoost,
        color,
        pierce: 5,
        life: 0.85,
        isRail: true,
        homing: false
      });
      addShake(3.5, 0.08);
    } else if (w === 'SWARM') {
      const count = overdriveActive ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * 0.35;
        const ang = a + offset;
        bullets.push({
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(ang) * 460,
          vy: Math.sin(ang) * 460,
          radius: 4.5,
          damage: 17 * dmgBoost,
          color,
          pierce: 0,
          life: 2.1,
          homing: true
        });
      }
    }
  }

  function damageEnemy(e, dmg, hitColor = '#fff') {
    e.hp -= dmg;
    e.hitFlash = 0.09;
    if (e.hp > 0) {
      sfx.playHit();
      spawnParticles(e.x, e.y, hitColor, 4, 120, 2);
      return;
    }

    // Enemy Destroyed
    const isBoss = e.type === 'BOSS';
    kills++;
    combo = Math.min(16, combo + 1);
    maxCombo = Math.max(maxCombo, combo);
    comboTimer = COMBO_DURATION;

    const odMult = overdriveActive ? 2 : 1;
    const pts = e.score * combo * odMult;
    score += pts;

    if (!overdriveActive) {
      overdriveCharge = Math.min(100, overdriveCharge + (isBoss ? 50 : 6.5));
    }

    sfx.playExplosion(isBoss ? 2.8 : 1.0);
    addShake(isBoss ? 18 : 5, isBoss ? 0.45 : 0.14);
    if (isBoss) hitStop = 0.09;

    spawnParticles(e.x, e.y, e.color, isBoss ? 65 : 22, isBoss ? 380 : 250, isBoss ? 4.5 : 3);
    spawnShockwave(e.x, e.y, isBoss ? 190 : e.radius * 3.1, e.color, isBoss ? 5 : 2.5);
    spawnFloatingText(e.x, e.y - 10, `+${pts.toLocaleString()}`, overdriveActive ? '#ffb800' : e.color, isBoss ? 22 : 13);

    maybeDropPickup(e.x, e.y, isBoss);

    if (e.type === 'SPLITTER') {
      for (let i = 0; i < 3; i++) {
        const ang = (Math.PI * 2 * i) / 3 + Math.random() * 0.5;
        spawnEnemy('MINI', { x: e.x + Math.cos(ang) * 16, y: e.y + Math.sin(ang) * 16 });
      }
    }

    if (isBoss) {
      activeBoss = null;
      showBanner('TARGET ELIMINATED', 'BOSS DESTROYED', false, 2.0);
    }
  }

  function damagePlayer() {
    if (!player || player.invuln > 0) return;
    player.hp -= 1;
    player.invuln = 1.35;
    combo = 1;
    comboTimer = 0;

    sfx.playDamage();
    addShake(14, 0.3);
    spawnShockwave(player.x, player.y, 120, '#ff2e63', 4);
    spawnParticles(player.x, player.y, '#ff2e63', 26, 280, 3.5);
    renderHullPips();

    // Push nearby bullets away so player doesn't get trapped
    enemyBullets = enemyBullets.filter((b) => dist(player.x, player.y, b.x, b.y) > 150);

    if (player.hp <= 0) {
      endGame();
    }
  }

  // Lifecycle
  function startGame() {
    sfx.init();
    sfx.setOverdrive(false);
    sfx.startBGM();

    state = 'PLAYING';
    score = 0;
    wave = 1;
    kills = 0;
    combo = 1;
    maxCombo = 1;
    comboTimer = 0;
    overdriveCharge = 0;
    overdriveActive = false;
    overdriveTimer = 0;
    activeBoss = null;
    waveClearDelay = 0;

    bullets = [];
    enemyBullets = [];
    enemies = [];
    particles = [];
    shockwaves = [];
    floatingTexts = [];
    pickups = [];

    player = createPlayer();
    renderHullPips();

    startScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    hudBottom.classList.remove('hidden');
    if (isTouchDevice) touchControls.classList.remove('hidden');

    startWave(1);
    updateHUD();
  }

  function pauseGame() {
    if (state !== 'PLAYING') return;
    state = 'PAUSED';
    pauseScreen.classList.remove('hidden');
  }

  function resumeGame() {
    if (state !== 'PAUSED') return;
    state = 'PLAYING';
    pauseScreen.classList.add('hidden');
  }

  function quitToMenu() {
    state = 'MENU';
    sfx.stopBGM();
    sfx.setOverdrive(false);
    hud.classList.add('hidden');
    hudBottom.classList.add('hidden');
    banner.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    touchControls.classList.add('hidden');
    startScreen.classList.remove('hidden');
    renderScoreList(startScoreList);
  }

  function endGame() {
    state = 'GAMEOVER';
    sfx.stopBGM();
    sfx.setOverdrive(false);
    sfx.playExplosion(2.6);

    const isRecord = saveScore(score, wave);
    finalScoreEl.textContent = Math.floor(score).toLocaleString();
    finalWaveEl.textContent = String(wave);
    finalComboEl.textContent = `x${maxCombo}`;
    finalKillsEl.textContent = String(kills);
    newRecordBadge.classList.toggle('hidden', !isRecord);
    renderScoreList(gameOverScoreList);

    hud.classList.add('hidden');
    hudBottom.classList.add('hidden');
    banner.classList.add('hidden');
    touchControls.classList.add('hidden');
    gameOverScreen.classList.remove('hidden');
  }

  // Update Loop
  function update(dt) {
    // Background star parallax
    const driftSpeed = state === 'PLAYING' ? (overdriveActive ? 72 : 28) : 14;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.y += driftSpeed * s.depth * dt;
      if (s.y > H + 4) {
        s.y = -4;
        s.x = Math.random() * W;
      }
    }

    if (state !== 'PLAYING' || !player) return;

    if (hitStop > 0) {
      hitStop -= dt;
      return;
    }

    if (shakeTime > 0) {
      shakeTime -= dt;
      if (shakeTime <= 0) shakeMag = 0;
    }

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.classList.add('hidden');
    }

    // Overdrive timer
    if (overdriveActive) {
      overdriveTimer -= dt;
      if (overdriveTimer <= 0) {
        overdriveActive = false;
        sfx.setOverdrive(false);
      }
    }

    const enemyTimeScale = overdriveActive ? 0.48 : 1;

    // Combo decay
    if (combo > 1) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 1;
        comboTimer = 0;
      }
    }

    // Player movement
    if (player.invuln > 0) player.invuln -= dt;
    if (player.dashCd > 0) player.dashCd = Math.max(0, player.dashCd - dt);
    if (player.fireCd > 0) player.fireCd -= dt;

    if (player.weapon !== 'PULSE') {
      player.weaponTimer -= dt;
      if (player.weaponTimer <= 0) {
        player.weapon = 'PULSE';
      }
    }

    if (player.dashTime > 0) {
      player.dashTime -= dt;
      const dashSpeed = 980;
      player.x += player.dashDx * dashSpeed * dt;
      player.y += player.dashDy * dashSpeed * dt;
      player.afterimages.push({ x: player.x, y: player.y, angle: player.angle, life: 0.22 });
    } else {
      let mx = 0;
      let my = 0;
      if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) my += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
      if (Math.abs(touchInput.moveX) > 0.08 || Math.abs(touchInput.moveY) > 0.08) {
        mx = touchInput.moveX;
        my = touchInput.moveY;
      }

      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        if (len > 1) {
          mx /= len;
          my /= len;
        }
      }

      const spd = overdriveActive ? player.speed * 1.24 : player.speed;
      player.vx += (mx * spd - player.vx) * Math.min(1, dt * 15);
      player.vy += (my * spd - player.vy) * Math.min(1, dt * 15);
      player.x += player.vx * dt;
      player.y += player.vy * dt;
    }

    // Clamp to arena
    const pad = 22;
    player.x = clamp(player.x, pad, W - pad);
    player.y = clamp(player.y, pad, H - pad);

    // Update afterimages
    for (let i = player.afterimages.length - 1; i >= 0; i--) {
      player.afterimages[i].life -= dt;
      if (player.afterimages[i].life <= 0) player.afterimages.splice(i, 1);
    }

    // Aiming
    if (isTouchDevice && touchInput.aiming) {
      player.angle = Math.atan2(touchInput.aimY, touchInput.aimX);
    } else {
      player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    }

    // Shooting
    const shouldFire = isTouchDevice
      ? (touchInput.aiming || autoFire)
      : (mouse.down || autoFire);

    if (shouldFire && player.fireCd <= 0) {
      fireWeapon();
    }

    // Wave Spawner
    if (waveEnemiesRemaining > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnEnemy();
        waveEnemiesRemaining--;
        spawnTimer = Math.max(0.28, 1.15 - wave * 0.055);
      }
    } else if (enemies.length === 0) {
      waveClearDelay += dt;
      if (waveClearDelay >= 1.4) {
        waveClearDelay = 0;
        startWave(wave + 1);
      }
    }

    // Update Player Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.life -= dt;

      if (b.homing && enemies.length > 0) {
        let nearest = null;
        let bestD = 420;
        for (let j = 0; j < enemies.length; j++) {
          const d = dist(b.x, b.y, enemies[j].x, enemies[j].y);
          if (d < bestD) {
            bestD = d;
            nearest = enemies[j];
          }
        }
        if (nearest) {
          const desired = Math.atan2(nearest.y - b.y, nearest.x - b.x);
          const curSpd = Math.hypot(b.vx, b.vy);
          const curAng = Math.atan2(b.vy, b.vx);
          let diff = desired - curAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextAng = curAng + clamp(diff, -dt * 8.5, dt * 8.5);
          b.vx = Math.cos(nextAng) * curSpd;
          b.vy = Math.sin(nextAng) * curSpd;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.life <= 0 || b.x < -50 || b.x > W + 50 || b.y < -50 || b.y > H + 50) {
        bullets.splice(i, 1);
        continue;
      }

      // Check collision with enemies
      let consumed = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (e.hp <= 0) continue;
        if (dist(b.x, b.y, e.x, e.y) < b.radius + e.radius) {
          damageEnemy(e, b.damage, b.color);
          if (e.hp <= 0) {
            enemies.splice(j, 1);
          }
          if (b.pierce > 0) {
            b.pierce--;
          } else {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) bullets.splice(i, 1);
    }

    // Update Enemies
    const eDt = dt * enemyTimeScale;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= dt;

      const angToPlayer = Math.atan2(player.y - e.y, player.x - e.x);
      const dToPlayer = dist(e.x, e.y, player.x, player.y);

      if (e.type === 'DRIFTER' || e.type === 'MINI' || e.type === 'SPLITTER') {
        e.angle += eDt * 3.2;
        e.vx = Math.cos(angToPlayer) * e.speed;
        e.vy = Math.sin(angToPlayer) * e.speed;
        e.x += e.vx * eDt;
        e.y += e.vy * eDt;
      } else if (e.type === 'SNIPER') {
        e.angle = angToPlayer;
        const desiredDist = 270;
        const dir = dToPlayer > desiredDist ? 1 : dToPlayer < desiredDist - 60 ? -0.7 : 0;
        e.x += Math.cos(angToPlayer) * e.speed * dir * eDt;
        e.y += Math.sin(angToPlayer) * e.speed * dir * eDt;

        e.shootCd -= eDt;
        if (e.shootCd <= 0) {
          e.shootCd = 2.1;
          enemyBullets.push({
            x: e.x + Math.cos(angToPlayer) * 18,
            y: e.y + Math.sin(angToPlayer) * 18,
            vx: Math.cos(angToPlayer) * 420,
            vy: Math.sin(angToPlayer) * 420,
            radius: 5,
            color: '#ffb800',
            life: 3.5
          });
        }
      } else if (e.type === 'ORBITER') {
        e.angle += eDt * 1.8;
        const strafe = angToPlayer + Math.PI / 2;
        e.x += (Math.cos(angToPlayer) * 0.45 + Math.cos(strafe) * 0.75) * e.speed * eDt;
        e.y += (Math.sin(angToPlayer) * 0.45 + Math.sin(strafe) * 0.75) * e.speed * eDt;

        e.shootCd -= eDt;
        if (e.shootCd <= 0) {
          e.shootCd = 1.85;
          for (let k = 0; k < 4; k++) {
            const a = e.angle + (Math.PI / 2) * k;
            enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 260,
              vy: Math.sin(a) * 260,
              radius: 5,
              color: '#ff2e63',
              life: 4.0
            });
          }
        }
      } else if (e.type === 'PHANTOM') {
        e.angle = angToPlayer;
        e.dashTimer -= eDt;
        if (e.dashState === 0) {
          e.x += Math.cos(angToPlayer) * e.speed * 0.7 * eDt;
          e.y += Math.sin(angToPlayer) * e.speed * 0.7 * eDt;
          if (e.dashTimer <= 0) {
            e.dashState = 1;
            e.dashTimer = 0.35;
            e.vx = Math.cos(angToPlayer) * 520;
            e.vy = Math.sin(angToPlayer) * 520;
          }
        } else {
          e.x += e.vx * eDt;
          e.y += e.vy * eDt;
          if (e.dashTimer <= 0) {
            e.dashState = 0;
            e.dashTimer = 1.6;
          }
        }
      } else if (e.type === 'BOSS') {
        e.angle += eDt * 0.9;
        e.phaseTimer += eDt;
        const targetX = W / 2 + Math.cos(e.phaseTimer * 0.7) * Math.min(220, W * 0.26);
        const targetY = Math.min(180, H * 0.25) + Math.sin(e.phaseTimer * 1.1) * 55;
        e.x += (targetX - e.x) * Math.min(1, eDt * 2.2);
        e.y += (targetY - e.y) * Math.min(1, eDt * 2.2);

        e.shootCd -= eDt;
        if (e.shootCd <= 0) {
          const enraged = e.hp < e.maxHp * 0.5;
          e.shootCd = enraged ? 0.55 : 0.82;
          e.spiralAngle += 0.38;
          const count = enraged ? 10 : 7;
          for (let k = 0; k < count; k++) {
            const a = e.spiralAngle + (Math.PI * 2 * k) / count;
            enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * (enraged ? 280 : 230),
              vy: Math.sin(a) * (enraged ? 280 : 230),
              radius: 5.5,
              color: enraged ? '#ffb800' : '#ff2e63',
              life: 5.0
            });
          }
        }
      }

      // Keep non-bosses gently inside bounds once entered
      if (e.type !== 'BOSS') {
        if (e.x < -80) e.x = -80;
        if (e.x > W + 80) e.x = W + 80;
        if (e.y < -80) e.y = -80;
        if (e.y > H + 80) e.y = H + 80;
      }

      // Player collision
      if (dist(e.x, e.y, player.x, player.y) < e.radius + player.radius - 3) {
        damagePlayer();
      }
    }

    // Update Enemy Bullets
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      b.life -= eDt;
      b.x += b.vx * eDt;
      b.y += b.vy * eDt;

      if (b.life <= 0 || b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40) {
        enemyBullets.splice(i, 1);
        continue;
      }

      if (dist(b.x, b.y, player.x, player.y) < b.radius + player.radius - 3) {
        enemyBullets.splice(i, 1);
        damagePlayer();
      }
    }

    // Update Pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.life -= dt;
      p.pulse += dt * 5;

      // Magnetic pull toward player
      const d = dist(p.x, p.y, player.x, player.y);
      if (d < 130) {
        const pull = (1 - d / 130) * 320;
        const a = Math.atan2(player.y - p.y, player.x - p.x);
        p.x += Math.cos(a) * pull * dt;
        p.y += Math.sin(a) * pull * dt;
      }

      if (d < p.radius + player.radius + 4) {
        sfx.playPickup();
        spawnShockwave(p.x, p.y, 60, p.color, 2.5);
        if (p.kind === 'REPAIR') {
          player.hp = Math.min(player.maxHp, player.hp + 1);
          renderHullPips();
          spawnFloatingText(p.x, p.y - 12, 'HULL REPAIRED', '#39ff88', 15);
        } else if (p.kind === 'OVERDRIVE') {
          overdriveCharge = Math.min(100, overdriveCharge + 35);
          spawnFloatingText(p.x, p.y - 12, '+35% OVERDRIVE', '#00f0ff', 15);
        } else if (p.kind === 'NOVA') {
          triggerEMP();
        } else {
          player.weapon = p.kind;
          player.weaponTimer = 14;
          spawnFloatingText(p.x, p.y - 12, WEAPONS[p.kind].name, p.color, 16);
        }
        pickups.splice(i, 1);
        continue;
      }

      if (p.life <= 0) pickups.splice(i, 1);
    }

    // Update Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.08, dt);
      pt.vy *= Math.pow(0.08, dt);
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Update Shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      const t = 1 - sw.life / sw.maxLife;
      sw.r = 8 + (sw.maxR - 8) * (1 - Math.pow(1 - t, 3));
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }

    // Update Floating Texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    updateHUD();
  }

  // Rendering Helpers
  function drawPolygon(x, y, sides, r, rot, stroke, fill = null, lineWidth = 2.2) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (Math.PI * 2 * i) / sides;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  function drawShip(x, y, angle, color, alpha = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;

    // Thruster glow
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-22 - Math.random() * 6, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fillStyle = overdriveActive ? '#ffb800' : '#00f0ff';
    ctx.fill();

    // Ship hull
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-13, -12);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fillStyle = '#071320';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Cockpit core
    ctx.beginPath();
    ctx.arc(3, 0, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  }

  function render() {
    // Deep space background with subtle overdrive tint
    ctx.fillStyle = overdriveActive ? '#0c0806' : '#05070d';
    ctx.fillRect(0, 0, W, H);

    // Subtle radial arena vignette
    const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.12, W / 2, H / 2, Math.max(W, H) * 0.72);
    grad.addColorStop(0, overdriveActive ? 'rgba(255, 184, 0, 0.08)' : 'rgba(0, 240, 255, 0.05)');
    grad.addColorStop(1, 'rgba(3, 5, 10, 0.78)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Stars
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      ctx.fillStyle = `rgba(180, 225, 255, ${s.alpha})`;
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }

    ctx.save();
    if (shakeMag > 0.1) {
      const ox = (Math.random() * 2 - 1) * shakeMag;
      const oy = (Math.random() * 2 - 1) * shakeMag;
      ctx.translate(ox, oy);
    }

    // Additive Glow Layer
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Shockwaves
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      const alpha = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.75;
      ctx.lineWidth = sw.width * alpha;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Pickups
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pulseR = p.radius + Math.sin(p.pulse) * 2.5;
      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      drawPolygon(p.x, p.y, 4, pulseR, p.pulse * 0.3, p.color, 'rgba(10,16,28,0.8)', 2.2);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 9px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label, p.x, p.y);
      ctx.restore();
    }

    // Player Bullets
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      ctx.save();
      ctx.shadowColor = b.color;
      ctx.shadowBlur = b.isRail ? 16 : 10;
      const ang = Math.atan2(b.vy, b.vx);
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.isRail ? 3.5 : 2;
      const len = b.isRail ? 26 : 12;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(len * 0.4, 0, b.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Enemy Bullets
    for (let i = 0; i < enemyBullets.length; i++) {
      const b = enemyBullets[i];
      ctx.save();
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }

    // Enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const stroke = e.hitFlash > 0 ? '#ffffff' : e.color;
      ctx.save();
      ctx.shadowColor = e.color;
      ctx.shadowBlur = e.type === 'BOSS' ? 24 : 14;

      if (e.type === 'DRIFTER' || e.type === 'MINI') {
        drawPolygon(e.x, e.y, 4, e.radius, e.angle, stroke, 'rgba(0, 240, 255, 0.12)', 2.4);
      } else if (e.type === 'SNIPER') {
        drawPolygon(e.x, e.y, 3, e.radius, e.angle, stroke, 'rgba(255, 184, 0, 0.14)', 2.4);
      } else if (e.type === 'SPLITTER') {
        drawPolygon(e.x, e.y, 6, e.radius, e.angle, stroke, 'rgba(255, 77, 148, 0.14)', 2.6);
      } else if (e.type === 'ORBITER') {
        drawPolygon(e.x, e.y, 8, e.radius, e.angle, stroke, 'rgba(255, 46, 99, 0.16)', 2.6);
        drawPolygon(e.x, e.y, 4, e.radius * 0.5, -e.angle, '#ffffff', null, 1.5);
      } else if (e.type === 'PHANTOM') {
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);
        ctx.beginPath();
        ctx.moveTo(e.radius, 0);
        ctx.lineTo(-e.radius, -e.radius * 0.85);
        ctx.lineTo(-e.radius * 0.4, 0);
        ctx.lineTo(-e.radius, e.radius * 0.85);
        ctx.closePath();
        ctx.fillStyle = 'rgba(99, 164, 255, 0.18)';
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (e.type === 'BOSS') {
        drawPolygon(e.x, e.y, 8, e.radius, e.angle, stroke, 'rgba(255, 46, 99, 0.16)', 3.5);
        drawPolygon(e.x, e.y, 6, e.radius * 0.68, -e.angle * 1.4, '#ffb800', null, 2.2);
        drawPolygon(e.x, e.y, 4, e.radius * 0.34, e.angle * 2, '#ffffff', 'rgba(255,255,255,0.2)', 2);
      }

      ctx.restore();
    }

    // Player & Afterimages
    if (player && state !== 'MENU') {
      for (let i = 0; i < player.afterimages.length; i++) {
        const a = player.afterimages[i];
        drawShip(a.x, a.y, a.angle, '#00f0ff', (a.life / 0.22) * 0.45);
      }

      const blink = player.invuln > 0 && Math.floor(player.invuln * 18) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.shadowColor = overdriveActive ? '#ffb800' : '#00f0ff';
        ctx.shadowBlur = overdriveActive ? 22 : 14;
        drawShip(player.x, player.y, player.angle, overdriveActive ? '#ffb800' : '#00f0ff', 1);
        ctx.restore();
      }

      // Shield ring when invulnerable or in overdrive
      if (player.invuln > 0 || overdriveActive) {
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.radius + 9, 0, Math.PI * 2);
        ctx.strokeStyle = overdriveActive ? 'rgba(255, 184, 0, 0.65)' : 'rgba(0, 240, 255, 0.55)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }

    // Particles
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore(); // end lighter composite

    // Floating Texts
    for (let i = 0; i < floatingTexts.length; i++) {
      const ft = floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.font = `800 ${ft.size}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore(); // end shake transform
  }

  // Main RAF Loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Event Listeners
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (state === 'PLAYING') {
        e.preventDefault();
        triggerDash();
      }
    } else if (e.code === 'KeyE') {
      triggerOverdrive();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state === 'PLAYING') pauseGame();
      else if (state === 'PAUSED') resumeGame();
    } else if (e.code === 'KeyM') {
      const muted = sfx.toggleMute();
      btnMute.textContent = muted ? 'MUTE' : 'SFX';
      btnMute.classList.toggle('active', !muted);
    } else if (e.code === 'KeyF') {
      autoFire = !autoFire;
      btnAutoFire.classList.toggle('active', autoFire);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) mouse.down = true;
    if (e.button === 2) triggerOverdrive();
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.down = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Buttons
  btnStart.addEventListener('click', startGame);
  btnPlayAgain.addEventListener('click', startGame);
  btnRestartFromPause.addEventListener('click', startGame);
  btnResume.addEventListener('click', resumeGame);
  btnPause.addEventListener('click', () => (state === 'PLAYING' ? pauseGame() : resumeGame()));
  btnQuitToMenu.addEventListener('click', quitToMenu);
  btnBackMenu.addEventListener('click', quitToMenu);

  btnAutoFire.addEventListener('click', () => {
    autoFire = !autoFire;
    btnAutoFire.classList.toggle('active', autoFire);
  });

  btnMute.classList.add('active');
  btnMute.addEventListener('click', () => {
    sfx.init();
    const muted = sfx.toggleMute();
    btnMute.textContent = muted ? 'MUTE' : 'SFX';
    btnMute.classList.toggle('active', !muted);
  });

  // Virtual Twin-Stick Touch Handlers
  function bindStick(container, knob, isLeft) {
    const maxR = 42;
    function handleMove(touch) {
      const rect = container.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      if (isLeft) {
        touchInput.moveX = dx / maxR;
        touchInput.moveY = dy / maxR;
      } else {
        touchInput.aimX = dx / maxR;
        touchInput.aimY = dy / maxR;
        touchInput.aiming = d > 6;
      }
    }

    container.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      if (isLeft) touchInput.leftId = t.identifier;
      else touchInput.rightId = t.identifier;
      handleMove(t);
    }, { passive: false });

    container.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const id = isLeft ? touchInput.leftId : touchInput.rightId;
      for (const t of e.changedTouches) {
        if (t.identifier === id) handleMove(t);
      }
    }, { passive: false });

    const endStick = (e) => {
      const id = isLeft ? touchInput.leftId : touchInput.rightId;
      for (const t of e.changedTouches) {
        if (t.identifier === id) {
          knob.style.transform = 'translate(0px, 0px)';
          if (isLeft) {
            touchInput.leftId = null;
            touchInput.moveX = 0;
            touchInput.moveY = 0;
          } else {
            touchInput.rightId = null;
            touchInput.aiming = false;
          }
        }
      }
    };
    container.addEventListener('touchend', endStick);
    container.addEventListener('touchcancel', endStick);
  }

  bindStick(stickLeft, knobLeft, true);
  bindStick(stickRight, knobRight, false);
  touchDashBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    triggerDash();
  }, { passive: false });
  touchOverdriveBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    triggerOverdrive();
  }, { passive: false });
})();

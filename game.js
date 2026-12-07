/* NEON OVERDRIVE — Cyber-Kawaii Big-Ear & Radish Missile Edition */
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

  // 4 Distinct Cyber-Radish Weapons
  const WEAPONS = {
    PULSE: {
      name: '紅蘿蔔連射',
      radishType: 'CARROT',
      color: '#ff8c42',
      fireRate: 0.13
    },
    SCATTER: {
      name: '櫻桃蘿蔔散射',
      radishType: 'CHERRY',
      color: '#ff7eb6',
      fireRate: 0.25
    },
    RAIL: {
      name: '白蘿蔔貫穿砲',
      radishType: 'DAIKON',
      color: '#c9f6ff',
      fireRate: 0.34
    },
    SWARM: {
      name: '黃金追蹤蘿蔔',
      radishType: 'GOLDEN',
      color: '#ffe066',
      fireRate: 0.22
    }
  };
  const WEAPON_ORDER = ['PULSE', 'SCATTER', 'RAIL', 'SWARM'];

  // Preload 大耳 3-view sprites (正面 / 側面 / 背面)
  const daErSprites = {
    front: new Image(),
    side: new Image(),
    back: new Image()
  };
  daErSprites.front.src = 'assets/da_er_front.png?v=3';
  daErSprites.side.src = 'assets/da_er_side.png?v=3';
  daErSprites.back.src = 'assets/da_er_back.png?v=3';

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
  let state = 'MENU';
  let autoFire = true;
  let score = 0;
  let wave = 1;
  let kills = 0;
  let combo = 1;
  let maxCombo = 1;
  let comboTimer = 0;
  const COMBO_DURATION = 3.2;

  let globalTime = 0;
  let shakeTime = 0;
  let shakeMag = 0;
  let hitStop = 0;
  let bannerTimer = 0;

  // Overdrive State
  let overdriveCharge = 0;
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
    const starColors = ['#ffffff', '#9eeeff', '#ffc2e2', '#fff1a8'];
    for (let i = 0; i < 105; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 2.1 + 0.6,
        depth: Math.random() * 0.7 + 0.3,
        alpha: Math.random() * 0.65 + 0.2,
        twinkle: Math.random() * Math.PI * 2,
        isSparkle: Math.random() < 0.25,
        color: starColors[Math.floor(Math.random() * starColors.length)]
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
      li.textContent = '尚無紀錄 — 駕駛大耳戰機展開第一場戰鬥！';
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

  function spawnParticles(x, y, color, count = 14, speed = 220, size = 3.2) {
    const maxParticles = isTouchDevice ? 85 : 220;
    const actualCount = isTouchDevice ? Math.ceil(count * 0.55) : count;
    for (let i = 0; i < actualCount; i++) {
      if (particles.length >= maxParticles) break;
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.95) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.28 + Math.random() * 0.42,
        maxLife: 0.68,
        size: size * (0.6 + Math.random() * 0.85),
        color,
        star: Math.random() < 0.42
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
      life: 0.36,
      maxLife: 0.36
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
      life: 0.82,
      maxLife: 0.82
    });
  }

  // Player Factory (Big-Ear Cyber Bunny Fighter)
  function createPlayer() {
    return {
      x: W / 2,
      y: H / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: 24,       // generous pickup radius
      hurtRadius: 7,    // tiny bullet-hell safe core hitbox
      speed: 370,
      hp: 6,
      maxHp: 6,
      invuln: 0,
      fireCd: 0,
      weapon: 'PULSE',
      weaponTimer: 0,
      earSway: 0,
      dashCd: 0,
      dashMaxCd: 1.0,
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
    hudWeapon.textContent = player.weaponTimer > 0
      ? `${wInfo.name} (${Math.ceil(player.weaponTimer)}s)`
      : wInfo.name;
    hudWeapon.style.color = wInfo.color;

    const dashPct = clamp(1 - player.dashCd / player.dashMaxCd, 0, 1) * 100;
    dashBarFill.style.width = `${dashPct}%`;

    if (overdriveActive) {
      const odPct = clamp((overdriveTimer / OVERDRIVE_DURATION) * 100, 0, 100);
      overdriveBarFill.style.width = `${odPct}%`;
      overdriveStatus.textContent = 'OVERDRIVE!';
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
      waveEnemiesRemaining = 3 + Math.floor(wave * 0.4);
      spawnTimer = 2.0;
      spawnBoss();
      sfx.playBossWarning();
      showBanner(`BOSS ALERT // WAVE ${String(wave).padStart(2, '0')}`, activeBoss.name, true, 2.5);
    } else {
      waveEnemiesRemaining = 5 + wave * 2;
      spawnTimer = 0.65;
      showBanner(`WAVE ${String(wave).padStart(2, '0')}`, wave === 1 ? 'HOP IN!' : 'CYBER BOTS INCOMING', false, 1.8);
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
      if (wave >= 4 && r < 0.14) type = 'PHANTOM';
      else if (wave >= 3 && r < 0.30) type = 'ORBITER';
      else if (wave >= 2 && r < 0.50) type = 'SPLITTER';
      else if (r < 0.72) type = 'SNIPER';
      else type = 'DRIFTER';
    }

    const scale = 1 + (wave - 1) * 0.08;
    const defs = {
      DRIFTER: { hp: 18 * scale, r: 19, speed: 118 + wave * 3, color: '#5ce1ff', score: 100 },
      SNIPER: { hp: 24 * scale, r: 21, speed: 92, color: '#ffe066', score: 160 },
      SPLITTER: { hp: 36 * scale, r: 25, speed: 78, color: '#ff7eb6', score: 210 },
      MINI: { hp: 11 * scale, r: 14, speed: 155, color: '#ffb3d6', score: 65 },
      ORBITER: { hp: 46 * scale, r: 26, speed: 72, color: '#c48bff', score: 260 },
      PHANTOM: { hp: 32 * scale, r: 20, speed: 112, color: '#5effb2', score: 240 }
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
      shootCd: 1.5 + Math.random() * 1.4,
      dashState: 0,
      dashTimer: 1.8 + Math.random(),
      hitFlash: 0
    });
  }

  function spawnBoss() {
    const tier = Math.floor(wave / 5);
    const names = ['MECHA MOCHI', 'ASTRO PUDDING', 'CYBER BERRY', 'OMEGA BUNBOT'];
    const name = names[(tier - 1) % names.length] + (tier > names.length ? ` MK-${tier}` : '');
    const maxHp = 520 + tier * 340;
    const boss = {
      type: 'BOSS',
      name,
      x: W / 2,
      y: -90,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      radius: 54,
      speed: 72,
      color: '#ff7eb6',
      score: 2500 * tier,
      angle: 0,
      phaseTimer: 0,
      shootCd: 1.5,
      spiralAngle: 0,
      hitFlash: 0
    };
    enemies.push(boss);
    activeBoss = boss;
  }

  function maybeDropPickup(x, y, isBoss = false) {
    const chance = isBoss ? 1 : 0.26;
    if (Math.random() > chance) return;

    const pool = ['SCATTER', 'RAIL', 'SWARM', 'OVERDRIVE', 'NOVA', 'REPAIR'];
    let kind;
    if (isBoss) {
      kind = player.hp < player.maxHp ? 'REPAIR' : 'NOVA';
    } else if (player.hp <= 3 && Math.random() < 0.45) {
      kind = 'REPAIR';
    } else {
      kind = pool[Math.floor(Math.random() * pool.length)];
    }

    const colors = {
      SCATTER: '#ff7eb6',
      RAIL: '#c9f6ff',
      SWARM: '#ffe066',
      OVERDRIVE: '#5ce1ff',
      NOVA: '#ff8c42',
      REPAIR: '#5effb2'
    };

    const labels = {
      SCATTER: '櫻桃蘿蔔',
      RAIL: '白蘿蔔砲',
      SWARM: '黃金蘿蔔',
      OVERDRIVE: '能量+',
      NOVA: '蘿蔔爆彈',
      REPAIR: '+HP'
    };

    pickups.push({
      x,
      y,
      kind,
      color: colors[kind],
      label: labels[kind],
      radius: 15,
      life: 12,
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
    player.invuln = Math.max(player.invuln, 0.3);

    sfx.playDash();
    spawnShockwave(player.x, player.y, 68, '#5ce1ff', 2.8);
    spawnParticles(player.x, player.y, '#ff7eb6', 14, 240, 3);
  }

  function triggerOverdrive() {
    if (!player || state !== 'PLAYING') return;
    if (overdriveActive || overdriveCharge < 100) return;

    overdriveActive = true;
    overdriveCharge = 0;
    overdriveTimer = OVERDRIVE_DURATION;
    sfx.playOverdrive();
    sfx.setOverdrive(true);
    addShake(11, 0.32);
    spawnShockwave(player.x, player.y, Math.max(W, H) * 0.55, '#ffe066', 5);
    showBanner('GOLDEN RADISH MODE', 'OVERDRIVE 啟動！', false, 1.4);

    enemyBullets = enemyBullets.filter((b) => {
      if (dist(player.x, player.y, b.x, b.y) < 340) {
        spawnParticles(b.x, b.y, '#ffe066', 5, 110, 2.5);
        return false;
      }
      return true;
    });
  }

  function triggerEMP() {
    sfx.playExplosion(2.2);
    addShake(14, 0.35);
    spawnShockwave(player.x, player.y, Math.max(W, H) * 0.7, '#ff8c42', 6);
    enemyBullets.forEach((b) => spawnParticles(b.x, b.y, '#ff7eb6', 3, 95, 2.4));
    enemyBullets = [];
    enemies.forEach((e) => {
      const dmg = e.type === 'BOSS' ? 145 : 125;
      damageEnemy(e, dmg, '#ff8c42');
    });
    spawnFloatingText(player.x, player.y - 28, 'SUPER RADISH NOVA!', '#ffe066', 18);
  }

  function switchWeapon(weaponKey, timed = false) {
    if (!player || !WEAPONS[weaponKey]) return;
    player.weapon = weaponKey;
    player.weaponTimer = timed ? 15 : 0;
    spawnFloatingText(player.x, player.y - 26, WEAPONS[weaponKey].name, WEAPONS[weaponKey].color, 15);
  }

  function fireWeapon() {
    const w = player.weapon;
    const rateMult = overdriveActive ? 0.54 : 1;
    player.fireCd = WEAPONS[w].fireRate * rateMult;

    const a = player.angle;
    const muzzleX = player.x + Math.cos(a) * 20;
    const muzzleY = player.y + Math.sin(a) * 20;
    sfx.playShoot(w);

    const dmgBoost = overdriveActive ? 1.55 : 1;
    const color = overdriveActive ? '#ffe066' : WEAPONS[w].color;

    if (w === 'PULSE') {
      // Twin crisp Orange Cyber Carrots
      const perpX = -Math.sin(a) * 8;
      const perpY = Math.cos(a) * 8;
      [-1, 1].forEach((side) => {
        bullets.push({
          x: muzzleX + perpX * side,
          y: muzzleY + perpY * side,
          vx: Math.cos(a) * 800,
          vy: Math.sin(a) * 800,
          radius: 7,
          damage: 13 * dmgBoost,
          color,
          radishType: 'CARROT',
          pierce: overdriveActive ? 1 : 0,
          life: 1.15,
          homing: false
        });
      });
    } else if (w === 'SCATTER') {
      // 5-way Cute Round Cherry Radishes
      const pellets = overdriveActive ? 7 : 5;
      const spread = 0.54;
      for (let i = 0; i < pellets; i++) {
        const offset = ((i / (pellets - 1)) - 0.5) * spread;
        const ang = a + offset;
        bullets.push({
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(ang) * 700,
          vy: Math.sin(ang) * 700,
          radius: 7.5,
          damage: 14 * dmgBoost,
          color,
          radishType: 'CHERRY',
          pierce: 0,
          life: 0.78,
          homing: false
        });
      }
    } else if (w === 'RAIL') {
      // Giant Piercing White Daikon Torpedo
      bullets.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * 1120,
        vy: Math.sin(a) * 1120,
        radius: 10,
        damage: 45 * dmgBoost,
        color,
        radishType: 'DAIKON',
        pierce: 5,
        life: 0.95,
        homing: false
      });
      addShake(3.2, 0.08);
    } else if (w === 'SWARM') {
      // Homing Golden/Purple Cyber Turnip Missiles
      const count = overdriveActive ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * 0.38;
        const ang = a + offset;
        bullets.push({
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(ang) * 450,
          vy: Math.sin(ang) * 450,
          radius: 7.5,
          damage: 17 * dmgBoost,
          color,
          radishType: 'GOLDEN',
          pierce: 0,
          life: 2.2,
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
      spawnParticles(e.x, e.y, hitColor, 4, 120, 2.5);
      return;
    }

    const isBoss = e.type === 'BOSS';
    kills++;
    combo = Math.min(16, combo + 1);
    maxCombo = Math.max(maxCombo, combo);
    comboTimer = COMBO_DURATION;

    const odMult = overdriveActive ? 2 : 1;
    const pts = e.score * combo * odMult;
    score += pts;

    if (!overdriveActive) {
      overdriveCharge = Math.min(100, overdriveCharge + (isBoss ? 60 : 9.5));
    }

    sfx.playExplosion(isBoss ? 2.8 : 1.0);
    addShake(isBoss ? 18 : 5, isBoss ? 0.45 : 0.14);
    if (isBoss) hitStop = 0.09;

    spawnParticles(e.x, e.y, e.color, isBoss ? 68 : 22, isBoss ? 380 : 250, isBoss ? 5 : 3.4);
    spawnShockwave(e.x, e.y, isBoss ? 195 : e.radius * 3.1, e.color, isBoss ? 5 : 2.6);
    spawnFloatingText(e.x, e.y - 10, `+${pts.toLocaleString()}`, overdriveActive ? '#ffe066' : e.color, isBoss ? 22 : 13);

    maybeDropPickup(e.x, e.y, isBoss);

    if (e.type === 'SPLITTER') {
      for (let i = 0; i < 3; i++) {
        const ang = (Math.PI * 2 * i) / 3 + Math.random() * 0.5;
        spawnEnemy('MINI', { x: e.x + Math.cos(ang) * 16, y: e.y + Math.sin(ang) * 16 });
      }
    }

    if (isBoss) {
      activeBoss = null;
      showBanner('GREAT JOB!', 'BOSS 擊破！', false, 2.0);
    }
  }

  function damagePlayer() {
    if (!player || player.invuln > 0) return;
    player.hp -= 1;
    player.invuln = 1.7;
    combo = 1;
    comboTimer = 0;

    sfx.playDamage();
    addShake(11, 0.24);
    spawnShockwave(player.x, player.y, 140, '#ff7eb6', 4);
    spawnParticles(player.x, player.y, '#ff7eb6', 24, 260, 3.6);
    renderHullPips();

    enemyBullets = enemyBullets.filter((b) => dist(player.x, player.y, b.x, b.y) > 230);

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
    sfx.playExplosion(2.5);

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
    globalTime += dt;

    const driftSpeed = state === 'PLAYING' ? (overdriveActive ? 74 : 28) : 14;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.y += driftSpeed * s.depth * dt;
      s.twinkle += dt * 3.2;
      if (s.y > H + 6) {
        s.y = -6;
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

    if (overdriveActive) {
      overdriveTimer -= dt;
      if (overdriveTimer <= 0) {
        overdriveActive = false;
        sfx.setOverdrive(false);
      }
    }

    const enemyTimeScale = overdriveActive ? 0.48 : 1;

    if (combo > 1) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 1;
        comboTimer = 0;
      }
    }

    if (player.invuln > 0) player.invuln -= dt;
    if (player.dashCd > 0) player.dashCd = Math.max(0, player.dashCd - dt);
    if (player.fireCd > 0) player.fireCd -= dt;

    if (player.weaponTimer > 0) {
      player.weaponTimer -= dt;
      if (player.weaponTimer <= 0) {
        player.weaponTimer = 0;
        player.weapon = 'PULSE';
      }
    }

    if (player.dashTime > 0) {
      player.dashTime -= dt;
      const dashSpeed = 980;
      player.x += player.dashDx * dashSpeed * dt;
      player.y += player.dashDy * dashSpeed * dt;
      player.afterimages.push({ x: player.x, y: player.y, angle: player.angle, life: 0.24 });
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

      const spd = overdriveActive ? player.speed * 1.2 : player.speed;
      // Crisp, tight, zero-drift arcade movement (no floaty inertia!)
      player.vx = mx * spd;
      player.vy = my * spd;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
    }

    // Animate subtle ear sway
    const moveSpd = Math.hypot(player.vx, player.vy);
    const targetSway = Math.sin(globalTime * (8 + moveSpd * 0.015)) * (0.08 + Math.min(0.14, moveSpd / 1600));
    player.earSway += (targetSway - player.earSway) * Math.min(1, dt * 16);

    const pad = 24;
    player.x = clamp(player.x, pad, W - pad);
    player.y = clamp(player.y, pad, H - pad);

    for (let i = player.afterimages.length - 1; i >= 0; i--) {
      player.afterimages[i].life -= dt;
      if (player.afterimages[i].life <= 0) player.afterimages.splice(i, 1);
    }

    if (isTouchDevice && touchInput.aiming) {
      player.angle = Math.atan2(touchInput.aimY, touchInput.aimX);
    } else {
      player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    }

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
        spawnTimer = Math.max(0.45, 1.35 - wave * 0.045);
      }
    } else if (enemies.length === 0) {
      waveClearDelay += dt;
      if (waveClearDelay >= 1.4) {
        waveClearDelay = 0;
        startWave(wave + 1);
      }
    }

    // Update Radish Missiles
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.life -= dt;

      if (b.homing && enemies.length > 0) {
        let nearest = null;
        let bestD = 500;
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
          const nextAng = curAng + clamp(diff, -dt * 9.5, dt * 9.5);
          b.vx = Math.cos(nextAng) * curSpd;
          b.vy = Math.sin(nextAng) * curSpd;
        }
        if (Math.random() < 0.35) {
          particles.push({
            x: b.x,
            y: b.y,
            vx: (Math.random() - 0.5) * 40,
            vy: (Math.random() - 0.5) * 40,
            life: 0.22,
            maxLife: 0.22,
            size: 2.6,
            color: '#ffe066',
            star: true
          });
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.life <= 0 || b.x < -60 || b.x > W + 60 || b.y < -60 || b.y > H + 60) {
        bullets.splice(i, 1);
        continue;
      }

      // Generous enemy hit detection (+10px hit-assist so radish shots connect crisply!)
      let consumed = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (e.hp <= 0) continue;
        if (dist(b.x, b.y, e.x, e.y) < b.radius + e.radius + 10) {
          damageEnemy(e, b.damage * 1.25, b.color);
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
        e.angle += eDt * 2.4;
        e.vx = Math.cos(angToPlayer) * e.speed;
        e.vy = Math.sin(angToPlayer) * e.speed;
        e.x += e.vx * eDt;
        e.y += e.vy * eDt;
      } else if (e.type === 'SNIPER') {
        e.angle = angToPlayer;
        const desiredDist = 285;
        const dir = dToPlayer > desiredDist ? 1 : dToPlayer < desiredDist - 60 ? -0.7 : 0;
        e.x += Math.cos(angToPlayer) * e.speed * dir * eDt;
        e.y += Math.sin(angToPlayer) * e.speed * dir * eDt;

        e.shootCd -= eDt;
        if (e.shootCd <= 0) {
          e.shootCd = 2.6;
          enemyBullets.push({
            x: e.x + Math.cos(angToPlayer) * 18,
            y: e.y + Math.sin(angToPlayer) * 18,
            vx: Math.cos(angToPlayer) * 290,
            vy: Math.sin(angToPlayer) * 290,
            radius: 5,
            color: '#ffe066',
            life: 4.0
          });
        }
      } else if (e.type === 'ORBITER') {
        e.angle += eDt * 1.4;
        const strafe = angToPlayer + Math.PI / 2;
        e.x += (Math.cos(angToPlayer) * 0.4 + Math.cos(strafe) * 0.7) * e.speed * eDt;
        e.y += (Math.sin(angToPlayer) * 0.4 + Math.sin(strafe) * 0.7) * e.speed * eDt;

        e.shootCd -= eDt;
        if (e.shootCd <= 0) {
          e.shootCd = 2.35;
          for (let k = 0; k < 4; k++) {
            const a = e.angle + (Math.PI / 2) * k;
            enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 185,
              vy: Math.sin(a) * 185,
              radius: 5,
              color: '#c48bff',
              life: 4.5
            });
          }
        }
      } else if (e.type === 'PHANTOM') {
        e.angle = angToPlayer;
        e.dashTimer -= eDt;
        if (e.dashState === 0) {
          e.x += Math.cos(angToPlayer) * e.speed * 0.65 * eDt;
          e.y += Math.sin(angToPlayer) * e.speed * 0.65 * eDt;
          if (e.dashTimer <= 0) {
            e.dashState = 1;
            e.dashTimer = 0.34;
            e.vx = Math.cos(angToPlayer) * 370;
            e.vy = Math.sin(angToPlayer) * 370;
          }
        } else {
          e.x += e.vx * eDt;
          e.y += e.vy * eDt;
          if (e.dashTimer <= 0) {
            e.dashState = 0;
            e.dashTimer = 2.0;
          }
        }
      } else if (e.type === 'BOSS') {
        e.angle += eDt * 0.65;
        e.phaseTimer += eDt;
        const targetX = W / 2 + Math.cos(e.phaseTimer * 0.65) * Math.min(220, W * 0.26);
        const targetY = Math.min(185, H * 0.25) + Math.sin(e.phaseTimer * 1.0) * 50;
        e.x += (targetX - e.x) * Math.min(1, eDt * 2.0);
        e.y += (targetY - e.y) * Math.min(1, eDt * 2.0);

        e.shootCd -= eDt;
        if (e.shootCd <= 0) {
          const enraged = e.hp < e.maxHp * 0.5;
          e.shootCd = enraged ? 0.78 : 1.08;
          e.spiralAngle += 0.36;
          const count = enraged ? 8 : 6;
          for (let k = 0; k < count; k++) {
            const a = e.spiralAngle + (Math.PI * 2 * k) / count;
            enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * (enraged ? 215 : 175),
              vy: Math.sin(a) * (enraged ? 215 : 175),
              radius: 5.5,
              color: enraged ? '#ffe066' : '#ff7eb6',
              life: 5.5
            });
          }
        }
      }

      if (e.type !== 'BOSS') {
        if (e.x < -80) e.x = -80;
        if (e.x > W + 80) e.x = W + 80;
        if (e.y < -80) e.y = -80;
        if (e.y > H + 80) e.y = H + 80;
      }

      // Tight, forgiving player hurtbox against enemy contact
      if (dist(e.x, e.y, player.x, player.y) < e.radius * 0.72 + player.hurtRadius) {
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

      // Tight bullet-hell player hurtbox (grazing feels great!)
      if (dist(b.x, b.y, player.x, player.y) < b.radius * 0.8 + player.hurtRadius) {
        enemyBullets.splice(i, 1);
        damagePlayer();
      }
    }

    // Update Pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.life -= dt;
      p.pulse += dt * 5;

      const d = dist(p.x, p.y, player.x, player.y);
      if (d < 140) {
        const pull = (1 - d / 140) * 340;
        const a = Math.atan2(player.y - p.y, player.x - p.x);
        p.x += Math.cos(a) * pull * dt;
        p.y += Math.sin(a) * pull * dt;
      }

      if (d < p.radius + player.radius + 4) {
        sfx.playPickup();
        spawnShockwave(p.x, p.y, 64, p.color, 2.8);
        if (p.kind === 'REPAIR') {
          player.hp = Math.min(player.maxHp, player.hp + 1);
          renderHullPips();
          spawnFloatingText(p.x, p.y - 12, 'HP 回復！', '#5effb2', 15);
        } else if (p.kind === 'OVERDRIVE') {
          overdriveCharge = Math.min(100, overdriveCharge + 35);
          spawnFloatingText(p.x, p.y - 12, '+35% 超載能量', '#5ce1ff', 15);
        } else if (p.kind === 'NOVA') {
          triggerEMP();
        } else {
          switchWeapon(p.kind, true);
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

  // ===== CYBER-KAWAII RENDERING HELPERS =====

  function drawSparkle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.closePath();
    ctx.fill();
  }

  // Big-Ear Fighter: Real-Time 3D GLB Model (Three.js) with 3-view 2D sprite fallback
  function drawBigEarFighter(x, y, angle, accentColor, alpha = 1, earSway = 0, happy = false) {
    if (window.daEr3D && window.daEr3D.isReady()) {
      const dashProg = player && player.dashTime > 0 ? 1 - player.dashTime / 0.17 : 0;
      const vx = player ? player.vx : 0;
      const vy = player ? player.vy : 0;
      const webglCanvas = window.daEr3D.renderFrame(
        angle,
        vx,
        vy,
        globalTime,
        overdriveActive,
        alpha < 1 ? 0 : dashProg,
        globalTime
      );
      if (webglCanvas) {
        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha = alpha;
        const size = 124;
        ctx.drawImage(webglCanvas, -size / 2, -size / 2 - 4, size, size);
        ctx.restore();
        return;
      }
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;

    // 1. Cyber-Kawaii Hover Ring & Thruster Aura underneath 大耳
    ctx.save();
    ctx.rotate(angle);
    const flame = 8 + Math.random() * 6;
    [-8, 8].forEach((ty) => {
      ctx.beginPath();
      ctx.moveTo(-18, ty - 3.5);
      ctx.lineTo(-22 - flame, ty);
      ctx.lineTo(-18, ty + 3.5);
      ctx.closePath();
      ctx.fillStyle = overdriveActive ? '#ffe066' : '#5ce1ff';
      ctx.fill();
    });

    // Glowing tech-ring saucer base
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fillStyle = overdriveActive ? 'rgba(255, 224, 102, 0.14)' : 'rgba(92, 225, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Directional aim emitter chevron on hover ring
    ctx.beginPath();
    ctx.moveTo(33, 0);
    ctx.lineTo(25, -5.5);
    ctx.lineTo(27.5, 0);
    ctx.lineTo(25, 5.5);
    ctx.closePath();
    ctx.fillStyle = overdriveActive ? '#ffe066' : '#ff8c42';
    ctx.fill();
    ctx.restore();

    // 2. Select 大耳 3-view sprite based on aiming direction
    // angle: 0 = right, PI/2 = down, -PI/2 = up, +-PI = left
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    let sprite = daErSprites.side;
    let flipX = false;
    let drawW = 64;
    let drawH = 44;

    if (sinA > 0.62) {
      // Aiming downward -> 正面 (Front)
      sprite = daErSprites.front;
      drawW = 48;
      drawH = 58;
    } else if (sinA < -0.62) {
      // Aiming upward -> 背面 (Back)
      sprite = daErSprites.back;
      drawW = 48;
      drawH = 58;
    } else {
      // Aiming left/right -> 側面 (Side; source faces left)
      sprite = daErSprites.side;
      flipX = cosA > 0;
      drawW = 66;
      drawH = 44;
    }

    const bobY = Math.sin(globalTime * 7.5) * 2.2 + (happy ? -2.5 : 0);
    const tilt = clamp(earSway * 0.35, -0.14, 0.14);

    ctx.save();
    ctx.translate(0, bobY - 2);
    ctx.rotate(tilt);
    if (flipX) ctx.scale(-1, 1);

    if (sprite && sprite.complete && sprite.naturalWidth > 0) {
      ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      // Fallback circle while image loads
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  // Draw 4 Distinct Types of Cyber Radishes / Carrots (不同種類的蘿蔔導彈!)
  function drawRadishMissile(b) {
    const ang = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ang);

    const glow = overdriveActive ? '#ffe066' : b.color;
    if (!isTouchDevice) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = b.radishType === 'DAIKON' ? 18 : 11;
    }

    if (b.radishType === 'CARROT') {
      // 1. 橘色科技紅蘿蔔 (Orange Cyber Carrot)
      // Mint leaves at back
      ctx.fillStyle = '#5effb2';
      ctx.beginPath();
      ctx.ellipse(-11, -3.5, 5, 2.2, -0.4, 0, Math.PI * 2);
      ctx.ellipse(-12, 0, 5.5, 2.1, 0, 0, Math.PI * 2);
      ctx.ellipse(-11, 3.5, 5, 2.2, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Tapered carrot body
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.quadraticCurveTo(3, -5.8, -8, -4.6);
      ctx.quadraticCurveTo(-10, 0, -8, 4.6);
      ctx.quadraticCurveTo(3, 5.8, 11, 0);
      ctx.closePath();
      ctx.fillStyle = overdriveActive ? '#ffe066' : '#ff8c42';
      ctx.fill();
      ctx.strokeStyle = '#ffd1a8';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Tech stripe ridges
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-2, -3.2);
      ctx.lineTo(-2, 3.2);
      ctx.moveTo(3, -2.2);
      ctx.lineTo(3, 2.2);
      ctx.stroke();
    } else if (b.radishType === 'CHERRY') {
      // 2. 粉紅圓圓櫻桃小蘿蔔 (Pink Cherry Radish)
      ctx.fillStyle = '#5effb2';
      ctx.beginPath();
      ctx.ellipse(-9, -3, 4.5, 2.2, -0.5, 0, Math.PI * 2);
      ctx.ellipse(-9, 3, 4.5, 2.2, 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Cute plump round radish body
      ctx.beginPath();
      ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
      ctx.fillStyle = overdriveActive ? '#ffe066' : '#ff5ea8';
      ctx.fill();
      ctx.strokeStyle = '#ffd6ec';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // White pointy radish tip at front
      ctx.beginPath();
      ctx.moveTo(10.5, 0);
      ctx.lineTo(4.5, -3.8);
      ctx.lineTo(4.5, 3.8);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Gloss highlight
      ctx.beginPath();
      ctx.arc(-1.5, -2.5, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();
    } else if (b.radishType === 'DAIKON') {
      // 3. 貫穿巨型科技白蘿蔔 (Giant Piercing White Daikon)
      // Lush neon-mint leaves at rear
      ctx.fillStyle = '#4bffa5';
      ctx.beginPath();
      ctx.ellipse(-18, -5, 8, 3, -0.4, 0, Math.PI * 2);
      ctx.ellipse(-20, 0, 9, 3.2, 0, 0, Math.PI * 2);
      ctx.ellipse(-18, 5, 8, 3, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Long glowing white daikon body
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.quadraticCurveTo(6, -7.8, -14, -6.5);
      ctx.quadraticCurveTo(-17, 0, -14, 6.5);
      ctx.quadraticCurveTo(6, 7.8, 18, 0);
      ctx.closePath();
      ctx.fillStyle = '#f2fcff';
      ctx.fill();
      ctx.strokeStyle = '#5ce1ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Mint-green cyber collar near leaves
      ctx.fillStyle = 'rgba(94, 255, 178, 0.55)';
      ctx.fillRect(-13, -5.2, 6, 10.4);

      // Glowing core stripe
      ctx.strokeStyle = '#5ce1ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
    } else {
      // 4. 黃金追蹤科技蘿蔔 (Golden Homing Cyber Radish)
      ctx.fillStyle = '#5effb2';
      ctx.beginPath();
      ctx.ellipse(-11, -3.5, 5, 2.2, -0.45, 0, Math.PI * 2);
      ctx.ellipse(-11, 3.5, 5, 2.2, 0.45, 0, Math.PI * 2);
      ctx.fill();

      // Sleek golden radish body with cyber fins
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.quadraticCurveTo(2, -6.8, -8, -5.2);
      ctx.quadraticCurveTo(-10, 0, -8, 5.2);
      ctx.quadraticCurveTo(2, 6.8, 12, 0);
      ctx.closePath();
      ctx.fillStyle = '#ffe066';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Purple/pink cyber core gem
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = '#ff7eb6';
      ctx.fill();
    }

    ctx.restore();
  }

  // Cute Cyber-Bot Enemies (科技可愛幾何小怪 & Boss)
  function drawCuteEnemy(e) {
    const stroke = e.hitFlash > 0 ? '#ffffff' : e.color;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (!isTouchDevice) {
      ctx.shadowColor = e.color;
      ctx.shadowBlur = e.type === 'BOSS' ? 24 : 13;
    }

    if (e.type === 'BOSS') {
      // Giant Cyber Mochi / BunBot Boss with rotating halo + cute digital face
      ctx.save();
      ctx.rotate(e.angle);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        const r = i % 2 === 0 ? e.radius + 7 : e.radius - 3;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 126, 182, 0.22)';
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.restore();

      // Inner round cyber core
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.74, 0, Math.PI * 2);
      ctx.fillStyle = '#1b1538';
      ctx.fill();
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Cute grumpy or hurt digital face (> < when hit!)
      ctx.strokeStyle = e.hitFlash > 0 ? '#ffe066' : '#ff7eb6';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      if (e.hitFlash > 0) {
        ctx.beginPath();
        ctx.moveTo(-16, -8);
        ctx.lineTo(-9, -3);
        ctx.lineTo(-16, 2);
        ctx.moveTo(16, -8);
        ctx.lineTo(9, -3);
        ctx.lineTo(16, 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(-12, -4, 4.5, 0, Math.PI * 2);
        ctx.arc(12, -4, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(-4, 9, 4, 0, Math.PI);
      ctx.arc(4, 9, 4, 0, Math.PI);
      ctx.stroke();

      ctx.restore();
      return;
    }

    // Cross-browser rounded rect path (fixes freeze on mobile browsers without ctx.roundRect)
    function roundedRectPath(rx, ry, rw, rh, rr) {
      const r = Math.min(rr, rw / 2, rh / 2);
      ctx.moveTo(rx + r, ry);
      ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, r);
      ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, r);
      ctx.arcTo(rx, ry + rh, rx, ry, r);
      ctx.arcTo(rx, ry, rx + rw, ry, r);
      ctx.closePath();
    }

    // Regular cute cyber-drones (rounded bodies + tiny visor eyes)
    ctx.beginPath();
    if (e.type === 'DRIFTER' || e.type === 'MINI') {
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    } else if (e.type === 'SNIPER') {
      ctx.rotate(e.angle);
      ctx.moveTo(e.radius + 2, 0);
      ctx.quadraticCurveTo(-e.radius, -e.radius, -e.radius, 0);
      ctx.quadraticCurveTo(-e.radius, e.radius, e.radius + 2, 0);
    } else if (e.type === 'SPLITTER') {
      roundedRectPath(-e.radius, -e.radius * 0.85, e.radius * 2, e.radius * 1.7, 9);
    } else if (e.type === 'ORBITER') {
      ctx.rotate(e.angle);
      roundedRectPath(-e.radius * 0.85, -e.radius * 0.85, e.radius * 1.7, e.radius * 1.7, 10);
    } else {
      ctx.rotate(e.angle);
      ctx.moveTo(e.radius, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.35, 0);
      ctx.lineTo(-e.radius, e.radius * 0.85);
      ctx.closePath();
    }

    ctx.fillStyle = 'rgba(22, 24, 52, 0.85)';
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Cute tiny glowing visor eyes on every bot
    ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
    ctx.beginPath();
    ctx.arc(-e.radius * 0.28, -1, Math.max(1.8, e.radius * 0.14), 0, Math.PI * 2);
    ctx.arc(e.radius * 0.28, -1, Math.max(1.8, e.radius * 0.14), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function render() {
    // Dreamy cyber-kawaii twilight space background
    ctx.fillStyle = overdriveActive ? '#1b1126' : '#0d1024';
    ctx.fillRect(0, 0, W, H);

    const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.1, W / 2, H / 2, Math.max(W, H) * 0.75);
    grad.addColorStop(0, overdriveActive ? 'rgba(255, 224, 102, 0.12)' : 'rgba(92, 225, 255, 0.08)');
    grad.addColorStop(0.55, overdriveActive ? 'rgba(255, 126, 182, 0.06)' : 'rgba(255, 126, 182, 0.04)');
    grad.addColorStop(1, 'rgba(9, 10, 26, 0.82)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Twinkling pastel stars & 4-point sparkles
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const a = s.alpha * (0.65 + 0.35 * Math.sin(s.twinkle));
      ctx.globalAlpha = a;
      if (s.isSparkle) {
        drawSparkle(s.x, s.y, s.r * 2.1, s.color);
      } else {
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    ctx.save();
    if (shakeMag > 0.1) {
      const ox = (Math.random() * 2 - 1) * shakeMag;
      const oy = (Math.random() * 2 - 1) * shakeMag;
      ctx.translate(ox, oy);
    }

    // Shockwaves
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      const alpha = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.8;
      ctx.lineWidth = sw.width * alpha;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Pickups (Cute glowing cyber-bubbles)
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pulseR = p.radius + Math.sin(p.pulse) * 2.4;
      ctx.save();
      if (!isTouchDevice) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 14;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulseR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 24, 52, 0.88)';
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 9px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label, p.x, p.y);
      ctx.restore();
    }

    // Radish Missiles
    for (let i = 0; i < bullets.length; i++) {
      drawRadishMissile(bullets[i]);
    }

    // Enemy Bullets (glowing pastel orbs)
    for (let i = 0; i < enemyBullets.length; i++) {
      const b = enemyBullets[i];
      ctx.save();
      if (!isTouchDevice) {
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 12;
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }

    // Enemies
    for (let i = 0; i < enemies.length; i++) {
      drawCuteEnemy(enemies[i]);
    }

    // Player Big-Ear Fighter & Lightweight Dash Afterimages (never re-renders WebGL!)
    if (player && state !== 'MENU') {
      for (let i = 0; i < player.afterimages.length; i++) {
        const a = player.afterimages[i];
        const alpha = (a.life / 0.24) * 0.45;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 24, 0, Math.PI * 2);
        ctx.strokeStyle = overdriveActive ? '#ffe066' : '#ff7eb6';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      const blink = player.invuln > 0 && Math.floor(player.invuln * 18) % 2 === 0;
      if (!blink) {
        ctx.save();
        if (!isTouchDevice) {
          ctx.shadowColor = overdriveActive ? '#ffe066' : '#5ce1ff';
          ctx.shadowBlur = overdriveActive ? 22 : 12;
        }
        drawBigEarFighter(
          player.x,
          player.y,
          player.angle,
          overdriveActive ? '#ffe066' : '#5ce1ff',
          1,
          player.earSway,
          player.dashTime > 0
        );
        ctx.restore();
      }

      if (player.invuln > 0 || overdriveActive) {
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.radius + 13, 0, Math.PI * 2);
        ctx.strokeStyle = overdriveActive ? 'rgba(255, 224, 102, 0.72)' : 'rgba(92, 225, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Particles (stars & bubbles)
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      if (pt.star) {
        drawSparkle(pt.x, pt.y, pt.size * 1.4, pt.color);
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Floating Texts
    for (let i = 0; i < floatingTexts.length; i++) {
      const ft = floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.font = `700 ${ft.size}px Fredoka, "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  // Main RAF Loop (error-guarded so mobile browsers can never hard-freeze)
  let lastTime = performance.now();
  function loop(now) {
    try {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      update(dt);
      render();
    } catch (err) {
      console.error('Game loop error:', err);
    }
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
    } else if (e.code === 'Digit1' && state === 'PLAYING') {
      switchWeapon('PULSE', false);
    } else if (e.code === 'Digit2' && state === 'PLAYING') {
      switchWeapon('SCATTER', false);
    } else if (e.code === 'Digit3' && state === 'PLAYING') {
      switchWeapon('RAIL', false);
    } else if (e.code === 'Digit4' && state === 'PLAYING') {
      switchWeapon('SWARM', false);
    } else if (e.code === 'KeyQ' && state === 'PLAYING') {
      const idx = (WEAPON_ORDER.indexOf(player.weapon) + 1) % WEAPON_ORDER.length;
      switchWeapon(WEAPON_ORDER[idx], false);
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

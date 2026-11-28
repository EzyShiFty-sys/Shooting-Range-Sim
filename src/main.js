import * as THREE from 'three';
import { WeaponController } from './weapons.js';
import { ShootingRange } from './range.js';
import { sound } from './audio.js';

// DOM Elements
const canvas = document.getElementById('game-canvas');
const startOverlay = document.getElementById('start-overlay');
const btnStart = document.getElementById('btn-start');
const crosshair = document.getElementById('crosshair');
const hitMarker = document.getElementById('hit-marker');
const scoreFeed = document.getElementById('score-feed');
const scoreValueEl = document.getElementById('score-value');
const streakBadge = document.getElementById('streak-badge');

const ammoMagEl = document.getElementById('ammo-mag');
const ammoChamberEl = document.getElementById('ammo-chamber');
const ammoMaxEl = document.getElementById('ammo-max');
const ammoPipsEl = document.getElementById('ammo-pips');
const weaponStatusEl = document.getElementById('weapon-status');
const weaponTabs = document.querySelectorAll('.weapon-tab');

const inspectHud = document.getElementById('inspect-hud');
const btnRackSlide = document.getElementById('btn-rack-slide');
const btnCheckMag = document.getElementById('btn-check-mag');
const btnCycleSkin = document.getElementById('btn-cycle-skin');
const btnExitInspect = document.getElementById('btn-exit-inspect');
const skinNameEl = document.getElementById('skin-name');

const btnFreePlay = document.getElementById('btn-freeplay');
const btnTimeAttack = document.getElementById('btn-timeattack');
const btnResetTargets = document.getElementById('btn-reset-targets');
const timerDisplay = document.getElementById('timer-display');

// Scene & Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x11151d);
scene.fog = new THREE.Fog(0x11151d, 22, 48);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 100);
camera.position.set(0, 1.62, 0.1);
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

// Lighting
const ambient = new THREE.AmbientLight(0xdbeafe, 0.65);
scene.add(ambient);

const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.6);
keyLight.position.set(3, 6, 4);
scene.add(keyLight);

const fillLight = new THREE.PointLight(0x93c5fd, 1.2, 18);
fillLight.position.set(-2, 3, -1);
scene.add(fillLight);

[-8, -18, -28].forEach((z) => {
  const rangeLight = new THREE.PointLight(0xfff1d6, 1.4, 20);
  rangeLight.position.set(0, 4.6, z);
  scene.add(rangeLight);
});

// Game Systems
const range = new ShootingRange(scene);
const weapon = new WeaponController(camera, updateAmmoHUD);

// Game State
let score = 0;
let streak = 0;
let yaw = 0;
let pitch = 0;
let isDraggingInspect = false;
let isPointerLocked = false;
let timeAttackActive = false;
let timeLeft = 60.0;
let hitMarkerTimer = 0;

function updateAmmoHUD({ mag, chambered, max, reloading, slideLocked }) {
  ammoMagEl.textContent = mag;
  ammoChamberEl.textContent = chambered ? '+1' : '';
  ammoMaxEl.textContent = max;

  if (reloading) {
    weaponStatusEl.textContent = 'RELOADING...';
    weaponStatusEl.className = 'weapon-status reloading';
  } else if (!chambered && mag === 0) {
    weaponStatusEl.textContent = slideLocked ? 'SLIDE LOCKED [R]' : 'EMPTY [R]';
    weaponStatusEl.className = 'weapon-status empty';
  } else {
    weaponStatusEl.textContent = 'READY';
    weaponStatusEl.className = 'weapon-status';
  }

  // Render bullet pips
  ammoPipsEl.innerHTML = '';
  for (let i = 0; i < max; i++) {
    const pip = document.createElement('div');
    pip.className = i < mag ? 'ammo-pip' : 'ammo-pip spent';
    ammoPipsEl.appendChild(pip);
  }
}

function addScore(points, label, bullseye = false) {
  score += points;
  streak += 1;
  scoreValueEl.textContent = score.toLocaleString();

  if (streak >= 2) {
    streakBadge.textContent = `${streak}x STREAK`;
    streakBadge.classList.remove('hidden');
  }

  const pop = document.createElement('div');
  pop.className = bullseye ? 'score-pop bullseye' : 'score-pop';
  pop.textContent = label;
  scoreFeed.appendChild(pop);
  setTimeout(() => pop.remove(), 900);
}

function showHitMarker() {
  hitMarker.classList.remove('hidden');
  hitMarkerTimer = 0.1;
}

function fireWeapon() {
  const shot = weapon.tryFire();
  if (!shot) return;

  // Spawn 3D ejected brass casing (delayed on bolt-action sniper, none on revolver)
  if (shot.ejectionOrigin) {
    if (shot.boltDelay > 0) {
      setTimeout(() => range.spawnCasing(weapon._getEjectionWorldPos(), camera), shot.boltDelay);
    } else {
      range.spawnCasing(shot.ejectionOrigin, camera);
    }
  }

  // Camera kick
  pitch = THREE.MathUtils.clamp(pitch + 0.008, -0.7, 0.7);

  // Raycast pellets
  const raycaster = new THREE.Raycaster();
  let hitAny = false;

  for (let i = 0; i < shot.pellets; i++) {
    const sx = (Math.random() - 0.5) * 2 * shot.spread;
    const sy = (Math.random() - 0.5) * 2 * shot.spread;
    raycaster.setFromCamera(new THREE.Vector2(sx, sy), camera);

    const hits = raycaster.intersectObjects(range.targets, false);
    if (hits.length > 0) {
      hitAny = true;
      const result = range.handleHit(hits[0]);
      if (result) {
        addScore(result.points, result.label, result.bullseye);
      }
    }
  }

  if (hitAny) {
    showHitMarker();
  } else {
    streak = 0;
    streakBadge.classList.add('hidden');
  }
}

const touchControls = document.getElementById('touch-controls');
const touchAdsBtn = document.getElementById('touch-ads');
let activeTouchId = null;
let lastTouchX = 0;
let lastTouchY = 0;

function toggleInspect(forceState) {
  const next = typeof forceState === 'boolean' ? forceState : !weapon.isInspecting;
  weapon.setInspecting(next);
  const topHud = document.getElementById('top-hud');
  const ammoHud = document.getElementById('ammo-hud');

  if (next) {
    inspectHud.classList.remove('hidden');
    crosshair.classList.add('hidden');
    if (topHud) topHud.classList.add('hidden');
    if (ammoHud) ammoHud.classList.add('hidden');
    if (touchControls) touchControls.classList.add('hidden');
    if (touchAdsBtn) touchAdsBtn.classList.remove('active');
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
  } else {
    inspectHud.classList.add('hidden');
    crosshair.classList.remove('hidden');
    if (topHud) topHud.classList.remove('hidden');
    if (ammoHud) ammoHud.classList.remove('hidden');
    if (touchControls) touchControls.classList.remove('hidden');
  }
}

function selectWeapon(id) {
  weapon.switchWeapon(id);
  weaponTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.weapon === id);
  });
}

function startTimeAttack() {
  timeAttackActive = true;
  timeLeft = 60.0;
  score = 0;
  streak = 0;
  scoreValueEl.textContent = '0';
  streakBadge.classList.add('hidden');
  range.resetTargets();
  btnTimeAttack.classList.add('active');
  btnFreePlay.classList.remove('active');
  timerDisplay.classList.remove('hidden');
}

function startFreePlay() {
  timeAttackActive = false;
  btnFreePlay.classList.add('active');
  btnTimeAttack.classList.remove('active');
  timerDisplay.classList.add('hidden');
}

// Event Listeners
btnStart.addEventListener('click', () => {
  sound.init();
  startOverlay.classList.add('hidden');
  if (!('ontouchstart' in window)) {
    try { canvas.requestPointerLock(); } catch {}
  }
});

// Mobile Touch Drag (Aim / 360° Inspect) & Touch Buttons
canvas.addEventListener('touchstart', (e) => {
  sound.init();
  if (activeTouchId === null && e.changedTouches.length > 0) {
    const t = e.changedTouches[0];
    activeTouchId = t.identifier;
    lastTouchX = t.clientX;
    lastTouchY = t.clientY;
  }
}, { passive: true });

canvas.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === activeTouchId) {
      const dx = t.clientX - lastTouchX;
      const dy = t.clientY - lastTouchY;
      lastTouchX = t.clientX;
      lastTouchY = t.clientY;
      if (weapon.isInspecting) {
        weapon.rotateInspect(dx * 1.4, dy * 1.4);
      } else {
        const sens = weapon.isADS ? 0.0022 : 0.0042;
        yaw -= dx * sens;
        pitch = THREE.MathUtils.clamp(pitch - dy * sens, -0.75, 0.75);
      }
      break;
    }
  }
}, { passive: true });

canvas.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === activeTouchId) {
      activeTouchId = null;
      break;
    }
  }
});

let isFiringHeld = false;

const touchFireBtn = document.getElementById('touch-fire');
touchFireBtn?.addEventListener('touchstart', (e) => {
  e.preventDefault();
  sound.init();
  isFiringHeld = true;
  fireWeapon();
});
touchFireBtn?.addEventListener('touchend', () => { isFiringHeld = false; });
touchFireBtn?.addEventListener('touchcancel', () => { isFiringHeld = false; });

document.getElementById('touch-reload')?.addEventListener('click', () => {
  sound.init();
  weapon.startReload();
});
touchAdsBtn?.addEventListener('click', () => {
  sound.init();
  weapon.isADS = !weapon.isADS;
  touchAdsBtn.classList.toggle('active', weapon.isADS);
  crosshair.style.opacity = weapon.isADS ? '0' : '1';
});
document.getElementById('touch-inspect')?.addEventListener('click', () => {
  sound.init();
  toggleInspect(true);
});
document.getElementById('touch-inspect-anim')?.addEventListener('click', () => {
  sound.init();
  toggleInspect(true);
  weapon.triggerInspectAnimation();
});

canvas.addEventListener('mousedown', (e) => {
  sound.init();
  if (weapon.isInspecting) {
    if (e.button === 0) isDraggingInspect = true;
    return;
  }

  if (!isPointerLocked) {
    canvas.requestPointerLock();
    return;
  }

  if (e.button === 0) {
    isFiringHeld = true;
    fireWeapon();
  } else if (e.button === 2) {
    weapon.isADS = true;
    crosshair.style.opacity = '0';
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    isDraggingInspect = false;
    isFiringHeld = false;
  }
  if (e.button === 2) {
    weapon.isADS = false;
    if (!weapon.isInspecting) crosshair.style.opacity = '1';
  }
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousemove', (e) => {
  if (weapon.isInspecting) {
    if (isDraggingInspect) {
      weapon.rotateInspect(e.movementX, e.movementY);
    }
    return;
  }

  if (!isPointerLocked) return;
  const sens = weapon.isADS ? (weapon.currentId === 'sniper' ? 0.00055 : 0.0011) : 0.002;
  yaw -= e.movementX * sens;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * sens, -0.75, 0.75);
});

window.addEventListener('wheel', (e) => {
  if (weapon.isInspecting) {
    weapon.zoomInspect(e.deltaY);
  }
});

document.addEventListener('pointerlockchange', () => {
  isPointerLocked = document.pointerLockElement === canvas;
  if (!isPointerLocked) isFiringHeld = false;
});

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'r') weapon.startReload();
  if (key === 'f' || key === 'i') toggleInspect();
  if (key === '1') selectWeapon('pistol');
  if (key === '2') selectWeapon('rifle');
  if (key === '3') selectWeapon('shotgun');
  if (key === '4') selectWeapon('smg');
  if (key === '5') selectWeapon('sniper');
  if (key === '6') selectWeapon('revolver');
  if (key === 'c') range.resetTargets();

  if (weapon.isInspecting) {
    if (key === 'p') weapon.triggerInspectAnimation();
    if (key === 't') weapon.triggerManualSlidePull();
    if (key === 'm') weapon.triggerMagCheck();
    if (key === 'k') {
      skinNameEl.textContent = weapon.cycleSkin();
    }
  }
});

// HUD Buttons
weaponTabs.forEach((tab) => {
  tab.addEventListener('click', () => selectWeapon(tab.dataset.weapon));
});

document.getElementById('btn-spin-inspect')?.addEventListener('click', () => weapon.triggerInspectAnimation());
btnRackSlide.addEventListener('click', () => weapon.triggerManualSlidePull());
btnCheckMag.addEventListener('click', () => weapon.triggerMagCheck());
btnCycleSkin.addEventListener('click', () => {
  skinNameEl.textContent = weapon.cycleSkin();
});
btnExitInspect.addEventListener('click', () => {
  toggleInspect(false);
  canvas.requestPointerLock();
});

btnFreePlay.addEventListener('click', startFreePlay);
btnTimeAttack.addEventListener('click', startTimeAttack);
btnResetTargets.addEventListener('click', () => range.resetTargets());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Main Loop
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // Full-auto firing when holding trigger
  if (isFiringHeld && weapon.config.auto) {
    fireWeapon();
  }

  // Camera orientation
  camera.rotation.order = 'YXZ';
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  // Smooth ADS FOV zoom
  const targetFov = weapon.isADS && !weapon.isInspecting ? (weapon.config.adsFov || 50) : 70;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 14));
    camera.updateProjectionMatrix();
  }

  // Hit marker timer
  if (hitMarkerTimer > 0) {
    hitMarkerTimer -= dt;
    if (hitMarkerTimer <= 0) hitMarker.classList.add('hidden');
  }

  // Time Attack timer
  if (timeAttackActive) {
    timeLeft = Math.max(0, timeLeft - dt);
    timerDisplay.textContent = `${timeLeft.toFixed(1)}s`;
    if (timeLeft <= 0) {
      timeAttackActive = false;
      timerDisplay.textContent = `TIME! Final: ${score}`;
    }
  }

  weapon.update(dt);
  range.update(dt);
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

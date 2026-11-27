import * as THREE from 'three';
import { sound } from './audio.js';

export const SKINS = [
  { name: 'Tactical Black', primary: 0x22262d, accent: 0x15181d, metalness: 0.65, roughness: 0.35 },
  { name: 'Desert Tan', primary: 0xc2a376, accent: 0x3b352b, metalness: 0.25, roughness: 0.55 },
  { name: 'Arctic White', primary: 0xe2e8f0, accent: 0x1e293b, metalness: 0.3, roughness: 0.35 },
  { name: 'Gold Plated', primary: 0xf5b942, accent: 0x1a1a1d, metalness: 0.92, roughness: 0.18 },
];

export const WEAPON_CONFIGS = {
  pistol: {
    id: 'pistol',
    name: '9mm Tactical Pistol',
    magSize: 15,
    fireRate: 0.15,
    pellets: 1,
    spread: 0.002,
    adsSpread: 0.0004,
    recoilKick: 0.045,
    recoilPitch: 0.055,
    hipPos: new THREE.Vector3(0.24, -0.22, -0.45),
    adsPos: new THREE.Vector3(0, -0.053, -0.34),
    inspectPos: new THREE.Vector3(0, -0.02, -0.36),
    ejectionOffset: new THREE.Vector3(0.03, 0.03, -0.02),
  },
  rifle: {
    id: 'rifle',
    name: '5.56 Tactical Carbine',
    magSize: 30,
    fireRate: 0.1,
    pellets: 1,
    spread: 0.003,
    adsSpread: 0.0002,
    recoilKick: 0.035,
    recoilPitch: 0.04,
    hipPos: new THREE.Vector3(0.25, -0.24, -0.5),
    adsPos: new THREE.Vector3(0, -0.105, -0.36),
    inspectPos: new THREE.Vector3(0, -0.03, -0.52),
    ejectionOffset: new THREE.Vector3(0.04, 0.02, 0.02),
  },
  shotgun: {
    id: 'shotgun',
    name: '12G Pump Shotgun',
    magSize: 6,
    fireRate: 0.55,
    pellets: 8,
    spread: 0.032,
    adsSpread: 0.022,
    recoilKick: 0.09,
    recoilPitch: 0.11,
    hipPos: new THREE.Vector3(0.26, -0.25, -0.52),
    adsPos: new THREE.Vector3(0, -0.055, -0.38),
    inspectPos: new THREE.Vector3(0, -0.03, -0.56),
    ejectionOffset: new THREE.Vector3(0.04, 0.02, 0.02),
  },
};

function makeMat(color, metalness = 0.6, roughness = 0.4, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}

export class WeaponController {
  constructor(camera, onAmmoChange) {
    this.camera = camera;
    this.onAmmoChange = onAmmoChange;

    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.skinIndex = 0;
    this.currentId = 'pistol';
    this.isADS = false;
    this.isInspecting = false;

    // Inspect orbit & manual action state
    this.inspectRotX = 0.15;
    this.inspectRotY = -0.65;
    this.inspectZoom = 0;
    this.manualSlidePull = 0;
    this.manualMagCheck = false;
    this.magCheckAmount = 0;

    // Recoil & sway state
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.slideOffset = 0;
    this.pumpPhase = 0;
    this.muzzleFlashTimer = 0;
    this.fireCooldown = 0;
    this.swayTime = 0;

    // Reload state machine
    this.reloadState = null; // null | 'mag_out' | 'mag_in' | 'rack'
    this.reloadTimer = 0;
    this.reloadWasEmpty = false;

    // Per-weapon ammo state (supports chambered +1)
    this.ammoState = {
      pistol: { mag: 15, chambered: true, slideLocked: false },
      rifle: { mag: 30, chambered: true, slideLocked: false },
      shotgun: { mag: 6, chambered: true, slideLocked: false },
    };

    this.models = {};
    this._buildAllWeapons();
    this.switchWeapon('pistol', true);
  }

  _buildAllWeapons() {
    this.models.pistol = this._buildPistol();
    this.models.rifle = this._buildRifle();
    this.models.shotgun = this._buildShotgun();

    Object.values(this.models).forEach((m) => {
      m.group.visible = false;
      this.root.add(m.group);
    });
  }

  _createMuzzleFlash() {
    const flashGroup = new THREE.Group();
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });

    for (let i = 0; i < 3; i++) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.03), flashMat);
      plane.rotation.z = (i * Math.PI) / 3;
      flashGroup.add(plane);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), coreMat);
    flashGroup.add(core);
    flashGroup.visible = false;
    return flashGroup;
  }

  _buildPistol() {
    const g = new THREE.Group();
    const skin = SKINS[this.skinIndex];

    const primaryMat = makeMat(skin.primary, skin.metalness, skin.roughness);
    const accentMat = makeMat(skin.accent, 0.3, 0.75);
    const steelMat = makeMat(0x555c66, 0.85, 0.25);
    const brassMat = makeMat(0xd4a238, 0.9, 0.2);
    const tritiumMat = new THREE.MeshBasicMaterial({ color: 0x39ff14 });

    // Frame & underbarrel rail
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.19), accentMat);
    frame.position.set(0, 0.01, -0.02);
    g.add(frame);

    // Grip (angled)
    const gripGroup = new THREE.Group();
    gripGroup.position.set(0, -0.048, 0.048);
    gripGroup.rotation.x = 0.24;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.048), accentMat);
    gripGroup.add(grip);
    g.add(gripGroup);

    // Trigger guard & trigger
    const guardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.045), accentMat);
    guardBottom.position.set(0, -0.022, -0.005);
    g.add(guardBottom);
    const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.006), accentMat);
    guardFront.position.set(0, -0.01, -0.025);
    g.add(guardFront);
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.008), steelMat);
    trigger.position.set(0, -0.008, 0.004);
    trigger.rotation.x = -0.3;
    g.add(trigger);

    // Barrel (visible when slide pulls back)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.18, 12), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.035);
    g.add(barrel);

    // Chambered brass round (visible in ejection port when slide is back)
    const chamberRound = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.02, 10), brassMat);
    chamberRound.rotation.x = Math.PI / 2;
    chamberRound.position.set(0.004, 0.033, 0.0);
    g.add(chamberRound);

    // Moving Slide
    const slideGroup = new THREE.Group();
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.033, 0.03, 0.195), primaryMat);
    slide.position.set(0, 0.034, -0.02);
    slideGroup.add(slide);

    // Rear & Front Iron Sights (3-dot tritium)
    const rearSightL = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.009, 0.01), accentMat);
    rearSightL.position.set(-0.009, 0.052, 0.068);
    slideGroup.add(rearSightL);
    const rearSightR = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.009, 0.01), accentMat);
    rearSightR.position.set(0.009, 0.052, 0.068);
    slideGroup.add(rearSightR);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.009, 0.01), accentMat);
    frontSight.position.set(0, 0.052, -0.108);
    slideGroup.add(frontSight);

    const dotL = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 6), tritiumMat);
    dotL.position.set(-0.009, 0.053, 0.073);
    slideGroup.add(dotL);
    const dotR = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 6), tritiumMat);
    dotR.position.set(0.009, 0.053, 0.073);
    slideGroup.add(dotR);
    const dotF = new THREE.Mesh(new THREE.SphereGeometry(0.002, 6, 6), tritiumMat);
    dotF.position.set(0, 0.053, -0.103);
    slideGroup.add(dotF);

    g.add(slideGroup);

    // Removable Magazine (inside grip)
    const magGroup = new THREE.Group();
    magGroup.position.set(0, -0.05, 0.048);
    magGroup.rotation.x = 0.24;

    const magBody = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.105, 0.036), steelMat);
    magGroup.add(magBody);
    const magBase = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.044), accentMat);
    magBase.position.set(0, -0.055, 0);
    magGroup.add(magBase);

    // Top brass round visible on mag
    const magRound = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.024, 10), brassMat);
    magRound.rotation.x = Math.PI / 2;
    magRound.position.set(0, 0.054, -0.002);
    magGroup.add(magRound);

    g.add(magGroup);

    const muzzleFlash = this._createMuzzleFlash();
    muzzleFlash.position.set(0, 0.032, -0.135);
    g.add(muzzleFlash);

    return {
      group: g,
      primaryMat,
      accentMat,
      slide: slideGroup,
      slideBaseZ: 0,
      slideTravel: 0.055,
      mag: magGroup,
      magBasePos: magGroup.position.clone(),
      magDropDir: new THREE.Vector3(0, -0.18, 0.045),
      chamberRound,
      magRound,
      muzzleFlash,
    };
  }

  _buildRifle() {
    const g = new THREE.Group();
    const skin = SKINS[this.skinIndex];

    const primaryMat = makeMat(skin.primary, skin.metalness, skin.roughness);
    const accentMat = makeMat(skin.accent, 0.3, 0.75);
    const steelMat = makeMat(0x4b525c, 0.85, 0.28);
    const brassMat = makeMat(0xd4a238, 0.9, 0.2);
    const redDotMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });

    // Upper & lower receiver
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.046, 0.22), primaryMat);
    upper.position.set(0, 0.035, -0.02);
    g.add(upper);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.038, 0.19), primaryMat);
    lower.position.set(0, 0.0, -0.01);
    g.add(lower);

    // Handguard
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.048, 0.26), accentMat);
    handguard.position.set(0, 0.032, -0.25);
    g.add(handguard);

    // Barrel + Flash Hider
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 12), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, -0.44);
    g.add(barrel);

    const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.012, 0.045, 10), steelMat);
    flashHider.rotation.x = Math.PI / 2;
    flashHider.position.set(0, 0.035, -0.55);
    g.add(flashHider);

    // Stock
    const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 12), accentMat);
    bufferTube.rotation.x = Math.PI / 2;
    bufferTube.position.set(0, 0.032, 0.17);
    g.add(bufferTube);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.14), accentMat);
    stock.position.set(0, 0.005, 0.23);
    g.add(stock);

    // Pistol Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.042), accentMat);
    grip.position.set(0, -0.055, 0.065);
    grip.rotation.x = 0.28;
    g.add(grip);

    // Red Dot Optic (raised riser for clear sight picture above barrel)
    const opticBase = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.028, 0.065), accentMat);
    opticBase.position.set(0, 0.072, -0.03);
    g.add(opticBase);

    const opticMat = accentMat.clone();
    opticMat.side = THREE.DoubleSide;
    const opticHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.055, 20, 1, true), opticMat);
    opticHousing.rotation.x = Math.PI / 2;
    opticHousing.position.set(0, 0.105, -0.03);
    g.add(opticHousing);

    const redDot = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 8, 8), redDotMat);
    redDot.position.set(0, 0.105, -0.03);
    g.add(redDot);

    // Moving Bolt & Charging Handle
    const boltGroup = new THREE.Group();
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, 0.07), steelMat);
    bolt.position.set(0.019, 0.036, -0.03);
    boltGroup.add(bolt);
    const chargingHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.02), accentMat);
    chargingHandle.position.set(0, 0.052, 0.088);
    boltGroup.add(chargingHandle);
    g.add(boltGroup);

    const chamberRound = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.03, 10), brassMat);
    chamberRound.rotation.x = Math.PI / 2;
    chamberRound.position.set(0.012, 0.035, -0.04);
    g.add(chamberRound);

    // Curved Removable Magazine
    const magGroup = new THREE.Group();
    magGroup.position.set(0, -0.05, -0.055);
    const magTop = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.09, 0.058), steelMat);
    magGroup.add(magTop);
    const magBot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.09, 0.056), steelMat);
    magBot.position.set(0, -0.075, -0.014);
    magBot.rotation.x = -0.22;
    magGroup.add(magBot);

    const magRound = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.036, 10), brassMat);
    magRound.rotation.x = Math.PI / 2;
    magRound.position.set(0, 0.048, -0.005);
    magGroup.add(magRound);
    g.add(magGroup);

    const muzzleFlash = this._createMuzzleFlash();
    muzzleFlash.position.set(0, 0.035, -0.585);
    g.add(muzzleFlash);

    return {
      group: g,
      primaryMat,
      accentMat,
      slide: boltGroup,
      slideBaseZ: 0,
      slideTravel: 0.065,
      mag: magGroup,
      magBasePos: magGroup.position.clone(),
      magDropDir: new THREE.Vector3(0, -0.22, 0),
      chamberRound,
      magRound,
      muzzleFlash,
    };
  }

  _buildShotgun() {
    const g = new THREE.Group();
    const skin = SKINS[this.skinIndex];

    const primaryMat = makeMat(skin.primary, skin.metalness, skin.roughness);
    const accentMat = makeMat(skin.accent, 0.3, 0.75);
    const steelMat = makeMat(0x525862, 0.85, 0.25);
    const shellMat = makeMat(0xd62828, 0.2, 0.5);
    const brassMat = makeMat(0xd4a238, 0.9, 0.2);

    // Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.058, 0.21), primaryMat);
    receiver.position.set(0, 0.022, 0.0);
    g.add(receiver);

    // Long Barrel & Underbarrel Tube
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.46, 14), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.036, -0.33);
    g.add(barrel);

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 12), steelMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.006, -0.3);
    g.add(tube);

    // Front Bead Sight
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), brassMat);
    bead.position.set(0, 0.053, -0.54);
    g.add(bead);

    // Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.26), accentMat);
    stock.position.set(0, -0.01, 0.22);
    stock.rotation.x = 0.14;
    g.add(stock);

    // Moving Pump Forend
    const pumpGroup = new THREE.Group();
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 12), accentMat);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, 0.004, -0.26);
    pumpGroup.add(pump);
    g.add(pumpGroup);

    // Chambered 12G Shell
    const chamberRound = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.05, 10), shellMat);
    chamberRound.rotation.x = Math.PI / 2;
    chamberRound.position.set(0.015, 0.028, -0.03);
    g.add(chamberRound);

    // Shell being loaded (for reload animation)
    const loadShell = new THREE.Group();
    loadShell.position.set(0, -0.01, -0.03);
    const shellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.05, 10), shellMat);
    shellBody.rotation.x = Math.PI / 2;
    loadShell.add(shellBody);
    loadShell.visible = false;
    g.add(loadShell);

    const muzzleFlash = this._createMuzzleFlash();
    muzzleFlash.scale.set(1.5, 1.5, 1.5);
    muzzleFlash.position.set(0, 0.036, -0.58);
    g.add(muzzleFlash);

    return {
      group: g,
      primaryMat,
      accentMat,
      slide: pumpGroup,
      slideBaseZ: 0,
      slideTravel: 0.085,
      mag: loadShell,
      magBasePos: loadShell.position.clone(),
      magDropDir: new THREE.Vector3(0, -0.15, 0.05),
      chamberRound,
      magRound: shellBody,
      muzzleFlash,
    };
  }

  get config() {
    return WEAPON_CONFIGS[this.currentId];
  }

  get state() {
    return this.ammoState[this.currentId];
  }

  get model() {
    return this.models[this.currentId];
  }

  cycleSkin() {
    this.skinIndex = (this.skinIndex + 1) % SKINS.length;
    const skin = SKINS[this.skinIndex];
    Object.values(this.models).forEach((m) => {
      m.primaryMat.color.setHex(skin.primary);
      m.primaryMat.metalness = skin.metalness;
      m.primaryMat.roughness = skin.roughness;
      m.accentMat.color.setHex(skin.accent);
    });
    sound.playMagIn();
    return skin.name;
  }

  switchWeapon(id, immediate = false) {
    if (!this.models[id]) return;
    if (this.reloadState) {
      this.reloadState = null;
      this.reloadTimer = 0;
    }
    this.manualMagCheck = false;
    this.manualSlidePull = 0;

    Object.entries(this.models).forEach(([key, m]) => {
      m.group.visible = key === id;
      m.mag.position.copy(m.magBasePos);
      m.mag.visible = key !== 'shotgun';
    });

    this.currentId = id;
    if (immediate) {
      this.root.position.copy(this.config.hipPos);
    }
    this._notifyAmmo();
  }

  setInspecting(val) {
    this.isInspecting = val;
    if (val) {
      this.isADS = false;
      this.inspectRotX = 0.15;
      this.inspectRotY = -0.65;
      this.inspectZoom = 0;
    } else {
      this.manualMagCheck = false;
      this.manualSlidePull = 0;
    }
  }

  rotateInspect(dx, dy) {
    if (!this.isInspecting) return;
    this.inspectRotY += dx * 0.007;
    this.inspectRotX = THREE.MathUtils.clamp(this.inspectRotX + dy * 0.007, -1.2, 1.2);
  }

  zoomInspect(delta) {
    if (!this.isInspecting) return;
    this.inspectZoom = THREE.MathUtils.clamp(this.inspectZoom - delta * 0.0003, -0.12, 0.18);
  }

  triggerManualSlidePull() {
    if (this.reloadState) return;
    this.manualSlidePull = 1.0;
    sound.playSlideRack();
    // If slide was locked and mag has rounds, chamber a round
    const st = this.state;
    if (st.slideLocked && st.mag > 0) {
      st.slideLocked = false;
      st.chambered = true;
      st.mag--;
      this._notifyAmmo();
    }
  }

  triggerMagCheck() {
    if (this.reloadState) return;
    this.manualMagCheck = !this.manualMagCheck;
    if (this.manualMagCheck) {
      sound.playMagOut();
    } else {
      sound.playMagIn();
    }
  }

  startReload() {
    const st = this.state;
    const cfg = this.config;
    if (this.reloadState) return false;
    if (st.mag === cfg.magSize && st.chambered) return false;

    this.manualMagCheck = false;
    this.reloadWasEmpty = !st.chambered;
    this.reloadState = 'mag_out';
    this.reloadTimer = 0;
    sound.playMagOut();
    this._notifyAmmo();
    return true;
  }

  tryFire() {
    if (this.isInspecting || this.reloadState || this.fireCooldown > 0) return null;

    const st = this.state;
    if (!st.chambered) {
      sound.playDryFire();
      this.fireCooldown = 0.2;
      return null;
    }

    // Fire!
    const cfg = this.config;
    sound.playGunshot(cfg.id);
    this.fireCooldown = cfg.fireRate;
    this.recoilZ = cfg.recoilKick;
    this.recoilPitch = cfg.recoilPitch;
    this.muzzleFlashTimer = 0.045;

    if (cfg.id === 'shotgun') {
      this.pumpPhase = 1.0;
      setTimeout(() => sound.playSlideRack(), 120);
    } else {
      this.slideOffset = 1.0;
    }

    // Consume chambered round & cycle next from mag
    if (st.mag > 0) {
      st.mag--;
      st.chambered = true;
      st.slideLocked = false;
    } else {
      st.chambered = false;
      if (cfg.id !== 'shotgun') {
        st.slideLocked = true;
      }
    }

    this._notifyAmmo();
    return {
      pellets: cfg.pellets,
      spread: this.isADS ? cfg.adsSpread : cfg.spread,
      ejectionOrigin: this._getEjectionWorldPos(),
    };
  }

  _getEjectionWorldPos() {
    const pos = this.config.ejectionOffset.clone();
    this.model.group.localToWorld(pos);
    return pos;
  }

  _notifyAmmo() {
    if (this.onAmmoChange) {
      this.onAmmoChange({
        weaponId: this.currentId,
        mag: this.state.mag,
        chambered: this.state.chambered,
        max: this.config.magSize,
        reloading: Boolean(this.reloadState),
        slideLocked: this.state.slideLocked,
      });
    }
  }

  update(dt) {
    this.swayTime += dt;
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    const m = this.model;
    const cfg = this.config;
    const st = this.state;

    // Muzzle flash
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      m.muzzleFlash.visible = this.muzzleFlashTimer > 0;
      m.muzzleFlash.rotation.z = Math.random() * Math.PI;
    } else {
      m.muzzleFlash.visible = false;
    }

    // Chamber & Mag round visibility
    m.chamberRound.visible = st.chambered;
    m.magRound.visible = st.mag > 0;

    // Recoil decay
    this.recoilZ = THREE.MathUtils.lerp(this.recoilZ, 0, Math.min(1, dt * 16));
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 14));

    // Slide / Bolt / Pump animation
    if (this.manualSlidePull > 0) {
      this.manualSlidePull = Math.max(0, this.manualSlidePull - dt * 2.8);
    }
    if (this.pumpPhase > 0) {
      this.pumpPhase = Math.max(0, this.pumpPhase - dt * 3.0);
    }
    this.slideOffset = THREE.MathUtils.lerp(this.slideOffset, 0, Math.min(1, dt * 22));

    let slideFactor = st.slideLocked ? 1.0 : this.slideOffset;
    if (this.manualSlidePull > 0) {
      slideFactor = Math.max(slideFactor, Math.sin(this.manualSlidePull * Math.PI));
    }
    if (cfg.id === 'shotgun' && this.pumpPhase > 0) {
      slideFactor = Math.max(slideFactor, Math.sin(this.pumpPhase * Math.PI));
    }

    // Reload state machine
    let reloadTiltZ = 0;
    let reloadTiltX = 0;

    if (this.reloadState) {
      this.reloadTimer += dt;
      if (this.currentId === 'shotgun') {
        m.mag.visible = true;
      }

      if (this.reloadState === 'mag_out') {
        const t = Math.min(1, this.reloadTimer / 0.28);
        reloadTiltZ = 0.35 * t;
        reloadTiltX = 0.2 * t;
        m.mag.position.lerpVectors(m.magBasePos, m.magBasePos.clone().add(m.magDropDir), t);
        if (t >= 1) {
          this.reloadState = 'mag_in';
          this.reloadTimer = 0;
        }
      } else if (this.reloadState === 'mag_in') {
        const t = Math.min(1, this.reloadTimer / 0.32);
        reloadTiltZ = 0.35;
        reloadTiltX = 0.2;
        m.mag.position.lerpVectors(m.magBasePos.clone().add(m.magDropDir), m.magBasePos, t);
        if (t >= 1) {
          sound.playMagIn();
          st.mag = cfg.magSize;
          if (this.currentId === 'shotgun') {
            m.mag.visible = false;
          }
          if (this.reloadWasEmpty) {
            this.reloadState = 'rack';
            this.reloadTimer = 0;
            sound.playSlideRack();
          } else {
            this.reloadState = null;
            this._notifyAmmo();
          }
        }
      } else if (this.reloadState === 'rack') {
        const t = Math.min(1, this.reloadTimer / 0.3);
        reloadTiltZ = 0.35 * (1 - t);
        reloadTiltX = 0.2 * (1 - t);
        slideFactor = Math.sin(t * Math.PI);
        if (t >= 1) {
          st.slideLocked = false;
          if (st.mag > 0) {
            st.mag--;
            st.chambered = true;
          }
          this.reloadState = null;
          this._notifyAmmo();
        }
      }
    } else if (this.isInspecting) {
      // Manual mag check during inspect
      const targetCheck = this.manualMagCheck ? 1 : 0;
      this.magCheckAmount = THREE.MathUtils.lerp(this.magCheckAmount, targetCheck, Math.min(1, dt * 10));
      if (this.currentId !== 'shotgun') {
        m.mag.position.lerpVectors(
          m.magBasePos,
          m.magBasePos.clone().addScaledVector(m.magDropDir, 0.55),
          this.magCheckAmount
        );
      }
    }

    m.slide.position.z = m.slideBaseZ + slideFactor * m.slideTravel;

    // Position & Rotation of Weapon Root
    let targetPos;
    let targetRotX = this.recoilPitch + reloadTiltX;
    let targetRotY = 0;
    let targetRotZ = reloadTiltZ;

    if (this.isInspecting) {
      targetPos = cfg.inspectPos.clone();
      targetPos.z += this.inspectZoom;
      targetRotX = this.inspectRotX;
      targetRotY = this.inspectRotY;
      targetRotZ = 0;
    } else if (this.isADS && !this.reloadState) {
      targetPos = cfg.adsPos.clone();
    } else {
      targetPos = cfg.hipPos.clone();
      // Subtle breathing sway
      targetPos.x += Math.cos(this.swayTime * 1.4) * 0.0025;
      targetPos.y += Math.sin(this.swayTime * 2.2) * 0.0025;
    }

    targetPos.z += this.recoilZ;

    const lerpSpeed = Math.min(1, dt * 14);
    this.root.position.lerp(targetPos, lerpSpeed);
    this.root.rotation.x = THREE.MathUtils.lerp(this.root.rotation.x, targetRotX, lerpSpeed);
    this.root.rotation.y = THREE.MathUtils.lerp(this.root.rotation.y, targetRotY, lerpSpeed);
    this.root.rotation.z = THREE.MathUtils.lerp(this.root.rotation.z, targetRotZ, lerpSpeed);
  }
}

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
  smg: {
    id: 'smg',
    name: 'M1928 Tommy SMG',
    magSize: 50,
    fireRate: 0.085,
    auto: true,
    pellets: 1,
    spread: 0.006,
    adsSpread: 0.0018,
    recoilKick: 0.026,
    recoilPitch: 0.028,
    adsFov: 52,
    hipPos: new THREE.Vector3(0.24, -0.23, -0.48),
    adsPos: new THREE.Vector3(0, -0.068, -0.35),
    inspectPos: new THREE.Vector3(0, -0.02, -0.54),
    ejectionOffset: new THREE.Vector3(0.035, 0.03, -0.02),
  },
  sniper: {
    id: 'sniper',
    name: 'MSR .338 Bolt-Action',
    magSize: 5,
    fireRate: 1.05,
    boltAction: true,
    pellets: 1,
    spread: 0.015,
    adsSpread: 0.0001,
    recoilKick: 0.085,
    recoilPitch: 0.095,
    adsFov: 28,
    hipPos: new THREE.Vector3(0.26, -0.24, -0.52),
    adsPos: new THREE.Vector3(0, -0.098, -0.26),
    inspectPos: new THREE.Vector3(0, -0.02, -0.62),
    ejectionOffset: new THREE.Vector3(0.04, 0.035, 0.0),
  },
  revolver: {
    id: 'revolver',
    name: '.500 Heavy Revolver',
    magSize: 6,
    fireRate: 0.28,
    isRevolver: true,
    pellets: 1,
    spread: 0.0025,
    adsSpread: 0.0003,
    recoilKick: 0.065,
    recoilPitch: 0.085,
    adsFov: 52,
    hipPos: new THREE.Vector3(0.24, -0.22, -0.46),
    adsPos: new THREE.Vector3(0, -0.068, -0.34),
    inspectPos: new THREE.Vector3(0.04, -0.14, -0.34),
    ejectionOffset: new THREE.Vector3(-0.04, 0.01, -0.02),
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
    this.boltCyclePhase = 0;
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
      smg: { mag: 50, chambered: true, slideLocked: false },
      sniper: { mag: 5, chambered: true, slideLocked: false },
      revolver: { mag: 6, chambered: false, slideLocked: false },
    };

    this.cylinderAngle = 0;
    this.models = {};
    this._buildFirstPersonArms();
    this._buildAllWeapons();
    this.switchWeapon('pistol', true);
  }

  _buildFirstPersonArms() {
    const sleeveMat = makeMat(0x28303d, 0.1, 0.85);
    const gloveMat = makeMat(0x1b1f26, 0.15, 0.8);
    const knuckleMat = makeMat(0x111419, 0.25, 0.65);

    // Right Arm & Gloved Hand (grips the weapon's pistol grip)
    this.rightArm = new THREE.Group();
    const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.34, 14), sleeveMat);
    rForearm.rotation.x = Math.PI / 2 - 0.35;
    rForearm.position.set(0.03, -0.11, 0.23);
    this.rightArm.add(rForearm);

    const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.068, 0.052), gloveMat);
    rPalm.position.set(0.0, -0.042, 0.068);
    rPalm.rotation.x = 0.28;
    this.rightArm.add(rPalm);

    const rKnuckles = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.018, 0.054), knuckleMat);
    rKnuckles.position.set(0.0, -0.022, 0.052);
    rKnuckles.rotation.x = 0.28;
    this.rightArm.add(rKnuckles);

    const rTriggerFinger = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.006, 0.045, 8), gloveMat);
    rTriggerFinger.rotation.x = Math.PI / 2;
    rTriggerFinger.position.set(0.018, -0.012, 0.032);
    this.rightArm.add(rTriggerFinger);

    this.root.add(this.rightArm);

    // Left Support Arm & Gloved Hand (supports handguard / operates ejector & loads rounds)
    this.leftArm = new THREE.Group();
    const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.36, 14), sleeveMat);
    lForearm.rotation.set(Math.PI / 2 - 0.25, -0.35, 0);
    lForearm.position.set(-0.085, -0.09, 0.12);
    this.leftArm.add(lForearm);

    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.068), gloveMat);
    lHand.position.set(-0.012, -0.022, -0.01);
    this.leftArm.add(lHand);

    const brassMat = makeMat(0xd4a238, 0.9, 0.2);
    this.leftHandRound = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.042, 10), brassMat);
    this.leftHandRound.rotation.x = Math.PI / 2;
    this.leftHandRound.position.set(0.006, 0.004, -0.042);
    this.leftHandRound.visible = false;
    this.leftArm.add(this.leftHandRound);

    this.root.add(this.leftArm);
  }

  _buildAllWeapons() {
    this.models.pistol = this._buildPistol();
    this.models.rifle = this._buildRifle();
    this.models.shotgun = this._buildShotgun();
    this.models.smg = this._buildSMG();
    this.models.sniper = this._buildSniper();
    this.models.revolver = this._buildRevolver();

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

  _buildSMG() {
    const g = new THREE.Group();
    const skin = SKINS[this.skinIndex];

    const primaryMat = makeMat(skin.primary, skin.metalness, skin.roughness);
    const accentMat = makeMat(skin.accent, 0.3, 0.75);
    const woodMat = makeMat(0x6b3e26, 0.15, 0.65);
    const steelMat = makeMat(0x4b525c, 0.85, 0.25);
    const brassMat = makeMat(0xd4a238, 0.9, 0.2);

    // Classic Tommy Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.052, 0.28), primaryMat);
    receiver.position.set(0, 0.025, -0.02);
    g.add(receiver);

    // Finned Barrel + Cutts Compensator
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.26, 12), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.29);
    g.add(barrel);

    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.006, 12), steelMat);
      fin.rotation.x = Math.PI / 2;
      fin.position.set(0, 0.032, -0.18 - i * 0.016);
      g.add(fin);
    }

    const comp = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 10), steelMat);
    comp.rotation.x = Math.PI / 2;
    comp.position.set(0, 0.032, -0.43);
    g.add(comp);

    // Walnut Wood Stock, Rear Pistol Grip, and Vertical Foregrip
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.088, 0.27), woodMat);
    stock.position.set(0, -0.015, 0.24);
    stock.rotation.x = 0.16;
    g.add(stock);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.095, 0.042), woodMat);
    grip.position.set(0, -0.05, 0.08);
    grip.rotation.x = 0.26;
    g.add(grip);

    const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.11, 10), woodMat);
    foregrip.position.set(0, -0.045, -0.24);
    foregrip.rotation.x = -0.15;
    g.add(foregrip);

    // Iron Sights (aligned at y = 0.068)
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.016), accentMat);
    rearSight.position.set(0, 0.06, 0.09);
    g.add(rearSight);
    const frontBlade = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 0.012), steelMat);
    frontBlade.position.set(0, 0.06, -0.43);
    g.add(frontBlade);
    const frontDot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 6, 6), brassMat);
    frontDot.position.set(0, 0.068, -0.43);
    g.add(frontDot);

    // Reciprocating Top/Side Charging Handle
    const boltGroup = new THREE.Group();
    const boltKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.026, 8), steelMat);
    boltKnob.position.set(0.018, 0.056, -0.01);
    boltGroup.add(boltKnob);
    const boltBar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.06), steelMat);
    boltBar.position.set(0.018, 0.032, -0.02);
    boltGroup.add(boltBar);
    g.add(boltGroup);

    const chamberRound = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.024, 10), brassMat);
    chamberRound.rotation.x = Math.PI / 2;
    chamberRound.position.set(0.012, 0.032, -0.02);
    g.add(chamberRound);

    // 50-Round Drum Magazine
    const magGroup = new THREE.Group();
    magGroup.position.set(0, -0.068, -0.075);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.044, 24), accentMat);
    drum.rotation.x = Math.PI / 2;
    magGroup.add(drum);
    const drumRim = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.048, 20), steelMat);
    drumRim.rotation.x = Math.PI / 2;
    magGroup.add(drumRim);

    const magRound = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.026, 10), brassMat);
    magRound.rotation.x = Math.PI / 2;
    magRound.position.set(0, 0.072, 0);
    magGroup.add(magRound);
    g.add(magGroup);

    const muzzleFlash = this._createMuzzleFlash();
    muzzleFlash.position.set(0, 0.032, -0.47);
    g.add(muzzleFlash);

    return {
      group: g,
      primaryMat,
      accentMat,
      slide: boltGroup,
      slideBaseZ: 0,
      slideTravel: 0.06,
      mag: magGroup,
      magBasePos: magGroup.position.clone(),
      magDropDir: new THREE.Vector3(0, -0.22, 0),
      chamberRound,
      magRound,
      muzzleFlash,
    };
  }

  _buildSniper() {
    const g = new THREE.Group();
    const skin = SKINS[this.skinIndex];

    const primaryMat = makeMat(skin.primary, skin.metalness, skin.roughness);
    const accentMat = makeMat(skin.accent, 0.3, 0.75);
    const steelMat = makeMat(0x3f4650, 0.85, 0.25);
    const brassMat = makeMat(0xd4a238, 0.9, 0.2);
    const reticleMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });

    // MSR Modular Chassis Receiver
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.054, 0.32), primaryMat);
    chassis.position.set(0, 0.015, -0.02);
    g.add(chassis);

    // Quad-Rail Handguard
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.046, 0.28), primaryMat);
    handguard.position.set(0, 0.022, -0.32);
    g.add(handguard);

    // Long Fluted Barrel + 3-Chamber Muzzle Brake
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.36, 12), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -0.62);
    g.add(barrel);

    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.075), accentMat);
    brake.position.set(0, 0.028, -0.82);
    g.add(brake);

    // Skeletonized Folding Stock + Cheek Rest
    const stockTop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.02, 0.25), primaryMat);
    stockTop.position.set(0, 0.025, 0.26);
    g.add(stockTop);
    const stockBot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.016, 0.24), accentMat);
    stockBot.position.set(0, -0.03, 0.26);
    stockBot.rotation.x = -0.14;
    g.add(stockBot);
    const buttpad = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.1, 0.03), accentMat);
    buttpad.position.set(0, -0.005, 0.38);
    g.add(buttpad);
    const cheekRest = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.022, 0.12), accentMat);
    cheekRest.position.set(0, 0.042, 0.25);
    g.add(cheekRest);

    // Pistol Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.042), accentMat);
    grip.position.set(0, -0.055, 0.1);
    grip.rotation.x = 0.28;
    g.add(grip);

    // Long-Range Tactical Scope (aligned at y = 0.098)
    const ringF = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.038, 0.022), accentMat);
    ringF.position.set(0, 0.068, -0.11);
    g.add(ringF);
    const ringR = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.038, 0.022), accentMat);
    ringR.position.set(0, 0.068, 0.03);
    g.add(ringR);

    const scopeMat = accentMat.clone();
    scopeMat.side = THREE.DoubleSide;
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 20, 1, true), scopeMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.098, -0.04);
    g.add(scopeTube);

    const scopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.07, 20, 1, true), scopeMat);
    scopeBell.rotation.x = Math.PI / 2;
    scopeBell.position.set(0, 0.098, -0.19);
    g.add(scopeBell);

    // Fine Crosshair Reticle inside Scope
    const retH = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0007, 0.001), reticleMat);
    retH.position.set(0, 0.098, -0.08);
    g.add(retH);
    const retV = new THREE.Mesh(new THREE.BoxGeometry(0.0007, 0.036, 0.001), reticleMat);
    retV.position.set(0, 0.098, -0.08);
    g.add(retV);

    // Bolt-Action Handle
    const boltGroup = new THREE.Group();
    const boltBody = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.09, 10), steelMat);
    boltBody.rotation.x = Math.PI / 2;
    boltBody.position.set(0.016, 0.03, -0.01);
    boltGroup.add(boltBody);
    const boltStem = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.01), steelMat);
    boltStem.position.set(0.032, 0.024, 0.03);
    boltStem.rotation.z = -0.45;
    boltGroup.add(boltStem);
    const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 10), accentMat);
    boltKnob.position.set(0.048, 0.016, 0.03);
    boltGroup.add(boltKnob);
    g.add(boltGroup);

    // .338 Lapua Chambered Round
    const chamberRound = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.045, 10), brassMat);
    chamberRound.rotation.x = Math.PI / 2;
    chamberRound.position.set(0.012, 0.028, -0.03);
    g.add(chamberRound);

    // Detachable Box Magazine
    const magGroup = new THREE.Group();
    magGroup.position.set(0, -0.055, -0.05);
    const magBox = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.085, 0.075), accentMat);
    magGroup.add(magBox);
    const magRound = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 10), brassMat);
    magRound.rotation.x = Math.PI / 2;
    magRound.position.set(0, 0.045, 0);
    magGroup.add(magRound);
    g.add(magGroup);

    const muzzleFlash = this._createMuzzleFlash();
    muzzleFlash.scale.set(1.8, 1.8, 1.8);
    muzzleFlash.position.set(0, 0.028, -0.87);
    g.add(muzzleFlash);

    return {
      group: g,
      primaryMat,
      accentMat,
      slide: boltGroup,
      slideBaseZ: 0,
      slideTravel: 0.08,
      mag: magGroup,
      magBasePos: magGroup.position.clone(),
      magDropDir: new THREE.Vector3(0, -0.2, 0),
      chamberRound,
      magRound,
      muzzleFlash,
    };
  }

  _buildRevolver() {
    const g = new THREE.Group();
    // Heavy Silver & Black Long-Barrel Revolver (like the prop in the clips)
    const primaryMat = makeMat(0xb8c0c8, 0.78, 0.25);
    const accentMat = makeMat(0x1b1f26, 0.25, 0.75);
    const steelMat = makeMat(0x6c757d, 0.85, 0.22);
    const brassMat = makeMat(0xd4a238, 0.9, 0.2);
    const orangeTipMat = makeMat(0xff5a1f, 0.1, 0.5);

    // Frame & Top Strap
    const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.056, 0.09), primaryMat);
    frameBack.position.set(0, 0.025, 0.045);
    g.add(frameBack);

    const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.11), primaryMat);
    topStrap.position.set(0, 0.056, -0.015);
    g.add(topStrap);

    const frameBot = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.095), primaryMat);
    frameBot.position.set(0, -0.002, -0.01);
    g.add(frameBot);

    // Long Heavy Barrel Shroud + Underbarrel Rail
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.048, 0.21), primaryMat);
    shroud.position.set(0, 0.038, -0.175);
    g.add(shroud);

    const barrelTip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.016, 12), orangeTipMat);
    barrelTip.rotation.x = Math.PI / 2;
    barrelTip.position.set(0, 0.042, -0.285);
    g.add(barrelTip);

    // Ergonomic Black Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.115, 0.046), accentMat);
    grip.position.set(0, -0.048, 0.082);
    grip.rotation.x = 0.34;
    g.add(grip);

    // Trigger Guard & Trigger
    const guardBot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.044), primaryMat);
    guardBot.position.set(0, -0.022, 0.02);
    g.add(guardBot);
    const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.006), primaryMat);
    guardFront.position.set(0, -0.011, 0.0);
    g.add(guardFront);
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.008), steelMat);
    trigger.position.set(0, -0.008, 0.028);
    trigger.rotation.x = -0.28;
    g.add(trigger);

    // Iron Sights (aligned at y = 0.068)
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.01, 0.014), accentMat);
    rearSight.position.set(0, 0.065, 0.07);
    g.add(rearSight);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.014, 0.018), accentMat);
    frontSight.position.set(0, 0.066, -0.265);
    g.add(frontSight);

    // Exposed Hammer (moves slightly on fire)
    const hammerGroup = new THREE.Group();
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.016), steelMat);
    hammer.position.set(0, 0.056, 0.088);
    hammer.rotation.x = -0.35;
    hammerGroup.add(hammer);
    g.add(hammerGroup);

    // Swing-Out Cylinder Crane Pivot (on left side of frame)
    const cylinderPivot = new THREE.Group();
    cylinderPivot.position.set(-0.024, 0.004, -0.018);

    const cylinderSpin = new THREE.Group();
    cylinderSpin.position.set(0.024, 0.024, 0);

    const cylMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.072, 18), steelMat);
    cylMesh.rotation.x = Math.PI / 2;
    cylinderSpin.add(cylMesh);

    // 6 Brass Cartridges inside Cylinder
    const rounds = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.076, 8), brassMat);
      r.rotation.x = Math.PI / 2;
      r.position.set(Math.sin(ang) * 0.014, Math.cos(ang) * 0.014, 0.002);
      cylinderSpin.add(r);
      rounds.push(r);
    }

    cylinderPivot.add(cylinderSpin);

    // Ejector Rod (pushes backward into cylinder during inspect/reload)
    const ejectorRod = new THREE.Group();
    ejectorRod.position.set(0.024, 0.024, -0.048);
    const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.055, 8), steelMat);
    rodShaft.rotation.x = Math.PI / 2;
    ejectorRod.add(rodShaft);
    const rodTip = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 10), primaryMat);
    rodTip.rotation.x = Math.PI / 2;
    rodTip.position.set(0, 0, -0.028);
    ejectorRod.add(rodTip);
    cylinderPivot.add(ejectorRod);

    g.add(cylinderPivot);

    // Sleek Tactical-Gloved Hand (smooth capsules/cylinders, no blocky boxes)
    const gloveMat = makeMat(0x23272f, 0.15, 0.85);
    const knuckleMat = makeMat(0x16191f, 0.2, 0.7);
    const inspectHand = new THREE.Group();

    const palm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.055, 12), gloveMat);
    palm.rotation.z = Math.PI / 2;
    palm.position.set(0.038, -0.012, 0.008);
    inspectHand.add(palm);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.055, 12), knuckleMat);
    wrist.rotation.z = Math.PI / 2;
    wrist.position.set(0.075, -0.016, 0.012);
    inspectHand.add(wrist);

    // Extended Index Finger (sits inside trigger guard during spin!)
    const indexFinger = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0065, 0.055, 10), gloveMat);
    indexFinger.rotation.z = Math.PI / 2;
    indexFinger.position.set(0.0, 0.0, 0.0);
    inspectHand.add(indexFinger);

    // Curled middle/ring fingers
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.032, 8), gloveMat);
      f.rotation.z = Math.PI / 2;
      f.position.set(0.022, -0.014 - i * 0.011, 0.014);
      inspectHand.add(f);
    }

    const handRound = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.042, 10), brassMat);
    handRound.rotation.x = Math.PI / 2;
    handRound.position.set(0.0, 0.0, -0.022);
    inspectHand.add(handRound);

    inspectHand.visible = false;
    g.add(inspectHand);

    // Speedloader (used during rev_load stage)
    const speedloader = new THREE.Group();
    speedloader.position.set(-0.048, 0.028, 0.08);
    const loaderKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12), accentMat);
    loaderKnob.rotation.x = Math.PI / 2;
    speedloader.add(loaderKnob);
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      const lr = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.036, 8), brassMat);
      lr.rotation.x = Math.PI / 2;
      lr.position.set(Math.sin(ang) * 0.014, Math.cos(ang) * 0.014, -0.025);
      speedloader.add(lr);
    }
    speedloader.visible = false;
    g.add(speedloader);

    const chamberRound = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), brassMat);
    chamberRound.visible = false;
    g.add(chamberRound);

    const muzzleFlash = this._createMuzzleFlash();
    muzzleFlash.scale.set(1.35, 1.35, 1.35);
    muzzleFlash.position.set(0, 0.042, -0.31);
    g.add(muzzleFlash);

    return {
      group: g,
      primaryMat,
      accentMat,
      slide: hammerGroup,
      slideBaseZ: 0,
      slideTravel: 0.012,
      mag: speedloader,
      magBasePos: speedloader.position.clone(),
      magDropDir: new THREE.Vector3(0, 0, -0.08),
      cylinderPivot,
      cylinderSpin,
      ejectorRod,
      inspectHand,
      handRound,
      rounds,
      chamberRound,
      magRound: loaderKnob,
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
      m.mag.visible = key !== 'shotgun' && key !== 'revolver';
      if (m.cylinderPivot) m.cylinderPivot.rotation.z = 0;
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
      if (this.config.isRevolver) {
        this.triggerInspectAnimation();
      }
    } else {
      this.manualMagCheck = false;
      this.manualSlidePull = 0;
      this.inspectAnimActive = false;
      this.inspectAnimTime = 0;
    }
  }

  triggerInspectAnimation() {
    if (!this.isInspecting) return;
    this.inspectAnimActive = true;
    this.inspectAnimTime = 0;
    this._inspectSpinSoundPlayed = false;
    this._inspectSnapSoundPlayed = false;
  }

  rotateInspect(dx, dy) {
    if (!this.isInspecting) return;
    this.inspectAnimActive = false;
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
    if (cfg.isRevolver) {
      if (st.mag === cfg.magSize) return false;
      this.manualMagCheck = false;
      this.reloadState = 'rev_open';
      this.reloadTimer = 0;
      sound.playMagOut();
      this._notifyAmmo();
      return true;
    }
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
    const cfg = this.config;

    if (cfg.isRevolver) {
      if (st.mag <= 0) {
        sound.playDryFire();
        this.fireCooldown = 0.2;
        return null;
      }
      sound.playGunshot(cfg.id);
      this.fireCooldown = cfg.fireRate;
      this.recoilZ = cfg.recoilKick;
      this.recoilPitch = cfg.recoilPitch;
      this.muzzleFlashTimer = 0.045;
      this.slideOffset = 1.0;
      st.mag--;
      this.cylinderAngle += Math.PI / 3;
      this._notifyAmmo();
      return {
        pellets: cfg.pellets,
        spread: this.isADS ? cfg.adsSpread : cfg.spread,
        ejectionOrigin: null,
      };
    }

    if (!st.chambered) {
      sound.playDryFire();
      this.fireCooldown = 0.2;
      return null;
    }

    // Fire!
    sound.playGunshot(cfg.id);
    this.fireCooldown = cfg.fireRate;
    this.recoilZ = cfg.recoilKick;
    this.recoilPitch = cfg.recoilPitch;
    this.muzzleFlashTimer = 0.045;

    if (cfg.id === 'shotgun') {
      this.pumpPhase = 1.0;
      setTimeout(() => sound.playSlideRack(), 120);
    } else if (cfg.boltAction) {
      this.boltCyclePhase = 1.0;
      setTimeout(() => sound.playSlideRack(), 220);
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
      if (cfg.id !== 'shotgun' && !cfg.boltAction) {
        st.slideLocked = true;
      }
    }

    this._notifyAmmo();
    return {
      pellets: cfg.pellets,
      spread: this.isADS ? cfg.adsSpread : cfg.spread,
      ejectionOrigin: this._getEjectionWorldPos(),
      boltDelay: cfg.boltAction ? 260 : 0,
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
    if (this.boltCyclePhase > 0) {
      this.boltCyclePhase = Math.max(0, this.boltCyclePhase - dt * 1.35);
    }
    this.slideOffset = THREE.MathUtils.lerp(this.slideOffset, 0, Math.min(1, dt * 22));

    let slideFactor = st.slideLocked ? 1.0 : this.slideOffset;
    if (this.manualSlidePull > 0) {
      slideFactor = Math.max(slideFactor, Math.sin(this.manualSlidePull * Math.PI));
    }
    if (cfg.id === 'shotgun' && this.pumpPhase > 0) {
      slideFactor = Math.max(slideFactor, Math.sin(this.pumpPhase * Math.PI));
    }
    if (cfg.boltAction && this.boltCyclePhase > 0 && this.boltCyclePhase < 0.78) {
      const bt = this.boltCyclePhase / 0.78;
      slideFactor = Math.max(slideFactor, Math.sin(bt * Math.PI));
      m.slide.rotation.z = Math.sin(bt * Math.PI) * 0.55;
    } else if (cfg.boltAction) {
      m.slide.rotation.z = 0;
    }

    if (cfg.isRevolver && m.cylinderSpin) {
      m.cylinderSpin.rotation.z = THREE.MathUtils.lerp(m.cylinderSpin.rotation.z, this.cylinderAngle, Math.min(1, dt * 18));
      m.rounds.forEach((r, idx) => {
        r.visible = idx < st.mag;
      });
    }

    // Reload state machine
    let reloadTiltZ = 0;
    let reloadTiltX = 0;

    if (this.reloadState) {
      this.reloadTimer += dt;
      if (this.currentId === 'shotgun') {
        m.mag.visible = true;
      }

      if (this.reloadState === 'rev_open') {
        // Stage 1: Tilt down & left, flick cylinder out & spin it
        const t = Math.min(1, this.reloadTimer / 0.34);
        reloadTiltZ = 0.45 * t;
        reloadTiltX = -0.35 * t;
        m.cylinderPivot.rotation.z = 1.25 * t;
        this.cylinderAngle += dt * 10;
        if (t >= 1) {
          this.reloadState = 'rev_load';
          this.reloadTimer = 0;
          m.mag.visible = true;
        }
      } else if (this.reloadState === 'rev_load') {
        // Stage 2: Speedloader inserts 6 fresh brass rounds into open cylinder
        const t = Math.min(1, this.reloadTimer / 0.44);
        reloadTiltZ = 0.45;
        reloadTiltX = -0.35;
        m.cylinderPivot.rotation.z = 1.25;
        m.mag.position.lerpVectors(m.magBasePos, m.magBasePos.clone().add(m.magDropDir), Math.sin(t * Math.PI));
        if (t > 0.45 && st.mag < cfg.magSize) {
          st.mag = cfg.magSize;
          sound.playMagIn();
          this._notifyAmmo();
        }
        if (t >= 1) {
          m.mag.visible = false;
          m.mag.position.copy(m.magBasePos);
          this.reloadState = 'rev_snap';
          this.reloadTimer = 0;
          sound.playSlideRack();
        }
      } else if (this.reloadState === 'rev_snap') {
        // Stage 3: Signature wrist-flick upward & inward to snap cylinder shut!
        const t = Math.min(1, this.reloadTimer / 0.32);
        const snap = Math.sin(t * Math.PI);
        reloadTiltZ = 0.45 * (1 - t) - snap * 0.25;
        reloadTiltX = -0.35 * (1 - t) + snap * 0.42;
        m.cylinderPivot.rotation.z = 1.25 * Math.max(0, 1 - t * 1.45);
        if (t >= 1) {
          m.cylinderPivot.rotation.z = 0;
          this.reloadState = null;
          this._notifyAmmo();
        }
      } else if (this.reloadState === 'mag_out') {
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
    }

    // First-Person Arms default visibility & resting pose
    const showArms = !this.isInspecting || this.inspectAnimActive;
    this.rightArm.visible = showArms;
    this.leftArm.visible = showArms;
    this.leftHandRound.visible = false;

    const isTwoHanded = cfg.id === 'rifle' || cfg.id === 'shotgun' || cfg.id === 'smg' || cfg.id === 'sniper';
    const baseLeftPos = isTwoHanded
      ? new THREE.Vector3(-0.01, -0.015, -0.22)
      : new THREE.Vector3(-0.015, -0.045, 0.055);
    let targetRightRotX = 0;
    let targetLeftPos = baseLeftPos.clone();

    if (this.isInspecting) {
      if (this.inspectAnimActive) {
        this.inspectAnimTime += dt;
        const t = this.inspectAnimTime;
        if (cfg.isRevolver && m.cylinderPivot) {
          if (t < 0.6) {
            // Phase 1: 360° Finger Spin — looking down at your hand spinning the revolver!
            const p = t / 0.6;
            this.inspectRotX = -0.55 + p * Math.PI * 2;
            this.inspectRotY = THREE.MathUtils.lerp(-0.12, -0.22, p);
            targetRightRotX = -(p * Math.PI * 2);
            targetLeftPos.set(-0.14, -0.18, 0.08);
            m.ejectorRod.position.z = -0.048;
          } else if (t < 0.95) {
            // Phase 2: Flick cylinder out while looking down from above!
            if (!this._inspectSpinSoundPlayed) {
              this._inspectSpinSoundPlayed = true;
              sound.playMagOut();
            }
            const p = (t - 0.6) / 0.35;
            this.inspectRotX = THREE.MathUtils.lerp(this.inspectRotX, Math.PI * 2 - 0.62, Math.min(1, dt * 12));
            this.inspectRotY = THREE.MathUtils.lerp(this.inspectRotY, -0.24, Math.min(1, dt * 12));
            targetLeftPos.set(-0.08, -0.04, -0.06);
            m.cylinderPivot.rotation.z = 1.25 * p;
          } else if (t < 1.5) {
            // Phase 3: Left arm/hand pushes ejector rod in & empties cylinder
            const p = (t - 0.95) / 0.55;
            const push = Math.sin(p * Math.PI);
            this.inspectRotX = Math.PI * 2 - 0.62;
            this.inspectRotY = -0.24;
            m.cylinderPivot.rotation.z = 1.25;
            m.ejectorRod.position.z = -0.048 + push * 0.036;
            targetLeftPos.set(-0.038, 0.035, -0.095 + push * 0.038);
            if (p > 0.35 && st.mag > 0) {
              st.mag = 0;
              sound.playShellTink();
              this._notifyAmmo();
            }
          } else if (t < 2.9) {
            // Phase 4: Left arm/hand loads 6 fresh brass rounds one by one!
            this.inspectRotX = Math.PI * 2 - 0.62;
            this.inspectRotY = -0.24;
            m.ejectorRod.position.z = -0.048;
            m.cylinderPivot.rotation.z = 1.25;
            this.leftHandRound.visible = true;
            const localT = t - 1.5;
            const stepDur = 1.4 / 6;
            const idx = Math.min(5, Math.floor(localT / stepDur));
            const sub = (localT % stepDur) / stepDur;
            const insertDip = Math.sin(sub * Math.PI);
            targetLeftPos.set(-0.042, 0.032, 0.095 - insertDip * 0.07);

            const targetRounds = idx + (sub > 0.55 ? 1 : 0);
            if (targetRounds > st.mag) {
              st.mag = targetRounds;
              this.cylinderAngle += Math.PI / 3;
              sound.playMagIn();
              this._notifyAmmo();
            }
          } else if (t < 3.3) {
            // Phase 5: Wrist-flick snaps cylinder back into revolver!
            targetLeftPos.set(-0.14, -0.18, 0.08);
            if (!this._inspectSnapSoundPlayed) {
              this._inspectSnapSoundPlayed = true;
              sound.playSlideRack();
            }
            const p = (t - 2.9) / 0.4;
            const snap = Math.sin(p * Math.PI);
            this.inspectRotX = Math.PI * 2 - 0.55 + snap * 0.45;
            this.inspectRotY = THREE.MathUtils.lerp(-0.24, -0.15, p);
            m.cylinderPivot.rotation.z = 1.25 * Math.max(0, 1 - p * 1.5);
          } else {
            m.ejectorRod.position.z = -0.048;
            m.cylinderPivot.rotation.z = 0;
            this.inspectRotX = -0.55;
            this.inspectRotY = -0.2;
            this.inspectAnimActive = false;
          }
        } else {
          if (t < 0.9) {
            const p = t / 0.9;
            this.inspectRotY = -0.55 + Math.sin(p * Math.PI) * 0.9;
            this.inspectRotX = 0.12 + Math.sin(p * Math.PI * 2) * 0.2;
          } else {
            this.inspectRotX = 0.12;
            this.inspectRotY = -0.55;
            this.inspectAnimActive = false;
          }
        }
      } else {
        const targetCheck = this.manualMagCheck ? 1 : 0;
        this.magCheckAmount = THREE.MathUtils.lerp(this.magCheckAmount, targetCheck, Math.min(1, dt * 10));
        if (cfg.isRevolver && m.cylinderPivot) {
          m.cylinderPivot.rotation.z = this.magCheckAmount * 1.25;
        } else if (this.currentId !== 'shotgun') {
          m.mag.position.lerpVectors(
            m.magBasePos,
            m.magBasePos.clone().addScaledVector(m.magDropDir, 0.55),
            this.magCheckAmount
          );
        }
      }
    } else if (cfg.isRevolver && m.cylinderPivot) {
      m.ejectorRod.position.z = -0.048;
      m.cylinderPivot.rotation.z = THREE.MathUtils.lerp(m.cylinderPivot.rotation.z, 0, Math.min(1, dt * 12));
    }

    this.rightArm.rotation.x = targetRightRotX;
    this.leftArm.position.lerp(targetLeftPos, Math.min(1, dt * 18));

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

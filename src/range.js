import * as THREE from 'three';
import { sound } from './audio.js';

function createPaperTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Cream paper background
  ctx.fillStyle = '#f3ebd9';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle border
  ctx.strokeStyle = '#c4b89e';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 504);

  const cx = 256;
  const cy = 256;
  const rings = [
    { r: 220, fill: '#f3ebd9', stroke: '#333' },
    { r: 170, fill: '#222831', stroke: '#444' },
    { r: 120, fill: '#222831', stroke: '#666' },
    { r: 70, fill: '#1b2028', stroke: '#888' },
    { r: 28, fill: '#e63946', stroke: '#fff' },
  ];

  rings.forEach((ring) => {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ring.stroke;
    ctx.stroke();
  });

  // Ring labels
  ctx.fillStyle = '#888';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('5', cx, cy - 185);
  ctx.fillStyle = '#ccc';
  ctx.fillText('8', cx, cy - 135);
  ctx.fillText('10', cx, cy - 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ShootingRange {
  constructor(scene) {
    this.scene = scene;
    this.targets = []; // Raycastable target meshes
    this.paperTargets = [];
    this.steelTargets = [];
    this.movingTarget = null;
    this.bulletHoles = [];
    this.casings = [];
    this.sparks = [];
    this.time = 0;

    this._buildEnvironment();
    this._buildTargets();
  }

  _buildEnvironment() {
    // Floor
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.85, metalness: 0.1 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 46), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -18);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Ceiling
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.9 });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(24, 46), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 5.2, -18);
    this.scene.add(ceiling);

    // Side Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.8 });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.5, 46), wallMat);
    leftWall.position.set(-7.5, 2.6, -18);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.5, 46), wallMat);
    rightWall.position.set(7.5, 2.6, -18);
    this.scene.add(rightWall);

    // Backstop Wall (bullet trap)
    const backstopMat = new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.6, metalness: 0.4 });
    const backstop = new THREE.Mesh(new THREE.BoxGeometry(15.5, 5.5, 1), backstopMat);
    backstop.position.set(0, 2.6, -34);
    this.scene.add(backstop);

    // Shooting Booth Counter
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.7 });
    const bench = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.1, 0.9), benchMat);
    bench.position.set(0, 0.95, -0.85);
    bench.receiveShadow = true;
    this.scene.add(bench);

    // Lane Dividers
    const divMat = new THREE.MeshStandardMaterial({ color: 0x343a46, roughness: 0.6, metalness: 0.2 });
    [-2.8, 2.8].forEach((x) => {
      const div = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 1.8), divMat);
      div.position.set(x, 1.2, -0.6);
      this.scene.add(div);
    });

    // Overhead Light Fixtures
    const fixtureMat = new THREE.MeshBasicMaterial({ color: 0xfff3d6 });
    [-4, -12, -20, -28].forEach((z) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(6, 0.08, 0.25), fixtureMat);
      bar.position.set(0, 5.05, z);
      this.scene.add(bar);
    });

    // Lane Distance Lines on Floor
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45 });
    [-10, -18, -26].forEach((z) => {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.06), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.01, z);
      this.scene.add(line);
    });
  }

  _buildTargets() {
    const paperTex = createPaperTexture();
    const standMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.6, roughness: 0.4 });

    // 1. Paper Bullseye Targets
    const paperPositions = [
      { x: -2.0, y: 1.55, z: -10, scale: 1.0, label: '10m' },
      { x: 2.0, y: 1.55, z: -18, scale: 1.15, label: '18m' },
    ];

    paperPositions.forEach((cfg) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, cfg.y, 8), standMat);
      stand.position.set(cfg.x, cfg.y / 2, cfg.z);
      this.scene.add(stand);

      const paper = new THREE.Mesh(
        new THREE.BoxGeometry(1.1 * cfg.scale, 1.1 * cfg.scale, 0.03),
        new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.9 })
      );
      paper.position.set(cfg.x, cfg.y, cfg.z);
      paper.userData = {
        type: 'paper',
        radius: 0.55 * cfg.scale,
      };
      this.scene.add(paper);
      this.targets.push(paper);
      this.paperTargets.push(paper);
    });

    // 2. Reactive Steel Knockdown Plates
    const steelPositions = [
      { x: -0.7, y: 1.25, z: -14 },
      { x: 0.7, y: 1.25, z: -14 },
      { x: 0.0, y: 1.55, z: -26 },
    ];

    steelPositions.forEach((cfg) => {
      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.18, cfg.y - 0.25, 0.18), standMat);
      pedestal.position.set(cfg.x, (cfg.y - 0.25) / 2, cfg.z);
      this.scene.add(pedestal);

      const hinge = new THREE.Group();
      hinge.position.set(cfg.x, cfg.y - 0.25, cfg.z);

      const plateMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.8,
        roughness: 0.25,
      });
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 24), plateMat);
      plate.rotation.x = Math.PI / 2;
      plate.position.set(0, 0.28, 0);
      plate.userData = {
        type: 'steel',
        hinge,
        isDown: false,
        resetTimer: 0,
        mat: plateMat,
      };
      hinge.add(plate);
      this.scene.add(hinge);

      this.targets.push(plate);
      this.steelTargets.push(plate);
    });

    // 3. Moving Rail Target at 22m
    const rail = new THREE.Mesh(new THREE.BoxGeometry(8, 0.08, 0.08), standMat);
    rail.position.set(0, 2.3, -22);
    this.scene.add(rail);

    const moverGroup = new THREE.Group();
    moverGroup.position.set(0, 1.6, -22);
    const moverMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.3 });
    const moverPlate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.05), moverMat);
    moverPlate.userData = {
      type: 'mover',
      group: moverGroup,
      flashTimer: 0,
      mat: moverMat,
    };
    moverGroup.add(moverPlate);
    this.scene.add(moverGroup);
    this.targets.push(moverPlate);
    this.movingTarget = moverPlate;
  }

  handleHit(intersect) {
    const obj = intersect.object;
    const data = obj.userData;
    const point = intersect.point;

    if (data.type === 'paper') {
      sound.playPaperHit();
      this._spawnBulletHole(point, intersect.face.normal);

      // Calculate score from center of paper target
      const dist = point.distanceTo(obj.position);
      const norm = dist / data.radius;
      if (norm < 0.14) return { points: 100, label: 'BULLSEYE +100', bullseye: true };
      if (norm < 0.35) return { points: 50, label: 'INNER +50', bullseye: false };
      if (norm < 0.65) return { points: 25, label: 'OUTER +25', bullseye: false };
      return { points: 10, label: 'HIT +10', bullseye: false };
    }

    if (data.type === 'steel') {
      sound.playSteelHit();
      this._spawnSparks(point, 0xffb703);
      if (!data.isDown) {
        data.isDown = true;
        data.resetTimer = 2.6;
        return { points: 75, label: 'STEEL +75', bullseye: true };
      }
      return { points: 10, label: 'CLANG +10', bullseye: false };
    }

    if (data.type === 'mover') {
      sound.playSteelHit();
      this._spawnSparks(point, 0x38bdf8);
      data.flashTimer = 0.15;
      return { points: 120, label: 'MOVING TARGET +120', bullseye: true };
    }

    return null;
  }

  _spawnBulletHole(point, normal) {
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.018, 10),
      new THREE.MeshBasicMaterial({ color: 0x111111 })
    );
    hole.position.copy(point).addScaledVector(normal, 0.004);
    hole.lookAt(point.clone().add(normal));
    this.scene.add(hole);
    this.bulletHoles.push(hole);

    if (this.bulletHoles.length > 80) {
      const old = this.bulletHoles.shift();
      this.scene.remove(old);
    }
  }

  _spawnSparks(point, colorHex) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < 8; i++) {
      const spark = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), mat);
      spark.position.copy(point);
      this.scene.add(spark);
      this.sparks.push({
        mesh: spark,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          Math.random() * 3 + 0.5,
          Math.random() * 2 + 1
        ),
        life: 0.35,
      });
    }
  }

  spawnCasing(origin, camera) {
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a238, metalness: 0.9, roughness: 0.2 });
    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.022, 8), brassMat);
    casing.position.copy(origin);
    this.scene.add(casing);

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

    const vel = new THREE.Vector3()
      .addScaledVector(right, 1.4 + Math.random() * 0.7)
      .addScaledVector(up, 1.3 + Math.random() * 0.5);

    this.casings.push({
      mesh: casing,
      vel,
      rotVel: new THREE.Vector3(Math.random() * 18, Math.random() * 18, Math.random() * 18),
      bounced: false,
      life: 3.0,
    });
  }

  resetTargets() {
    this.bulletHoles.forEach((h) => this.scene.remove(h));
    this.bulletHoles = [];

    this.steelTargets.forEach((plate) => {
      plate.userData.isDown = false;
      plate.userData.resetTimer = 0;
    });
  }

  update(dt) {
    this.time += dt;

    // Moving target oscillation
    if (this.movingTarget) {
      const d = this.movingTarget.userData;
      d.group.position.x = Math.sin(this.time * 1.35) * 3.2;
      if (d.flashTimer > 0) {
        d.flashTimer -= dt;
        d.mat.emissive.setHex(0x38bdf8);
      } else {
        d.mat.emissive.setHex(0x000000);
      }
    }

    // Steel plate knockdown & auto-reset
    this.steelTargets.forEach((plate) => {
      const d = plate.userData;
      if (d.isDown) {
        d.resetTimer -= dt;
        if (d.resetTimer <= 0) d.isDown = false;
      }
      const targetRot = d.isDown ? -Math.PI / 2.1 : 0;
      d.hinge.rotation.x = THREE.MathUtils.lerp(d.hinge.rotation.x, targetRot, Math.min(1, dt * 12));
    });

    // Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.setScalar(Math.max(0.01, s.life * 2.5));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    // Ejected brass casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      c.vel.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.y += c.rotVel.y * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;

      if (c.mesh.position.y <= 0.02) {
        c.mesh.position.y = 0.02;
        if (!c.bounced) {
          c.bounced = true;
          c.vel.y *= -0.35;
          c.vel.x *= 0.5;
          c.vel.z *= 0.5;
          sound.playShellTink();
        } else {
          c.vel.set(0, 0, 0);
          c.rotVel.set(0, 0, 0);
        }
      }

      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.casings.splice(i, 1);
      }
    }
  }
}

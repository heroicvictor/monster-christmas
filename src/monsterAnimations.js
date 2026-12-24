import * as THREE from 'three';

const EFFECT_SHAPES = {
  snow: new THREE.IcosahedronGeometry(0.11, 1),
  spark: new THREE.OctahedronGeometry(0.09, 0),
  ring: new THREE.RingGeometry(0.35, 0.55, 24)
};

export function createEffectsManager(scene) {
  const particles = [];

  function spawnBurst(origin, count, color, {
    shape = 'snow',
    speed = 2.6,
    upward = 2.4,
    gravity = 8.5,
    life = 0.55,
    scale = 1,
    spread = 0.25
  } = {}) {
    const geom = EFFECT_SHAPES[shape] || EFFECT_SHAPES.snow;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geom, mat);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const horiz = speed * (0.45 + Math.random() * 0.65);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * spread,
        Math.max(0.06, origin.y + Math.random() * 0.25),
        origin.z + (Math.random() - 0.5) * spread
      );
      mesh.scale.setScalar(scale * (0.7 + Math.random() * 0.6));
      scene.add(mesh);
      particles.push({
        mesh,
        mat,
        vx: Math.cos(angle) * horiz,
        vy: upward * (0.55 + Math.random() * 0.7),
        vz: Math.sin(angle) * horiz,
        gravity,
        age: 0,
        life: life * (0.8 + Math.random() * 0.4),
        isRing: false,
        baseScale: mesh.scale.x
      });
    }
  }

  function spawnRing(origin, color = 0xffcf70, maxScale = 2.6, life = 0.45) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(EFFECT_SHAPES.ring, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, 0.04, origin.z);
    mesh.scale.setScalar(0.35);
    scene.add(mesh);
    particles.push({
      mesh,
      mat,
      age: 0,
      life,
      isRing: true,
      maxScale
    });
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        scene.remove(p.mesh);
        p.mat.dispose();
        particles.splice(i, 1);
        continue;
      }

      if (p.isRing) {
        const s = THREE.MathUtils.lerp(0.35, p.maxScale, 1 - Math.pow(1 - t, 2));
        p.mesh.scale.setScalar(s);
        p.mat.opacity = 0.85 * (1 - t);
      } else {
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.04, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += dt * 6;
        p.mesh.rotation.y += dt * 5;
        const shrink = p.baseScale * (1 - t * 0.75);
        p.mesh.scale.setScalar(shrink);
        p.mat.opacity = 0.9 * (1 - t);
      }
    }
  }

  return { spawnBurst, spawnRing, update };
}

function setSquash(pose, sy, xzBias = 1) {
  const safeY = Math.max(0.55, sy);
  const xz = (1 / Math.sqrt(safeY)) * xzBias;
  pose.scale.set(xz, safeY, xz);
}

export function triggerMonsterAction(monster, state, duration, effects) {
  monster.state = state;
  monster.stateTimer = duration;
  monster.actionDuration = duration;

  if (!effects) return;
  const pos = monster.root.position;
  if (state === 'punching') {
    const angle = monster.root.rotation.y;
    const fx = Math.sin(angle) * 0.85;
    const fz = Math.cos(angle) * 0.85;
    effects.spawnBurst(
      new THREE.Vector3(pos.x + fx, pos.y + monster.baseHeight * 0.55, pos.z + fz),
      5, 0xffe49e, { shape: 'spark', speed: 3.2, upward: 1.4, life: 0.32, scale: 0.9 }
    );
  } else if (state === 'pranking') {
    effects.spawnBurst(
      new THREE.Vector3(pos.x, pos.y + monster.baseHeight * 0.5, pos.z),
      6, 0xd980fa, { shape: 'spark', speed: 2.2, upward: 2.6, life: 0.55, scale: 0.95 }
    );
  } else if (state === 'taunting') {
    effects.spawnRing(pos, 0xf04c3e, 3.2, 0.45);
  } else if (state === 'snatching') {
    effects.spawnBurst(
      new THREE.Vector3(pos.x, pos.y + monster.baseHeight * 0.7, pos.z),
      8, 0xffcf70, { shape: 'spark', speed: 2.8, upward: 3.4, life: 0.65, scale: 1.05 }
    );
  } else if (state === 'possessed') {
    effects.spawnRing(pos, 0xffcf70, 2.2, 0.42);
    effects.spawnBurst(
      new THREE.Vector3(pos.x, pos.y + 0.3, pos.z),
      6, 0xf0f4e7, { shape: 'snow', speed: 2.4, upward: 2.1, life: 0.45, scale: 0.9 }
    );
  }
}

export function updateMonsterAnimation(monster, time, dt, {
  isMoving = false,
  isSprinting = false,
  isCurious = false,
  velocityY = 0,
  isPlayer = false,
  effects = null
} = {}) {
  const pose = monster.pose;
  if (!pose) return;

  pose.position.set(0, 0, 0);
  pose.rotation.set(0, 0, 0);
  pose.scale.set(1, 1, 1);

  if (monster.landingTimer > 0) {
    monster.landingTimer = Math.max(0, monster.landingTimer - dt);
  }
  if (monster.stepFxCooldown > 0) {
    monster.stepFxCooldown = Math.max(0, monster.stepFxCooldown - dt);
  }

  const phase = monster.phase;
  const hoverOffset = monster.type === 'bat' ? 0.38 + Math.sin(time * 7 + phase) * 0.1 : 0;
  const duration = Math.max(0.01, monster.actionDuration || 0.4);
  const progress = THREE.MathUtils.clamp(1 - monster.stateTimer / duration, 0, 1);
  const inAir = monster.root.position.y > 0.03;

  // 1. Timed action states take priority
  if (monster.state === 'punching' && monster.stateTimer > 0) {
    if (progress < 0.28) {
      const p = progress / 0.28;
      pose.position.z = -0.18 * p;
      pose.rotation.y = -0.55 * p;
      pose.rotation.x = -0.14 * p;
      setSquash(pose, 1 - 0.14 * p);
    } else if (progress < 0.62) {
      const p = Math.sin(((progress - 0.28) / 0.34) * Math.PI * 0.5);
      pose.position.z = THREE.MathUtils.lerp(-0.18, 0.58, p);
      pose.rotation.y = THREE.MathUtils.lerp(-0.55, 0.65, p);
      pose.rotation.x = THREE.MathUtils.lerp(-0.14, 0.32, p);
      setSquash(pose, THREE.MathUtils.lerp(0.86, 1.09, p));
    } else {
      const p = (progress - 0.62) / 0.38;
      pose.position.z = THREE.MathUtils.lerp(0.58, 0, p);
      pose.rotation.y = THREE.MathUtils.lerp(0.65, 0, p);
      pose.rotation.x = THREE.MathUtils.lerp(0.32, 0, p);
      setSquash(pose, THREE.MathUtils.lerp(1.09, 1, p));
    }
    return;
  }

  if (monster.state === 'throwing' && monster.stateTimer > 0) {
    if (progress < 0.30) {
      const p = progress / 0.30;
      pose.position.z = -0.14 * p;
      pose.rotation.x = -0.28 * p;
      pose.rotation.y = -0.48 * p;
      setSquash(pose, 1 - 0.10 * p);
    } else if (progress < 0.68) {
      const p = Math.sin(((progress - 0.30) / 0.38) * Math.PI * 0.5);
      pose.position.z = THREE.MathUtils.lerp(-0.14, 0.30, p);
      pose.rotation.x = THREE.MathUtils.lerp(-0.28, 0.32, p);
      pose.rotation.y = THREE.MathUtils.lerp(-0.48, 0.52, p);
      setSquash(pose, THREE.MathUtils.lerp(0.90, 1.11, p));
    } else {
      const p = (progress - 0.68) / 0.32;
      pose.position.z = THREE.MathUtils.lerp(0.30, 0, p);
      pose.rotation.x = THREE.MathUtils.lerp(0.32, 0, p);
      pose.rotation.y = THREE.MathUtils.lerp(0.52, 0, p);
      setSquash(pose, THREE.MathUtils.lerp(1.11, 1, p));
    }
    return;
  }

  if (monster.state === 'skating' && monster.stateTimer > 0) {
    const lean = Math.sin(progress * Math.PI);
    pose.position.y += hoverOffset + Math.abs(Math.sin(time * 18)) * 0.08;
    pose.rotation.x = 0.28 * lean;
    pose.rotation.z = Math.sin(time * 14 + phase) * 0.12 * lean;
    setSquash(pose, 0.96);
    return;
  }

  if (monster.state === 'taunting' && monster.stateTimer > 0) {
    const env = Math.sin(progress * Math.PI);
    pose.position.y = Math.abs(Math.sin(time * 13)) * 0.14 * env;
    pose.rotation.x = -0.20 * env;
    pose.rotation.y = Math.sin(time * 18) * 0.26 * env;
    pose.rotation.z = Math.sin(time * 14) * 0.13 * env;
    const puff = 1 + 0.14 * env;
    pose.scale.set(puff, 1 + 0.10 * env, puff);
    return;
  }

  if (monster.state === 'snatching' && monster.stateTimer > 0) {
    const hop = Math.sin(progress * Math.PI);
    pose.position.y = hop * 0.36;
    pose.position.z = Math.sin(progress * Math.PI) * 0.24;
    pose.rotation.y = progress * Math.PI * 2;
    pose.rotation.z = Math.sin(progress * Math.PI * 4) * 0.10;
    setSquash(pose, 1 + hop * 0.14);
    return;
  }

  if (monster.state === 'possessed' && monster.stateTimer > 0) {
    const hop = Math.sin(progress * Math.PI);
    pose.position.y = hop * 0.38;
    pose.rotation.y = progress * Math.PI * 2;
    setSquash(pose, 0.88 + hop * 0.24);
    return;
  }

  if (monster.state === 'pranking' && monster.stateTimer > 0) {
    const sneak = Math.abs(Math.sin(time * 10 + phase));
    pose.position.y = sneak * 0.06;
    pose.rotation.x = 0.14;
    pose.rotation.y = Math.sin(time * 9 + phase) * 0.30;
    pose.rotation.z = Math.sin(time * 16 + phase) * 0.18;
    setSquash(pose, 0.84 + sneak * 0.05);
    return;
  }

  if (monster.state === 'brawling' && monster.stateTimer > 0) {
    const swing = Math.sin(time * 14 + phase);
    const stomp = Math.abs(Math.sin(time * 10 + phase));
    pose.position.y = stomp * 0.12;
    pose.position.z = Math.max(0, swing) * 0.18;
    pose.rotation.x = 0.16 - stomp * 0.08;
    pose.rotation.y = swing * 0.38;
    pose.rotation.z = Math.sin(time * 17 + phase) * 0.16;
    setSquash(pose, 0.95 + stomp * 0.09);
    return;
  }

  if (monster.state === 'bullying' && monster.stateTimer > 0) {
    const heckle = Math.abs(Math.sin(time * 8 + phase));
    pose.position.y = heckle * 0.13;
    pose.rotation.x = -0.13;
    pose.rotation.y = Math.sin(time * 11 + phase) * 0.24;
    pose.rotation.z = Math.sin(time * 13 + phase) * 0.11;
    setSquash(pose, 1.02 + heckle * 0.06);
    return;
  }

  if (monster.state === 'hit') {
    const bonk = Math.max(0.25, monster.bonked);
    pose.rotation.x = -0.30 * bonk;
    pose.rotation.z = Math.sin(time * 20 + phase) * 0.24 * bonk;
    pose.rotation.y = Math.cos(time * 11 + phase) * 0.20 * bonk;
    setSquash(pose, 1 - 0.18 * bonk);
    return;
  }

  if (monster.state === 'celebrating') {
    const hop = Math.abs(Math.sin(time * 9 + phase));
    pose.position.y = hop * 0.32;
    pose.rotation.y = Math.sin(time * 4.5 + phase) * 0.45;
    pose.rotation.z = Math.sin(time * 9 + phase) * 0.15;
    setSquash(pose, 0.90 + hop * 0.18);
    return;
  }

  // 2. Airborne jump & landing squash
  if (inAir) {
    if (velocityY > 0) {
      const stretch = Math.min(1.20, 1 + velocityY * 0.025);
      setSquash(pose, stretch);
      pose.rotation.x = -0.12;
      pose.rotation.y = Math.sin(time * 8 + phase) * 0.12;
    } else {
      setSquash(pose, 0.96);
      pose.rotation.x = 0.16;
    }
    return;
  }

  if (monster.landingTimer > 0) {
    const p = monster.landingTimer / 0.22;
    const squash = 1 - Math.sin(p * Math.PI) * 0.24;
    setSquash(pose, squash);
    return;
  }

  // 3. Locomotion & idle states
  if (monster.state === 'fleeing') {
    const hop = Math.abs(Math.sin(time * 17 + phase));
    pose.position.y = hoverOffset + hop * 0.18;
    pose.rotation.x = -0.09;
    pose.rotation.y = Math.sin(time * 11 + phase) * 0.22;
    pose.rotation.z = Math.sin(time * 22 + phase) * 0.16;
    setSquash(pose, 0.92 + hop * 0.14);
    if (effects && monster.stepFxCooldown <= 0) {
      monster.stepFxCooldown = 0.24;
      effects.spawnBurst(monster.root.position, 2, 0xf0f4e7, {
        shape: 'snow', speed: 1.1, upward: 1.0, life: 0.35, scale: 0.7
      });
    }
    return;
  }

  if (isCurious) {
    const step = Math.abs(Math.sin(time * 5.5 + phase));
    pose.position.y = hoverOffset + step * 0.06;
    pose.rotation.x = 0.18;
    pose.rotation.z = 0.14 + Math.sin(time * 3 + phase) * 0.04;
    pose.rotation.y = Math.sin(time * 4 + phase) * 0.08;
    setSquash(pose, 0.97 + step * 0.05);
    return;
  }

  if (isMoving) {
    const freq = isSprinting ? 14 : 8.5;
    const wave = Math.sin(time * freq + phase);
    const hop = Math.abs(wave);
    pose.position.y = hoverOffset + hop * (isSprinting ? 0.16 : 0.10);
    pose.rotation.x = isSprinting ? 0.22 : 0.08;
    pose.rotation.z = wave * (isSprinting ? 0.12 : 0.075);
    pose.rotation.y = Math.cos(time * freq + phase) * (isSprinting ? 0.14 : 0.08);
    setSquash(pose, 1 + (hop - 0.45) * (isSprinting ? 0.16 : 0.10));

    if (isSprinting && effects && monster.stepFxCooldown <= 0) {
      monster.stepFxCooldown = isPlayer ? 0.18 : 0.28;
      effects.spawnBurst(monster.root.position, 2, 0xf0f4e7, {
        shape: 'snow', speed: 1.0, upward: 0.9, life: 0.32, scale: 0.65
      });
    }
    return;
  }

  // Idle: gentle breathing + subtle look-around + occasional cold shiver
  const breath = Math.sin(time * 2.2 + phase);
  const shiverCycle = (time * 0.45 + phase) % 4.5;
  const shiver = shiverCycle < 0.35 ? Math.sin(shiverCycle * 55) * 0.06 : 0;
  pose.position.y = hoverOffset + (breath * 0.5 + 0.5) * 0.025;
  pose.rotation.y = Math.sin(time * 0.9 + phase) * 0.08;
  pose.rotation.z = Math.sin(time * 1.4 + phase) * 0.02 + shiver;
  setSquash(pose, 1 + breath * 0.025);
}

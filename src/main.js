import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createEffectsManager, triggerMonsterAction, updateMonsterAnimation } from './monsterAnimations.js';
import { EQUIPMENT_ITEMS, equipMonster, pickRandomEquipment } from './equipment.js';

const canvas = document.querySelector('#world');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x082330);
scene.fog = new THREE.FogExp2(0x0b2b38, 0.012);
const effects = createEffectsManager(scene);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 180);
camera.position.set(21, 14, 24);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.minDistance = 15;
controls.maxDistance = 48;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minPolarAngle = Math.PI * 0.22;
controls.enablePan = false;
controls.mouseButtons.RIGHT = null;

const hemi = new THREE.HemisphereLight(0xa9dce8, 0x14302b, 1.7);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xd6f4ff, 2.5);
moon.position.set(-15, 25, 12);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.camera.left = -28;
moon.shadow.camera.right = 28;
moon.shadow.camera.top = 24;
moon.shadow.camera.bottom = -24;
moon.shadow.camera.near = 1;
moon.shadow.camera.far = 70;
moon.shadow.bias = -0.0004;
scene.add(moon);

const warmLight = new THREE.PointLight(0xffa75a, 18, 22, 2);
warmLight.position.set(-11, 4, -11);
scene.add(warmLight);
const coolLight = new THREE.PointLight(0x67b9ca, 9, 18, 2);
coolLight.position.set(15, 4, 8);
scene.add(coolLight);

const makeMat = (color, roughness = .8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const whiteMat = makeMat(0xf0f4e7, .95);
const greenMat = makeMat(0x1d563c, .9);
const darkGreenMat = makeMat(0x123c31, .95);
const brownMat = makeMat(0x493429, .95);
const redMat = makeMat(0xb8312f, .78);
const goldMat = makeMat(0xe9bd57, .45, .25);
const iceMat = makeMat(0xaed9dd, .25, .1);
const trees = [];
const TREE_REGROW_DELAY = 8;
const TREE_REGROW_DURATION = 3.5;

const ground = new THREE.Mesh(new THREE.CircleGeometry(38, 80), whiteMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function addCircleUnderlay(radius, color, x, z) {
  const circle = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .11, depthWrite: false }));
  circle.rotation.x = -Math.PI / 2;
  circle.position.set(x, .012, z);
  scene.add(circle);
}

addCircleUnderlay(16, 0x98cfd2, 2, 2);
addCircleUnderlay(5, 0xd1e7df, -7, -1);
addCircleUnderlay(4, 0xb5d1ca, 9, 8);

function mesh(geometry, material, position, cast = true) {
  const object = new THREE.Mesh(geometry, material);
  object.position.copy(position);
  object.castShadow = cast;
  object.receiveShadow = true;
  scene.add(object);
  return object;
}

function makePine(x, z, scale = 1, snowy = true) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.25, .34, 2.2, 7), brownMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  group.add(trunk);
  for (let i = 0; i < 4; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5 - i * .25, 2.3, 8), i % 2 ? greenMat : darkGreenMat);
    cone.position.y = 1.8 + i * .95;
    cone.castShadow = true;
    group.add(cone);
    if (snowy) {
      const snow = new THREE.Mesh(new THREE.ConeGeometry(1.2 - i * .2, .75, 8), whiteMat);
      snow.position.y = cone.position.y + .63;
      snow.castShadow = true;
      group.add(snow);
    }
  }
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  scene.add(group);
  trees.push({
    object: group,
    basePosition: group.position.clone(),
    baseRotation: group.rotation.clone(),
    scale,
    uprooted: false,
    regrowTimer: 0,
    regrowing: false
  });
  return group;
}

function makeCottage(x, z, scale, rotation) {
  const house = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(4, 2.7, 3.2), makeMat(0x8c4935));
  body.position.y = 1.35;
  body.castShadow = true;
  house.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.05, 2.4, 4), whiteMat);
  roof.position.y = 3.65;
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 1.05;
  roof.castShadow = true;
  house.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(.82, 1.6, .08), makeMat(0x432a25));
  door.position.set(.1, .82, 1.61);
  house.add(door);
  const windowMat = new THREE.MeshStandardMaterial({ color: 0xffc86a, emissive: 0xffa43a, emissiveIntensity: 1.8 });
  for (const side of [-1, 1]) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(.78, .72, .09), windowMat);
    window.position.set(side * 1.28, 1.65, 1.62);
    house.add(window);
    const lamp = new THREE.PointLight(0xffae59, 3, 4, 2);
    lamp.position.copy(window.position);
    house.add(lamp);
  }
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(.65, 1.7, .65), makeMat(0x4b3330));
  chimney.position.set(-1.25, 4.1, 0);
  house.add(chimney);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(.3, .1, 7, 14), greenMat);
  wreath.position.set(.1, 1.2, 1.67);
  house.add(wreath);
  house.position.set(x, 0, z);
  house.rotation.y = rotation;
  house.scale.setScalar(scale);
  scene.add(house);
}

makeCottage(-12, -11, 1.2, .25);
makeCottage(14, -13, .85, -.22);
makeCottage(-19, 2, .64, 1.12);

const treePositions = [
  [-23,-12,1.2],[-18,-16,.85],[-26,-2,1],[-26,10,1.25],[-18,14,.8],
  [-9,-19,1.1],[0,-20,.9],[8,-20,1.2],[21,-10,1.15],[25,-3,.8],
  [25,9,1.25],[19,15,.95],[10,18,.7],[-4,20,1],[-13,19,1.3]
];
treePositions.forEach(([x,z,s], i) => makePine(x, z, s, i % 3 !== 0));

for (let i = 0; i < 24; i++) {
  const a = Math.random() * Math.PI * 2;
  const r = 18 + Math.random() * 15;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  if (z > 17) continue;
  const mound = mesh(new THREE.IcosahedronGeometry(1.4 + Math.random() * 1.3, 1), iceMat, new THREE.Vector3(x, .2, z));
  mound.scale.y = .45;
  mound.rotation.set(Math.random(), Math.random(), Math.random());
}

// Snowy mountain silhouettes.
for (let i = 0; i < 13; i++) {
  const mountain = mesh(
    new THREE.ConeGeometry(5 + (i % 4), 12 + (i % 3) * 3, 7),
    i % 2 ? makeMat(0x37616c) : makeMat(0x254c59),
    new THREE.Vector3(-30 + i * 5, 5, -35 - (i % 2) * 3),
    false
  );
  mountain.rotation.y = i;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.5 + (i % 3), 5.5, 7), whiteMat);
  cap.position.y = 4.5;
  mountain.add(cap);
}

// A ring of warm festive lanterns.
const lanternGroup = new THREE.Group();
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 2.2, 8), brownMat);
  pole.position.set(Math.cos(a) * 15, 1.1, Math.sin(a) * 15);
  lanternGroup.add(pole);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 6), new THREE.MeshStandardMaterial({
    color: 0xffcf70, emissive: 0xff9d3a, emissiveIntensity: 2.5
  }));
  lantern.position.set(pole.position.x, 2.18, pole.position.z);
  lanternGroup.add(lantern);
}
scene.add(lanternGroup);

const gltfLoader = new GLTFLoader();
const modelPaths = {
  hat: new URL('../hatmonster.glb', import.meta.url).href,
  snowman: new URL('../snowman.glb', import.meta.url).href,
  crab: new URL('../crabish-thing.glb', import.meta.url).href,
  bat: new URL('../bat.glb', import.meta.url).href,
  jerk: new URL('../jerk.glb', import.meta.url).href,
  surprise: new URL('../suprise.glb', import.meta.url).href,
  present: new URL('../present.glb', import.meta.url).href,
  axe: new URL('../axe.glb', import.meta.url).href,
  hand: new URL('../hand.glb', import.meta.url).href
};
const INITIAL_MONSTER_COUNT = 5;
const MAX_BACKGROUND_MONSTER_COUNT = 8;
const names = ['Grumble', 'Mistletoad', 'Fang', 'Tinsel', 'Bitey', 'Brrruno', 'Nibbles', 'Frostbite', 'Jangles', 'Lumpy', 'Ziggy', 'Gulbo'];
const personalities = ['hat', 'snowman', 'crab', 'bat', 'jerk'];
const monsterHeights = {
  hat: 1.85,
  snowman: 2.2,
  crab: 1.55,
  bat: 1.55,
  jerk: 1.8
};
const monsterTypeLabels = {
  hat: 'HAT MONSTER',
  snowman: 'SNOWMAN',
  crab: 'CRAB MONSTER',
  bat: 'BAT MONSTER',
  jerk: 'JERK'
};
const monsterFacingOffset = {
  bat: Math.PI / 2
};
const naughtyWords = ['#*&@!', '@#$!!', '!@#?!', '>*&#!', '$#!%', 'GRR#!'];
const monsters = [];
const thrownMonsters = [];
const activeDrops = [];
const playerProjectiles = [];
const handObjects = [];
const bubbles = new Map();
const keys = new Set();
let loadedModels;
let selectedDrop = 'present';
let selectedMonsterType = 'hat';
let giftsLeft = 8;
let chaos = 24;
let lastEvent = 0;
let lastAutoEvent = 0;
let soundEnabled = false;
let audioContext;
let toastTimer;
let playerMonster = null;
let trashMode = false;
let pickupMode = false;
let heldDrop = null;
let playerVelocityY = 0;
let playerCooldown = 0;
let returningCamera = false;
let handAction = null;
let handActionIndex = 0;
let giantHand = null;
let handCooldown = 0;
let handAutoEnabled = false;
let handAutoTimer = 0;
let backgroundMode = false;
let backgroundStartedAt = 0;
let backgroundNextPulseAt = 0;
let backgroundPulseCount = 0;

const playerRing = new THREE.Mesh(
  new THREE.RingGeometry(0.75, 1.02, 32),
  new THREE.MeshBasicMaterial({
    color: 0xffcf70,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false
  })
);
playerRing.rotation.x = -Math.PI / 2;
playerRing.position.y = 0.035;
playerRing.visible = false;
scene.add(playerRing);

async function loadModels() {
  const entries = await Promise.all(Object.entries(modelPaths).map(async ([name, path]) => {
    const gltf = await gltfLoader.loadAsync(path);
    gltf.scene.traverse(child => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return [name, gltf.scene];
  }));
  loadedModels = Object.fromEntries(entries);
}

function normalizedModel(source, height) {
  const clone = source.clone(true);
  const initialBounds = new THREE.Box3().setFromObject(clone);
  const initialSize = initialBounds.getSize(new THREE.Vector3());
  const scale = height / Math.max(initialSize.y, .01);
  clone.scale.setScalar(scale);
  const bounds = new THREE.Box3().setFromObject(clone);
  const center = bounds.getCenter(new THREE.Vector3());
  clone.position.x -= center.x;
  clone.position.z -= center.z;
  clone.position.y -= bounds.min.y;
  clone.userData.normalizedScale = scale;
  clone.userData.normalizedY = clone.position.y;
  return clone;
}

function createGiantHand() {
  const root = new THREE.Group();
  const model = normalizedModel(loadedModels.hand, 4.2);
  model.rotation.y = Math.PI / 2;
  root.add(model);

  model.traverse(child => {
    if (!child.isMesh) return;
    child.geometry = child.geometry.clone();
    child.userData.originalPositions = child.geometry.attributes.position.array.slice();
    const position = child.geometry.attributes.position;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < position.count; i++) {
      minX = Math.min(minX, position.getX(i));
      maxX = Math.max(maxX, position.getX(i));
    }
    child.userData.fingerStart = minX + (maxX - minX) * 0.48;
    child.userData.modelMaxX = maxX;
  });

  root.visible = false;
  scene.add(root);
  return root;
}

function createMonster(index, spawnPos = null, forcedType = null) {
  const type = forcedType || personalities[index % personalities.length];
  const baseHeight = monsterHeights[type] ?? 1.85;
  const root = new THREE.Group();
  const pose = new THREE.Group();
  const model = normalizedModel(loadedModels[type], baseHeight);
  model.rotation.y = Math.PI + (monsterFacingOffset[type] ?? 0);
  pose.add(model);
  root.add(pose);
  if (spawnPos) {
    root.position.set(spawnPos.x, 0, spawnPos.z);
  } else {
    const angle = (index / INITIAL_MONSTER_COUNT) * Math.PI * 2 + Math.random() * .3;
    const radius = 5.5 + Math.random() * 7;
    root.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  }
  root.rotation.y = Math.random() * Math.PI * 2;
  root.userData.monster = null;
  scene.add(root);
  const baseName = type === 'jerk' ? 'Jerk' : names[index % names.length];
  const jerkCount = monsters.filter(monster => monster.type === 'jerk').length;
  const suffix = type === 'jerk' && jerkCount > 0
    ? ` #${jerkCount + 1}`
    : index >= names.length ? ` #${Math.floor(index / names.length) + 1}` : '';
  const monster = {
    root, pose, model, type, name: `${baseName}${suffix}`, velocity: new THREE.Vector2(), knockback: new THREE.Vector2(), direction: Math.random() * Math.PI * 2,
    decision: 1 + Math.random() * 3, speed: .65 + Math.random() * .36, state: 'wandering',
    stateTimer: 0, actionDuration: 0, landingTimer: 0, stepFxCooldown: 0,
    phase: Math.random() * Math.PI * 2, scale: 1, target: null, carried: false,
    bonked: 0, baseHeight, equipment: null, equipmentMesh: null, curiousDrop: null,
    socialCooldown: 1.5 + Math.random() * 2, attackCooldown: 0, jerkPack: null
  };
  monsters.push(monster);
  root.userData.monster = monster;

  model.traverse(child => {
    if (child.isMesh) child.userData.monster = monster;
  });
  return monster;
}

function makeMonsterDrop(type) {
  const model = normalizedModel(loadedModels[type], monsterHeights[type] ?? 1.85);
  model.rotation.y = Math.PI + (monsterFacingOffset[type] ?? 0);
  return model;
}

function deformHandFingers(time, curl) {
  if (!giantHand) return;
  giantHand.children[0].traverse(child => {
    if (!child.isMesh || !child.userData.originalPositions) return;
    const original = child.userData.originalPositions;
    const attribute = child.geometry.attributes.position;
    const fingerStart = child.userData.fingerStart;
    const fingerLength = Math.max(0.01, child.userData.modelMaxX - fingerStart);
    for (let i = 0; i < attribute.count; i++) {
      const offset = i * 3;
      const x = original[offset];
      const y = original[offset + 1];
      const z = original[offset + 2];
      const fingerMix = THREE.MathUtils.clamp((x - fingerStart) / fingerLength, 0, 1);
      const fingerIndex = THREE.MathUtils.clamp(Math.floor(((z + 1.46) / 2.67) * 5), 0, 4);
      const fingerLag = 0.72 + fingerIndex * 0.055;
      const fingerCurl = Math.max(0, curl * fingerLag + Math.sin(time * 8 + fingerIndex * 1.1) * curl * 0.08);
      const bend = Math.sin(fingerMix * Math.PI * 0.5);
      attribute.setXYZ(
        i,
        x - bend * fingerCurl * 0.62,
        y + bend * fingerCurl * 1.05,
        z + (fingerIndex - 2) * bend * fingerCurl * -0.025
      );
    }
    attribute.needsUpdate = true;
    child.geometry.computeVertexNormals();
  });
}

function nearestToWorldCenter(items, positionGetter, predicate = () => true) {
  return items
    .filter(predicate)
    .sort((a, b) =>
      positionGetter(a).distanceToSquared(controls.target) -
      positionGetter(b).distanceToSquared(controls.target)
    )[0] || null;
}

function chooseHandTarget(kind) {
  if (kind === 1) {
    return nearestToWorldCenter(trees, tree => tree.object.position, tree => !tree.uprooted);
  }
  if (kind === 2) {
    const present = nearestToWorldCenter(
      activeDrops,
      drop => drop.item.position,
      drop => drop.type === 'present' && drop.landed && !drop.snatched && !drop.consumed
    );
    if (present) return present;
  }
  return nearestToWorldCenter(monsters, monster => monster.root.position, monster =>
    !monster.removed
  );
}

function randomHandDelay() {
  return 10 + Math.random() * 50;
}

function callGiantHand() {
  if (!giantHand || handAction || handCooldown > 0) return false;
  const requestedKind = handActionIndex % 3;
  let target = chooseHandTarget(requestedKind);
  let kind = requestedKind;
  if (!target) {
    target = chooseHandTarget(0);
    kind = 0;
  }
  if (!target) {
    showToast('THE HAND FOUND NOTHING TO GRAB');
    playTone(90, .1);
    if (handAutoEnabled) handAutoTimer = randomHandDelay();
    return false;
  }

  handActionIndex++;
  handCooldown = 1.2;
  const targetObject = kind === 0 ? target.root : kind === 1 ? target.object : target.item;
  const targetKind = kind === 0 ? 'monster' : kind === 1 ? 'tree' : 'present';
  const side = handActionIndex % 2 ? -1 : 1;
  const start = targetObject.position.clone().add(new THREE.Vector3(side * 13, 11, -7));
  const hover = targetObject.position.clone().add(new THREE.Vector3(0, targetKind === 'tree' ? 3.5 : 2.4, -0.2));

  if (targetKind === 'monster') {
    target.state = 'handheld';
    target.stateTimer = 3;
    target.target = null;
  } else if (targetKind === 'present') {
    target.grabbedByHand = true;
  } else {
    target.uprooted = true;
  }

  handAction = {
    age: 0,
    duration: 2.35,
    target,
    targetObject,
    targetKind,
    start,
    hover,
    released: false,
    carryOffset: new THREE.Vector3(-0.65, -1.25, 0.25)
  };
  giantHand.visible = true;
  giantHand.position.copy(start);
  giantHand.rotation.set(-0.15, side * 0.8, side * -0.28);
  if (handAutoEnabled) handAutoTimer = randomHandDelay();
  effects.spawnRing(targetObject.position, 0x65d4af, 3.2, 0.5);
  addEvent('✋', `A <strong>giant hand</strong> is reaching for a ${targetKind}!`, 'THE HAND IS HERE!');
  playTone(76, .22);
  return true;
}

function setHandAutoMode(enabled) {
  if (enabled && pickupMode) setPickupMode(false);
  handAutoEnabled = enabled;
  handAutoTimer = 0;
  const button = document.querySelector('#hand-button');
  button.classList.toggle('active', enabled);
  button.setAttribute('aria-pressed', String(enabled));
  button.setAttribute(
    'aria-label',
    enabled ? 'Turn off automatic giant hand actions' : 'Turn on automatic giant hand actions'
  );
  button.title = enabled ? 'Stop the hand (H)' : 'Start automatic hand actions (H)';

  if (enabled) {
    showToast('THE HAND IS ON — WATCH THE SKY');
    callGiantHand();
  } else {
    showToast('THE HAND IS RESTING');
  }
}

function releaseHandTarget(action) {
  action.released = true;
  if (action.targetKind === 'monster') {
    throwMonsterOffMap(action.target, '✋', true);
    return;
  }

  const object = action.targetObject;
  const victim = nearestToWorldCenter(
    monsters,
    monster => monster.root.position,
    monster => !monster.removed && monster.root.position !== object.position
  );
  if (action.targetKind === 'present' && pickupMode) {
    action.target.grabbedByHand = false;
    action.target.landed = false;
    action.target.velocity = 0;
    action.target.target.copy(action.target.item.position).setY(0);
    action.target.directHit = null;
    return;
  }
  const launchTarget = victim?.root.position.clone() || new THREE.Vector3(-object.position.x, 0, -object.position.z);
  const direction = launchTarget.sub(object.position);
  direction.y = 0;
  if (direction.lengthSq() < .01) direction.set(1, 0, 0);
  direction.normalize();
  const speed = action.targetKind === 'tree' ? 15 : 11;
  handObjects.push({
    object,
    velocity: new THREE.Vector3(direction.x * speed, action.targetKind === 'tree' ? 7.5 : 9.5, direction.z * speed),
    spin: action.targetKind === 'tree'
      ? new THREE.Vector3(4.8, 3.2, -7.5)
      : new THREE.Vector3(4, 8, 3),
    age: 0,
    kind: action.targetKind,
    drop: action.targetKind === 'present' ? action.target : null
  });
  if (action.targetKind === 'tree') {
    action.target.regrowTimer = TREE_REGROW_DELAY;
  }
  if (action.targetKind === 'present') {
    const index = activeDrops.indexOf(action.target);
    if (index >= 0) activeDrops.splice(index, 1);
    action.target.consumed = true;
  }
  addEvent(
    action.targetKind === 'tree' ? '🌲' : '▣',
    action.targetKind === 'tree'
      ? '<strong>The hand</strong> uprooted a tree and threw it at the monsters!'
      : '<strong>The hand</strong> windmilled a present across the snow!'
  );
  updateChaos(action.targetKind === 'tree' ? 13 : 7);
  playTone(action.targetKind === 'tree' ? 62 : 260, .2);
}

function updateTrees(dt) {
  for (const tree of trees) {
    if (!tree.uprooted) continue;

    tree.regrowTimer -= dt;
    if (tree.regrowTimer > 0) continue;

    if (!tree.regrowing) {
      tree.regrowing = true;
      tree.object.position.copy(tree.basePosition);
      tree.object.position.y = -0.8 * tree.scale;
      tree.object.rotation.copy(tree.baseRotation);
      tree.object.scale.setScalar(0.02 * tree.scale);
      scene.add(tree.object);
      effects.spawnBurst(tree.object.position, 9, 0xdcefe4, {
        shape: 'snow', speed: 2, upward: 1.8, life: .7, scale: .75
      });
    }

    const progress = THREE.MathUtils.clamp(-tree.regrowTimer / TREE_REGROW_DURATION, 0, 1);
    const eased = THREE.MathUtils.smoothstep(progress, 0, 1);
    tree.object.scale.setScalar(Math.max(0.02, eased) * tree.scale);
    tree.object.position.y = THREE.MathUtils.lerp(-0.8 * tree.scale, tree.basePosition.y, eased);

    if (progress < 1) continue;

    tree.object.position.copy(tree.basePosition);
    tree.object.rotation.copy(tree.baseRotation);
    tree.object.scale.setScalar(tree.scale);
    tree.uprooted = false;
    tree.regrowing = false;
    tree.regrowTimer = 0;
    effects.spawnRing(tree.basePosition, 0x65d4af, 2.2 * tree.scale, .45);
  }
}

function updateHand(time, dt) {
  handCooldown = Math.max(0, handCooldown - dt);
  if (handAutoEnabled) {
    handAutoTimer -= dt;
    if (handAutoTimer <= 0 && !handAction && handCooldown <= 0) {
      callGiantHand();
    }
  }
  if (!giantHand || !handAction) {
    deformHandFingers(time, 0.04);
    return;
  }

  const action = handAction;
  action.age += dt;
  const p = THREE.MathUtils.clamp(action.age / action.duration, 0, 1);
  let fingerCurl = 0.04;

  if (p < 0.31) {
    const t = THREE.MathUtils.smoothstep(p / 0.31, 0, 1);
    giantHand.position.lerpVectors(action.start, action.hover, t);
    giantHand.position.x += Math.sin(t * Math.PI) * (action.start.x < action.hover.x ? 1.5 : -1.5);
    giantHand.position.y += Math.sin(t * Math.PI) * 2;
    giantHand.rotation.x = THREE.MathUtils.lerp(-0.2, 0.14, t);
    giantHand.rotation.z = THREE.MathUtils.lerp(-0.5, -0.1, t);
    fingerCurl = Math.sin(t * Math.PI * 0.9) * 0.32;
  } else if (p < 0.48) {
    const t = (p - 0.31) / 0.17;
    giantHand.position.copy(action.hover);
    giantHand.rotation.z = Math.sin(t * Math.PI) * 0.11;
    fingerCurl = THREE.MathUtils.lerp(0.35, 1, t);
    action.targetObject.position.copy(giantHand.position).add(action.carryOffset);
  } else if (p < 0.76) {
    const t = (p - 0.48) / 0.28;
    const lift = action.hover.clone().add(new THREE.Vector3(-2.5 * t, 4.2 * t, 0));
    giantHand.position.copy(lift);
    giantHand.position.x += Math.sin(t * Math.PI) * 2.2;
    giantHand.rotation.x = Math.sin(t * Math.PI) * -0.42;
    giantHand.rotation.z = THREE.MathUtils.lerp(-0.05, -0.7, t);
    fingerCurl = 0.92 - Math.sin(t * Math.PI * 3) * 0.09;
    action.targetObject.position.copy(giantHand.position).add(action.carryOffset);
    if (action.targetKind === 'tree') {
      action.targetObject.rotation.z += dt * 3.4;
      action.targetObject.rotation.y += dt * 1.7;
    }
  } else {
    const t = (p - 0.76) / 0.24;
    if (!action.released) releaseHandTarget(action);
    giantHand.position.lerpVectors(
      giantHand.position,
      action.start.clone().add(new THREE.Vector3(0, 8, 0)),
      Math.min(1, dt * 8)
    );
    giantHand.rotation.z = THREE.MathUtils.lerp(-0.7, 0.8, t);
    fingerCurl = 0.45 * (1 - t);
  }

  deformHandFingers(time, fingerCurl);
  if (p >= 1) {
    giantHand.visible = false;
    handAction = null;
    deformHandFingers(time, 0);
  }
}

function updateHandObjects(dt) {
  for (let i = handObjects.length - 1; i >= 0; i--) {
    const thrown = handObjects[i];
    thrown.age += dt;
    thrown.velocity.y -= 18 * dt;
    thrown.object.position.addScaledVector(thrown.velocity, dt);
    thrown.object.rotation.x += thrown.spin.x * dt;
    thrown.object.rotation.y += thrown.spin.y * dt;
    thrown.object.rotation.z += thrown.spin.z * dt;

    for (const monster of monsters) {
      if (monster.removed) continue;
      const distance = monster.root.position.distanceTo(thrown.object.position);
      if (distance > (thrown.kind === 'tree' ? 2.3 : 1.35)) continue;
      const away = monster.root.position.clone().sub(thrown.object.position).setY(0);
      if (away.lengthSq() < .01) away.set(1, 0, 0);
      away.normalize().multiplyScalar(thrown.kind === 'tree' ? 23 : 16);
      monster.knockback.set(away.x, away.z);
      monster.bonked = 1.1;
      monster.state = 'hit';
      monster.stateTimer = 2.2;
      effects.spawnBurst(monster.root.position, 14, thrown.kind === 'tree' ? 0x1d563c : 0xffcf70, {
        shape: 'spark', speed: 5, upward: 3.5, life: .7, scale: 1.1
      });
      say(monster, thrown.kind === 'tree' ? 'TIMBER?!' : 'PRESENTED!', '', 1500);
      addEvent(thrown.kind === 'tree' ? '🌲' : '▣', `<strong>The hand</strong> hit ${monster.name} with ${thrown.kind === 'tree' ? 'a whole tree' : 'a present'}!`);
      updateChaos(thrown.kind === 'tree' ? 12 : 8);
      scene.remove(thrown.object);
      handObjects.splice(i, 1);
      break;
    }
    if (!handObjects[i] || handObjects[i] !== thrown) continue;
    if (thrown.object.position.y <= 0.12 || thrown.age > 3.5) {
      thrown.object.position.y = 0.08;
      effects.spawnBurst(thrown.object.position, 7, thrown.kind === 'tree' ? 0x1d563c : 0xffcf70, {
        shape: 'snow', speed: 2.8, upward: 2.2, life: .55
      });
      scene.remove(thrown.object);
      handObjects.splice(i, 1);
    }
  }
}

function addEvent(icon, html, actorName) {
  const log = document.querySelector('#event-log');
  const entry = document.createElement('div');
  entry.className = 'event';
  const seconds = Math.floor((performance.now() - lastEvent) / 1000);
  lastEvent = performance.now();
  entry.innerHTML = `<span class="event-icon">${icon}</span><span>${html}</span><time>now</time>`;
  log.appendChild(entry);
  while (log.children.length > 5) log.firstElementChild.remove();
  [...log.querySelectorAll('time')].forEach((time, i, arr) => {
    const age = Math.max(0, Math.min(59, Math.floor((performance.now() - Number(time.dataset.time || performance.now())) / 1000)));
    time.dataset.time ||= performance.now();
    if (i < arr.length - 1 && age > 1) time.textContent = `${age}s`;
  });
  if (actorName) showToast(actorName.toUpperCase());
}

function showToast(text) {
  const toast = document.querySelector('#toast');
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 1600);
}

function say(monster, text, kind = '', duration = 1700) {
  let node = bubbles.get(monster);
  if (!node) {
    node = document.createElement('div');
    node.className = 'speech-bubble';
    document.querySelector('#bubbles').appendChild(node);
    bubbles.set(monster, node);
  }
  clearTimeout(monster.bubbleTimeout);
  node.textContent = text;
  node.className = `speech-bubble ${kind}`;
  monster.bubbleUntil = performance.now() + duration;
  monster.bubbleTimeout = setTimeout(() => {
    node.remove();
    bubbles.delete(monster);
  }, duration);
}

function updateChaos(delta) {
  chaos = THREE.MathUtils.clamp(chaos + delta, 0, 100);
  document.querySelector('#chaos-meter').textContent = `${Math.round(chaos)}%`;
}

const actionNames = {
  hat: ['kicked a bauble', 'stole a candy cane', 'set an icy trap'],
  snowman: ['pulled a prank', 'flattened a snow angel', 'stole a button'],
  crab: ['pinched a stocking', 'snipped a ribbon', 'scuttled through the snow'],
  bat: ['swooped a stocking', 'tangled the fairy lights', 'screeched from the rafters'],
  jerk: ['threw coal at everyone', 'ruined the naughty list', 'started three fights at once'],
  surprise: ['started a snowball fight', 'hid a present', 'tied a bow in a tail']
};

function updateImpersonateGearBadge(monster) {
  const badge = document.querySelector('#impersonate-gear');
  const useButton = document.querySelector('.use-item-action');
  const useLabel = document.querySelector('#use-item-label');
  if (!badge) return;
  const item = monster?.equipment ? EQUIPMENT_ITEMS[monster.equipment] : null;
  if (item) {
    badge.textContent = `${item.icon} ${item.shortName}`;
    badge.hidden = false;
    useButton?.classList.add('ready');
    if (useLabel) useLabel.textContent = item.name;
  } else {
    badge.textContent = '';
    badge.hidden = true;
    useButton?.classList.remove('ready');
    if (useLabel) useLabel.textContent = 'Find a present';
  }
}

function givePresentEquipment(monster, sourceSuffix = '') {
  const itemId = pickRandomEquipment(monster.equipment);
  const item = equipMonster(monster, itemId, effects);
  if (!item) return;
  monster.carried = true;
  triggerMonsterAction(monster, 'snatching', 0.7, effects);
  const line = item.lines[Math.floor(Math.random() * item.lines.length)];
  say(monster, line, 'good', 1600);
  addEvent(item.icon, `<strong>${monster.name}${sourceSuffix}</strong> unwrapped a <strong>${item.name}</strong>!`);
  if (monster === playerMonster) updateImpersonateGearBadge(monster);
}

function fireSnowballVolley(owner, direction, spread = false) {
  const angles = spread ? [direction - 0.22, direction, direction + 0.22] : [direction];
  for (const angle of angles) {
    const ball = makeSnowball();
    const startPos = owner.root.position.clone();
    startPos.y += owner.baseHeight * 0.6;
    startPos.x += Math.sin(angle) * 0.7;
    startPos.z += Math.cos(angle) * 0.7;
    ball.position.copy(startPos);
    scene.add(ball);
    playerProjectiles.push({
      mesh: ball,
      velocity: new THREE.Vector3(Math.sin(angle) * 13, 3.8, Math.cos(angle) * 13),
      owner,
      age: 0
    });
  }
  triggerMonsterAction(owner, 'throwing', 0.36, effects);
}

function throwPickedUpCoal(monster, drop, dropIndex) {
  drop.consumed = true;
  activeDrops.splice(dropIndex, 1);

  const target = monsters
    .filter(candidate => candidate !== monster && !candidate.removed)
    .sort((a, b) =>
      a.root.position.distanceTo(monster.root.position) -
      b.root.position.distanceTo(monster.root.position))[0];
  const direction = target
    ? Math.atan2(
      target.root.position.x - monster.root.position.x,
      target.root.position.z - monster.root.position.z
    )
    : monster.direction;

  monster.direction = direction;
  monster.root.rotation.y = direction;
  drop.item.position.set(
    monster.root.position.x + Math.sin(direction) * 0.75,
    monster.baseHeight * 0.62,
    monster.root.position.z + Math.cos(direction) * 0.75
  );
  playerProjectiles.push({
    mesh: drop.item,
    kind: 'coal',
    velocity: new THREE.Vector3(Math.sin(direction) * 16, 4.6, Math.cos(direction) * 16),
    owner: monster,
    age: 0
  });

  triggerMonsterAction(monster, 'throwing', 0.48, effects);
  effects.spawnBurst(
    new THREE.Vector3(monster.root.position.x, monster.baseHeight * 0.62, monster.root.position.z),
    5, 0x394244, { shape: 'spark', speed: 2.4, upward: 2.4, life: 0.35, scale: 0.8 }
  );
  say(monster, 'CATCH!', 'bad', 1200);
  addEvent('◆', `<strong>${monster.name}</strong> picked up coal and hurled it extra hard`);
  updateChaos(7);
  playTone(72, .14);
}

function startJerkEncounters() {
  const availableJerks = monsters.filter(monster =>
    monster.type === 'jerk' &&
    monster !== playerMonster &&
    monster.state === 'wandering' &&
    monster.socialCooldown <= 0
  );
  const handled = new Set();

  for (const leader of availableJerks) {
    if (handled.has(leader)) continue;

    const pack = availableJerks.filter(monster =>
      !handled.has(monster) &&
      monster.root.position.distanceTo(leader.root.position) < 3.1
    );
    if (pack.length < 2) continue;
    pack.forEach(monster => handled.add(monster));

    const center = pack.reduce((point, monster) => {
      point.add(monster.root.position);
      return point;
    }, new THREE.Vector3()).multiplyScalar(1 / pack.length);
    const victim = monsters
      .filter(monster => monster.type !== 'jerk' && monster !== playerMonster && !monster.removed)
      .sort((a, b) =>
        a.root.position.distanceTo(center) -
        b.root.position.distanceTo(center)
      )
      .find(monster => monster.root.position.distanceTo(center) < 10);
    const willBrawl = !victim || Math.random() < 0.45;
    const duration = willBrawl ? 3.8 : 4.5;

    pack.forEach((monster, index) => {
      monster.socialCooldown = 8 + Math.random() * 5;
      monster.attackCooldown = 0.45 + Math.random() * 0.45;
      monster.jerkPack = pack;
      monster.state = willBrawl ? 'brawling' : 'bullying';
      monster.stateTimer = duration;
      monster.actionDuration = duration;
      monster.target = willBrawl
        ? pack[(index + 1) % pack.length]
        : victim;
    });

    if (willBrawl) {
      effects.spawnRing(leader.root.position, 0xf04c3e, 3.8, 0.5);
      pack.forEach(monster => say(monster, 'FIGHT ME!', 'bad', 1200));
      addEvent('👊', `<strong>${pack.length} jerks</strong> met and started a furious brawl`);
      updateChaos(10);
      playTone(88, .2);
    } else {
      victim.state = 'fleeing';
      victim.stateTimer = duration + 0.5;
      victim.target = pack[0];
      victim.bonked = 0.65;
      pack.forEach(monster => say(monster, 'GET ’EM!', 'bad', 1200));
      say(victim, 'NOT AGAIN!', '', 1500);
      addEvent('☠', `<strong>${pack.length} jerks</strong> ganged up on ${victim.name}`);
      updateChaos(8);
      playTone(105, .16);
    }
  }
}

function landJerkStrike(monster, victim, isBrawl) {
  const offset = victim.root.position.clone().sub(monster.root.position);
  if (offset.lengthSq() < .01) offset.set(Math.random() - 0.5, 0, Math.random() - 0.5);
  offset.normalize();
  victim.knockback.add(new THREE.Vector2(offset.x * (isBrawl ? 10 : 8), offset.z * (isBrawl ? 10 : 8)));
  victim.bonked = Math.max(victim.bonked, 0.85);
  effects.spawnBurst(
    victim.root.position,
    isBrawl ? 9 : 6,
    isBrawl ? 0xf04c3e : 0xffe49e,
    { shape: 'spark', speed: isBrawl ? 4.2 : 3.1, upward: 2.6, life: 0.38, scale: 0.9 }
  );
  monster.attackCooldown = 0.48 + Math.random() * 0.42;
  if (Math.random() < 0.35) {
    say(monster, isBrawl ? 'WHAM!' : 'HA HA!', 'bad', 700);
    say(victim, isBrawl ? 'ARGH!' : 'HEY!', '', 750);
  }
}

function doRandomMischief() {
  const candidates = monsters.filter(m =>
    m !== playerMonster &&
    m.state === 'wandering'
  );
  if (!candidates.length) return;
  const actor = candidates[Math.floor(Math.random() * candidates.length)];
  const victim = monsters.filter(m => m !== actor).sort((a,b) => a.root.position.distanceTo(actor.root.position) - b.root.position.distanceTo(actor.root.position))[0];
  if (actor.equipment === 'snow_blaster' && victim && victim.root.position.distanceTo(actor.root.position) < 11 && Math.random() < 0.55) {
    const dx = victim.root.position.x - actor.root.position.x;
    const dz = victim.root.position.z - actor.root.position.z;
    const angle = Math.atan2(dx, dz);
    actor.direction = angle;
    fireSnowballVolley(actor, angle, false);
    say(actor, 'PEW PEW!', 'positive', 1100);
    addEvent('❄️', `<strong>${actor.name}</strong> blasted ${victim.name} with snowballs`);
    updateChaos(4);
    playTone(300, .09);
    return;
  }
  if (actor.equipment === 'candy_cane' && victim && victim.root.position.distanceTo(actor.root.position) < 5 && Math.random() < 0.4) {
    const toward = new THREE.Vector2(
      victim.root.position.x - actor.root.position.x,
      victim.root.position.z - actor.root.position.z
    );
    actor.direction = Math.atan2(toward.x, toward.y);
    actor.root.rotation.y = actor.direction;
    victim.knockback.copy(toward.normalize().multiplyScalar(16));
    victim.bonked = 1;
    victim.state = 'hit';
    victim.stateTimer = 1.8;
    triggerMonsterAction(actor, 'punching', 0.42, effects);
    effects.spawnBurst(victim.root.position, 9, 0xff4b4b, {
      shape: 'spark', speed: 3.8, upward: 2.7, life: 0.45
    });
    say(actor, 'BONK!', 'positive', 1000);
    say(victim, 'OOF!', '', 1200);
    addEvent('🍬', `<strong>${actor.name}</strong> walloped ${victim.name} with a Candy Cane Club`);
    updateChaos(7);
    playTone(95, .14);
    return;
  }
  if (actor.equipment === 'ice_skates' && Math.random() < 0.35) {
    actor.state = 'skating';
    actor.stateTimer = 1.1;
    actor.actionDuration = 1.1;
    actor.direction += (Math.random() - 0.5) * 1.8;
    effects.spawnRing(actor.root.position, 0x74e7ff, 2.1, 0.35);
    say(actor, 'ZOOM!', 'positive', 1000);
    addEvent('⛸️', `<strong>${actor.name}</strong> used Turbo Ice Skates`);
    updateChaos(3);
    playTone(650, .09);
    return;
  }
  const roll = Math.random();
  if (roll < .43 && victim) {
    actor.state = 'chasing';
    actor.target = victim;
    actor.stateTimer = 2.6;
    victim.state = 'fleeing';
    victim.target = actor;
    victim.stateTimer = 2.1;
    say(actor, 'HEH HEH!', 'positive');
    say(victim, naughtyWords[Math.floor(Math.random() * naughtyWords.length)]);
    addEvent('⚡', `<strong>${actor.name}</strong> started trouble with ${victim.name}`);
    updateChaos(5);
    playTone(150, .08);
  } else if (roll < .76) {
    actor.state = 'celebrating';
    actor.stateTimer = 2;
    actor.actionDuration = 2;
    say(actor, 'HA HA!', 'positive');
    const act = actionNames[actor.type][Math.floor(Math.random() * actionNames[actor.type].length)];
    addEvent('♠', `<strong>${actor.name}</strong> ${act}`);
    updateChaos(3);
  } else {
    triggerMonsterAction(actor, 'pranking', 2.5, effects);
    say(actor, '?!', 'good');
    addEvent('✦', `<strong>${actor.name}</strong> replaced tinsel with ribbon`);
    updateChaos(2);
  }
}

function makePresent() {
  if (Math.random() > .35) {
    return normalizedModel(loadedModels.present, .8);
  }
  const group = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(.65,.65,.65), redMat);
  box.castShadow = true;
  group.add(box);
  const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(.7,.15,.7), goldMat);
  const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(.15,.7,.7), goldMat);
  group.add(ribbonA, ribbonB);
  return group;
}

function makeSnowball() {
  const ball = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.34, 2), whiteMat);
  core.castShadow = true;
  ball.add(core);
  return ball;
}

function makeCoal() {
  const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(.46, 0), makeMat(0x202829, .65));
  coal.castShadow = true;
  coal.rotation.set(.3,.2,.4);
  return coal;
}

function makeAxe() {
  const axe = normalizedModel(loadedModels.axe, 1.35);
  axe.rotation.z = -.18;
  return axe;
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const pickupPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.8);
const pickupPoint = new THREE.Vector3();
let pointerDown = null;
let wasDragging = false;

controls.addEventListener('start', () => {
  wasDragging = true;
});

canvas.addEventListener('pointerdown', event => {
  pointerDown = { x: event.clientX, y: event.clientY };
  wasDragging = false;
  if (pickupMode && event.button === 0) {
    const pickupHit = findPickupHit(event);
    if (pickupHit) {
      heldDrop = pickupHit;
      heldDrop.directHit = null;
      heldDrop.snatched = false;
      heldDrop.landed = false;
      heldDrop.velocity = 0;
      heldDrop.age = 0;
      heldDrop.item.position.y = 1.8;
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      showToast(`PICKED UP ${heldDrop.type === 'coal' ? 'COAL' : heldDrop.type.toUpperCase()} — DRAG TO PLAY`);
    }
  }
});

canvas.addEventListener('pointermove', event => {
  document.querySelector('#drop-hint').style.display = 'block';
  document.querySelector('#drop-hint').style.left = `${event.clientX}px`;
  document.querySelector('#drop-hint').style.top = `${event.clientY}px`;
  if (pointerDown && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) wasDragging = true;
  if (pickupMode && heldDrop) {
    pointer.x = event.clientX / window.innerWidth * 2 - 1;
    pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.ray.intersectPlane(pickupPlane, pickupPoint)) {
      heldDrop.item.position.set(
        THREE.MathUtils.clamp(pickupPoint.x, -22, 22),
        1.8,
        THREE.MathUtils.clamp(pickupPoint.z, -18, 18)
      );
      heldDrop.target.copy(heldDrop.item.position).setY(0);
    }
  }
});

canvas.addEventListener('pointerleave', () => {
  document.querySelector('#drop-hint').style.display = 'none';
});

canvas.addEventListener('pointerup', event => {
  if (pickupMode && heldDrop) {
    heldDrop.landed = false;
    heldDrop.velocity = 0;
    heldDrop.target.copy(heldDrop.item.position).setY(0);
    heldDrop = null;
    wasDragging = false;
    pointerDown = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    showToast('OBJECT DROPPED — PICK IT UP AGAIN ANYTIME');
    playTone(260, .08);
    return;
  }
  if (pickupMode) {
    pointerDown = null;
    return;
  }
  if (event.button !== 0 || wasDragging || pointerDown && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) return;
  pointer.x = event.clientX / window.innerWidth * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const monsterHits = raycaster.intersectObjects(monsters.map(m => m.model), true);
  if (trashMode) {
    if (monsterHits.length && monsterHits[0].distance < 70) {
      throwMonsterOffMap(monsterHits[0].object.userData.monster);
    }
    return;
  }
  if (playerMonster) {
    if (monsterHits.length && monsterHits[0].distance < 70) {
      const clickedMonster = monsterHits[0].object.userData.monster;
      if (clickedMonster && clickedMonster !== playerMonster) {
        impersonateMonster(clickedMonster);
      }
    }
    return;
  }
  const hit = raycaster.intersectObject(ground)[0];
  if (monsterHits.length && monsterHits[0].distance < 70) {
    const monster = monsterHits[0].object.userData.monster;
    dropItem(monsterHits[0].point, monster);
  } else if (hit) {
    dropItem(hit.point);
  }
});

function findPickupHit(event) {
  pointer.x = event.clientX / window.innerWidth * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const candidates = activeDrops
    .filter(drop => drop.landed && !drop.consumed && drop.type !== 'surprise' && !drop.grabbedByHand)
    .map(drop => drop.item);
  const hits = raycaster.intersectObjects(candidates, true);
  if (!hits.length) return null;
  let object = hits[0].object;
  while (object && !object.userData.pickupDrop) object = object.parent;
  return object?.userData.pickupDrop || null;
}

function setTrashMode(enabled) {
  trashMode = enabled;
  if (trashMode && pickupMode) setPickupMode(false);
  if (trashMode && playerMonster) stopImpersonating();
  document.body.classList.toggle('trashing', trashMode);
  const button = document.querySelector('#trash-toggle');
  button.classList.toggle('active', trashMode);
  button.setAttribute('aria-pressed', String(trashMode));
  const hint = document.querySelector('#drop-hint');
  hint.textContent = trashMode ? 'YEET THIS MONSTER!' : 'DROP A PRESENT!';
  showToast(trashMode ? 'TRASH MODE — CLICK A MONSTER' : 'TRASH MODE OFF');
}

function setPickupMode(enabled) {
  pickupMode = enabled;
  if (pickupMode) {
    if (trashMode) setTrashMode(false);
    if (backgroundMode) setBackgroundMode(false);
    if (handAutoEnabled) setHandAutoMode(false);
    if (playerMonster) stopImpersonating();
    for (const drop of activeDrops) {
      if (drop.type !== 'surprise') drop.age = 0;
    }
  } else if (heldDrop) {
    heldDrop.landed = false;
    heldDrop.velocity = 0;
    heldDrop = null;
  }
  controls.enabled = !pickupMode;
  document.body.classList.toggle('picking-up', pickupMode);
  const button = document.querySelector('#pickup-toggle');
  button.classList.toggle('active', pickupMode);
  button.setAttribute('aria-pressed', String(pickupMode));
  const hint = document.querySelector('#drop-hint');
  hint.textContent = pickupMode ? 'CLICK AN OBJECT TO PICK IT UP!' : 'DROP A PRESENT!';
  showToast(pickupMode
    ? 'PICK UP MODE — DRAG LANDED OBJECTS TO PLAY (SURPRISES STILL POP!)'
    : 'PICK UP MODE OFF');
}

function throwMonsterOffMap(monster, icon = '⌫', byHand = false) {
  const index = monsters.indexOf(monster);
  if (index === -1 || monster.removed) return;

  monster.removed = true;
  for (const other of monsters) {
    if (other.target === monster) other.target = null;
  }
  if (monster === playerMonster) stopImpersonating(true);
  monsters.splice(index, 1);

  clearTimeout(monster.bubbleTimeout);
  const bubble = bubbles.get(monster);
  if (bubble) {
    bubble.remove();
    bubbles.delete(monster);
  }

  const outward = new THREE.Vector2(monster.root.position.x, monster.root.position.z);
  if (outward.lengthSq() < 0.01) {
    outward.set(Math.random() - 0.5, Math.random() - 0.5);
  }
  outward.normalize();
  const launchSpeed = 28;
  thrownMonsters.push({
    monster,
    velocity: new THREE.Vector3(outward.x * launchSpeed, 10.5, outward.y * launchSpeed),
    spin: new THREE.Vector3(
      (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 4),
      (Math.random() - 0.5) * 12,
      (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 5)
    ),
    age: 0
  });

  say(monster, 'NOOOO!', '', 800);
  effects.spawnBurst(monster.root.position, 12, 0xf0f4e7, {
    shape: 'snow', speed: 4.2, upward: 3.2, life: 0.7, scale: 1.1
  });
  addEvent(
    icon,
    byHand
      ? `<strong>The hand</strong> grabbed ${monster.name} and yeeted them off the map!`
      : `<strong>${monster.name}</strong> was yeeted off the map!`,
    `${monster.name.toUpperCase()} YEETED!`
  );
  updateChaos(8);
  document.querySelector('#monster-count').textContent = monsters.length;
  playTone(150, .12);
  setTimeout(() => playTone(70, .18), 80);
}

function updateThrownMonsters(dt) {
  for (let i = thrownMonsters.length - 1; i >= 0; i--) {
    const thrown = thrownMonsters[i];
    const { monster } = thrown;
    thrown.age += dt;
    thrown.velocity.y -= 19 * dt;
    monster.root.position.addScaledVector(thrown.velocity, dt);
    monster.root.rotation.x += thrown.spin.x * dt;
    monster.root.rotation.y += thrown.spin.y * dt;
    monster.root.rotation.z += thrown.spin.z * dt;
    monster.pose.scale.multiplyScalar(Math.max(0.985, 1 - dt * 0.2));

    if (thrown.age > 1.8 || monster.root.position.y < -8 || Math.hypot(monster.root.position.x, monster.root.position.z) > 48) {
      scene.remove(monster.root);
      thrownMonsters.splice(i, 1);
    }
  }
}

function dropItem(point, directHit, typeOverride = null, monsterTypeOverride = null) {
  let item;
  const dropType = typeOverride || selectedDrop;
  let monsterType = null;
  if (dropType === 'snowball') item = makeSnowball();
  else if (dropType === 'coal') item = makeCoal();
  else if (dropType === 'axe') item = makeAxe();
  else if (dropType === 'monster') {
    monsterType = monsterTypeOverride || selectedMonsterType;
    item = makeMonsterDrop(monsterType);
  }
  else item = makePresent();
  const target = point.clone();
  target.x = THREE.MathUtils.clamp(target.x, -22, 22);
  target.z = THREE.MathUtils.clamp(target.z, -18, 18);
  target.y = 0;
  item.position.set(target.x + (Math.random() - .5), 15, target.z);
  item.rotation.y = Math.random() * Math.PI;
  scene.add(item);
  const drop = {
    item,
    type: dropType,
    monsterType,
    target,
    velocity: 0,
    landed: false,
    age: 0,
    directHit,
    sprung: false,
    springTime: 0,
    jumpOrigin: null,
    jumpTarget: null,
    bubbleActor: null
  };
  item.userData.pickupDrop = drop;
  activeDrops.push(drop);
  if (dropType === 'present') {
    giftsLeft = Math.min(99, giftsLeft + 1);
    document.querySelector('#gift-count').textContent = giftsLeft;
  }
  showToast(`${dropType === 'coal' ? 'COAL' : dropType.toUpperCase()} INCOMING!`);
  playTone(dropType === 'coal' ? 90 : dropType === 'axe' ? 125 : dropType === 'monster' ? 310 : 260, .12);
}

function randomMapPoint() {
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(Math.random()) * 14.5;
  return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
}

function backgroundMonsterCount() {
  const livingMonsters = monsters.filter(monster => !monster.removed).length;
  const incomingMonsters = activeDrops.filter(drop =>
    drop.type === 'monster' && !drop.landed && !drop.consumed
  ).length;
  return livingMonsters + incomingMonsters;
}

function runBackgroundAction(rewardWave = false) {
  const rewardTypes = ['present', 'present', 'surprise'];
  const actionTypes = ['present', 'present', 'surprise', 'snowball', 'coal', 'axe', 'monster', 'mischief', 'mischief', 'trash'];
  let action = rewardWave
    ? rewardTypes[Math.floor(Math.random() * rewardTypes.length)]
    : actionTypes[Math.floor(Math.random() * actionTypes.length)];

  if (action === 'monster' && backgroundMonsterCount() >= MAX_BACKGROUND_MONSTER_COUNT) {
    action = 'present';
  }
  if (action === 'mischief') {
    doRandomMischief();
    return;
  }
  if (action === 'trash') {
    const candidates = monsters.filter(monster => !monster.removed && monster !== playerMonster);
    if (candidates.length > 3) {
      throwMonsterOffMap(candidates[Math.floor(Math.random() * candidates.length)], '◉');
    } else if (backgroundMonsterCount() < MAX_BACKGROUND_MONSTER_COUNT) {
      dropItem(randomMapPoint(), null, 'monster', personalities[Math.floor(Math.random() * personalities.length)]);
    } else {
      doRandomMischief();
    }
    return;
  }

  const targetMonster = monsters.length && Math.random() < 0.7
    ? monsters[Math.floor(Math.random() * monsters.length)]
    : null;
  const point = targetMonster ? targetMonster.root.position.clone() : randomMapPoint();
  dropItem(
    point,
    targetMonster,
    action,
    action === 'monster' ? personalities[Math.floor(Math.random() * personalities.length)] : null
  );
}

function backgroundCrescendoLevel(elapsed) {
  const age = elapsed - backgroundStartedAt;
  const cycleAge = age % 48;
  if (cycleAge >= 40) return 1;
  return Math.min(5, 1 + Math.floor(cycleAge / 8));
}

function updateBackgroundMode(elapsed) {
  if (!backgroundMode || document.hidden || elapsed < backgroundNextPulseAt) return;

  const level = backgroundCrescendoLevel(elapsed);
  const rewardWave = Math.random() < 0.18;
  const actionCount = rewardWave
    ? 2 + Math.floor(Math.random() * level)
    : 1 + Math.floor(Math.random() * (level + 1));
  backgroundPulseCount++;

  for (let i = 0; i < actionCount; i++) {
    runBackgroundAction(rewardWave);
  }

  if (rewardWave) {
    addEvent('✦', `<strong>Surprise reward wave!</strong> ${actionCount} festive drops are incoming`, 'BONUS WAVE!');
    playTone(660, .08);
    setTimeout(() => playTone(880, .11), 90);
  } else if (level >= 3 && backgroundPulseCount % 3 === 0) {
    addEvent('◉', `<strong>Background crescendo ${level}/5:</strong> ${actionCount} random things just happened`);
  }

  const baseDelay = rewardWave ? 4.8 : 3.8;
  backgroundNextPulseAt = elapsed + baseDelay - level * 0.35 + Math.random() * (4.2 - level * 0.35);
}

function setBackgroundMode(enabled) {
  backgroundMode = enabled;
  const button = document.querySelector('#background-toggle');
  const impersonateButton = document.querySelector('#impersonate-toggle');
  document.body.classList.toggle('background-mode', enabled);
  button.classList.toggle('active', enabled);
  button.setAttribute('aria-pressed', String(enabled));
  button.setAttribute('aria-label', enabled ? 'Turn off background mode' : 'Turn on background mode');
  impersonateButton.disabled = enabled;
  controls.autoRotate = enabled;
  controls.autoRotateSpeed = 0.32;

  if (enabled) {
    if (pickupMode) setPickupMode(false);
    if (playerMonster) stopImpersonating();
    if (trashMode) setTrashMode(false);
    backgroundStartedAt = clock.elapsedTime;
    backgroundNextPulseAt = clock.elapsedTime + 0.75;
    backgroundPulseCount = 0;
    showToast('BACKGROUND MODE — THE NORTH POLE PLAYS ITSELF');
    addEvent('◉', '<strong>Background mode</strong> started. Chaos is slowly building…');
  } else {
    showToast('BACKGROUND MODE OFF');
    addEvent('◉', '<strong>Background mode</strong> stopped. You have the controls again.');
  }
}

function springSurprise(drop, victim) {
  if (drop.sprung) return;
  drop.sprung = true;
  drop.age = 0;
  drop.springTime = 0;

  const origin = drop.item.position.clone();
  origin.y = 0;
  scene.remove(drop.item);

  const surpriseRoot = new THREE.Group();
  const surpriseModel = normalizedModel(loadedModels.surprise, 1.55);
  surpriseModel.rotation.y = Math.PI;
  surpriseRoot.add(surpriseModel);
  surpriseRoot.position.copy(origin);
  surpriseRoot.scale.setScalar(.2);

  const targetPos = victim ? victim.root.position.clone() : origin.clone().add(new THREE.Vector3(0, 0, 1));
  const toVictim = new THREE.Vector3(targetPos.x - origin.x, 0, targetPos.z - origin.z);
  const dist = toVictim.length();
  const angle = dist > .01 ? Math.atan2(toVictim.x, toVictim.z) : Math.random() * Math.PI * 2;
  surpriseRoot.rotation.y = angle;

  const lungeDist = Math.min(1.8, Math.max(.4, dist - .9));
  const jumpTarget = origin.clone().add(new THREE.Vector3(Math.sin(angle) * lungeDist, 0, Math.cos(angle) * lungeDist));

  scene.add(surpriseRoot);
  drop.item = surpriseRoot;
  drop.jumpOrigin = origin;
  drop.jumpTarget = jumpTarget;
  drop.bubbleActor = { root: surpriseRoot, baseHeight: 1.55 };

  const surpriseLines = ['BOO!', 'SURPRISE!', 'GOTCHA!'];
  say(drop.bubbleActor, surpriseLines[Math.floor(Math.random() * surpriseLines.length)], 'positive', 1600);

  let spookedCount = 0;
  for (const m of monsters) {
    const d = m.root.position.distanceTo(origin);
    if (m === victim || d < 4.2) {
      m.bonked = 1;
      m.state = 'fleeing';
      m.target = drop.bubbleActor;
      m.stateTimer = 2.4;
      if (m === victim) {
        say(m, Math.random() < .5 ? 'EEK!' : naughtyWords[Math.floor(Math.random() * naughtyWords.length)], '', 1500);
        effects.spawnBurst(m.root.position, 5, 0xf0f4e7, { shape: 'snow', speed: 2.2, upward: 2.0 });
      } else {
        say(m, Math.random() < .5 ? 'WHOA!' : 'RUN!', '', 1200);
      }
      spookedCount++;
    }
  }

  if (victim) {
    addEvent('★', `<strong>Surprise!</strong> jumped out at ${victim.name}`, 'SURPRISE!');
  } else if (spookedCount > 0) {
    addEvent('★', `<strong>Surprise!</strong> spooked ${spookedCount} monsters`, 'SURPRISE!');
  } else {
    addEvent('★', 'A <strong>surprise</strong> popped out of its box!', 'SURPRISE!');
  }

  updateChaos(10);
  playTone(580, .12);
  setTimeout(() => playTone(760, .14), 70);
}

function landDrop(drop) {
  drop.landed = true;
  drop.velocity = 0;
  if (drop.type === 'monster') {
    const spawnPos = drop.item.position.clone();
    scene.remove(drop.item);
    drop.consumed = true;
    const newMonster = createMonster(monsters.length, spawnPos, drop.monsterType);
    newMonster.bonked = 0.8;
    newMonster.landingTimer = 0.22;
    newMonster.state = 'celebrating';
    newMonster.stateTimer = 1.6;
    newMonster.actionDuration = 1.6;
    effects.spawnBurst(spawnPos, 7, 0xf0f4e7, { shape: 'snow', speed: 2.6, upward: 2.1, life: 0.45 });
    const arrivals = ['SURPRISE!', 'HELLO!', 'MY TURN!', 'WEE!'];
    say(newMonster, arrivals[Math.floor(Math.random() * arrivals.length)], 'positive', 1500);
    addEvent('☃', `<strong>${newMonster.name}</strong> dropped into the snow!`, `${newMonster.name.toUpperCase()} ARRIVED!`);
    document.querySelector('#monster-count').textContent = monsters.length;
    updateChaos(6);
    playTone(420, .14);
    return;
  }
  if (drop.type === 'axe') {
    const impact = drop.item.position.clone();
    impact.y = 0;
    const directVictim = drop.directHit;
    const victims = monsters.filter(monster => {
      const distance = Math.hypot(
        monster.root.position.x - impact.x,
        monster.root.position.z - impact.z
      );
      return monster === directVictim || distance < 4.5;
    });

    effects.spawnRing(impact, 0xf04c3e, 5.2, .62);
    effects.spawnRing(impact, 0xffcf70, 3.5, .48);
    effects.spawnBurst(
      new THREE.Vector3(impact.x, .28, impact.z),
      18,
      0xffe49e,
      { shape: 'spark', speed: 5.4, upward: 3.4, gravity: 10, life: .72, scale: 1.15, spread: .45 }
    );

    for (const victim of victims) {
      const away = new THREE.Vector2(
        victim.root.position.x - impact.x,
        victim.root.position.z - impact.z
      );
      if (away.lengthSq() < .01) away.set(Math.random() - .5, Math.random() - .5);
      away.normalize();
      const directBoost = victim === directVictim ? 1.45 : 1;
      victim.knockback.set(away.x * 17 * directBoost, away.y * 17 * directBoost);
      victim.bonked = 1;
      victim.state = 'hit';
      victim.stateTimer = 2.4;
      victim.direction = Math.atan2(away.x, away.y) + Math.PI;
      say(victim, victim === directVictim ? 'CHOPPED!' : 'WHOA!', '', 1400);
    }

    drop.item.position.y = .04;
    drop.item.rotation.set(0, drop.item.rotation.y, -.12);
    drop.age = 0;
    addEvent(
      '🪓',
      victims.length
        ? `<strong>The axe cleaved the snow!</strong> ${victims.length} monster${victims.length === 1 ? '' : 's'} went flying`
        : '<strong>The axe</strong> carved a scar through the snow!'
    );
    updateChaos(victims.length ? Math.min(18, 10 + victims.length * 2) : 7);
    playTone(72, .22);
    setTimeout(() => playTone(170, .1), 45);
    return;
  }
  if (drop.type === 'coal') {
    const nearbyJerk = monsters
      .filter(monster => monster.type === 'jerk')
      .sort((a, b) =>
        a.root.position.distanceTo(drop.item.position) -
        b.root.position.distanceTo(drop.item.position))[0];
    if (nearbyJerk && nearbyJerk.root.position.distanceTo(drop.item.position) <= 4.5) {
      drop.directHit = null;
      drop.age = 0;
      say(nearbyJerk, 'MINE!', 'bad', 1000);
      addEvent('◆', `<strong>${nearbyJerk.name}</strong> spotted a lump of coal`);
      return;
    }
  }
  const target = drop.directHit || monsters.filter(m => m.state !== 'fleeing').sort((a, b) =>
    a.root.position.distanceTo(drop.target) - b.root.position.distanceTo(drop.target))[0];
  if (drop.type === 'surprise') {
    if (target && target.root.position.distanceTo(drop.target) <= 3.6) {
      springSurprise(drop, target);
    } else {
      addEvent('▣', 'A suspicious <strong>present</strong> landed in the snow');
    }
    drop.age = 0;
    return;
  }
  if (!target || target.root.position.distanceTo(drop.target) > 3.6) {
    addEvent(drop.type === 'present' ? '▣' : drop.type === 'snowball' ? '●' : '◆', `A <strong>${drop.type === 'coal' ? 'lump of coal' : drop.type}</strong> landed in the snow`);
    return;
  }
  target.bonked = 1;
  if (drop.type === 'present') {
    if (!pickupMode) {
      drop.snatched = true;
      drop.consumed = true;
      scene.remove(drop.item);
    }
    givePresentEquipment(target);
    if (giftsLeft > 0) giftsLeft--;
    updateChaos(8);
  } else {
    target.state = 'hit';
    target.stateTimer = 2.1;
    effects.spawnBurst(target.root.position, 6, drop.type === 'coal' ? 0x333b3d : 0xf0f4e7, {
      shape: 'snow', speed: 2.4, upward: 2.2
    });
    say(target, drop.type === 'coal' ? 'NO FAIR!' : naughtyWords[Math.floor(Math.random() * naughtyWords.length)], '');
    addEvent(drop.type === 'coal' ? '◆' : '●', `<strong>${target.name}</strong> got bonked by ${drop.type === 'coal' ? 'coal' : 'a snowball'}`);
    updateChaos(drop.type === 'coal' ? 7 : 5);
  }
  document.querySelector('#gift-count').textContent = giftsLeft;
  playTone(drop.type === 'present' ? 520 : 110, .16);
  drop.age = 0;
}

document.querySelectorAll('.drop-option[data-drop]').forEach(button => {
  button.addEventListener('click', () => {
    selectedDrop = button.dataset.drop;
    document.querySelectorAll('.drop-option[data-drop]').forEach(option => {
      option.classList.toggle('active', option === button);
      option.setAttribute('aria-pressed', option === button ? 'true' : 'false');
    });
    const dropLabel = selectedDrop === 'coal' ? 'COAL' : `A${selectedDrop === 'axe' ? 'N' : ''} ${selectedDrop.toUpperCase()}`;
    document.querySelector('#drop-hint').textContent = selectedDrop === 'monster'
      ? `DROP ${monsterTypeLabels[selectedMonsterType]}!`
      : `DROP ${dropLabel}!`;
    playTone(330, .06);
    if (selectedDrop === 'monster') setMonsterPickerOpen(true);
    else setMonsterPickerOpen(false);
  });
});

function setMonsterPickerOpen(open) {
  const picker = document.querySelector('#monster-picker');
  const trigger = document.querySelector('[data-drop="monster"]');
  picker.classList.toggle('open', open);
  picker.setAttribute('aria-hidden', String(!open));
  trigger.setAttribute('aria-expanded', String(open));
  if (open) {
    document.querySelector(`.monster-choice[data-monster="${selectedMonsterType}"]`)?.focus();
  }
}

document.querySelectorAll('.monster-choice').forEach(button => {
  button.addEventListener('click', () => {
    selectedMonsterType = button.dataset.monster;
    document.querySelectorAll('.monster-choice').forEach(choice => {
      const active = choice === button;
      choice.classList.toggle('active', active);
      choice.setAttribute('aria-pressed', String(active));
    });
    const label = monsterTypeLabels[selectedMonsterType];
    document.querySelector('#selected-monster-label').textContent = label.toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
    document.querySelector('#drop-hint').textContent = `DROP ${label}!`;
    setMonsterPickerOpen(false);
    showToast(`${label} SELECTED — CLICK THE SNOW`);
    playTone(410, .07);
  });
});

document.querySelector('#monster-picker-close').addEventListener('click', () => {
  setMonsterPickerOpen(false);
});

document.querySelector('#clear-events').addEventListener('click', () => {
  document.querySelector('#event-log').innerHTML = '';
});

document.querySelector('#trash-toggle').addEventListener('click', () => {
  setTrashMode(!trashMode);
});
document.querySelector('#pickup-toggle').addEventListener('click', () => {
  setPickupMode(!pickupMode);
});
document.querySelector('#hand-button').addEventListener('click', () => {
  setHandAutoMode(!handAutoEnabled);
});
document.querySelector('#background-toggle').addEventListener('click', () => {
  setBackgroundMode(!backgroundMode);
});

function impersonateMonster(monster) {
  if (!monster) return;
  if (trashMode) setTrashMode(false);
  if (pickupMode) setPickupMode(false);
  playerMonster = monster;
  playerVelocityY = 0;
  returningCamera = false;
  monster.target = null;
  triggerMonsterAction(monster, 'possessed', 0.5, effects);
  document.body.classList.add('impersonating');
  const toggleBtn = document.querySelector('#impersonate-toggle');
  toggleBtn.classList.add('active');
  toggleBtn.setAttribute('aria-pressed', 'true');
  toggleBtn.textContent = 'EXIT MONSTER';
  document.querySelector('#impersonate-name').textContent = monster.name;
  document.querySelector('#impersonate-type').textContent = monsterTypeLabels[monster.type] || 'MONSTER';
  updateImpersonateGearBadge(monster);
  document.querySelector('#monster-hud').setAttribute('aria-hidden', 'false');
  playerRing.visible = true;
  playerRing.position.set(monster.root.position.x, 0.035, monster.root.position.z);
  controls.minDistance = 6;
  say(monster, 'MY TURN!', 'positive', 1400);
  addEvent('🎭', `You are now impersonating <strong>${monster.name}</strong>`, `YOU ARE ${monster.name.toUpperCase()}`);
  playTone(440, .1);
}

function stopImpersonating(preservePosition = false) {
  if (!playerMonster) return;
  if (preservePosition !== true) {
    playerMonster.root.position.y = 0;
    playerMonster.pose.position.set(0, 0, 0);
    playerMonster.pose.rotation.set(0, 0, 0);
    playerMonster.pose.scale.set(1, 1, 1);
  }
  playerMonster = null;
  playerVelocityY = 0;
  returningCamera = true;
  keys.clear();
  playerRing.visible = false;
  controls.minDistance = 15;
  document.body.classList.remove('impersonating');
  const toggleBtn = document.querySelector('#impersonate-toggle');
  toggleBtn.classList.remove('active');
  toggleBtn.setAttribute('aria-pressed', 'false');
  toggleBtn.textContent = 'BE A MONSTER';
  updateImpersonateGearBadge(null);
  document.querySelector('#monster-hud').setAttribute('aria-hidden', 'true');
  showToast('BACK TO SKY VIEW');
  playTone(280, .09);
}

function cycleImpersonatedMonster() {
  if (!monsters.length) return;
  if (!playerMonster) {
    impersonateMonster(monsters[0]);
    return;
  }
  const idx = monsters.indexOf(playerMonster);
  const next = monsters[(idx + 1) % monsters.length];
  impersonateMonster(next);
}

function performPlayerAction(action) {
  if (!playerMonster) return;
  if (action === 'use') {
    if (!playerMonster.equipment) {
      say(playerMonster, 'NO GEAR!', '', 1100);
      showToast('PICK UP A PRESENT TO GET EQUIPMENT');
      return;
    }
    if (playerMonster.equipment === 'ice_skates') {
      if (playerCooldown > 0) return;
      playerCooldown = 0.7;
      const angle = playerMonster.root.rotation.y;
      playerMonster.knockback.set(Math.sin(angle) * 15, Math.cos(angle) * 15);
      triggerMonsterAction(playerMonster, 'skating', 0.55, effects);
      effects.spawnRing(playerMonster.root.position, 0x74e7ff, 2.8, 0.45);
      say(playerMonster, 'ZOOM!', 'positive', 900);
      addEvent('⛸️', `<strong>${playerMonster.name} (You)</strong> dashed on Turbo Ice Skates`);
      updateChaos(4);
      playTone(650, .12);
      return;
    }
    action = playerMonster.equipment === 'snow_blaster' ? 'snowball' : 'punch';
  }
  if (action === 'jump') {
    if (playerMonster.root.position.y <= 0.03) {
      playerVelocityY = playerMonster.equipment === 'ice_skates' ? 8.2 : 6.8;
      effects.spawnBurst(playerMonster.root.position, 4, playerMonster.equipment === 'ice_skates' ? 0x74e7ff : 0xf0f4e7, {
        shape: 'snow', speed: 1.6, upward: 1.4, life: 0.35, scale: 0.75
      });
      playTone(340, .09);
    }
    return;
  }
  if (playerCooldown > 0) return;
  playerCooldown = 0.35;

  if (action === 'prank') {
    triggerMonsterAction(playerMonster, 'pranking', 0.85, effects);
    const pos = playerMonster.root.position;
    const victim = monsters
      .filter(m => m !== playerMonster)
      .sort((a, b) => a.root.position.distanceTo(pos) - b.root.position.distanceTo(pos))[0];
    if (victim && victim.root.position.distanceTo(pos) < 3.4) {
      victim.bonked = 1;
      victim.state = 'fleeing';
      victim.target = playerMonster;
      victim.stateTimer = 2.4;
      say(playerMonster, 'HEH HEH!', 'positive', 1300);
      say(victim, naughtyWords[Math.floor(Math.random() * naughtyWords.length)], '', 1500);
      addEvent('⚡', `<strong>${playerMonster.name} (You)</strong> pranked ${victim.name}`);
      updateChaos(6);
      playTone(520, .11);
    } else {
      say(playerMonster, 'HEH HEH!', 'positive', 1100);
      addEvent('✦', `<strong>${playerMonster.name} (You)</strong> caused some mischief`);
      updateChaos(2);
      playTone(360, .08);
    }
  } else if (action === 'snowball') {
    const angle = playerMonster.root.rotation.y;
    fireSnowballVolley(playerMonster, angle, playerMonster.equipment === 'snow_blaster');
    say(playerMonster, playerMonster.equipment === 'snow_blaster' ? 'BLIZZARD!' : 'EAT SNOW!', 'positive', 900);
    playTone(300, .09);
  } else if (action === 'punch') {
    triggerMonsterAction(playerMonster, 'punching', 0.38, effects);
    const angle = playerMonster.root.rotation.y;
    const fx = Math.sin(angle);
    const fz = Math.cos(angle);
    const pos = playerMonster.root.position;
    const hasClub = playerMonster.equipment === 'candy_cane';

    let victim = null;
    let bestDist = hasClub ? 3.1 : 2.6;
    for (const m of monsters) {
      if (m === playerMonster) continue;
      const dx = m.root.position.x - pos.x;
      const dz = m.root.position.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= bestDist) continue;
      const dot = dist > 0.01 ? (dx / dist) * fx + (dz / dist) * fz : 1;
      if (dist < 1.5 || dot > 0.15) {
        bestDist = dist;
        victim = m;
      }
    }

    if (victim) {
      const dx = victim.root.position.x - pos.x;
      const dz = victim.root.position.z - pos.z;
      const dist = Math.hypot(dx, dz);
      const kx = dist > 0.01 ? dx / dist : fx;
      const kz = dist > 0.01 ? dz / dist : fz;
      const knockStrength = hasClub ? 20 : 10;
      victim.knockback.set(kx * knockStrength, kz * knockStrength);
      victim.bonked = 1;
      victim.state = 'hit';
      victim.stateTimer = 2.0;
      effects.spawnBurst(
        new THREE.Vector3(victim.root.position.x, victim.baseHeight * 0.55, victim.root.position.z),
        hasClub ? 10 : 7, hasClub ? 0xff4b4b : 0xffe49e, { shape: 'spark', speed: hasClub ? 4.2 : 3.4, upward: 2.5, life: 0.45 }
      );
      const punchWords = hasClub ? ['BONK!', 'CRUSH!', 'MINTED!'] : ['POW!', 'BAM!', 'WHAM!', 'BONK!'];
      say(playerMonster, punchWords[Math.floor(Math.random() * punchWords.length)], 'positive', 1100);
      const hitLine = Math.random() < .45
        ? (Math.random() < .5 ? 'OUCH!' : 'OOF!')
        : naughtyWords[Math.floor(Math.random() * naughtyWords.length)];
      say(victim, hitLine, '', 1500);
      addEvent(hasClub ? '🍬' : '👊', `<strong>${playerMonster.name} (You)</strong> ${hasClub ? 'whacked' : 'punched'} ${victim.name}`);
      updateChaos(hasClub ? 10 : 7);
      playTone(95, .14);
      setTimeout(() => playTone(65, .12), 45);
    } else {
      say(playerMonster, 'HYAH!', 'positive', 800);
      playTone(180, .07);
    }
  } else if (action === 'taunt') {
    triggerMonsterAction(playerMonster, 'taunting', 0.75, effects);
    const line = naughtyWords[Math.floor(Math.random() * naughtyWords.length)];
    say(playerMonster, line, 'good', 1500);
    let spooked = 0;
    for (const m of monsters) {
      if (m !== playerMonster && m.root.position.distanceTo(playerMonster.root.position) < 4.5) {
        m.state = 'fleeing';
        m.target = playerMonster;
        m.stateTimer = 1.6;
        say(m, Math.random() < .5 ? '?!' : 'GRR!', '', 1100);
        spooked++;
      }
    }
    if (spooked > 0) {
      addEvent('!', `<strong>${playerMonster.name} (You)</strong> spooked ${spooked} monster${spooked > 1 ? 's' : ''}`);
      updateChaos(4);
    } else {
      updateChaos(1);
    }
    playTone(210, .14);
  }
}

document.querySelector('#impersonate-toggle').addEventListener('click', () => {
  if (playerMonster) stopImpersonating();
  else if (monsters.length) impersonateMonster(monsters[Math.floor(Math.random() * monsters.length)]);
});
document.querySelector('#switch-monster').addEventListener('click', cycleImpersonatedMonster);
document.querySelector('#exit-impersonate').addEventListener('click', stopImpersonating);
document.querySelectorAll('.monster-action').forEach(btn => {
  btn.addEventListener('click', () => performPlayerAction(btn.dataset.action));
});

const modal = document.querySelector('#help-modal');
const closeModal = () => {
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
};
document.querySelector('#help-button').addEventListener('click', () => {
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
});
document.querySelector('.modal-close').addEventListener('click', closeModal);
document.querySelector('.modal-go').addEventListener('click', closeModal);
modal.addEventListener('click', event => event.target === modal && closeModal());
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (modal.classList.contains('open')) closeModal();
    else if (document.querySelector('#monster-picker').classList.contains('open')) setMonsterPickerOpen(false);
    else if (playerMonster) stopImpersonating();
    return;
  }
  if (document.querySelector('#monster-picker').classList.contains('open')) return;
  if (event.code === 'KeyM') {
    if (backgroundMode) return;
    if (playerMonster) stopImpersonating();
    else if (monsters.length) impersonateMonster(monsters[Math.floor(Math.random() * monsters.length)]);
    return;
  }
  if (event.code === 'KeyB' && !modal.classList.contains('open')) {
    setBackgroundMode(!backgroundMode);
    return;
  }
  if (event.code === 'KeyT' && !modal.classList.contains('open')) {
    setTrashMode(!trashMode);
    return;
  }
  if (event.code === 'KeyP' && !modal.classList.contains('open')) {
    setPickupMode(!pickupMode);
    return;
  }
  if (event.code === 'KeyH' && !modal.classList.contains('open')) {
    setHandAutoMode(!handAutoEnabled);
    return;
  }
  if (playerMonster) {
    keys.add(event.code);
    if (event.code === 'Tab') {
      event.preventDefault();
      cycleImpersonatedMonster();
    } else if (event.code === 'Space') {
      event.preventDefault();
      performPlayerAction('jump');
    } else if (event.code === 'KeyQ') {
      performPlayerAction('prank');
    } else if (event.code === 'KeyE') {
      performPlayerAction('snowball');
    } else if (event.code === 'KeyR') {
      performPlayerAction('punch');
    } else if (event.code === 'KeyF') {
      performPlayerAction('taunt');
    } else if (event.code === 'KeyG') {
      performPlayerAction('use');
    }
    return;
  }
  if (event.key === '1') document.querySelector('[data-drop="present"]').click();
  if (event.key === '2') document.querySelector('[data-drop="surprise"]').click();
  if (event.key === '3') document.querySelector('[data-drop="snowball"]').click();
  if (event.key === '4') document.querySelector('[data-drop="coal"]').click();
  if (event.key === '5') document.querySelector('[data-drop="monster"]').click();
  if (event.key === '6') document.querySelector('[data-drop="axe"]').click();
});
window.addEventListener('keyup', event => {
  keys.delete(event.code);
});
window.addEventListener('blur', () => keys.clear());

function playTone(frequency, duration = .08) {
  if (!soundEnabled) return;
  audioContext ||= new AudioContext();
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = 'triangle';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(.05, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
  osc.connect(gain).connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + duration);
}

document.querySelector('#sound-toggle').addEventListener('click', event => {
  soundEnabled = !soundEnabled;
  event.currentTarget.classList.toggle('muted', !soundEnabled);
  event.currentTarget.textContent = soundEnabled ? '♫' : '♪';
  if (soundEnabled) {
    audioContext ||= new AudioContext();
    showToast('MONSTER SOUNDS ON');
    playTone(440, .2);
  } else showToast('SOUND MUTED');
});

function updatePlayerMonster(monster, time, dt) {
  const pos = monster.root.position;
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  if (forward.lengthSq() > 0.0001) forward.normalize();
  else forward.set(0, 0, -1);
  const right = new THREE.Vector3(-forward.z, 0, forward.x);

  let moveX = 0;
  let moveZ = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) { moveX += forward.x; moveZ += forward.z; }
  if (keys.has('KeyS') || keys.has('ArrowDown')) { moveX -= forward.x; moveZ -= forward.z; }
  if (keys.has('KeyD') || keys.has('ArrowRight')) { moveX += right.x; moveZ += right.z; }
  if (keys.has('KeyA') || keys.has('ArrowLeft')) { moveX -= right.x; moveZ -= right.z; }

  const inputLen = Math.hypot(moveX, moveZ);
  const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const skateBoost = monster.equipment === 'ice_skates' ? 1.45 : 1;
  const speed = inputLen > 0 ? (sprinting ? 4.4 : 2.75) * skateBoost : 0;

  if (inputLen > 0) {
    moveX /= inputLen;
    moveZ /= inputLen;
    pos.x += moveX * speed * dt;
    pos.z += moveZ * speed * dt;
    monster.direction = Math.atan2(moveX, moveZ);
    if (monster.equipment === 'ice_skates' && Math.random() < dt * 12) {
      effects.spawnBurst(pos, 1, 0x74e7ff, { shape: 'spark', speed: 0.9, upward: 0.8, life: 0.3, scale: 0.65 });
    }
  }

  if (monster.knockback.lengthSq() > 0.001) {
    pos.x += monster.knockback.x * dt;
    pos.z += monster.knockback.y * dt;
    monster.knockback.multiplyScalar(Math.max(0, 1 - dt * 4.5));
    if (monster.equipment === 'ice_skates' && Math.random() < dt * 24) {
      effects.spawnBurst(pos, 1, 0x74e7ff, {
        shape: 'spark', speed: 1.1, upward: 0.9, life: 0.3, scale: 0.7
      });
    }
  }

  const radial = Math.hypot(pos.x, pos.z);
  if (radial > 16) {
    pos.x *= 16 / radial;
    pos.z *= 16 / radial;
  }

  const wasInAir = pos.y > 0.03;
  playerVelocityY -= 18 * dt;
  pos.y += playerVelocityY * dt;
  if (pos.y <= 0) {
    if (wasInAir) {
      monster.landingTimer = 0.22;
      effects.spawnBurst(pos, 5, 0xf0f4e7, {
        shape: 'snow', speed: 2.0, upward: 1.5, life: 0.38, scale: 0.85
      });
    }
    pos.y = 0;
    playerVelocityY = 0;
  }

  monster.stateTimer -= dt;
  monster.bonked = Math.max(0, monster.bonked - dt * 2);
  if (monster.stateTimer <= 0 && monster.state !== 'wandering') {
    monster.state = 'wandering';
  }

  const moving = inputLen > 0;
  updateMonsterAnimation(monster, time, dt, {
    isMoving: moving,
    isSprinting: moving && sprinting,
    velocityY: playerVelocityY,
    isPlayer: true,
    effects
  });
  monster.root.rotation.y = lerpAngle(monster.root.rotation.y, monster.direction, dt * 10);

  for (const other of monsters) {
    if (other === monster) continue;
    const dx = pos.x - other.root.position.x;
    const dz = pos.z - other.root.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.15 && dist > .01) {
      pos.x += dx / dist * dt * 1.2;
      pos.z += dz / dist * dt * 1.2;
    }
  }

  // Snatch useful drops when walking over them.
  if (pickupMode) {
    playerRing.position.set(pos.x, 0.035, pos.z);
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    playerRing.scale.setScalar(pulse);
    return;
  }
  for (let i = activeDrops.length - 1; i >= 0; i--) {
    const drop = activeDrops[i];
    if (monster.type === 'jerk' && drop.landed && drop.type === 'coal') {
      const d = Math.hypot(drop.item.position.x - pos.x, drop.item.position.z - pos.z);
      if (d < 1.35) {
        throwPickedUpCoal(monster, drop, i);
        continue;
      }
    }
    if (drop.landed && drop.type === 'present' && !drop.snatched) {
      const d = Math.hypot(drop.item.position.x - pos.x, drop.item.position.z - pos.z);
      if (d < 1.35) {
        drop.snatched = true;
        scene.remove(drop.item);
        activeDrops.splice(i, 1);
        givePresentEquipment(monster, ' (You)');
        if (giftsLeft > 0) {
          giftsLeft--;
          document.querySelector('#gift-count').textContent = giftsLeft;
        }
        updateChaos(5);
        playTone(540, .14);
      }
    }
  }

  playerRing.position.set(pos.x, 0.035, pos.z);
  const pulse = 1 + Math.sin(time * 5) * 0.08;
  playerRing.scale.setScalar(pulse);
}

function updateProjectiles(dt) {
  for (let i = playerProjectiles.length - 1; i >= 0; i--) {
    const p = playerProjectiles[i];
    p.age += dt;
    p.velocity.y -= (p.kind === 'coal' ? 15 : 13) * dt;
    p.mesh.position.addScaledVector(p.velocity, dt);
    p.mesh.rotation.x += dt * 6;
    p.mesh.rotation.z += dt * 4;

    let hit = false;
    for (const m of monsters) {
      if (m === p.owner) continue;
      const dist = Math.hypot(m.root.position.x - p.mesh.position.x, m.root.position.z - p.mesh.position.z);
      if (dist < 1.05 && p.mesh.position.y < m.baseHeight + 0.6) {
        m.bonked = 1;
        m.state = 'hit';
        m.stateTimer = p.kind === 'coal' ? 2.8 : 1.9;
        if (p.kind === 'coal') {
          const away = new THREE.Vector2(
            m.root.position.x - p.mesh.position.x,
            m.root.position.z - p.mesh.position.z
          );
          if (away.lengthSq() < .01) away.set(Math.sin(p.owner.direction), Math.cos(p.owner.direction));
          away.normalize().multiplyScalar(24);
          m.knockback.copy(away);
        }
        effects.spawnBurst(p.mesh.position, p.kind === 'coal' ? 11 : 6, p.kind === 'coal' ? 0x202829 : 0xf0f4e7, {
          shape: p.kind === 'coal' ? 'spark' : 'snow',
          speed: p.kind === 'coal' ? 4.8 : 2.5,
          upward: p.kind === 'coal' ? 3.0 : 2.0,
          life: p.kind === 'coal' ? 0.6 : 0.45
        });
        say(m, p.kind === 'coal' ? 'OOF!!' : naughtyWords[Math.floor(Math.random() * naughtyWords.length)], '', 1400);
        const ownerLabel = p.owner === playerMonster ? `${p.owner.name} (You)` : p.owner.name;
        addEvent(
          p.kind === 'coal' ? '◆' : '●',
          `<strong>${ownerLabel}</strong> ${p.kind === 'coal' ? 'crushed' : 'pelted'} ${m.name} with ${p.kind === 'coal' ? 'hard coal' : 'a snowball'}`
        );
        updateChaos(p.kind === 'coal' ? 12 : 6);
        playTone(p.kind === 'coal' ? 58 : 130, p.kind === 'coal' ? .2 : .14);
        hit = true;
        break;
      }
    }

    if (hit || p.mesh.position.y <= 0.25 || p.age > 4) {
      if (p.kind === 'coal' && !hit && p.mesh.position.y <= 0.25) {
        effects.spawnBurst(p.mesh.position, 5, 0x202829, {
          shape: 'spark', speed: 2.2, upward: 1.8, life: 0.35, scale: 0.8
        });
      }
      scene.remove(p.mesh);
      playerProjectiles.splice(i, 1);
    }
  }
}

function updateMonsters(time, dt) {
  startJerkEncounters();
  for (const monster of monsters) {
    if (monster.state === 'handheld') {
      updateMonsterAnimation(monster, time, dt, { effects });
      continue;
    }
    if (monster === playerMonster) {
      updatePlayerMonster(monster, time, dt);
      continue;
    }
    monster.decision -= dt;
    monster.stateTimer -= dt;
    monster.socialCooldown -= dt;
    monster.attackCooldown -= dt;
    monster.bonked = Math.max(0, monster.bonked - dt * 2);
    if (monster.stateTimer <= 0 && monster.state !== 'wandering') {
      monster.state = 'wandering';
      monster.target = null;
      monster.carried = false;
      monster.jerkPack = null;
    }
    if (monster.decision <= 0 && monster.state === 'wandering') {
      monster.decision = 1.5 + Math.random() * 3;
      monster.direction += (Math.random() - .5) * 2.2;
      monster.speed = .4 + Math.random() * .55;
    }

    const pos = monster.root.position;
    let speed = monster.speed;
    let isCurious = false;
    if (monster.state === 'wandering' && !monster.target && !pickupMode) {
      let nearestDrop = null;
      let nearestDist = 6.5;
      for (let i = activeDrops.length - 1; i >= 0; i--) {
        const drop = activeDrops[i];
        const isUnopenedPresent = drop.type === 'present' && drop.landed && !drop.snatched;
        const isUnsprungSurprise = drop.type === 'surprise' && drop.landed && !drop.sprung;
        const isLooseCoal = monster.type === 'jerk' && drop.type === 'coal' && drop.landed;
        if (isUnopenedPresent || isUnsprungSurprise || isLooseCoal) {
          const d = Math.hypot(drop.item.position.x - pos.x, drop.item.position.z - pos.z);
          if (isLooseCoal && d < 1.35) {
            throwPickedUpCoal(monster, drop, i);
            nearestDrop = null;
            break;
          }
          if (isUnopenedPresent && d < 1.35) {
            drop.snatched = true;
            scene.remove(drop.item);
            activeDrops.splice(i, 1);
            givePresentEquipment(monster);
            if (giftsLeft > 0) {
              giftsLeft--;
              document.querySelector('#gift-count').textContent = giftsLeft;
            }
            updateChaos(6);
            playTone(520, .14);
            nearestDrop = null;
            break;
          }
          const searchDistance = isLooseCoal ? 8 : nearestDist;
          if (d < searchDistance && (!nearestDrop || d < nearestDist)) {
            nearestDist = d;
            nearestDrop = drop;
          }
        }
      }
      if (nearestDrop) {
        isCurious = true;
        monster.direction = Math.atan2(nearestDrop.item.position.x - pos.x, nearestDrop.item.position.z - pos.z);
        speed = nearestDrop.type === 'coal' ? 1.4 : 1.1;
        if (monster.curiousDrop !== nearestDrop) {
          monster.curiousDrop = nearestDrop;
          say(monster, nearestDrop.type === 'coal' ? 'PERFECT!' : 'OOH!', 'good', 900);
        }
      }
    }
    if (monster.target && monster.target.removed) {
      monster.target = null;
    }
    if (monster.state === 'brawling' && !monster.target) {
      monster.target = monster.jerkPack?.find(candidate =>
        candidate !== monster && !candidate.removed
      ) || null;
    }
    if (monster.target) {
      const targetPos = monster.target.root.position;
      const toward = new THREE.Vector2(targetPos.x - pos.x, targetPos.z - pos.z);
      monster.direction = Math.atan2(toward.x, toward.y);
      if (monster.state === 'fleeing') monster.direction += Math.PI;
      if (monster.state === 'chasing') speed = 1.85;
      if (monster.state === 'fleeing') speed = 1.35;
      if (monster.state === 'brawling' || monster.state === 'bullying') {
        speed = monster.state === 'brawling' ? 1.7 : 1.9;
        if (toward.length() < 1.45 && monster.attackCooldown <= 0) {
          landJerkStrike(monster, monster.target, monster.state === 'brawling');
        }
      } else if (toward.length() < 1.4 && monster.state === 'chasing' && monster.stateTimer < 1.4) {
        monster.stateTimer = .7;
        monster.target.bonked = 1;
        const hasClub = monster.equipment === 'candy_cane';
        if (hasClub) {
          const dist = Math.max(0.01, toward.length());
          monster.target.knockback.set((toward.x / dist) * 14, (toward.y / dist) * 14);
        }
        triggerMonsterAction(monster, 'punching', 0.38, effects);
        say(monster.target, hasClub ? 'BONK!' : 'WHACK!', '', 800);
        effects.spawnBurst(monster.target.root.position, hasClub ? 8 : 5, hasClub ? 0xff4b4b : 0xffe49e, {
          shape: 'spark', speed: hasClub ? 3.6 : 2.8, upward: 2.0, life: 0.4
        });
        monster.target = null;
        monster.state = 'celebrating';
        monster.actionDuration = 0.7;
      }
    }

    if (monster.state === 'hit') {
      speed = -1.1;
    } else if (monster.state === 'celebrating' || monster.state === 'snatching' || monster.state === 'possessed') {
      speed = 0;
    } else if (monster.state === 'pranking') {
      speed = .16;
    } else if (monster.state === 'skating') {
      speed = 3.8;
    }

    if (monster.equipment === 'ice_skates' && speed > 0) {
      speed *= 1.45;
      if (Math.random() < dt * 8) {
        effects.spawnBurst(pos, 1, 0x74e7ff, { shape: 'spark', speed: 0.8, upward: 0.7, life: 0.28, scale: 0.6 });
      }
    }

    if (speed !== 0) {
      pos.x += Math.sin(monster.direction) * speed * dt;
      pos.z += Math.cos(monster.direction) * speed * dt;
    }
    monster.root.position.y = 0;
    monster.root.rotation.z = 0;

    if (monster.knockback.lengthSq() > 0.001) {
      pos.x += monster.knockback.x * dt;
      pos.z += monster.knockback.y * dt;
      monster.knockback.multiplyScalar(Math.max(0, 1 - dt * 6));
    }

    const radial = Math.hypot(pos.x, pos.z);
    if (radial > 16) {
      monster.direction = Math.atan2(-pos.x, -pos.z) + (Math.random() - .5) * .5;
      pos.x *= 15.8 / radial;
      pos.z *= 15.8 / radial;
    }

    const moving = Math.abs(speed) > .1 && monster.state !== 'hit';
    updateMonsterAnimation(monster, time, dt, {
      isMoving: moving,
      isSprinting: monster.state === 'chasing',
      isCurious,
      isPlayer: false,
      effects
    });
    const targetRotation = monster.direction;
    monster.root.rotation.y = lerpAngle(monster.root.rotation.y, targetRotation, dt * 4);

    for (const other of monsters) {
      if (other === monster) continue;
      const dx = pos.x - other.root.position.x;
      const dz = pos.z - other.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.15 && dist > .01) {
        pos.x += dx / dist * dt * .45;
        pos.z += dz / dist * dt * .45;
      }
    }
  }
}

function lerpAngle(a, b, t) {
  let delta = (b - a + Math.PI) % (Math.PI * 2) - Math.PI;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return a + delta * Math.min(1, t);
}

function updateDrops(dt) {
  for (let i = activeDrops.length - 1; i >= 0; i--) {
    const drop = activeDrops[i];
    if (drop === heldDrop) continue;
    if (pickupMode && drop.type !== 'surprise') drop.age = 0;
    drop.age += dt;
    if (!drop.landed) {
      drop.velocity += 28 * dt;
      drop.item.position.y -= drop.velocity * dt;
      drop.item.rotation.x += dt * 1.8;
      drop.item.rotation.z += dt * 1.4;
      const landingY = (drop.type === 'present' || drop.type === 'surprise') ? .38 : drop.type === 'monster' ? 0 : drop.type === 'axe' ? .04 : .32;
      if (drop.item.position.y <= landingY) {
        drop.item.position.y = landingY;
        landDrop(drop);
        if (drop.consumed) activeDrops.splice(i, 1);
      }
    } else if (drop.type === 'surprise') {
      if (!drop.sprung) {
        drop.item.rotation.x = THREE.MathUtils.lerp(drop.item.rotation.x, 0, dt * 8);
        drop.item.rotation.z = Math.sin(drop.age * 9) * .05 * (Math.sin(drop.age * 2.2) > .6 ? 1 : 0);
        const nearby = monsters
          .filter(m => m.state !== 'fleeing')
          .sort((a, b) => a.root.position.distanceTo(drop.item.position) - b.root.position.distanceTo(drop.item.position))[0];
        if (nearby && nearby.root.position.distanceTo(drop.item.position) < 2.3) {
          springSurprise(drop, nearby);
        } else if (drop.age > 14) {
          springSurprise(drop, nearby && nearby.root.position.distanceTo(drop.item.position) < 8 ? nearby : null);
        }
      } else {
        drop.springTime += dt;
        const jumpDuration = .45;
        if (drop.springTime < jumpDuration) {
          const t = drop.springTime / jumpDuration;
          drop.item.position.x = THREE.MathUtils.lerp(drop.jumpOrigin.x, drop.jumpTarget.x, t);
          drop.item.position.z = THREE.MathUtils.lerp(drop.jumpOrigin.z, drop.jumpTarget.z, t);
          drop.item.position.y = Math.sin(t * Math.PI) * 1.9;
          const popScale = Math.min(1.22, .2 + t * 1.6);
          drop.item.scale.setScalar(popScale);
        } else if (drop.springTime < 3.2) {
          drop.item.position.y = Math.abs(Math.sin(drop.springTime * 11)) * .26;
          drop.item.scale.setScalar(THREE.MathUtils.lerp(drop.item.scale.x, 1, dt * 10));
          drop.item.rotation.z = Math.sin(drop.springTime * 12) * .08;
        } else {
          const shrink = Math.max(.01, 1 - (drop.springTime - 3.2) / .35);
          drop.item.scale.setScalar(shrink);
          if (drop.springTime >= 3.55) {
            if (drop.bubbleActor) {
              clearTimeout(drop.bubbleActor.bubbleTimeout);
              const node = bubbles.get(drop.bubbleActor);
              if (node) node.remove();
              bubbles.delete(drop.bubbleActor);
            }
            scene.remove(drop.item);
            activeDrops.splice(i, 1);
          }
        }
      }
    } else {
      drop.item.rotation.x = THREE.MathUtils.lerp(drop.item.rotation.x, 0, dt * 8);
      drop.item.rotation.z = THREE.MathUtils.lerp(drop.item.rotation.z, 0, dt * 8);
      if (!pickupMode && drop.age > (drop.type === 'coal' ? 12 : 6)) {
        scene.remove(drop.item);
        activeDrops.splice(i, 1);
      }
    }
  }
}

function updateBubbles() {
  const vector = new THREE.Vector3();
  for (const [monster, node] of bubbles) {
    vector.copy(monster.root.position);
    vector.y += monster.baseHeight + 1;
    vector.project(camera);
    const x = (vector.x * .5 + .5) * window.innerWidth;
    const y = (-vector.y * .5 + .5) * window.innerHeight;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    node.style.display = vector.z < 1 ? 'block' : 'none';
  }
}

// Light, drifting snow.
const snowCount = window.innerWidth < 700 ? 450 : 950;
const snowPositions = new Float32Array(snowCount * 3);
const snowSpeeds = new Float32Array(snowCount);
for (let i = 0; i < snowCount; i++) {
  snowPositions[i * 3] = (Math.random() - .5) * 85;
  snowPositions[i * 3 + 1] = Math.random() * 28;
  snowPositions[i * 3 + 2] = (Math.random() - .5) * 80;
  snowSpeeds[i] = .45 + Math.random() * .65;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
  color: 0xf8fbec, size: .06, transparent: true, opacity: .7, depthWrite: false, sizeAttenuation: true
}));
scene.add(snow);

function updateSnow(dt) {
  const positions = snow.geometry.attributes.position.array;
  for (let i = 0; i < snowCount; i++) {
    positions[i * 3 + 1] -= snowSpeeds[i] * dt;
    positions[i * 3] += Math.sin(i + performance.now() * .0003) * dt * .06;
    if (positions[i * 3 + 1] < -.2) {
      positions[i * 3 + 1] = 24 + Math.random() * 5;
      positions[i * 3] = (Math.random() - .5) * 80;
      positions[i * 3 + 2] = (Math.random() - .5) * 80;
    }
  }
  snow.geometry.attributes.position.needsUpdate = true;
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
const prevPlayerPos = new THREE.Vector3();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .05);
  const elapsed = clock.elapsedTime;
  playerCooldown = Math.max(0, playerCooldown - dt);

  if (playerMonster) {
    prevPlayerPos.copy(playerMonster.root.position);
  }

  if (loadedModels) {
    updateBackgroundMode(elapsed);
    updateTrees(dt);
    updateHand(elapsed, dt);
    updateMonsters(elapsed, dt);
    updateThrownMonsters(dt);
    updateHandObjects(dt);
    updateDrops(dt);
    updateProjectiles(dt);
    effects.update(dt);
    updateBubbles();
  }

  if (playerMonster) {
    const dx = playerMonster.root.position.x - prevPlayerPos.x;
    const dz = playerMonster.root.position.z - prevPlayerPos.z;
    controls.target.x += dx;
    controls.target.z += dz;
    camera.position.x += dx;
    camera.position.z += dz;
    const desiredTarget = new THREE.Vector3(
      playerMonster.root.position.x,
      playerMonster.baseHeight * 0.55 + playerMonster.root.position.y * 0.4,
      playerMonster.root.position.z
    );
    controls.target.lerp(desiredTarget, Math.min(1, dt * 6));
  } else if (returningCamera) {
    const center = new THREE.Vector3(0, 1.2, 0);
    controls.target.lerp(center, Math.min(1, dt * 5));
    if (controls.target.distanceTo(center) < 0.05) {
      controls.target.copy(center);
      returningCamera = false;
    }
  }

  controls.update();
  updateSnow(dt);
  lanternGroup.children.forEach((object, index) => {
    if (object.material?.emissive) object.scale.setScalar(.9 + Math.sin(elapsed * 3 + index) * .12);
  });
  if (elapsed - lastAutoEvent > 4.7 + Math.random() * 1.2 && !document.hidden) {
    doRandomMischief();
    lastAutoEvent = elapsed;
  }
  renderer.render(scene, camera);
}

animate();

loadModels().then(() => {
  giantHand = createGiantHand();
  for (let i = 0; i < INITIAL_MONSTER_COUNT; i++) createMonster(i);
  document.querySelector('#monster-count').textContent = monsters.length;
  addEvent('✦', '<strong>The monsters are awake.</strong> Hide your presents!');
  addEvent('♠', '<strong>Fang</strong> is already causing trouble');
  setTimeout(() => document.querySelector('#loading').classList.add('hidden'), 350);
  setTimeout(() => say(monsters[2], 'MINE!', 'good', 2000), 1400);
  setTimeout(() => say(monsters[4], '#*&@!', '', 2300), 2800);
  camera.lookAt(0, 1.2, 0);
}).catch(error => {
  console.error('Unable to load Christmas monsters:', error);
  document.querySelector('#loading strong').textContent = 'THE MONSTERS GOT LOST — REFRESH TO TRY AGAIN';
});

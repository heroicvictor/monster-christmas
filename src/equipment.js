import * as THREE from 'three';

export const EQUIPMENT_ITEMS = {
  candy_cane: {
    id: 'candy_cane',
    name: 'Candy Cane Club',
    shortName: 'CANDY CANE',
    icon: '🍬',
    color: 0xff4b4b,
    lines: ['SWEET!', 'BONK TIME!', 'MINTY!']
  },
  ice_skates: {
    id: 'ice_skates',
    name: 'Turbo Ice Skates',
    shortName: 'ICE SKATES',
    icon: '⛸️',
    color: 0x74e7ff,
    lines: ['ZOOM!', 'NYOOM!', 'SO FAST!']
  },
  snow_blaster: {
    id: 'snow_blaster',
    name: 'Snowball Blaster',
    shortName: 'SNOW BLASTER',
    icon: '❄️',
    color: 0xffcf70,
    lines: ['PEW PEW!', 'BLIZZARD!', 'FROSTY!']
  }
};

export const EQUIPMENT_IDS = Object.keys(EQUIPMENT_ITEMS);

export function pickRandomEquipment(currentId = null) {
  const pool = currentId ? EQUIPMENT_IDS.filter(id => id !== currentId) : EQUIPMENT_IDS;
  return pool[Math.floor(Math.random() * pool.length)];
}

function makeCandyCaneMesh(baseHeight) {
  const group = new THREE.Group();
  const cane = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfbf7ee, roughness: 0.35, metalness: 0.05 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd9322f, roughness: 0.35, metalness: 0.05 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf70, roughness: 0.3, metalness: 0.4 });

  // Shaft with alternating red and white segments
  const segmentCount = 6;
  const segLen = 0.14;
  for (let i = 0; i < segmentCount; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, segLen, 10),
      i % 2 === 0 ? redMat : whiteMat
    );
    seg.position.y = i * segLen;
    seg.castShadow = true;
    cane.add(seg);
  }

  // Curved hook at the top
  const hookSegments = 6;
  const hookRadius = 0.16;
  const hookCenterY = (segmentCount - 0.5) * segLen;
  for (let i = 0; i < hookSegments; i++) {
    const angle = (i / (hookSegments - 1)) * Math.PI;
    const piece = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 8, 8),
      i % 2 === 0 ? redMat : whiteMat
    );
    piece.position.set(
      0,
      hookCenterY + Math.sin(angle) * hookRadius,
      hookRadius - Math.cos(angle) * hookRadius
    );
    piece.castShadow = true;
    cane.add(piece);
  }

  // Little gold ribbon ring near the grip
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 6, 12), goldMat);
  ribbon.rotation.x = Math.PI / 2;
  ribbon.position.y = 0.18;
  cane.add(ribbon);

  cane.rotation.x = 0.52;
  cane.rotation.z = -0.18;
  group.add(cane);
  group.position.set(0.5, baseHeight * 0.34, 0.22);
  return group;
}

function makeIceSkatesMesh() {
  const group = new THREE.Group();
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b4d63, roughness: 0.55 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0xf2f7f4, roughness: 0.85 });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x9cf3ff,
    emissive: 0x3ec8eb,
    emissiveIntensity: 0.55,
    roughness: 0.15,
    metalness: 0.75
  });

  for (const side of [-1, 1]) {
    const skate = new THREE.Group();

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.56), bladeMat);
    blade.position.set(0, 0.035, 0.05);
    blade.castShadow = true;
    skate.add(blade);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.36), bootMat);
    boot.position.set(0, 0.14, 0.02);
    boot.castShadow = true;
    skate.add(boot);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.09, 10), cuffMat);
    cuff.position.set(0, 0.24, -0.05);
    cuff.castShadow = true;
    skate.add(cuff);

    skate.position.set(side * 0.24, 0, 0.04);
    group.add(skate);
  }
  return group;
}

function makeSnowBlasterMesh(baseHeight) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc93532, roughness: 0.45, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffcf70, roughness: 0.3, metalness: 0.5 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xa6f0ff,
    emissive: 0x56d1f0,
    emissiveIntensity: 0.75,
    roughness: 0.2
  });

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.62, 12), bodyMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.castShadow = true;
  group.add(barrel);

  const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 8, 14), trimMat);
  muzzle.position.z = 0.31;
  group.add(muzzle);

  const hopper = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), coreMat);
  hopper.position.set(0, 0.14, -0.05);
  group.add(hopper);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.1), trimMat);
  grip.position.set(0, -0.14, -0.08);
  group.add(grip);

  group.position.set(-0.48, baseHeight * 0.48, 0.22);
  return group;
}

export function createEquipmentMesh(itemId, baseHeight) {
  if (itemId === 'candy_cane') return makeCandyCaneMesh(baseHeight);
  if (itemId === 'ice_skates') return makeIceSkatesMesh();
  if (itemId === 'snow_blaster') return makeSnowBlasterMesh(baseHeight);
  return null;
}

export function equipMonster(monster, itemId, effects) {
  const item = EQUIPMENT_ITEMS[itemId];
  if (!monster || !item) return null;

  if (monster.equipmentMesh) {
    monster.pose.remove(monster.equipmentMesh);
    monster.equipmentMesh = null;
  }

  const mesh = createEquipmentMesh(itemId, monster.baseHeight);
  if (mesh) {
    monster.pose.add(mesh);
    monster.equipmentMesh = mesh;
  }
  monster.equipment = itemId;

  if (effects) {
    const pos = monster.root.position;
    effects.spawnRing(pos, item.color, 2.3, 0.45);
    effects.spawnBurst(
      new THREE.Vector3(pos.x, pos.y + monster.baseHeight * 0.6, pos.z),
      8,
      item.color,
      { shape: 'spark', speed: 2.8, upward: 2.6, life: 0.55, scale: 1.0 }
    );
  }

  return item;
}

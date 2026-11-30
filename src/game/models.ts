import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export interface TruckVisualRefs {
  root: THREE.Group;
  bodyGroup: THREE.Group; // tilts/pitches/squashes on bumps & turns
  plowAssembly: THREE.Group;
  bladeMeshGroup: THREE.Group; // scales in X with Blade Width upgrade
  bladeHeaterBar: THREE.Mesh; // glows with Turbo/Salt upgrade
  saltHopper: THREE.Group; // becomes visible & upgraded with Salt Spreader
  saltSpinner: THREE.Mesh;
  beaconGroup: THREE.Group;
  beaconGlow: THREE.Mesh;
  headlightLeft: THREE.Mesh;
  headlightRight: THREE.Mesh;
  exhaustTip: THREE.Object3D;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  boostFlameLeft: THREE.Mesh;
  boostFlameRight: THREE.Mesh;
}

export function createSnowplowTruck(textures: ProceduralTextures): TruckVisualRefs {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Materials with deliberate roughness/metalness contrast (>= 0.25 delta between adjacent parts)
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xc93b32, // warm alpine cherry red
    roughness: 0.28,
    metalness: 0.18,
    clearcoat: 0.75,
    clearcoatRoughness: 0.2,
  });

  const trimCreamMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead8,
    roughness: 0.45,
    metalness: 0.05,
  });

  const chassisSteelMat = new THREE.MeshStandardMaterial({
    color: 0x262d38,
    roughness: 0.78,
    metalness: 0.35,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    roughness: 0.18,
    metalness: 0.92,
  });

  const bladeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xc7d2df,
    roughness: 0.26,
    metalness: 0.78,
  });

  const hazardAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf2a522,
    roughness: 0.42,
    metalness: 0.15,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e2229,
    roughness: 0.92,
    metalness: 0.05,
  });

  const woodBedMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlankMap,
    color: 0xc99668,
    roughness: 0.84,
    metalness: 0.02,
  });

  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b3,
    emissive: 0xffb347,
    emissiveIntensity: 0.65,
    roughness: 0.15,
    metalness: 0.2,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    emissive: 0xffe08a,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });

  // Ground contact shadow plane (prevents floating appearance)
  const shadowGeo = new THREE.PlaneGeometry(3.3, 4.4);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.025, 0.15);
  root.add(contactShadow);

  // 1. Chassis frame & underbody (truck faces +Z forward)
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.3, 3.05),
    chassisSteelMat,
  );
  chassis.position.set(0, 0.48, -0.05);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(1.68, 0.22, 0.24),
    chromeMat,
  );
  frontBumper.position.set(0, 0.46, 1.48);
  frontBumper.castShadow = true;
  bodyGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(1.64, 0.2, 0.18),
    chassisSteelMat,
  );
  rearBumper.position.set(0, 0.45, -1.56);
  bodyGroup.add(rearBumper);

  // 2. Sculpted Front Hood & Cab (using beveled ExtrudeGeometry for cozy vintage silhouette)
  const cabSideShape = new THREE.Shape();
  cabSideShape.moveTo(-0.35, 0);
  cabSideShape.lineTo(1.38, 0);
  cabSideShape.lineTo(1.38, 0.56);
  cabSideShape.lineTo(0.74, 0.64);
  cabSideShape.lineTo(0.56, 1.32);
  cabSideShape.lineTo(-0.35, 1.32);
  cabSideShape.closePath();

  const cabGeo = new THREE.ExtrudeGeometry(cabSideShape, {
    depth: 1.34,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  // Extrude runs along +Z; rotate so profile lies along truck Z (+Z forward) and width spans X
  cabGeo.translate(0, 0, -0.67);
  cabGeo.rotateY(-Math.PI / 2);
  const cabMesh = new THREE.Mesh(cabGeo, cabPaintMat);
  cabMesh.position.set(0, 0.58, 0);
  cabMesh.castShadow = true;
  cabMesh.receiveShadow = true;
  bodyGroup.add(cabMesh);

  // Cream vintage roof cap
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.12, 1.02),
    trimCreamMat,
  );
  roofCap.position.set(0, 1.97, 0.12);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  // Cozy glowing windshield & side cab windows
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(1.24, 0.48, 0.12),
    windowGlowMat,
  );
  windshield.position.set(0, 1.56, 0.66);
  windshield.rotation.x = -0.24;
  bodyGroup.add(windshield);

  const sideWindows = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.44, 0.72),
    windowGlowMat,
  );
  sideWindows.position.set(0, 1.56, 0.14);
  bodyGroup.add(sideWindows);

  // Chrome radiator grille
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.36, 0.1),
    chromeMat,
  );
  grille.position.set(0, 0.86, 1.44);
  bodyGroup.add(grille);

  // 3. Headlights (twin round lamps with chrome bezels)
  const bezelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 14);
  const bulbGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.14, 14);
  bezelGeo.rotateX(Math.PI / 2);
  bulbGeo.rotateX(Math.PI / 2);

  const bezelL = new THREE.Mesh(bezelGeo, chromeMat);
  bezelL.position.set(-0.56, 0.9, 1.43);
  bodyGroup.add(bezelL);
  const headlightLeft = new THREE.Mesh(bulbGeo, headlightMat);
  headlightLeft.position.set(-0.56, 0.9, 1.45);
  bodyGroup.add(headlightLeft);

  const bezelR = new THREE.Mesh(bezelGeo, chromeMat);
  bezelR.position.set(0.56, 0.9, 1.43);
  bodyGroup.add(bezelR);
  const headlightRight = new THREE.Mesh(bulbGeo, headlightMat);
  headlightRight.position.set(0.56, 0.9, 1.45);
  bodyGroup.add(headlightRight);

  // 4. Flatbed wooden cargo deck with side rails
  const bedFloor = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.16, 1.24),
    woodBedMat,
  );
  bedFloor.position.set(0, 0.72, -0.96);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  bodyGroup.add(bedFloor);

  const sideRailGeo = new THREE.BoxGeometry(0.1, 0.44, 1.22);
  const leftRail = new THREE.Mesh(sideRailGeo, woodBedMat);
  leftRail.position.set(-0.76, 0.98, -0.96);
  leftRail.castShadow = true;
  bodyGroup.add(leftRail);

  const rightRail = new THREE.Mesh(sideRailGeo, woodBedMat);
  rightRail.position.set(0.76, 0.98, -0.96);
  rightRail.castShadow = true;
  bodyGroup.add(rightRail);

  const backRail = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.44, 0.1),
    woodBedMat,
  );
  backRail.position.set(0, 0.98, -1.52);
  backRail.castShadow = true;
  bodyGroup.add(backRail);

  // 5. Rear Salt Spreader Hopper (toggled/upgraded with Salt Spreader upgrade)
  const saltHopper = new THREE.Group();
  saltHopper.position.set(0, 0.85, -1.04);
  const hopperBin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.34, 0.65, 4),
    hazardAmberMat,
  );
  hopperBin.rotation.y = Math.PI / 4;
  hopperBin.position.y = 0.36;
  hopperBin.castShadow = true;
  saltHopper.add(hopperBin);

  const saltMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xf6ebd4, roughness: 0.95 }),
  );
  saltMound.scale.set(1.1, 0.45, 1.1);
  saltMound.position.y = 0.68;
  saltHopper.add(saltMound);

  const saltSpinner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12),
    chromeMat,
  );
  saltSpinner.position.set(0, -0.25, -0.58);
  saltHopper.add(saltSpinner);
  saltHopper.visible = false;
  bodyGroup.add(saltHopper);

  // 6. Rotating Amber Roof Beacon
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 2.04, 0.16);
  const beaconBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.1, 14),
    chassisSteelMat,
  );
  beaconBase.position.y = 0.05;
  beaconGroup.add(beaconBase);

  const beaconGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffb732,
    emissive: 0xff9200,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const beaconGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.14, 0.22, 14),
    beaconGlowMat,
  );
  beaconGlow.position.y = 0.2;
  beaconGroup.add(beaconGlow);

  // Internal spinning reflector bar inside beacon
  const reflector = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.14, 0.06),
    chromeMat,
  );
  reflector.position.y = 0.2;
  beaconGroup.add(reflector);
  bodyGroup.add(beaconGroup);

  // 7. Chrome Exhaust Stack behind cab
  const exhaustPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.075, 1.4, 10),
    chromeMat,
  );
  exhaustPipe.position.set(-0.78, 1.38, -0.32);
  exhaustPipe.castShadow = true;
  bodyGroup.add(exhaustPipe);

  const exhaustTip = new THREE.Object3D();
  exhaustTip.position.set(-0.78, 2.12, -0.32);
  bodyGroup.add(exhaustTip);

  // Turbo exhaust boost flames (hidden unless boosting)
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffb740,
    transparent: true,
    opacity: 0.9,
  });
  const flameGeo = new THREE.ConeGeometry(0.16, 0.72, 8);
  flameGeo.rotateX(-Math.PI / 2);
  const boostFlameLeft = new THREE.Mesh(flameGeo, flameMat);
  boostFlameLeft.position.set(-0.46, 0.44, -1.92);
  boostFlameLeft.visible = false;
  bodyGroup.add(boostFlameLeft);

  const boostFlameRight = new THREE.Mesh(flameGeo, flameMat);
  boostFlameRight.position.set(0.46, 0.44, -1.92);
  boostFlameRight.visible = false;
  bodyGroup.add(boostFlameRight);

  // 8. Front Snowplow Blade Assembly (curved concave ExtrudeGeometry + A-frame push arms)
  const plowAssembly = new THREE.Group();
  plowAssembly.position.set(0, 0.06, 1.56);
  bodyGroup.add(plowAssembly);

  // A-frame hydraulic push arms
  const armGeo = new THREE.BoxGeometry(0.12, 0.12, 0.72);
  const leftArm = new THREE.Mesh(armGeo, chassisSteelMat);
  leftArm.position.set(-0.44, 0.34, 0.2);
  leftArm.rotation.y = 0.18;
  plowAssembly.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, chassisSteelMat);
  rightArm.position.set(0.44, 0.34, 0.2);
  rightArm.rotation.y = -0.18;
  plowAssembly.add(rightArm);

  // Curved concave snowplow blade profile
  const bladeMeshGroup = new THREE.Group();
  bladeMeshGroup.position.set(0, 0, 0.56);
  // Slight cozy plow angle so snow visibly kicks to the right
  bladeMeshGroup.rotation.y = -0.18;
  plowAssembly.add(bladeMeshGroup);

  const bladeProfile = new THREE.Shape();
  bladeProfile.moveTo(0.06, 0);
  bladeProfile.quadraticCurveTo(-0.22, 0.42, 0.1, 0.86);
  bladeProfile.lineTo(0.22, 0.86);
  bladeProfile.quadraticCurveTo(-0.08, 0.42, 0.18, 0);
  bladeProfile.closePath();

  const bladeWidthBase = 2.45;
  const bladeGeo = new THREE.ExtrudeGeometry(bladeProfile, {
    depth: bladeWidthBase,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -bladeWidthBase / 2);
  bladeGeo.rotateY(-Math.PI / 2);

  const bladeMain = new THREE.Mesh(bladeGeo, bladeSteelMat);
  bladeMain.castShadow = true;
  bladeMain.receiveShadow = true;
  bladeMeshGroup.add(bladeMain);

  // Top amber hazard strip & side snow deflectors
  const topStrip = new THREE.Mesh(
    new THREE.BoxGeometry(bladeWidthBase + 0.04, 0.14, 0.12),
    hazardAmberMat,
  );
  topStrip.position.set(0, 0.86, 0.12);
  topStrip.castShadow = true;
  bladeMeshGroup.add(topStrip);

  const sideWingGeo = new THREE.BoxGeometry(0.08, 0.78, 0.36);
  const leftWing = new THREE.Mesh(sideWingGeo, hazardAmberMat);
  leftWing.position.set(-bladeWidthBase / 2 - 0.02, 0.42, 0.14);
  bladeMeshGroup.add(leftWing);

  const rightWing = new THREE.Mesh(sideWingGeo, hazardAmberMat);
  rightWing.position.set(bladeWidthBase / 2 + 0.02, 0.42, 0.14);
  bladeMeshGroup.add(rightWing);

  // Heated cutting edge coil (glows warm orange during Turbo / high upgrades)
  const heaterMat = new THREE.MeshStandardMaterial({
    color: 0xff7b29,
    emissive: 0xff6200,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.5,
  });
  const bladeHeaterBar = new THREE.Mesh(
    new THREE.BoxGeometry(bladeWidthBase + 0.02, 0.1, 0.14),
    heaterMat,
  );
  bladeHeaterBar.position.set(0, 0.07, 0.15);
  bladeMeshGroup.add(bladeHeaterBar);

  // 9. Four Chunky Winter Wheels (bottom rests precisely at y = 0!)
  const wheelRadius = 0.42;
  const wheelWidth = 0.34;
  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, wheelWidth + 0.04, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const treadLugGeo = new THREE.BoxGeometry(wheelWidth + 0.02, 0.1, 0.1);

  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];

  const wheelPositions: Array<[number, number, boolean]> = [
    [-0.84, 0.96, true],
    [0.84, 0.96, true],
    [-0.84, -0.94, false],
    [0.84, -0.94, false],
  ];

  for (const [wx, wz, isFront] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelRadius, wz);
    root.add(pivot);

    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spinGroup.add(tire);

    const hub = new THREE.Mesh(hubGeo, chromeMat);
    spinGroup.add(hub);

    // Subtle tread lugs so wheel rotation is crisp and visible
    for (let t = 0; t < 4; t++) {
      const angle = (t / 4) * Math.PI * 2;
      const lug = new THREE.Mesh(treadLugGeo, chassisSteelMat);
      lug.position.set(0, Math.cos(angle) * (wheelRadius - 0.01), Math.sin(angle) * (wheelRadius - 0.01));
      lug.rotation.x = angle;
      spinGroup.add(lug);
    }

    wheels.push(spinGroup);
    if (isFront) frontSteerPivots.push(pivot);
  }

  return {
    root,
    bodyGroup,
    plowAssembly,
    bladeMeshGroup,
    bladeHeaterBar,
    saltHopper,
    saltSpinner,
    beaconGroup,
    beaconGlow,
    headlightLeft,
    headlightRight,
    exhaustTip,
    wheels,
    frontSteerPivots,
    boostFlameLeft,
    boostFlameRight,
  };
}

export interface CabinResult {
  group: THREE.Group;
  chimneyWorldOffset: THREE.Vector3;
}

const CABIN_WALL_PALETTES = [
  { wall: 0xa66948, trim: 0xf2e6d0, door: 0x8d2f2b },
  { wall: 0xd9cbb8, trim: 0x5c3e2e, door: 0x2e5a49 },
  { wall: 0x8e503c, trim: 0xefe3ce, door: 0xc27b2b },
  { wall: 0x5d6e7e, trim: 0xf0e8dc, door: 0x9c3d35 },
];

export function createCozyCabin(
  textures: ProceduralTextures,
  variantIndex: number,
  scale = 1,
): CabinResult {
  const palette = CABIN_WALL_PALETTES[variantIndex % CABIN_WALL_PALETTES.length];
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x67707e,
    roughness: 0.9,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlankMap,
    color: palette.wall,
    roughness: 0.82,
    metalness: 0.02,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.trim,
    roughness: 0.72,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofShingleMap,
    color: 0x4b3b40,
    roughness: 0.85,
  });
  const snowRoofMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.62,
    metalness: 0.02,
  });
  const glowWindowMat = new THREE.MeshStandardMaterial({
    color: 0xffebb8,
    emissive: 0xffa73b,
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: palette.door,
    roughness: 0.68,
  });

  // 1. Stone foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.45, 3.7), stoneMat);
  plinth.position.y = 0.225;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main cabin body
  const walls = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.35, 3.4), wallMat);
  walls.position.y = 0.45 + 1.175;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  // Corner timber posts
  const cornerGeo = new THREE.BoxGeometry(0.22, 2.4, 0.22);
  for (const cx of [-1.98, 1.98]) {
    for (const cz of [-1.68, 1.68]) {
      const post = new THREE.Mesh(cornerGeo, trimMat);
      post.position.set(cx, 1.64, cz);
      group.add(post);
    }
  }

  // 3. Pitched gable roof with thick overhanging snow blanket
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.45, 0);
  roofShape.lineTo(0, 1.85);
  roofShape.lineTo(2.45, 0);
  roofShape.lineTo(2.2, -0.14);
  roofShape.lineTo(0, 1.56);
  roofShape.lineTo(-2.2, -0.14);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 4.1,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -2.05);
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.y = 2.74;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  // Gable triangle infill
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.0, 0);
  gableShape.lineTo(0, 1.58);
  gableShape.lineTo(2.0, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: 3.38,
    bevelEnabled: false,
  });
  gableGeo.translate(0, 0, -1.69);
  const gableMesh = new THREE.Mesh(gableGeo, wallMat);
  gableMesh.position.y = 2.74;
  group.add(gableMesh);

  // Thick pillowy snow blanket draped over roof
  const snowShape = new THREE.Shape();
  snowShape.moveTo(-2.52, 0.04);
  snowShape.lineTo(0, 2.02);
  snowShape.lineTo(2.52, 0.04);
  snowShape.lineTo(2.38, -0.06);
  snowShape.lineTo(0, 1.78);
  snowShape.lineTo(-2.38, -0.06);
  snowShape.closePath();
  const snowGeo = new THREE.ExtrudeGeometry(snowShape, {
    depth: 4.18,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  snowGeo.translate(0, 0, -2.09);
  const snowCap = new THREE.Mesh(snowGeo, snowRoofMat);
  snowCap.position.y = 2.86;
  snowCap.castShadow = true;
  snowCap.receiveShadow = true;
  group.add(snowCap);

  // 4. Stone Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.1, 0.72), stoneMat);
  chimney.position.set(1.18, 3.85, -0.55);
  chimney.castShadow = true;
  group.add(chimney);

  const chimneyRim = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.18, 0.86),
    snowRoofMat,
  );
  chimneyRim.position.set(1.18, 4.92, -0.55);
  group.add(chimneyRim);

  // 5. Front door & porch awning (facing +Z)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.48, 0.14), doorMat);
  door.position.set(0, 1.19, 1.72);
  group.add(door);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.88), snowRoofMat);
  awning.position.set(0, 2.16, 2.08);
  awning.rotation.x = 0.22;
  awning.castShadow = true;
  group.add(awning);

  // 6. Warm glowing windows with wooden frames (front + sides)
  const addWindow = (x: number, y: number, z: number, rotY: number) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(x, y, z);
    wGroup.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.12), trimMat);
    wGroup.add(frame);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.74, 0.15), glowWindowMat);
    wGroup.add(pane);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.18), trimMat);
    wGroup.add(mullionH);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.76, 0.18), trimMat);
    wGroup.add(mullionV);
    group.add(wGroup);
  };

  addWindow(-1.18, 1.62, 1.71, 0);
  addWindow(1.18, 1.62, 1.71, 0);
  addWindow(2.01, 1.62, 0.15, Math.PI / 2);
  addWindow(-2.01, 1.62, 0.15, -Math.PI / 2);

  // 7. Porch brass lantern
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    glowWindowMat,
  );
  lantern.position.set(0.68, 1.88, 1.94);
  group.add(lantern);

  group.scale.setScalar(scale);

  return {
    group,
    chimneyWorldOffset: new THREE.Vector3(1.18 * scale, 5.05 * scale, -0.55 * scale),
  };
}

export function createSnowyPine(scale = 1, tintHex = 0x264d3b): THREE.Group {
  const group = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c28,
    roughness: 0.92,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: tintHex,
    roughness: 0.82,
    metalness: 0.02,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf2f7ff,
    roughness: 0.65,
  });

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 1.0, 8),
    trunkMat,
  );
  trunk.position.y = 0.5;
  trunk.castShadow = true;
  group.add(trunk);

  const tiers = [
    { y: 1.45, r: 1.25, h: 1.55 },
    { y: 2.35, r: 0.98, h: 1.4 },
    { y: 3.15, r: 0.68, h: 1.15 },
  ];

  for (const tier of tiers) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r, tier.h, 7),
      foliageMat,
    );
    cone.position.y = tier.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    group.add(cone);

    // Snow cap resting cleanly on upper half of tier
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r * 0.78, tier.h * 0.56, 7),
      snowMat,
    );
    cap.position.y = tier.y + tier.h * 0.26;
    cap.receiveShadow = true;
    group.add(cap);
  }

  group.scale.setScalar(scale);
  return group;
}

export function createStreetLamp(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x222933,
    roughness: 0.45,
    metalness: 0.72,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc99642,
    roughness: 0.28,
    metalness: 0.85,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c4,
    emissive: 0xffb23f,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });

  // Base plinth
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.3, 0.45, 8),
    ironMat,
  );
  base.position.y = 0.225;
  base.castShadow = true;
  group.add(base);

  // Tall post
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 3.1, 8),
    ironMat,
  );
  post.position.y = 1.95;
  post.castShadow = true;
  group.add(post);

  // Arm bracket
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), ironMat);
  arm.position.set(0.24, 3.38, 0);
  group.add(arm);

  // Hanging lantern bulb
  const bulb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.12, 0.34, 6),
    lanternGlowMat,
  );
  bulb.position.set(0.46, 3.16, 0);
  group.add(bulb);

  // Brass cap
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 6), brassMat);
  cap.position.set(0.46, 3.4, 0);
  group.add(cap);

  // Soft warm ground halo decal (prevents heavy multi-pointlight cost while glowing warmly)
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 5.6),
    new THREE.MeshBasicMaterial({
      map: textures.glowHaloMap,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(0.46, 0.035, 0);
  group.add(halo);

  return group;
}

export function createVillageMonument(): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x7c8594,
    roughness: 0.86,
    metalness: 0.05,
  });
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x9fd3f0,
    roughness: 0.18,
    metalness: 0.15,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.65,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffecc2,
    emissive: 0xffae3d,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  // Octagonal basin rim
  const basin = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.3, 0.72, 8),
    stoneMat,
  );
  basin.position.y = 0.36;
  basin.castShadow = true;
  basin.receiveShadow = true;
  group.add(basin);

  // Frozen ice surface
  const ice = new THREE.Mesh(
    new THREE.CylinderGeometry(1.78, 1.78, 0.14, 8),
    iceMat,
  );
  ice.position.y = 0.68;
  group.add(ice);

  // Central pedestal
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.58, 1.85, 8),
    stoneMat,
  );
  column.position.y = 1.48;
  column.castShadow = true;
  group.add(column);

  // Topped snow bowl & warm beacon
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.52, 0.3, 8),
    snowMat,
  );
  cap.position.y = 2.46;
  group.add(cap);

  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), lanternMat);
  globe.position.y = 2.86;
  group.add(globe);

  return group;
}

export interface DrivewayMarkerRefs {
  group: THREE.Group;
  lanternMat: THREE.MeshStandardMaterial;
  flagMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
}

export function createDrivewayMarker(): DrivewayMarkerRefs {
  const group = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({
    color: 0x6b4831,
    roughness: 0.88,
  });
  const boxMat = new THREE.MeshStandardMaterial({
    color: 0xb83830,
    roughness: 0.38,
    metalness: 0.25,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0x99d1ff,
    emissive: 0x4ca6ff,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xf7b93c,
    roughness: 0.4,
  });

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.16), postMat);
  post.position.y = 0.675;
  post.castShadow = true;
  group.add(post);

  const mailbox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.52), boxMat);
  mailbox.position.set(0, 1.26, 0.12);
  mailbox.castShadow = true;
  group.add(mailbox);

  const flagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.12), flagMat);
  flagMesh.position.set(0.2, 1.34, 0.1);
  flagMesh.rotation.x = -0.9;
  group.add(flagMesh);

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    lanternMat,
  );
  lantern.position.set(0, 1.62, 0);
  group.add(lantern);

  // Subtle ground perimeter ring indicating driveway target zone
  const ringGeo = new THREE.RingGeometry(1.75, 1.98, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.set(0, 0.04, 1.65);
  group.add(ringMesh);

  return { group, lanternMat, flagMesh, ringMesh };
}

export function createCocoaPickup(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xd9483b,
    roughness: 0.28,
    metalness: 0.32,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xf2b149,
    roughness: 0.24,
    metalness: 0.82,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e4,
    emissive: 0xffd28a,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });

  const thermos = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.3, 0.85, 14),
    bodyMat,
  );
  thermos.position.y = 0.72;
  thermos.castShadow = true;
  group.add(thermos);

  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.305, 0.305, 0.18, 14),
    copperMat,
  );
  band.position.y = 0.72;
  group.add(band);

  const cupLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.28, 0.24, 14),
    creamMat,
  );
  cupLid.position.y = 1.24;
  group.add(cupLid);

  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1),
    new THREE.MeshBasicMaterial({
      map: textures.glowHaloMap,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.045;
  group.add(halo);

  return group;
}

export function createWoodenFence(length: number): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x74523b,
    roughness: 0.9,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf2f7ff,
    roughness: 0.7,
  });

  const postCount = Math.max(2, Math.round(length / 2.2) + 1);
  const postGeo = new THREE.BoxGeometry(0.18, 0.95, 0.18);
  for (let i = 0; i < postCount; i++) {
    const t = i / (postCount - 1) - 0.5;
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(t * length, 0.475, 0);
    post.castShadow = true;
    group.add(post);
  }

  const railGeo = new THREE.BoxGeometry(length, 0.12, 0.1);
  const topRail = new THREE.Mesh(railGeo, woodMat);
  topRail.position.y = 0.76;
  topRail.castShadow = true;
  group.add(topRail);

  const midRail = new THREE.Mesh(railGeo, woodMat);
  midRail.position.y = 0.42;
  group.add(midRail);

  const snowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(length + 0.08, 0.08, 0.16),
    snowMat,
  );
  snowStrip.position.y = 0.85;
  group.add(snowStrip);

  return group;
}

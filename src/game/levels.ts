export interface TimeOfDayTheme {
  label: string;
  skyHex: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  sunHex: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  rimHex: number;
  rimIntensity: number;
  snowBaseHex: number;
  snowDeepHex: number;
}

export const TIME_THEMES: TimeOfDayTheme[] = [
  {
    label: 'Golden Dusk',
    skyHex: 0x263754,
    fogHex: 0x2a3c5c,
    fogNear: 48,
    fogFar: 118,
    sunHex: 0xffcc8f,
    sunIntensity: 2.35,
    sunPos: [26, 30, 18],
    hemiSkyHex: 0x8eb8e8,
    hemiGroundHex: 0x3b4866,
    hemiIntensity: 1.05,
    rimHex: 0x99c2ff,
    rimIntensity: 0.75,
    snowBaseHex: 0xf4f7ff,
    snowDeepHex: 0xd0e2f7,
  },
  {
    label: 'Crisp Morning',
    skyHex: 0x7ba4cc,
    fogHex: 0x92b8db,
    fogNear: 52,
    fogFar: 122,
    sunHex: 0xfff0d4,
    sunIntensity: 2.55,
    sunPos: [24, 38, 22],
    hemiSkyHex: 0xc2e2ff,
    hemiGroundHex: 0x566982,
    hemiIntensity: 1.15,
    rimHex: 0xd4ebff,
    rimIntensity: 0.65,
    snowBaseHex: 0xf8fbff,
    snowDeepHex: 0xd8e8fa,
  },
  {
    label: 'Starlit Lanterns',
    skyHex: 0x162138,
    fogHex: 0x1a2640,
    fogNear: 45,
    fogFar: 110,
    sunHex: 0xa8c8ff,
    sunIntensity: 1.65,
    sunPos: [-22, 32, 20],
    hemiSkyHex: 0x5c82b8,
    hemiGroundHex: 0x26324a,
    hemiIntensity: 0.9,
    rimHex: 0xffbd73,
    rimIntensity: 0.85,
    snowBaseHex: 0xdde9fa,
    snowDeepHex: 0xb6cdec,
  },
  {
    label: 'Alpine Dawn',
    skyHex: 0x5b6b94,
    fogHex: 0x727da3,
    fogNear: 48,
    fogFar: 116,
    sunHex: 0xffb894,
    sunIntensity: 2.25,
    sunPos: [30, 22, -16],
    hemiSkyHex: 0xf0c2c9,
    hemiGroundHex: 0x454f6b,
    hemiIntensity: 1.05,
    rimHex: 0xaad0ff,
    rimIntensity: 0.7,
    snowBaseHex: 0xfaf2f2,
    snowDeepHex: 0xd6dced,
  },
];

export type CellKind = 'none' | 'snow' | 'deep' | 'golden';

export interface SnowCellSpec {
  gx: number;
  gz: number;
  x: number;
  z: number;
  kind: CellKind;
  drivewayId: number; // -1 if normal road, 0..N if part of a neighbor's driveway
}

export interface ObstacleCircle {
  x: number;
  z: number;
  radius: number;
}

export interface IcePatchSpec {
  x: number;
  z: number;
  radius: number;
}

export interface CabinPlacement {
  x: number;
  z: number;
  rotY: number;
  variant: number;
  scale: number;
}

export interface DrivewaySpec {
  id: number;
  markerX: number;
  markerZ: number;
  markerRotY: number;
  zoneX: number;
  zoneZ: number;
  radius: number;
  neighborName: string;
}

export interface DistrictLevelData {
  shiftNumber: number;
  districtName: string;
  theme: TimeOfDayTheme;
  gridSize: number;
  cellSize: number;
  halfExtent: number;
  timeLimit: number;
  targetPercent: number;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  cells: SnowCellSpec[];
  obstacles: ObstacleCircle[];
  cabins: CabinPlacement[];
  lamps: Array<{ x: number; z: number; rotY: number }>;
  pines: Array<{ x: number; z: number; scale: number }>;
  monuments: Array<{ x: number; z: number }>;
  icePatches: IcePatchSpec[];
  driveways: DrivewaySpec[];
  fences: Array<{ x: number; z: number; length: number; rotY: number }>;
}

const NEIGHBOR_NAMES = [
  "Baker's Porch",
  'Hearth Inn',
  'Woodcarver',
  'Post Office',
  'Clockmaker',
  'Tea Cottage',
];

const DISTRICT_NAMES = ['Maple Square', 'Pinecross Market', 'Lantern Ridge'];

function seededRandom(seedStart: number): () => number {
  let s = seedStart % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildDistrictLevel(shiftNumber: number): DistrictLevelData {
  const layoutIdx = (shiftNumber - 1) % DISTRICT_NAMES.length;
  const districtName = DISTRICT_NAMES[layoutIdx];
  const theme = TIME_THEMES[(shiftNumber - 1) % TIME_THEMES.length];
  const rand = seededRandom(1337 + shiftNumber * 97);

  const gridSize = 36;
  const cellSize = 1.0;
  const halfExtent = (gridSize * cellSize) / 2; // 18m

  const obstacles: ObstacleCircle[] = [];
  const cabins: CabinPlacement[] = [];
  const lamps: Array<{ x: number; z: number; rotY: number }> = [];
  const pines: Array<{ x: number; z: number; scale: number }> = [];
  const monuments: Array<{ x: number; z: number }> = [];
  const icePatches: IcePatchSpec[] = [];
  const driveways: DrivewaySpec[] = [];
  const fences: Array<{ x: number; z: number; length: number; rotY: number }> = [];

  // Perimeter wooden fences framing the cozy village edges cleanly (not indoor walls)
  fences.push(
    { x: -11, z: -18.8, length: 12, rotY: 0 },
    { x: 11, z: -18.8, length: 12, rotY: 0 },
    { x: -11, z: 18.8, length: 12, rotY: 0 },
    { x: 11, z: 18.8, length: 12, rotY: 0 },
    { x: -18.8, z: -10, length: 12, rotY: Math.PI / 2 },
    { x: -18.8, z: 10, length: 12, rotY: Math.PI / 2 },
    { x: 18.8, z: -10, length: 12, rotY: Math.PI / 2 },
    { x: 18.8, z: 10, length: 12, rotY: Math.PI / 2 },
  );

  // Define playable road/plaza mask per district layout
  const isRoadCell = (x: number, z: number): boolean => {
    const ax = Math.abs(x);
    const az = Math.abs(z);

    if (layoutIdx === 0) {
      // Maple Square: Central circular village plaza + 4 cardinal avenues + outer ring road
      const distCenter = Math.hypot(x, z);
      const inPlaza = distCenter <= 6.8 && distCenter >= 2.75;
      const onCross = ax <= 2.9 || az <= 2.9;
      const onOuterLoop =
        (ax >= 11.4 && ax <= 15.8 && az <= 15.8) ||
        (az >= 11.4 && az <= 15.8 && ax <= 15.8);
      return inPlaza || (onCross && ax <= 15.8 && az <= 15.8) || onOuterLoop;
    } else if (layoutIdx === 1) {
      // Pinecross Market: Wide central market avenue + twin side squares + north/south loops
      const mainAve = az <= 3.6 && ax <= 16.0;
      const westSquare = x >= -14.8 && x <= -7.2 && az <= 13.8;
      const eastSquare = x >= 7.2 && x <= 14.8 && az <= 13.8;
      const northSouthConnectors =
        (az >= 10.6 && az <= 14.8 && ax <= 14.8) || (ax <= 2.8 && az <= 14.8);
      return mainAve || westSquare || eastSquare || northSouthConnectors;
    } else {
      // Lantern Ridge: Winding twin plazas + sweeping outer boulevard
      const outerRing =
        (ax >= 10.8 && ax <= 15.8 && az <= 15.8) ||
        (az >= 10.8 && az <= 15.8 && ax <= 15.8);
      const diagPlaza =
        Math.hypot(x + 4.8, z + 4.2) <= 5.4 ||
        Math.hypot(x - 4.8, z - 4.2) <= 5.4;
      const centerBridge = Math.abs(x - z) <= 3.1 && ax <= 12 && az <= 12;
      return outerRing || diagPlaza || centerBridge;
    }
  };

  // Layout-specific landmarks, cabins, lamps, ice patches, and neighbor driveways
  if (layoutIdx === 0) {
    monuments.push({ x: 0, z: 0 });
    obstacles.push({ x: 0, z: 0, radius: 2.35 });

    const quadCabins: CabinPlacement[] = [
      { x: -7.5, z: -7.5, rotY: Math.PI * 0.25, variant: 0, scale: 0.94 },
      { x: 7.5, z: -7.5, rotY: -Math.PI * 0.25, variant: 1, scale: 0.94 },
      { x: -7.5, z: 7.5, rotY: Math.PI * 0.75, variant: 2, scale: 0.94 },
      { x: 7.5, z: 7.5, rotY: -Math.PI * 0.75, variant: 3, scale: 0.94 },
    ];
    for (const c of quadCabins) {
      cabins.push(c);
      obstacles.push({ x: c.x, z: c.z, radius: 2.55 });
    }

    // Driveways right next to the 4 village cabins
    driveways.push(
      {
        id: 0,
        markerX: -10.8,
        markerZ: -7.2,
        markerRotY: -Math.PI / 2,
        zoneX: -12.6,
        zoneZ: -7.2,
        radius: 2.2,
        neighborName: NEIGHBOR_NAMES[0],
      },
      {
        id: 1,
        markerX: 10.8,
        markerZ: -7.2,
        markerRotY: Math.PI / 2,
        zoneX: 12.6,
        zoneZ: -7.2,
        radius: 2.2,
        neighborName: NEIGHBOR_NAMES[1],
      },
      {
        id: 2,
        markerX: -7.2,
        markerZ: 10.8,
        markerRotY: 0,
        zoneX: -7.2,
        zoneZ: 12.6,
        radius: 2.2,
        neighborName: NEIGHBOR_NAMES[2],
      },
      {
        id: 3,
        markerX: 7.2,
        markerZ: 10.8,
        markerRotY: 0,
        zoneX: 7.2,
        zoneZ: 12.6,
        radius: 2.2,
        neighborName: NEIGHBOR_NAMES[3],
      },
    );

    lamps.push(
      { x: -4.2, z: -4.2, rotY: Math.PI * 0.25 },
      { x: 4.2, z: -4.2, rotY: -Math.PI * 0.25 },
      { x: -4.2, z: 4.2, rotY: Math.PI * 0.75 },
      { x: 4.2, z: 4.2, rotY: -Math.PI * 0.75 },
      { x: -16.6, z: -16.6, rotY: Math.PI * 0.25 },
      { x: 16.6, z: -16.6, rotY: -Math.PI * 0.25 },
      { x: -16.6, z: 16.6, rotY: Math.PI * 0.75 },
      { x: 16.6, z: 16.6, rotY: -Math.PI * 0.75 },
    );

    icePatches.push(
      { x: 0, z: -13.6, radius: 2.4 },
      { x: 13.6, z: 0, radius: 2.4 },
      { x: -13.6, z: 2.5, radius: 2.1 },
    );
  } else if (layoutIdx === 1) {
    // Pinecross Market cabins tucked in the 4 inner blocks
    const marketCabins: CabinPlacement[] = [
      { x: -4.8, z: -7.2, rotY: 0, variant: 1, scale: 0.88 },
      { x: 4.8, z: -7.2, rotY: 0, variant: 2, scale: 0.88 },
      { x: -4.8, z: 7.2, rotY: Math.PI, variant: 3, scale: 0.88 },
      { x: 4.8, z: 7.2, rotY: Math.PI, variant: 0, scale: 0.88 },
    ];
    for (const c of marketCabins) {
      cabins.push(c);
      obstacles.push({ x: c.x, z: c.z, radius: 2.35 });
    }

    driveways.push(
      {
        id: 0,
        markerX: -15.6,
        markerZ: -7.0,
        markerRotY: Math.PI / 2,
        zoneX: -13.4,
        zoneZ: -7.0,
        radius: 2.2,
        neighborName: NEIGHBOR_NAMES[4],
      },
      {
        id: 1,
        markerX: 15.6,
        markerZ: -7.0,
        markerRotY: -Math.PI / 2,
        zoneX: 13.4,
        zoneZ: -7.0,
        radius: 2.2,
        neighborName: NEIGHBOR_NAMES[5],
      },
      {
        id: 2,
        markerX: -15.6,
        markerZ: 7.0,
        markerRotY: Math.PI / 2,
        zoneX: -13.4,
        zoneZ: 7.0,
        radius: 2.2,
        neighborName: NEIGHBOR_NAMES[0],
      },
      {
        id: 3,
        markerX: 15.6,
        markerZ: 7.0,
        markerRotY: -Math.PI / 2,
        zoneX: 13.4,
        zoneZ: 7.0,
        radius: 2.2,
        neighborName: NEIGHBOR_NAMES[1],
      },
    );

    lamps.push(
      { x: -6.8, z: -4.1, rotY: 0 },
      { x: 6.8, z: -4.1, rotY: 0 },
      { x: -6.8, z: 4.1, rotY: Math.PI },
      { x: 6.8, z: 4.1, rotY: Math.PI },
      { x: 0, z: -15.8, rotY: 0 },
      { x: 0, z: 15.8, rotY: Math.PI },
    );

    icePatches.push(
      { x: -11.0, z: 0, radius: 2.6 },
      { x: 11.0, z: 0, radius: 2.6 },
      { x: 0, z: 12.6, radius: 2.2 },
    );
  } else {
    // Lantern Ridge: Cabins in opposing corners & twin center squares
    const ridgeCabins: CabinPlacement[] = [
      { x: 6.2, z: -6.2, rotY: -Math.PI * 0.25, variant: 2, scale: 0.96 },
      { x: -6.2, z: 6.2, rotY: Math.PI * 0.75, variant: 0, scale: 0.96 },
    ];
    for (const c of ridgeCabins) {
      cabins.push(c);
      obstacles.push({ x: c.x, z: c.z, radius: 2.65 });
    }
    monuments.push({ x: -4.8, z: -4.2 }, { x: 4.8, z: 4.2 });
    obstacles.push(
      { x: -4.8, z: -4.2, radius: 2.25 },
      { x: 4.8, z: 4.2, radius: 2.25 },
    );

    driveways.push(
      {
        id: 0,
        markerX: 9.6,
        markerZ: -6.2,
        markerRotY: Math.PI / 2,
        zoneX: 12.4,
        zoneZ: -6.2,
        radius: 2.3,
        neighborName: NEIGHBOR_NAMES[2],
      },
      {
        id: 1,
        markerX: -9.6,
        markerZ: 6.2,
        markerRotY: -Math.PI / 2,
        zoneX: -12.4,
        zoneZ: 6.2,
        radius: 2.3,
        neighborName: NEIGHBOR_NAMES[3],
      },
      {
        id: 2,
        markerX: 0,
        markerZ: -16.6,
        markerRotY: 0,
        zoneX: 0,
        zoneZ: -13.6,
        radius: 2.3,
        neighborName: NEIGHBOR_NAMES[4],
      },
      {
        id: 3,
        markerX: 0,
        markerZ: 16.6,
        markerRotY: Math.PI,
        zoneX: 0,
        zoneZ: 13.6,
        radius: 2.3,
        neighborName: NEIGHBOR_NAMES[5],
      },
    );

    lamps.push(
      { x: 0, z: 0, rotY: 0 },
      { x: -16.5, z: -16.5, rotY: Math.PI * 0.25 },
      { x: 16.5, z: 16.5, rotY: -Math.PI * 0.75 },
      { x: 16.5, z: -16.5, rotY: -Math.PI * 0.25 },
      { x: -16.5, z: 16.5, rotY: Math.PI * 0.75 },
    );
    obstacles.push({ x: 0, z: 0, radius: 0.45 });

    icePatches.push(
      { x: -13.2, z: -13.2, radius: 2.5 },
      { x: 13.2, z: 13.2, radius: 2.5 },
      { x: 13.2, z: -2.0, radius: 2.2 },
    );
  }

  // Add street lamp post colliders
  for (const l of lamps) {
    if (Math.hypot(l.x, l.z) > 0.5) {
      obstacles.push({ x: l.x, z: l.z, radius: 0.45 });
    }
  }

  // Add cozy decorative interior pines on non-road green islands
  for (let i = 0; i < 36; i++) {
    const px = (rand() * 2 - 1) * 16.8;
    const pz = (rand() * 2 - 1) * 16.8;
    if (isRoadCell(px, pz)) continue;
    let blocked = false;
    for (const obs of obstacles) {
      if (Math.hypot(px - obs.x, pz - obs.z) < obs.radius + 1.8) {
        blocked = true;
        break;
      }
    }
    for (const p of pines) {
      if (Math.hypot(px - p.x, pz - p.z) < 2.2) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      const sc = 0.75 + rand() * 0.5;
      pines.push({ x: px, z: pz, scale: sc });
      obstacles.push({ x: px, z: pz, radius: 0.75 * sc });
    }
  }

  // Also add scenic outer village cabins just beyond the perimeter fences for cozy backdrop depth
  const outerCabins: CabinPlacement[] = [
    { x: -23.5, z: -14.5, rotY: Math.PI * 0.35, variant: 0, scale: 1.05 },
    { x: 23.5, z: -12.5, rotY: -Math.PI * 0.4, variant: 2, scale: 1.0 },
    { x: -22.5, z: 14.0, rotY: Math.PI * 0.65, variant: 1, scale: 1.08 },
    { x: 24.0, z: 13.5, rotY: -Math.PI * 0.65, variant: 3, scale: 0.96 },
    { x: -3.5, z: -24.0, rotY: 0.1, variant: 1, scale: 1.02 },
    { x: 6.5, z: 24.0, rotY: Math.PI - 0.12, variant: 2, scale: 1.04 },
  ];
  cabins.push(...outerCabins);

  // Build snow cell grid on every unobstructed road/plaza cell
  const cells: SnowCellSpec[] = [];
  const deepChance = Math.min(0.28, 0.11 + (shiftNumber - 1) * 0.035);
  const goldenChance = 0.025;

  // Deterministic smooth clusters for deep drifts
  const driftCenters: Array<{ x: number; z: number; r: number }> = [];
  const driftCount = 6 + Math.min(8, shiftNumber * 2);
  for (let i = 0; i < driftCount; i++) {
    driftCenters.push({
      x: (rand() * 2 - 1) * 14.5,
      z: (rand() * 2 - 1) * 14.5,
      r: 2.0 + rand() * 2.1,
    });
  }

  const spawnX = layoutIdx === 0 ? 0 : layoutIdx === 1 ? 0 : -13.4;
  const spawnZ = layoutIdx === 0 ? 13.6 : layoutIdx === 1 ? 0 : 0;
  const spawnYaw = layoutIdx === 0 ? -Math.PI / 2 : 0;

  for (let gz = 0; gz < gridSize; gz++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const x = -halfExtent + (gx + 0.5) * cellSize;
      const z = -halfExtent + (gz + 0.5) * cellSize;
      if (!isRoadCell(x, z)) continue;

      // Skip cells overlapping static obstacles
      let overlapsObstacle = false;
      for (const obs of obstacles) {
        if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + 0.35) {
          overlapsObstacle = true;
          break;
        }
      }
      if (overlapsObstacle) continue;

      // Clear small starting pad right under the truck so the player sees clean cobbles at spawn
      if (Math.hypot(x - spawnX, z - spawnZ) < 1.85) continue;

      let drivewayId = -1;
      for (const dw of driveways) {
        if (Math.hypot(x - dw.zoneX, z - dw.zoneZ) <= dw.radius) {
          drivewayId = dw.id;
          break;
        }
      }

      let kind: CellKind = 'snow';
      let nearDrift = false;
      for (const dc of driftCenters) {
        if (Math.hypot(x - dc.x, z - dc.z) <= dc.r) {
          nearDrift = true;
          break;
        }
      }

      const roll = rand();
      if (roll < goldenChance) {
        kind = 'golden';
      } else if (nearDrift || roll < deepChance * 0.45) {
        kind = 'deep';
      }

      cells.push({
        gx,
        gz,
        x,
        z,
        kind,
        drivewayId,
      });
    }
  }

  // Comfortable cozy shift timer (generous on shift 1, steadily tighter on higher shifts)
  const timeLimit = Math.max(62, 95 - (shiftNumber - 1) * 4);
  const targetPercent = Math.min(92, 82 + Math.floor((shiftNumber - 1) * 2));

  return {
    shiftNumber,
    districtName,
    theme,
    gridSize,
    cellSize,
    halfExtent,
    timeLimit,
    targetPercent,
    spawnX,
    spawnZ,
    spawnYaw,
    cells,
    obstacles,
    cabins,
    lamps,
    pines,
    monuments,
    icePatches,
    driveways,
    fences,
  };
}

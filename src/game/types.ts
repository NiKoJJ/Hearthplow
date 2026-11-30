export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'shop'
  | 'shift_complete'
  | 'game_over';

export type UpgradeId =
  | 'bladeWidth'
  | 'engineTorque'
  | 'turboBoiler'
  | 'comboFurnace'
  | 'snowChains'
  | 'saltSpreader';

export type UpgradeLevels = Record<UpgradeId, number>;

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  shortTag: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  formatStat: (level: number) => string;
}

export const UPGRADE_CATALOG: UpgradeDef[] = [
  {
    id: 'bladeWidth',
    name: 'Wide Steel Blade',
    shortTag: 'Swath',
    description: 'Extends angled plow wings to carve wider snow lanes per pass.',
    maxLevel: 5,
    baseCost: 80,
    costMultiplier: 1.75,
    formatStat: (lvl) => `${(2.4 + lvl * 0.42).toFixed(1)}m blade`,
  },
  {
    id: 'engineTorque',
    name: 'Alpine V8 Torque',
    shortTag: 'Speed',
    description: 'Boosts cruising speed and powers smoothly through deep drifts.',
    maxLevel: 5,
    baseCost: 90,
    costMultiplier: 1.75,
    formatStat: (lvl) => `${Math.round(100 + lvl * 14)}% drive`,
  },
  {
    id: 'turboBoiler',
    name: 'Steam Turbo Boiler',
    shortTag: 'Boost',
    description: 'Faster boost recharge and a wider snow-blasting turbo wake.',
    maxLevel: 5,
    baseCost: 110,
    costMultiplier: 1.8,
    formatStat: (lvl) => `${(1.0 + lvl * 0.22).toFixed(1)}x thrust`,
  },
  {
    id: 'comboFurnace',
    name: 'Combo Hearth',
    shortTag: 'Combo',
    description: 'Raises max multiplier cap and keeps your combo chain burning longer.',
    maxLevel: 5,
    baseCost: 120,
    costMultiplier: 1.85,
    formatStat: (lvl) => `Max x${5 + lvl}`,
  },
  {
    id: 'snowChains',
    name: 'Gripped Snow Chains',
    shortTag: 'Grip',
    description: 'Tighter cornering and steady traction over slippery ice patches.',
    maxLevel: 5,
    baseCost: 75,
    costMultiplier: 1.7,
    formatStat: (lvl) => `${Math.round(55 + lvl * 9)}% ice grip`,
  },
  {
    id: 'saltSpreader',
    name: 'Heated Salt Hopper',
    shortTag: 'Melt',
    description: 'Scatters warm salt behind you to melt stray snow and boost coin payout.',
    maxLevel: 5,
    baseCost: 130,
    costMultiplier: 1.85,
    formatStat: (lvl) => (lvl === 0 ? 'Inactive' : `+${lvl * 15}% coins`),
  },
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return Math.round((def.baseCost * Math.pow(def.costMultiplier, currentLevel)) / 5) * 5;
}

export const INITIAL_UPGRADES: UpgradeLevels = {
  bladeWidth: 0,
  engineTorque: 0,
  turboBoiler: 0,
  comboFurnace: 0,
  snowChains: 0,
  saltSpreader: 0,
};

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  x: number; // viewport px
  y: number; // viewport px
  tone: 'amber' | 'ice' | 'sage' | 'gold';
  createdAt: number;
}

export interface ShiftSummary {
  shiftNumber: number;
  districtName: string;
  clearedPercent: number;
  targetPercent: number;
  timeRemaining: number;
  snowCoinsEarned: number;
  timeBonus: number;
  spotlessBonus: number;
  drivewaysCleared: number;
  totalDriveways: number;
  bestCombo: number;
  passed: boolean;
}

export type CameraZoomPreset = 'cozy' | 'wide' | 'close';

export interface HudSnapshot {
  phase: GamePhase;
  shiftNumber: number;
  districtName: string;
  timeOfDayLabel: string;
  coins: number;
  totalScore: number;
  clearedPercent: number;
  targetPercent: number;
  timeRemaining: number;
  timeTotal: number;
  comboMultiplier: number;
  comboMax: number;
  comboProgress: number; // 0..1 progress to next multiplier
  comboTimerRatio: number; // 0..1 remaining decay time
  comboStreakCount: number;
  boostCharge: number; // 0..1
  isBoosting: boolean;
  onIce: boolean;
  drivewaysCleared: number;
  totalDriveways: number;
  upgrades: UpgradeLevels;
  muted: boolean;
  cameraZoom: CameraZoomPreset;
  canAffordAnyUpgrade: boolean;
  lastShiftSummary: ShiftSummary | null;
  activeSquallWarning: boolean;
}

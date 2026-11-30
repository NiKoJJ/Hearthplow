import { useCallback, useEffect, useRef, useState } from 'react';
import { SnowPlowEngine } from './game/SnowPlowEngine';
import {
  CameraZoomPreset,
  FloatingCallout,
  HudSnapshot,
  INITIAL_UPGRADES,
  UpgradeId,
} from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';
import { UpgradeModal } from './components/UpgradeModal';
import { PauseOverlay } from './components/PauseOverlay';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  shiftNumber: 1,
  districtName: 'Maple Square',
  timeOfDayLabel: 'Golden Dusk',
  coins: 0,
  totalScore: 0,
  clearedPercent: 0,
  targetPercent: 82,
  timeRemaining: 95,
  timeTotal: 95,
  comboMultiplier: 1,
  comboMax: 5,
  comboProgress: 0,
  comboTimerRatio: 0,
  comboStreakCount: 0,
  boostCharge: 1,
  isBoosting: false,
  onIce: false,
  drivewaysCleared: 0,
  totalDriveways: 4,
  upgrades: INITIAL_UPGRADES,
  muted: false,
  cameraZoom: 'cozy',
  canAffordAnyUpgrade: false,
  lastShiftSummary: null,
  activeSquallWarning: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnowPlowEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);
  const [contextLost, setContextLost] = useState(false);

  // Mount isolated Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SnowPlowEngine(mount, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onCallout: (callout) => {
        setCallouts((prev) => [...prev.slice(-5), callout]);
        window.setTimeout(() => {
          setCallouts((prev) => prev.filter((item) => item.id !== callout.id));
        }, 1250);
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startNewGame();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setPaused(true);
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
  }, []);

  const handleOpenGarage = useCallback(() => {
    engineRef.current?.openGarageShop();
  }, []);

  const handleCloseGarage = useCallback(() => {
    engineRef.current?.closeGarageShop();
  }, []);

  const handleBuyUpgrade = useCallback((id: UpgradeId) => {
    engineRef.current?.buyUpgrade(id);
  }, []);

  const handleNextShift = useCallback(() => {
    engineRef.current?.startNextShift();
  }, []);

  const handleRetryShift = useCallback(() => {
    engineRef.current?.retryCurrentShift();
  }, []);

  const handleSelectZoom = useCallback((preset: CameraZoomPreset) => {
    engineRef.current?.setCameraZoom(preset);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#131b2b]">
      {/* Dedicated isolated WebGL canvas mount (never re-rendered by React HUD updates) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Hearthplow 3D isometric snow-plowing viewport"
      />

      {/* Graceful WebGL context-lost fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#131b2b]/95 p-6">
          <div className="max-w-md rounded-2xl bg-[#1a253a] border border-white/15 p-6 text-center">
            <h2
              className="text-xl font-bold text-[#f7faff]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Graphics Context Paused
            </h2>
            <p className="mt-2 text-sm text-[#b9cbe3]">
              The 3D viewport was temporarily suspended by the browser. Reloading restores your winter village.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 h-10 px-5 rounded-lg bg-[#f59e0b] text-[#121826] font-semibold text-sm cursor-pointer"
            >
              Reload Viewport
            </button>
          </div>
        </div>
      )}

      {/* Title Screen over live orbiting 3D village */}
      {hud.phase === 'title' && (
        <TitleOverlay
          muted={hud.muted}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active Playing HUD */}
      {hud.phase !== 'title' && (
        <GameHud
          hud={hud}
          callouts={callouts}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onOpenGarage={handleOpenGarage}
          onSelectZoom={handleSelectZoom}
        />
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && (
        <PauseOverlay
          hud={hud}
          onResume={handleResume}
          onOpenGarage={handleOpenGarage}
          onRestartShift={handleRetryShift}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Mid-shift Garage Shop */}
      {hud.phase === 'shop' && (
        <UpgradeModal
          hud={hud}
          mode="shop"
          onBuyUpgrade={handleBuyUpgrade}
          onContinue={handleCloseGarage}
          onClose={handleCloseGarage}
        />
      )}

      {/* Shift Complete Payout & Upgrades */}
      {hud.phase === 'shift_complete' && (
        <UpgradeModal
          hud={hud}
          mode="shift_complete"
          onBuyUpgrade={handleBuyUpgrade}
          onContinue={handleNextShift}
        />
      )}

      {/* Shift Failed / Retry with Upgrades */}
      {hud.phase === 'game_over' && (
        <UpgradeModal
          hud={hud}
          mode="game_over"
          onBuyUpgrade={handleBuyUpgrade}
          onContinue={handleRetryShift}
          onRetry={handleRetryShift}
        />
      )}
    </main>
  );
}

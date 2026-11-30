import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  CameraZoomPreset,
  FloatingCallout,
  HudSnapshot,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  callouts: FloatingCallout[];
  onPause: () => void;
  onToggleMute: () => void;
  onOpenGarage: () => void;
  onSelectZoom: (preset: CameraZoomPreset) => void;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.ceil(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function GameHud({
  hud,
  callouts,
  onPause,
  onToggleMute,
  onOpenGarage,
  onSelectZoom,
}: GameHudProps) {
  const [dockOpen, setDockOpen] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat && hud.phase === 'playing') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase]);

  const pctRounded = Math.min(100, Math.floor(hud.clearedPercent));
  const goalReached = hud.clearedPercent >= hud.targetPercent;
  const lowTime = hud.timeRemaining <= 15;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Floating world-projected callouts */}
      {callouts.map((c) => {
        const toneColor =
          c.tone === 'amber'
            ? 'text-[#fbbf24]'
            : c.tone === 'sage'
              ? 'text-[#6ee7b7]'
              : c.tone === 'gold'
                ? 'text-[#fde047]'
                : 'text-[#bae6fd]';
        return (
          <div
            key={c.id}
            style={{
              transform: `translate3d(${c.x}px, ${c.y}px, 0) translate(-50%, -100%)`,
            }}
            className="fixed left-0 top-0 pointer-events-none transition-transform duration-300 ease-out"
          >
            <div className="text-center drop-shadow-[0_2px_6px_rgba(10,15,26,0.92)]">
              <div className={`text-sm font-bold tracking-tight ${toneColor}`}>
                {c.text}
              </div>
              {c.subtext && (
                <div className="text-[11px] font-medium text-[#e6effa]">
                  {c.subtext}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* TOP-LEFT CLUSTER: District Progress & Shift Clock */}
      <div className="fixed top-4 left-4 md:top-5 md:left-5 bg-[#121a29]/90 border border-white/14 rounded-xl px-4 py-3 min-w-[235px] max-w-[290px] shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-between gap-4 text-xs text-[#a9bdd8]">
          <span className="truncate font-medium">
            Shift {hud.shiftNumber} · {hud.districtName}
          </span>
          <span className="shrink-0 text-[#cbd9ec]/80">{hud.timeOfDayLabel}</span>
        </div>

        <div className="mt-2 flex items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono tabular-nums text-2xl font-bold text-[#f7faff]">
              {pctRounded}%
            </span>
            <span className="text-xs text-[#9fb3cf]">
              / {hud.targetPercent}% cleared
            </span>
          </div>
          <div
            className={`font-mono tabular-nums text-lg font-semibold ${
              lowTime ? 'text-[#fb7185]' : 'text-[#fde68a]'
            }`}
          >
            {formatClock(hud.timeRemaining)}
          </div>
        </div>

        {/* Snow Clearing Progress Bar with Goal Marker */}
        <div className="relative mt-2 h-2 rounded-full bg-white/12 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[transform] duration-150 origin-left ${
              goalReached ? 'bg-[#4ade80]' : 'bg-[#7dd3fc]'
            }`}
            style={{
              transform: `scaleX(${Math.min(1, hud.clearedPercent / 100)})`,
            }}
          />
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-[#f59e0b]"
            style={{ left: `${hud.targetPercent}%` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-[#a9bdd8]">
          <span className="tabular-nums">
            Driveways {hud.drivewaysCleared}/{hud.totalDriveways}
          </span>
          {goalReached ? (
            <span className="text-[#4ade80] font-semibold">
              Goal Met · Bonus Active
            </span>
          ) : hud.activeSquallWarning ? (
            <span className="text-[#bae6fd] font-medium">Flurry Incoming</span>
          ) : hud.onIce ? (
            <span className="text-[#93c5fd] font-medium">Slippery Ice</span>
          ) : (
            <span>Clear to {hud.targetPercent}%</span>
          )}
        </div>
      </div>

      {/* TOP-RIGHT CLUSTER: Coins, Flow Combo & Utility Buttons */}
      <div className="fixed top-4 right-4 md:top-5 md:right-5 flex items-start gap-2.5">
        {/* Coins & Combo Readout */}
        <div className="bg-[#121a29]/90 border border-white/14 rounded-xl px-4 py-2.5 flex items-center gap-5 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
          <div className="text-right">
            <div className="text-[11px] text-[#9fb3cf]">Snow Coins</div>
            <div className="font-mono tabular-nums text-xl font-bold text-[#fbbf24]">
              {hud.coins.toLocaleString()}
            </div>
          </div>

          <div className="w-px h-8 bg-white/12" aria-hidden="true" />

          <div className="min-w-[78px]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-[#9fb3cf]">Combo</span>
              <span
                className={`font-mono tabular-nums text-xl font-bold ${
                  hud.comboMultiplier >= 4
                    ? 'text-[#fbbf24]'
                    : hud.comboMultiplier > 1
                      ? 'text-[#7dd3fc]'
                      : 'text-[#cbd9ec]'
                }`}
              >
                x{hud.comboMultiplier}
              </span>
            </div>
            {/* Combo decay bar */}
            <div className="mt-1 h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
              <div
                className={`h-full rounded-full origin-left ${
                  hud.comboMultiplier >= 4 ? 'bg-[#f59e0b]' : 'bg-[#38bdf8]'
                }`}
                style={{
                  transform: `scaleX(${
                    hud.comboMultiplier > 1
                      ? Math.max(0, hud.comboTimerRatio)
                      : hud.comboProgress
                  })`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Audio & Pause Icon Buttons */}
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto w-11 h-11 rounded-xl bg-[#121a29]/90 border border-white/14 flex items-center justify-center text-[#e2ecf9] hover:bg-[#1c283d] transition-colors cursor-pointer"
        >
          {hud.muted ? (
            <VolumeX className="w-5 h-5 text-[#f59e0b]" />
          ) : (
            <Volume2 className="w-5 h-5 text-[#e2ecf9]" />
          )}
        </button>

        <button
          type="button"
          onClick={onPause}
          aria-label="Pause shift"
          className="pointer-events-auto w-11 h-11 rounded-xl bg-[#121a29]/90 border border-white/14 flex items-center justify-center text-[#e2ecf9] hover:bg-[#1c283d] transition-colors cursor-pointer"
        >
          <Pause className="w-5 h-5" />
        </button>
      </div>

      {/* UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK */}
      <div
        className={`fixed left-1/2 bottom-4 -translate-x-1/2 flex flex-col items-center transition-transform duration-200 ease-out max-w-[94vw] ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-26px)]'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          aria-label={dockOpen ? 'Hide controls' : 'Show controls'}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#121a29]/90 border border-b-0 border-white/14 text-[11px] font-medium text-[#b9cbe3] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Dock (H)</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Dock (H)</span>
            </>
          )}
        </button>

        <div className="pointer-events-auto bg-[#121a29]/92 border border-white/15 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-center gap-4 md:gap-5 shadow-[0_12px_32px_rgba(0,0,0,0.4)]">
          {/* Turbo Gauge */}
          <div className="flex items-center gap-2.5 min-w-[150px]">
            <span className="text-xs font-semibold text-[#e6effa] whitespace-nowrap">
              Turbo
            </span>
            <div className="flex-1 h-2.5 rounded-full bg-white/12 overflow-hidden min-w-[84px]">
              <div
                className={`h-full rounded-full origin-left ${
                  hud.isBoosting ? 'bg-[#fbbf24]' : 'bg-[#f59e0b]'
                }`}
                style={{ transform: `scaleX(${hud.boostCharge})` }}
              />
            </div>
            <span className="font-mono text-[11px] text-[#9fb3cf] whitespace-nowrap">
              Space
            </span>
          </div>

          <div className="hidden sm:block w-px h-6 bg-white/12" aria-hidden="true" />

          {/* Camera Zoom Segmented Selector */}
          <div
            role="group"
            aria-label="Camera zoom"
            className="flex items-center gap-1 bg-white/6 p-1 rounded-lg"
          >
            {(['close', 'cozy', 'wide'] as CameraZoomPreset[]).map((preset) => {
              const active = hud.cameraZoom === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectZoom(preset)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2a3954] text-white'
                      : 'text-[#a9bdd8] hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="hidden sm:block w-px h-6 bg-white/12" aria-hidden="true" />

          {/* Garage Upgrade Button */}
          <button
            type="button"
            onClick={onOpenGarage}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hud.canAffordAnyUpgrade
                ? 'bg-[#f59e0b] text-[#121826] hover:bg-[#fbbf24]'
                : 'bg-[#1f2b42] text-[#e6effa] hover:bg-[#2a3954] border border-white/10'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>
              {hud.canAffordAnyUpgrade ? 'Garage · Upgrade Ready' : 'Garage (U)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { Play, RotateCcw, Volume2, VolumeX, Wrench } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface PauseOverlayProps {
  hud: HudSnapshot;
  onResume: () => void;
  onOpenGarage: () => void;
  onRestartShift: () => void;
  onToggleMute: () => void;
}

export function PauseOverlay({
  hud,
  onResume,
  onOpenGarage,
  onRestartShift,
  onToggleMute,
}: PauseOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0d1320]/76">
      <div className="w-full max-w-sm rounded-2xl bg-[#141d2e] border border-white/15 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
        <div className="text-xs font-medium text-[#9fb3cf]">
          Shift {hud.shiftNumber} · {hud.districtName}
        </div>
        <h2
          className="mt-1 text-2xl font-bold text-[#f7faff]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Shift Paused
        </h2>
        <p className="mt-1 text-sm text-[#aebfd8]">
          {Math.round(hud.clearedPercent)}% cleared · {hud.coins.toLocaleString()} Snow Coins banked.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full h-11 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#121826] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Shift</span>
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="w-full h-11 px-4 rounded-xl bg-[#1e2a42] hover:bg-[#283754] border border-white/10 text-[#f2f6fb] font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Wrench className="w-4 h-4 text-[#f59e0b]" />
            <span>Open Garage Upgrades</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="w-full h-11 px-4 rounded-xl bg-[#1e2a42] hover:bg-[#283754] border border-white/10 text-[#f2f6fb] font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {hud.muted ? (
              <VolumeX className="w-4 h-4 text-[#f59e0b]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#7dd3fc]" />
            )}
            <span>{hud.muted ? 'Unmute Sound' : 'Mute Sound'}</span>
          </button>

          <button
            type="button"
            onClick={onRestartShift}
            className="w-full h-11 px-4 rounded-xl bg-transparent hover:bg-white/8 border border-white/10 text-[#cbd9ec] font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Current Shift</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { ArrowRight, Check, RotateCcw, Wrench, X } from 'lucide-react';
import {
  HudSnapshot,
  UPGRADE_CATALOG,
  UpgradeId,
  getUpgradeCost,
} from '../game/types';

interface UpgradeModalProps {
  hud: HudSnapshot;
  mode: 'shop' | 'shift_complete' | 'game_over';
  onBuyUpgrade: (id: UpgradeId) => void;
  onContinue: () => void;
  onRetry?: () => void;
  onClose?: () => void;
}

export function UpgradeModal({
  hud,
  mode,
  onBuyUpgrade,
  onContinue,
  onRetry,
  onClose,
}: UpgradeModalProps) {
  const summary = hud.lastShiftSummary;

  const heading =
    mode === 'shift_complete'
      ? `Shift ${summary?.shiftNumber ?? hud.shiftNumber} Complete`
      : mode === 'game_over'
        ? `Snowed In · Shift ${summary?.shiftNumber ?? hud.shiftNumber}`
        : 'Alpine Garage';

  const subtitle =
    mode === 'shift_complete' && summary
      ? `${summary.districtName} cleared to ${Math.round(summary.clearedPercent)}% · Spend Snow Coins before the next snowstorm.`
      : mode === 'game_over' && summary
        ? `Cleared ${Math.round(summary.clearedPercent)}% of ${summary.targetPercent}% required. Tune your plow with earned coins and try again.`
        : 'Shift clock paused · Invest your Snow Coins in hardware upgrades.';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 md:p-6 bg-[#0d1320]/78">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#141d2e] border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.55)] p-6 md:p-7">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#9fb3cf]">
              <Wrench className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>Hearthplow Workshop</span>
              <span aria-hidden="true">·</span>
              <span>{hud.districtName}</span>
            </div>
            <h2
              className="mt-1 text-2xl md:text-3xl font-bold text-[#f7faff] tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {heading}
            </h2>
            <p className="mt-1 text-sm text-[#b9cbe3]">{subtitle}</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-[#9fb3cf]">Available Coins</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#fbbf24]">
                {hud.coins.toLocaleString()}
              </div>
            </div>
            {mode === 'shop' && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close garage"
                className="w-10 h-10 rounded-lg bg-white/8 hover:bg-white/14 flex items-center justify-center text-[#e2ecf9] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Shift Payout Summary Strip (only on shift end) */}
        {(mode === 'shift_complete' || mode === 'game_over') && summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-white/10">
            <div>
              <div className="text-xs text-[#9fb3cf]">Snow Cleared</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-bold text-[#f7faff]">
                {Math.round(summary.clearedPercent)}%
                <span className="text-xs font-normal text-[#9fb3cf]">
                  {' '}
                  / {summary.targetPercent}%
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9fb3cf]">Best Combo</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-bold text-[#7dd3fc]">
                x{summary.bestCombo}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9fb3cf]">Driveways</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-bold text-[#6ee7b7]">
                {summary.drivewaysCleared}/{summary.totalDriveways}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9fb3cf]">Shift Bonuses</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-bold text-[#fbbf24]">
                +{(summary.timeBonus + summary.spotlessBonus).toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {/* 6 Truck Upgrades Grid */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {UPGRADE_CATALOG.map((def) => {
            const level = hud.upgrades[def.id];
            const isMax = level >= def.maxLevel;
            const cost = isMax ? 0 : getUpgradeCost(def, level);
            const canAfford = !isMax && hud.coins >= cost;

            return (
              <div
                key={def.id}
                className="rounded-xl bg-[#1a253a] border border-white/10 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#f7faff]">
                      {def.name}
                    </h3>
                    <span className="font-mono tabular-nums text-xs text-[#9fb3cf]">
                      Lv {level}/{def.maxLevel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#aebfd8] leading-relaxed">
                    {def.description}
                  </p>
                </div>

                <div>
                  {/* Level pips */}
                  <div className="flex items-center gap-1.5 mb-3">
                    {Array.from({ length: def.maxLevel }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${
                          i < level ? 'bg-[#f59e0b]' : 'bg-white/12'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-mono tabular-nums text-[#cbd9ec]">
                      {def.formatStat(level)}
                      {!isMax && (
                        <span className="text-[#fbbf24]">
                          {' '}
                          → {def.formatStat(level + 1)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isMax || !canAfford}
                      onClick={() => onBuyUpgrade(def.id)}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isMax
                          ? 'bg-white/8 text-[#6ee7b7] cursor-default'
                          : canAfford
                            ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#121826] cursor-pointer'
                            : 'bg-white/8 text-[#7c90ad] cursor-not-allowed'
                      }`}
                    >
                      {isMax ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Maxed</span>
                        </>
                      ) : (
                        <span className="font-mono tabular-nums">
                          {cost.toLocaleString()} Coins
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#9fb3cf]">
            Total Career Score:{' '}
            <span className="font-mono tabular-nums font-semibold text-[#e2ecf9]">
              {hud.totalScore.toLocaleString()}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {mode === 'game_over' && onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#121826] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry Shift {hud.shiftNumber}</span>
              </button>
            )}

            {mode === 'shift_complete' && (
              <button
                type="button"
                onClick={onContinue}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#121826] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Start Shift {hud.shiftNumber + 1}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {mode === 'shop' && (
              <button
                type="button"
                onClick={onContinue}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#121826] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Resume Plowing</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

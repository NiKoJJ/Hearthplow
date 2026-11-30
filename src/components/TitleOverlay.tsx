import { Volume2, VolumeX } from 'lucide-react';

interface TitleOverlayProps {
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  muted,
  onStart,
  onToggleMute,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Soft edge vignette scrim for legible typography while keeping center 3D village open */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 52% 46%, rgba(16,24,39,0.08) 0%, rgba(16,24,39,0.46) 62%, rgba(12,18,30,0.82) 100%)',
        }}
      />

      {/* Top row: quiet alpine location line + mute button */}
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium tracking-wide text-[#d4e2f4]/80">
          Alpine Winter District · Isometric Snow-Plowing
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          className="pointer-events-auto inline-flex items-center gap-2 h-10 px-3.5 rounded-lg bg-[#141c2b]/90 border border-white/15 text-xs font-medium text-[#e6effa] hover:bg-[#1d283d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-[#f59e0b]" /> : <Volume2 className="w-4 h-4 text-[#f59e0b]" />}
          <span>{muted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      </div>

      {/* Bottom-left anchored bespoke SVG emblem lockup + single dominant Start CTA (leaves center-right 3D diorama wide open) */}
      <div className="max-w-lg pb-2">
        <div className="flex items-center gap-4 mb-3">
          {/* Bespoke inline SVG Snowplow + Hearth Emblem */}
          <svg
            width="58"
            height="58"
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0 drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
          >
            <rect
              x="4"
              y="4"
              width="56"
              height="56"
              rx="14"
              fill="#151E30"
              stroke="#F59E0B"
              strokeOpacity="0.45"
              strokeWidth="2"
            />
            {/* Warm golden alpine sun arc */}
            <circle cx="44" cy="20" r="8" fill="#F59E0B" fillOpacity="0.22" />
            <circle cx="44" cy="20" r="4.5" fill="#FBBF24" />
            {/* Stylized alpine pine silhouette */}
            <path d="M19 36L25 22L31 36H19Z" fill="#3B6E57" />
            <path d="M21 29L25 22L29 29H21Z" fill="#EFF6FF" />
            {/* Snowplow blade sweeping a snow wave */}
            <path
              d="M14 43C20 43 26 43 32 43C38 43 43 37 47 32L51 35C47 42 41 47 32 47H14V43Z"
              fill="#E2ECF9"
            />
            <path
              d="M36 39L48 31L51 34L40 43L36 39Z"
              fill="#F59E0B"
            />
            <path
              d="M15 39H34L36 43H15V39Z"
              fill="#C93B32"
            />
            <circle cx="20" cy="46" r="3" fill="#94A3B8" />
            <circle cx="31" cy="46" r="3" fill="#94A3B8" />
          </svg>

          <div>
            <h1
              className="text-4xl md:text-6xl font-bold tracking-tight text-[#f7faff] leading-none"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Hearthplow
            </h1>
            <p className="mt-1.5 text-sm md:text-base text-[#cbd9ec] max-w-md leading-snug">
              Carve clean cobblestone lanes through snowbound alpine villages, chain cozy drift combos, and tune up your plow.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onStart}
            className="pointer-events-auto inline-flex items-center justify-center gap-3 h-12 px-7 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.98] text-[#121826] font-semibold text-base shadow-[0_10px_28px_rgba(245,158,11,0.3)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Start Shift</span>
            <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-black/15 text-[#121826]/85">
              Enter
            </span>
          </button>
        </div>

        <div className="mt-5 text-xs font-medium text-[#b9cbe3] tracking-wide">
          WASD / Arrows or Drag to Drive · Space Turbo Boost · U Garage · Esc Pause
        </div>
      </div>
    </div>
  );
}

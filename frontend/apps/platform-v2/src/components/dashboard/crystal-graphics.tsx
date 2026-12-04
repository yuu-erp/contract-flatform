import React from 'react'

export type CrystalVariant = 'blue' | 'purple' | 'amber' | 'mint' | 'ice'

interface CrystalSphereProps {
  variant?: CrystalVariant
  size?: number
  className?: string
}

const PALETTES: Record<
  CrystalVariant,
  {
    coreLight: string
    midTone: string
    deepTone: string
    rimLight: string
    stroke: string
    glow: string
  }
> = {
  blue: {
    coreLight: '#ffffff',
    midTone: '#8ec5ff',
    deepTone: '#3b82f6',
    rimLight: '#dbeafe',
    stroke: 'rgba(255, 255, 255, 0.72)',
    glow: 'rgba(59, 130, 246, 0.22)',
  },
  purple: {
    coreLight: '#ffffff',
    midTone: '#b4a5ff',
    deepTone: '#6366f1',
    rimLight: '#e0e7ff',
    stroke: 'rgba(255, 255, 255, 0.72)',
    glow: 'rgba(99, 102, 241, 0.22)',
  },
  amber: {
    coreLight: '#ffffff',
    midTone: '#fcd38d',
    deepTone: '#d97706',
    rimLight: '#fef3c7',
    stroke: 'rgba(255, 255, 255, 0.75)',
    glow: 'rgba(245, 158, 11, 0.22)',
  },
  mint: {
    coreLight: '#ffffff',
    midTone: '#7ee7c8',
    deepTone: '#10b981',
    rimLight: '#d1fae5',
    stroke: 'rgba(255, 255, 255, 0.75)',
    glow: 'rgba(16, 185, 129, 0.22)',
  },
  ice: {
    coreLight: '#ffffff',
    midTone: '#a5c8f0',
    deepTone: '#5b86bd',
    rimLight: '#e8f3ff',
    stroke: 'rgba(255, 255, 255, 0.68)',
    glow: 'rgba(91, 134, 189, 0.18)',
  },
}

/**
 * Renders the 3D faceted geodesic/polyhedral glass sphere seen across the reference UI.
 */
export const CrystalSphere: React.FC<CrystalSphereProps> = ({
  variant = 'blue',
  size = 48,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '')
  const p = PALETTES[variant]

  return (
    <div
      className={`pointer-events-none select-none inline-flex items-center justify-center ${className}`}
      style={{
        width: size,
        height: size,
        filter: `drop-shadow(0 ${Math.round(size * 0.14)}px ${Math.round(size * 0.26)}px ${p.glow})`,
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
        <defs>
          <radialGradient id={`orb-bg-${uid}`} cx="32%" cy="28%" r="72%">
            <stop offset="0%" stopColor={p.coreLight} stopOpacity="0.98" />
            <stop offset="38%" stopColor={p.midTone} stopOpacity="0.82" />
            <stop offset="76%" stopColor={p.deepTone} stopOpacity="0.65" />
            <stop offset="100%" stopColor={p.rimLight} stopOpacity="0.9" />
          </radialGradient>

          <linearGradient id={`orb-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="100%" stopColor={p.rimLight} stopOpacity="0.85" />
          </linearGradient>

          <radialGradient id={`orb-shine-${uid}`} cx="30%" cy="24%" r="35%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="60%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>

          <clipPath id={`orb-clip-${uid}`}>
            <circle cx="50" cy="50" r="46" />
          </clipPath>
        </defs>

        {/* Main glass sphere body */}
        <circle cx="50" cy="50" r="46" fill={`url(#orb-bg-${uid})`} />

        {/* Faceted polyhedron / geodesic crystal planes inside sphere */}
        <g clipPath={`url(#orb-clip-${uid})`}>
          {/* Shaded internal facets for 3D depth */}
          <polygon
            points="50,24 72,38 64,64 36,64 28,38"
            fill="#ffffff"
            fillOpacity="0.16"
          />
          <polygon
            points="50,24 72,38 86,22 64,6"
            fill="#ffffff"
            fillOpacity="0.28"
          />
          <polygon
            points="28,38 36,64 14,76 6,46"
            fill={p.deepTone}
            fillOpacity="0.18"
          />
          <polygon
            points="36,64 64,64 76,88 50,96 24,88"
            fill={p.deepTone}
            fillOpacity="0.22"
          />
          <polygon
            points="64,64 72,38 95,48 86,78"
            fill={p.midTone}
            fillOpacity="0.24"
          />

          {/* Geodesic facet wireframe lines */}
          <g
            stroke={p.stroke}
            strokeWidth="1.25"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            {/* Center pentagon */}
            <polygon points="50,24 72,38 64,64 36,64 28,38" />
            {/* Radiating ribs */}
            <line x1="50" y1="24" x2="50" y2="3" />
            <line x1="72" y1="38" x2="94" y2="30" />
            <line x1="64" y1="64" x2="84" y2="82" />
            <line x1="36" y1="64" x2="16" y2="82" />
            <line x1="28" y1="38" x2="6" y2="30" />
            {/* Outer ring connections */}
            <polyline points="20,10 50,24 80,10" />
            <polyline points="94,30 92,62 64,64" />
            <polyline points="84,82 50,88 16,82" />
            <polyline points="6,30 8,62 36,64" />
          </g>

          {/* Soft inner caustics */}
          <ellipse
            cx="65"
            cy="72"
            rx="22"
            ry="12"
            transform="rotate(-20 65 72)"
            fill="#ffffff"
            fillOpacity="0.32"
          />
        </g>

        {/* Top-left primary specular highlight */}
        <ellipse
          cx="34"
          cy="26"
          rx="18"
          ry="11"
          transform="rotate(-28 34 26)"
          fill={`url(#orb-shine-${uid})`}
        />
        <circle cx="27" cy="22" r="3.2" fill="#ffffff" fillOpacity="0.92" />
        <circle cx="72" cy="30" r="2" fill="#ffffff" fillOpacity="0.75" />

        {/* Outer glass rim border */}
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke={`url(#orb-rim-${uid})`}
          strokeWidth="1.6"
        />
      </svg>
    </div>
  )
}

interface MiniSparklineProps {
  color: string
  /** Một số chỗ của connect-wallet không truyền (giữ nguyên hành vi gốc). */
  gradientId?: string
  /** Chuỗi "x,y x,y" hoặc mảng số (React nối bằng dấu phẩy như bản gốc). */
  points?: string | number[]
  areaPath?: string
}

/**
 * Mini jagged 5-segment upward sparkline with soft gradient fill underneath
 * matching the bottom-right chart of the 4 top KPI cards.
 */
export const MiniSparkline: React.FC<MiniSparklineProps> = ({
  color,
  gradientId,
  points = '4,38 24,23 42,27 64,11 82,19 102,4',
  areaPath = 'M4,38 L24,23 L42,27 L64,11 L82,19 L102,4 L102,44 L4,44 Z',
}) => {
  return (
    <svg
      viewBox="0 0 106 46"
      className="w-[104px] h-[44px] shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={Array.isArray(points) ? points.join(',') : points}
      />
    </svg>
  )
}

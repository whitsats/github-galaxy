import type { BadgeTone } from './critterTalk'

const PALETTES: Record<
  BadgeTone,
  { rimA: string; rimB: string; fillA: string; fillB: string; accent: string; ink: string; glow: string }
> = {
  gold: {
    rimA: '#fff0a8',
    rimB: '#d98a26',
    fillA: '#7d521a',
    fillB: '#352212',
    accent: '#ffe68c',
    ink: '#fff7d6',
    glow: '#ffca5748',
  },
  cyan: {
    rimA: '#aef7ff',
    rimB: '#2a9ab8',
    fillA: '#185069',
    fillB: '#12263f',
    accent: '#86f2ff',
    ink: '#e5fcff',
    glow: '#5de5ff42',
  },
  violet: {
    rimA: '#dfccff',
    rimB: '#7a52d1',
    fillA: '#432b7a',
    fillB: '#1f1742',
    accent: '#cbb0ff',
    ink: '#f3ebff',
    glow: '#a985ff45',
  },
  rose: {
    rimA: '#ffd0e2',
    rimB: '#d44e82',
    fillA: '#6e2349',
    fillB: '#2e1532',
    accent: '#ff9ec4',
    ink: '#ffeaf3',
    glow: '#ff7fb145',
  },
}

const LOCKED = {
  rimA: '#6c759e',
  rimB: '#383e5e',
  fillA: '#232747',
  fillB: '#161831',
  accent: '#7c86b0',
  ink: '#8b95bf',
  glow: 'transparent',
}

type FrameKind = 'circle' | 'shield' | 'hex' | 'star' | 'stamp'

const FRAME_BY_ID: Record<string, FrameKind> = {
  'first-step': 'shield',
  explorer: 'circle',
  voyager: 'star',
  'first-stamp': 'stamp',
  hopper: 'circle',
  diplomat: 'star',
  'snap-first': 'stamp',
  'album-keeper': 'stamp',
  collector: 'shield',
  'curious-face': 'circle',
  'web-craft': 'hex',
  'sys-core': 'hex',
  'script-master': 'hex',
  'app-artisan': 'hex',
  polyglot: 'star',
  'grand-master': 'star',
}

function renderFrame(kind: FrameKind, rimId: string, fillId: string) {
  if (kind === 'shield') {
    return (
      <>
        <path
          d="M32 4 L54 12 V30 C54 44 44.5 53.5 32 59 C19.5 53.5 10 44 10 30 V12 Z"
          fill={`url(#${rimId})`}
        />
        <path
          d="M32 8.5 L49.5 15 V30 C49.5 41.2 42 49.2 32 54 C22 49.2 14.5 41.2 14.5 30 V15 Z"
          fill={`url(#${fillId})`}
        />
      </>
    )
  }
  if (kind === 'hex') {
    return (
      <>
        <polygon points="32,4 56,18 56,46 32,60 8,46 8,18" fill={`url(#${rimId})`} strokeLinejoin="round" />
        <polygon points="32,9 51.5,20.5 51.5,43.5 32,55 12.5,43.5 12.5,20.5" fill={`url(#${fillId})`} />
      </>
    )
  }
  if (kind === 'star') {
    return (
      <>
        <polygon
          points="32,3 39,11 50,11 53,21 61,28 56,38 58,49 47,53 41,61 32,57 23,61 17,53 6,49 8,38 3,28 11,21 14,11 25,11"
          fill={`url(#${rimId})`}
        />
        <circle cx="32" cy="32" r="21" fill={`url(#${fillId})`} />
      </>
    )
  }
  if (kind === 'stamp') {
    return (
      <>
        <rect x="7" y="7" width="50" height="50" rx="13" fill={`url(#${rimId})`} />
        <rect x="11.5" y="11.5" width="41" height="41" rx="9" fill={`url(#${fillId})`} />
        <rect
          x="14.5"
          y="14.5"
          width="35"
          height="35"
          rx="6.5"
          fill="none"
          stroke="#ffffff38"
          strokeWidth="1.2"
          strokeDasharray="3 2.5"
        />
      </>
    )
  }
  return (
    <>
      <circle cx="32" cy="32" r="27" fill={`url(#${rimId})`} />
      <circle cx="32" cy="32" r="22.5" fill={`url(#${fillId})`} />
      <circle cx="32" cy="32" r="19.5" fill="none" stroke="#ffffff26" strokeWidth="1" />
    </>
  )
}

function renderGlyph(id: string, ink: string, accent: string) {
  switch (id) {
    case 'first-step':
      // Planet horizon + planted explorer flag
      return (
        <g>
          <path d="M18 43 Q32 34 46 43" fill="none" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
          <line x1="28" y1="38" x2="28" y2="18" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M28 18 L43 22.5 L28 28 Z" fill={accent} />
          <circle cx="28" cy="17" r="2" fill={ink} />
        </g>
      )
    case 'explorer':
      // Ringed planet + compass sparks
      return (
        <g>
          <circle cx="32" cy="32" r="9.5" fill={accent} />
          <ellipse
            cx="32"
            cy="32"
            rx="17"
            ry="5.5"
            transform="rotate(-22 32 32)"
            fill="none"
            stroke={ink}
            strokeWidth="2.4"
          />
          <circle cx="46" cy="21" r="2.2" fill={ink} />
        </g>
      )
    case 'voyager':
      // Ascending rocket + twin star trail
      return (
        <g>
          <path
            d="M32 16 C37 21 38 28 37 36 L27 36 C26 28 27 21 32 16 Z"
            fill={ink}
          />
          <path d="M27 31 L21 37 L27 36 Z M37 31 L43 37 L37 36 Z" fill={accent} />
          <circle cx="32" cy="26.5" r="3" fill="#23325c" stroke={accent} strokeWidth="1.6" />
          <path d="M29 38 L32 46 L35 38 Z" fill={accent} />
        </g>
      )
    case 'first-stamp':
      // Galaxy passport postmark star + orbit wave
      return (
        <g>
          <circle cx="32" cy="28" r="7.5" fill="none" stroke={accent} strokeWidth="2.2" />
          <path d="M32 22 L33.8 26.2 L38 28 L33.8 29.8 L32 34 L30.2 29.8 L26 28 L30.2 26.2 Z" fill={ink} />
          <path d="M20 41 Q26 37 32 41 T44 41" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )
    case 'hopper':
      // Two connected galaxies with jump arc
      return (
        <g>
          <circle cx="22.5" cy="37" r="5.5" fill={accent} />
          <circle cx="42" cy="24" r="6.5" fill={ink} />
          <path
            d="M24 31 Q30 18 37 22"
            fill="none"
            stroke={accent}
            strokeWidth="2.3"
            strokeDasharray="3 2.5"
            strokeLinecap="round"
          />
          <polygon points="39,20 35,24 34,19" fill={accent} />
        </g>
      )
    case 'diplomat':
      // Multi-star constellation triangle + central gem
      return (
        <g>
          <path d="M32 18 L44 38 L20 38 Z" fill="none" stroke={accent} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="32" cy="18" r="3.5" fill={ink} />
          <circle cx="44" cy="38" r="3.5" fill={ink} />
          <circle cx="20" cy="38" r="3.5" fill={ink} />
          <circle cx="32" cy="32" r="4" fill={accent} />
        </g>
      )
    case 'snap-first':
      // Cute retro camera with glowing lens
      return (
        <g>
          <path d="M25 22 L28 19 H36 L39 22 H45 V41 H19 V22 Z" fill={ink} stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="32" cy="31.5" r="6.2" fill="#232b50" stroke={accent} strokeWidth="2.4" />
          <circle cx="30" cy="29.5" r="1.8" fill={ink} />
          <circle cx="41" cy="25.5" r="1.6" fill={accent} />
        </g>
      )
    case 'album-keeper':
      // Stacked Polaroid postcards with star seal
      return (
        <g>
          <rect x="23" y="18" width="21" height="24" rx="2.5" transform="rotate(8 33 30)" fill={accent} opacity="0.65" />
          <rect x="19" y="20" width="21" height="24" rx="2.5" fill={ink} />
          <rect x="21.5" y="22.5" width="16" height="14" rx="1.5" fill="#293561" />
          <circle cx="33.5" cy="27" r="2.2" fill={accent} />
          <path d="M22 35 L27 29.5 L31 33.5 L34 31 L37 35 Z" fill={accent} />
        </g>
      )
    case 'collector':
      // Glowing heart with orbiting star sparkle
      return (
        <g>
          <path
            d="M32 45 C24 39 18 33.5 18 26.5 C18 22 21.5 19 25.5 19 C28.5 19 30.8 20.6 32 22.8 C33.2 20.6 35.5 19 38.5 19 C42.5 19 46 22 46 26.5 C46 33.5 40 39 32 45 Z"
            fill={accent}
          />
          <path d="M24 25 Q26 22.5 28.5 24" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
        </g>
      )
    case 'curious-face':
      // Cute astronaut visor with smiling eyes
      return (
        <g>
          <circle cx="32" cy="32" r="14" fill={ink} />
          <ellipse cx="32" cy="32.5" rx="10.5" ry="9" fill="#1b2a4a" />
          <path d="M26 31 Q28 28.5 30 31 M34 31 Q36 28.5 38 31" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M29.5 35.5 Q32 38 34.5 35.5" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </g>
      )
    case 'web-craft':
      // Crisp code brackets </>
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="24,25 17,32 24,39" stroke={ink} strokeWidth="3" />
          <polyline points="40,25 47,32 40,39" stroke={ink} strokeWidth="3" />
          <line x1="34.5" y1="22.5" x2="29.5" y2="41.5" stroke={accent} strokeWidth="3" />
        </g>
      )
    case 'sys-core':
      // Core microchip & gear nodes
      return (
        <g>
          <rect x="23" y="23" width="18" height="18" rx="3.5" fill={ink} />
          <rect x="27" y="27" width="10" height="10" rx="2" fill={accent} />
          {[26, 32, 38].map((p) => (
            <g key={p} stroke={accent} strokeWidth="2.2" strokeLinecap="round">
              <line x1={p} y1="17" x2={p} y2="21.5" />
              <line x1={p} y1="42.5" x2={p} y2="47" />
              <line x1="17" y1={p} x2="21.5" y2={p} />
              <line x1="42.5" y1={p} x2="47" y2={p} />
            </g>
          ))}
        </g>
      )
    case 'script-master':
      // Terminal prompt >_ + spark
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="17" y="20" width="30" height="24" rx="4.5" stroke={accent} strokeWidth="2.3" />
          <polyline points="23,28 28,32 23,36" stroke={ink} strokeWidth="2.8" />
          <line x1="31.5" y1="36" x2="40" y2="36" stroke={accent} strokeWidth="2.8" />
        </g>
      )
    case 'app-artisan':
      // Faceted app gem crystal
      return (
        <g>
          <polygon points="32,17 45,27 32,46 19,27" fill={accent} />
          <polygon points="32,17 39,27 32,46 25,27" fill={ink} opacity="0.8" />
          <line x1="19" y1="27" x2="45" y2="27" stroke="#ffffff70" strokeWidth="1.4" />
        </g>
      )
    case 'polyglot':
      // Open star atlas book + rising sparkle
      return (
        <g>
          <path d="M18 25 Q25 22 32 26 Q39 22 46 25 V41 Q39 38 32 42 Q25 38 18 41 Z" fill={ink} />
          <line x1="32" y1="26" x2="32" y2="42" stroke={accent} strokeWidth="2" />
          <path d="M32 14 L33.6 18 L37.5 19.5 L33.6 21 L32 24.5 L30.4 21 L26.5 19.5 L30.4 18 Z" fill={accent} />
        </g>
      )
    case 'grand-master':
    default:
      // Royal 3-peak galaxy crown
      return (
        <g>
          <path d="M17 40 L20 24 L27 31 L32 20 L37 31 L44 24 L47 40 Z" fill={accent} stroke={ink} strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="18" y="40" width="28" height="4.5" rx="2" fill={ink} />
          <circle cx="32" cy="18.5" r="2.4" fill={ink} />
          <circle cx="20" cy="22.5" r="2" fill={ink} />
          <circle cx="44" cy="22.5" r="2" fill={ink} />
        </g>
      )
  }
}

export function BadgeEmblem({
  id,
  tone,
  unlocked,
}: {
  id: string
  tone: BadgeTone
  unlocked: boolean
}) {
  const pal = unlocked ? PALETTES[tone] : LOCKED
  const frame = FRAME_BY_ID[id] ?? 'circle'
  const rimId = `b-rim-${id}-${unlocked ? 'on' : 'off'}`
  const fillId = `b-fill-${id}-${unlocked ? 'on' : 'off'}`

  return (
    <svg
      className={'badge-emblem' + (unlocked ? ' is-unlocked' : '')}
      viewBox="0 0 64 64"
      width="54"
      height="54"
      aria-hidden="true"
      style={unlocked ? { filter: `drop-shadow(0 4px 10px ${pal.glow})` } : undefined}
    >
      <defs>
        <linearGradient id={rimId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={pal.rimA} />
          <stop offset="100%" stopColor={pal.rimB} />
        </linearGradient>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={pal.fillA} />
          <stop offset="100%" stopColor={pal.fillB} />
        </linearGradient>
      </defs>
      {renderFrame(frame, rimId, fillId)}
      {/* Top enamel specular gloss */}
      {unlocked && (
        <path
          d="M17 20 Q32 10 47 20"
          fill="none"
          stroke="#ffffff42"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      )}
      {renderGlyph(id, pal.ink, pal.accent)}
    </svg>
  )
}

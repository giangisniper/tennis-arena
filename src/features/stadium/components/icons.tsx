import type { ReactNode } from 'react'

/** Tiny inline icons (no icon dependency). Decorative: controls carry text or aria-labels. */
function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export const ResetIcon = () => (
  <Svg>
    <path d="M4 10a6 6 0 1 0 2-4.5" />
    <path d="M4 3.5v3.5h3.5" />
  </Svg>
)
export const RotateLeftIcon = () => (
  <Svg>
    <path d="M5 8a6 6 0 1 1-1 4" />
    <path d="M5 3.5V8h4.5" />
  </Svg>
)
export const RotateRightIcon = () => (
  <Svg>
    <path d="M15 8a6 6 0 1 0 1 4" />
    <path d="M15 3.5V8h-4.5" />
  </Svg>
)
export const ZoomInIcon = () => (
  <Svg>
    <path d="M10 4v12M4 10h12" />
  </Svg>
)
export const ZoomOutIcon = () => (
  <Svg>
    <path d="M4 10h12" />
  </Svg>
)
export const CloseIcon = () => (
  <Svg>
    <path d="M5 5l10 10M15 5L5 15" />
  </Svg>
)

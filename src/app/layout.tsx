import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'COURT CROWD (private development build)',
  description:
    'Private development build of an interactive digital tennis stadium community. Unofficial concept; not affiliated with any tournament.',
  // Private build: keep it out of search indexes until a public release is explicitly approved.
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: '#070b14',
  colorScheme: 'dark',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-ink-950 text-fog-100 antialiased">{children}</body>
    </html>
  )
}

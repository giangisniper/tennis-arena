import { COMMERCE_MODE } from '@/config/flags'

const status = [
  { label: 'Build', value: 'Private development (M0 scaffold)' },
  { label: 'Delivery', value: 'Static export, no server' },
  { label: 'Data', value: 'Demo only' },
  { label: 'Commerce', value: COMMERCE_MODE === 'off' ? 'Disabled' : 'Unexpected state' },
] as const

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-10 px-4 py-16 sm:px-6">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium tracking-widest text-ball-400 uppercase">
          Private development build
        </p>
        <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">COURT CROWD</h1>
        <p className="max-w-prose text-lg text-fog-300">
          An interactive digital tennis stadium for fans. The explorable 3D arena arrives in later
          milestones; this page only confirms that the foundation builds and runs.
        </p>
      </header>

      <dl
        aria-label="Build status"
        className="grid gap-px overflow-hidden rounded-xl border border-ink-700 bg-ink-700 sm:grid-cols-2"
      >
        {status.map((item) => (
          <div key={item.label} className="flex flex-col gap-1 bg-ink-900 p-4">
            <dt className="text-xs tracking-wider text-fog-400 uppercase">{item.label}</dt>
            <dd className="text-fog-100">{item.value}</dd>
          </div>
        ))}
      </dl>

      <p
        role="note"
        className="rounded-xl border border-ink-700 bg-ink-800 p-4 text-sm text-fog-400"
      >
        Unofficial concept. Not affiliated with, endorsed by or connected to any tennis tournament,
        venue or governing body. No prizes, seats or rewards are offered at this stage, and all data
        shown anywhere in this build is demo data.
      </p>
    </main>
  )
}

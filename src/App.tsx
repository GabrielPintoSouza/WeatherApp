import { useEffect, useRef } from 'react'

import { Attribution } from './components/Attribution.tsx'
import { CurrentWeather } from './components/CurrentWeather.tsx'
import { HourlyTimeline } from './components/HourlyTimeline.tsx'
import { SearchBar } from './components/SearchBar.tsx'
import { SearchResults } from './components/SearchResults.tsx'
import { StatusMessage } from './components/StatusMessage.tsx'
import { useWeather, type WeatherState } from './hooks/useWeather.ts'
import type { WeatherErrorKind, WeatherView } from './types/weather.ts'
import styles from './App.module.css'

// docs/UX.md §3.6: only `location_not_found` and `invalid_coordinates` omit the action.
const RETRYABLE_ERRORS: ReadonlySet<WeatherErrorKind> = new Set([
  'rate_limited',
  'network',
  'server',
  'invalid_response',
])

/** The view that must stay on screen while another state is active. */
function visibleView(state: WeatherState): WeatherView | undefined {
  switch (state.status) {
    case 'success':
      return state.view
    case 'idle':
      return undefined
    default:
      return state.previous
  }
}

/** Text for the single polite live region; errors carry their own banner. */
function announcementFor(state: WeatherState): string | null {
  switch (state.status) {
    case 'searching':
      return 'Searching…'
    case 'choosing':
      return `${state.places.length} ${state.places.length === 1 ? 'place' : 'places'} found.`
    case 'loading':
      return state.refreshing ? 'Refreshing weather…' : 'Loading weather…'
    default:
      return null
  }
}

function EmptyState() {
  return (
    <section className={styles.emptyState} aria-labelledby="empty-state-title">
      <h2 id="empty-state-title" className={styles.emptyTitle}>
        Search for a city
      </h2>
      <p className={styles.emptyHint}>
        Search for a city to see current conditions and the next 24 hours.
      </p>
      <p className={styles.emptyHint}>
        Try <span className={styles.hintCode}>London</span>,{' '}
        <span className={styles.hintCode}>São Paulo</span>, or paste coordinates like{' '}
        <span className={styles.hintCode}>-25.43,-49.27</span>.
      </p>
    </section>
  )
}

/** First-load placeholder shaped like the card and timeline (docs/UX.md §3.3). */
function LoadingSkeleton() {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      <div className={styles.skeletonHeading} />
      <div className={styles.skeletonBody}>
        <div className={styles.skeletonTemperature} />
        <div className={styles.skeletonLines}>
          <div className={styles.skeletonLine} />
          <div className={styles.skeletonLine} />
          <div className={styles.skeletonLine} />
        </div>
      </div>
      <div className={styles.skeletonTimeline}>
        <div className={styles.skeletonHeading} />
        <div className={styles.skeletonBlocks}>
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className={styles.skeletonBlock} />
          ))}
        </div>
      </div>
    </div>
  )
}

function App() {
  const { state, search, selectPlace, refresh, retry } = useWeather()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const refreshRef = useRef<HTMLButtonElement>(null)
  const previousState = useRef(state)
  const view = visibleView(state)
  const busy = state.status === 'searching' || state.status === 'loading'
  const refreshing = state.status === 'loading' && state.refreshing === true
  const refreshDisabled = busy || state.status !== 'success'
  const announcement = announcementFor(state)
  const firstLoad = state.status === 'loading' && view === undefined
  const error = state.status === 'error' ? state.error : null
  const retryable = error !== null && RETRYABLE_ERRORS.has(error.kind)

  // Move focus to the place heading after a successful load (docs/UX.md §6).
  // A refresh keeps focus on its own button instead (docs/ARCHITECTURE.md §14).
  useEffect(() => {
    const before = previousState.current
    previousState.current = state

    if (before.status === 'loading' && before.refreshing === true) {
      if (state.status === 'success') refreshRef.current?.focus()
      return
    }

    if (state.status !== 'success') return
    headingRef.current?.focus()
  }, [state])

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <h1 className={styles.title}>WeatherApp</h1>
        <p className={styles.tagline}>Current conditions and the next 24 hours</p>
      </header>

      <SearchBar onSearch={search} busy={busy} />

      <main className={styles.main} aria-busy={firstLoad || undefined}>
        <div role="status" aria-live="polite" className={styles.liveRegion}>
          {announcement !== null && <p className="visually-hidden">{announcement}</p>}
          {error !== null && (
            <StatusMessage
              message={error.message}
              onRetry={retryable ? retry : undefined}
            />
          )}
        </div>

        {state.status === 'idle' && <EmptyState />}

        {state.status === 'choosing' && (
          <SearchResults
            key={state.query}
            query={state.query}
            places={state.places}
            onSelect={selectPlace}
          />
        )}

        {firstLoad && <LoadingSkeleton />}

        {view !== undefined && (
          <>
            <div
              key={`${view.place.latitude},${view.place.longitude}`}
              className={[styles.data, busy ? styles.dimmed : null]
                .filter(Boolean)
                .join(' ')}
            >
              <CurrentWeather
                view={view}
                headingRef={headingRef}
                refreshButtonRef={refreshRef}
                onRefresh={refresh}
                refreshing={refreshing}
                disabled={refreshDisabled}
              />
              <HourlyTimeline view={view} />
            </div>
            <Attribution />
          </>
        )}
      </main>
    </div>
  )
}

export default App

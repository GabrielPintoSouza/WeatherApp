import styles from './App.module.css'

function App() {
  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <h1 className={styles.title}>WeatherApp</h1>
        <p className={styles.tagline}>Current conditions and the next 24 hours</p>
      </header>

      <main className={styles.main}>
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
      </main>
    </div>
  )
}

export default App

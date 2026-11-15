import styles from './StatusMessage.module.css'

export interface StatusMessageProps {
  message: string
  /** Only retryable errors receive this handler; the copy lives in `useWeather`. */
  onRetry?: () => void
}

/** Inline error banner (docs/UX.md §3.6). It never shows a status code or raw body. */
export function StatusMessage({ message, onRetry }: StatusMessageProps) {
  return (
    <div className={styles.message}>
      <p className={styles.text}>{message}</p>
      {onRetry !== undefined && (
        <button type="button" className={styles.action} onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  )
}

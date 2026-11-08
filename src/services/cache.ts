import { CACHE_TTL_MS, GEOCODE_CACHE_TTL_MS } from '../config.ts'
import type { Place, WeatherView } from '../types/weather.ts'

const GEOCODE_PREFIX = 'geo:v1:'
const VIEW_PREFIX = 'wx:v1:'

interface Entry<T> {
  savedAt: number
  data: T
}

const geocodeMemory = new Map<string, Entry<Place[]>>()
const viewMemory = new Map<string, Entry<WeatherView>>()

/** `geo:v1:{name.trim().toLowerCase()}` per docs/ARCHITECTURE.md §13. */
export function geocodeKey(name: string): string {
  return `${GEOCODE_PREFIX}${name.trim().toLowerCase()}`
}

/** `wx:v1:{lat.toFixed(4)},{lon.toFixed(4)}` per docs/ARCHITECTURE.md §13. */
export function forecastKey(place: Pick<Place, 'latitude' | 'longitude'>): string {
  return `${VIEW_PREFIX}${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`
}

function storage(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}

function isExpired(savedAt: number, ttl: number, now: number): boolean {
  return now - savedAt >= ttl
}

function readMemory<T>(
  memory: Map<string, Entry<T>>,
  key: string,
  ttl: number,
): T | null {
  const entry = memory.get(key)
  if (entry === undefined) return null
  if (isExpired(entry.savedAt, ttl, Date.now())) {
    memory.delete(key)
    return null
  }
  return entry.data
}

function writeMemory<T>(memory: Map<string, Entry<T>>, key: string, data: T): void {
  memory.set(key, { savedAt: Date.now(), data })
}

function readStorage<T>(store: Storage | null, key: string, ttl: number): T | null {
  if (store === null) return null

  try {
    const raw = store.getItem(key)
    if (raw === null) return null

    const parsed = JSON.parse(raw) as Entry<T> | null
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      typeof parsed.savedAt !== 'number' ||
      isExpired(parsed.savedAt, ttl, Date.now())
    ) {
      store.removeItem(key)
      return null
    }
    return parsed.data
  } catch {
    try {
      store.removeItem(key)
    } catch {
      // Storage is unavailable; nothing else to clean up.
    }
    return null
  }
}

function writeStorage<T>(store: Storage | null, key: string, entry: Entry<T>): void {
  if (store === null) return
  try {
    store.setItem(key, JSON.stringify(entry))
  } catch {
    // Quota or private mode: the memory tier still serves the value.
  }
}

export function getGeocode(name: string): Place[] | null {
  const key = geocodeKey(name)
  const memory = readMemory(geocodeMemory, key, GEOCODE_CACHE_TTL_MS)
  if (memory !== null) return memory

  const persisted = readStorage<Place[]>(storage(), key, GEOCODE_CACHE_TTL_MS)
  if (persisted !== null) {
    writeMemory(geocodeMemory, key, persisted)
    return persisted
  }
  return null
}

export function setGeocode(name: string, places: Place[]): void {
  // An empty result is never cached, so a corrected spelling reaches the network.
  if (places.length === 0) return
  const key = geocodeKey(name)
  writeMemory(geocodeMemory, key, places)
  writeStorage(storage(), key, { savedAt: Date.now(), data: places })
}

export function getView(key: string): WeatherView | null {
  const memory = readMemory(viewMemory, key, CACHE_TTL_MS)
  if (memory !== null) return memory

  const persisted = readStorage<WeatherView>(storage(), key, CACHE_TTL_MS)
  if (persisted !== null) {
    writeMemory(viewMemory, key, persisted)
    return persisted
  }
  return null
}

export function setView(key: string, view: WeatherView): void {
  writeMemory(viewMemory, key, view)
  writeStorage(storage(), key, { savedAt: Date.now(), data: view })
}

export function clear(): void {
  geocodeMemory.clear()
  viewMemory.clear()

  const store = storage()
  if (store === null) return

  try {
    const keys: string[] = []
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index)
      if (
        key !== null &&
        (key.startsWith(GEOCODE_PREFIX) || key.startsWith(VIEW_PREFIX))
      ) {
        keys.push(key)
      }
    }
    for (const key of keys) store.removeItem(key)
  } catch {
    // Storage is unavailable; the memory tiers are already empty.
  }
}

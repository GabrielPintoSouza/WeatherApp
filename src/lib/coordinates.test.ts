import { describe, expect, it } from 'vitest'

import {
  looksLikeCoordinates,
  parseCoordinates,
  placeFromCoordinates,
} from './coordinates.ts'

describe('parseCoordinates', () => {
  it('parses a latitude,longitude pair', () => {
    expect(parseCoordinates('-25.43,-49.27')).toEqual({
      latitude: -25.43,
      longitude: -49.27,
    })
  })

  it('accepts whitespace around the comma and a leading plus', () => {
    expect(parseCoordinates(' +25.43 , -49.27 ')).toEqual({
      latitude: 25.43,
      longitude: -49.27,
    })
  })

  it.each(['London', '1,2,3', '', 'abc,def', 'abc,1', '1,abc', 'NaN,0', 'Infinity,0'])(
    'rejects %s',
    (input) => {
      expect(parseCoordinates(input)).toBeNull()
    },
  )

  it('rejects numbers that overflow to Infinity', () => {
    expect(parseCoordinates(`${'9'.repeat(400)},0`)).toBeNull()
  })

  it('rejects out-of-range coordinates', () => {
    expect(parseCoordinates('91,0')).toBeNull()
    expect(parseCoordinates('-91,0')).toBeNull()
    expect(parseCoordinates('0,181')).toBeNull()
    expect(parseCoordinates('0,-181')).toBeNull()
  })

  it('accepts the range boundaries', () => {
    expect(parseCoordinates('90,180')).toEqual({ latitude: 90, longitude: 180 })
    expect(parseCoordinates('-90,-180')).toEqual({ latitude: -90, longitude: -180 })
  })
})

describe('looksLikeCoordinates', () => {
  it('recognizes valid and out-of-range pairs', () => {
    expect(looksLikeCoordinates('-25.43,-49.27')).toBe(true)
    expect(looksLikeCoordinates(' 91 , 0 ')).toBe(true)
    expect(looksLikeCoordinates('+1.5,-.5')).toBe(true)
  })

  it.each(['London', '1,2,3', '', 'abc,1', 'NaN,0', 'Infinity,0'])(
    'does not treat %s as coordinates',
    (input) => {
      expect(looksLikeCoordinates(input)).toBe(false)
    },
  )
})

describe('placeFromCoordinates', () => {
  it('uses the coordinates as the place label', () => {
    expect(placeFromCoordinates({ latitude: -25.43, longitude: -49.27 })).toEqual({
      id: 0,
      name: '-25.43,-49.27',
      latitude: -25.43,
      longitude: -49.27,
    })
  })
})

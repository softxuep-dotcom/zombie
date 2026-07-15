import { describe, expect, it } from 'vitest'
import { calculateLayout, mapClientPointToGame } from './LayoutService'

describe('calculateLayout', () => {
  it('keeps the portrait battlefield inside the safe viewport', () => {
    const layout = calculateLayout(390, 844, { top: 44, right: 0, bottom: 34, left: 0 })

    expect(layout.orientation).toBe('portrait')
    expect(layout.reference).toEqual({ width: 540, height: 960 })
    expect(layout.battlefield.x).toBeGreaterThanOrEqual(layout.safeRect.x)
    expect(layout.battlefield.y).toBeGreaterThanOrEqual(layout.safeRect.y)
    expect(layout.battlefield.x + layout.battlefield.width).toBeLessThanOrEqual(
      layout.safeRect.x + layout.safeRect.width,
    )
    expect(layout.fortress.x).toBeCloseTo(layout.viewport.width / 2)
  })

  it('centers a wider battlefield without letterboxing in landscape', () => {
    const layout = calculateLayout(960, 540)

    expect(layout.orientation).toBe('landscape')
    expect(layout.viewport).toEqual({ width: 960, height: 540 })
    expect(layout.battlefield.x + layout.battlefield.width / 2).toBeCloseTo(480)
    expect(layout.battlefield.width).toBeGreaterThan(500)
  })
})

describe('mapClientPointToGame', () => {
  it('maps CSS pointer coordinates to resized game coordinates', () => {
    const point = mapClientPointToGame(
      250,
      155,
      { x: 10, y: 20, width: 480, height: 270 },
      { width: 960, height: 540 },
    )

    expect(point).toEqual({ x: 480, y: 270 })
  })
})

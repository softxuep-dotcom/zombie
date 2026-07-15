import { describe, expect, it } from 'vitest'
import { InputMapper, type PointerLike } from './InputMapper'

const battlefield = { x: 20, y: 60, width: 320, height: 480 }

function pointer(id: number, worldX: number, worldY: number, isDown = true): PointerLike {
  return { id, worldX, worldY, isDown }
}

describe('InputMapper', () => {
  it('maps one pointer into normalized battlefield aim actions', () => {
    const mapper = new InputMapper()

    expect(mapper.aimStart(pointer(7, 180, 300), battlefield)).toEqual({
      type: 'aim-start',
      point: { x: 0.5, y: 0.5 },
    })
    expect(mapper.aimMove(pointer(7, 340, 60), battlefield)).toEqual({
      type: 'aim-move',
      point: { x: 1, y: 0 },
    })
    expect(mapper.aimEnd(pointer(7, 20, 540, false), battlefield)).toEqual({
      type: 'aim-end',
      point: { x: 0, y: 1 },
    })
  })

  it('ignores a second finger until the active finger ends', () => {
    const mapper = new InputMapper()

    expect(mapper.aimStart(pointer(1, 100, 100), battlefield)).toBeDefined()
    expect(mapper.aimStart(pointer(2, 200, 200), battlefield)).toBeUndefined()
    expect(mapper.aimMove(pointer(2, 220, 220), battlefield)).toBeUndefined()
    expect(mapper.aimEnd(pointer(1, 100, 100, false), battlefield)).toBeDefined()
    expect(mapper.aimStart(pointer(2, 200, 200), battlefield)).toBeDefined()
  })
})

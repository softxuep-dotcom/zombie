import type { Rect } from '../layout/LayoutService'
import type { AimAction } from './GameAction'

export type PointerLike = {
  id: number
  worldX: number
  worldY: number
  isDown: boolean
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export class InputMapper {
  private activePointerId?: number

  aimStart(pointer: PointerLike, battlefield: Rect): AimAction | undefined {
    if (this.activePointerId !== undefined) {
      return undefined
    }

    this.activePointerId = pointer.id
    return this.toAimAction('aim-start', pointer, battlefield)
  }

  aimMove(pointer: PointerLike, battlefield: Rect): AimAction | undefined {
    if (pointer.id !== this.activePointerId || !pointer.isDown) {
      return undefined
    }

    return this.toAimAction('aim-move', pointer, battlefield)
  }

  aimEnd(pointer: PointerLike, battlefield: Rect): AimAction | undefined {
    if (pointer.id !== this.activePointerId) {
      return undefined
    }

    const action = this.toAimAction('aim-end', pointer, battlefield)
    this.activePointerId = undefined
    return action
  }

  reset(): void {
    this.activePointerId = undefined
  }

  private toAimAction(type: AimAction['type'], pointer: PointerLike, battlefield: Rect): AimAction {
    return {
      type,
      point: {
        x: clamp01((pointer.worldX - battlefield.x) / Math.max(1, battlefield.width)),
        y: clamp01((pointer.worldY - battlefield.y) / Math.max(1, battlefield.height)),
      },
    }
  }
}

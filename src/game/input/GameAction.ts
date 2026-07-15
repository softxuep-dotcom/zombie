export type AimPoint = {
  x: number
  y: number
}

export type AimAction = {
  type: 'aim-start' | 'aim-move' | 'aim-end'
  point: AimPoint
}

export type UpgradeAction =
  | { type: 'select-upgrade'; index: 0 | 1 | 2 }
  | { type: 'reroll-upgrade' }

export type GameAction = AimAction | UpgradeAction | { type: 'revive' }

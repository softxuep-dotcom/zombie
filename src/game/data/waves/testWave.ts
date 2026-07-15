import type { SpawnSpec } from '../../simulation/CombatTypes'

export const TEST_WAVE: readonly SpawnSpec[] = [
  { atSeconds: 0.2, kind: 'drifter', lane: 2 },
  { atSeconds: 0.9, kind: 'runner', lane: 0 },
  { atSeconds: 1.6, kind: 'drifter', lane: 4 },
  { atSeconds: 2.3, kind: 'runner', lane: 1 },
  { atSeconds: 3.0, kind: 'drifter', lane: 3 },
  { atSeconds: 3.7, kind: 'runner', lane: 4 },
  { atSeconds: 4.4, kind: 'drifter', lane: 0 },
  { atSeconds: 5.1, kind: 'runner', lane: 2 },
  { atSeconds: 5.8, kind: 'drifter', lane: 1 },
  { atSeconds: 6.5, kind: 'runner', lane: 3 },
  { atSeconds: 7.2, kind: 'drifter', lane: 4 },
  { atSeconds: 7.9, kind: 'runner', lane: 0 },
  { atSeconds: 8.6, kind: 'drifter', lane: 2 },
  { atSeconds: 9.3, kind: 'runner', lane: 4 },
]

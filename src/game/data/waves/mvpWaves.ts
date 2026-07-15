import type { EliteAffix, EnemyKind, SpawnSpec, WaveDefinition } from '../../simulation/CombatTypes'

type Group = {
  kind: EnemyKind
  count: number
  delay?: number
  interval: number
  lanes: readonly number[]
  elite?: EliteAffix
  healthScale?: number
}

const wave = (
  number: number,
  titleKey: string,
  startSeconds: number,
  priorityShift: boolean,
  groups: readonly Group[],
): WaveDefinition => {
  const spawns: SpawnSpec[] = []
  for (const group of groups) {
    for (let index = 0; index < group.count; index += 1) {
      spawns.push({
        atSeconds: startSeconds + (group.delay ?? 0) + group.interval * index,
        kind: group.kind,
        lane: group.lanes[index % group.lanes.length]!,
        wave: number,
        elite: group.elite,
        healthScale: group.healthScale,
      })
    }
  }
  spawns.sort((first, second) => first.atSeconds - second.atSeconds || first.lane - second.lane)
  return { number, titleKey, startSeconds, priorityShift, spawns }
}

export const MVP_WAVES: readonly WaveDefinition[] = [
  wave(1, 'wave.1.title', 0, false, [
    { kind: 'drifter', count: 6, interval: 3.6, lanes: [2, 1, 3, 0, 4] },
  ]),
  wave(2, 'wave.2.title', 28, true, [
    { kind: 'drifter', count: 5, interval: 4, lanes: [0, 2, 4] },
    { kind: 'runner', count: 4, delay: 7, interval: 4.2, lanes: [4, 1, 3, 0] },
  ]),
  wave(3, 'wave.3.title', 60, true, [
    { kind: 'spitter', count: 4, interval: 6.5, lanes: [0, 4, 1, 3] },
    { kind: 'drifter', count: 7, delay: 3, interval: 3.2, lanes: [2, 0, 4] },
  ]),
  wave(4, 'wave.4.title', 94, true, [
    { kind: 'shellback', count: 4, interval: 7, lanes: [1, 3, 0, 4] },
    { kind: 'spitter', count: 4, delay: 5, interval: 6.5, lanes: [4, 0, 3, 1] },
  ]),
  wave(5, 'wave.5.title', 128, false, [
    { kind: 'bloomer', count: 5, interval: 6, lanes: [2, 0, 4, 1, 3] },
    { kind: 'runner', count: 5, delay: 4, interval: 4.8, lanes: [0, 4, 1, 3, 2] },
  ]),
  wave(6, 'wave.6.title', 164, true, [
    { kind: 'burrower', count: 6, interval: 5, lanes: [0, 4, 1, 3, 2] },
    { kind: 'drifter', count: 6, delay: 3, interval: 4.6, lanes: [2, 1, 3] },
  ]),
  wave(7, 'wave.7.title', 202, true, [
    { kind: 'shepherd', count: 3, interval: 10, lanes: [2, 0, 4] },
    { kind: 'drifter', count: 9, delay: 2, interval: 3.2, lanes: [1, 2, 3, 0, 4] },
  ]),
  wave(8, 'wave.8.title', 240, true, [
    { kind: 'maw', count: 3, interval: 11, lanes: [1, 3, 2] },
    { kind: 'bloomer', count: 6, delay: 3, interval: 5.2, lanes: [0, 4, 1, 3] },
  ]),
  wave(9, 'wave.9.title', 278, true, [
    { kind: 'shellback', count: 4, interval: 8, lanes: [0, 4, 1, 3], elite: 'resonant' },
    { kind: 'runner', count: 7, delay: 4, interval: 4, lanes: [2, 0, 4, 1, 3] },
  ]),
  wave(10, 'wave.10.title', 316, true, [
    { kind: 'spitter', count: 4, interval: 8, lanes: [0, 4, 1, 3], elite: 'spore' },
    { kind: 'burrower', count: 6, delay: 2, interval: 5.2, lanes: [4, 0, 3, 1, 2] },
  ]),
  wave(11, 'wave.11.title', 354, true, [
    { kind: 'shepherd', count: 3, interval: 11, lanes: [1, 3, 2], elite: 'resonant' },
    { kind: 'maw', count: 2, delay: 5, interval: 15, lanes: [0, 4], elite: 'spore' },
    { kind: 'runner', count: 7, delay: 1, interval: 4.7, lanes: [2, 0, 4, 1, 3] },
  ]),
  wave(12, 'wave.12.title', 390, true, [
    { kind: 'fog-carrier', count: 1, interval: 1, lanes: [2], healthScale: 1 },
  ]),
]

export const MVP_CAMPAIGN: readonly SpawnSpec[] = MVP_WAVES.flatMap((definition) => definition.spawns)

export type Orientation = 'portrait' | 'landscape'

export type Size = {
  width: number
  height: number
}

export type Rect = Size & {
  x: number
  y: number
}

export type SafeInsets = {
  top: number
  right: number
  bottom: number
  left: number
}

export type LayoutSnapshot = {
  orientation: Orientation
  viewport: Size
  reference: Size
  referenceScale: number
  safeRect: Rect
  battlefield: Rect
  fortress: { x: number; y: number }
}

const ZERO_INSETS: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function finitePixel(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0
}

export function calculateLayout(
  viewportWidth: number,
  viewportHeight: number,
  safeInsets: SafeInsets = ZERO_INSETS,
): LayoutSnapshot {
  const width = Math.max(1, Math.round(viewportWidth))
  const height = Math.max(1, Math.round(viewportHeight))
  const orientation: Orientation = height >= width ? 'portrait' : 'landscape'
  const reference = orientation === 'portrait' ? { width: 540, height: 960 } : { width: 960, height: 540 }
  const insets = {
    top: finitePixel(safeInsets.top),
    right: finitePixel(safeInsets.right),
    bottom: finitePixel(safeInsets.bottom),
    left: finitePixel(safeInsets.left),
  }
  const safeRect: Rect = {
    x: Math.min(insets.left, width - 1),
    y: Math.min(insets.top, height - 1),
    width: Math.max(1, width - insets.left - insets.right),
    height: Math.max(1, height - insets.top - insets.bottom),
  }
  const referenceScale = Math.min(safeRect.width / reference.width, safeRect.height / reference.height)

  const topReserve = orientation === 'portrait'
    ? clamp(82 * referenceScale, 58, 104)
    : clamp(52 * referenceScale, 46, 72)
  const bottomReserve = orientation === 'portrait'
    ? clamp(116 * referenceScale, 76, 138)
    : clamp(42 * referenceScale, 32, 58)
  const fieldMargin = clamp((orientation === 'portrait' ? 14 : 12) * referenceScale, 8, 24)
  const availableFieldHeight = Math.max(120, safeRect.height - topReserve - bottomReserve)
  const battlefieldWidth = orientation === 'portrait'
    ? Math.max(180, safeRect.width - fieldMargin * 2)
    : clamp(safeRect.width * 0.76, 560 * referenceScale, 760 * Math.max(1, referenceScale))
  const battlefield: Rect = {
    x: safeRect.x + (safeRect.width - battlefieldWidth) / 2,
    y: safeRect.y + topReserve,
    width: battlefieldWidth,
    height: availableFieldHeight,
  }

  return {
    orientation,
    viewport: { width, height },
    reference,
    referenceScale,
    safeRect,
    battlefield,
    fortress: {
      x: battlefield.x + battlefield.width / 2,
      y: battlefield.y + battlefield.height - clamp(34 * referenceScale, 24, 52),
    },
  }
}

export function readSafeAreaInsets(): SafeInsets {
  const probe = document.querySelector<HTMLElement>('#safe-area-probe')

  if (!probe) {
    return { ...ZERO_INSETS }
  }

  const style = window.getComputedStyle(probe)
  return {
    top: Number.parseFloat(style.paddingTop) || 0,
    right: Number.parseFloat(style.paddingRight) || 0,
    bottom: Number.parseFloat(style.paddingBottom) || 0,
    left: Number.parseFloat(style.paddingLeft) || 0,
  }
}

export function mapClientPointToGame(
  clientX: number,
  clientY: number,
  canvasRect: Rect,
  gameSize: Size,
): { x: number; y: number } {
  const displayWidth = Math.max(1, canvasRect.width)
  const displayHeight = Math.max(1, canvasRect.height)

  return {
    x: (clientX - canvasRect.x) * (gameSize.width / displayWidth),
    y: (clientY - canvasRect.y) * (gameSize.height / displayHeight),
  }
}

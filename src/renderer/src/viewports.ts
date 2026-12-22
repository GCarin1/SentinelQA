import type { Viewport } from '../../shared/types'

export const PRESETS: { label: string; size: Viewport }[] = [
  { label: 'Desktop 1920 x 1080', size: { width: 1920, height: 1080 } },
  { label: 'Desktop 1440 x 900', size: { width: 1440, height: 900 } },
  { label: 'Notebook 1366 x 768', size: { width: 1366, height: 768 } },
  { label: 'Tablet 768 x 1024', size: { width: 768, height: 1024 } },
  { label: 'Celular 390 x 844', size: { width: 390, height: 844 } },
  { label: 'Celular 360 x 800', size: { width: 360, height: 800 } },
]

export interface BaseDevice {
  buttonNumbers: number[][]
  colors: Record<string, number>
  commonColors: Record<string, number>
  globalColors: {
    sceneActiveType: string
    sceneActiveColor: string
    sceneInactiveType: string
    sceneInactiveColor: string
    commandType: string
    commandColor: string
  }
  command: Record<string, (number | string)[] | number[]>
  // Commands applied to empty buttons when this preset is selected, keyed by button number
  defaultCommands?: Record<number, { command: string; payload?: any; colorCommand?: string }>
  // Skip Control Change messages, for devices whose CC numbers collide with button numbers
  ignoreControlChange?: boolean
  // Continuous controls keyed by CC number + 128 * channel; the command gets `value` (0-1)
  faders?: Record<number, { command: string; payload?: any }>

  fn: Record<string, (...args: any[]) => any>
}

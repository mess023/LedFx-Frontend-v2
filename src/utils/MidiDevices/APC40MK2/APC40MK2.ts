import { BaseDevice } from '../BaseDevice'
import { lpCommonColors } from '../LaunchpadX/lpColors'
import { apcColors } from './apcColors'

// Akai APC40 Mk2 in Generic Mode (Mode 0), see APC40 Mk2 Communications Protocol v1.2.
//
// The track strip buttons (Record Arm, Solo, Activator, Clip Stop: notes 0x30-0x34) share one
// note number and tell the 8 tracks apart by MIDI channel. Their button id therefore carries
// the channel: id = note + 128 * channel. All other buttons send on channel 0, so id = note.

const TRACK_STRIP = [0x30, 0x31, 0x32, 0x33, 0x34]
// RGB LED "type" channels (protocol p.18): 0 = primary colour, 8 = pulsing 1/8, 13 = blinking 1/8
const RGB_PULSE = 8
const RGB_BLINK = 13

const id = (note: number, channel = 0) => note + 128 * channel
const track = (note: number) => Array.from({ length: 8 }, (_, t) => id(note, t))
const split = (buttonId: number) => ({ note: buttonId & 0x7f, channel: buttonId >> 7 })
const isRgb = (note: number) => note <= 0x27 || (note >= 0x52 && note <= 0x56)

const velocity = (color: keyof typeof apcColors | number) =>
  typeof color === 'number' ? color : apcColors[color]

const ledOn = (
  buttonId: number,
  color: keyof typeof apcColors | number,
  mode: 'solid' | 'flash' | 'pulse' = 'solid'
) => {
  const { note, channel } = split(buttonId)
  const v = velocity(color)
  if (isRgb(note)) {
    if (mode === 'solid') return [0x90, note, v]
    // Animated RGB LEDs fade from the primary colour (black) to the secondary colour (v)
    return [0x90, note, 0, 0x90 | (mode === 'flash' ? RGB_BLINK : RGB_PULSE), note, v]
  }
  // Single-colour LEDs: 0 is off, any other velocity is on; Clip Stop blinks on velocity 2
  const on = v && mode !== 'solid' && note === 0x34 ? 2 : v
  return [0x90 | (TRACK_STRIP.includes(note) ? channel : 0), note, on]
}

// Clip Launch columns 5-8 pick the effect colour; each pad lights up in the colour it sets.
// Palette velocities in hue order, top row first, white last.
const COLOR_PAD_VELOCITIES = [
  [5, 84, 96, 109], // red, orange-red, orange, gold
  [13, 98, 17, 21], // yellow, lime, chartreuse, green
  [29, 33, 90, 37], // spring green, aquamarine, turquoise, sky blue
  [41, 45, 49, 81], // azure, blue, indigo, violet
  [94, 53, 57, 3] // purple, magenta, rose, white
]
const colorPads = () =>
  Object.fromEntries(
    COLOR_PAD_VELOCITIES.flatMap((row, r) =>
      row.map((v, c) => [
        (4 - r) * 8 + 4 + c, // pad note: rows count up from the bottom, columns 5-8
        {
          command: 'effect-color',
          colorCommand: v.toString(16).toUpperCase().padStart(2, '0')
        }
      ])
    )
  )

export interface APC40MK2Device extends BaseDevice {
  ignoreControlChange: boolean
  faders: Record<number, { command: string; payload?: any }>
  command: {
    standalone: number[]
    ledOn: (number | string)[]
  }
  fn: {
    noteId: (note: number, channel: number) => number
    ledOff: (buttonId: number) => number[]
    ledOn: typeof ledOn
    ledSolid: (buttonId: number, color: keyof typeof apcColors | number) => number[]
    ledFlash: (buttonId: number, color: keyof typeof apcColors | number) => number[]
    ledPulse: (buttonId: number, color: keyof typeof apcColors | number) => number[]
  }
}

export const APC40MK2: APC40MK2Device = {
  // Row 0 is the bottom row of the LedFx grid, column 9 is the right-hand column
  buttonNumbers: [
    [...track(0x31), 0x5d], // Solo 1-8 | Record
    [...track(0x32), 0x5b], // Activator 1-8 | Play
    [0x5e, 0x5f, 0x61, 0x60, 0x64, 0x65, 0x63, 0x5a, 0x66], // Up Down Left Right Nudge- Nudge+ Tap Metronome | Session Record
    [...track(0x34), 0x51], // Clip Stop 1-8 | Stop All Clips
    [0, 1, 2, 3, 4, 5, 6, 7, 0x56], // Clip Launch (bottom row) | Scene Launch 5
    [8, 9, 10, 11, 12, 13, 14, 15, 0x55],
    [16, 17, 18, 19, 20, 21, 22, 23, 0x54],
    [24, 25, 26, 27, 28, 29, 30, 31, 0x53],
    [32, 33, 34, 35, 36, 37, 38, 39, 0x52] // Clip Launch (top row) | Scene Launch 1
  ],
  defaultCommands: {
    ...colorPads(),
    // Top pad of columns 1-4 fires the trigger of the effect on Layer Mixer layer 1-4
    ...Object.fromEntries(
      [1, 2, 3, 4].map((layer) => [31 + layer, { command: 'layer-trigger', payload: { layer } }])
    ),
    // Clip Stop 1-4 picks the layer the colour pads colour (Track Select sends no MIDI in
    // Generic Mode, so it cannot be used for this)
    ...Object.fromEntries(
      [1, 2, 3, 4].map((layer) => [
        id(0x34, layer - 1),
        { command: 'layer-select', payload: { layer } }
      ])
    ),
    0x5b: { command: 'play/pause' },
    0x63: { command: 'one-shot' },
    0x5a: { command: 'scene-playlist' }
  },
  faders: {
    // Track faders 1-4 (CC 7 on channel 0-3) set the opacity of Layer Mixer layer 1-4
    ...Object.fromEntries(
      [1, 2, 3, 4].map((layer) => [
        id(0x07, layer - 1),
        { command: 'layer-opacity', payload: { layer } }
      ])
    ),
    // Master fader (CC 14) sets the global brightness
    14: { command: 'global-brightness' } // CC 0x0e on channel 0
  },
  // Other faders and knobs send CC numbers that overlap the note ids of the pads
  ignoreControlChange: true,
  colors: apcColors,
  commonColors: lpCommonColors,
  globalColors: {
    sceneActiveType: '90',
    sceneActiveColor: '15',
    sceneInactiveType: '90',
    sceneInactiveColor: '09',
    commandType: '90',
    commandColor: '0D'
  },
  command: {
    // Introduction message selecting Generic Mode (0x40), application version 1.0.0
    standalone: [0xf0, 0x47, 0x7f, 0x29, 0x60, 0x00, 0x04, 0x40, 0x01, 0x00, 0x00, 0xf7],
    ledOn: [0x90, 'buttonNumber', 'color']
  },
  fn: {
    noteId: (note, channel) => (TRACK_STRIP.includes(note) ? id(note, channel) : note),
    ledOff: (buttonId) => {
      const { note, channel } = split(buttonId)
      return [0x80 | (TRACK_STRIP.includes(note) ? channel : 0), note, 0]
    },
    ledOn,
    ledSolid: (buttonId, color) => ledOn(buttonId, color, 'solid'),
    ledFlash: (buttonId, color) => ledOn(buttonId, color, 'flash'),
    ledPulse: (buttonId, color) => ledOn(buttonId, color, 'pulse')
  }
}

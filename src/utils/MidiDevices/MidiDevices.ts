import { LaunchpadMK2 } from './LaunchpadMK2/LaunchpadMK2'
import { LaunchpadS } from './LaunchpadS/LaunchpadS'
import { LaunchpadX } from './LaunchpadX/LaunchpadX'
import { LaunchkeyMK3 } from './LaunchkeyMK3/LaunchkeyMK3'
import { LaunchkeyMiniMK3 } from './LaunchkeyMiniMK3/LaunchkeyMiniMK3'
import { LaunchkeyDevice } from './LaunchkeyDevice'
import { LaunchpadDevice } from './LaunchPadDevice'
import { LaunchpadMiniMK3 } from './LaunchpadMiniMK3/LaunchpadMiniMK3'
import { APC40MK2, APC40MK2Device } from './APC40MK2/APC40MK2'

export const Launchpad = {
  X: LaunchpadX,
  MK2: LaunchpadMK2,
  S: LaunchpadS,
  MiniMK3: LaunchpadMiniMK3
}

export const Launchkey = {
  MK3: LaunchkeyMK3,
  MiniMK3: LaunchkeyMiniMK3
}

export const Akai = {
  APC40MK2
}

export const MidiDevices = {
  Launchpad,
  Launchkey,
  Akai
}

export type IMidiDevice = LaunchkeyDevice | LaunchpadDevice | APC40MK2Device

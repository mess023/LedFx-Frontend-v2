// src/utils/commandHandler.ts
import { EffectConfig } from '../api/ledfx.types'
import useStore from '../store/useStore'
import { log } from './log'
import { Ledfx } from '../api/ledfx'

// Define payload types for better safety (optional but highly recommended)
interface ScenePayload {
  scene: string
  // any other scene-specific payload parts
}

interface EffectCommandPayload {
  // As produced by OneEffect
  virtId: string
  type: string
  config: string | EffectConfig // Config might be stringified or an object
  active: boolean
  fallback: number | boolean
}

interface OneShotPayload {
  color?: string
  ramp?: number
  hold?: number
  fade?: number
}

// Define other payload types as needed...

// Define the shape of your store's state and actions that the command handler will use
// This helps with intellisense and type checking.
type StoreApi = ReturnType<typeof useStore.getState>

// --- Layer Mixer ---
const LAYER_MIXER = 'layer_mixer'
type LiveVirtuals = Record<string, { effect?: { type?: string; config?: Record<string, any> } }>

// The store only refreshes virtuals on some pages: read the running effects from the backend,
// so a command never sends a stale effect type (a PUT with another type switches the effect)
const liveVirtuals = async (): Promise<LiveVirtuals> =>
  (await Ledfx('/api/virtuals', 'GET', undefined, false))?.virtuals || {}
const mixers = (virtuals: LiveVirtuals) =>
  Object.entries(virtuals).filter(([, v]) => v.effect?.type === LAYER_MIXER)

// Layer picked with a layer-select button: colour commands then only colour that layer
let selectedLayer: number | null = null
export const getSelectedLayer = () => selectedLayer

// Faders send a message per step: keep the latest value per layer and send at most
// one update per 50 ms (the last position always goes out)
const pendingOpacity: Record<string, number> = {}
let opacityTimer: ReturnType<typeof setTimeout> | null = null
const flushOpacity = async () => {
  opacityTimer = null
  const config = { ...pendingOpacity }
  Object.keys(pendingOpacity).forEach((key) => delete pendingOpacity[key])
  mixers(await liveVirtuals()).forEach(([virtId]) =>
    Ledfx(`/api/virtuals/${virtId}/effects`, 'PUT', { type: LAYER_MIXER, config }, false)
  )
}

// --- Global brightness ---
// Read the live value: the store's config is not refreshed after a change, so stepping from
// it repeats the same step
const setBrightness = (value: number) =>
  Ledfx('/api/config', 'PUT', { global_brightness: Math.round(value * 100) / 100 }, false)
const stepBrightness = async (delta: number) => {
  const current = Number((await Ledfx('/api/config', 'GET', undefined, false))?.global_brightness)
  setBrightness(Math.min(1, Math.max(0, (Number.isNaN(current) ? 1 : current) + delta)))
}
// The master fader sends a message per step: send the latest value at most every 50 ms
let pendingBrightness = 1
let brightnessTimer: ReturnType<typeof setTimeout> | null = null

// --- Command Strategies ---
// Each strategy takes the payload and the entire store's state/actions object
const commandStrategies: {
  [command: string]: (payload: any, store: StoreApi) => void
} = {
  scene: (payload: ScenePayload, store) => {
    store.activateScene(payload.scene)
    const sceneData = store.scenes[payload.scene]
    if (sceneData?.scene_puturl && sceneData?.scene_payload) {
      store.captivateScene(sceneData.scene_puturl, sceneData.scene_payload)
    }
  },

  'play/pause': (_payload: any, store) => {
    store.togglePause()
  },

  'brightness-up': () => stepBrightness(0.1),

  'brightness-down': () => stepBrightness(-0.1),

  // Fader: global brightness (0-1)
  'global-brightness': (payload: { value: number }) => {
    pendingBrightness = payload.value
    brightnessTimer ??= setTimeout(() => {
      brightnessTimer = null
      setBrightness(pendingBrightness)
    }, 50)
  },

  'one-shot': (payload: OneShotPayload, store) => {
    store.oneShotAll(
      payload?.color || '#0dbedc',
      payload?.ramp || 10,
      payload?.hold || 200,
      payload?.fade || 2000
    )
  },

  effect: (payload: EffectCommandPayload, store) => {
    if (!payload || typeof payload.virtId !== 'string' || typeof payload.type !== 'string') {
      console.warn('Effect command called with invalid base payload:', payload)
      return
    }
    if (payload.config) {
      try {
        const parsedConfig =
          typeof payload.config === 'string' ? JSON.parse(payload.config) : payload.config

        store.setEffect(
          payload.virtId,
          payload.type,
          parsedConfig,
          payload.active,
          payload.fallback
        )
      } catch (e) {
        console.error('Error parsing/setting effect config in commandHandler:', payload.config, e)
      }
    } else {
      console.warn('Effect command called without a config payload in commandHandler:', payload)
    }
  },
  // Sets the main colour of the running effect: `color` if the effect has one, otherwise
  // `gradient` (a single colour is a valid gradient). Only the selected layer if there is one,
  // otherwise every virtual.
  'effect-color': async (payload: { color?: string }) => {
    if (!payload?.color) return
    const virtuals = await liveVirtuals()
    const targets = selectedLayer
      ? mixers(virtuals).map(([, m]) => m.effect?.config?.[`layer_${selectedLayer}`])
      : Object.keys(virtuals)
    targets.forEach((virtId) => {
      const { type, config } = virtuals[virtId]?.effect || {}
      if (!type || !config) return
      const key = 'color' in config ? 'color' : 'gradient' in config ? 'gradient' : null
      if (key)
        Ledfx(
          `/api/virtuals/${virtId}/effects`,
          'PUT',
          { type, config: { [key]: payload.color } },
          false
        )
    })
  },
  // Pick the layer the colour commands colour; the same layer again picks all virtuals
  'layer-select': (payload: { layer: number }) => {
    if (!payload?.layer) return
    selectedLayer = selectedLayer === payload.layer ? null : payload.layer
  },
  // Fader: opacity (0-1) of a Layer Mixer layer, on every virtual running Layer Mixer
  'layer-opacity': (payload: { layer: number; value: number }) => {
    if (!payload?.layer) return
    pendingOpacity[`opacity_${payload.layer}`] = payload.value
    opacityTimer ??= setTimeout(flushOpacity, 50)
  },
  // Fires the trigger of the effect on a Layer Mixer layer (such as the flash of Flare)
  'layer-trigger': async (payload: { layer: number }) => {
    if (!payload?.layer) return
    mixers(await liveVirtuals()).forEach(([, mixer]) => {
      const layerVirtual = mixer.effect?.config?.[`layer_${payload.layer}`]
      if (layerVirtual) Ledfx(`/api/virtuals/${layerVirtual}/effects/trigger`, 'POST', {})
    })
  },
  'effect-fallback': (payload: Partial<EffectCommandPayload>, store) => {
    if (payload && typeof payload.virtId === 'string') {
      store.setEffectFallback(payload.virtId)
    }
  },

  'copy-to': (_payload: any, store) => {
    store.setFeatures('streamto', !store.features.streamto)
  },

  transitions: (_payload: any, store) => {
    store.setFeatures('transitions', !store.features.transitions)
  },

  frequencies: (_payload: any, store) => {
    store.setFeatures('frequencies', !store.features.frequencies)
  },

  'scene-playlist': (_payload: any, store) => {
    store.toggleScenePLplay()
  },
  'scan-wled': (_payload: any, store) => {
    store.scanForDevices()
  },
  smartbar: (_payload: any, store) => {
    store.ui.setSmartBarOpen(!store.ui.bars.smartBar.open)
  },
  padscreen: (_payload: any, _store) => {
    // not in useStore yet
    // store.ui.setPadScreenOpen(!store.ui.bars.padScreen.open)
  }
}

// --- The Public Execute Command Function ---
export function executeCommand(command: string, payload?: any): void {
  log.purple('CommandHandler', `Attempting to execute: ${command}`, payload)

  const handler = commandStrategies[command]
  const storeApi = useStore.getState() // Get the fresh state and all actions

  if (handler) {
    try {
      handler(payload, storeApi)
      log.purple('CommandHandler', `Executed: ${command}`)
    } catch (error) {
      log.error(
        'CommandHandler',
        `Error executing command '${command}':`,
        error,
        'Payload:',
        payload
      )
    }
  } else {
    log.warn('CommandHandler', `No handler found for command: ${command}`)
  }
}

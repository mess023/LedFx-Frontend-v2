import { ReactNode } from 'react'
import { Box, Stack, Tooltip, Typography } from '@mui/material'
import { APC40MK2 } from '../../utils/MidiDevices/APC40MK2/APC40MK2'

// Renders one assignable button: r/c index APC40MK2.buttonNumbers (row 0 = bottom row)
export type RenderButton = (
  r: number,
  c: number,
  size: { width: number; height: number },
  label: string
) => ReactNode

const PAD = { width: 58, height: 34 }
const SMALL = { width: 58, height: 26 }
const SIDE = { width: 52, height: 26 }

// Controls that only send Control Change: drawn for orientation, not assignable here
const Knob = ({ cc, size = 40 }: { cc: string; size?: number }) => (
  <Tooltip title={`Encoder, sends Control Change ${cc} (not assignable)`}>
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: '3px solid #e8892b',
        bgcolor: '#222',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        mx: 'auto'
      }}
    >
      <Typography variant="caption" color="#ccc" fontSize={10}>
        {cc}
      </Typography>
    </Box>
  </Tooltip>
)

const faderLabel = (channel: number) => {
  const fader = APC40MK2.faders[0x07 + 128 * channel]
  return fader ? `Opacity L${fader.payload.layer}` : ''
}

const Fader = ({ cc, label }: { cc: string; label?: string }) => (
  <Tooltip title={`Fader, sends Control Change ${cc}${label ? ` → ${label}` : ''}`}>
    <Stack alignItems="center" spacing={0.5} width={PAD.width}>
      <Box sx={{ width: 8, height: 90, bgcolor: '#111', borderRadius: 1, position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            left: -14,
            top: 30,
            width: 36,
            height: 16,
            bgcolor: '#555',
            borderTop: '2px solid #ddd'
          }}
        />
      </Box>
      <Typography variant="caption" fontSize={10} color={label ? 'orange' : '#888'} noWrap>
        {label || cc}
      </Typography>
    </Stack>
  </Tooltip>
)

// Track Select sends no MIDI in Generic Mode: drawn for orientation, not assignable
const TrackSelect = ({ track }: { track: number | string }) => (
  <Tooltip title={`Track Select ${track}: sends no MIDI in Generic Mode (not assignable)`}>
    <Box
      sx={{
        height: SMALL.height,
        border: '1px solid #555',
        borderRadius: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <Typography variant="caption" fontSize={10} color="#888" noWrap>
        {track}
      </Typography>
    </Box>
  </Tooltip>
)

const Label = ({ children }: { children: ReactNode }) => (
  <Typography variant="caption" fontSize={10} color="#888" textAlign="center" noWrap>
    {children}
  </Typography>
)

// Hardware layout of the APC40 Mk2: controls sit where they are on the device
const APC40MK2Layout = ({ button }: { button: RenderButton }) => {
  const cols = [0, 1, 2, 3, 4, 5, 6, 7]
  const row = (r: number, size: typeof PAD, label: (c: number) => string) =>
    cols.map((c) => <Box key={c}>{button(r, c, size, label(c))}</Box>)
  const grid = { display: 'grid', gridTemplateColumns: `repeat(9, ${PAD.width}px)`, gap: 1 }

  return (
    <Stack direction="row" spacing={4} sx={{ bgcolor: '#1b1b1b', p: 2, borderRadius: 2 }}>
      {/* Left: clip matrix and track strips */}
      <Box sx={grid}>
        {cols.map((c) => (
          <Knob key={c} cc={`CC${48 + c}`} />
        ))}
        <Label>Scene</Label>
        {[8, 7, 6, 5, 4].flatMap((r, i) => [
          ...row(r, PAD, (c) => `${32 - i * 8 + c}`),
          <Box key={`s${r}`}>{button(r, 8, PAD, `Scene ${i + 1}`)}</Box>
        ])}
        {row(3, SMALL, (c) => (c < 4 ? `Layer ${c + 1}` : `Stop ${c + 1}`))}
        <Box>{button(3, 8, SMALL, 'Stop All')}</Box>
        {cols.map((c) => (
          <TrackSelect key={c} track={c + 1} />
        ))}
        <TrackSelect track="Master" />
        {row(1, SMALL, (c) => `${c + 1}`)}
        <Label>Activator</Label>
        {row(0, SMALL, (c) => `Solo ${c + 1}`)}
        <Label>Solo</Label>
        {cols.map((c) => (
          <Fader key={c} cc="CC7" label={faderLabel(c)} />
        ))}
        <Fader cc="CC14" label="Brightness" />
      </Box>

      {/* Right: transport, device control and navigation */}
      <Stack spacing={1.5} width={4 * SIDE.width + 3 * 8}>
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          {button(1, 8, SIDE, 'Play')}
          {button(0, 8, SIDE, 'Record')}
          {button(2, 8, SIDE, 'Session')}
        </Stack>
        <Stack direction="row" spacing={1} justifyContent="flex-end" alignItems="center">
          {button(2, 7, SIDE, 'Metronome')}
          {button(2, 6, SIDE, 'Tap')}
          <Knob cc="CC13" size={36} />
        </Stack>
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          {button(2, 4, SIDE, 'Nudge -')}
          {button(2, 5, SIDE, 'Nudge +')}
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1 }}>
          {[16, 17, 18, 19, 20, 21, 22, 23].map((cc) => (
            <Knob key={cc} cc={`CC${cc}`} />
          ))}
        </Box>
        <Label>Bank Select</Label>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(3, ${SIDE.width}px)`,
            gap: 1,
            justifyContent: 'center'
          }}
        >
          <Box />
          {button(2, 0, SIDE, 'Up')}
          <Box />
          {button(2, 2, SIDE, 'Left')}
          <Box />
          {button(2, 3, SIDE, 'Right')}
          <Box />
          {button(2, 1, SIDE, 'Down')}
          <Box />
        </Box>
        <Stack direction="row" spacing={2} justifyContent="center" pt={2}>
          <Knob cc="CC47" />
          <Fader cc="CC15" />
        </Stack>
      </Stack>
    </Stack>
  )
}

export default APC40MK2Layout

import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Monitor,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Copy,
  X,
  Radio,
  CloudCheck,
  Gamepad2,
} from 'lucide-react'
import { Service, names, Data, Host } from './model'
import './director.css'

type Frame = { at: number; label: string; service: Service }
type Clock = { seconds: number; speed: number; playing: boolean; revision: number }
const path = '/api/v1/'
const studio = location.pathname === '/'
const formats = ['/stage', '/portrait']

export function Atmosphere() {
  return (
    <div className="atmosphere" aria-hidden>
      <div />
      <div />
      <div />
      <div />
    </div>
  )
}

export function Scene({ art }: { art: number }) {
  return (
    <div aria-hidden className={'scene art' + art}>
      <div className={'art' + art} />
    </div>
  )
}

function Rig({ s, h, why }: { s: Service; h: Host; why?: string }) {
  const run = s.sessions.find((r) => r.host === h.id),
    game = run && names(s.games, run.game)
  return (
    <div className={'rig ' + (game ? 'art' + game.art : 'emptyRig')}>
      {game && <Scene art={game.art} />}
      <small>
        <Monitor />
        {h.name}
      </small>
      <div>
        {game ? <strong>{game.name}</strong> : <strong>Available</strong>}
        <span>
          {why ||
            (run
              ? names(s.players, run.player).name + '   /   ' + run.height + 'p · ' + run.fps + ' FPS'
              : h.gpu)}
        </span>
      </div>
    </div>
  )
}

function Shot({ frame }: { frame: Frame }) {
  const { at, service: s } = frame
  const orbit = s.sessions.find((r) => r.host === s.hosts[1].id)
  const studioRun = s.sessions.find((r) => r.host === s.hosts[0].id)
  const game = at === 9 ? s.games[2] : at === 12 ? s.games[1] : at === 18 ? s.games[2] : s.games[0]
  const fleet = [3, 6, 9, 22].includes(at)
  return (
    <div className={'shot cut' + at}>
      {fleet ? (
        <div className="rigs">
          <small className="subtitle">
            <Radio />
            {at === 9
              ? 'Kai   /   ' + game.name
              : at === 3
                ? 'Host fleet'
                : s.sessions.length + ' connected   /   ' + s.hosts.length + ' hosts'}
          </small>
          <h1>{at === 3 ? s.name : at === 6 ? 'Now playing' : at === 9 ? 'Why the wait?' : 'AudaCity'}</h1>
          <div className="nodes">
            {s.hosts.map((h) => (
              <Rig key={h.id} s={s} h={h} why={s.queue[0]?.checks.find((c) => c.host === h.id)?.reason} />
            ))}
          </div>
          {at === 9 && <span className="caption">Only Studio PC and Orbit have Emberfall.</span>}
        </div>
      ) : at === 0 ? (
        <div className="opening">
          <h1>AudaCity</h1>
          <small>After Dark</small>
        </div>
      ) : (
        <div className={'focus art' + game.art}>
          <div className="filmArt">
            <Scene art={game.art} />
          </div>
          {at === 12 && (
            <div className="handset">
              <div className="notch" />
              <small>AudaCity / Control</small>
              <div className="phoneArt">
                <Scene art={game.art} />
                <strong>{game.name}</strong>
                <span>Aarav · Orbit</span>
              </div>
              <div className="allowance">
                <Check />
                +15 min
              </div>
            </div>
          )}
          <div className="copy">
            {at === 12 && orbit ? (
              <>
                <small>
                  <Smartphone /> Pocket Control
                </small>
                <h1>+15 min</h1>
                <strong>
                  {names(s.players, orbit.player).name} · {game.name}
                </strong>
                <span>
                  <Check /> {names(s.players, orbit.player).minutes} min allowance
                </span>
              </>
            ) : at === 18 && studioRun ? (
              <>
                <small>
                  <Gamepad2 /> {studioRun.state} on Studio PC
                </small>
                <h1>{game.name}</h1>
                <strong>Welcome, {names(s.players, studioRun.player).name}.</strong>
                <span>
                  {studioRun.height}p · {studioRun.fps} FPS
                </span>
              </>
            ) : (
              <>
                <small>
                  <CloudCheck /> Riya · {game.name}
                </small>
                <h1>{at === 15 ? 'Saving…' : 'Saved.'}</h1>
                <strong>{at === 15 ? 'Finishing on Studio PC' : 'Progress confirmed'}</strong>
                <span>{at === 15 ? 'Kai is next' : studioRun?.state + ' Emberfall'}</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function Director({
  request,
  close,
}: {
  request?: (path: string, data: Data) => Promise<Clock>
  close?: () => void
}) {
  const [vertical, orient] = useState(location.pathname === '/portrait')
  const [frames, setFrames] = useState<Frame[]>([])
  const [time, setTime] = useState<Clock>({ seconds: 0, speed: 1, playing: false, revision: -1 })
  const [error, setError] = useState(''),
    [clean, hide] = useState(!studio),
    [copied, copy] = useState(false)
  const anchor = useRef({ ...time, stamp: 0 }),
    canvas = useRef<HTMLDivElement>(null)
  function sync(next: Clock) {
    if (
      next.revision < anchor.current.revision ||
      (next.revision === anchor.current.revision && next.seconds < anchor.current.seconds)
    )
      return
    anchor.current = { ...next, stamp: performance.now() }
    setTime(next)
  }
  useEffect(() => {
    let done = false,
      timer = 0,
      raf = 0,
      last = 0
    async function poll() {
      try {
        const result = await fetch(path + 'transport')
        if (!result.ok) throw Error()
        const data = await result.json()
        if (!done) {
          sync(data)
          setError('')
        }
      } catch {
        if (!done) setError('Director disconnected')
      }
      if (!done) timer = window.setTimeout(poll, 250)
    }
    async function load() {
      try {
        const res = await fetch(path + 'storyboard')
        if (!res.ok) throw Error()
        const data = await res.json()
        await document.fonts.ready
        if (!done) {
          setFrames(data.frames)
          poll()
        }
      } catch {
        if (!done) setError('Open Director from a running showcase.')
      }
    }
    function draw(now: number) {
      const a = anchor.current
      if (a.playing && now - last > 15) {
        const seconds = Math.min(25, a.seconds + (Math.max(0, now - a.stamp) * a.speed) / 1000)
        setTime({ ...a, seconds, playing: seconds < 25 })
        last = now
      }
      raf = requestAnimationFrame(draw)
    }
    load()
    raf = requestAnimationFrame(draw)
    return () => {
      done = true
      cancelAnimationFrame(raf)
      clearTimeout(timer)
    }
  }, [])
  async function edit(data: Data) {
    try {
      if (request) sync(await request('transport', data))
    } catch {
      setError('Control unavailable')
    }
  }
  function toggle() {
    edit({ playing: !time.playing, ...(time.seconds >= 25 ? { position: 0 } : {}) })
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!studio || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (e.key === 'Escape') hide(false)
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const frame = frames.filter((f) => f.at <= time.seconds).at(-1)
  useEffect(() => {
    // Seek transitions against the same clock as OBS, including when paused.
    if (!frame) return
    for (const a of canvas.current?.getAnimations({ subtree: true }) || []) {
      a.pause()
      a.currentTime =
        (time.seconds - frame.at) * 1000 + (!time.playing && time.seconds === frame.at ? 950 : 0)
    }
  }, [frame, time, vertical])
  const url = location.origin + formats[Number(vertical)]
  return (
    <div className={'director ' + (clean ? 'clean ' : '') + (vertical ? 'tall' : 'wideShot')}>
      {!clean && (
        <div className="line">
          <h2 className="grow">Director Mode</h2>
          <button
            onClick={() => {
              orient(!vertical)
              copy(false)
            }}
          >
            {vertical ? '9 × 16' : '16 × 9'}
          </button>
          <button aria-label="Close Director" onClick={close}>
            <X />
          </button>
        </div>
      )}
      <div className="screen" onDoubleClick={() => studio && hide(!clean)}>
        <div className="stage" ref={canvas}>
          {frame && <Shot frame={frame} key={frame.at} />}
          <div className="credit">Simulated</div>
          {error && <aside>{error}</aside>}
        </div>
      </div>
      {!clean && (
        <div className="transport">
          <input
            className="scrub"
            aria-label="Timeline"
            type="range"
            min="0"
            max="25"
            step=".05"
            value={time.seconds}
            onChange={(e) => edit({ position: +e.target.value, playing: false })}
          />
          <div className="line">
            <button
              className="primary"
              aria-label={time.playing ? 'Pause reel' : 'Play reel'}
              onClick={toggle}
            >
              {time.playing ? <Pause /> : <Play />}
            </button>
            <button aria-label="Reset reel" onClick={() => edit({ position: 0, playing: false })}>
              <RotateCcw />
            </button>
            <strong className="time">{time.seconds.toFixed(1)} / 25</strong>
            <select
              aria-label="Scene"
              value={frame?.at ?? 0}
              onChange={(e) => edit({ position: +e.target.value })}
            >
              {frames.map((f) => (
                <option value={f.at} key={f.at}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Speed"
              value={time.speed}
              onChange={(e) => edit({ speed: +e.target.value })}
            >
              {[0.5, 1, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <button
              aria-label="Clean preview"
              title="Double-click or Escape to return"
              onClick={() => hide(true)}
            >
              <Maximize2 />
            </button>
          </div>
          <div className="line">
            <p className="grow">
              OBS browser source · {vertical ? '1080 × 1920' : '1920 × 1080'} · <code>{url}</code>
            </p>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  copy(true)
                } catch {
                  setError('Select the URL below to copy it.')
                }
              }}
            >
              <Copy />
              {copied ? 'Copied' : 'Copy URL'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

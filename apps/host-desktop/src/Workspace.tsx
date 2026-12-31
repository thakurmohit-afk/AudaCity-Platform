import { useState } from 'react'
import {
  MonitorPlay,
  Wifi,
  Search,
  Gamepad2,
  ChevronRight,
  Orbit,
  Gamepad,
  Activity,
  Radio,
} from 'lucide-react'
import { Service, Host, Game, Run, names, timer, fmt, Chip, played, mode } from './model'
import { Scene, Atmosphere } from './Director'
type Open = (type: string, id?: string) => void

export function sky(value?: string) {
  if (value !== 'Auto') return value || 'Sunset'
  const h = new Date().getHours()
  return h < 5 || h >= 21 ? 'Midnight' : h < 12 ? 'Dawn' : 'Sunset'
}
export function Mark({ logo }: { logo?: string }) {
  return logo === 'Orbit' ? <Orbit /> : logo === 'Arcade' ? <Gamepad /> : null
}
export function Identity({ s }: { s?: Partial<Service> }) {
  return (
    <>
      <label>
        Accent
        <select name="accent" defaultValue={s?.accent}>
          {['Peach', 'Mint', 'Lavender'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <div className="fields duo">
        {[
          ['sky', 'Skyline', 'Sunset', 'Midnight', 'Dawn', 'Auto'],
          ['logo', 'Service mark', 'Signature', 'Orbit', 'Arcade'],
        ].map(([name, title, ...items]) => (
          <label key={name}>
            {title}
            <select name={name} defaultValue={name === 'sky' ? s?.sky : s?.logo}>
              {items.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <label>
        Welcome message
        <input
          name="welcome"
          maxLength={96}
          defaultValue={s?.welcome}
          placeholder="Welcome to the arcade"
        />
      </label>
    </>
  )
}
export function Palette({
  s,
  open,
  tabs,
  nav,
}: {
  s: Service
  open: Open
  tabs: string[]
  nav: (p: number) => void
}) {
  const [q, set] = useState('')
  const results = [
    ...tabs.map((name, i) => ({ name, category: 'Page', run: () => nav(i) })),
    ...[
      'New session',
      'Add player',
      'Add host',
      'Add game',
      'Book time',
      'Resource Studio',
      'Game night',
      'Guest pass',
      'Fleet view',
    ].map((name) => ({ name, category: 'Action', run: () => open(name) })),
    ...(['hosts', 'players', 'games'] as const).flatMap((k) =>
      s[k].map((v) => {
        const category = k === 'hosts' ? 'Host' : k === 'players' ? 'Player' : 'Game'
        return { name: v.name, category, run: () => open(category, v.id) }
      }),
    ),
  ].filter((v) => (v.name + ' ' + v.category).toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault()
          results[0]?.run()
        }}
      >
        <Search />
        <input
          autoFocus
          className="grow"
          aria-label="Find anything"
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="Search games, players, actions…"
        />
      </form>
      {results.map((v) => (
        <button key={v.category + v.name} className="row" onClick={v.run}>
          {v.name}
          <small>{v.category}</small>
        </button>
      ))}
      {!results.length && <p>No matches</p>}
    </>
  )
}

export function Fleet({ s, now, open }: { s: Service; now: number; open: Open }) {
  return (
    <div className="fleet">
      {s.hosts.map((h) => {
        const r = s.sessions.find((r) => r.host === h.id),
          g = r && names(s.games, r.game),
          p = r && names(s.players, r.player)
        return (
          <button
            className={'card rigCard ' + (g ? 'art' + g.art : 'readyCard')}
            key={h.id}
            onClick={() => open('Host', h.id)}
          >
            {g && <Scene art={g.art} />}
            <div className="line">
              <div className="grow">
                <strong>{h.name}</strong>
                <p>{h.gpu}</p>
              </div>
              <Chip>{mode(r, h)}</Chip>
            </div>
            <div className="playing">
              {r && p && g ? (
                <div className="grow">
                  <b>{g.name}</b>
                  <div className="line">
                    <span className="initial">{p.name[0]}</span>
                    {p.name}
                    <span className="time">{timer(played(r, now))}</span>
                  </div>
                </div>
              ) : (
                <>
                  <Gamepad2 />
                  <span>{h.mode === 'Available' ? 'Ready for a player' : h.mode}</span>
                </>
              )}
              <ChevronRight />
            </div>
            <div className="line foot">
              <MonitorPlay />
              {(r || h).height}p · {(r || h).fps} FPS
              <span className="grow" />
              <Wifi />
              {(r || h).mbps} Mbps{!r ? ' max' : ''}
            </div>
          </button>
        )
      })}
    </div>
  )
}

export function Readiness({ s, g, open }: { s: Service; g: Game; open: Open }) {
  return (
    <>
      <h3>
        <Activity />
        Game readiness
      </h3>
      {s.hosts.map((h) => {
        const issue = !g.hosts.includes(h.id)
          ? 'Missing installation'
          : h.agent && !h.approved?.includes(g.id)
            ? 'Approval needed'
            : h.mode !== 'Available'
              ? h.mode
              : s.sessions.some((r) => r.host === h.id)
                ? 'In use'
                : 'Ready in simulation'
        return (
          <button key={h.id} className="row" onClick={() => open('Host', h.id)}>
            {h.name}
            <p>{issue}</p>
          </button>
        )
      })}
      <p>
        Launch, confined input, application capture and physical save checks are unverified. Live launch is
        disabled.
      </p>
    </>
  )
}

export function Timeline({ run }: { run: Run }) {
  return (
    <>
      <h3>
        <Radio />
        Session timeline
      </h3>
      {run.timeline?.map((v, i) => (
        <div className="line milestone" key={i}>
          <i />
          {v.message}
          <span className="grow" />
          <p>{fmt(v.at)}</p>
        </div>
      )) || <p>No events recorded for this session.</p>}
    </>
  )
}

export function Health({ h, now, demo, r }: { h: Host; now: number; demo: boolean; r?: Run }) {
  const metrics = [
    ['GPU', '%', r ? 72 : 7],
    ['CPU', '%', r ? 44 : 9],
    ['Memory', '%', r ? 62 : 26],
    ['Upload', ' Mbps', r ? r.mbps * 0.8 : 0],
    ['Latency', ' ms', r ? 23 : 0],
    ['Encode', ' ms', r ? 6 : 0],
  ] as const
  return (
    <>
      <h3>
        <Activity />
        Host health
      </h3>
      {h.mode === 'Needs review' ? (
        <p className="red">Review progress before allowing new sessions.</p>
      ) : h.agent ? (
        <p>
          Adapter · {h.expires! > now ? 'Heartbeat received' : 'Offline, reconnect locally'} ·{' '}
          {h.local?.height}p / {h.local?.fps} FPS / {h.local?.mbps} Mbps
        </p>
      ) : (
        <p>Local simulation · No hardware connected</p>
      )}
      {h.agent && h.samples?.length && (
        <>
          <p>Windows · reported by agent · {Math.max(0, now - h.samples.at(-1)!.at)}s ago</p>
          <div className="signals">
            {(['cpu', 'memory'] as const).map((key) => {
              const values = h.samples!.map((sample) => sample[key])
              return (
                <div key={key}>
                  <p>{key === 'cpu' ? 'CPU' : 'Memory'}</p>
                  <strong>{values.at(-1)}%</strong>
                  <svg viewBox="0 0 124 32" preserveAspectRatio="none">
                    <polyline
                      points={values
                        .map((v, i) => [124 - (values.length - 1 - i) * 4, 30 - v * 0.28].join(','))
                        .join(' ')}
                      fill="none"
                      stroke="currentColor"
                    />
                  </svg>
                </div>
              )
            })}
          </div>
        </>
      )}
      {demo && !h.agent && (
        <>
          <p>Illustrative signals · simulated readings</p>
          <div className="signals">
            {metrics.map(([label, unit, base], i) => {
              const values = Array.from({ length: 32 }, (_, j) =>
                Math.round(
                  base *
                    (1 + 0.065 * Math.sin((now + j) * 0.83 + i) + 0.12 * Math.cos((now + j) * 0.38 + i)),
                ),
              )
              return (
                <div key={label}>
                  <p>{label}</p>
                  <strong>
                    {values.at(-1)}
                    {unit}
                  </strong>
                  <svg viewBox="0 0 124 32" preserveAspectRatio="none">
                    <polyline
                      points={values
                        .map((v, x) => [x * 4, 30 - (22 * v) / Math.max(1, base)].join(','))
                        .join(' ')}
                      fill="none"
                      stroke="currentColor"
                    />
                  </svg>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
export function Resources({ s, save }: { s: Service; save: (v: Record<string, unknown>) => void }) {
  const [budget, set] = useState(s.budget),
    [height, res] = useState(s.height),
    [fps, rate] = useState(s.fps),
    [mbps, bitrate] = useState(s.mbps)
  const used = s.sessions.reduce((n, r) => n + r.mbps, 0)
  const plans = s.hosts
    .filter((h) => h.mode === 'Available' && !s.sessions.some((r) => r.host === h.id))
    .map((h) => {
      const px = Math.min(height, h.height, h.local?.height ?? 2160)
      return {
        h,
        px,
        fps: Math.min(fps, h.fps, h.local?.fps ?? 60),
        cost: Math.min(
          mbps,
          h.mbps,
          h.local?.mbps ?? 65,
          px === 720 ? 12 : px === 1080 ? 25 : px === 1440 ? 40 : 60,
        ),
      }
    })
    .sort((a, b) => a.cost - b.cost)
  let spent = used,
    count = 0
  for (const item of plans)
    if (spent + item.cost <= budget) {
      spent += item.cost
      count++
    }
  return (
    <>
      <article>
        <small>Estimated additional seats</small>
        <h2>
          {count} of {plans.length} free PCs
        </h2>
        <div className="meter">
          <div style={{ width: Math.min(100, (100 * used) / Math.max(budget, 1)) + '%' }} />
        </div>
        <p>
          {used} Mbps reserved · {Math.max(0, budget - used)} Mbps free
        </p>
      </article>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save({ name: s.name, accent: s.accent, budget, height, fps, mbps })
        }}
      >
        <label>
          Shared upload · Mbps
          <input
            type="number"
            value={budget || ''}
            required
            min={5}
            max={10000}
            onChange={(e) => set(+e.target.value)}
          />
        </label>
        <div className="fields duo">
          <label>
            Resolution
            <select value={height} onChange={(e) => res(+e.target.value)}>
              {[720, 1080, 1440, 2160].map((n) => (
                <option value={n} key={n}>
                  {n}p
                </option>
              ))}
            </select>
          </label>
          <label>
            Frame rate
            <select value={fps} onChange={(e) => rate(+e.target.value)}>
              {[30, 45, 60].map((n) => (
                <option key={n} value={n}>
                  {n} FPS
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Stream ceiling · {mbps} Mbps
          <input type="range" min={5} max={65} value={mbps} onChange={(e) => bitrate(+e.target.value)} />
        </label>
        {plans.map((v) => (
          <div className="row" key={v.h.id}>
            {v.h.name}
            <p>
              {v.px}p · {v.fps} FPS · {v.cost} Mbps
            </p>
          </div>
        ))}
        <p>
          {budget < used
            ? 'Budget below current reservations.'
            : 'Estimate uses PC and service caps. Game access, reservations and progress can further restrict placement.'}
        </p>
        <button className="primary wide" disabled={budget < used}>
          Apply to new sessions
        </button>
      </form>
    </>
  )
}

export function Recap({ s, now }: { s: Service; now: number }) {
  const cutoff = now - 7 * 86400
  const sessions = [
    ...s.history,
    ...s.sessions.map((r) => ({ ...r, ended: now, seconds: played(r, now) })),
  ].filter((r) => r.ended >= cutoff)
  const duration = (r: (typeof sessions)[number]) => Math.min(r.seconds, Math.max(0, r.ended - cutoff))
  const total = sessions.reduce((t, r) => t + duration(r), 0)
  const games = s.games
    .map((g) => ({
      g,
      seconds: sessions.filter((r) => r.game === g.id).reduce((t, r) => t + duration(r), 0),
    }))
    .sort((a, b) => b.seconds - a.seconds)
  const sweep = sessions
    .flatMap((r) => [
      [r.started, 1],
      [r.ended, -1],
    ])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let active = 0,
    peak = 0
  for (const [, delta] of sweep) peak = Math.max(peak, (active += delta))
  return (
    <>
      <div className="sky recap">
        <Atmosphere />
        <div className="skyContent">
          <small>Last seven days · {s.name}</small>
          <h1>{timer(total)}</h1>
          <strong>
            {peak} peak seats · {games[0]?.seconds ? games[0].g.name + ' most played' : 'No playtime yet'}
          </strong>
        </div>
      </div>
      <article>
        <h3>Host utilization · seven days</h3>
        {s.hosts.map((h) => {
          const seconds = sessions.filter((r) => r.host === h.id).reduce((t, r) => t + duration(r), 0)
          return (
            <div className="row" key={h.id}>
              {h.name}
              <p>
                {timer(seconds)} · {(seconds / 6048).toFixed(2)}%
              </p>
            </div>
          )
        })}
      </article>
    </>
  )
}

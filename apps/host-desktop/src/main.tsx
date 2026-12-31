import React, { useState, useEffect, useRef, FormEvent, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { motion, MotionConfig } from 'motion/react'
import {
  LayoutDashboard,
  Monitor,
  Radio,
  Users,
  Gamepad2,
  CalendarDays,
  Database,
  ChartNoAxesCombined,
  Settings,
  Plus,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Bell,
  Pause,
  Play,
  X,
  Check,
  Activity,
  Menu,
  Smartphone,
  MoreHorizontal,
  CalendarClock,
  Upload,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import '@fontsource/yellowtail'
import './style.css'
import {
  Search,
  Clapperboard,
  Maximize2,
  SlidersHorizontal,
  Ticket,
  CalendarPlus,
  Heart,
  Sparkles,
} from 'lucide-react'
import { Director, Atmosphere, Scene } from './Director'
import {
  Fleet,
  Palette,
  Identity,
  Timeline,
  Readiness,
  Health,
  Resources,
  Recap,
  Mark,
  sky,
} from './Workspace'
import './polish.css'

import {
  Limits,
  Item,
  Host,
  Game,
  Request,
  Run,
  Booking,
  Model,
  Panel,
  Data,
  names,
  fmt,
  pad,
  timer,
  played,
  mode,
  Chip,
  Cover,
} from './model'
const tabs = [
  'Overview',
  'Hosts',
  'Sessions',
  'Players',
  'Library',
  'Schedule',
  'Saves',
  'Analytics',
  'Settings',
]
const icons = [
  LayoutDashboard,
  Monitor,
  Radio,
  Users,
  Gamepad2,
  CalendarDays,
  Database,
  ChartNoAxesCombined,
  Settings,
]
const extras = ['New session', 'Add host', 'New session', 'Add player', 'Add game', 'Book time']
const api = '/api/v1/'
const launch = location.hash.slice(1)
if (launch) {
  sessionStorage.setItem('launch', launch)
  sessionStorage.removeItem('owner')
  history.replaceState(null, '', location.pathname)
}
async function request(path: string, data?: Data) {
  const res = await fetch(api + path, {
    method: data ? 'POST' : 'GET',
    body: data ? JSON.stringify(data) : undefined,
    headers: {
      'Content-Type': 'application/json',
      Authorization:
        'Bearer ' + (sessionStorage.getItem('owner') || sessionStorage.getItem('launch') || ''),
    },
  })
  const body = await res.json()
  if (!res.ok) throw Error(body.error || 'Connection refused')
  if (body.token) sessionStorage.setItem('owner', body.token)
  return body
}
function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <label>
      {title}
      {children}
    </label>
  )
}
function Pick({
  title,
  name,
  items,
  value,
}: {
  title: string
  name: string
  items: Item[]
  value?: string
}) {
  return (
    <Field title={title}>
      <select name={name} defaultValue={value || ''} required>
        <option value="" disabled>
          Choose {title.toLowerCase()}
        </option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </Field>
  )
}
function LimitFields({ value }: { value?: Limits }) {
  return (
    <div className="fields">
      {[
        ['height', 'Resolution', [720, 1080, 1440, 2160]],
        ['fps', 'Frame rate', [30, 45, 60]],
      ].map(([key, title, values]) => (
        <Field key={String(key)} title={String(title)}>
          <select
            name={String(key)}
            defaultValue={value?.[key as keyof Limits] ?? (values as number[]).at(-1)}
          >
            {(values as number[]).map((v) => (
              <option key={v} value={v}>
                {v}
                {key === 'fps' ? ' FPS' : 'p'}
              </option>
            ))}
          </select>
        </Field>
      ))}
      <Field title="Max Mbps">
        <input name="mbps" type="number" defaultValue={value?.mbps ?? 55} min={5} max={65} required />
      </Field>
    </div>
  )
}
function formData(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  const f = new FormData(e.currentTarget)
  const data: Data = Object.fromEntries(f.entries())
  for (const key of ['budget', 'height', 'fps', 'mbps', 'minutes', 'duration', 'art', 'revision'])
    if (f.has(key)) data[key] = f.get(key) === '' ? null : Number(f.get(key))
  for (const key of ['hosts', 'players', 'games']) data[key] = f.getAll(key)
  for (const key of ['start', 'expires'])
    data[key] = f.get(key) ? Math.floor(new Date(String(f.get(key))).getTime() / 1000) : 0
  data.scheduled = f.has('scheduled')
  return data
}
function Welcome({ locked, onSubmit }: { locked?: boolean; onSubmit: (data: Data) => void }) {
  const draft = JSON.parse(sessionStorage.getItem('setupDraft') || '{}')
  const [step, set] = useState(locked ? 1 : draft.name ? 2 : 0)
  const [theme, choose] = useState(draft.sky || 'Sunset')
  const headings = [
    'Your own arcade.',
    'Name your service',
    'Secure your account',
    'Set streaming limits',
    'Ready for players',
  ]
  return (
    <main className={'welcome intro ' + sky(theme)}>
      <Atmosphere />
      <div className="brand">
        AudaCity <em>HOST</em>
      </div>
      <form
        onSubmit={(e) => {
          const data = formData(e)
          if (!locked && step > 0) {
            const { password, ...safe } = data
            sessionStorage.setItem('setupDraft', JSON.stringify({ ...draft, ...safe }))
          }
          if (step === 4 || locked) onSubmit(data)
          else set(step + 1)
        }}
      >
        <small>
          {locked ? 'Owner access' : step ? 'Service setup  /  0' + step + ' of 04' : 'AudaCity platform'}
        </small>
        <h1 key={step}>{locked ? 'Welcome back.' : headings[step]}</h1>
        {locked ? (
          <>
            <Field title="Owner">
              <input name="name" required />
            </Field>
            <Field title="Password">
              <input name="password" type="password" required />
            </Field>
          </>
        ) : (
          <>
            <div hidden={step !== 0}>
              <p>
                Manage your gaming PCs, share your library and give every player a place to pick up where
                they left off.
              </p>
            </div>
            <div hidden={step !== 1}>
              <Field title="Service name">
                <input
                  name="name"
                  defaultValue={draft.name || 'Midnight Arcade'}
                  maxLength={48}
                  required={step >= 1}
                />
              </Field>
              <div
                onChange={(e) => {
                  const t = e.target
                  if (t instanceof HTMLSelectElement && t.name === 'sky') choose(t.value)
                }}
              >
                <Identity s={draft} />
              </div>
            </div>
            <div hidden={step !== 2}>
              <Field title="Owner name">
                <input
                  name="owner"
                  defaultValue={draft.owner}
                  autoComplete="username"
                  required={step >= 2}
                />
              </Field>
              <Field title="Password · at least 10 characters">
                <input
                  name="password"
                  type="password"
                  minLength={10}
                  maxLength={128}
                  required={step >= 2}
                  autoComplete="new-password"
                />
              </Field>
            </div>
            <div hidden={step !== 3}>
              <fieldset className="setupCaps" disabled={step < 3}>
                <Field title="Shared upload budget · Mbps">
                  <input
                    type="number"
                    name="budget"
                    defaultValue={draft.budget || 80}
                    min={5}
                    max={10000}
                    required
                  />
                </Field>
                <LimitFields value={draft} />
                <p>Each session also respects the selected PC, game and player limits.</p>
              </fieldset>
            </div>
            <div hidden={step !== 4}>
              <p>
                Your private workspace starts empty. Add a simulated PC, a player and a game to test
                placement. Live game launch and device installation are disabled.
              </p>
            </div>
          </>
        )}
        <section>
          {step > 0 && !locked && (
            <button type="button" onClick={() => set(step - 1)}>
              <ArrowLeft /> Back
            </button>
          )}
          <button className="primary">
            {locked
              ? 'Sign in'
              : step === 0
                ? 'Create a service'
                : step === 4
                  ? 'Open dashboard'
                  : 'Continue'}
            <ArrowRight />
          </button>
        </section>
      </form>
      <footer>DEVELOPMENT EDITION &nbsp; / &nbsp; LOCAL ONLY</footer>
    </main>
  )
}
function App() {
  const [data, update] = useState<Model>()
  const [page, go] = useState(0),
    [panel, show] = useState<Panel>(),
    [error, notify] = useState('')
  const [director, direct] = useState(false)
  const [pass, issued] = useState('')
  const [agent, claim] = useState<{ code: string; games: Item[] }>()
  const [code, pair] = useState(''),
    [compact, collapse] = useState(false),
    [busy, working] = useState(false)
  const [stale, offline] = useState(false),
    [now, clock] = useState(0)
  const pending = useRef(false),
    version = useRef(0)
  const dialog = useRef<HTMLDialogElement>(null)
  function open(type: string, id?: string) {
    notify('')
    pair('')
    claim(undefined)
    issued('')
    show({ type, id, version: version.current })
  }
  function close() {
    show(undefined)
    notify('')
    pair('')
  }
  function nav(p: number) {
    go(p)
    close()
    window.scrollTo(0, 0)
  }
  function accept(next: Model) {
    if (next.service) sessionStorage.removeItem('setupDraft')
    update(next)
    version.current = next.rev || 0
    clock(next.now)
    offline(false)
  }
  async function sync() {
    if (pending.current) return
    const start = version.current
    try {
      const next = await request('service')
      if (!pending.current && start === version.current) accept(next)
    } catch (e) {
      offline(true)
      if ((e as Error).message === 'Open the current control link') {
        sessionStorage.removeItem('owner')
        update(undefined)
        close()
      }
      if (!version.current || (e as Error).message === 'Open the current control link')
        notify((e as Error).message)
    }
  }
  useEffect(() => {
    const toggle = () => document.documentElement.classList.toggle('sleep', document.hidden)
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && data?.service && !director) {
        e.preventDefault()
        open('Search')
      }
    }
    document.addEventListener('visibilitychange', toggle)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('visibilitychange', toggle)
      window.removeEventListener('keydown', key)
    }
  }, [!!data?.service, director])
  useEffect(() => {
    sync()
    const t = setInterval(() => {
      if (!document.hidden) sync()
    }, 3500)
    const t2 = setInterval(() => clock((n) => n + 1), 1000)
    return () => {
      clearInterval(t)
      clearInterval(t2)
    }
  }, [])
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal()
  }, [panel])
  async function send(action: string, payload: Data = {}, keep = false) {
    if (pending.current) return
    pending.current = true
    working(true)
    notify('')
    try {
      if (action === 'invite') {
        const result = await request('invite', { ...payload, rev: panel?.version ?? version.current })
        issued(result.code)
        accept(await request('service'))
        return
      }
      if (action === 'agent-code') {
        claim(await request(action, payload))
        return
      }
      if (['login', 'pair', 'unpair', 'logout'].includes(action)) {
        const out = await request(action, payload)
        if (action === 'pair') {
          pair(out.code)
          return
        }
        if (action === 'logout') sessionStorage.removeItem('owner')
        accept(await request('service'))
      } else accept(await request('commands', { action, payload, rev: panel?.version ?? version.current }))
      if (!keep) close()
      else show((old) => (old ? { ...old, version: version.current } : old))
    } catch (e) {
      notify((e as Error).message)
    } finally {
      pending.current = false
      working(false)
    }
  }
  const s = data?.service
  if (!data)
    return (
      <main className="welcome">
        <h2>{error || 'Connecting…'}</h2>
        <p>Open the private URL printed by Control.</p>
      </main>
    )
  if (!s)
    return (
      <>
        <Welcome locked={data.locked} onSubmit={(v) => send(data.locked ? 'login' : 'create', v)} />
        {error && <aside>{error}</aside>}
      </>
    )
  if (director && data.demo && !data.mobile)
    return <Director request={request} close={() => direct(false)} />
  const host = (id: string) => names(s.hosts, id),
    player = (id: string) => names(s.players, id),
    game = (id: string) => names(s.games, id)
  const active = (h: Host) => s.sessions.find((r) => r.host === h.id)
  const free = s.hosts.filter((h) => !active(h) && h.mode === 'Available').length
  const used = s.sessions.reduce((total, r) => total + r.mbps, 0)
  const bookings = s.bookings.filter((b) => b.end > now).sort((a, b) => a.start - b.start)
  const count = s.saves.filter((v) => v.review).length
  const alerts = count + s.queue.length + s.hosts.filter((h) => h.mode === 'Offline').length
  const type = panel?.type,
    id = panel?.id
  const r = namesById(s.sessions, id),
    h = names(s.hosts, id),
    p = names(s.players, id),
    g = names(s.games, id)
  const save = namesById(s.saves, id)
  const waiting = namesById(s.queue, id)
  const group = namesById(s.groups || [], id)
  const historyRun = namesById(s.history, id)
  const personal = h?.after === 'Personal'
  const nextStep = !s.hosts.length
    ? 'Add host'
    : !s.players.length
      ? 'Add player'
      : !s.games.length
        ? 'Add game'
        : null
  const runCommand = (action: string, extra: Data = {}, keep = false) =>
    r && send(action, { id, generation: r.generation, ...extra }, keep)
  const detail = (r: Run) => open('Session', r.id)
  function empty(text: string) {
    return <p className="empty">{text}</p>
  }
  const fleet = s.hosts.length ? (
    <Fleet s={s} now={now} open={open} />
  ) : (
    <button className="card idle" onClick={() => open('Add host')}>
      <Plus />
      Add your first host
    </button>
  )
  const queue = (
    <article>
      <h3>
        <Users />
        Waiting queue <b>{s.queue.length}</b>
      </h3>
      {s.queue.map((q) => (
        <div key={q.id} className="row">
          <Cover game={game(q.game)} />
          <div className="grow">
            <strong>{player(q.player).name}</strong>
            <p>
              {game(q.game).name} · {q.reason}
            </p>
          </div>
          <button className="link" onClick={() => open('Why waiting?', q.id)}>
            Why?
          </button>
          <button aria-label="Cancel request" onClick={() => send('cancel', { id: q.id })}>
            <X />
          </button>
        </div>
      ))}
      {!s.queue.length && empty('No players waiting')}
    </article>
  )
  const calendar = (
    <article>
      <h3>
        <CalendarClock />
        Upcoming bookings
      </h3>
      {bookings.slice(0, page === 0 ? 2 : undefined).map((b) => (
        <div className="row" key={b.id}>
          <Cover game={game(b.game)} />
          <div className="grow">
            <strong>
              {player(b.player).name} · {game(b.game).name}
            </strong>
            <p>
              {b.title && b.title + ' · '}
              {host(b.host).name} · {fmt(b.start)}
            </p>
          </div>
          {page === 5 ? (
            <button
              onClick={() => (b.event ? open('Cancel game night', b.id) : send('unbook', { id: b.id }))}
            >
              {b.event ? 'Cancel event' : 'Cancel'}
            </button>
          ) : (
            <button aria-label="Schedule" onClick={() => nav(5)}>
              <ChevronRight />
            </button>
          )}
        </div>
      ))}
      {!bookings.length && empty('No bookings scheduled')}
    </article>
  )
  const sessions = (
    <article>
      <h3>
        <Radio />
        Sessions <b>{s.sessions.length}</b>
      </h3>
      {s.sessions.map((r) => (
        <button className="row" key={r.id} onClick={() => detail(r)}>
          <Cover game={game(r.game)} />
          <div className="grow">
            <strong>{game(r.game).name}</strong>
            <p>
              {player(r.player).name} · {host(r.host).name}
            </p>
          </div>
          <span className="time">{timer(played(r, now))}</span>
          <Chip>{r.state}</Chip>
          <ChevronRight />
        </button>
      ))}
      {!s.sessions.length && empty('No active sessions')}
    </article>
  )
  const events = (
    <article>
      <h3>
        <Activity />
        Recent activity
      </h3>
      {s.events.slice(0, 30).map((v, i) => (
        <div key={i} className="row">
          <div className="grow">{v.message}</div>
          <p>{fmt(v.at)}</p>
        </div>
      ))}
    </article>
  )
  const meter = (
    <article>
      <h3>
        <Upload />
        Upload reserved <span className="grow" />
        {used} / {s.budget} Mbps
      </h3>
      <div className="meter">
        <div style={{ width: (used / s.budget) * 100 + '%' }} />
      </div>
      <p>{s.budget - used} Mbps available for new sessions</p>
    </article>
  )
  const overview = (
    <>
      <div className="sky">
        <Atmosphere />
        <div className="skyContent">
          <small className={s.online ? '' : 'closed'}>
            <i />
            {s.online ? 'Admissions open' : 'Admissions closed'}
          </small>
          <h1>
            <Mark logo={s.logo} />
            {s.name}
          </h1>
          {s.welcome && <p className="greeting">{s.welcome}</p>}
          <section className="figures">
            {[
              [s.sessions.filter((r) => r.state === 'Playing').length, 'Playing now'],
              [s.queue.length, 'Waiting'],
              [free, 'Hosts free'],
            ].map(([n, l], i) => (
              <button key={l} onClick={() => nav(i === 2 ? 1 : 2)}>
                <strong>{pad(+n)}</strong>
                <span>{l}</span>
              </button>
            ))}
          </section>
        </div>
        <button className="glass" onClick={() => send('admissions')}>
          {s.online ? <Pause /> : <Play />}
          {s.online ? 'Pause admissions' : 'Open admissions'}
        </button>
      </div>
      {nextStep && (
        <button className="row setupNext" onClick={() => open(nextStep)}>
          <Sparkles />
          Finish setup · {nextStep}
          <ArrowRight />
        </button>
      )}
      {!!s.sessions.length && (
        <div className="swipe">
          {s.sessions.map((r) => (
            <button className={'thumb art' + game(r.game).art} key={r.id} onClick={() => detail(r)}>
              <Scene art={game(r.game).art} />
              <small>
                {r.state} · {host(r.host).name}
              </small>
              <strong>{game(r.game).name}</strong>
              <span>
                {player(r.player).name} · {timer(played(r, now))}
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
      )}
      <div className="sectionHead">
        <h2 className="grow">Host fleet</h2>
        <button className="link" onClick={() => open('Fleet view')}>
          <Maximize2 />
          Fleet view
        </button>
        <button className="link" onClick={() => nav(1)}>
          All hosts
          <ArrowRight />
        </button>
      </div>
      {fleet}
      <div className="pair">
        {queue}
        {calendar}
      </div>
    </>
  )
  const pages = [
    overview,
    <>
      <div className="tools">
        <button onClick={() => open('Resource Studio')}>
          <SlidersHorizontal />
          Resource Studio
        </button>
        <button onClick={() => open('Fleet view')}>
          <Maximize2 />
          Fleet view
        </button>
      </div>
      {fleet}
      {meter}
    </>,
    <>
      {sessions}
      {queue}
    </>,
    <article>
      <div className="tools">
        <button onClick={() => open('Guest pass')}>
          <Ticket />
          Guest pass
        </button>
        <button onClick={() => open('Access group')}>
          <Users />
          New group
        </button>
      </div>
      {s.groups?.map((v) => (
        <button key={v.id} className="row" onClick={() => open('Access group', v.id)}>
          <Users />
          <span className="grow">{v.name}</span>
          <p>
            {v.players.length} players · {v.games.length} games
          </p>
          <ChevronRight />
        </button>
      ))}
      {s.passes
        ?.filter((v) => v.expires > now)
        .map((v) => (
          <div className="row" key={v.id}>
            <Ticket />
            <div className="grow">
              Guest · {v.minutes} min<p>Expires {fmt(v.expires)}</p>
            </div>
            <button onClick={() => send('revokePass', { id: v.id })}>Revoke</button>
          </div>
        ))}
      {s.players.map((p) => (
        <button key={p.id} className="row" onClick={() => open('Player', p.id)}>
          <div className="avatar">{p.name[0]}</div>
          <div className="grow">
            <strong>{p.name}</strong>
            <p>
              {p.minutes === null ? 'Unlimited' : Math.ceil(p.minutes) + ' min'} · {p.height}p · {p.mbps}{' '}
              Mbps
            </p>
          </div>
          <Chip>{p.suspended ? 'Suspended' : p.scheduled ? 'Scheduled' : 'Available'}</Chip>
          <ChevronRight />
        </button>
      ))}
      {!s.players.length && empty('Create your first player to grant game access.')}
    </article>,
    <div className="library">
      {s.games.map((g) => (
        <button className="poster" key={g.id} onClick={() => open('Game', g.id)}>
          <Cover game={g} />
          <small>{g.archived ? 'Archived' : g.collection}</small>
          <h2>{g.name}</h2>
          <p>
            {g.hosts.length} hosts · {g.players.length} players
          </p>
        </button>
      ))}
      {!s.games.length && empty('Add a game and select the PCs that can run it.')}
    </div>,
    <>
      <div className="tools">
        <button onClick={() => open('Game night')}>
          <CalendarPlus />
          Game night
        </button>
      </div>
      {calendar}
    </>,
    <article>
      {s.saves.map((v) => (
        <button className="row" key={v.id} onClick={() => open('Progress', v.id)}>
          <Cover game={game(v.game)} />
          <div className="grow">
            <strong>
              {player(v.player).name} · {game(v.game).name}
            </strong>
            <p>
              {host(v.host).name} · Revision {v.selected}
            </p>
          </div>
          <Chip>{v.review ? 'Needs review' : 'Confirmed'}</Chip>
          <ChevronRight />
        </button>
      ))}
      {!s.saves.length && empty('Progress appears after a session ends.')}
    </article>,
    <>
      <Recap s={s} now={now} />
      <div className="fleet">
        {[
          [s.history.length, 'Completed sessions'],
          [timer(s.history.reduce((total, r) => total + r.seconds, 0)), 'Connected time'],
          [s.history.filter((r) => r.review).length, 'Unconfirmed exits'],
        ].map(([value, name]) => (
          <article key={name}>
            <small>{name}</small>
            <h2 className="time">{value}</h2>
          </article>
        ))}
      </div>
      {meter}
      <article>
        <h3>Game activity</h3>
        {s.games.map((g) => {
          const seconds = s.history
            .filter((r) => r.game === g.id)
            .reduce((total, r) => total + r.seconds, 0)
          return (
            <div key={g.id} className="row">
              <Cover game={g} />
              <div className="grow">
                {g.name}
                <div className="meter">
                  <div
                    style={{
                      width:
                        (seconds /
                          Math.max(
                            1,
                            s.history.reduce((a, r) => a + r.seconds, 0),
                          )) *
                          100 +
                        '%',
                    }}
                  />
                </div>
              </div>
              {timer(seconds)}
            </div>
          )
        })}
      </article>
      <article>
        <h3>Completed sessions · {s.history.length}</h3>
        {s.history.map((r) => (
          <button className="row" key={r.id} onClick={() => open('Session history', r.id)}>
            <Cover game={game(r.game)} />
            <div className="grow">
              {player(r.player).name} · {game(r.game).name}
              <p>
                {host(r.host).name} · {r.review ? 'Needs review' : 'Confirmed'}
              </p>
            </div>
            {timer(r.seconds)}
          </button>
        ))}
      </article>
      {events}
    </>,
    <article>
      <h3>Service settings</h3>
      {[
        'Edit service',
        'Resource Studio',
        ...(data.mobile
          ? []
          : [
              'Pair Android',
              'Revoke mobile access',
              ...(data.demo ? ['Reset showcase'] : ['Lock workspace']),
            ]),
      ].map((t) => (
        <button className="row" key={t} onClick={() => open(t)}>
          <span className="grow">{t}</span>
          <ChevronRight />
        </button>
      ))}
      <h3>Player sign-in</h3>
      <p>
        Open <code>{location.origin}/play</code> on this device. Players sign in with their own account.
      </p>
      <p>
        All hosts in this development workspace are simulated. No desktop, games or installed services are
        accessed.
      </p>
    </article>,
  ]
  const edit =
    type === 'Add host' || type === 'Edit host'
      ? 'host'
      : type === 'Add player' || type === 'Edit player'
        ? 'player'
        : type === 'Add game' || type === 'Edit game'
          ? 'game'
          : type === 'Edit service'
            ? 'service'
            : ''
  const subject = h || p || g || (edit === 'service' ? s : undefined)
  const choose = (k: 'hosts' | 'players', title: string) => (
    <fieldset>
      <legend>{title}</legend>
      {s[k].map((item) => (
        <label key={item.id} className="check">
          <input type="checkbox" name={k} value={item.id} defaultChecked={g?.[k].includes(item.id)} />
          {item.name}
        </label>
      ))}
      {!s[k].length && <p>Add {k} first.</p>}
    </fieldset>
  )
  const newRun = type === 'New session' || type === 'Book time'
  const form = (
    <form
      key={type + String(id)}
      onSubmit={(e) => {
        const fields = formData(e)
        send(edit || (type === 'New session' ? 'play' : 'book'), {
          ...fields,
          id,
          request: crypto.randomUUID(),
        })
      }}
    >
      {edit && (
        <Field title="Name">
          <input name="name" defaultValue={subject?.name} maxLength={48} required />
        </Field>
      )}
      {edit === 'host' && (
        <>
          <Field title="Graphics card">
            <input name="gpu" defaultValue={h?.gpu} placeholder="GPU model" required />
          </Field>
          <p>Simulated capacity only. No hardware is connected.</p>
        </>
      )}
      {edit === 'player' && (
        <>
          <Field title={p ? 'Reset password · optional' : 'Password · 10 characters minimum'}>
            <input
              type="password"
              name="password"
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              required={!p}
            />
          </Field>
          <Field title="Minutes · leave blank for unlimited">
            <input
              name="minutes"
              type="number"
              min={0}
              defaultValue={p?.minutes == null ? '' : Math.ceil(p.minutes)}
            />
          </Field>
          <Field title="Access expires · local time">
            <input
              type="datetime-local"
              name="expires"
              defaultValue={p?.expires ? localTime(p.expires) : ''}
            />
          </Field>
          <label className="check">
            <input type="checkbox" name="scheduled" defaultChecked={p?.scheduled} />
            Bookings only
          </label>
        </>
      )}
      {edit === 'game' && (
        <>
          <Field title="Collection">
            <input name="collection" defaultValue={g?.collection || 'Featured'} required />
          </Field>
          <Field title="Cover">
            <select name="art" defaultValue={g?.art || 0}>
              <option value="0">Sunset</option>
              <option value="1">Expedition</option>
              <option value="2">Citadel</option>
            </select>
          </Field>
          {choose('hosts', 'Simulated installations')}
          {choose('players', 'Granted players')}
        </>
      )}
      {edit === 'service' && (
        <>
          <Field title="Shared upload budget · Mbps">
            <input name="budget" type="number" min={5} max={10000} defaultValue={s.budget} required />
          </Field>
          <Identity s={s} />
        </>
      )}
      {edit && (
        <>
          <h3>Stream limits</h3>
          <LimitFields value={subject} />
          <p>Limits apply to new sessions.</p>
        </>
      )}
      {newRun && (
        <>
          <Pick title="Player" name="player" items={s.players.filter((p) => !p.suspended)} value={p?.id} />
          <Pick title="Game" name="game" items={s.games.filter((g) => !g.archived)} value={g?.id} />
          {type === 'Book time' ? (
            <>
              <Pick title="Host" name="host" items={s.hosts} />
              <Field title="Start · local time">
                <input type="datetime-local" name="start" defaultValue={localTime(now + 3600)} required />
              </Field>
              <Field title="Duration · minutes">
                <input type="number" min={1} max={1440} name="duration" defaultValue={60} required />
              </Field>
            </>
          ) : (
            <p>The coordinator chooses an eligible host or queues the player. Waiting uses no playtime.</p>
          )}
        </>
      )}
      <button className="primary wide">
        <Check />
        {newRun
          ? type === 'Book time'
            ? 'Reserve time'
            : 'Simulate play'
          : id || edit === 'service'
            ? 'Save changes'
            : type}
      </button>
    </form>
  )
  const confirm: Record<string, [string, () => void]> = {
    'Cancel game night': [
      'Cancel all reservations for this game night?',
      () => send('cancelNight', { id }),
    ],
    'Reset showcase': ['Discard all changes to the simulated fleet?', () => send('resetDemo')],
    'Lock workspace': ['Sign in again with your owner credentials.', () => send('logout')],
    'Revoke mobile access': ['Disconnect all paired mobile sessions?', () => send('unpair')],
    'End session': ['Close this run and confirm simulated progress?', () => runCommand('end')],
    'Emergency stop': [
      'Stop immediately and quarantine the PC and its save for review?',
      () => runCommand('emergency'),
    ],
    'Suspend player': ['Block access and end any current session?', () => send('suspend', { id })],
    'Remove host': [
      'Remove this PC from the fleet and unlink installations? Progress and active sessions block removal.',
      () => send('removeHost', { id }),
    ],
    'Archive game': ['Hide this title and keep existing progress?', () => send('archive', { id })],
  }
  const title =
    type === 'Session' && r
      ? game(r.game).name
      : type === 'Host' || type === 'Player' || type === 'Game'
        ? subject?.name
        : type
  const action = (text: string, click: () => void, cls = '') => (
    <button className={'wide ' + cls} onClick={click}>
      {text}
    </button>
  )
  return (
    <div className={'shell ' + sky(s.sky) + ' ' + s.accent + (compact ? ' compact' : '')} aria-busy={busy}>
      <nav>
        <button className="brand" onClick={() => nav(0)}>
          AudaCity<em>HOST</em>
        </button>
        {tabs.map((tab, i) => {
          const Icon = icons[i]
          return (
            <React.Fragment key={tab}>
              {[0, 3, 7].includes(i) && (
                <small>{i === 0 ? 'Workspace' : i === 3 ? 'Manage' : 'System'}</small>
              )}
              <button
                title={tab}
                className={'tab ' + (page === i ? 'selected' : '')}
                onClick={() => nav(i)}
              >
                <Icon />
                <span>{tab}</span>
                {(i === 2 || i === 6) && !!(i === 2 ? s.sessions.length : count) && (
                  <b>{i === 2 ? s.sessions.length : count}</b>
                )}
              </button>
            </React.Fragment>
          )
        })}
        <div className="grow" />
        <button className="account" onClick={() => nav(8)}>
          <div className="avatar">{s.owner[0]}</div>
          <span>
            {s.owner}
            <p>Owner</p>
          </span>
          <MoreHorizontal />
        </button>
      </nav>
      <main>
        <header>
          <button className="bare" aria-label="Toggle sidebar" onClick={() => collapse(!compact)}>
            <Menu />
          </button>
          <h2 className="grow">{tabs[page]}</h2>
          {data.demo && !data.mobile && (
            <button className="bare movie" aria-label="Director Mode" onClick={() => direct(true)}>
              <Clapperboard />
              <span>Director</span>
            </button>
          )}
          <button
            className="bare searchButton"
            aria-label="Search"
            title="Search · Ctrl + K"
            onClick={() => open('Search')}
          >
            <Search />
          </button>
          <small className="badge">
            {stale ? 'Disconnected' : data.demo ? 'Showcase · Simulated' : 'Local · Simulated'}
          </small>
          <button className="bare notices" aria-label="Recent activity" onClick={() => open('Activity')}>
            <Bell />
            {!!alerts && (
              <b className="alertCount" aria-live="polite">
                {alerts}
              </b>
            )}
          </button>
          {extras[page] && (
            <button className="primary" onClick={() => open(extras[page])}>
              <Plus />
              {extras[page]}
            </button>
          )}
        </header>
        {stale && <aside>Connection lost. Displaying the last known state.</aside>}
        {error && !panel && <aside>{error}</aside>}
        <motion.div
          key={page}
          className="body"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.29 }}
        >
          {pages[page]}
        </motion.div>
      </main>
      <div className="bottom">
        {[0, 1, 3, 4, 9].map((i) => {
          const Icon = icons[i] || Menu
          return (
            <button
              key={i}
              className={page === i ? 'selected' : ''}
              onClick={() => (i === 9 ? open('More') : nav(i))}
            >
              <Icon />
              {tabs[i] || 'More'}
            </button>
          )
        })}
      </div>
      {panel && (
        <dialog
          className={type === 'Fleet view' ? 'fullFleet' : ''}
          ref={dialog}
          onCancel={close}
          onClick={(e) => {
            if (e.target === e.currentTarget) close()
          }}
        >
          <div className="drawer" key={type}>
            <div className="line">
              <small>{data.demo ? 'Showcase' : 'Local'} · Simulated</small>
              <span className="grow" />
              <button aria-label="Close" onClick={close}>
                <X />
              </button>
            </div>
            <h2>{title || 'Item unavailable'}</h2>
            {error && <aside role="alert">{error}</aside>}
            {type === 'Fleet view' && (
              <>
                <h1>{s.name}</h1>
                {fleet}
                {meter}
              </>
            )}
            {type === 'Search' && <Palette s={s} open={open} tabs={tabs} nav={nav} />}
            {type === 'Resource Studio' && <Resources s={s} save={(v) => send('service', v)} />}
            {type === 'Why waiting?' &&
              (waiting ? (
                <>
                  <h3>
                    {player(waiting.player).name} · {game(waiting.game).name}
                  </h3>
                  <p>{waiting.reason}. Waiting uses no playtime.</p>
                  {waiting.checks.map((v) => (
                    <button className="row" key={v.host} onClick={() => open('Host', v.host)}>
                      {host(v.host).name}
                      <p>{v.reason}</p>
                      <ChevronRight />
                    </button>
                  ))}
                </>
              ) : (
                <p>This request has left the queue.</p>
              ))}
            {type === 'Session history' && historyRun && (
              <>
                <strong>
                  {player(historyRun.player).name} · {game(historyRun.game).name}
                </strong>
                <Timeline run={historyRun} />
              </>
            )}
            {type === 'Game night' &&
              (!s.groups?.length ? (
                action('Create an access group', () => open('Access group'))
              ) : (
                <form onSubmit={(e) => send('night', formData(e))}>
                  <p>Book one compatible PC per group member. Choose a game granted to the group.</p>
                  <Pick title="Group" name="group" items={s.groups} />
                  <Pick title="Game" name="game" items={s.games.filter((g) => !g.archived)} />
                  <Field title="Start · local time">
                    <input
                      type="datetime-local"
                      name="start"
                      required
                      defaultValue={localTime(now + 3600)}
                    />
                  </Field>
                  <Field title="Duration · minutes">
                    <input type="number" min={1} max={1440} name="duration" required defaultValue={60} />
                  </Field>
                  <button className="primary wide">Reserve group</button>
                </form>
              ))}
            {(type === 'Guest pass' || type === 'Access group') &&
              (pass ? (
                <>
                  <p>Share once with the guest. Use this code on the player sign-in screen.</p>
                  <code>{pass}</code>
                </>
              ) : (
                <form
                  onSubmit={(e) => send(type === 'Guest pass' ? 'invite' : 'group', { ...formData(e), id })}
                >
                  {type === 'Guest pass' ? (
                    <>
                      <Field title="Playtime · minutes">
                        <input
                          type="number"
                          name="minutes"
                          min={1}
                          max={10080}
                          required
                          defaultValue={60}
                        />
                      </Field>
                      <Field title="Pass and account expire">
                        <input
                          name="expires"
                          type="datetime-local"
                          required
                          defaultValue={localTime(now + 86400)}
                        />
                      </Field>
                    </>
                  ) : (
                    <>
                      <Field title="Group name">
                        <input name="name" required defaultValue={group?.name} />
                      </Field>
                      <fieldset>
                        <legend>Members</legend>
                        {s.players.map((v) => (
                          <label key={v.id} className="check">
                            <input
                              type="checkbox"
                              name="players"
                              value={v.id}
                              defaultChecked={group?.players.includes(v.id)}
                            />
                            {v.name}
                          </label>
                        ))}
                      </fieldset>
                    </>
                  )}
                  <fieldset>
                    <legend>Games</legend>
                    {s.games
                      .filter((v) => !v.archived)
                      .map((v) => (
                        <label key={v.id} className="check">
                          <input
                            type="checkbox"
                            name="games"
                            value={v.id}
                            defaultChecked={group?.games.includes(v.id)}
                          />
                          {v.name}
                        </label>
                      ))}
                  </fieldset>
                  <button className="primary wide">
                    {type === 'Guest pass' ? 'Create pass' : 'Save group'}
                  </button>
                </form>
              ))}
            {type === 'Activity' && (
              <>
                {s.hosts
                  .filter((v) => ['Needs review', 'Offline'].includes(v.mode))
                  .map((v) => (
                    <aside key={v.id}>
                      {v.name} · {v.mode}
                    </aside>
                  ))}
                {queue}
                {events}
              </>
            )}
            {type === 'More' && action('Search', () => open('Search'))}
            {type === 'More' &&
              data.demo &&
              !data.mobile &&
              action('Director Mode', () => {
                close()
                direct(true)
              })}
            {type === 'More' &&
              [2, 5, 6, 7, 8].map((i) => (
                <button key={i} className="row" onClick={() => nav(i)}>
                  {tabs[i]}
                  <ChevronRight />
                </button>
              ))}
            {type === 'Pair Android' && (
              <>
                <Smartphone />
                <p>
                  Forward port {location.port} through an authorized USB development connection. This code
                  gives admin access to the local simulation for up to eight hours.
                </p>
                {code ? (
                  <>
                    <h2 className="time">{code}</h2>
                    <p>Single use · expires in two minutes</p>
                  </>
                ) : (
                  action('Generate code', () => send('pair'), 'primary')
                )}
              </>
            )}
            {(edit || newRun) && form}
            {type === 'Host' && h && (
              <>
                {active(h) && (
                  <div className="banner">
                    <Scene art={game(active(h)!.game).art} />
                    <strong>{game(active(h)!.game).name}</strong>
                  </div>
                )}
                <Chip>{mode(active(h), h)}</Chip>
                <p>
                  {h.gpu} · {h.height}p · {h.fps} FPS · {h.mbps} Mbps max
                </p>
                {active(h) && action('Open session', () => detail(active(h)!), 'primary')}
                {action('Edit host', () => open('Edit host', h.id))}
                {active(h) &&
                  action(personal ? 'Cancel personal reservation' : 'Take back my PC after play', () =>
                    send('mode', { id, mode: personal ? 'Available' : 'Draining', personal: !personal }),
                  )}
                <Health h={h} now={now} demo={data.demo} r={active(h)} />
                <h3>Availability</h3>
                {(active(h)
                  ? ['Available', 'Draining']
                  : ['Available', 'Personal', 'Maintenance', 'Offline']
                ).map((m) => (
                  <button key={m} className="row" onClick={() => send('mode', { id, mode: m })}>
                    {m === 'Draining'
                      ? 'Pause after this session'
                      : m === 'Personal'
                        ? 'Reserve for myself'
                        : m}
                    {m === h.mode && <Check />}
                  </button>
                ))}
                {!data.mobile &&
                  ['Maintenance', 'Offline', 'Needs review'].includes(h.mode) &&
                  action('Connect local agent', () => send('agent-code', { id }))}
                {agent && (
                  <article>
                    <h3>Local simulation · port {location.port}</h3>
                    <p>Use this code within two minutes</p>
                    <code>{agent.code}</code>
                    <p>Approve games using the agent’s --allow option</p>
                    {agent.games.map((i) => (
                      <p key={i.id}>
                        {i.name}
                        <br />
                        <code>{i.id}</code>
                      </p>
                    ))}
                  </article>
                )}
                <h3>Installations</h3>
                {s.games
                  .filter((g) => g.hosts.includes(h.id) && !g.archived)
                  .map((g) => (
                    <button key={g.id} className="row" onClick={() => open('Game', g.id)}>
                      <Cover game={g} />
                      {g.name}
                    </button>
                  ))}
                {!active(h) && action('Remove host', () => open('Remove host', id), 'danger')}
              </>
            )}
            {type === 'Game' && g && (
              <>
                <div className="feature sessionArt">
                  <Scene art={g.art} />
                  <Cover game={g} />
                  <div>
                    {g.collection}
                    <p>
                      {g.height}p · {g.fps} FPS
                    </p>
                    <p>{g.players.length} players</p>
                  </div>
                </div>
                <Readiness s={s} g={g} open={open} />
                {action('Edit access & installations', () => open('Edit game', g.id), 'primary')}
                {g.archived
                  ? action('Restore game', () => send('archive', { id }))
                  : action('Archive game', () => open('Archive game', id))}
              </>
            )}
            {type === 'Player' && p && (
              <>
                <p>
                  {p.minutes === null ? 'Unlimited' : Math.ceil(p.minutes) + ' min remaining'} · {p.height}p
                  · {p.fps} FPS
                </p>
                {action('Edit player', () => open('Edit player', p.id), 'primary')}
                {p.suspended
                  ? action('Enable access', () => send('suspend', { id }))
                  : action('Suspend player', () => open('Suspend player', id))}
                <h3>Player library preview</h3>
                {s.games
                  .filter(
                    (g) =>
                      !p.suspended &&
                      !g.archived &&
                      (g.players.includes(p.id) ||
                        s.groups?.some((v) => v.games.includes(g.id) && v.players.includes(p.id))),
                  )
                  .map((g) => (
                    <button key={g.id} className="row" onClick={() => open('Game', g.id)}>
                      <Cover game={g} />
                      {g.name}
                      <ChevronRight />
                    </button>
                  ))}
              </>
            )}
            {type === 'Session' && r && (
              <>
                <div className="feature sessionArt">
                  <Scene art={game(r.game).art} />
                  <Cover game={game(r.game)} />
                  <div>
                    <Chip>{r.state}</Chip>
                    <h2 className="time">{timer(played(r, now))}</h2>
                    <p>
                      {player(r.player).name} · {host(r.host).name}
                    </p>
                  </div>
                </div>
                <h3>Allocated stream</h3>
                <p>
                  {r.height}p · {r.fps} FPS · {r.mbps} Mbps ceiling
                </p>
                {player(r.player).minutes != null && (
                  <>
                    <p>
                      {Math.ceil(player(r.player).minutes! - Math.max(0, played(r, now) - 180) / 60)} min
                      balance
                    </p>
                    <section>
                      {[15, 30, 60].map((n) => (
                        <button key={n} onClick={() => runCommand('extend', { minutes: n }, true)}>
                          +{n} min
                        </button>
                      ))}
                    </section>
                  </>
                )}
                <Timeline run={r} />
                {r.notice && <p>Last notice · {r.notice}</p>}
                <form onSubmit={(e) => runCommand('warn', { message: formData(e).message }, true)}>
                  <Field title="Player message">
                    <input
                      name="message"
                      defaultValue="Please save your progress"
                      maxLength={120}
                      required
                    />
                  </Field>
                  <button className="wide">Send message</button>
                </form>
                {r.state === 'Playing'
                  ? action('Simulate link loss', () => runCommand('disconnect', {}, true))
                  : r.state === 'Reconnecting' &&
                    action(
                      'Reconnect · ' + (r.deadline - now) + 's',
                      () => runCommand('reconnect', {}, true),
                      'primary',
                    )}
                {action('End session', () => open('End session', id), 'primary')}
                {action('Emergency stop', () => open('Emergency stop', id), 'danger')}
              </>
            )}
            {type === 'Session' && !r && <p>Session finished.</p>}
            {type === 'Progress' && save && (
              <>
                <h3>
                  {player(save.player).name} · {game(save.game).name}
                </h3>
                <p>
                  {host(save.host).name} · Selected revision {save.selected}
                </p>
                <form onSubmit={(e) => send('restore', { id, revision: formData(e).revision })}>
                  <Field title="Confirmed versions">
                    <select name="revision">
                      {save.versions.map((v) => (
                        <option key={v.revision} value={v.revision}>
                          Revision {v.revision} · {fmt(v.at)}
                        </option>
                      ))}
                      {!save.versions.length && (
                        <option value={0}>No confirmed version · start fresh</option>
                      )}
                    </select>
                  </Field>
                  <label className="check">
                    <input type="checkbox" required />I reviewed this simulated save.
                  </label>
                  <button className="primary wide">Restore selected revision</button>
                </form>
              </>
            )}
            {type && confirm[type] && (
              <>
                {r && (
                  <h3>
                    {player(r.player).name} · {game(r.game).name} · {host(r.host).name}
                  </h3>
                )}
                <p>{confirm[type][0]}</p>
                {action('Confirm', confirm[type][1], 'danger')}
                {action('Cancel', close)}
              </>
            )}
          </div>
        </dialog>
      )}
    </div>
  )
}
function localTime(t: number) {
  const d = new Date(t * 1000)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
function namesById<T extends { id: string }>(items: T[], id?: string) {
  return items.find((i) => i.id === id)
}
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    {location.pathname === '/play' ? (
      <PlayerApp />
    ) : ['/stage', '/portrait'].includes(location.pathname) ? (
      <Director />
    ) : (
      <App />
    )}
  </MotionConfig>,
)

type PlayerState = {
  rev: number
  service: {
    player: string
    name: string
    games: Game[]
    sessions: Run[]
    queue: Request[]
    bookings: Booking[]
    welcome?: string
    logo?: string
    accent?: string
    sky?: string
    recap?: { game: string; seconds: number; review: boolean; height: number; fps: number }
  }
}
function PlayerApp() {
  const [selected, select] = useState(''),
    [filter, sort] = useState('All games'),
    [guest, redeem] = useState(false)
  const [access, sign] = useState(''),
    [state, set] = useState<PlayerState>(),
    [error, fail] = useState('')
  const busy = useRef(false)
  async function call(action?: string, payload: Data = {}) {
    if (busy.current) return
    busy.current = true
    try {
      const login = action === 'login',
        logout = action === 'logout'
      const response = await fetch(api + (login || logout ? action : action ? 'commands' : 'service'), {
        method: action ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
        body: action
          ? JSON.stringify(login || logout ? payload : { action, rev: state?.rev, payload })
          : undefined,
      })
      const result = await response.json()
      if (!response.ok) throw Error(result.error)
      if (login) {
        sign(result.token)
        redeem(false)
        select('')
        sort('All games')
      } else if (logout) {
        sign('')
        set(undefined)
      } else if (result.service?.player) set(result)
      if (action) fail('')
    } catch (e) {
      fail((e as Error).message)
      if (!action) {
        sign('')
        set(undefined)
      }
    } finally {
      busy.current = false
    }
  }
  useEffect(() => {
    if (!access) return
    call()
    const t = setInterval(() => call(), 2500)
    return () => clearInterval(t)
  }, [access])
  const s = state?.service,
    r = s?.sessions[0],
    q = s?.queue[0]
  const featured = s && (names(s.games, r?.game || q?.game || selected || s.recap?.game) || s.games.at(-1))
  const library =
    s?.games.filter((g) =>
      filter === 'Favorites'
        ? g.favorite
        : filter === 'Continue playing'
          ? g.save === 'Saved'
          : filter === 'All games' || filter === 'Recently added' || g.collection === filter,
    ) || []
  if (filter === 'Recently added') library.reverse()
  if (s)
    return (
      <main className={'playerHub ' + (s.accent || '') + ' ' + sky(s.sky)}>
        <header>
          <div className="brand grow">
            AudaCity<em>Player · Simulated</em>
          </div>
          <span>{s.player}</span>
          <button onClick={() => call('logout')}>Sign out</button>
        </header>
        {error && <aside>{error}</aside>}
        <div className={'spotlight art' + (featured?.art || 0)} key={featured?.id}>
          {featured && <Scene art={featured.art} />}
          <small>
            <Mark logo={s.logo} /> {s.name} · {featured?.collection || 'Player library'}
          </small>
          <h1>{q ? 'Waiting for a PC' : featured?.name || 'Your library'}</h1>
          {r ? (
            <>
              <Chip>{r.state}</Chip>
              <p>
                {r.height}p · {r.fps} FPS · {r.mbps} Mbps
              </p>
              <p>{r.notice}</p>
              <section>
                {r.state === 'Reconnecting' && (
                  <button
                    className="primary"
                    onClick={() => call('reconnect', { id: r.id, generation: r.generation })}
                  >
                    Reconnect
                  </button>
                )}
                <button
                  disabled={r.state === 'Saving'}
                  onClick={() => call('end', { id: r.id, generation: r.generation })}
                >
                  End session
                </button>
              </section>
            </>
          ) : q ? (
            <>
              <p>
                {featured?.name} · {q.reason}
              </p>
              <p>Waiting uses no playtime.</p>
              <section>
                <button onClick={() => call('cancel', { id: q.id })}>Leave queue</button>
              </section>
            </>
          ) : featured ? (
            <>
              <p>
                Up to {featured.height}p · {featured.fps} FPS ·{' '}
                {featured.save === 'Review'
                  ? 'Save needs review'
                  : featured.save === 'Saved'
                    ? 'Progress saved'
                    : 'New game'}
              </p>
              <section>
                <button
                  className="primary"
                  onClick={() => call('play', { game: featured.id, request: crypto.randomUUID() })}
                >
                  <Play />
                  Simulate play
                </button>
                <button
                  aria-label="Favorite"
                  aria-pressed={!!featured.favorite}
                  onClick={() => call('favorite', { id: featured.id })}
                >
                  <Heart fill={featured.favorite ? 'currentColor' : 'none'} />
                </button>
              </section>
            </>
          ) : (
            <p>No games available yet.</p>
          )}
        </div>
        {!r && !q && (
          <>
            {s.welcome && <h3>{s.welcome}</h3>}
            {s.recap && (
              <div className="row receipt">
                <Check />
                Last session · {names(s.games, s.recap.game)?.name || 'Game'} · {timer(s.recap.seconds)} ·{' '}
                {s.recap.height}p · {s.recap.fps} FPS ·{' '}
                {s.recap.review ? 'Save needs review' : 'Progress confirmed'}
              </div>
            )}
            {s.bookings.map((b) => (
              <p key={b.start}>
                Booked · {fmt(b.start)} · {names(s.games, b.game)?.name}
              </p>
            ))}
            <div className="tools">
              {Array.from(
                new Set([
                  'All games',
                  'Continue playing',
                  'Recently added',
                  'Favorites',
                  ...s.games.map((g) => g.collection),
                ]),
              ).map((item) => (
                <button key={item} className={filter === item ? 'selected' : ''} onClick={() => sort(item)}>
                  {item}
                </button>
              ))}
            </div>
            <div className="library">
              {library.map((g) => (
                <button
                  className={'poster ' + (featured?.id === g.id ? 'highlight' : '')}
                  key={g.id}
                  onClick={() => {
                    select(g.id)
                    window.scrollTo(0, 0)
                  }}
                >
                  <Cover game={g} />
                  <h2>{g.name}</h2>
                  <small>
                    {g.collection} {g.favorite ? ' ♥' : ''}
                  </small>
                </button>
              ))}
            </div>
            {!library.length && <p>No games in this collection yet.</p>}
          </>
        )}
      </main>
    )
  return (
    <main className="welcome">
      <div className="brand">
        AudaCity <em>PLAYER · SIMULATED</em>
      </div>
      <form onSubmit={(e) => call('login', formData(e))}>
        <h1>{guest ? 'Join the arcade.' : 'Welcome back.'}</h1>
        {guest && (
          <Field title="Guest pass">
            <input name="pass" required autoComplete="off" />
          </Field>
        )}
        <Field title="Player name">
          <input required name="name" />
        </Field>
        <Field title={guest ? 'Create password · 10 characters minimum' : 'Password'}>
          <input name="password" type="password" minLength={10} required />
        </Field>
        <button className="wide primary">
          {guest ? 'Redeem pass' : 'Sign in'}
          <ArrowRight />
        </button>
        <button className="wide" type="button" onClick={() => redeem(!guest)}>
          {guest ? 'Back to sign-in' : 'Use a guest pass'}
        </button>
      </form>
      {error && <aside>{error}</aside>}
      <footer>Local simulation · no game or media stream</footer>
    </main>
  )
}

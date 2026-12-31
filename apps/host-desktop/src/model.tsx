export type Event = { at: number; message: string }
export type Limits = { height: number; fps: number; mbps: number }
export type Item = { id: string; name: string }
export type Player = Item &
  Limits & { suspended: boolean; minutes: number | null; expires: number; scheduled: boolean }
export type Host = Item &
  Limits & {
    gpu: string
    mode: string
    agent?: boolean
    approved?: string[]
    after?: string
    local?: Limits
    samples?: { at: number; cpu: number; memory: number }[]
    expires?: number
  }
export type Game = Item &
  Limits & {
    players: string[]
    hosts: string[]
    collection: string
    art: number
    archived: boolean
    groups?: string[]
    favorite?: boolean
    save?: string
  }
export type Request = {
  id: string
  game: string
  player: string
  at: number
  reason: string
  checks: { host: string; reason: string }[]
}
export type Run = Limits & {
  id: string
  game: string
  player: string
  host: string
  generation: number
  state: string
  elapsed: number
  started: number
  since: number
  notice: string
  deadline: number
  timeline?: Event[]
}
export type Booking = {
  id: string
  game: string
  host: string
  player: string
  start: number
  end: number
  event?: string
  title?: string
}
export type Save = {
  id: string
  game: string
  host: string
  player: string
  review: boolean
  versions: { at: number; revision: number }[]
  selected: number
}
export type Service = Item &
  Limits & {
    owner: string
    online: boolean
    budget: number
    sky?: string
    logo?: string
    welcome?: string
    passes?: { id: string; minutes: number; expires: number; games: string[] }[]
    groups?: (Item & { players: string[]; games: string[] })[]
    accent: string
    hosts: Host[]
    players: Player[]
    games: Game[]
    sessions: Run[]
    queue: Request[]
    bookings: Booking[]
    saves: Save[]
    events: { at: number; message: string }[]
    history: (Run & { seconds: number; review: boolean; ended: number; started: number })[]
  }
export type Model = {
  mobile?: boolean
  rev: number
  demo: boolean
  now: number
  locked?: boolean
  service?: Service
}
export type Panel = { type: string; id?: string; version: number }
export type Data = Record<string, unknown>

export const names = <T extends Item>(items: T[], id?: string) => items.find((i) => i.id === id)!
export const fmt = (at: number) =>
  new Date(at * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export const pad = (n: number) => String(n).padStart(2, '0')
export const timer = (n: number) =>
  [Math.floor(n / 3600), Math.floor((n % 3600) / 60), Math.floor(n % 60)].map(pad).join(':')
export const played = (r: Run, now: number) =>
  r.elapsed + (r.state === 'Playing' ? Math.max(0, now - r.since) : 0)
export const mode = (r: Run | undefined, h: Host) =>
  r ? (h.mode === 'Draining' ? 'Draining' : r.state) : h.mode
export const color = (status: string) =>
  ['Playing', 'Available', 'Online'].includes(status)
    ? 'green'
    : status === 'Needs review'
      ? 'red'
      : 'amber'
export function Chip({ children }: { children: string }) {
  return (
    <span className={'chip ' + color(children)}>
      <i />
      {children}
    </span>
  )
}
export function Cover({ game }: { game: Game }) {
  return <div className={'cover art' + game.art} aria-hidden />
}

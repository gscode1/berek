// Everything that needs the family server: the first setup, connecting devices, the parent PIN and limits.
import { useEffect, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { Confirm, Dialog } from './Dialog.tsx'
import { limitOf, timeLeft, withExtra } from './limit.ts'
import type { DataRecord, Limit } from './records.ts'
import { now } from './store.ts'
import { changePassword, connect, connectCode, connectedDevices, decide, disconnect, lock, Refused, removeDevice, serverStatus, setUp, unlock } from './sync.ts'
import type { ConnectedDevice, Outcome } from './sync.ts'
import { language, t } from './text.ts'

const PIN = '[0-9]{4,20}'
const EXTRA_MINUTES = 15
const LIMITS = [15, 30, 45, 60, 75, 90, 120, 150, 180]

/** Runs one request at a time and says in words how it ended. */
export function useAttempt() {
  const [message, setMessage] = useState<ComponentChildren>('')
  const [busy, setBusy] = useState(false)
  const attempt = async (action: () => Promise<unknown>, wrong = t.sessionOver) => {
    setBusy(true)
    setMessage('')
    try {
      await action()
    } catch (error) {
      console.warn(error)
      setMessage(!(error instanceof Refused) ? t.serverAway : error.reason ? <>{t.didNotWork} <span lang="en">{error.reason}</span></> : error.status === 429 ? t.waitABit : wrong)
    }
    setBusy(false)
  }
  return { busy, attempt, status: message && <p role="alert">{message}</p> }
}

/** An iPad says that it is a Mac. */
const guessName = () => /iPhone/.exec(navigator.userAgent)?.[0] ??
  (/iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android|Mac|Windows|Linux/.exec(navigator.userAgent)?.[0] ?? '')

function Pin({ label, value, onChange, fresh }: { label: string; value: string; onChange(value: string): void; fresh?: boolean }) {
  return (
    <label>
      {label}
      <input type="password" inputMode="numeric" pattern={PIN} title={t.pinHint} required value={value} autocomplete={fresh ? 'new-password' : 'current-password'}
        onInput={event => onChange(event.currentTarget.value)} />
      {fresh && <small>{t.pinHint}</small>}
    </label>
  )
}

/** The page of a device that does not belong to the family yet. With #reset it also replaces a forgotten PIN. */
export function ConnectPage({ name: siteName, onDone }: { name: string; onDone(): void }) {
  const [first, setFirst] = useState<boolean>()
  const [needsCode, setNeedsCode] = useState(false)
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState(guessName)
  const [withCode, setWithCode] = useState(false)
  const { busy, attempt, status } = useAttempt()
  const look = () => attempt(async () => {
    const { setUp, setupCode } = await serverStatus()
    setNeedsCode(setUp || setupCode)
    setFirst(!setUp || location.hash === '#reset')
  })
  useEffect(() => void look(), [])

  if (first === undefined) return <main class="notice">{status || <p>{t.loading}</p>}{status && <button class="main" onClick={look}>{t.tryAgain}</button>}</main>
  const submit = (event: Event) => {
    event.preventDefault()
    void attempt(async () => {
      if (first) await setUp(code, secret, name)
      else await connect(withCode ? { code } : { password: secret }, name)
      lock()
      if (location.hash === '#reset') location.hash = ''
      onDone()
    }, first || withCode ? t.codeWrong : t.pinWrong)
  }
  return (
    <main class="parents gate">
      <header><h1>{siteName}</h1></header>
      <form class="card" onSubmit={submit}>
        <p style="margin:0">{!first ? t.connectText : needsCode ? t.setUpWithCode : t.setUpText}</p>
        {(first ? needsCode : withCode) && (
          <label>
            {first ? t.setUpCode : t.connectCode}
            <input class="code" required value={code} autocomplete="one-time-code" autocapitalize="characters" spellcheck={false} maxLength={20}
              onInput={event => setCode(event.currentTarget.value)} />
          </label>
        )}
        {(first || !withCode) && <Pin label={first ? t.newPin : t.pin} value={secret} onChange={setSecret} fresh={first} />}
        <label>
          {t.deviceName}
          <input value={name} required maxLength={60} autocomplete="off" onInput={event => setName(event.currentTarget.value)} />
        </label>
        {status}
        <button class="main" disabled={busy}>{first ? t.start : t.connect}</button>
        {!first && <button type="button" class="quiet" onClick={() => setWithCode(!withCode)}>{withCode ? t.usePin : t.useCode}</button>}
      </form>
    </main>
  )
}

/** Asks for the PIN and starts a parent session. */
export function PinForm({ text, onPass, children }: { text?: string; onPass(): void; children?: ComponentChildren }) {
  const [secret, setSecret] = useState('')
  const { busy, attempt, status } = useAttempt()
  return (
    <form class="card" onSubmit={event => {
      event.preventDefault()
      void attempt(async () => {
        await unlock(secret)
        onPass()
      }, t.pinWrong)
    }}>
      {text && <p style="margin:0">{text}</p>}
      <Pin label={t.pin} value={secret} onChange={setSecret} />
      {status}
      <button class="main" disabled={busy}>{t.open}</button>
      {children}
    </form>
  )
}

export function DailyLimit({ profile, records, reload }: { profile: string; records: DataRecord[]; reload(): Promise<void> }) {
  const { busy, attempt, status } = useAttempt()
  const limit = limitOf(records, profile) ?? { minutes: null }
  const left = timeLeft(records, profile)
  const save = (data: Limit) => attempt(async () => {
    await decide([{ id: `${profile}:time.limit`, profile, kind: 'limit', updated: now(), data }])
    await reload()
  })
  return (
    <>
      <h2>{t.dailyLimit}</h2>
      <div class="card">
        <div class="row">
          <select aria-label={t.dailyLimit} disabled={busy} value={limit.minutes ?? ''} onChange={event => {
            const { value } = event.currentTarget
            void save({ ...limit, minutes: value ? Number(value) : null })
          }}>
            <option value="">{t.noLimit}</option>
            {LIMITS.map(minutes => <option key={minutes} value={minutes}>{minutes} {t.minutes}</option>)}
          </select>
          {left !== null && <button disabled={busy} onClick={() => save(withExtra(limit, left, EXTRA_MINUTES))}>{t.giveMore(EXTRA_MINUTES)}</button>}
          {left !== null && <strong>{t.leftToday(Math.max(0, Math.ceil(left / 60)))}</strong>}
        </div>
        {status}
        <details><summary>{t.howItWorks}</summary><p>{t.limitText}</p></details>
      </div>
    </>
  )
}

export function Devices({ outcome, reload }: { outcome?: Outcome; reload(): Promise<void> }) {
  const [devices, setDevices] = useState<ConnectedDevice[]>([])
  const [code, setCode] = useState('')
  const [secret, setSecret] = useState<string>()
  const [removing, setRemoving] = useState<ConnectedDevice>()
  const { busy, attempt, status } = useAttempt()
  const refresh = async () => setDevices(await connectedDevices())
  useEffect(() => void attempt(refresh), [])
  const time = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <>
      <h2>{t.devices}</h2>
      <div class="card">
        {devices.map(item => (
          <div key={item.id} class="round">
            <span><strong>{item.name}</strong> {item.current ? t.thisDevice : time.format(new Date(item.used))}</span>
            <button disabled={busy} onClick={() => setRemoving(item)}>{t.disconnect}</button>
          </div>
        ))}
        {status || <p role="status">{outcome === 'done' ? t.synced : outcome === 'offline' ? t.syncOffline : t.working}</p>}
        {code && <p>{t.connectHow} <strong class="ask">{code.replace(/(.{5})(?=.)/, '$1-')}</strong></p>}
        <div class="row">
          <button disabled={busy} onClick={() => attempt(async () => setCode(await connectCode()))}>{t.addDevice}</button>
          <button disabled={busy} onClick={() => attempt(async () => { await reload(); await refresh() })}>{t.syncNow}</button>
          <button disabled={busy} onClick={() => setSecret('')}>{t.changePin}</button>
        </div>
      </div>
      {removing && (
        <Confirm text={t.disconnectSure(removing.name)} action={t.disconnect} onClose={() => setRemoving(undefined)} onConfirm={() => attempt(async () => {
          if (removing.current) {
            await disconnect()
            return location.replace('./')
          }
          await removeDevice(removing.id)
          await refresh()
        })} />
      )}
      {secret !== undefined && (
        <Dialog onClose={() => setSecret(undefined)}>
          <form onSubmit={event => {
            event.preventDefault()
            void attempt(async () => {
              await changePassword(secret)
              setSecret(undefined)
            })
          }}>
            <h2>{t.changePin}</h2>
            <Pin label={t.newPin} value={secret} onChange={setSecret} fresh />
            {status}
            <button class="main" disabled={busy}>{t.save}</button>
            <button type="button" class="quiet" onClick={() => setSecret(undefined)}>{t.cancel}</button>
          </form>
        </Dialog>
      )}
    </>
  )
}

/** Says how long the child may still play. */
export function TimeLeft({ records, profile }: { records: DataRecord[]; profile?: string }) {
  const left = profile ? timeLeft(records, profile) : null
  if (left === null) return null
  return <p class="hint" role="status">{left > 0 ? t.minutesLeft(Math.ceil(left / 60)) : t.timeUp}</p>
}

import { useState } from 'preact/hooks'
import { Confirm } from './Dialog.tsx'
import { device } from './store.ts'
import { deleteAccount, isSignedIn, requestCode, signIn, signOut } from './sync.ts'
import type { Outcome } from './sync.ts'
import { t } from './text.ts'

/** Optional: the same players on several devices. Shown only when this site has a sync server. */
export function Account({ outcome, reload }: { outcome?: Outcome; reload(): Promise<void> }) {
  const [message, setMessage] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [, update] = useState(0)
  const attempt = (action: () => Promise<string | void>) => {
    setMessage(t.working)
    void action().then(text => setMessage(text ?? ''), () => setMessage(t.syncOffline)).finally(() => update(count => count + 1))
  }

  if (!isSignedIn()) return (
    <>
      <h2>{t.account}</h2>
      <SignIn message={message || (outcome === 'signed-out' ? t.signedOut : '')} attempt={attempt} reload={reload} />
    </>
  )
  const status = outcome && { done: t.synced, offline: t.syncOffline, full: t.accountFull, 'signed-out': t.signedOut }[outcome]
  return (
    <>
      <h2>{t.account}</h2>
      <div class="card">
        <p style="margin-top:0">{t.signedInAs(device.get('account') ?? '')}</p>
        <p role="status">{message || status || t.working}</p>
        <div class="row">
          <button onClick={() => attempt(reload)}>{t.syncNow}</button>
          <button onClick={() => attempt(async () => { await signOut(); return t.signedOut })}>{t.signOut}</button>
          <button class="danger" onClick={() => setDeleting(true)}>{t.deleteAccount}</button>
        </div>
      </div>
      {deleting && <Confirm text={t.deleteAccountSure} onClose={() => setDeleting(false)}
        onConfirm={async () => attempt(async () => { await deleteAccount(); return t.accountDeleted })} />}
    </>
  )
}

function SignIn({ message, attempt, reload }: { message: string; attempt(action: () => Promise<string | void>): void; reload(): Promise<void> }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [asked, setAsked] = useState(false)
  const submit = (event: Event) => {
    event.preventDefault()
    const account = name.trim().toLowerCase()
    attempt(async () => {
      if (!asked) {
        const mail = await requestCode(account)
        setAsked(true)
        return mail ? t.codeSent : t.codeFromHost
      }
      if (!(await signIn(account, code))) return t.codeWrong
      await reload()
    })
  }
  return (
    <form class="card" onSubmit={submit}>
      <p style="margin-top:0">{t.accountText}</p>
      <label>
        {t.accountName}
        <input value={name} required maxLength={200} autocomplete="username" autocapitalize="none" readOnly={asked}
          onInput={event => setName(event.currentTarget.value)} />
      </label>
      {asked && (
        <label>
          {t.code}
          <input value={code} required autocomplete="one-time-code" autocapitalize="characters" maxLength={20}
            onInput={event => setCode(event.currentTarget.value)} />
        </label>
      )}
      {message && <p role="status">{message}</p>}
      <div class="row">
        <button class="main">{asked ? t.signIn : t.next}</button>
        {asked && <button type="button" class="quiet" onClick={() => { setAsked(false); setCode('') }}>{t.cancel}</button>}
      </div>
    </form>
  )
}

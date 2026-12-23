import { useState } from 'preact/hooks'
import { Dialog } from './Dialog.tsx'
import { createProfile, PICTURES } from './profiles.ts'
import { MAX_NICKNAME } from './records.ts'
import type { ProfileRecord } from './records.ts'
import { now, putRecords } from './store.ts'
import { languageName, t } from './text.ts'

/** Adds a player, or changes the given one. Only parents see the languages. */
export function PlayerEditor({ profile, languages, onClose, onSaved }: { profile?: ProfileRecord; languages?: string[]; onClose(): void; onSaved(): Promise<void> }) {
  const [picture, setPicture] = useState(profile?.data.picture ?? PICTURES[0]!)
  const [nickname, setNickname] = useState(profile?.data.nickname ?? '')
  const [language, setLanguage] = useState(profile?.data.language ?? '')
  const save = async (event: Event) => {
    event.preventDefault()
    const data = { nickname: nickname.trim().slice(0, MAX_NICKNAME), picture, ...(language && { language }) }
    if (profile) await putRecords([{ ...profile, data, updated: now() }])
    else await createProfile(data)
    await onSaved()
  }
  return (
    <Dialog onClose={onClose}>
      <form onSubmit={save}>
        <h2>{profile ? t.editPlayer : t.addPlayer}</h2>
        <fieldset>
          <legend>{t.picture}</legend>
          <div class="pictures">
            {PICTURES.map(item => (
              <button key={item} type="button" aria-pressed={item === picture} onClick={() => setPicture(item)}>{item}</button>
            ))}
          </div>
        </fieldset>
        <label>
          {t.nickname}
          <input value={nickname} maxLength={MAX_NICKNAME} autocomplete="off" onInput={event => setNickname(event.currentTarget.value)} />
          <small>{t.nicknameHint}</small>
        </label>
        {languages && (
          <label>
            {t.playerLanguage}
            <select value={language} onChange={event => setLanguage(event.currentTarget.value)}>
              <option value="">{t.sameAsDevice}</option>
              {languages.map(code => <option key={code} value={code}>{languageName(code)}</option>)}
            </select>
          </label>
        )}
        <button class="main">{t.save}</button>
        <button class="quiet" type="button" onClick={onClose}>{t.close}</button>
      </form>
    </Dialog>
  )
}

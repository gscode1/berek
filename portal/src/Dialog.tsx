import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { t } from './text.ts'

export function Dialog({ onClose, wide, children }: { onClose(): void; wide?: boolean; children: ComponentChildren }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])
  return <dialog ref={dialog} class={wide ? 'wide' : undefined} onClose={onClose}>{children}</dialog>
}

export function Confirm({ text, action = t.delete, onClose, onConfirm }: { text: string; action?: string; onClose(): void; onConfirm(): Promise<void> }) {
  const [failed, setFailed] = useState(false)
  return (
    <Dialog onClose={onClose}>
      <div class="stack">
        <p>{text}</p>
        {failed && <p role="alert">{t.notDone}</p>}
        <button class="danger" onClick={() => {
          setFailed(false)
          onConfirm().then(onClose, error => {
            console.warn(error)
            setFailed(true)
          })
        }}>{action}</button>
        <button onClick={onClose}>{t.cancel}</button>
      </div>
    </Dialog>
  )
}

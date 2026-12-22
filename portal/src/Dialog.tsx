import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { t } from './text.ts'

export function Dialog({ onClose, children }: { onClose(): void; children: ComponentChildren }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])
  return <dialog ref={dialog} onClose={onClose}>{children}</dialog>
}

export function Confirm({ text, action = t.delete, onClose, onConfirm }: { text: string; action?: string; onClose(): void; onConfirm(): Promise<void> }) {
  return (
    <Dialog onClose={onClose}>
      <div class="stack">
        <p>{text}</p>
        <button class="danger" onClick={() => void onConfirm().then(onClose)}>{action}</button>
        <button onClick={onClose}>{t.cancel}</button>
      </div>
    </Dialog>
  )
}

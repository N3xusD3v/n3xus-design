import { useSyncExternalStore } from 'react'

/* N3XUS Design: the login door (src/components/Porta.tsx). After a password
   sign-in the session arrives at once and App would swap the sign-in screen
   for the app before the door's passage plays, so the sign-in holds App on
   the auth screen here and lets go when the passage ends (or cannot play).
   A module store, not React state: App and AuthPage both read it, and the
   hold must outlive the render that receives the session. */

let segurando = false
const ouvintes = new Set<() => void>()

function avisar() {
  for (const ouvir of ouvintes) ouvir()
}

export function segurarEntrada() {
  if (segurando) return
  segurando = true
  avisar()
}

export function soltarEntrada() {
  if (!segurando) return
  segurando = false
  avisar()
}

function assinar(ouvir: () => void) {
  ouvintes.add(ouvir)
  return () => ouvintes.delete(ouvir)
}

/** True while a fresh sign-in is still crossing the door. */
export function useEntradaSegura(): boolean {
  return useSyncExternalStore(
    assinar,
    () => segurando,
    () => false,
  )
}

/** Motion allowed on the door: no reduced motion, no Save-Data, no forced colours. */
export function movimentoPermitido(): boolean {
  if (typeof window === 'undefined') return false
  const mq = (q: string) => window.matchMedia?.(q).matches ?? false
  const conexao = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return !mq('(prefers-reduced-motion: reduce)') && !mq('(forced-colors: active)') && !conexao?.saveData
}

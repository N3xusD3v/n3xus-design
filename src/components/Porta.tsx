import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconButton } from './ui/icon-button'
import { PauseIcon, PlayIcon } from './ui/icons'
import { useT } from '../lib/i18n'
import { movimentoPermitido } from '../lib/porta'
import { Trilha } from './Trilha'

/* N3XUS Design: the login door, after the Together door (N3xusD3v/workspace-3d,
   apps/web/src/conta/Porta.tsx). The studio scene loops behind the sign-in
   card and, once a password sign-in lands, the camera passes through the big
   glass frame into the app. The still image always shows; video only with
   motion allowed (no reduced motion, no Save-Data, no forced colours) and the
   scene not paused. `preload="none"`: no video is fetched before it can play.
   The soundtrack (Trilha.tsx) plays whatever the motion settings: it is sound, not motion.
   The scene is dark, so the card wears the dark tokens (`dark` on the root)
   whatever the app's theme. Assets: public/porta, made in Higgsfield. */

const V = '?v=1'
const AV1 = 'video/mp4; codecs="av01.0.05M.08"'
const EM_PE = '(orientation: portrait)'

/* The passage that has not started in 4 s, or runs past 9 s, lets the person in anyway. */
const PASSAGEM_INICIO_MS = 4000
const PASSAGEM_MAX_MS = 9000
/* How long the card stays up before the passage starts downloading, so it does not race the loop. */
const PREPARAR_PASSAGEM_MS = 1500

const CHAVE_PAUSA = 'n3x.porta.pausada'

function pausaSalva(): boolean {
  try {
    return localStorage.getItem(CHAVE_PAUSA) === '1'
  } catch {
    return false
  }
}

function salvarPausa(pausada: boolean) {
  try {
    if (pausada) localStorage.setItem(CHAVE_PAUSA, '1')
    else localStorage.removeItem(CHAVE_PAUSA)
  } catch {
    /* no storage (private window): the choice holds for this visit only */
  }
}

function Fontes({ nome, versao }: { nome: string; versao: string }) {
  return (
    <>
      <source media={EM_PE} type={AV1} src={`/porta/${nome}-em-pe.av1.mp4${versao}`} />
      <source media={EM_PE} type="video/mp4" src={`/porta/${nome}-em-pe.mp4${versao}`} />
      <source type={AV1} src={`/porta/${nome}-larga.av1.mp4${versao}`} />
      <source type="video/mp4" src={`/porta/${nome}-larga.mp4${versao}`} />
    </>
  )
}

export function Porta({
  children,
  passando = false,
  onPassou,
}: {
  children: ReactNode
  /** Signed in: the card leaves and the passage plays; `onPassou` fires at its end, on an error or on a time limit. */
  passando?: boolean
  onPassou?: () => void
}) {
  const t = useT()
  const [mexe] = useState(movimentoPermitido)
  const [pausada, setPausada] = useState(pausaSalva)
  const [aoVivo, setAoVivo] = useState(false)
  const [passagemAoVivo, setPassagemAoVivo] = useState(false)
  const laco = useRef<HTMLVideoElement>(null)
  const passagem = useRef<HTMLVideoElement>(null)
  const tocar = mexe && !pausada

  /* The loop plays when it may; paused or refused, the still image stays. */
  useEffect(() => {
    const v = laco.current
    if (!v) return
    if (!tocar) {
      v.pause()
      // oxlint-disable-next-line react/set-state-in-effect -- mirrors the video element, an external system
      setAoVivo(false)
      return
    }
    const comecou = () => setAoVivo(true)
    v.addEventListener('playing', comecou)
    v.play().catch(() => setAoVivo(false))
    return () => v.removeEventListener('playing', comecou)
  }, [tocar])

  /* With the card up, the passage starts downloading, so a phone has it by the time the password is in. */
  useEffect(() => {
    const v = passagem.current
    if (!tocar || !v || v.preload === 'auto') return
    const espera = window.setTimeout(() => {
      if (!v.paused || v.currentTime > 0) return
      v.preload = 'auto'
      v.load()
    }, PREPARAR_PASSAGEM_MS)
    return () => window.clearTimeout(espera)
  }, [tocar])

  /* The passage after sign-in. Straight in when it cannot play, fails, does not start or runs long. */
  useEffect(() => {
    if (!passando) return
    const v = passagem.current
    let fim = false
    const sair = () => {
      if (fim) return
      fim = true
      onPassou?.()
    }
    if (!tocar || !v) {
      sair()
      return
    }
    const maximo = window.setTimeout(sair, PASSAGEM_MAX_MS)
    const inicio = window.setTimeout(() => {
      if (v.paused || v.currentTime === 0) sair()
    }, PASSAGEM_INICIO_MS)
    const comecou = () => setPassagemAoVivo(true)
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' && e.key !== 'Shift') sair()
    }
    v.addEventListener('playing', comecou)
    v.addEventListener('ended', sair)
    /* capture: a failing <source> counts too */
    v.addEventListener('error', sair, true)
    window.addEventListener('keydown', tecla)
    window.addEventListener('pointerdown', sair)
    laco.current?.pause()
    v.play().catch(sair)
    return () => {
      window.clearTimeout(maximo)
      window.clearTimeout(inicio)
      v.removeEventListener('playing', comecou)
      v.removeEventListener('ended', sair)
      v.removeEventListener('error', sair, true)
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('pointerdown', sair)
    }
  }, [passando, tocar, onPassou])

  function alternarPausa() {
    const nova = !pausada
    setPausada(nova)
    salvarPausa(nova)
  }

  const classes = [
    'n3x-porta',
    'dark',
    mexe && 'com-pausa',
    tocar && 'mexe',
    aoVivo && 'ao-vivo',
    passando && 'passando',
    passagemAoVivo && 'passagem-ao-vivo',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={classes} data-slot="auth-screen">
      <div className="n3x-porta-palco" aria-hidden="true">
        <picture>
          <source media={EM_PE} type="image/avif" srcSet={`/porta/cena-em-pe.avif${V}`} />
          <source media={EM_PE} srcSet={`/porta/cena-em-pe.jpg${V}`} />
          <source type="image/avif" srcSet={`/porta/cena-larga.avif${V}`} />
          <img src={`/porta/cena-larga.jpg${V}`} alt="" fetchPriority="high" decoding="async" />
        </picture>
        {mexe && (
          <video
            ref={laco}
            className="n3x-porta-laco"
            muted
            loop
            playsInline
            preload="none"
            disablePictureInPicture
            disableRemotePlayback
            tabIndex={-1}
          >
            <Fontes nome="laco" versao={V} />
          </video>
        )}
        {mexe && (
          <video
            ref={passagem}
            className="n3x-porta-passagem"
            muted
            playsInline
            preload="none"
            disablePictureInPicture
            disableRemotePlayback
            tabIndex={-1}
          >
            <Fontes nome="passagem" versao={V} />
          </video>
        )}
        <div className="n3x-porta-grao" />
      </div>
      <div className="n3x-porta-passe">{children}</div>
      <Trilha saindo={passando} />
      {mexe && (
        <IconButton
          className="n3x-porta-pausa"
          variant="frosted"
          size="lg"
          shape="round"
          on={pausada}
          aria-pressed={pausada}
          aria-label={t(pausada ? 'auth.portaTocar' : 'auth.portaPausar')}
          onClick={alternarPausa}
        >
          {pausada ? <PlayIcon /> : <PauseIcon />}
        </IconButton>
      )}
    </div>
  )
}

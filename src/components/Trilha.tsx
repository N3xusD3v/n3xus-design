import { useEffect, useRef, useState } from 'react'
import { Pressable } from './ui/pressable'
import { PauseIcon, PlayIcon } from './ui/icons'
import { useT } from '../lib/i18n'

/* N3XUS Design: the login door's soundtrack, after the Together's
   (N3xusD3v/workspace-3d, apps/web/src/conta/Trilha.tsx): "Bossa.exe" by
   TH.ONE (N3XUS Audio) at 30% volume. It always tries to play: browsers let
   sound start on its own only after the person touched the page, so it tries
   on load and, if refused, starts on the first tap, click or key (not on its
   own button, which decides). Paused by the person, it stays paused for the
   visit. During the passage it fades out. */

const V = '?v=1'
const VOLUME = 0.3
const FADE_MS = 2500
const MUSICA = {
  title: 'Bossa.exe',
  artist: 'TH.ONE',
  album: 'Código, Café e Chuva',
}

/* Routes the element through a Web Audio gain at 30% (made inside a gesture, so the context is not born suspended). */
function criarGanho(a: HTMLAudioElement): GainNode | null {
  try {
    const ctx = new AudioContext()
    const g = ctx.createGain()
    g.gain.value = VOLUME
    ctx.createMediaElementSource(a).connect(g).connect(ctx.destination)
    void ctx.resume()
    return g
  } catch {
    /* no Web Audio: plays at the device's volume */
    return null
  }
}

export function Trilha({ saindo }: { saindo: boolean }) {
  const t = useT()
  const audio = useRef<HTMLAudioElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const [tocando, setTocando] = useState(false)
  const pausadaPelaPessoa = useRef(false)
  /* On an iPhone the element's `volume` is read-only (always 100%): the volume goes through a Web Audio gain. */
  const ganho = useRef<GainNode | null>(null)

  useEffect(() => {
    const a = audio.current
    if (!a) return
    a.volume = VOLUME
    const precisaGanho = Math.abs(a.volume - VOLUME) > 0.01

    const comecar = () => {
      if (pausadaPelaPessoa.current) return
      if (precisaGanho && !ganho.current) ganho.current = criarGanho(a)
      a.play().catch(() => undefined)
    }
    const desarmar = () => {
      window.removeEventListener('pointerdown', gesto, true)
      window.removeEventListener('keydown', gesto, true)
    }
    function gesto(e: Event) {
      if (botao.current?.contains(e.target as Node)) return
      desarmar()
      comecar()
    }
    const armar = () => {
      window.addEventListener('pointerdown', gesto, true)
      window.addEventListener('keydown', gesto, true)
    }

    const tocou = () => setTocando(true)
    const parou = () => setTocando(false)
    a.addEventListener('play', tocou)
    a.addEventListener('pause', parou)

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        ...MUSICA,
        artwork: [{ src: `/porta/capa.jpg${V}`, sizes: '512x512', type: 'image/jpeg' }],
      })
    }

    /* try now; refused (no gesture yet), wait for the first tap or key */
    if (precisaGanho) armar()
    else a.play().catch(armar)
    return () => {
      desarmar()
      a.removeEventListener('play', tocou)
      a.removeEventListener('pause', parou)
      a.pause()
      if ('mediaSession' in navigator) navigator.mediaSession.metadata = null
    }
  }, [])

  /* the passage: the music fades out */
  useEffect(() => {
    const a = audio.current
    if (!saindo || !a || a.paused) return
    const inicio = performance.now()
    const de = ganho.current ? ganho.current.gain.value : a.volume
    let quadro = 0
    const passo = (agora: number) => {
      const v = de * Math.max(0, 1 - (agora - inicio) / FADE_MS)
      if (ganho.current) ganho.current.gain.value = v
      else a.volume = v
      if (v > 0) quadro = requestAnimationFrame(passo)
      else a.pause()
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [saindo])

  function alternar() {
    const a = audio.current
    if (!a) return
    if (a.paused) {
      pausadaPelaPessoa.current = false
      if (!ganho.current && Math.abs(a.volume - VOLUME) > 0.01) ganho.current = criarGanho(a)
      a.play().catch(() => undefined)
    } else {
      pausadaPelaPessoa.current = true
      a.pause()
    }
  }

  const rotulo = t(tocando ? 'auth.trilhaPausar' : 'auth.trilhaTocar')
  return (
    <div className="n3x-porta-trilha">
      {/* instrumental music, no speech to caption */}
      <audio ref={audio} loop preload="none">
        <source type='audio/webm; codecs="opus"' src={`/porta/bossa.webm${V}`} />
        <source type="audio/mp4" src={`/porta/bossa.m4a${V}`} />
      </audio>
      <Pressable
        ref={botao}
        className="n3x-porta-trilha-botao"
        focus="ring"
        layout="inline"
        aria-pressed={tocando}
        aria-label={rotulo}
        title={rotulo}
        onClick={alternar}
      >
        <picture>
          <source type="image/avif" srcSet={`/porta/capa.avif${V}`} />
          <img src={`/porta/capa.jpg${V}`} alt="" width={40} height={40} />
        </picture>
        {tocando ? <PauseIcon /> : <PlayIcon />}
      </Pressable>
      <span className="n3x-porta-trilha-texto">
        <strong>{MUSICA.title}</strong>
        <small>{MUSICA.artist} · N3XUS Audio</small>
      </span>
    </div>
  )
}

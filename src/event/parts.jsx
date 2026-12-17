// Peças compartilhadas pela Página do evento e pela seleção de ingressos.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { asset, useIsDesktop, useModalBehavior } from '../components/home/ui.jsx'

/**
 * Leva a página para o topo ao abrir uma tela nova (Pix, pedido concluído).
 * No iPhone (Safari) a rolagem suave é cancelada quando a tela troca de altura, então rola na hora
 * e repete depois que o layout assenta (próximo quadro e ~120ms).
 */
export function useScrollTopOnMount(key = '') {
  useLayoutEffect(() => {
    // O CSS do site tem scroll-behavior: smooth; aqui a rolagem precisa ser instantânea ('instant' ignora o CSS)
    const top = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    top()
    const raf = requestAnimationFrame(top)
    const t = setTimeout(top, 120)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(t)
    }
  }, [key])
}

/**
 * Conteúdo que expande e recolhe com animação de altura (~300ms), em vez de aparecer/sumir de uma vez.
 * Fica montado durante o recolher; depois de aberto, libera o overflow para balões (ex.: tarifa no mapa) não serem cortados.
 */
export function Collapse({ open, children, className = '' }) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(open)
  const [settled, setSettled] = useState(open)
  useEffect(() => {
    if (open) {
      setMounted(true)
      let r2
      const r1 = requestAnimationFrame(() => (r2 = requestAnimationFrame(() => setShown(true))))
      const t = setTimeout(() => setSettled(true), 340)
      return () => {
        cancelAnimationFrame(r1)
        cancelAnimationFrame(r2)
        clearTimeout(t)
      }
    }
    setSettled(false)
    setShown(false)
    const t = setTimeout(() => setMounted(false), 320)
    return () => clearTimeout(t)
  }, [open])
  if (!mounted) return null
  return (
    <div
      // grid-cols-[minmax(0,1fr)] + min-w-0: sem isso a coluna do grid cresce até a largura do conteúdo
      // (ex.: o mapa de assentos, w-max) e o setor aberto vaza para fora da tela no celular.
      className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${shown ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      {...(shown ? {} : { inert: '' })}
    >
      <div className={`min-h-0 min-w-0 ${settled ? 'overflow-visible' : 'overflow-hidden'}`}>
        <div className={className}>{children}</div>
      </div>
    </div>
  )
}

/**
 * Anima a altura de um elemento quando `key` muda (o conteúdo troca e a altura vai da antiga para a nova em ~300ms).
 * Usado no resumo expansível da barra do celular, que cresce/encolhe como uma gaveta.
 */
export function useHeightTween(key) {
  const ref = useRef(null)
  const last = useRef(null)
  const busy = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current
    const from = last.current
    if (!el || from === null || busy.current) return
    const to = el.getBoundingClientRect().height
    if (Math.abs(from - to) < 4 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    busy.current = true
    el.style.overflow = 'hidden'
    el.style.height = `${from}px`
    const t0 = performance.now()
    let raf
    const end = () => {
      el.style.height = ''
      el.style.overflow = ''
      busy.current = false
    }
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 300)
      el.style.height = `${from + (to - from) * (1 - Math.pow(1 - k, 3))}px`
      if (k < 1) raf = requestAnimationFrame(step)
      else {
        end()
        last.current = el.getBoundingClientRect().height
      }
    }
    raf = requestAnimationFrame(step)
    // Na limpeza (troca de estado no meio) não mede: o DOM já mudou e a próxima animação precisa da altura anterior
    return () => {
      cancelAnimationFrame(raf)
      if (busy.current) {
        last.current = parseFloat(el.style.height) || last.current
        end()
      }
    }
  }, [key])
  useLayoutEffect(() => {
    if (!busy.current && ref.current) last.current = ref.current.getBoundingClientRect().height
  })
  return ref
}

export const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/* ------------------------------------------------------------------ */
/* Ícones (Material Symbols, preenchidos)                              */
/* ------------------------------------------------------------------ */
const PATHS = {
  // Dois ingressos sobrepostos para diferenciar combos de ingressos avulsos.
  tickets: 'M6 3h13a2 2 0 0 1 2 2H6a2 2 0 0 0-2 2H2a4 4 0 0 1 4-4Zm-3 5a1.5 1.5 0 0 0-1.5 1.5v3a2 2 0 0 1 0 4v3A1.5 1.5 0 0 0 3 21h18a1.5 1.5 0 0 0 1.5-1.5v-3a2 2 0 0 1 0-4v-3A1.5 1.5 0 0 0 21 8H3Zm11 2h2v2h-2zm0 3.5h2v2h-2zm0 3.5h2v2h-2z',
  ticket:
    'M22 10V6c0-1.11-.9-2-2-2H4c-1.1 0-1.99.89-1.99 2v4c1.1 0 1.99.9 1.99 2s-.89 2-2 2v4c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2v-4c-1.1 0-2-.9-2-2s.9-2 2-2zm-9 7.5h-2v-2h2v2zm0-4.5h-2v-2h2v2zm0-4.5h-2v-2h2v2z',
  seat: 'M4 18v3h3v-3h10v3h3v-6H4zm15-8h3v3h-3zM2 10h3v3H2zm15 3H7V5c0-1.1.9-2 2-2h6c1.1 0 2 .9 2 2v8z',
  // check e close na versão Rounded (Material Symbols), para checkbox e listas de benefícios
  checkRound: 'm9.55 15.15 8.475-8.475q.3-.3.7-.3t.7.3q.3.3.3.713t-.3.712l-9.175 9.2q-.3.3-.7.3t-.7-.3L4.55 13q-.3-.3-.288-.712t.313-.713q.3-.3.713-.3t.712.3z',
  closeRound: 'M12 13.4l-4.9 4.9q-.275.275-.7.275t-.7-.275q-.275-.275-.275-.7t.275-.7l4.9-4.9-4.9-4.9q-.275-.275-.275-.7t.275-.7q.275-.275.7-.275t.7.275l4.9 4.9 4.9-4.9q.275-.275.7-.275t.7.275q.275.275.275.7t-.275.7L13.4 12l4.9 4.9q.275.275.275.7t-.275.7q-.275.275-.7.275t-.7-.275z',
  check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  checkCircle: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  error: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z',
  warning: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
  trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  // Ícone timer do Design System (Figma 9926:95320), usado na tela do Pix
  timerRound: 'M10 3.5h4c.55 0 1-.45 1-1s-.45-1-1-1h-4c-.55 0-1 .45-1 1s.45 1 1 1ZM19.03 7.89l.75-.75c.38-.38.39-1.01 0-1.4l-.01-.01c-.39-.39-1.01-.38-1.4 0l-.75.75A8.958 8.958 0 0 0 12 4.5c-4.8 0-8.88 3.96-9 8.76-.13 5.08 3.94 9.24 9 9.24 4.98 0 9-4.03 9-9 0-2.12-.74-4.07-1.97-5.61ZM13 13.5c0 .55-.45 1-1 1s-1-.45-1-1v-4c0-.55.45-1 1-1s1 .45 1 1v4Z',
  timer:
    'M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61 1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42C16.07 4.74 14.12 4 12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z',
  calendar:
    'M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zM9 14H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2zm-8 4H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2z',
  expand: 'M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z',
  left: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
  right: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  minus: 'M19 13H5v-2h14v2z',
  tag: 'M21.41 11.41l-8.83-8.83c-.37-.37-.88-.58-1.41-.58H4c-1.1 0-2 .9-2 2v7.17c0 .53.21 1.04.59 1.41l8.83 8.83c.78.78 2.05.78 2.83 0l7.17-7.17c.78-.78.78-2.04-.01-2.83zM6.5 8C5.67 8 5 7.33 5 6.5S5.67 5 6.5 5 8 5.67 8 6.5 7.33 8 6.5 8z',
  card: 'M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z',
  headset: 'M12 1c-4.97 0-9 4.03-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2c0-3.87 3.13-7 7-7s7 3.13 7 7v2h-4v8h4v1h-7v2h6c1.66 0 3-1.34 3-3V10c0-4.97-4.03-9-9-9z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  photos: 'M22 16V4c0-1.1-.9-2-2-2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2zm-11-4 2.03 2.71L16 11l4 5H8l3-4zM2 6v14c0 1.1.9 2 2 2h14v-2H4V6H2z',
  star: 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  gift: 'M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 12 7.4l3.38 4.6L17 10.83 14.92 8H20v6z',
  pin: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z',
  shield: 'M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z',
  club: 'M20 2H4c-1.11 0-2 .89-2 2v11c0 1.11.89 2 2 2h4v5l4-2 4 2v-5h4c1.11 0 2-.89 2-2V4c0-1.11-.89-2-2-2zm0 13H4v-2h16v2zm0-5H4V4h16v6z',
  truck:
    'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9 1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
  box: 'M20.54 5.23l-1.39-1.68C18.88 3.21 18.47 3 18 3H6c-.47 0-.88.21-1.16.55L3.46 5.23C3.17 5.57 3 6.02 3 6.5V19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6.5c0-.48-.17-.93-.46-1.27zM12 17.5 6.5 12H10v-2h4v2h3.5L12 17.5zM5.12 5l.81-1h12l.94 1H5.12z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  coin: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1.41 16.09V20h-2.67v-1.93c-1.71-.36-3.16-1.46-3.27-3.4h1.96c.1 1.05.82 1.87 2.65 1.87 1.96 0 2.4-.98 2.4-1.59 0-.83-.44-1.61-2.67-2.14-2.48-.6-4.18-1.62-4.18-3.67 0-1.72 1.39-2.84 3.11-3.21V4h2.67v1.95c1.86.45 2.79 1.86 2.85 3.39H14.3c-.05-1.11-.64-1.87-2.22-1.87-1.5 0-2.4.68-2.4 1.64 0 .84.65 1.39 2.67 1.91s4.18 1.39 4.18 3.91c-.01 1.83-1.38 2.83-3.12 3.16z',
  download: 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z',
  print: 'M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z',
  moneyOff:
    'M12.5 6.9c1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-.53.12-1.03.3-1.48.54l1.47 1.47c.41-.17.91-.27 1.51-.27zM5.33 4.06 4.06 5.33 7.5 8.77c0 2.08 1.56 3.21 3.91 3.91l3.51 3.51c-.34.48-1.05.91-2.42.91-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c.96-.18 1.82-.55 2.45-1.12l2.22 2.22 1.27-1.27L5.33 4.06z',
  arrowLeft: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  alarmOff:
    'M10.04 6.29C10.66 6.11 11.32 6 12 6c3.86 0 7 3.14 7 7 0 .68-.11 1.34-.29 1.96l1.56 1.56c.47-1.08.73-2.27.73-3.52 0-4.97-4.03-9-9-9-1.25 0-2.44.26-3.53.72l1.57 1.57zm7.297-4.48 4.607 3.845-1.28 1.535-4.61-3.843zM3.02 2.1 1.61 3.51l1.37 1.37-.92.77 1.28 1.54 1.06-.88.8.8C3.83 8.69 3 10.75 3 13c0 4.97 4.02 9 9 9 2.25 0 4.31-.83 5.89-2.2l2.2 2.2 1.41-1.41L3.02 2.1zM12 20c-3.86 0-7-3.14-7-7 0-1.7.61-3.26 1.62-4.47l9.85 9.85C15.26 19.39 13.7 20 12 20zM7.48 3.73l.46-.38-1.28-1.54-.6.5z',
  alarmAdd:
    'm7.88 3.39-1.28-1.53L2 5.71l1.29 1.53 4.59-3.85zM22 5.72l-4.6-3.86-1.29 1.53 4.6 3.86L22 5.72zM12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9a9 9 0 0 0 0-18zm0 16c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7zm1-11h-2v3H8v2h3v3h2v-3h3v-2h-3V9z',
  help: 'M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z',
}

/** Logo oficial do Pix (mesmo do rodapé, public/figma/pay-pix.svg), em currentColor. */
const PIX_PATHS = ['M23.834 23.42C23.2938 23.4212 22.7587 23.3154 22.2596 23.1088C21.7605 22.9021 21.3073 22.5987 20.926 22.216L16.726 18.016C16.5773 17.8748 16.3801 17.796 16.175 17.796C15.9699 17.796 15.7727 17.8748 15.624 18.016L11.408 22.232C11.0269 22.6149 10.5737 22.9184 10.0745 23.1251C9.57538 23.3317 9.04023 23.4374 8.5 23.436H7.672L12.992 28.756C14.652 30.416 17.346 30.416 19.006 28.756L24.34 23.42H23.834ZM8.5 8.564C9.6 8.564 10.632 8.992 11.408 9.768L15.624 13.984C15.6964 14.0566 15.7825 14.1141 15.8772 14.1534C15.9719 14.1927 16.0735 14.2129 16.176 14.2129C16.2785 14.2129 16.3801 14.1927 16.4748 14.1534C16.5695 14.1141 16.6556 14.0566 16.728 13.984L20.928 9.784C21.3089 9.40136 21.7618 9.09796 22.2606 8.89131C22.7593 8.68466 23.2941 8.57885 23.834 8.58H24.34L19.006 3.246C18.2083 2.44885 17.1267 2.00106 15.999 2.00106C14.8713 2.00106 13.7897 2.44885 12.992 3.246L7.672 8.566L8.5 8.564Z', 'M28.754 12.992L25.53 9.768C25.4576 9.79772 25.3802 9.81333 25.302 9.814H23.836C23.078 9.814 22.336 10.122 21.802 10.658L17.602 14.858C17.4152 15.0458 17.1932 15.1948 16.9486 15.2964C16.7041 15.3981 16.4418 15.4504 16.177 15.4504C15.9122 15.4504 15.6499 15.3981 15.4054 15.2964C15.1608 15.1948 14.9388 15.0458 14.752 14.858L10.536 10.64C9.9951 10.1013 9.26338 9.79799 8.5 9.796H6.7C6.62538 9.79541 6.5515 9.78117 6.482 9.754L3.246 12.992C1.586 14.652 1.586 17.346 3.246 19.008L6.482 22.244C6.55073 22.2163 6.62393 22.2014 6.698 22.2H8.5C9.26 22.2 10 21.894 10.536 21.358L14.75 17.14C15.1345 16.7739 15.6451 16.5697 16.176 16.5697C16.7069 16.5697 17.2175 16.7739 17.602 17.14L21.802 21.34C22.336 21.876 23.078 22.182 23.836 22.182H25.302C25.382 22.182 25.46 22.202 25.53 22.23L28.754 19.006C30.414 17.346 30.414 14.652 28.754 12.992Z']

export function Ico({ name, className = 'size-5' }) {
  // Seta de expandir/recolher arredondada (Figma 9604:41724): traço com pontas redondas
  if (name === 'expand') {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path d="M5 7.5 10 12.5 15 7.5" />
      </svg>
    )
  }
  if (name === 'pix') {
    return (
      <svg viewBox="2 2 28 28" fill="currentColor" aria-hidden="true" className={`shrink-0 ${className}`}>
        {PIX_PATHS.map((d) => (
          <path key={d.slice(0, 12)} d={d} />
        ))}
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Blocos de layout                                                    */
/* ------------------------------------------------------------------ */

/** Cartão branco com borda (Figma: raio 24, borda #d4d4d4, padding 24 no celular e no desktop). */
export function Card({ as: Tag = 'section', className = '', children, ...rest }) {
  return (
    <Tag className={`rounded-3xl border border-line bg-white p-6 ${className}`} {...rest}>
      {children}
    </Tag>
  )
}

export const Eyebrow = ({ children, className = '' }) => (
  <p className={`font-ui text-xs font-medium uppercase leading-4 tracking-wide text-brand ${className}`}>{children}</p>
)

export const CardTitle = ({ children, as: Tag = 'h2', className = '' }) => (
  <Tag className={`text-xl font-bold leading-tight text-ink md:text-2xl ${className}`}>{children}</Tag>
)

/** Selo pequeno com borda (ex.: SETOR LIVRE, ASSENTO MARCADO, COMBO). */
export function Badge({ children, tone = 'brand' }) {
  const tones = {
    brand: 'border-brand text-brand',
    combo: 'border-combo text-combo',
    muted: 'border-ink-4 text-ink-3',
  }
  return <span className={`inline-flex whitespace-nowrap rounded-md border px-1.5 py-0.5 font-ui text-[10px] font-medium uppercase leading-3 ${tones[tone]}`}>{children}</span>
}

/** Botão +/- com contador (Figma Stepper). */
export function Stepper({ value, onChange, min = 0, canAdd = true, label }) {
  const btn = 'flex size-8 items-center justify-center rounded-full transition disabled:cursor-not-allowed'
  return (
    <div className="flex items-center gap-2" role="group" aria-label={`Quantidade de ${label}`}>
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label={`Remover um ingresso ${label}`}
        className={`${btn} bg-body-3 text-ink hover:bg-line disabled:bg-body-2 disabled:text-ink-4`}
      >
        <Ico name="minus" className="size-4" />
      </button>
      <span className="w-6 text-center font-ui text-sm font-semibold text-ink" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={!canAdd}
        aria-label={`Adicionar um ingresso ${label}`}
        className={`${btn} bg-body-3 text-ink hover:bg-line disabled:bg-body-2 disabled:text-ink-4`}
      >
        <Ico name="plus" className="size-4" />
      </button>
    </div>
  )
}

/** Nota de rodapé com ícone de informação. */
export const Note = ({ children, className = '' }) => (
  <p className={`flex items-start gap-1.5 font-ui text-xs leading-4 text-ink-3 ${className}`}>
    <Ico name="info" className="mt-px size-3.5 text-ink-3" />
    <span>{children}</span>
  </p>
)

/** Faixa azul de orientação (Figma: Semânticas/Info 50). */
export const InfoBanner = ({ children, title }) => (
  <div className="flex items-start gap-3 rounded-2xl border border-info bg-[#eff6ff] px-4 py-3">
    {!title && <Ico name="info" className="mt-0.5 size-5 text-info" />}
    <div className="flex flex-col gap-1">
      {title && <p className="text-base font-bold leading-6 text-ink md:text-lg">{title}</p>}
      <p className="font-ui text-sm leading-5 text-ink-2">{children}</p>
    </div>
  </div>
)

/* ------------------------------------------------------------------ */
/* Mapa referencial do evento (Figma "Mapa referencial do evento")     */
/* ------------------------------------------------------------------ */
// Áreas do mapa usado no protótipo, incluídas no texto alternativo.
const MAP_BLOCKS = [
  { label: 'Pista Premium', sector: 'pista-premium', cls: 'bg-[#fcd34d]', star: true },
  { label: 'Área Exclusiva', sector: 'area-exclusiva', cls: 'bg-[#fcd34d]', star: true },
  { label: 'Cadeira Coberta', sector: 'cadeira-coberta', cls: 'bg-[#c4b5fd]' },
  { label: 'Área VIP', sector: 'area-vip', cls: 'bg-[#f0abfc]' },
  { label: 'Camarotes', sector: 'camarotes', cls: 'bg-[#c9e1c7]' },
]

/**
 * Mapa estático, exibido como imagem: serve só para o usuário se localizar e já chegar na compra
 * sabendo qual setor quer. A versão interativa (clicar no setor abre a lista; setor aberto em destaque)
 * ficou comentada abaixo; para reativar, volte a aceitar { onPick, active } e use os trechos comentados.
 */
const MAP_SRC = asset('mapa-estadio-com-camarotes.png')
const MAP_ALT = `Mapa ilustrativo do evento: palco à frente; setores ${MAP_BLOCKS.map((b) => b.label).join(', ')}`

const MAP_NOTE = 'Mapa ilustrativo dos setores do evento.'

/**
 * "Visão geral do local". Clicar no mapa abre o pop-up grande (só visualização).
 * `compact`: versão da coluna direita, abaixo do resumo (Figma 10470:207527: card 360, padding 32, mapa com padding 24).
 */
export function VenueMap({ compact = false }) {
  const [open, setOpen] = useState(false)
  // Celular (< 768px): sem pop-up; tocar no mapa mostra "Apenas visualização" no ponto tocado
  const zoom = useIsDesktop()
  const img = (
    <img
      src={MAP_SRC}
      alt={MAP_ALT}
      loading="lazy"
      // A proporção da imagem reserva espaço antes de carregar.
      width={632}
      height={316}
      draggable={false}
      className="h-auto w-full select-none transition group-hover:opacity-90"
    />
  )
  return (
    <Card className={compact ? '!p-8' : ''}>
      <CardTitle>Visão geral do local</CardTitle>
      {/* Nota fora da caixa da imagem, logo abaixo do título */}
      <p className="mt-3 flex items-start gap-1 font-ui text-[10px] leading-[14px] text-ink-3">
        <Ico name="info" className="mt-px size-3 shrink-0" />
        {MAP_NOTE}
      </p>
      {/* Coluna direita (desktop, Figma 10470:207527): botão "Visualizar mapa" entre o título e o mapa, abre o pop-up */}
      {compact && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full border border-brand px-4 py-[10px] font-ui text-[15px] font-semibold leading-[18px] text-brand hover:border-brand-700 hover:text-brand-700"
        >
          Visualizar mapa
          <svg viewBox="0 0 14 14" aria-hidden className="size-[14px] fill-current">
            <path d="M8.548 2.905 5.631 1.884a1.18 1.18 0 0 0-.758-.006l-2.328.782a1.17 1.17 0 0 0-.793 1.108v6.913c0 .822.822 1.382 1.587 1.085l1.709-.665a.6.6 0 0 1 .402-.006l2.917 1.021c.245.087.513.087.758.006l2.328-.782a1.17 1.17 0 0 0 .793-1.108V3.319c0-.823-.822-1.383-1.587-1.085l-1.709.665a.6.6 0 0 1-.403.006ZM8.752 11.019l-3.5-1.231V2.98l3.5 1.231v6.808Z" />
          </svg>
        </button>
      )}
      <div className={`mt-4 rounded-3xl border border-line bg-body ${compact ? 'p-6' : 'p-4 md:p-6'}`}>
        {zoom ? (
          // mx-auto: o botão encolhe para o tamanho da imagem, então precisa ser centralizado no card
          <button type="button" onClick={() => setOpen(true)} aria-label="Ampliar mapa do local" className="group relative mx-auto block cursor-zoom-in rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand">
            {img}
          </button>
        ) : (
          <TipMap>{img}</TipMap>
        )}
      </div>
      <MapDialog open={open} onClose={() => setOpen(false)} />
    </Card>
  )
}

/** Pop-up grande com o mapa, só para visualizar (abre pelo mapa ou pelo "Ver mapa completo"). */
/** Imagem do mapa que, ao ser tocada/clicada, mostra "Apenas visualização" no ponto (some em ~2s). */
function TipMap({ children }) {
  const [tip, setTip] = useState(null) // { x, y, k } em px dentro da imagem
  useEffect(() => {
    if (!tip) return
    const t = setTimeout(() => setTip(null), 1800)
    return () => clearTimeout(t)
  }, [tip])
  const show = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    // Mantém o balão dentro da imagem (largura ~140px)
    const x = Math.min(Math.max(e.clientX - r.left, 70), r.width - 70)
    setTip({ x, y: e.clientY - r.top, k: Date.now() })
  }
  return (
    <div className="relative cursor-default" onClick={show}>
      {children}
      {tip && (
        <span
          key={tip.k}
          role="status"
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-lg bg-ink px-3 py-1.5 font-ui text-xs font-semibold text-white shadow-lg"
          style={{ left: tip.x, top: tip.y }}
        >
          Apenas visualização
          <span className="absolute left-1/2 top-full -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent border-t-ink" aria-hidden />
        </span>
      )}
    </div>
  )
}

export function MapDialog({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="mapa-t" className="max-w-[1100px] !p-6 md:!p-8">
      <div className="flex items-center justify-between gap-4">
        <h2 id="mapa-t" className="text-2xl font-bold leading-tight text-ink">
          Visão geral do local
        </h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink hover:bg-body-2">
          <Ico name="close" className="size-6" />
        </button>
      </div>
      {/* Nota logo abaixo do título, como no card */}
      <p className="mt-2 flex items-start gap-1 font-ui text-xs text-ink-3">
        <Ico name="info" className="mt-0.5 size-3.5 shrink-0" />
        {MAP_NOTE}
      </p>
      <div className="mt-6 rounded-3xl border border-line bg-body p-4 md:p-8">
        <TipMap>
          <img src={MAP_SRC} alt={MAP_ALT} width={632} height={316} draggable={false} className="h-auto w-full select-none" />
        </TipMap>
      </div>
    </Dialog>
  )
}
/*
 * Versão anterior (mapa desenhado em HTML, com a opção interativa comentada) — mantida para reuso:
 * blocos MAP_BLOCKS em grade 3x2 sob o "Palco"; com onPick, cada bloco era um botão que abria o setor
 * e o setor aberto ganhava ring-2 ring-brand.
 */
/* ------------------------------------------------------------------ */
/* Pop-up "Entenda as taxas" (Figma 9147:141007)                       */
/* ------------------------------------------------------------------ */
const FEES = [
  ['tag', 'Taxa de serviço Uhuu', 'Ajuda a manter a plataforma, a operação da compra e o suporte ao cliente.'],
  ['card', 'Taxa da operadora do cartão', 'Pode variar conforme a forma de pagamento escolhida.'],
  ['card', 'Juros de parcelamento', 'Podem aumentar conforme o número de parcelas selecionado.'],
  ['pix', 'Outras formas de pagamento', 'PIX ou outras opções podem ter condições diferentes.'],
]

export function Dialog({ open, onClose, labelledBy, children, onKeyDown, className = 'max-w-[390px]' }) {
  const ref = useRef(null)
  useModalBehavior(open, onClose)
  useEffect(() => {
    if (open) requestAnimationFrame(() => ref.current?.focus())
  }, [open])
  if (!open) return null
  // Portal no <body>: dentro da página, o pop-up herdava o contexto de empilhamento da coluna (sticky/relative)
  // e o rodapé (ícones sociais, selos Reclame Aqui) e o header passavam por cima dele ao rolar.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3" onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onKeyDown={onKeyDown}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        className={`max-h-[calc(100dvh-24px)] w-full overflow-y-auto rounded-3xl bg-white p-6 outline-none ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}

// O botão mede 16 px. A área transparente ao redor facilita o toque sem deslocar o texto.
export function RemoveButton({ label, onRemove, confirmTitle, children, className = '' }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const titleId = useId()
  const close = () => {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  // Durante a confirmação, Tab alterna entre as duas ações, sem alcançar o pagamento atrás.
  const focusActions = (e) => {
    if (e.key !== 'Tab') return
    e.preventDefault()
    const [cancel, remove] = e.currentTarget.querySelectorAll('button')
    const toRemove = e.target === cancel || (e.target === e.currentTarget && e.shiftKey)
    if (toRemove) remove.focus()
    else cancel.focus()
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup={confirmTitle ? 'dialog' : undefined}
        onClick={confirmTitle ? () => setOpen(true) : onRemove}
        className={`relative flex size-[16px] shrink-0 items-center justify-center rounded border border-danger bg-white text-danger after:absolute after:-inset-2 hover:bg-[#fef2f2] focus-visible:outline-offset-2 ${className}`}
      >
        <Ico name="trash" className="size-3" />
      </button>
      {open && (
        <Dialog open onClose={close} labelledBy={titleId} onKeyDown={focusActions}>
          <h2 id={titleId} className="text-2xl font-bold leading-tight text-ink">{confirmTitle}</h2>
          <div className="mt-3 font-ui text-sm leading-5 text-ink-2">{children}</div>
          <div className="mt-6 grid grid-cols-2 gap-3 font-ui text-sm font-semibold">
            <button type="button" onClick={close} className="rounded-full border border-line py-3 text-ink hover:bg-body-2">
              Cancelar
            </button>
            <button type="button" onClick={() => {
              close()
              onRemove()
            }} className="rounded-full bg-red-700 py-3 text-white hover:bg-red-800">
              Remover
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}

export function FeesDialog({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="fees-title">
      <div className="flex justify-end">
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-body-2">
          <Ico name="close" className="size-6" />
        </button>
      </div>
      <h2 id="fees-title" className="mt-4 text-[28px] font-bold leading-tight text-ink">
        Entenda as taxas
      </h2>
      <p className="mt-2 font-ui text-base leading-6 text-ink-2">Todos os valores são apresentados antes da confirmação da compra.</p>
      <ul className="mt-6">
        {FEES.map(([icon, title, desc]) => (
          <li key={title} className="flex gap-4 border-b border-line py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#f3e8ff] text-ink">
              <Ico name={icon} className="size-5" />
            </span>
            <div>
              <p className="text-base font-bold leading-6 text-ink">{title}</p>
              <p className="font-ui text-sm leading-5 text-ink-2">{desc}</p>
            </div>
          </li>
        ))}
      </ul>
      {/* Figma 9147:141007: sem o aviso azul; o Entendi fica 32px abaixo da lista */}
      <button type="button" onClick={onClose} className="mt-8 w-full rounded-full bg-brand py-[14px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
        Entendi
      </button>
    </Dialog>
  )
}
const FARE_WORD = { inteira: ['inteira', 'inteiras'], meia: ['meia-entrada', 'meias-entradas'] }
const fareCount = (f, n) => `${n} ${FARE_WORD[f][n === 1 ? 0 : 1]}`
const andList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}` : xs[0])

/** Uma regra da cortesia por tarifa: título, situação e barra com um trecho por ingresso exigido (inteiras primeiro). */
function RuleHint({ rule: r, gift }) {
  const chosen = Object.values(r.filled).reduce((a, n) => a + n, 0)
  const done = r.won > 0 && chosen === 0 // acabou de fechar a regra: mensagem verde, sem barra
  const missing = andList(Object.entries(r.missing).filter(([, n]) => n > 0).map(([f, n]) => fareCount(f, n)))
  // Texto curto (pedido do teste): "Selecione mais 5 inteiras e uma delas sai de graça."
  const onlyFree = Object.keys(r.need).length === 1 // regra só com a tarifa que sai de graça (ex.: 5 inteiras)
  const prize = onlyFree ? (r.won ? 'outra' : 'uma delas') : `a ${r.free === 'meia' ? 'meia' : FARE_WORD[r.free][0]}`
  const text = done ? (
    <>
      <strong>Cortesia aplicada!</strong> {r.won === 1 ? `1 ${FARE_WORD[r.free][0]} saiu de graça.` : `${fareCount(r.free, r.won)} saíram de graça.`}
    </>
  ) : (
    <>
      Selecione mais <strong>{missing}</strong>
      {missing.includes(' e ') ? ', e ' : ' e '}
      {prize} sai de graça.
    </>
  )
  // Trechos da barra na ordem da regra: ex. [inteira, inteira, meia]
  const slots = Object.entries(r.need).flatMap(([f, n]) => Array.from({ length: n }, (_, i) => ({ f, on: i < r.filled[f] })))
  return (
    <div role="status" aria-live="polite" className={`flex flex-col gap-2.5 rounded-xl px-3 py-2.5 font-ui text-sm leading-5 ${done ? 'bg-[#f0fdf4] text-success' : 'bg-combo-0 text-combo'}`}>
      <p className="flex items-start gap-2">
        {gift}
        <span>{text}</span>
      </p>
      {!done && (
        <div className="flex items-center gap-2" aria-hidden>
          <div className="flex flex-1 gap-1">
            {slots.map((s, i) => (
              <span key={i} title={FARE_WORD[s.f][0]} className={`h-2 flex-1 rounded-full transition-colors duration-300 ${s.on ? 'bg-combo' : 'bg-white'}`} />
            ))}
          </div>
          <span className="shrink-0 text-xs font-semibold leading-4">
            {chosen}/{r.size}
          </span>
        </div>
      )}
    </div>
  )
}

/**
 * Cortesia automática: "Selecione mais N para ganhar 1 ingresso de cortesia", atualizado a cada ingresso.
 * Ao completar o grupo, confirma a cortesia e já mostra quanto falta para a próxima.
 */
export function CourtesyHint({ progress, onRestore, className = "" }) {
  const { every, won, missing } = progress
  const full = missing === every // acabou de completar um grupo (ou ainda não escolheu nenhum)
  const gift = (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0 fill-current">
      <path d="M20 6h-2.18c.11-.31.18-.65.18-1a2.996 2.996 0 0 0-5.5-1.65l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z" />
    </svg>
  )
  // Cortesia removida pela pessoa (ex.: para usar cupom): avisa e oferece voltar a usar
  if (progress.off && won)
    return (
      <div role="status" aria-live="polite" className={`flex flex-wrap items-center gap-2 rounded-xl bg-body-2 px-3 py-2.5 font-ui text-sm leading-5 text-ink-2 ${className}`}>
        {gift}
        <span className="flex-1">
          Cortesia removida. {won === 1 ? '1 dos seus ingressos pode sair de graça.' : `${won} dos seus ingressos podem sair de graça.`}
        </span>
        {onRestore && (
          <button type="button" onClick={onRestore} className="font-semibold text-combo underline underline-offset-2 hover:no-underline">
            Usar cortesia
          </button>
        )}
      </div>
    )
  // Cortesia com regras por tarifa (Kim Walker-Smith): uma barra por regra
  if (progress.rules)
    return (
      <div className={`flex flex-col gap-2 ${className}`}>
        {progress.rules.map((r) => (
          <RuleHint key={r.id} rule={r} gift={gift} />
        ))}
      </div>
    )
  let text
  if (!won && full)
    text = (
      <>
        Selecione mais <strong>{every} ingressos</strong> e um deles sai de graça.
      </>
    )
  else if (won && full)
    text = (
      <>
        <strong>Cortesia aplicada!</strong> {won === 1 ? '1 dos seus ingressos saiu' : `${won} dos seus ingressos saíram`} de graça. Com mais {every}, outro sai de graça.
      </>
    )
  else
    text = (
      <>
        Selecione mais <strong>{missing === 1 ? '1 ingresso' : `${missing} ingressos`}</strong> e {won ? 'outro' : 'um deles'} sai de graça.
      </>
    )
  const done = won && full // acabou de completar: só a mensagem verde, sem barra
  const filled = every - missing === every ? 0 : every - missing // ingressos já escolhidos no grupo atual
  return (
    <div role="status" aria-live="polite" className={`flex flex-col gap-2.5 rounded-xl px-3 py-2.5 font-ui text-sm leading-5 ${done ? 'bg-[#f0fdf4] text-success' : 'bg-combo-0 text-combo'} ${className}`}>
      <p className="flex items-center gap-2">
        {gift}
        <span>{text}</span>
      </p>
      {/* Barra de progresso: um trecho por ingresso do grupo; o último é o de cortesia */}
      {!done && (
        <div className="flex items-center gap-2" aria-hidden>
          <div className="flex flex-1 gap-1">
            {Array.from({ length: every }, (_, i) => (
              <span key={i} className={`h-2 flex-1 rounded-full transition-colors duration-300 ${i < filled ? 'bg-combo' : 'bg-white'}`} />
            ))}
          </div>
          <span className="shrink-0 text-xs font-semibold leading-4">
            {filled}/{every}
          </span>
        </div>
      )}
    </div>
  )
}


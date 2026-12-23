// Página do evento (Figma 8515:120880) com as abas "Informações do evento" e "Comprar ingressos".
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Lightbox } from '../local/Gallery.jsx'
import { navigate } from '../router.jsx'
import BuyTab from './BuyTab.jsx'
import { SectorInfoButton, SectorInfoDialog } from './SectorInfo.jsx'
import { EVENT, RESERVE_SECONDS, SECTORS, SERVICE_FEE, SESSIONS, minFare, setActiveEvent } from './eventData.js'
import { deriveOrder, initialOrder, orderReducer } from './order.js'
import { checkoutReducer, clubTicketsFor, initialCheckout } from './checkout.js'
import { Card, CardTitle, Dialog, Eyebrow, FeesDialog, Ico, VenueMap, brl } from './parts.jsx'
import Checkout from './Checkout.jsx'
import OrderSuccess from './OrderSuccess.jsx'
import { mmss } from './OrderSummary.jsx'
import FaqItem from '../components/FaqItem.jsx'
import { openLogin, useAuth } from '../auth.js'

const mapsSearch = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
const mapsEmbed = (q) => `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed`

/** Contagem regressiva da reserva (só durante a jornada de compra). */
function useCountdown(deadline) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!deadline) return
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [deadline])
  // Lê o relógio na renderização para não começar com um horário antigo.
  return deadline ? Math.max(0, Math.floor((deadline - Date.now()) / 1000)) : RESERVE_SECONDS
}

const EXTEND_AT = 5 * 60 // segundos restantes que disparam o bônus
const EXTEND_SECONDS = 5 * 60

const VIEWS = { ingressos: 'buy', seguro: 'checkout', clube: 'checkout', pagamento: 'checkout', pedido: 'done' }

export default function EventPage({ slug, search }) {
  // Conteúdo do evento pelo endereço (Guns N' Roses ou o evento modelo); antes de qualquer leitura de EVENT
  setActiveEvent(slug)
  const aba = new URLSearchParams(search).get('aba')
  const view = VIEWS[aba] || 'info'
  const tab = view === 'buy' ? 'buy' : 'info'
  const [order, dispatch] = useReducer(orderReducer, initialOrder)
  const [checkout, dispatchCheckout] = useReducer(checkoutReducer, initialCheckout)
  const [result, setResult] = useState(null)
  const [deadline, setDeadline] = useState(null)
  const [extended, setExtended] = useState(false) // já ganhou os +5 minutos nesta reserva
  const [bonus, setBonus] = useState(false) // pop-up "Seu tempo está acabando"
  const [fees, setFees] = useState(false)
  const { user } = useAuth()
  const remaining = useCountdown(deadline)
  // A reserva começa na aba Comprar ingressos e segue na finalização
  const reserving = view === 'buy' || view === 'checkout'
  // Depois de começar, a reserva continua mesmo nas informações do evento (só a tela de sucesso não conta)
  const expired = deadline && remaining === 0 && view !== 'done'

  const session = SESSIONS.find((s) => s.id === order.sessionId) || null
  const derived = useMemo(() => deriveOrder(order), [order])
  useEffect(() => {
    dispatchCheckout({ type: 'clubSync', ticketIds: new Set(clubTicketsFor(derived.lines).map(({ id }) => id)) })
  }, [derived.lines])

  const base = `/evento/${slug}`
  const go = (aba, opts) => navigate(aba ? `${base}?aba=${aba}` : base, opts)

  // O tempo de reserva começa ao abrir a aba Comprar ingressos (Figma 9941:50644) e segue na finalização.
  // Voltar para as informações do evento não zera nada: o tempo continua e o pedido fica guardado.
  // Só termina ao pagar, ao recomeçar depois de expirar ou ao sair da página do evento.
  useEffect(() => {
    if (reserving && !deadline) {
      setDeadline(Date.now() + RESERVE_SECONDS * 1000)
      setExtended(false)
    }
  }, [reserving, deadline])

  // Quando faltam 5 minutos, a reserva ganha +5 minutos uma única vez (Figma 9945:124592).
  useEffect(() => {
    if (!deadline || view === 'done' || extended || remaining > EXTEND_AT) return
    setExtended(true)
    setDeadline((d) => d + EXTEND_SECONDS * 1000)
    setBonus(true)
  }, [view, deadline, extended, remaining])

  // Sem ingressos válidos (ou sem login), a finalização volta para a seleção; sem pedido, o resultado também.
  useEffect(() => {
    if (view === 'checkout' && (!derived.canBuy || !user)) go('ingressos', { scroll: false, replace: true })
    if (view === 'done' && !result) go('ingressos', { scroll: false, replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, derived.canBuy, user, result])

  const goTab = (t) => go(t === 'buy' ? 'ingressos' : null, { scroll: false })
  const startBuy = () => {
    goTab('buy')
    requestAnimationFrame(() => document.getElementById('abas-evento')?.scrollIntoView({ behavior: 'smooth' }))
  }
  // Escolher ingressos não exige login; o "Comprar" pede login antes dos serviços opcionais.
  const buy = () => derived.canBuy && openLogin(() => go('seguro'))
  const restart = () => {
    dispatch({ type: 'reset' })
    dispatchCheckout({ type: 'reset' })
    setDeadline(null)
    go('ingressos')
  }
  const paid = (r) => {
    // A troca de URL (popstate) renderiza com prioridade; grava o resultado antes para a
    // tela de sucesso já abrir com ele.
    flushSync(() => {
      setResult(r)
      setDeadline(null)
    })
    go('pedido')
  }
  // Limpa a seleção só depois que a tela de sucesso abriu (senão a finalização redirecionaria antes).
  useEffect(() => {
    if (view !== 'done' || !result) return
    dispatch({ type: 'reset' })
    dispatchCheckout({ type: 'reset' })
  }, [view, result])

  if (view === 'checkout' && derived.canBuy && user) {
    return (
      <>
        <Checkout
          order={derived}
          checkout={checkout}
          dispatch={dispatchCheckout}
          orderDispatch={dispatch}
          remaining={remaining}
          user={user}
          screen={aba}
          onNavigate={go}
          onPaid={paid}
        />
        <ExpiredDialog open={!!expired} onRestart={restart} />
        <ExtraTimeDialog open={bonus && !expired} onClose={() => setBonus(false)} />
      </>
    )
  }
  if (view === 'done' && result) return <OrderSuccess result={result} onHome={() => navigate('/')} />

  return (
    <>
      <Hero />
      <Tabs tab={tab} onTab={goTab} remaining={deadline ? remaining : null} />
      {/* Fundo da área de conteúdo: Body Secundário #f5f5f5 (Figma 8677:38376) */}
      <div className={`bg-body-2 ${tab === 'buy' ? 'pb-32 lg:pb-0' : ''}`}>
        {tab === 'info' ? (
          <InfoTab onBuy={startBuy} onFees={() => setFees(true)} />
        ) : (
          <BuyTab
            order={order}
            dispatch={dispatch}
            derived={derived}
            session={session}
            onFees={() => setFees(true)}
            onBuy={buy}
            remaining={deadline ? remaining : null}
            checkout={checkout}
            checkoutDispatch={dispatchCheckout}
          />
        )}
      </div>

      <FeesDialog open={fees} onClose={() => setFees(false)} />
      <ExpiredDialog open={!!expired} onRestart={restart} />
      <ExtraTimeDialog open={bonus && !expired} onClose={() => setBonus(false)} />
    </>
  )
}
/* ---------------- Hero (Figma: banner com cantos arredondados) ---------------- */
function Hero() {
  return (
    // Altura proporcional à largura: celular 390×520 (Figma 10227:101972), desktop 1440×468.
    // Celular: sem cantos arredondados, imagem enquadrada nos personagens e legenda à esquerda numa faixa escura (50%).
    <section className="relative aspect-[390/520] w-full overflow-hidden bg-ink-dark md:aspect-[1440/468] md:rounded-bl-[80px]">
      {/* heroMobile: recorte próprio para o celular (abaixo de 768px), quando o evento tiver */}
      <picture>
        {EVENT.heroMobile && <source media="(max-width: 767px)" srcSet={EVENT.heroMobile} />}
        <img src={EVENT.hero} alt="" className={`absolute inset-0 size-full object-cover ${EVENT.heroPos || 'object-[30.5%_50%]'} md:object-center`} />
      </picture>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-3 bg-black/50 p-4 md:items-center md:bg-transparent md:bg-gradient-to-t md:from-black/70 md:via-black/40 md:to-transparent md:px-4 md:pb-[2.8vw] md:pt-20">
        <span className="rounded-md bg-brand px-[14px] py-[11px] font-ui text-xs font-medium leading-4 text-white md:py-[9px]">{EVENT.period}</span>
        {/* heroTitleInArt: a arte do desktop já traz o nome; o título fica só para leitores de tela a partir de 768px */}
        <h1 className={`text-3xl font-bold leading-none text-white md:text-center md:text-[clamp(30px,3.4vw,48px)] ${EVENT.heroTitleInArt ? 'md:sr-only' : ''}`}>{EVENT.title}</h1>
        <div className="h-1.5 md:hidden" />
      </div>
    </section>
  )
}

/* ---------------- Abas ---------------- */
function Tabs({ tab, onTab, remaining }) {
  const item = (id, icon, label) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => onTab(id)}
      // Celular: abas dividem a largura e o cronômetro fica abaixo do título; desktop: ao lado
      className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 border-b-2 px-2 py-3 font-ui text-sm font-semibold transition md:flex-none md:flex-row md:gap-2 md:px-4 md:py-4 ${
        tab === id ? 'border-brand text-ink' : 'border-transparent text-ink-2 hover:text-ink'
      }`}
    >
      <span className="flex items-center gap-2 whitespace-nowrap max-[369px]:gap-1 max-[369px]:text-xs">
        <Ico name={icon} className="size-4" />
        {label}
      </span>
      {/* Cronômetro da reserva na aba Comprar ingressos (Figma 9941:50644). No desktop só aparece nas informações do evento
          (na compra o resumo já mostra o tempo, Figma 9941:50449); no celular, nas duas abas. */}
      {id === 'buy' && remaining !== null && (
        <span
          role="timer"
          aria-label={`Reserva garantida por ${mmss(remaining)}`}
          className={`flex shrink-0 items-center gap-1 rounded-full ${tab === 'buy' ? 'lg:hidden' : ''} px-2 py-0.5 text-xs font-normal leading-4 text-white ${remaining <= 120 ? 'bg-danger' : 'bg-ink'}`}
        >
          {/* Largura fixa e algarismos de mesma largura: o selo não muda de tamanho a cada segundo */}
          <span className="inline-block w-[34px] text-center tabular-nums">{mmss(remaining)}</span>
          <Ico name="timerRound" className="size-[14px]" />
        </span>
      )}
    </button>
  )
  return (
    <div id="abas-evento" className="scroll-mt-20 border-b border-line bg-body">
      <div className="page-x">
        <div role="tablist" aria-label="Seções do evento" className="no-scrollbar evento-box flex gap-2 overflow-x-auto md:gap-6">
          {item('info', 'info', 'Informações do evento')}
          {item('buy', 'ticket', 'Comprar ingressos')}
        </div>
      </div>
    </div>
  )
}

/* ---------------- Aba de informações ---------------- */
function InfoTab({ onBuy, onFees }) {
  return (
    // max-lg:pb-28: espaço para a barra fixa de Comprar não cobrir o fim do conteúdo
    <div className="page-x py-6 max-lg:pb-28 md:py-8">
      <div className="evento-box evento-grid">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Atalhos para cada bloco (Figma 10379:64536), na ordem atual dos blocos */}
          <SectionNav />
          {/* Ordem pedida: Sobre, Preços, mapa (visão geral), Setores, Galeria, Local, Pontos de venda, Dúvidas */}
          <div id="sec-sobre" className="scroll-mt-24">
            <About />
          </div>
          <div id="sec-ingressos" className="scroll-mt-24">
            <PricesCard />
          </div>
          <VenueMap />
          {/* "Entenda os setores" oculto: no teste confundiu mais do que ajudou. Para voltar, descomente aqui e o atalho em SECTIONS.
          <div id="sec-setores" className="scroll-mt-24">
            <SectorsGuide />
          </div> */}
          <div id="sec-galeria" className="scroll-mt-24">
            <GalleryCard />
          </div>
          <div id="sec-local" className="scroll-mt-24">
            <VenueCard />
          </div>
          <div id="sec-onde-comprar" className="scroll-mt-24">
            <TopicsCard eyebrow="Onde comprar" title="Pontos de venda" items={EVENT.salesPoints} />
          </div>
          <Faq />
        </div>
        <aside className="order-first lg:order-none lg:sticky lg:top-24 lg:self-start">
          <BuyCard onBuy={onBuy} onFees={onFees} />
        </aside>
      </div>
    </div>
  )
}

function About() {
  const a = EVENT.about
  const [more, setMore] = useState(false)
  return (
    <Card>
      <Eyebrow>{a.eyebrow}</Eyebrow>
      <CardTitle className="mt-2">{a.title}</CardTitle>
      <div id="sobre-mais" className="mt-4 flex flex-col gap-3 font-ui text-sm leading-6 text-ink-2">
        {(more ? [...a.paragraphs, ...a.more] : a.paragraphs).map((p, i, list) => (
          <p key={p}>
            {p}
            {/* "Ver mais" no fim do último parágrafo visível (Figma 9720:324216) */}
            {i === list.length - 1 && a.more.length > 0 && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => setMore(!more)}
                  aria-expanded={more}
                  aria-controls="sobre-mais"
                  className="ml-1 whitespace-nowrap text-base font-semibold text-brand underline underline-offset-4 hover:no-underline"
                >
                  {more ? 'Ver menos' : 'Ver mais'}
                </button>
              </>
            )}
          </p>
        ))}
      </div>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-3 md:gap-4">
        {a.credits.map(([k, v, d]) =>
          // Pedido de 10/12: o card "Local" leva até o bloco do local (mapa) mais abaixo na página
          k === 'Local' ? (
            <li key={k}>
              <a
                href="#sec-local"
                onClick={(e) => (e.preventDefault(), document.getElementById('sec-local')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))}
                className="group flex h-full min-h-[92px] flex-col gap-[5px] rounded-lg bg-body p-[14px] ring-brand transition hover:ring-1"
              >
                <p className="text-xs font-semibold uppercase leading-4 text-combo">{k}</p>
                <p className="text-[13px] font-semibold leading-tight text-ink">{v}</p>
                {d && <p className="text-xs leading-4 text-ink-2">{d}</p>}
                <span className="mt-auto flex items-center gap-1 pt-1 text-xs font-semibold text-brand underline underline-offset-2 group-hover:no-underline">
                  <Ico name="pin" className="size-3.5" /> Ver no mapa
                </span>
              </a>
            </li>
          ) : (
            // Figma 9720:324216 / 8515:120880: fundo claro, sem borda
            <li key={k} className="flex min-h-[92px] flex-col gap-[5px] rounded-lg bg-body p-[14px]">
              <p className="text-xs font-semibold uppercase leading-4 text-combo">{k}</p>
              <p className="text-[13px] font-semibold leading-tight text-ink">{v}</p>
              {d && <p className="text-xs leading-4 text-ink-2">{d}</p>}
            </li>
          ),
        )}
      </ul>
    </Card>
  )
}

const SECTIONS = [
  // Mesma ordem dos blocos na página
  ['sec-sobre', 'Sobre'],
  ['sec-ingressos', 'Ingressos e benefícios'],
  // ['sec-setores', 'Setores'], // bloco "Entenda os setores" oculto
  ['sec-galeria', 'Galeria'],
  ['sec-local', 'Local'],
  ['sec-onde-comprar', 'Onde comprar'],
]

/**
 * Atalhos (Figma 10379:64536): faixa cinza com pílulas; a do bloco visível fica rosa.
 * Toque rola até o bloco. No celular a faixa rola para o lado.
 */
function SectionNav() {
  const [active, setActive] = useState(SECTIONS[0][0])
  useEffect(() => {
    // Ativo = último bloco cujo topo já passou de 1/3 da tela
    const onScroll = () => {
      const line = window.innerHeight / 3
      let cur = SECTIONS[0][0]
      for (const [id] of SECTIONS) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= line) cur = id
      }
      setActive(cur)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // Celular/tablet: quando a faixa sai da tela (mesmo momento em que o Comprar fica fixo embaixo), ela fica fixa no topo,
  // logo abaixo do cabeçalho quando ele está visível.
  const navRef = useRef(null)
  const [stuck, setStuck] = useState(null) // null | top em px
  useEffect(() => {
    const onScroll = () => {
      const el = navRef.current
      if (!el || window.innerWidth >= 1024) return setStuck(null)
      if (el.getBoundingClientRect().bottom >= 0) return setStuck(null)
      // O cabeçalho some ao rolar para baixo e volta ao subir (com animação): usa o estado final dele, não a posição do meio da animação
      const header = document.querySelector('header')
      const hidden = !header || header.classList.contains('-translate-y-full')
      setStuck(hidden ? 0 : header.offsetHeight)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    const header = document.querySelector('header')
    const mo = header ? new MutationObserver(onScroll) : null
    mo?.observe(header, { attributes: true, attributeFilter: ['class'] })
    return () => (window.removeEventListener('scroll', onScroll), window.removeEventListener('resize', onScroll), mo?.disconnect())
  }, [])
  const go = (id) => {
    setActive(id)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  return (
    <>
      <nav ref={navRef} aria-label="Seções da página" className="rounded-2xl border border-line bg-body-2 p-2">
        <SectionRail active={active} onGo={go} />
      </nav>
      {stuck !== null && (
        <nav aria-label="Seções da página (fixo)" className="fixed inset-x-0 z-30 border-b border-line bg-body-2 px-4 py-2 shadow-[0_4px_12px_rgba(0,0,0,0.06)] transition-[top] duration-300 lg:hidden" style={{ top: stuck }}>
          <SectionRail active={active} onGo={go} />
        </nav>
      )}
    </>
  )
}

/**
 * Trilho de botões das seções. Quando há botões escondidos para o lado, mostra um degradê com seta na borda
 * clicável, em qualquer largura de tela; o botão ativo é trazido para a vista.
 */
function SectionRail({ active, onGo }) {
  const rail = useRef(null)
  const [more, setMore] = useState({ left: false, right: false })
  useEffect(() => {
    const r = rail.current
    if (!r) return
    const check = () => setMore({ left: r.scrollLeft > 2, right: r.scrollLeft + r.clientWidth < r.scrollWidth - 2 })
    check()
    r.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => (r.removeEventListener('scroll', check), window.removeEventListener('resize', check))
  }, [])
  useEffect(() => {
    const r = rail.current
    const b = r?.querySelector('[aria-current=true]')
    if (!r || !b) return
    const left = b.offsetLeft - r.offsetLeft
    if (left < r.scrollLeft || left + b.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollTo({ left: left - 16, behavior: 'smooth' })
  }, [active])
  const fade = (side) => (
    <span
      className={`pointer-events-none absolute inset-y-0 flex w-12 items-center ${side === 'right' ? 'right-0 justify-end bg-gradient-to-l' : 'left-0 justify-start bg-gradient-to-r'} from-body-2 via-body-2/80 to-transparent`}
    >
      <button
        type="button"
        aria-label={side === 'right' ? 'Mostrar próximas seções' : 'Mostrar seções anteriores'}
        className={`pointer-events-auto flex h-full w-8 items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${side === 'right' ? 'justify-end' : 'justify-start'}`}
        onClick={() => {
          const r = rail.current
          if (!r) return
          const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
          r.scrollBy({ left: (side === 'right' ? 1 : -1) * Math.max(1, r.clientWidth - 48), behavior })
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 fill-ink-2 ${side === 'left' ? 'rotate-180' : ''}`}>
          <path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" />
        </svg>
      </button>
    </span>
  )
  return (
    <div className="relative">
      <ul ref={rail} className="no-scrollbar flex gap-1 overflow-x-auto">
        {SECTIONS.map(([id, label]) => {
          const on = active === id
          return (
            <li key={id} className="shrink-0">
              <button
                type="button"
                onClick={() => onGo(id)}
                aria-current={on ? 'true' : undefined}
                className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold leading-5 transition ${
                  on ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-brand'
                }`}
              >
                {label}
              </button>
            </li>
          )
        })}
      </ul>
      {more.left && fade('left')}
      {more.right && fade('right')}
    </div>
  )
}

/** "Ver mais" rosa sublinhado (mesmo estilo dos outros blocos). */
const MoreButton = ({ open, onClick, controls }) => (
  <button
    type="button"
    onClick={onClick}
    aria-expanded={open}
    aria-controls={controls}
    className="self-start text-base font-semibold leading-6 text-brand underline underline-offset-2 hover:text-brand-700"
  >
    {open ? 'Ver menos' : 'Ver mais'}
  </button>
)

/** Caixa cinza com borda usada nos dois blocos novos (Figma: #f5f5f5, borda #d4d4d4, raio 16, padding 16). */
const InfoTile = ({ title, titleClass = 'text-ink', gap = 'gap-1', children }) => (
  <li className={`flex flex-col ${gap} rounded-2xl border border-line bg-body-2 p-4`}>
    <p className={`text-base font-semibold leading-6 ${titleClass}`}>{title}</p>
    <p className="text-sm leading-5 text-ink-2">{children}</p>
  </li>
)

/** "Entenda os setores" (Figma 10379:64403): glossário em grade de 2 colunas. */
function SectorsGuide() {
  const [more, setMore] = useState(false)
  const terms = more ? EVENT.sectorTerms : EVENT.sectorTerms.slice(0, 6)
  return (
    <Card className="md:!p-8">
      <Eyebrow>Setores do evento</Eyebrow>
      <CardTitle className="mt-2">Entenda os setores</CardTitle>
      <p className="mt-6 text-sm leading-5 text-ink-2">Saiba o que cada nome costuma indicar antes de escolher.</p>
      <ul id="setores-termos" className="mt-4 grid gap-4 sm:grid-cols-2">
        {terms.map(([t, d]) => (
          <InfoTile key={t} title={t}>
            {d}
          </InfoTile>
        ))}
      </ul>
      <p className="mt-6 text-sm leading-5 text-ink-2">Os setores e serviços variam por evento. Consulte o mapa e as condições para confirmar as opções disponíveis.</p>
      <div className="mt-6 flex">
        <MoreButton open={more} onClick={() => setMore(!more)} controls="setores-termos" />
      </div>
    </Card>
  )
}

/** "Preços e tipos de ingresso" (Figma 10145:90808): Ingresso x Combo e o menor valor de cada setor. */
function PricesCard() {
  const [more, setMore] = useState(false)
  const [sectorInfo, setSectorInfo] = useState(null)
  const rows = EVENT.sectorCompare
    .map((id) => {
      const s = SECTORS.find((x) => x.id === id && !x.soldOut)
      if (!s) return null
      const price = minFare(s)
      return { sector: s, price, fee: price * SERVICE_FEE }
    })
    .filter(Boolean)
  const shown = more ? rows : rows.slice(0, 3)
  return (
    <Card className="md:!p-8">
      <CardTitle>Preços e tipos de ingresso</CardTitle>
      {/* Caixas "Ingresso" e "Combo" ocultas (Figma 10145:90808): no teste pareciam botões e confundiram mais do que explicaram.
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        <InfoTile title="Ingresso" titleClass="text-brand" gap="gap-2">
          Um ingresso por pessoa. Escolha a quantidade e os assentos, quando houver.
        </InfoTile>
        <InfoTile title="Combo" titleClass="text-combo" gap="gap-2">
          Pacote com quantidade e tipos de ingresso definidos. Assentos no setor do combo.
        </InfoTile>
      </ul>
      <hr className="mt-6 border-line" /> */}
      {/* Espaços do Figma: 24 após o título, 8 entre subtítulo e texto, 16 entre os itens da tabela, 32 antes do Ver mais */}
      {/* Ocultos a pedido (para voltar, descomente):
      <h3 className="mt-6 text-xl font-bold leading-6 text-ink">Compare os setores</h3>
      <p className="mt-2 text-sm leading-5 text-ink-2">Menor valor por setor, conforme o tipo de ingresso e suas condições.</p> */}
      {/* Figma 10596:46607: tabela com borda; cabeçalho cinza, linhas alternando branco e #fafbfb, divisória no topo de cada linha */}
      {/* Sem o título "Setores" no Ver mais: a tabela já tem a coluna "Setor" */}
      <div id="precos-setores" className="mt-6 overflow-hidden rounded-2xl border border-line bg-white" role="table" aria-label="Menor valor por setor">
        <div role="row" className="hidden gap-4 bg-body-2 p-4 text-base font-semibold leading-6 text-ink sm:grid sm:grid-cols-[minmax(0,300fr)_minmax(0,332fr)]">
          <span role="columnheader">Setor</span>
          <span role="columnheader">Valor</span>
        </div>
        {shown.map((r, i) => (
          <div
            key={r.sector.id}
            role="row"
            className={`grid gap-3 border-line p-4 sm:grid-cols-[minmax(0,300fr)_minmax(0,332fr)] sm:gap-4 sm:border-t ${i ? 'border-t' : ''} ${i % 2 ? 'bg-body' : 'bg-white'}`}
          >
            <div role="cell" className="flex items-start">
              <p className="text-base font-semibold leading-6 text-ink">{r.sector.name}</p>
              <SectorInfoButton sector={r.sector} onInfo={r.sector.info?.length ? () => setSectorInfo(r.sector) : undefined} />
            </div>
            <div role="cell" className="flex flex-col gap-1">
              <p className="text-xs leading-4 text-ink-2">A partir de</p>
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="whitespace-nowrap text-lg font-bold leading-[22px] text-brand">{brl(r.price)}</span>
                <span className="whitespace-nowrap text-sm leading-5 text-ink-2">+ taxa {brl(r.fee)}</span>
              </p>
              <p className="text-sm font-semibold leading-5 text-ink">Total {brl(r.price + r.fee)}</p>
            </div>
          </div>
        ))}
      </div>
      <SectorInfoDialog sector={sectorInfo} onClose={() => setSectorInfo(null)} />
      <p className="mt-4 text-xs leading-4 text-ink-2">
        Valores sujeitos à disponibilidade. Setores e tipos de ingresso podem esgotar até a seleção.
      </p>
      {/* "Ver mais": tipos de ingresso e condições (Figma 10596:46607, Estado=Expandido) */}
      {more && (
        <div id="precos-tipos" className="mt-8 flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h3 className="text-xl font-bold leading-6 text-ink">Inteira</h3>
            <p className="text-base leading-6 text-ink-2">Disponível para qualquer pessoa. Não exige comprovação de benefício.</p>
          </div>
          <div className="flex flex-col gap-4">
            <h3 className="text-xl font-bold leading-6 text-ink">Meia-entrada</h3>
            <p className="text-base leading-6 text-ink-2">50% sobre o valor do ingresso, mediante comprovação do benefício. Confira os critérios:</p>
            <ul className="flex flex-col gap-4 pl-4">
              {[
                ['Estudantes', 'Carteira de Identificação Estudantil (CIE) válida + documento com foto.'],
                ['Pessoas com 60 anos ou mais', 'Documento oficial com foto que comprove a idade.'],
                [
                  'Pessoas com deficiência e acompanhante necessário',
                  'Documento com foto + comprovante aceito (ex.: cartão BPC ou documento do INSS). Acompanhante: declaração de necessidade.',
                ],
                ['Jovens de baixa renda · 15 a 29 anos', 'ID Jovem válida + documento com foto. Renda familiar de até 2 salários mínimos e CadÚnico atualizado.'],
              ].map(([who, doc]) => (
                <li key={who} className="flex flex-col gap-2">
                  <p className="text-base font-semibold leading-6 text-ink">{who}</p>
                  <p className="text-sm leading-5 text-ink-2">{doc}</p>
                </li>
              ))}
            </ul>
            <p className="text-sm leading-5 text-ink-2">Apresente a documentação na compra e na entrada. Outros públicos e comprovantes seguem as condições específicas do evento.</p>
            <div className="flex flex-col gap-2">
              <p className="text-base font-semibold leading-6 text-ink-2">Setores com benefícios ou serviços inclusos</p>
              <p className="text-sm leading-5 text-ink-2">
                Os tipos de ingresso disponíveis variam por setor. O desconto incide sobre o ingresso; benefícios e serviços adicionais podem ter cobrança própria. Confira as
                opções e a composição do preço ao comprar.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-xl font-bold leading-6 text-ink">Outros descontos</h3>
            <ul className="text-base leading-6 text-ink-2">
              <li>• Cartões parceiros e promoções têm critérios próprios.</li>
              <li>• Os descontos não são cumulativos.</li>
            </ul>
          </div>
        </div>
      )}
      <div className="mt-8 flex">
        <MoreButton open={more} onClick={() => setMore(!more)} controls="precos-setores" />
      </div>
    </Card>
  )
}

/** Card de texto por assunto (Figma "Pontos de venda"). */
function TopicsCard({ eyebrow, title, items }) {
  return (
    <Card>
      <Eyebrow>{eyebrow}</Eyebrow>
      <CardTitle className="mt-2">{title}</CardTitle>
      <div className="mt-6 flex flex-col gap-4">
        {items.map(([label, lines, more]) => (
          <div key={label} className="flex flex-col gap-2">
            {/* Figma 10281:52145: título do assunto em preto (antes roxo) */}
            <h3 className="text-lg font-medium leading-none text-ink">{label}</h3>
            <TopicText lines={lines} more={more} />
          </div>
        ))}
      </div>
    </Card>
  )
}

/** Texto do assunto; com `more`, mostra "Ver mais" (rosa, sublinhado) e abre o restante no lugar. */
// Só vale cortar o texto quando ele é longo: até este total de caracteres, mostra tudo sem "Ver mais".
const TOPIC_MORE_MIN = 220

function TopicText({ lines, more: hidden }) {
  const [open, setOpen] = useState(false)
  const short = hidden && [...lines, ...hidden].join(' ').length <= TOPIC_MORE_MIN
  if (short) lines = [...lines, ...hidden]
  const more = short ? null : hidden
  const all = open && more ? [...lines, ...more] : lines
  return (
    <div className="text-sm leading-5 text-ink-2">
      {all.map((l, i) => (
        <p key={l}>
          {l}
          {more && i === all.length - 1 && (
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              className="ml-2 text-base font-semibold leading-6 text-brand underline underline-offset-2 hover:text-brand-700"
            >
              {open ? 'Ver menos' : 'Ver mais'}
            </button>
          )}
        </p>
      ))}
    </div>
  )
}

function GalleryCard() {
  const [open, setOpen] = useState(-1)
  const imgs = EVENT.gallery
  return (
    // Celular (Figma 10210:52064): fundo claro, fotos empilhadas com 220px e "Galeria completa" com 128px
    <Card className="max-md:bg-body">
      <Eyebrow>Galeria & bastidores</Eyebrow>
      <CardTitle className="mt-1 md:mt-2">Veja o que espera por você</CardTitle>
      <div className="mt-4 grid grid-cols-1 gap-4 md:mt-6 md:grid-cols-3 md:gap-3">
        {imgs.slice(0, 2).map((src, i) => (
          <button key={src} type="button" onClick={() => setOpen(i)} aria-label={`Abrir foto ${i + 1}`} className="h-[220px] overflow-hidden rounded-xl md:aspect-square md:h-auto">
            <img src={src} alt="" loading="lazy" className="size-full object-cover transition hover:scale-105" />
          </button>
        ))}
        <button type="button" onClick={() => setOpen(0)} className="flex h-32 flex-col items-center justify-center gap-2 rounded-xl bg-night text-white hover:bg-night-card md:aspect-square md:h-auto">
          <Ico name="photos" className="size-6" />
          <span className="text-sm font-semibold">Galeria completa</span>
          <span className="font-ui text-xs text-white/70">{imgs.length} fotos</span>
        </button>
      </div>
      {open >= 0 && <Lightbox images={imgs} start={open} title={EVENT.title} onClose={() => setOpen(-1)} />}
    </Card>
  )
}

function VenueCard() {
  const v = EVENT.venue
  const q = `${v.name}, ${v.address}`
  return (
    <Card>
      <Eyebrow>Local do espetáculo</Eyebrow>
      <CardTitle className="mt-2">{v.name}</CardTitle>
      <p className="mt-4 font-ui text-sm leading-6 text-ink-2">
        <strong className="text-ink">Endereço:</strong>{' '}
        <a href={mapsSearch(q)} target="_blank" rel="noopener noreferrer" className="text-brand underline hover:no-underline">
          {v.address}
        </a>
      </p>
      <p className="mt-2 font-ui text-sm leading-6 text-ink-2">{v.tip}</p>
      <div className="relative mt-4 h-[240px] overflow-hidden rounded-2xl border border-line md:h-[300px]">
        <iframe title={`Mapa — ${v.name}`} src={mapsEmbed(q)} loading="lazy" className="size-full border-0" referrerPolicy="no-referrer-when-downgrade" />
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl bg-white px-3 py-2 shadow">
          <p className="flex items-center gap-1 text-xs font-semibold text-ink">
            <Ico name="pin" className="size-4 text-brand" /> {v.name}
          </p>
          <p className="font-ui text-[10px] text-ink-3">Show oficial, {EVENT.rangeLabel}</p>
        </div>
      </div>
    </Card>
  )
}

function Faq() {
  const [open, setOpen] = useState(-1)
  return (
    <Card>
      <Eyebrow>Informações importantes & benefícios</Eyebrow>
      <CardTitle className="mt-2">Tire suas dúvidas antes de comprar</CardTitle>
      {/* Mesmo item de FAQ das casas/locais (Figma 7903:97391) */}
      <div className="mt-6 flex flex-col gap-6">
        {EVENT.faq.map((f, i) => (
          <FaqItem key={f.q} item={f} open={open === i} onToggle={() => setOpen(open === i ? -1 : i)} />
        ))}
      </div>
    </Card>
  )
}

/** Card lateral "Compre agora" com o preço inicial (Figma 9150:191556). */
function BuyCard({ onBuy, onFees }) {
  const from = Math.min(...SECTORS.filter((s) => !s.soldOut).map((s) => minFare(s)))
  const fee = from * 0.15
  const total = from + fee
  const btnRef = useRef(null)
  const [floating, setFloating] = useState(false)
  useEffect(() => {
    const el = btnRef.current
    if (!el) return
    // Só quando o botão já passou para cima da tela (não antes de chegar nele)
    const onScroll = () => setFloating(el.getBoundingClientRect().bottom < 0)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <Card as="div">
      {/* Ocultos para reduzir a carga de informação (para voltar, descomente):
      <Eyebrow>Ingressos disponíveis</Eyebrow>
      <p className="mt-2 text-2xl font-semibold leading-none text-ink">Compre agora</p> */}
      {/* Sessão (Figma 9150:191560): ícone + período, sem fundo nem borda. Só informativo, não é clicável. */}
      <p className="flex items-center gap-3 text-sm font-semibold leading-5 text-brand">
        <Ico name="calendar" className="size-6 text-ink" />
        {EVENT.rangeLabel}
      </p>
      <div className="mt-6 border-t border-line pt-6">
        <p className="text-sm leading-5 text-ink-2">Ingressos a partir de</p>
        <p className="text-2xl font-bold text-ink">{brl(from)}</p>
        <p className="text-sm leading-5 text-ink-3">+ taxa de serviço {brl(fee)}</p>
        {/* Pedido de 10/12: a parcela ganha destaque (com juros vende melhor) */}
        <p className="mt-4 inline-flex rounded-lg bg-brand-0 px-3 py-1.5 text-lg font-bold leading-6 text-brand">ou 3x de {brl((total * 1.03) / 3)}</p>
        <p className="mt-1.5 text-xs leading-4 text-ink-3">
          No cartão, com juros (total {brl(total * 1.03)}). À vista: {brl(total)}
        </p>
        <button type="button" onClick={onFees} className="mt-3 flex items-center gap-1.5 font-ui text-xs font-semibold text-brand underline hover:no-underline">
          <Ico name="info" className="size-4" /> Entenda as taxas
        </button>
      </div>
      <button ref={btnRef} type="button" onClick={onBuy} className="mt-5 w-full rounded-full bg-brand py-[14px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
        Escolher ingressos
      </button>
      {/* Celular/tablet: quando o botão de escolher ingressos sai da tela (rolando para baixo), aparece a barra fixa no rodapé */}
      {floating && (
        // Só o botão, na largura toda, sobre uma faixa branca
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] lg:hidden">
          <button type="button" onClick={onBuy} className="w-full rounded-full bg-brand py-[14px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
            Escolher ingressos
          </button>
        </div>
      )}
    </Card>
  )
}

/* ---------------- Diálogos ---------------- */
/** "Tempo esgotado!" (Figma 9376:110185). Fechar ou tentar novamente libera a seleção. */
function ExpiredDialog({ open, onRestart }) {
  return (
    <Dialog open={open} onClose={onRestart} labelledBy="expired-title" className="max-w-[390px] !rounded-lg !px-6 !pb-10 !pt-6">
      <div className="flex justify-end">
        <button type="button" onClick={onRestart} aria-label="Fechar" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-body-2">
          <Ico name="close" className="size-6" />
        </button>
      </div>
      <div className="mt-2 flex flex-col items-center gap-8 text-center">
        <Ico name="alarmOff" className="size-16 text-ink" />
        <div>
          <h2 id="expired-title" className="font-ui text-2xl font-bold leading-tight text-ink">
            Tempo esgotado!
          </h2>
          <p className="mt-2 font-ui text-sm leading-5 text-ink-2">Infelizmente seu tempo se esgotou, por favor atualize a página e tente novamente.</p>
        </div>
        <button type="button" onClick={onRestart} className="w-full rounded-full bg-brand py-[10px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
          Tentar novamente
        </button>
      </div>
    </Dialog>
  )
}

/** "Seu tempo está acabando" (Figma 9945:124592): a reserva ganha +5 minutos. */
function ExtraTimeDialog({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="extra-title" className="max-w-[390px] !rounded-lg !px-6 !pb-10 !pt-6">
      <div className="flex justify-end">
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-body-2">
          <Ico name="close" className="size-6" />
        </button>
      </div>
      <div className="mt-2 flex flex-col items-center gap-8 text-center">
        <Ico name="alarmAdd" className="size-16 text-ink" />
        <div>
          <h2 id="extra-title" className="text-2xl font-bold leading-tight text-ink">
            Seu tempo está acabando
          </h2>
          <p className="mt-2 font-ui text-sm leading-5 text-ink-2" role="status">
            Você ganhou mais <strong className="text-ink">5 minutos</strong> para finalizar
            <br />
            seu pedido.
          </p>
        </div>
        <button type="button" onClick={onClose} className="w-full rounded-full bg-brand py-[10px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
          Entendi
        </button>
      </div>
    </Dialog>
  )
}

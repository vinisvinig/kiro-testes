// Seguro e Clube Planeta têm telas próprias. Entrega, pagamento e resumo ficam juntos.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EVENT, maskCpf, sessionTitle } from './eventData.js'
import {
  DELIVERY,
  CARD_PROCESSING_FEE,
  INSTALLMENTS,
  PIX_SECONDS,
  UHUU_COINS,
  cardErrors,
  deriveCheckout,
  formatCard,
  formatExpiry,
  newOrderNumber,
  onlyDigits,
} from './checkout.js'
import { MobileSummaryBar, ReserveTimer, TicketList, mmss } from './OrderSummary.jsx'
import { Coupons } from './Coupons.jsx'
import { Card, Dialog, Eyebrow, Ico, brl, useScrollTopOnMount } from './parts.jsx'

const SUMMARY_ID = 'resumo-checkout'
const scrollToId = (id) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

export default function Checkout({ order, checkout: c, dispatch, orderDispatch, remaining, user, screen, onNavigate, onPaid }) {
  const t = useMemo(() => deriveCheckout(c, order), [c, order])
  // Voltar/avançar pelo navegador e remover o último ingresso vinculado não podem pular uma escolha pendente.
  const step = c.insurance === null ? 'seguro'
    : screen === 'pagamento' && (c.club === null || t.clubPending) ? 'clube'
    : screen
  useEffect(() => {
    if (step !== screen) onNavigate(step, { replace: true })
  }, [step, screen, onNavigate])
  useScrollTopOnMount(step)
  if (step !== 'pagamento') {
    return <ServicePage order={order} key={step} step={step} c={c} t={t} dispatch={dispatch} remaining={remaining} onNavigate={onNavigate} />
  }
  return (
    <PaymentPage order={order} c={c} t={t} dispatch={dispatch} orderDispatch={orderDispatch}
      remaining={remaining} user={user} onBack={() => onNavigate('clube')} onPaid={onPaid} />
  )
}

function PaymentPage({ order, c, t, dispatch, orderDispatch, remaining, user, onBack, onPaid }) {
  // Se a cortesia voltar a valer (ex.: reativada na seleção), os cupons saem: os dois não se somam
  useEffect(() => {
    if (order.courtesy && c.coupons.length) c.coupons.forEach((code) => dispatch({ type: 'removeCoupon', code }))
  }, [order.courtesy, c.coupons, dispatch])
  const [pix, setPix] = useState(null) // null | 'generating' | { code, deadline }
  const [status, setStatus] = useState(null) // null | 'processing' | 'failed' | 'declined'
  const [declinedOrder, setDeclinedOrder] = useState(null) // nº do pedido recusado
  const [declinedScreen, setDeclinedScreen] = useState(false) // página "Pagamento recusado"
  // Dados do cartão ficam aqui para o "Comprar" da barra do celular saber se está tudo preenchido.
  const [card, setCard] = useState({ number: '', name: '', expiry: '', cvv: '' })
  const [cardTouched, setCardTouched] = useState({})
  // Tocou no "Escolha como pagar" ainda bloqueado: a entrega ganha contorno amarelo (alerta) e o texto do pagamento também
  const [warnDelivery, setWarnDelivery] = useState(false)
  const lockedPayment = () => {
    setWarnDelivery(true)
    scrollToId('etapa-entrega')
  }
  // Mesmo alerta amarelo para o pagamento: tocou em "Pagar" no Resumo sem escolher Pix/cartão (ou com o cartão incompleto)
  const [warnPayment, setWarnPayment] = useState(false)
  const cardValid = Object.keys(cardErrors(card)).length === 0
  // Celular: "Confirmar" no pagamento leva até o Resumo (no fim da página), onde ficam os termos e o botão final
  const [confirmed, setConfirmed] = useState(false)
  useEffect(() => setConfirmed(false), [c.method, c.installments, card])
  const confirm = (e) => {
    if (c.method === 'cartao' && !cardValid) return setCardTouched({ number: true, name: true, expiry: true, cvv: true })
    // A etapa só minimiza, sem rolar sozinha (pedido do teste: rolagem automática deixava as pessoas perdidas)
    setConfirmed(true)
  }
  const ready = c.step === 'pagamento' && (c.method === 'pix' || (c.method === 'cartao' && cardValid))
  useEffect(() => setWarnDelivery(false), [c.step, c.deliveryDone])
  useEffect(() => setWarnPayment(false), [c.method, cardValid])

  /** "Pagar" no fim do Resumo (celular): se falta algo, sinaliza em amarelo a etapa pendente e rola até ela. */
  const payFromSummary = () => {
    if (!c.deliveryDone) return lockedPayment()
    if (c.method === 'cartao') setCardTouched({ number: true, name: true, expiry: true, cvv: true })
    setConfirmed(false)
    setWarnPayment(true)
    scrollToId('etapa-pagamento')
  }
  // Mensagem amarela abaixo do botão, enquanto a pendência sinalizada não for resolvida
  const summaryWarn = warnDelivery
    ? 'Selecione uma modalidade de entrega para continuar.'
    : warnPayment
      ? c.method === 'cartao'
        ? 'Preencha os dados do cartão para continuar.'
        : 'Selecione uma forma de pagamento para continuar.'
      : null

  const finish = (method) =>
    onPaid({
      number: newOrderNumber(),
      email: user?.email,
      method,
      total: t.payTotal,
      insurance: !!c.insurance,
      club: t.clubCount > 0 ? { count: t.clubCount, total: t.clubValue } : null,
      delivery: c.delivery,
      pickup: c.delivery === 'bilheteria' ? (EVENT.pickup || []).find((p) => p.id === c.pickup) : null,
      tickets: order.count,
    })

  const pay = (method, card) => {
    setStatus('processing')
    setTimeout(() => {
      // Teste com usuários: o cartão 7777 7777 7777 7777 simula pagamento recusado (qualquer validade, CVV e nome).
      if (method === 'cartao' && isDeclinedCard(card)) {
        setDeclinedOrder(newOrderNumber())
        return setStatus('declined')
      }
      setStatus(null)
      finish(method)
    }, 2200)
  }

  // Recusado: volta para a etapa de pagamento com os dados do cartão limpos para escolher outra forma.
  const changeMethod = () => {
    setStatus(null)
    setDeclinedScreen(false)
    setCard({ number: '', name: '', expiry: '', cvv: '' })
    setCardTouched({})
    dispatch({ type: 'method', method: null })
    setTimeout(() => scrollToId('etapa-pagamento'), 50)
  }
  const showReasons = () => {
    setStatus(null)
    setDeclinedScreen(true)
  }

  const genPix = () => {
    setPix('generating') // a tela do Pix rola para o topo ao abrir (useScrollTopOnMount)
    setTimeout(() => setPix({ code: pixCode(t.total), deadline: Date.now() + PIX_SECONDS * 1000 }), 1400)
  }

  if (declinedScreen) return <DeclinedScreen number={declinedOrder} onChange={changeMethod} />

  if (pix) {
    return (
      <PixScreen
        pix={pix}
        t={t}
        order={order}
        remaining={remaining}
        onBack={() => setPix(null)}
        onPaid={() => pay('pix')}
        onExpired={() => setStatus('failed')}
        status={status}
        onRetry={() => (setStatus(null), genPix())}
      />
    )
  }

  return (
    <div className="page-x pb-12 pt-6 md:pt-8 lg:pb-16">
      <div className="evento-box">
        <BackButton onClick={onBack}>Voltar ao Clube Planeta</BackButton>
        <h1 className="sr-only">Finalizar compra</h1>

        <div className="mt-4 evento-grid">
          <div className="flex min-w-0 flex-col gap-6">
            {/* Desktop: evento, ingressos e resumo ficam mesclados num card só na coluna da direita (Figma 10635:226072) */}
            {/* Celular/tablet: o tempo da reserva fica no topo, fora do card do pedido (que desceu para antes do pagamento) */}
            <ReserveTimer remaining={remaining} className="lg:hidden" />
            <DeliveryStep c={c} dispatch={dispatch} warn={warnDelivery} />
            <PaymentStep
              c={c}
              t={t}
              dispatch={dispatch}
              onPix={genPix}
              card={{ value: card, set: setCard, touched: cardTouched, setTouched: setCardTouched }}
              onCard={() => pay('cartao', card)}
              onLocked={lockedPayment}
              warn={warnDelivery || warnPayment}
              onConfirm={confirm}
              confirmed={confirmed}
              onEdit={() => setConfirmed(false)}
            />
            {/* Celular/tablet: Resumo no fim da página, com o cupom dentro e, depois do "Confirmar", os termos e o botão final */}
            <div className="lg:hidden">
              <MobileOrderCard
                t={t}
                order={order}
                orderDispatch={orderDispatch}
                coupon={<Coupons c={c} t={t} order={order} dispatch={dispatch} embedded confirmRemoval />}
                footer={
                  // Botão de pagar sempre no fim do Resumo. Pronto (entrega + Pix ou cartão válido): termos e ação final.
                  // Faltando algo: o toque destaca em amarelo a etapa pendente (entrega ou pagamento), como no bloco bloqueado.
                  ready ? (
                    <div>
                      <PurchaseTerms action={c.method === 'pix' ? 'Gerar Pix' : 'Finalizar compra'} />
                      <PrimaryButton className="mt-4 w-full" onClick={() => (c.method === 'pix' ? genPix() : pay('cartao', card))}>
                        {c.method === 'pix' ? 'Gerar Pix' : 'Finalizar compra'}
                      </PrimaryButton>
                    </div>
                  ) : (
                    <div>
                      <PrimaryButton className="w-full" onClick={payFromSummary}>
                        Pagar
                      </PrimaryButton>
                      {summaryWarn && (
                        <p role="alert" className="mt-3 flex items-start gap-2 font-ui text-xs font-semibold leading-4 text-alert">
                          <Ico name="error" className="size-4 shrink-0" /> {summaryWarn}
                        </p>
                      )}
                    </div>
                  )
                }
              />
            </div>
          </div>

          {/* No desktop, o resumo fica no início da coluna e rola junto com a página. */}
          <aside className="hidden min-w-0 self-start lg:block">
            <MobileOrderCard
              id={SUMMARY_ID}
              t={t}
              order={order}
              remaining={remaining}
              orderDispatch={orderDispatch}
              coupon={<Coupons c={c} t={t} order={order} dispatch={dispatch} embedded confirmRemoval />}
            />
          </aside>
        </div>
      </div>

      {/* Barra fixa "Total à vista + Comprar" removida: a compra termina no Resumo, depois do Confirmar */}
      <ProcessingDialog open={status === 'processing'} />
      <FailedDialog open={status === 'failed'} onClose={() => setStatus(null)} />
      <DeclinedDialog open={status === 'declined'} onClose={() => setStatus(null)} onChange={changeMethod} onReasons={showReasons} />
    </div>
  )
}

const DECLINED_CARD = '7777777777777777'
const isDeclinedCard = (card) => onlyDigits(card?.number || '') === DECLINED_CARD

/** Voltar (Figma 9807:160204): quadrado rosa com seta + texto 24px. */
function BackButton({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="group flex items-center gap-4 text-left">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white transition group-hover:brightness-110">
        <svg viewBox="0 0 24 24" aria-hidden className="size-4 translate-x-[2px] fill-current">
          <path d="M11.67 3.87 9.9 2.1 0 12l9.9 9.9 1.77-1.77L3.54 12z" />
        </svg>
      </span>
      <span className="text-xl font-bold leading-none text-ink md:text-2xl">{children}</span>
    </button>
  )
}

const pixCode = (total) =>
  `00020126580014BR.GOV.BCB.PIX0136uhuu-${Date.now().toString(36)}520400005303986540${total.toFixed(2).length}${total.toFixed(2)}5802BR5909UHUU.COM6012PORTO ALEGRE62070503***6304`

/* ------------------------------------------------------------------ */
/* Blocos de etapa: aberta, concluída, bloqueada                       */
/* ------------------------------------------------------------------ */
/**
 * Etapa que minimiza ou abre com animação (≈320ms), em vez de trocar de altura de uma vez.
 * Ao minimizar uma etapa cujo topo já saiu da tela (ex.: cartão preenchido), a página acompanha a animação
 * para o bloco minimizado terminar onde a etapa terminava; assim o Resumo não "sobe" para o lugar do botão.
 */
function useStepMotion(state) {
  const ref = useRef(null)
  const last = useRef(null) // { h, top, bottom } em coordenadas da página, medidos no último render
  const busy = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current
    const prev = last.current
    if (!el || !prev || busy.current) return
    const to = el.getBoundingClientRect().height
    const from = prev.h
    if (Math.abs(from - to) < 4 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const root = document.documentElement
    const topVp = prev.top - window.scrollY
    const keepBottom = to < from && topVp < 80 // minimizando com o topo fora da tela (ou sob o cabeçalho)
    const anchor = Math.min(prev.bottom - window.scrollY, window.innerHeight - 16)
    busy.current = true
    root.style.overflowAnchor = 'none' // o navegador não "compensa" a rolagem por conta própria
    el.style.overflow = 'hidden'
    el.style.height = `${from}px`
    const t0 = performance.now()
    const D = 320
    let raf
    const done = () => {
      el.style.height = ''
      el.style.overflow = ''
      root.style.overflowAnchor = ''
      busy.current = false
    }
    const step = (now) => {
      const k = Math.min(1, (now - t0) / D)
      const e = 1 - Math.pow(1 - k, 3)
      el.style.height = `${from + (to - from) * e}px`
      if (keepBottom) window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().bottom - anchor, behavior: 'instant' })
      if (k < 1) raf = requestAnimationFrame(step)
      else done()
    }
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      done()
    }
  }, [state])
  // Guarda a medida atual a cada render (menos durante a animação), para a próxima troca de estado saber de onde partir
  useLayoutEffect(() => {
    if (busy.current || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    last.current = { h: r.height, top: r.top + window.scrollY, bottom: r.bottom + window.scrollY }
  })
  return ref
}

function StepShell({ id, state, icon, title, subtitle, summary, onEdit, declined = false, alert = false, warn = false, onLocked, lockedText = 'Disponível após a etapa anterior', children }) {
  const motion = useStepMotion(state)
  if (state === 'locked') {
    // Com onLocked, tocar no bloco bloqueado leva até a etapa que falta (ex.: pagamento → entrega)
    const go = onLocked
      ? {
          role: 'button',
          tabIndex: 0,
          onClick: onLocked,
          onKeyDown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onLocked()),
        }
      : {}
    return (
      <section ref={motion} id={`etapa-${id}`} aria-disabled="true" {...go} className={`scroll-mt-24 rounded-3xl border border-line bg-white p-6 opacity-80 ${onLocked ? 'cursor-pointer' : ''}`}>
        <div className="flex items-center gap-4">
          <span className="flex size-8 items-center justify-center rounded-full bg-body-3 text-ink-2">
            <Ico name={icon} className="size-4" />
          </span>
          <div>
            <h2 className="text-xl font-bold leading-tight text-ink-2">{title}</h2>
            {/* Depois do toque no bloco bloqueado, o texto de apoio fica na cor de alerta do Design System */}
            <p className={`mt-1 font-ui text-xs ${warn ? 'font-semibold text-alert' : 'text-ink-3'}`}>{lockedText}</p>
          </div>
        </div>
      </section>
    )
  }
  if (state === 'done') {
    return (
      <section ref={motion} id={`etapa-${id}`} className="scroll-mt-24 rounded-3xl border border-line bg-white p-6">
        <div className="flex items-center gap-4">
          {/* Verde quando o adicional foi contratado; cinza (como etapa não preenchida) quando a pessoa continuou sem */}
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${declined ? 'bg-body-3 text-ink-2' : 'bg-[#22c55e] text-white'}`}>
            <Ico name={icon} className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-tight text-ink">{title}</h2>
            <p className="mt-1 font-ui text-xs text-ink-2">{summary}</p>
          </div>
          <button type="button" onClick={onEdit} className="rounded-full px-3 py-2 font-ui text-sm font-semibold text-brand hover:bg-brand-0" aria-label={`Editar ${title}`}>
            Editar
          </button>
        </div>
      </section>
    )
  }
  return (
    <section
      ref={motion}
      id={`etapa-${id}`}
      aria-labelledby={`etapa-${id}-t`}
      className={`scroll-mt-24 rounded-3xl border bg-white p-6 transition-colors ${alert ? 'border-danger ring-1 ring-danger' : warn ? 'border-alert ring-1 ring-alert' : 'border-line'}`}
    >
      {alert && (
        <p role="alert" className="mb-4 flex items-center gap-2 rounded-xl bg-[#fef2f2] px-3 py-2 font-ui text-xs font-semibold text-danger">
          <Ico name="error" className="size-4" /> {id === 'pagamento' ? 'Escolha a forma de pagamento e preencha os dados para comprar.' : 'Responda esta etapa para continuar.'}
        </p>
      )}
      {/* Ícone centralizado com o título (e o subtítulo, quando houver), também quando o título quebra em 2 linhas */}
      <div className="flex items-center gap-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-white">
          <Ico name={icon} className="size-4" />
        </span>
        <div>
          <h2 id={`etapa-${id}-t`} className="text-xl font-bold leading-tight text-ink md:text-2xl">
            {title}
          </h2>
          {subtitle && <p className="mt-1 font-ui text-xs text-ink-2">{subtitle}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

const stateOf = (c, step, answered) => (c.step === step ? 'open' : answered ? 'done' : 'locked')

const PrimaryButton = ({ className = '', ...rest }) => (
  <button
    type="button"
    className={`rounded-full bg-brand px-10 py-[13px] font-ui text-[15px] font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-brand/30 max-sm:w-full ${className}`}
    {...rest}
  />
)

/* ---------------- Aceite de termos ---------------- */
const INSURANCE_TERMS =
  'https://s3.us-east-1.amazonaws.com/portal.uhuu.com.br/ingresso-seguro/UHUU+Ingresso+Protegido-+Condi%C3%A7%C3%B5es+Contratuais+VF.pdf'
const INSURANCE_PRIVACY =
  'https://s3.us-east-1.amazonaws.com/portal.uhuu.com.br/ingresso-seguro/Privacidade+de+dados+e+Demais+Disposi%C3%A7%C3%B5es+do+Seguro_VF.pdf'
// Links do Figma 9569:41706
const UHUU_TERMS = 'https://uhuu.com/termos'
const UHUU_PRIVACY = 'https://uhuu.com/privacidade'
const UHUU_CANCEL = 'https://uhuu.com/cancelamento'

const TermLink = ({ href, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="text-brand underline hover:no-underline">
    {children}
  </a>
)

/** Aceite dos termos da compra, acima do botão final (Figma 9569:41706). */
const PurchaseTerms = ({ action }) => (
  <p className="mt-4 rounded-lg border border-line bg-white px-3 py-2.5 text-base leading-6 text-ink">
    Ao clicar em “{action}”, você concorda com os <TermLink href={UHUU_TERMS}>Termos de Uso</TermLink> e a{' '}
    <TermLink href={UHUU_CANCEL}>Política de Cancelamento</TermLink>.
    <span className="mt-1 block">
      Para entender como seus dados pessoais são tratados, consulte nossa <TermLink href={UHUU_PRIVACY}>Política de Privacidade</TermLink>.
    </span>
  </p>
)

/* ---------------- Serviços adicionais ---------------- */
function ServicePage({ order, step, c, t, remaining, dispatch, onNavigate }) {
  const [summaryOpen, setSummaryOpen] = useState(false)
  const insurance = step === 'seguro'
  const choice = insurance ? c.insurance : c.club
  const [attempted, setAttempted] = useState(false)
  const invalid = choice === null || (!insurance && t.clubPending)
  const advance = () => {
    if (invalid) {
      setAttempted(true)
      scrollToId(choice === null ? 'opcoes-servico' : 'portadores')
      return
    }
    onNavigate(insurance ? 'clube' : 'pagamento')
  }

  return (
    <div className="page-x pb-32 pt-6 md:pt-8 lg:pb-16">
      <div className="evento-box max-lg:max-w-[640px]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <BackButton onClick={() => onNavigate(insurance ? 'ingressos' : 'seguro')}>
            {insurance ? 'Voltar à seleção de ingressos' : 'Voltar ao seguro'}
          </BackButton>
          <ReserveTimer remaining={remaining} className="w-full sm:w-auto lg:hidden" />
        </div>
        <div className="evento-grid items-start">
          <Card id={`etapa-${step}`} className="max-sm:!p-4 md:!p-8">
            <div className="mb-5 flex items-center gap-3">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${insurance ? 'bg-blue-50 text-blue-600' : 'bg-brand-0 text-brand'}`}>
                <Ico name={insurance ? 'shield' : 'tag'} className="size-5" />
              </span>
              <div>
                <Eyebrow>Serviços adicionais · {insurance ? 1 : 2} de 2</Eyebrow>
                <h1 className="mt-1 text-balance text-2xl font-bold leading-tight text-ink md:text-[28px]">
                  {insurance ? 'Imprevistos acontecem. Proteja seu ingresso.' : 'Clube Planeta'}
                </h1>
              </div>
            </div>
            {insurance ? (
              <InsuranceStep c={c} t={t} dispatch={dispatch} warn={attempted} />
            ) : (
              <ClubStep c={c} t={t} dispatch={dispatch} warn={attempted} />
            )}
            <div className="mt-5 hidden justify-end lg:flex">
              <PrimaryButton onClick={advance}>Continuar</PrimaryButton>
            </div>
          </Card>
          <aside className="hidden min-w-0 lg:block" aria-label="Resumo do pedido">
            <Card className="flex flex-col gap-4 lg:!p-4">
              <ReserveTimer remaining={remaining} />
              <h2 className="text-xl font-bold text-ink">Resumo do pedido</h2>
              <ServiceSummary order={order} t={t} />
            </Card>
          </aside>
        </div>
      </div>
      <MobileSummaryBar
        open={summaryOpen}
        setOpen={setSummaryOpen}
        count={order.count}
        total={t.payTotal}
        caption="total parcial"
        action={<PrimaryButton className="min-w-0 flex-1 !px-2" onClick={advance}>Continuar</PrimaryButton>}
      >
        <ServiceSummary order={order} t={t} />
        <PrimaryButton onClick={() => setSummaryOpen(false)}>Voltar ao {insurance ? 'seguro' : 'Clube Planeta'}</PrimaryButton>
      </MobileSummaryBar>
    </div>
  )
}

function ServiceSummary({ order, t }) {
  return (
    <>
      <TicketList lines={order.lines} coupons={t.byLine} />
      <SummaryRows t={t} order={order} />
      <div className="flex items-center justify-between border-t border-line pt-4 text-lg font-bold">
        Total parcial
        <span className="text-2xl text-brand" aria-live="polite">{brl(t.payTotal)}</span>
      </div>
    </>
  )
}

function ServiceChoice({ name, label, yes, no, price, value, onChange, warn }) {
  const blue = name === 'seguro'
  return (
    <fieldset id="opcoes-servico" className="min-w-0 scroll-mt-24 space-y-2">
      <legend className="sr-only">{label}</legend>
      {[true, false].map((option) => (
        <label
          key={String(option)}
          className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border px-3 py-3.5 max-[349px]:gap-1.5 max-[349px]:px-2 sm:gap-3 sm:px-4 ${
            value !== option ? 'border-line hover:border-ink-4'
              : blue ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600' : 'border-brand bg-[#fffbfd] ring-1 ring-brand'
          }`}
        >
          <input
            type="radio"
            name={name}
            value={option ? 'sim' : 'nao'}
            checked={value === option}
            onChange={() => onChange(option)}
            className={`mt-1 size-4 shrink-0 ${blue ? 'accent-blue-600' : 'accent-brand'}`}
          />
          <span className="min-w-0">
            <span className="block text-pretty text-base font-semibold leading-6 text-ink max-[349px]:text-sm sm:text-lg">{option ? yes : no}</span>
            {option && <span className={`mt-0.5 block font-ui text-sm font-semibold leading-5 ${blue ? 'text-blue-700' : 'text-brand-700'}`}>{price}</span>}
          </span>
        </label>
      ))}
      {warn && value === null && (
        <p role="alert" className="font-ui text-sm font-semibold text-danger">Escolha uma opção para continuar.</p>
      )}
    </fieldset>
  )
}

/** Item de benefício: check na cor do serviço; com `no`, X vermelho (o que não está incluído). */
function Perk({ color, no = false, children }) {
  return (
    <li className="flex items-start gap-2 text-sm leading-5 text-ink">
      <span
        className={`mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full text-white ${no ? 'bg-danger' : ''}`}
        style={no ? undefined : { backgroundColor: color }}
        aria-hidden="true"
      >
        <Ico name={no ? 'closeRound' : 'checkRound'} className="size-3" />
      </span>
      <span>
        <span className="sr-only">{no ? 'Não cobre: ' : 'Inclui: '}</span>
        {children}
      </span>
    </li>
  )
}

const INSURANCE_COVERS = ['Doença grave', 'Internação hospitalar', 'Morte acidental', 'Fratura óssea', 'Desemprego involuntário']

/* ---------------- Seguro ---------------- */
const BLUE = '#2563eb'
function InsuranceStep({ c, t, dispatch, warn }) {
  const [info, setInfo] = useState(false)
  const [open, setOpen] = useState(false)
  return (
    <>
      <ServiceChoice
        name="seguro"
        label="Seguro do ingresso"
        yes="Sim, quero proteger meus ingressos"
        no="Não, seguir sem proteção"
        price={`+ ${brl(t.insuranceValue)} no pedido`}
        value={c.insurance}
        onChange={(value) => dispatch({ type: 'insurance', value })}
        warn={warn}
      />
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="seguro-detalhes"
        className="mt-3 flex items-center gap-1 text-sm font-semibold leading-5 underline underline-offset-2"
        style={{ color: BLUE }}
      >
        {open ? 'Ocultar o que cobre' : 'Ver o que cobre e as condições'}
        <Ico name="expand" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id="seguro-detalhes" className="mt-3 flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 font-ui text-sm leading-5 text-ink-2">
          <p>Se uma doença, um acidente ou a perda do emprego impedir sua ida ao evento, o seguro pode reembolsar o ingresso e a taxa de serviço, conforme a apólice.</p>
          <div>
            <p className="text-xs font-semibold uppercase leading-4 tracking-wide text-ink-3">Exemplos de coberturas</p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {INSURANCE_COVERS.map((item) => (
                <Perk key={item} color={BLUE}>{item}</Perk>
              ))}
              <Perk color={BLUE}><TermLink href={INSURANCE_TERMS}>Ver outras coberturas na apólice</TermLink></Perk>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase leading-4 tracking-wide text-ink-3">O que não cobre</p>
            <ul className="mt-2">
              <Perk no>Simples desistência ou mudança de planos</Perk>
            </ul>
          </div>
          <p className="border-t border-line pt-3 text-xs leading-4 text-ink-3">
            A MetLife analisa o pedido de reembolso. Consulte as carências, os limites e as exclusões da apólice.{' '}
            <button type="button" onClick={() => setInfo(true)} className="font-semibold underline underline-offset-2 hover:no-underline" style={{ color: BLUE }}>
              Saiba mais
            </button>
          </p>
        </div>
      )}
      {/* Aceite dos termos sempre visível (pedido do PO) */}
      <p className="mt-4 font-ui text-xs leading-5 text-ink-2 sm:text-sm">
        Ao contratar o seguro, você concorda com os <TermLink href={INSURANCE_TERMS}>Termos e Condições</TermLink>.
        {' '}Consulte a <TermLink href={INSURANCE_PRIVACY}>Política de Privacidade do seguro</TermLink>.
      </p>
      <InfoDialog open={info} onClose={() => setInfo(false)} title="Sobre o seguro MetLife">
        <div className="flex flex-col gap-6 font-sans text-base leading-6">
          <p>
            O Ingresso Protegido pode reembolsar o valor do ingresso e da taxa de serviço em situações cobertas pelo seguro. A solicitação é realizada diretamente com a MetLife e depende de análise e aprovação.
          </p>
          <p>Pode cobrir doenças graves, internação hospitalar, morte acidental, fratura óssea e desemprego involuntário, conforme as condições da apólice.</p>
          <p>Não cobre simples desistência, conflito de agenda ou insatisfação com o evento. Aplicam-se carências, limites e exclusões.</p>
        </div>
      </InfoDialog>
    </>
  )
}

/* ---------------- Clube Planeta ---------------- */
function ClubStep({ c, t, dispatch, warn }) {
  const [info, setInfo] = useState(false)
  const [open, setOpen] = useState(true)
  return (
    <>
      <ServiceChoice
        name="clube"
        label="Adesão ao Clube Planeta"
        yes="Sim, quero entrar no Clube Planeta"
        no="Não, seguir sem o Clube Planeta"
        price={`+ ${brl(t.clubPricePerTicket)} por ingresso`}
        value={c.club}
        onChange={(value) => dispatch({ type: 'club', value })}
        warn={warn}
      />
      <div className="mt-3 rounded-2xl bg-[#fffbfd] px-4 py-3">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="clube-detalhes"
          className="flex items-center gap-1 text-base font-semibold text-brand-700 underline underline-offset-2">
          {open ? 'Ocultar benefícios' : 'Ver benefícios'}
          <Ico name="expand" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <div hidden={!open} id="clube-detalhes" className="mt-3 font-ui">
          <ul className="grid gap-2">
            <Perk color="#ee3680">Descontos exclusivos em ingressos parceiros</Perk>
            <Perk color="#ee3680">Prioridade na compra de eventos selecionados</Perk>
            <Perk color="#ee3680">Vantagens administradas pela Uhuu</Perk>
          </ul>
          <button type="button" onClick={() => setInfo(true)} className="mt-3 text-sm font-semibold text-brand-700 underline underline-offset-2">Saiba mais</button>
        </div>
      </div>
      <p className="mt-3 font-ui text-xs leading-5 text-ink-2 sm:text-sm">
        Cobrança única por ingresso escolhido. Consulte os <TermLink href={UHUU_TERMS}>Termos de Uso da Uhuu</TermLink>.
      </p>
      {c.club && (
        <div id="portadores" className="mt-5 flex scroll-mt-24 flex-col gap-3 border-t border-line pt-4 text-ink">
          <div>
            <h2 className="text-lg font-bold">Escolha os ingressos para o Clube Planeta</h2>
            <p className="mt-1 font-ui text-xs text-ink-2">Informe os dados de um portador para cada ingresso escolhido. Use dados fictícios neste teste.</p>
          </div>
          <p className="font-ui text-sm font-semibold" aria-live="polite">
            {t.clubCount} de {t.clubTickets.length} selecionados · {brl(t.clubValue)} no pedido
          </p>
          {warn && t.clubPending && <p role="alert" className="font-ui text-sm font-semibold text-danger">
            Selecione pelo menos um ingresso e salve os dados de todos os portadores escolhidos.
          </p>}
          {t.clubTickets.map(({ id, seat, fare, line }, index) => (
            <ClubTicket
              key={id}
              label={`Ingresso ${index + 1} · ${fare || line.sector.name}`}
              detail={[fare && line.sector.name, seat && `Assento ${seat}`, sessionTitle(line.session)].filter(Boolean).join(' · ')}
              selected={Object.hasOwn(c.clubHolders, id)}
              holder={c.clubHolders[id]}
              onSelect={(selected) => dispatch({ type: 'clubSelect', id, selected })}
              onSave={(holder) => dispatch({ type: 'clubSave', id, holder })}
            />
          ))}
        </div>
      )}
      <InfoDialog open={info} onClose={() => setInfo(false)} title="Sobre o Clube Planeta">
        <p>Benefícios e descontos exclusivos em eventos e ingressos participantes.</p>
        <p>Descontos em ingressos parceiros, prioridade na compra de eventos selecionados e vantagens administradas pela Uhuu.</p>
        <p>Cobrança única de {brl(t.clubPricePerTicket)} por ingresso escolhido no pedido.</p>
      </InfoDialog>
    </>
  )
}

function formatHolderPhone(value = '') {
  const digits = onlyDigits(value)
  const international = value.trimStart().startsWith('+')
  const brazilCode = digits.startsWith('55') && (international || digits.length === 12 || digits.length === 13)
  if ((international && !brazilCode) || digits.length > (brazilCode ? 13 : 11)) {
    return `${international ? '+' : ''}${digits}`
  }

  const local = brazilCode ? digits.slice(2) : digits
  const prefix = brazilCode ? '+55' : ''
  if (!local) return prefix

  const area = local.slice(0, 2)
  const number = local.slice(2)
  const split = number.length === 9 ? 5 : 4
  const subscriber = number.length > split ? `${number.slice(0, split)}-${number.slice(split)}` : number
  const formatted = subscriber ? `(${area}) ${subscriber}` : `(${area}`
  return prefix ? `${prefix} ${formatted}` : formatted
}

function formatHolderInput(input, format) {
  const { value, selectionStart } = input
  const formatted = format(value)
  if (formatted === value) return

  const digitsBeforeCaret = onlyDigits(value.slice(0, selectionStart)).length
  let caret = 0
  let digits = 0
  while (caret < formatted.length && digits < digitsBeforeCaret) {
    if (/\d/.test(formatted[caret])) digits += 1
    caret += 1
  }
  input.value = formatted
  if (selectionStart === value.length) caret = formatted.length
  input.setSelectionRange(caret, caret)
}

function ClubTicket({ label, detail, selected, holder, onSelect, onSave }) {
  const [editing, setEditing] = useState(false)
  const fields = [
    { key: 'name', label: 'Nome completo', type: 'text', placeholder: 'Digite o nome completo', pattern: '.*[^\\s].*' },
    { key: 'email', label: 'E-mail', type: 'email', placeholder: 'nome@exemplo.com' },
    {
      key: 'phone',
      label: 'Telefone',
      type: 'tel',
      placeholder: '(00) 00000-0000',
      format: formatHolderPhone,
      pattern: String.raw`(?:(?:\+55 )?\([0-9]{2}\) [0-9]{4,5}-[0-9]{4}|\+?[0-9]{10,13})`,
      title: 'Informe o telefone com DDD.',
    },
    { key: 'cpf', label: 'CPF', type: 'text', inputMode: 'numeric', placeholder: '000.000.000-00', format: maskCpf, pattern: '[0-9]{3}[.][0-9]{3}[.][0-9]{3}-[0-9]{2}' },
  ]
  const save = (event) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const saved = Object.fromEntries(fields.map(({ key }) => [key, data.get(key).trim()]))
    saved.phone = saved.phone.replace(/[^+0-9]/g, '')
    onSave(saved)
    setEditing(false)
  }
  return (
    <div className="rounded-xl border border-line bg-body p-3">
      <label className="flex cursor-pointer items-start gap-2">
        <input type="checkbox" checked={selected} onChange={(event) => {
          setEditing(false)
          onSelect(event.target.checked)
        }} className="mt-1 size-4 shrink-0 accent-brand" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{label}</span>
          <span className="block font-ui text-xs text-ink-2">{detail}</span>
        </span>
      </label>
      {selected && holder && !editing && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-ui text-xs">
          <span>Portador: {holder.name}</span>
          <button type="button" onClick={() => setEditing(true)} className="font-semibold text-brand-700 underline">Editar dados</button>
        </div>
      )}
      {selected && (!holder || editing) && (
        <form onSubmit={save} autoComplete="off" className="mt-3 grid gap-3 sm:grid-cols-2">
          {fields.map(({ key, label: fieldLabel, format, ...props }) => (
            <label key={key} className="flex min-w-0 flex-col gap-1 font-ui text-xs font-semibold">
              {fieldLabel}
              <input
                {...props}
                name={key}
                required
                defaultValue={format ? format(holder?.[key]) : holder?.[key]}
                onChange={format ? (event) => formatHolderInput(event.currentTarget, format) : undefined}
                className="w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2 font-ui text-sm font-normal text-ink placeholder:text-ink-3"
              />
            </label>
          ))}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button type="submit" className="rounded-full bg-brand px-4 py-2 font-ui text-sm font-semibold text-white">
              Salvar dados
            </button>
            {holder && <button type="button" onClick={() => setEditing(false)} className="font-ui text-sm font-semibold text-brand-700 underline">Cancelar</button>}
          </div>
        </form>
      )}
    </div>
  )
}

/* ---------------- 04 · Entrega ---------------- */
function DeliveryStep({ c, dispatch, alert, warn = false }) {
  const [adding, setAdding] = useState(false)
  const [duplicate, setDuplicate] = useState(false) // pop-up "Endereço já cadastrado"
  const chosen = DELIVERY.find((d) => d.id === c.delivery)
  const express = c.delivery === 'expressa'
  const addr = c.addresses.find((a) => a.id === c.address)
  // Retirada: igual à entrega expressa, a pessoa escolhe onde retirar (bilheteria do local ou ponto de retirada)
  const pickupMode = c.delivery === 'bilheteria'
  const points = EVENT.pickup || []
  const point = points.find((p) => p.id === c.pickup)

  const pick = (id) => dispatch({ type: 'delivery', id })

  return (
    <StepShell
      id="entrega"
      alert={alert}
      warn={warn}
      state={stateOf(c, 'entrega', c.deliveryDone)}
      icon="truck"
      title={c.step === 'entrega' ? (express ? 'Para onde enviamos?' : pickupMode ? 'Onde você vai retirar?' : 'Escolha a modalidade de entrega') : 'Entrega'}
      // Subtítulo só depois de escolher: mostra a modalidade escolhida (antes não havia nada a dizer)
      subtitle={c.step === 'entrega' && chosen ? chosen.name : undefined}
      summary={chosen ? `${chosen.name} · ${chosen.price ? brl(chosen.price) : 'Sem custo'}${express && addr ? ` · ${addr.street}` : ''}${pickupMode && point ? ` · ${point.name}` : ''}` : ''}
      onEdit={() => dispatch({ type: 'edit', step: 'entrega' })}
    >
      {/* Celular (1 coluna): o painel (local de retirada / endereço) fica logo abaixo do cartão escolhido.
          Desktop (2 colunas): os dois cartões lado a lado e o painel embaixo, ocupando a largura toda. */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="contents" role="radiogroup" aria-label="Modalidade de entrega">
          {DELIVERY.map((d) => {
            const on = c.delivery === d.id
            return (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pick(d.id)}
                className={`${d.id === 'expressa' ? 'order-1' : 'order-3'} flex flex-col items-start rounded-2xl border bg-white p-4 text-left transition sm:order-1 ${on ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-ink-4'}`}
              >
                <Ico name={d.icon} className={`size-6 ${on ? 'text-brand' : 'text-ink'}`} />
                <span className="mt-3 text-base font-semibold text-ink">{d.name}</span>
                <span className="mt-1 font-ui text-xs text-ink-3">{d.desc}</span>
                {/* Pedido de 10/12: menos foco no "grátis" da retirada (texto neutro, sem caixa alta nem rosa) */}
                {d.price ? (
                  <span className="mt-3 font-ui text-xs font-bold uppercase text-brand">{brl(d.price)}</span>
                ) : (
                  <span className="mt-3 font-ui text-xs text-ink-3">Sem custo de entrega</span>
                )}
              </button>
            )
          })}
        </div>
      {pickupMode && (
        <div className="order-4 sm:order-2 sm:col-span-2">
          <fieldset className="rounded-2xl border border-line bg-body-2 p-4">
            <legend className="sr-only">Local de retirada</legend>
            <p className="text-sm font-semibold text-ink" aria-hidden>
              Local de retirada
            </p>
            <p className="mt-1 font-ui text-xs text-ink-2">Leve um documento oficial com foto. A retirada é feita pelo titular da compra.</p>
            <div className="mt-4 flex flex-col gap-3">
              {points.map((p) => {
                const on = c.pickup === p.id
                return (
                  <label key={p.id} className={`flex cursor-pointer items-center gap-4 rounded-2xl border bg-white px-4 py-4 ${on ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-ink-4'}`}>
                    <input type="radio" name="retirada" checked={on} onChange={() => dispatch({ type: 'pickup', id: p.id })} className="size-4 shrink-0 accent-brand" />
                    <span className="min-w-0">
                      {p.main && <span className="block font-ui text-[11px] text-brand">Local do evento</span>}
                      <span className="block text-sm font-semibold text-ink">{p.name}</span>
                      <span className="mt-1 block font-ui text-xs text-ink-2">
                        {p.street} · {p.detail}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          <div className="mt-5 flex justify-end">
            <PrimaryButton disabled={!point} onClick={() => dispatch({ type: 'confirmDelivery' })}>
              Confirmar local de retirada
            </PrimaryButton>
          </div>
        </div>
      )}

      {express && (
        <div className="order-2 sm:order-2 sm:col-span-2">
          <fieldset className="rounded-2xl border border-line bg-body-2 p-4">
            <legend className="sr-only">Endereço de entrega</legend>
            <p className="text-sm font-semibold text-ink" aria-hidden>
              Endereço de entrega
            </p>
            <div className="mt-4 flex flex-col gap-3">
              {c.addresses.map((a) => {
                const on = c.address === a.id
                return (
                  <label key={a.id} className={`flex cursor-pointer items-center gap-4 rounded-2xl border bg-white px-4 py-4 ${on ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-ink-4'}`}>
                    <input type="radio" name="endereco" checked={on} onChange={() => dispatch({ type: 'address', id: a.id })} className="size-4 accent-brand" />
                    <span>
                      {a.main && <span className="block font-ui text-[11px] text-brand">Principal</span>}
                      <span className="block text-sm font-semibold text-ink">{a.street}</span>
                      <span className="mt-1 block font-ui text-xs text-ink-2">{a.detail}</span>
                    </span>
                  </label>
                )
              })}
            </div>
            {adding ? (
              <AddressForm
                onCancel={() => setAdding(false)}
                onSave={(address) => {
                  // Não permite cadastrar o mesmo endereço duas vezes (Figma 10080:39933); o formulário fica aberto para corrigir
                  if (c.addresses.some((a) => addressKey(a) === addressKey(address))) return setDuplicate(true)
                  dispatch({ type: 'addAddress', address })
                  setAdding(false)
                }}
              />
            ) : (
              <button type="button" onClick={() => setAdding(true)} className="mt-4 rounded-full border border-brand px-4 py-[10px] font-ui text-sm font-semibold text-brand hover:border-brand-700 hover:text-brand-700">
                Adicionar novo endereço
              </button>
            )}
          </fieldset>
          <div className="mt-5 flex justify-end">
            <PrimaryButton disabled={!addr || adding} onClick={() => dispatch({ type: 'confirmDelivery' })}>
              Confirmar endereço
            </PrimaryButton>
          </div>
          <DuplicateAddressDialog open={duplicate} onClose={() => setDuplicate(false)} />
        </div>
      )}
      </div>

    </StepShell>
  )
}

/** Chave para comparar endereços: rua e número, CEP e complemento, sem diferenciar maiúsculas, acentos e espaços. */
const norm = (t = '') => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
function addressKey(a) {
  const parts = a.detail.split(' · ')
  const i = parts.findIndex((x) => x.startsWith('CEP '))
  const cep = onlyDigits(parts[i] || '')
  const extra = i >= 0 ? parts.slice(i + 1).join(' ') : ''
  return `${norm(a.street)}|${cep}|${norm(extra)}`
}

/** "Endereço já cadastrado" (Figma 10080:39933) */
function DuplicateAddressDialog({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="dup-address-title" className="max-w-[344px] !rounded-lg !px-6 !pb-10 !pt-6">
      <div className="flex justify-end">
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-body-2">
          <Ico name="close" className="size-6" />
        </button>
      </div>
      <div className="mt-2 flex flex-col items-center gap-8 text-center">
        <Ico name="warning" className="size-16 text-ink" />
        <h2 id="dup-address-title" className="text-2xl font-bold leading-tight text-ink">
          Endereço já cadastrado
        </h2>
        <button type="button" onClick={onClose} className="w-full rounded-full bg-brand py-[10px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
          Entendi
        </button>
      </div>
    </Dialog>
  )
}

function AddressForm({ onSave, onCancel }) {
  const id = useId()
  const [f, setF] = useState({ cep: '', street: '', number: '', extra: '', district: '', city: '', uf: '' })
  const [errors, setErrors] = useState({})
  const [looking, setLooking] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: k === 'cep' ? onlyDigits(e.target.value).slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2') : e.target.value }))

  // Preenche o endereço pelo CEP (ViaCEP). Se falhar, o usuário digita manualmente.
  useEffect(() => {
    const cep = onlyDigits(f.cep)
    if (cep.length !== 8) return
    const ctrl = new AbortController()
    setLooking(true)
    fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => {
        if (d.erro) return setErrors((e) => ({ ...e, cep: 'CEP não encontrado. Preencha o endereço manualmente.' }))
        setErrors((e) => ({ ...e, cep: undefined }))
        setF((x) => ({ ...x, street: d.logradouro || x.street, district: d.bairro || x.district, city: d.localidade || x.city, uf: d.uf || x.uf }))
      })
      .catch(() => {})
      .finally(() => setLooking(false))
    return () => ctrl.abort()
  }, [f.cep])

  const save = () => {
    const e = {}
    if (onlyDigits(f.cep).length !== 8) e.cep = 'CEP inválido.'
    for (const k of ['street', 'number', 'district', 'city']) if (!f[k].trim()) e[k] = 'Obrigatório.'
    if (!/^[A-Za-z]{2}$/.test(f.uf)) e.uf = 'UF inválida.'
    setErrors(e)
    if (Object.keys(e).length) return
    onSave({
      street: `${f.street.trim()}, ${f.number.trim()}`,
      detail: `${f.district.trim()} · ${f.city.trim()}/${f.uf.toUpperCase()} · CEP ${f.cep}${f.extra.trim() ? ` · ${f.extra.trim()}` : ''}`,
    })
  }

  const field = (k, label, props = {}, cls = '') => (
    <div className={`flex flex-col gap-1.5 ${cls}`}>
      <label htmlFor={`${id}-${k}`} className="font-ui text-xs font-semibold text-ink">
        {label}
      </label>
      <input
        id={`${id}-${k}`}
        value={f[k]}
        onChange={set(k)}
        aria-invalid={!!errors[k]}
        className={`h-11 rounded-lg border bg-white px-3 font-ui text-sm text-ink outline-none focus:border-brand ${errors[k] ? 'border-danger' : 'border-line'}`}
        {...props}
      />
      {errors[k] && <span className="font-ui text-[11px] text-danger">{errors[k]}</span>}
    </div>
  )

  return (
    <div className="mt-4 rounded-2xl border border-line bg-white p-4">
      <p className="text-sm font-semibold text-ink">Novo endereço</p>
      <div className="mt-3 grid grid-cols-6 gap-3">
        {field('cep', looking ? 'CEP (buscando…)' : 'CEP', { inputMode: 'numeric', autoComplete: 'postal-code', placeholder: '00000-000' }, 'col-span-6 sm:col-span-2')}
        {field('street', 'Rua', { autoComplete: 'address-line1' }, 'col-span-6 sm:col-span-4')}
        {field('number', 'Número', { inputMode: 'numeric' }, 'col-span-2')}
        {field('extra', 'Complemento (opcional)', { autoComplete: 'address-line2' }, 'col-span-4')}
        {field('district', 'Bairro', {}, 'col-span-6 sm:col-span-2')}
        {field('city', 'Cidade', { autoComplete: 'address-level2' }, 'col-span-4 sm:col-span-3')}
        {field('uf', 'UF', { maxLength: 2, autoComplete: 'address-level1' }, 'col-span-2 sm:col-span-1')}
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-full px-4 py-[10px] font-ui text-sm font-semibold text-ink-2 hover:bg-body-2">
          Cancelar
        </button>
        <button type="button" onClick={save} className="rounded-full bg-brand px-6 py-[10px] font-ui text-sm font-semibold text-white hover:brightness-110">
          Salvar endereço
        </button>
      </div>
    </div>
  )
}

/* ---------------- 05/06 · Pagamento ---------------- */
/** Resumo da etapa minimizada: "Pix · R$ 224,83" ou "Cartão final 1111 · 3x de R$ 77,19 (com juros)". */
const paymentSummary = (c, t, card) => {
  if (c.method === 'pix') return `Pix · ${brl(t.payTotal)}`
  if (c.method !== 'cartao') return ''
  const last = onlyDigits(card?.number || '').slice(-4)
  const parc = t.installments > 1 ? `${t.installments}x de ${brl(t.payTotal / t.installments)} (com juros)` : `1x de ${brl(t.payTotal)}`
  return `Cartão${last ? ` final ${last}` : ''} · ${parc}`
}
function PaymentStep({ c, t, dispatch, onPix, onCard, card, alert, onLocked, warn, onConfirm, confirmed = false, onEdit }) {
  const open = c.step === 'pagamento'
  const [coinsInfo, setCoinsInfo] = useState(false)
  const coinsId = useId()
  return (
    <StepShell
      id="pagamento"
      alert={alert}
      warn={warn}
      onLocked={onLocked}
      // Celular: depois do "Confirmar" a etapa minimiza (igual à entrega) e mostra o resumo com "Editar"
      state={open ? (confirmed ? 'done' : 'open') : 'locked'}
      summary={paymentSummary(c, t, card?.value)}
      onEdit={onEdit}
      icon="card"
      title={confirmed ? 'Pagamento' : 'Escolha como pagar'}
      lockedText="Disponível após escolher a entrega"
    >
      {/* Moedas: faixa discreta; Pix e cartão logo abaixo ganham mais destaque (Figma 9807:159890) */}
      {/* htmlFor explícito: sem ele o navegador liga o <label> ao 1º controle de dentro (o botão de ajuda),
          e tocar em qualquer ponto da faixa abria o pop-up em vez de aplicar as moedas. */}
      <label htmlFor={coinsId} className="flex cursor-pointer flex-wrap items-center gap-3 rounded-[14px] border border-line bg-body px-4 py-3">
        <span className="flex size-6 items-center justify-center rounded-full bg-brand text-white">
          <Ico name="coin" className="size-4" />
        </span>
        <span className="flex items-center gap-2 text-base font-semibold text-ink">
          Usar créditos
          {/* Botão fora do efeito do <label>: abre a explicação sem ligar/desligar as moedas */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setCoinsInfo(true)
            }}
            aria-label="O que são os créditos?"
            className="-m-1.5 flex items-center justify-center rounded-full p-1.5 text-ink-3 hover:bg-body-3 hover:text-ink"
          >
            <Ico name="help" className="size-[18px]" />
          </button>
        </span>
        <span className="ml-auto font-ui text-sm text-ink-3">Saldo elegível para este pedido</span>
        <span className="text-base font-semibold text-ink">{brl(UHUU_COINS)}</span>
        <span className="relative inline-flex">
          <input id={coinsId} type="checkbox" role="switch" checked={c.coins} onChange={() => dispatch({ type: 'coins' })} className="peer sr-only" aria-label="Usar créditos" />
          <span className="h-6 w-11 rounded-full bg-body-3 transition peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2" />
          <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
        </span>
      </label>
      {/* Ajuda sobre créditos (Figma 9968:42371) */}
      <InfoDialog open={coinsInfo} onClose={() => setCoinsInfo(false)} title="O que são os créditos?">
        <p className="font-sans text-base leading-6">
          Créditos são valores que você tem disponíveis para usar como pagamento na compra de ingressos de outros eventos da mesma produtora na Uhuu.
        </p>
        <div className="rounded-2xl bg-body-2 p-4 font-sans text-sm leading-5 text-ink-2">
          <p className="font-bold">Regras:</p>
          <ul className="mt-2.5 flex list-disc flex-col gap-2.5 pl-5">
            <li>A solicitação de troca por créditos deve ser realizada até 48 horas antes da data do evento ou do vencimento do voucher.</li>
            <li>Ao solicitar a troca por crédito, o seu pedido e ingressos serão cancelados.</li>
            <li>Os créditos só podem ser gastos em eventos da mesma produtora.</li>
            <li>Você não pode resgatar seus créditos, apenas gastar na plataforma em eventos da mesma produtora.</li>
            <li>Os créditos são intransferíveis e serão gerados exclusivamente na carteira do consumidor responsável pela realização da compra.</li>
          </ul>
        </div>
      </InfoDialog>

      <div className="mt-4 grid gap-4 sm:grid-cols-2" role="radiogroup" aria-label="Forma de pagamento">
        {[
          ['pix', 'pix', 'Pix'],
          ['cartao', 'card', 'Cartão de crédito ou débito'],
        ].map(([id, icon, label]) => {
          const on = c.method === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => dispatch({ type: 'method', method: id })}
              className={`flex flex-col items-start gap-3 rounded-[14px] border bg-white p-4 text-left text-base font-semibold leading-6 text-ink transition ${
                on ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-ink-4'
              }`}
            >
              <Ico name={icon} className={`size-6 ${on ? 'text-brand' : ''}`} />
              {label}
            </button>
          )
        })}
      </div>

      {c.method === 'pix' && (
        <div className="mt-5">
          <div className="rounded-2xl border border-line bg-body-2 p-4 font-ui text-sm leading-6 text-ink-2">
            Ao gerar o Pix, você terá <strong className="text-ink">10 minutos</strong> para pagar <strong className="text-ink">{brl(t.total)}</strong> pelo app do seu banco. A
            confirmação costuma ser imediata.
          </div>
          {/* Desktop: termos e Gerar Pix aqui. Celular: Confirmar leva até o Resumo, onde ficam os termos e o botão */}
          <div className="hidden lg:block">
            <PurchaseTerms action="Gerar Pix" />
            <div className="mt-5 flex justify-end">
              <PrimaryButton onClick={onPix}>Gerar Pix</PrimaryButton>
            </div>
          </div>
          <PrimaryButton className="mt-5 w-full lg:hidden" onClick={onConfirm}>
            Confirmar
          </PrimaryButton>
        </div>
      )}
      {c.method === 'cartao' && <CardForm c={c} t={t} dispatch={dispatch} card={card} onSubmit={onCard} onConfirm={onConfirm} />}
    </StepShell>
  )
}

function CardForm({ c, t, dispatch, card: cs, onSubmit, onConfirm }) {
  const id = useId()
  const { value: card, set: setCard, touched, setTouched } = cs
  const errors = cardErrors(card)
  const valid = Object.keys(errors).length === 0
  const set = (k, fmt = (v) => v) => (e) => setCard((x) => ({ ...x, [k]: fmt(e.target.value) }))
  const blur = (k) => () => setTouched((x) => ({ ...x, [k]: true }))

  const field = (k, label, props, cls = '') => {
    const err = touched[k] && errors[k]
    return (
      <div className={`flex flex-col gap-2 ${cls}`}>
        <label htmlFor={`${id}-${k}`} className="text-sm font-semibold text-ink">
          {label}
        </label>
        <input
          id={`${id}-${k}`}
          value={card[k]}
          onBlur={blur(k)}
          aria-invalid={!!err}
          aria-describedby={err ? `${id}-${k}-e` : undefined}
          className={`h-11 rounded-lg border bg-white px-3 font-ui text-sm text-ink outline-none placeholder:text-ink-3 focus:border-brand ${err ? 'border-danger' : 'border-line'}`}
          {...props}
        />
        {err && (
          <span id={`${id}-${k}-e`} className="font-ui text-[11px] text-danger">
            {err}
          </span>
        )}
      </div>
    )
  }

  return (
    <form
      className="mt-5 grid grid-cols-2 gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit()
        else setTouched({ number: true, name: true, expiry: true, cvv: true })
      }}
      noValidate
    >
      {field('number', 'Número do cartão', { inputMode: 'numeric', autoComplete: 'cc-number', placeholder: '0000 0000 0000 0000', onChange: set('number', formatCard) }, 'col-span-2')}
      {field('name', 'Nome impresso no cartão', { autoComplete: 'cc-name', placeholder: 'Como aparece no cartão', onChange: set('name', (v) => v.toUpperCase()) }, 'col-span-2')}
      {field('expiry', 'Validade', { inputMode: 'numeric', autoComplete: 'cc-exp', placeholder: 'MM/AA', onChange: set('expiry', formatExpiry) })}
      {field('cvv', 'Código de segurança', { inputMode: 'numeric', autoComplete: 'cc-csc', placeholder: 'CVV', maxLength: 4, onChange: set('cvv', (v) => onlyDigits(v).slice(0, 4)) })}
      <div className="col-span-2 flex flex-col gap-2">
        <label htmlFor={`${id}-inst`} className="text-sm font-semibold text-ink">
          Parcelamento
        </label>
        {/* Figma 9633:43874: 16px de recuo dos dois lados e ícone expand_more arredondado (no lugar da seta nativa) */}
        <div className="relative">
        <select
          id={`${id}-inst`}
          value={c.installments}
          onChange={(e) => dispatch({ type: 'installments', n: +e.target.value })}
          className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-line bg-white pl-4 pr-12 font-ui text-sm text-ink outline-none focus:border-brand"
        >
          {INSTALLMENTS.map((i) => {
            // Mesmo cálculo do resumo: juros da parcela + taxa de processamento do cartão
            const total = t.total * (1 + i.rate) + CARD_PROCESSING_FEE
            return (
              <option key={i.n} value={i.n}>
                {i.n}x de {brl(total / i.n)} {i.rate ? `(total ${brl(total)}, com juros)` : 'sem juros'}
              </option>
            )
          })}
        </select>
        <svg viewBox="0 0 16 16" aria-hidden className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 fill-ink">
          <path d="M10.58 6 8 8.59 5.41 6a.66.66 0 0 0-.94.94L7.53 10c.26.26.68.26.94 0l3.06-3.06a.66.66 0 0 0-.95-.94Z" />
        </svg>
        </div>
      </div>
      <p className="col-span-2 font-ui text-xs text-ink-3">
        {valid ? `Total no cartão: ${brl(t.payTotal)}.` : 'Preencha os dados do cartão para finalizar a compra.'}
      </p>
      {/* Desktop: termos e Finalizar compra aqui. Celular: Confirmar leva até o Resumo, onde ficam os termos e o botão */}
      <div className="col-span-2 hidden lg:block">
        <PurchaseTerms action="Finalizar compra" />
      </div>
      <div className="col-span-2 hidden justify-end lg:flex">
        <PrimaryButton type="submit" disabled={!valid}>
          Finalizar compra
        </PrimaryButton>
      </div>
      <PrimaryButton className="col-span-2 w-full lg:hidden" onClick={onConfirm}>
        Confirmar
      </PrimaryButton>
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Coluna direita: resumo e cupons                                     */
/* ------------------------------------------------------------------ */
/** "Reserva garantida por mm:ss", no topo do resumo. */


/** Linhas de valores do resumo (ingressos, cupons, taxa, adicionais, entrega, moedas). */
function SummaryRows({ t, order, className = '' }) {
  const row = (label, value, cls = 'text-ink-2') => (
    <div className={`flex items-center justify-between gap-2 ${cls}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
  return (
    <dl className={`flex flex-col gap-2 font-ui text-xs ${className}`}>
      {row('Ingressos', brl(t.subtotal + (order.courtesy?.off || 0)))}
      {order.courtesy && row(`Cortesia (${order.courtesy.n} ${order.courtesy.n === 1 ? 'ingresso grátis' : 'ingressos grátis'})`, `− ${brl(order.courtesy.off)}`, 'text-success')}
      {t.couponOff > 0 && row('Cupons de desconto', `− ${brl(t.couponOff)}`, 'text-success')}
      {row('Taxa de serviço', brl(t.fee))}
      {t.insurance > 0 && row('Seguro', brl(t.insurance))}
      {t.club > 0 && row('Clube Planeta', brl(t.club))}
      {row('Entrega', t.shipping === null ? 'A definir' : t.shipping ? brl(t.shipping) : 'Sem custo')}
      {t.coins > 0 && row('Créditos', `− ${brl(t.coins)}`, 'text-success')}
      {/* Decreto 7.962/2013: juros e taxa de processamento discriminados, mas só quando existem (R$ 0,00 não aparece).
          Taxa de processamento: só no cartão. Juros: só no cartão parcelado. */}
      {t.interest > 0 && row(`Juros do parcelamento (${t.installments}x)`, brl(t.interest))}
      {t.processing > 0 && row('Taxa de processamento', brl(t.processing))}
    </dl>
  )
}

/**
 * Celular/tablet: evento, ingressos e resumo num card só (Figma 10195:63007 "Seus ingressos"):
 * reserva no topo, espetáculo, ingressos em caixas claras, valores, divisor e total.
 */
function MobileOrderCard({ t, order, orderDispatch, remaining = null, id = `${SUMMARY_ID}-m`, coupon = null, footer = null }) {
  return (
    <Card as="div" id={id} className="flex scroll-mt-24 flex-col gap-4 lg:!p-4">
      {/* Desktop: tempo da reserva dentro do card, no topo; no celular ele fica fora, no topo da página */}
      {remaining !== null && <ReserveTimer remaining={remaining} />}
      <div>
        <p className="font-ui text-xs uppercase leading-4 text-brand">Resumo</p>
        <p className="mt-1 text-2xl font-bold leading-tight text-ink">{EVENT.title}</p>
        <p className="mt-1 font-ui text-xs text-ink-3">{EVENT.venue.name}, {EVENT.venue.city}</p>
      </div>
      {/* Celular: cupom logo no topo do Resumo (pedido de 10/12), antes dos ingressos */}
      {coupon}
      <section>
        <h2 className="mb-3 text-xl font-bold text-ink">Ingressos</h2>
        <TicketList lines={order.lines} coupons={t.byLine} dispatch={orderDispatch} confirmRemoval />
      </section>
      <SummaryRows t={t} order={order} />
      {/* Pedido do diretor (10/12): total a pagar em destaque */}
      <div className="border-t border-line pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-bold leading-tight text-ink">Total a pagar</span>
          <span className="text-[28px] font-bold leading-none text-brand">{brl(t.payTotal)}</span>
        </div>
        {t.method === 'cartao' ? (
          <p className="mt-1 font-ui text-xs text-ink-2">
            {t.installments}x de {brl(t.payTotal / t.installments)}
            {t.installments > 1 ? ' com juros' : ' sem juros'}
          </p>
        ) : (
          <p className="mt-1 font-ui text-xs text-ink-2">{t.method === 'pix' ? 'À vista, no Pix' : `À vista, ou até 3x de ${brl(t.maxInstallment)} no cartão`}</p>
        )}
      </div>
      {footer}
    </Card>
  )
}

function Totals({ t, order, remaining, title = 'Total à vista', showTimer = true, showInstallments = true }) {
  const low = remaining <= 120
  const row = (label, value, cls = 'text-ink-2') => (
    <div className={`flex items-center justify-between gap-2 ${cls}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
  return (
    <Card as="div" id={SUMMARY_ID} className="scroll-mt-24">
      {showTimer && <ReserveTimer remaining={remaining} />}
      <Eyebrow className={showTimer ? 'mt-5' : ''}>Resumo do pedido</Eyebrow>
      <p className="mt-2 text-2xl font-bold leading-tight text-ink">
        {order.count} {order.count === 1 ? 'ingresso' : 'ingressos'}
      </p>
      <dl className="mt-5 flex flex-col gap-2 border-t border-line pt-4 font-ui text-xs">
        {row('Ingressos', brl(t.subtotal + (order.courtesy?.off || 0)))}
      {order.courtesy && row(`Cortesia (${order.courtesy.n} ${order.courtesy.n === 1 ? 'ingresso grátis' : 'ingressos grátis'})`, `− ${brl(order.courtesy.off)}`, 'text-success')}
        {t.couponOff > 0 && row('Cupons de desconto', `− ${brl(t.couponOff)}`, 'rounded-md bg-[#f0fdf4] px-2 py-1.5 text-success')}
        {row('Taxa de serviço', brl(t.fee))}
        {/* Adicionais só aparecem quando contratados */}
        {t.insurance > 0 && row('Seguro', brl(t.insurance))}
        {t.club > 0 && row('Clube Planeta', brl(t.club))}
        {row('Entrega', t.shipping === null ? 'A definir' : t.shipping ? brl(t.shipping) : 'Sem custo')}
        {t.coins > 0 && row('Créditos', `− ${brl(t.coins)}`, 'text-success')}
      </dl>
      <div className="mt-4 border-t border-line pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-base font-bold text-ink">{title}</span>
          <span className="text-[28px] font-bold leading-none text-ink">{brl(t.total)}</span>
        </div>
        {/* Na tela do Pix o pagamento já foi escolhido: sem a chamada do parcelamento no cartão */}
        {showInstallments && <p className="mt-2 font-ui text-xs text-ink-3">Ou parcelado no cartão até 3x de {brl(t.maxInstallment)}</p>}
      </div>
    </Card>
  )
}


/* ------------------------------------------------------------------ */
/* Pix (07 · Gerando Pix, 08 · Pagar com Pix)                          */
/* ------------------------------------------------------------------ */
function PixScreen({ pix, t, order, remaining, onBack, onPaid, onExpired, status, onRetry }) {
  const [now, setNow] = useState(Date.now())
  const [copied, setCopied] = useState(false)
  const ready = typeof pix === 'object'
  useScrollTopOnMount(ready ? 'pix' : 'gerando')
  const left = ready ? Math.min(PIX_SECONDS, Math.max(0, Math.ceil((pix.deadline - now) / 1000))) : PIX_SECONDS

  useEffect(() => {
    if (!ready) return
    setNow(Date.now())
    const i = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(i)
  }, [ready])
  useEffect(() => {
    if (ready && left === 0 && !status) onExpired()
  }, [ready, left, status, onExpired])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pix.code)
    } catch {
      /* sem permissão: o código continua visível para copiar manualmente */
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <div className="page-x pb-16 pt-6 md:pt-10">
      <div className="evento-box">
        <BackButton onClick={onBack}>Trocar forma de pagamento</BackButton>
        <h1 className="mt-4 text-[28px] font-bold leading-tight text-ink md:text-[32px]">Finalizar compra</h1>
        {/* grid-cols-1 + min-w-0: sem isso o código Pix (uma linha longa) alargava o card além da tela no celular */}
        <div className="mt-6 evento-grid">
          <Card className="min-w-0 md:!p-8">
            {!ready ? (
              <div className="flex flex-col items-center gap-4 py-16 text-center" role="status">
                <Spinner />
                <p className="text-2xl font-bold text-ink">Gerando seu Pix</p>
                <p className="font-ui text-sm text-ink-2">Estamos criando o QR Code do pagamento. Isso leva só alguns segundos.</p>
              </div>
            ) : (
              <>
                <h2 className="text-[28px] font-bold leading-tight text-ink">Pague com Pix</h2>
                <p className="mt-4 font-ui text-sm text-ink-2">Escaneie o QR Code no app do seu banco ou use o código copia e cola.</p>
                <div className={`mt-6 flex items-center gap-3 rounded-full border px-5 py-3 ${left <= 60 ? 'border-danger bg-[#fef2f2]' : 'border-brand bg-brand-0'}`} role="timer">
                  <Ico name="timerRound" className="size-5 text-ink" />
                  <span className="flex-1 font-ui text-sm text-ink">Pague dentro de</span>
                  <span className="text-[28px] font-bold leading-none text-ink">{mmss(left)}</span>
                </div>
                <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
                  <div className="self-start rounded-2xl border border-line bg-body-2 p-4">
                    <FakeQr seed={pix.code} />
                  </div>
                  <div>
                    <p className="font-ui text-xs text-ink-3">Total a pagar</p>
                    <p className="mt-2 text-[28px] font-bold leading-none text-ink">{brl(t.total)}</p>
                    <p className="mt-3 font-ui text-sm text-ink-2">Confira o valor antes de confirmar no seu banco.</p>
                  </div>
                </div>
                <p className="mt-8 text-sm font-semibold text-ink">Pix copia e cola</p>
                <div className="mt-3 flex items-center gap-3 rounded-2xl border border-line bg-body-2 px-4 py-3">
                  <span className="min-w-0 flex-1 truncate font-ui text-xs text-ink-2">{pix.code}</span>
                  <button type="button" onClick={copy} className="flex items-center gap-1.5 rounded-lg px-2 py-1 font-ui text-xs font-semibold text-ink hover:bg-body-3" aria-label="Copiar código Pix">
                    <Ico name="copy" className="size-4" />
                    <span aria-live="polite">{copied ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <p className="mt-8 text-sm font-semibold text-ink">Como pagar</p>
                <ol className="mt-3 list-decimal pl-4 font-ui text-xs leading-6 text-ink-2">
                  <li>Abra o app do seu banco e acesse a área Pix.</li>
                  <li>Leia o QR Code ou cole o código.</li>
                  <li>Confira o valor e confirme o pagamento.</li>
                </ol>
                <p className="mt-4 font-ui text-xs text-ink-2">Assim que o pagamento for identificado, esta tela será atualizada.</p>
                <button
                  type="button"
                  onClick={onPaid}
                  className="mt-6 w-full rounded-full border border-brand py-[13px] font-ui text-[15px] font-semibold text-brand hover:border-brand-700 hover:text-brand-700"
                >
                  Já paguei
                </button>
              </>
            )}
          </Card>
          <aside className="lg:sticky lg:top-24 lg:self-start">
            {/* Tela do Pix: só o "Pague dentro de" do bloco principal; o resumo fica sem o contador da reserva */}
            <Totals t={t} order={order} title="Total a pagar" showTimer={false} showInstallments={false} />
          </aside>
        </div>
      </div>
      <ProcessingDialog open={status === 'processing'} />
      <FailedDialog open={status === 'failed'} onClose={onRetry} actionLabel="Gerar novo Pix" />
    </div>
  )
}

/** QR ilustrativo (o real virá da API do Pix). */
function FakeQr({ seed }) {
  const n = 25
  const cells = useMemo(() => {
    let h = 0
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    const out = []
    for (let i = 0; i < n * n; i++) {
      h = (h * 1103515245 + 12345) >>> 0
      out.push((h >>> 16) & 1)
    }
    return out
  }, [seed])
  const finder = (x, y) => {
    for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      const dx = x - fx
      const dy = y - fy
      if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) return dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) ? 1 : 0
    }
    return null
  }
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="size-[180px]" role="img" aria-label="QR Code do Pix" shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      {cells.map((v, i) => {
        const x = i % n
        const y = Math.floor(i / n)
        const f = finder(x, y)
        return (f ?? v) ? <rect key={i} x={x} y={y} width="1" height="1" fill="#000" /> : null
      })}
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Pop-ups                                                             */
/* ------------------------------------------------------------------ */
function InfoDialog({ open, onClose, title, children }) {
  const id = useId()
  return (
    <Dialog open={open} onClose={onClose} labelledBy={id}>
      <div className="flex justify-end">
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-body-2">
          <Ico name="close" className="size-6" />
        </button>
      </div>
      <h2 id={id} className="text-2xl font-bold leading-tight text-ink">
        {title}
      </h2>
      <div className="mt-3 flex flex-col gap-5 font-ui text-sm leading-6 text-ink-2">{children}</div>
      <button type="button" onClick={onClose} className="mt-6 w-full rounded-full bg-brand py-[14px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
        Entendi
      </button>
    </Dialog>
  )
}

const Spinner = () => (
  <span className="relative block size-16" aria-hidden>
    <span className="absolute inset-0 rounded-full border-[6px] border-brand-0" />
    <span className="absolute inset-0 animate-spin rounded-full border-[6px] border-transparent border-t-brand" />
  </span>
)

/** "Status de pagamento" (Figma 8657:159577). */
function ProcessingDialog({ open }) {
  return (
    <Dialog open={open} onClose={() => {}} labelledBy="proc-t" className="max-w-[560px] text-center !p-10">
      <div className="flex justify-center">
        <Spinner />
      </div>
      <p className="mt-6 font-ui text-xs font-medium uppercase tracking-wide text-brand">Transação em análise</p>
      <h2 id="proc-t" className="mt-3 text-[32px] font-bold leading-tight text-ink">
        Estamos processando o seu pagamento
      </h2>
      <p className="mt-3 font-ui text-sm text-ink-2" role="status">
        Aguarde enquanto validamos a transação e atualizamos o pedido. Não feche ou recarregue esta página.
      </p>
      <p className="mt-6 flex items-center gap-3 rounded-xl bg-brand px-5 py-4 text-left text-sm font-bold text-white">
        <Ico name="lock" className="size-5" /> Sua reserva de ingresso continua ativa
      </p>
    </Dialog>
  )
}

/** "Pagamento não identificado" (Figma 9951:39291). */
function FailedDialog({ open, onClose, actionLabel = 'Tentar novamente' }) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="fail-t" className="max-w-[344px] text-center">
      <div className="flex justify-end">
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-body-2">
          <Ico name="close" className="size-6" />
        </button>
      </div>
      <div className="flex justify-center text-ink">
        <Ico name="moneyOff" className="size-14" />
      </div>
      <h2 id="fail-t" className="mt-6 text-2xl font-bold leading-tight text-ink">
        Não identificamos seu pagamento
      </h2>
      <p className="mt-2 font-ui text-sm text-ink-2">Nenhum valor foi cobrado. Sua reserva continua ativa enquanto o tempo não acabar.</p>
      <button type="button" onClick={onClose} className="mt-6 w-full rounded-full bg-brand py-[14px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
        {actionLabel}
      </button>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Pagamento recusado (Figma 10260:108549, 10260:109029, 10260:108565) */
/* ------------------------------------------------------------------ */
const CONTACT_URL = 'https://uhuu.com/contato'

const DeclinedIcon = ({ className = 'size-16', icon = 'size-9' }) => (
  <span className={`flex shrink-0 items-center justify-center rounded-full bg-[#ef4444] text-white ${className}`} aria-hidden>
    <Ico name="close" className={icon} />
  </span>
)

const ContactLink = ({ className = 'text-brand hover:text-brand-700' }) => (
  <a href={CONTACT_URL} target="_blank" rel="noreferrer" className={`underline underline-offset-2 ${className}`}>
    Fale Conosco.
  </a>
)

/** Pop-up "Pagamento recusado" (Figma 10260:108549). */
function DeclinedDialog({ open, onClose, onChange, onReasons }) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="declined-t" className="max-w-[344px] !rounded-lg !px-6 !pb-10 !pt-6 text-center">
      <div className="flex justify-end">
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-body-2">
          <Ico name="close" className="size-6" />
        </button>
      </div>
      <div className="flex justify-center">
        <DeclinedIcon />
      </div>
      <h2 id="declined-t" className="mt-6 text-2xl font-bold leading-tight text-ink">
        Seu pagamento foi recusado!
      </h2>
      <p className="mt-2 font-ui text-sm text-ink-2">Tente novamente usando outra forma de pagamento.</p>
      <button type="button" onClick={onChange} className="mt-6 w-full rounded-full bg-brand py-[13px] font-ui text-[15px] font-semibold text-white hover:brightness-110">
        Alterar forma de pagamento
      </button>
      <button
        type="button"
        onClick={onReasons}
        className="mt-4 w-full rounded-full border border-brand py-3 font-ui text-[15px] font-semibold text-brand hover:border-brand-700 hover:text-brand-700"
      >
        Veja os possíveis motivos da recusa
      </button>
      <p className="mt-6 text-left font-ui text-sm text-ink-2">
        Precisa de ajuda? <ContactLink />
      </p>
    </Dialog>
  )
}

const DECLINE_REASONS = [
  {
    q: 'Tipo de ingresso com validação de BINS',
    a: 'Alguns ingressos têm desconto exclusivo para cartões de um banco ou bandeira específicos. Se o cartão usado não faz parte da promoção, o pagamento é recusado. Use um cartão participante ou escolha outro tipo de ingresso.',
  },
  {
    q: 'Dados incorretos',
    a: 'O número do cartão, a validade, o código de segurança (CVV) ou o nome do titular foram digitados de forma diferente do que consta no cartão. Confira os dados e tente novamente.',
  },
  {
    q: 'Limite insuficiente',
    a: 'O valor da compra é maior que o limite disponível no cartão. Consulte o limite no app do seu banco, escolha menos parcelas ou use outra forma de pagamento, como o Pix.',
  },
  {
    q: 'Compra suspeita',
    a: 'Por segurança, o banco emissor pode bloquear compras fora do seu padrão de uso. Fale com o seu banco para liberar a transação ou use outro cartão.',
  },
]

/** Página "Pagamento recusado" (Figma 10260:109029 desktop / 10260:108565 celular). */
function DeclinedScreen({ number, onChange }) {
  useScrollTopOnMount(number)
  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState(null)
  const id = useId()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(number)
    } catch {
      /* sem permissão de área de transferência */
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="bg-body-3 py-8 md:py-16">
      <div className="page-x">
        <div className="mx-auto flex max-w-[744px] flex-col gap-6 md:gap-8">
          <Card className="!rounded-2xl md:!p-8">
            <h1 className="flex items-center gap-3 text-2xl font-bold leading-tight text-[#ef4444] md:text-[30px]">
              <DeclinedIcon className="size-9" icon="size-5" />
              Seu pagamento foi recusado!
            </h1>
            <p className="mt-4 font-ui text-base text-ink-2 md:text-[18px]">Tente novamente usando outra forma de pagamento.</p>
            <div className="mt-4 flex items-center gap-2">
              <span className="rounded-lg bg-body-2 px-3 py-1.5 font-ui text-xs text-ink-2">
                Pedido <strong className="ml-1 text-sm text-ink">#{number}</strong>
              </span>
              <button type="button" onClick={copy} aria-label="Copiar número do pedido" className="flex size-8 items-center justify-center rounded-lg bg-body-2 text-ink hover:bg-body-3">
                <Ico name="copy" className="size-4" />
              </button>
              <span aria-live="polite" className="font-ui text-xs text-success">
                {copied ? 'Copiado!' : ''}
              </span>
            </div>
            <div className="mt-5 border-t border-line pt-6">
              <button type="button" onClick={onChange} className="w-full rounded-full bg-brand px-6 py-[13px] font-ui text-[15px] font-semibold text-white hover:brightness-110 sm:w-auto">
                Alterar forma de pagamento
              </button>
            </div>
          </Card>

          <Card className="!rounded-2xl md:!p-8">
            <h2 className="text-base font-bold text-ink">Possíveis motivos da recusa</h2>
            <div className="mt-5 divide-y divide-line rounded-lg border border-line">
              {DECLINE_REASONS.map((r, i) => {
                const on = open === i
                return (
                  <div key={r.q}>
                    <h3>
                      <button
                        type="button"
                        aria-expanded={on}
                        aria-controls={`${id}-${i}`}
                        onClick={() => setOpen(on ? null : i)}
                        className="flex w-full items-center gap-4 px-5 py-4 text-left"
                      >
                        <span className={`flex-1 text-base font-semibold leading-6 ${on ? 'text-brand' : 'text-ink'}`}>{r.q}</span>
                        <span aria-hidden className="relative size-3 shrink-0 text-ink">
                          <span className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-current" />
                          {!on && <span className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-current" />}
                        </span>
                      </button>
                    </h3>
                    <div id={`${id}-${i}`} role="region" hidden={!on}>
                      <p className="px-5 pb-5 font-ui text-sm leading-6 text-ink md:pl-14 md:pr-8">{r.a}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>

          <section className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <p className="flex items-center gap-3 text-base font-bold text-ink">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
                <Ico name="headset" className="size-4" />
              </span>
              Precisa de ajuda?
            </p>
            <p className="mt-4 font-ui text-sm text-ink-2">
              Entre em contato com nosso time através do <ContactLink className="text-red-700 hover:text-red-800" />
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}

// Resumo do pedido (coluna direita, Figma 9401:52957) e barra fixa de compra no celular.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useModalBehavior } from '../components/home/ui.jsx'
import { comboDetail, sessionTitle } from './eventData.js'
import { deriveCheckout } from './checkout.js'
import { CouponTag, Coupons } from './Coupons.jsx'
import { Card, CourtesyHint, Eyebrow, Ico, RemoveButton, brl, useHeightTween } from './parts.jsx'

export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

export const SUMMARY_ID = 'resumo-pedido'

/**
 * Itens, valores e total: compartilhado entre o card (desktop) e a barra expandida (mobile).
 * O código validador não fica mais aqui: é validado na seleção, um titular por ingresso, e cada ingresso
 * com benefício aparece como uma linha própria, com o titular ("CPF final 8909") e a sua lixeira.
 * `feesLink`: no celular o "Entenda as taxas" fica logo abaixo dos valores (Figma 9986:126561).
 */
/**
 * Leva até o que falta na seleção: o ingresso com benefício sem validação (campo do código) ou o
 * assento sem tarifa. Abre a data e o setor certos e rola até lá; o teclado não abre sozinho.
 */
export function goToPending(order, dispatch, line) {
  if (!line) return
  if (order.sessionId !== line.session.id) dispatch({ type: 'session', id: line.session.id })
  if (order.open !== line.sector.id) dispatch({ type: 'open', id: line.sector.id })
  const fare = !line.fare
  const seat = line.seats?.[0]
  if (fare && seat && order.openSeat !== seat) dispatch({ type: 'openSeat', seat })
  setTimeout(() => {
    const sel = fare ? `[data-pending-fare="${seat}"]` : `[data-pending-holder="${line.pendingId}"]`
    const el = document.querySelector(sel) || document.getElementById(`item-${line.sector.id}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, 160)
}

/** Cupom na seleção (pedido de 10/12): valores com o desconto e em qual ingresso ele entrou. */
function useCoupon(checkout, d) {
  const t = checkout ? deriveCheckout(checkout, d) : null
  const off = t?.couponOff || 0
  const total = off ? d.subtotal - off + t.fee : d.total
  return { t, off, total, installment: d.total ? (d.installment * total) / d.total : 0 }
}

function SummaryDetails({ order, derived: d, dispatch, feesLink, onGoPending, checkout = null, checkoutDispatch = null }) {
  const empty = d.count === 0
  const cp = useCoupon(checkout, d)
  return (
    <>
      <div className="border-t border-line pt-4">
        {empty ? (
          <p className="font-ui text-xs text-ink-3">Nenhum ingresso selecionado</p>
        ) : (
          <TicketList lines={d.lines} coupons={cp.t?.byLine} dispatch={dispatch} onPending={onGoPending} />
        )}
      </div>

      {/* Cupom já na seleção; na finalização ele continua, reforçando o uso */}
      {checkout && !empty && <Coupons c={checkout} t={cp.t} order={d} dispatch={checkoutDispatch} embedded />}

      <dl className="flex flex-col gap-1.5 border-t border-line pt-4 font-ui text-xs text-ink-2">
        <Row label="Ingressos" value={empty ? 'R$ -' : brl(d.gross)} />
        {/* Cortesia automática: o ingresso de menor valor sai de graça a cada grupo completo */}
        {d.courtesy && (
          <div className="flex items-center justify-between gap-2 text-success">
            <dt>
              Cortesia ({d.courtesy.n} {d.courtesy.n === 1 ? 'ingresso grátis' : 'ingressos grátis'})
            </dt>
            <dd>− {brl(d.courtesy.off)}</dd>
          </div>
        )}
        {cp.off > 0 && <Row label="Cupons de desconto" value={`− ${brl(cp.off)}`} className="text-success" />}
        <Row label="Taxa de serviço" value={empty ? 'R$ -' : brl(cp.off ? cp.t.fee : d.fee)} />
      </dl>
      {d.progress && !empty && <CourtesyHint progress={d.progress} onRestore={() => dispatch({ type: "courtesy", on: true })} />}
      {feesLink}

      {/* Pedido de 10/12: total a pagar em destaque (caixa rosa clara) */}
      <div className="border-t border-line pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-base font-bold text-ink">Total a pagar</span>
          <span className="text-[28px] font-bold leading-none text-brand">{brl(cp.total)}</span>
        </div>
        <p className="mt-1 font-ui text-xs text-ink-3">{empty ? 'À vista' : `À vista, ou até 3x de ${brl(cp.installment)} no cartão`}</p>
      </div>
    </>
  )
}

/** "Reserva garantida por mm:ss", no topo do resumo (seleção de ingressos e finalização). */
export function ReserveTimer({ remaining, className = '' }) {
  const low = remaining <= 120
  return (
    // Design System "Tempo de reserva" (Figma 9616:41464 e 9401:22481): fundo #FDE8F1, borda rosa, 12/16 de respiro, textos SM 14/20
    <div className={`flex items-center gap-2 rounded-full border px-4 py-3 ${low ? 'border-danger bg-[#fef2f2]' : 'border-brand bg-brand-0'} ${className}`} role="timer" aria-live="off">
      <Ico name="timerRound" className="size-4 text-ink" />
      <span className="flex-1 font-ui text-sm leading-5 tracking-[0.005em] text-ink">Reserva garantida por</span>
      <span className={`min-w-[42px] text-right font-ui text-sm font-bold leading-5 tracking-[0.005em] tabular-nums ${low ? 'text-danger' : 'text-ink'}`}>{mmss(remaining)}</span>
    </div>
  )
}

export function OrderSummary({ order, derived, dispatch, onFees, onBuy, remaining = null, checkout = null, checkoutDispatch = null }) {
  const d = derived
  const empty = d.count === 0

  return (
    <Card as="div" id={SUMMARY_ID} className="flex scroll-mt-24 flex-col gap-5">
      {/* Desktop: o contador da reserva aparece no resumo desde a escolha da data (a aba não mostra mais no desktop) */}
      {remaining !== null && <ReserveTimer remaining={remaining} />}
      <div>
        <Eyebrow>Resumo do pedido</Eyebrow>
        <p className="mt-2 text-2xl font-bold leading-tight text-ink">Ingressos</p>
        {d.sessions > 1 && <p className="mt-1 font-ui text-xs text-ink-3">Em {d.sessions} datas diferentes</p>}
      </div>

      <SummaryDetails order={order} derived={d} dispatch={dispatch} onGoPending={(l) => goToPending(order, dispatch, l)} checkout={checkout} checkoutDispatch={checkoutDispatch} />

      <div className="flex flex-col gap-2">
        {/* Igual ao celular: com ingresso pendente (código validador ou tarifa do assento) o Comprar vira
            "Pendente" em amarelo e leva até o que falta */}
        <BuyButton
          d={d}
          onBuy={onBuy}
          onPending={() => goToPending(order, dispatch, d.pendingHolders[0])}
          onPendingFare={() => goToPending(order, dispatch, d.lines.find((x) => x.kind === 'fare' && !x.fare))}
          className="w-full"
        />
        {!d.canBuy && !empty && (
          <p className="text-center font-ui text-xs text-orange" aria-live="polite">
            {d.blocker}
          </p>
        )}
        <button type="button" onClick={onFees} className="self-center font-ui text-xs font-semibold text-brand underline hover:no-underline">
          Entenda as taxas
        </button>
      </div>
    </Card>
  )
}

/** A data identifica a sessão. Cada linha tem sua própria tarifa, setor e ação de remoção. */
export function TicketList({ lines, coupons, dispatch, onPending, confirmRemoval = false }) {
  const sessions = new Map()
  for (const line of lines) {
    const id = line.session.id
    if (!sessions.has(id)) sessions.set(id, [])
    sessions.get(id).push(line)
  }
  const remove = (l) => {
    if (l.kind === 'courtesy') return dispatch({ type: 'courtesy', on: false })
    dispatch({ type: 'removeLine', key: l.groupKey, fare: l.fare?.id ?? null, combo: l.kind === 'combo', holder: l.holderIndex ?? null, seat: l.seat ?? null })
  }

  return (
    <div className="flex flex-col gap-3">
      {[...sessions].map(([id, items]) => (
        <section key={id} className="overflow-hidden rounded-2xl border border-line bg-white">
          <h3 className="flex items-center gap-2 px-3 py-2.5 text-sm font-bold leading-5 text-ink">
            <Ico name="ticket" className="size-5 text-brand" />
            {sessionTitle(items[0].session)}
          </h3>
          <ul className="divide-y divide-body-3">
            {items.map((line) => (
              <SummaryLine
                key={line.key}
                line={line}
                coupons={coupons?.[line.key]}
                onPending={onPending}
                onRemove={dispatch ? () => remove(line) : null}
                confirmRemoval={confirmRemoval}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function SummaryLine({ line: l, onRemove, onPending, coupons = null, confirmRemoval }) {
  const date = sessionTitle(l.session)
  const seats = l.seats.length ? ` · ${l.seats.length === 1 ? 'Assento' : 'Assentos'} ${l.seats.join(', ')}` : ''
  const location = l.sector.name + seats
  // Ingresso de cortesia: linha própria em verde, valor "Grátis" e lixeira que remove só a cortesia
  // Ingresso de cortesia (Figma 11061:138879): verde, "Cortesia · setor", Grátis com o valor riscado e lixeira
  if (l.kind === 'courtesy') {
    return (
      <li className="flex items-start gap-3 bg-[#f0fdf4] px-3 py-2.5">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-xs leading-4">
              <span className="font-bold text-success">Cortesia</span>
              <span className="text-ink-3"> · {l.sector.name}</span>
            </p>
            <p className="text-[10px] font-medium leading-4 text-ink-3">
              {l.qty}x {l.qty === 1 ? 'ingresso grátis' : 'ingressos grátis'}
              {l.seats.length > 0 && ` · ${l.seats.join(', ')}`}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-xs font-bold leading-4 text-success">Grátis</span>
            <span className="text-[10px] font-medium leading-4 text-ink-3 line-through">{brl(l.value)}</span>
          </div>
        </div>
        {onRemove && <RemoveButton
          label="Remover a cortesia do pedido"
          onRemove={onRemove}
          confirmTitle={confirmRemoval && 'Remover o benefício de cortesia?'}
        >
          Os ingressos permanecem no pedido e o total será recalculado sem a cortesia.
        </RemoveButton>}
      </li>
    )
  }
  const isCombo = l.kind === 'combo'
  let pending = null
  if (isCombo && l.missing) pending = l.missing === 1 ? 'Falta 1 ingresso' : `Faltam ${l.missing} ingressos`
  else if (!isCombo && !l.fare) pending = 'Tarifa pendente'
  else if (l.fare?.validator && !l.holder) pending = 'Validação pendente'
  const canGo = !!onPending && !isCombo && (!l.fare || (l.fare.validator && !l.holder))

  const name = isCombo ? `Combo ${l.combo.name}` : l.fare?.name ?? 'Tarifa a definir'
  const unit = isCombo ? 'combo' : 'ingresso'
  const label = `Remover 1x ${name} de ${location}, ${date}${l.holder ? ', ' + l.holder.label : ''}`

  return (
    <li className="flex items-start gap-3 px-3 py-2.5 odd:bg-body-2 even:bg-white">
      <div className="min-w-0 flex-1">
        <p className={`text-base font-semibold leading-5 ${isCombo ? 'text-combo' : 'text-ink'}`}>{l.qty}x {name}</p>
        <p className="mt-0.5 font-ui text-xs leading-4 text-ink-2">{location}</p>
        {isCombo && <p className="font-ui text-xs leading-4 text-ink-3">{comboDetail(l.combo)}</p>}
        <div className="mt-1 flex flex-col items-start gap-1">
          <span className="font-ui text-xs font-bold text-ink">{isCombo || l.fare ? brl(l.amount) : '—'}</span>
          {/* Em qual ingresso o cupom entrou (pedido de 10/12) */}
          <CouponTag items={coupons} />
          {/* Ingresso com benefício: titular embaixo do valor */}
          {l.holder && <span className="font-ui text-[11px] text-ink-2">{l.holder.label}</span>}
          {/* Pendência clicável: leva até onde resolver (o campo do código ou a tarifa do assento) */}
          {pending &&
            (canGo ? (
              <button type="button" onClick={() => onPending(l)} className="font-ui text-[11px] font-semibold text-orange underline decoration-orange/40 underline-offset-2 hover:decoration-orange">
                {pending}
              </button>
            ) : (
              <span className="font-ui text-[11px] font-semibold text-orange">{pending}</span>
            ))}
        </div>
      </div>
      {onRemove && <RemoveButton
        label={label}
        onRemove={onRemove}
        className="mt-0.5"
        confirmTitle={confirmRemoval && `Remover ${l.qty > 1 ? '1' : 'este'} ${unit}?`}
      >
        <div className="rounded-xl bg-body-2 p-3">
          <p className="font-sans text-base font-bold text-ink">{name}</p>
          <p>{location}</p>
          <p>{date}</p>
          {l.holder && <p>{l.holder.label}</p>}
        </div>
        {isCombo && <p className="mt-3">Este combo inclui {l.combo.size} ingressos.</p>}
        {l.qty > 1 && <p className="mt-3">A quantidade passará de <strong>{l.qty}</strong> para <strong>{l.qty - 1}</strong>.</p>}
      </RemoveButton>}
    </li>
  )
}

function Row({ label, value, className = '' }) {
  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

/** Botão quadrado rosa com seta (Figma expand_less / expand_more, 9986:126648 e 9986:126561). */
function ToggleIcon({ open }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand text-white">
      <Ico name="expand" className={`size-6 transition-transform ${open ? '' : 'rotate-180'}`} />
    </span>
  )
}

/**
 * Resumo do pedido no celular. Fechado (Figma 9986:126648): barra fixa com o botão de abrir, quantidade,
 * total e Comprar. Aberto (Figma 9986:126561): o botão de recolher fica no topo, ao lado do título, e o
 * Comprar vai para o fim do painel.
 * Se a única pendência é validar o benefício de um assento, o Comprar vira "Pendente" (amarelo) e leva
 * até o assento na seleção.
 */
export function MobileBuyBar({ order, derived: d, dispatch, onFees, onBuy, checkout = null, checkoutDispatch = null }) {
  const cp = useCoupon(checkout, d)
  const [open, setOpen] = useState(false)
  // Pendência: fecha o resumo e rola até onde resolver (sem abrir o teclado)
  const goTo = (l) => {
    setOpen(false)
    goToPending(order, dispatch, l)
  }
  const goToPendingHolder = () => goTo(d.pendingHolders[0])
  // Tarifa de assento pendente: fecha o resumo e rola até o assento sem tarifa
  const goToPendingFare = () => goTo(d.lines.find((x) => x.kind === 'fare' && !x.fare))
  const showHint = !d.canBuy && d.count > 0 && !d.holderPending
  const buy = (
    <div className="flex min-w-0 flex-1 flex-col items-stretch gap-1">
      <BuyButton d={d} onBuy={onBuy} onPending={goToPendingHolder} onPendingFare={goToPendingFare} className="w-full" />
      {/* Pendência logo abaixo do botão */}
      {showHint && (
        <p className="text-center font-ui text-[11px] leading-4 text-orange" aria-live="polite">
          {d.blocker}
        </p>
      )}
    </div>
  )

  return (
    <MobileSummaryBar open={open} setOpen={setOpen} count={d.count} total={cp.total} action={buy}>
      <SummaryDetails
        order={order}
        derived={d}
        dispatch={dispatch}
        onGoPending={goTo}
        checkout={checkout}
        checkoutDispatch={checkoutDispatch}
        feesLink={
          <button type="button" onClick={onFees} className="flex items-center gap-2 self-start text-base font-semibold leading-6 text-brand underline hover:no-underline">
            <Ico name="info" className="size-4" /> Entenda as taxas
          </button>
        }
      />
      <div className="flex flex-col gap-2">
        <BuyButton d={d} onBuy={onBuy} onPending={goToPendingHolder} onPendingFare={goToPendingFare} className="w-full" />
        {!d.canBuy && d.count > 0 && !d.holderPending && (
          <p className="text-center font-ui text-xs text-orange" aria-live="polite">
            {d.blocker}
          </p>
        )}
      </div>
    </MobileSummaryBar>
  )
}

export function MobileSummaryBar({ open, setOpen, count, total, action, children, caption = 'total à vista' }) {
  const panelId = useId()
  const panel = useRef(null)
  const toggle = useRef(null)
  const restoreFocus = useRef(false)
  const drag = useRef(null)
  const dragged = useRef(false)
  const [dragOffset, setDragOffset] = useState(null)
  // A barra cresce e encolhe como uma gaveta (antes trocava de tamanho de uma vez)
  const sheet = useHeightTween(open)
  const close = useCallback(() => setOpen(false), [setOpen])
  useModalBehavior(open, close)
  useEffect(() => {
    if (open) {
      restoreFocus.current = true
      panel.current?.focus({ preventScroll: true })
    } else if (restoreFocus.current) {
      restoreFocus.current = false
      toggle.current?.focus({ preventScroll: true })
    }
  }, [open])

  const startDrag = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    dragged.current = false
    setDragOffset(0)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const moveDrag = (e) => {
    const start = drag.current
    if (start?.id !== e.pointerId) return
    const dx = Math.abs(e.clientX - start.x)
    const dy = e.clientY - start.y
    if (Math.max(dx, Math.abs(dy)) > 10) dragged.current = true
    setDragOffset(dy > dx ? Math.min(dy, 96) : 0)
  }

  const endDrag = (e) => {
    const start = drag.current
    if (start?.id !== e.pointerId) return
    drag.current = null
    setDragOffset(null)
    const dx = Math.abs(e.clientX - start.x)
    const dy = e.clientY - start.y
    if (e.type === 'pointerup' && dy >= 56 && dy > dx) close()
  }

  return (
    <div className="lg:hidden">
      {/* Fundo escuro com transição de opacidade */}
      <div
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 motion-reduce:transition-none ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={close}
        aria-hidden
      />
      <div
        ref={sheet}
        className={`fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col border-t border-line bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.08)] ${dragOffset === null ? 'transition-transform duration-150 motion-reduce:transition-none' : ''}`}
        style={open && dragOffset ? { transform: `translateY(${dragOffset}px)` } : undefined}
      >
        {open ? (
          <div ref={panel} id={panelId} role="region" aria-label="Resumo do pedido" tabIndex={-1} className="flex min-h-0 flex-col outline-none">
            <button
              type="button"
              onClick={(e) => {
                if (!e.detail || !dragged.current) close()
              }}
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onLostPointerCapture={endDrag}
              aria-expanded
              aria-controls={panelId}
              aria-label="Recolher resumo do pedido"
              className="flex shrink-0 touch-none select-none flex-col gap-2 px-4 pb-4 pt-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
            >
              <span aria-hidden="true" className="h-[5px] w-10 rounded-full bg-line self-center" />
              <span className="flex items-center gap-6">
                <ToggleIcon open />
                <span className="flex flex-col gap-1">
                  <Eyebrow>Resumo do pedido</Eyebrow>
                  <span className="text-2xl font-semibold leading-none text-black">Ingressos</span>
                </span>
              </span>
            </button>
            <div className="flex min-h-0 flex-col gap-6 overflow-y-auto overscroll-contain px-4 pb-6">
              {children}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 p-4 min-[375px]:gap-6">
              <button
                ref={toggle}
                type="button"
                onClick={() => setOpen(true)}
                aria-expanded={false}
                aria-controls={panelId}
                aria-label="Ver resumo do pedido"
                className="-m-1 flex shrink-0 items-center gap-2 rounded-lg p-1 text-left min-[375px]:gap-6"
              >
                <ToggleIcon open={false} />
                <span className="flex flex-col gap-1 whitespace-nowrap">
                  <span className="text-xs font-light leading-4 text-ink-3">
                    {count} {count === 1 ? 'ingresso' : 'ingressos'} • {caption}
                  </span>
                  <span className="text-xl font-semibold leading-none text-black" aria-live="polite">{brl(total)}</span>
                </span>
              </button>
              {action}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Comprar; com pendência no celular vira "Pendente" (amarelo) e leva até ela. */
function BuyButton({ d, onBuy, onPending, onPendingFare, className = '' }) {
  // Celular: em vez de desabilitado, "Pendente" em amarelo leva até o que falta (benefício ou tarifa do assento)
  const fare = !!onPendingFare && d.pendingFares > 0 && !d.holderPending
  if (d.holderPending || fare) {
    return (
      <button
        type="button"
        onClick={fare ? onPendingFare : onPending}
        aria-describedby="comprar-pendente-codigo"
        className={`rounded-full bg-mark px-6 py-[14px] max-[375px]:px-3 font-ui text-[15px] font-semibold leading-[18px] text-ink transition hover:brightness-95 ${className}`}
      >
        Pendente
        <span id="comprar-pendente-codigo" className="sr-only">
          {d.blocker}
        </span>
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onBuy}
      disabled={!d.canBuy}
      className={`rounded-full bg-brand px-6 py-[14px] max-[375px]:px-3 font-ui text-[15px] font-semibold leading-[18px] text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-brand/30 ${className}`}
    >
      Comprar
    </button>
  )
}

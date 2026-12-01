// Resumo do pedido (coluna direita, Figma 9401:52957) e barra fixa de compra no celular.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useModalBehavior } from '../components/home/ui.jsx'
import { comboDetail, sessionTitle } from './eventData.js'
import { Card, CourtesyHint, Eyebrow, Ico, brl, useHeightTween } from './parts.jsx'

export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

export const SUMMARY_ID = 'resumo-pedido'

/**
 * Itens, valores e total: compartilhado entre o card (desktop) e a barra expandida (mobile).
 * O código validador não fica mais aqui: é validado na seleção, um titular por ingresso, e cada ingresso
 * com benefício aparece como uma linha própria, com o titular ("CPF final 8909") e a sua lixeira.
 * `feesLink`: no celular o "Entenda as taxas" fica logo abaixo dos valores (Figma 9986:126561).
 */
function SummaryDetails({ order, derived: d, dispatch, feesLink }) {
  const empty = d.count === 0
  return (
    <>
      <div className="border-t border-line pt-4">
        {empty ? (
          <p className="font-ui text-xs text-ink-3">Nenhum ingresso selecionado</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {d.lines.map((l) => (
              <SummaryLine
                key={l.key}
                line={l}
                onRemove={() =>
                  l.kind === 'courtesy'
                    ? dispatch({ type: 'courtesy', on: false })
                    : dispatch({ type: 'removeLine', key: l.groupKey, fare: l.fare?.id ?? null, combo: l.kind === 'combo', holder: l.holderIndex ?? null, seat: l.seat ?? null })
                }
              />
            ))}
          </ul>
        )}
      </div>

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
        <Row label="Taxa de serviço" value={empty ? 'R$ -' : brl(d.fee)} />
      </dl>
      {d.progress && !empty && <CourtesyHint progress={d.progress} onRestore={() => dispatch({ type: "courtesy", on: true })} />}
      {feesLink}

      <div className="border-t border-line pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-base font-bold text-ink">Total à vista</span>
          <span className="text-[28px] font-bold leading-none text-ink">{brl(d.total)}</span>
        </div>
        <p className="mt-1 font-ui text-xs text-ink-3">{empty ? '-' : `Ou parcelado no cartão até 3x de ${brl(d.installment)}`}</p>
      </div>
    </>
  )
}

const countLabel = (n) => (n === 0 ? 'Nenhum ingresso selecionado' : `${n} ${n === 1 ? 'ingresso' : 'ingressos'}`)

/** Card do resumo na coluna direita (a partir de 1024px; no celular vira a barra expansível). */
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

export function OrderSummary({ order, derived, dispatch, onFees, onBuy, remaining = null }) {
  const d = derived
  const empty = d.count === 0

  return (
    <Card as="div" id={SUMMARY_ID} className="flex scroll-mt-24 flex-col gap-5">
      {/* Desktop: o contador da reserva aparece no resumo desde a escolha da data (a aba não mostra mais no desktop) */}
      {remaining !== null && <ReserveTimer remaining={remaining} />}
      <div>
        <Eyebrow>Resumo do pedido</Eyebrow>
        <p className="mt-2 text-2xl font-bold leading-tight text-ink">{countLabel(d.count)}</p>
        {d.sessions > 1 && <p className="mt-1 font-ui text-xs text-ink-3">Em {d.sessions} datas diferentes</p>}
      </div>

      <SummaryDetails order={order} derived={d} dispatch={dispatch} />

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onBuy}
          disabled={!d.canBuy}
          className="w-full rounded-full bg-brand py-[14px] font-ui text-[15px] font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-brand/30"
        >
          Comprar
        </button>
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

/** true quando o bloco `side` desceu para a linha de baixo do `main` (flex-wrap): aí ele alinha à esquerda. */
function useWrapped() {
  const main = useRef(null)
  const side = useRef(null)
  const [wrapped, setWrapped] = useState(false)
  useLayoutEffect(() => {
    const check = () => main.current && side.current && setWrapped(side.current.offsetTop > main.current.offsetTop + 4)
    check()
    const ro = new ResizeObserver(check)
    if (main.current) ro.observe(main.current.parentElement)
    return () => ro.disconnect()
  }, [])
  return { main, side, wrapped }
}

function SummaryLine({ line: l, onRemove }) {
  const wrap = useWrapped()
  // Ingresso de cortesia: linha própria em verde, valor "Grátis" e lixeira que remove só a cortesia
  // Ingresso de cortesia (Figma 11061:138879): verde, "Cortesia · setor", Grátis com o valor riscado e lixeira
  if (l.kind === 'courtesy') {
    return (
      <li className="flex items-center gap-4 rounded-xl border border-[#22c55e] bg-[#f0fdf4] px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-xs font-bold leading-4 text-black">{sessionTitle(l.session)}</p>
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
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remover a cortesia do pedido"
          className="flex size-[38px] shrink-0 items-center justify-center rounded-lg border border-danger bg-[#fef2f2] text-danger hover:brightness-95"
        >
          <Ico name="trash" className="size-4" />
        </button>
      </li>
    )
  }
  const isCombo = l.kind === 'combo'
  let pending = null
  if (isCombo && l.missing) pending = l.missing === 1 ? 'Falta 1 ingresso' : `Faltam ${l.missing} ingressos`
  else if (!isCombo && !l.fare) pending = 'Tarifa pendente'
  else if (l.fare?.validator && !l.holder) pending = 'Validação pendente'

  const detail = isCombo ? `${l.qty}x ${l.combo.name} · ${comboDetail(l.combo)}` : `${l.qty}x ${l.fare ? l.fare.name : 'tarifa a definir'}`
  const what = isCombo ? `${l.qty}x ${l.combo.name}` : `${l.qty}x ${l.fare?.name ?? 'sem tarifa'}`

  return (
    <li className="flex items-start gap-3 rounded-xl border border-line p-3">
      {/* Textos da esquerda têm prioridade: se não cabem lado a lado, valor e titular descem para baixo deles
          (flex-wrap usa a largura natural de cada bloco), em vez de espremer a data, o setor e a tarifa. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-3 gap-y-1">
      <div ref={wrap.main} className="min-w-0 max-w-full flex-auto">
        <p className="text-sm font-bold text-ink">{sessionTitle(l.session)}</p>
        <p className="flex items-center gap-1.5 font-ui text-xs text-ink-2">
          {isCombo && <span className="rounded bg-combo-0 px-1 font-ui text-[10px] font-semibold text-combo">Pacote</span>}
          {l.sector.name}
        </p>
        <p className="font-ui text-[11px] text-ink-3">
          {detail}
          {l.seats.length > 0 && ` · ${l.seats.join(', ')}`}
        </p>
      </div>
      {/* Lado a lado: alinhado à direita (Figma). Quando desce para baixo dos textos: alinhado à esquerda, junto deles. */}
      <div ref={wrap.side} className={`flex shrink-0 flex-col gap-1 ${wrap.wrapped ? 'items-start text-left' : 'ml-auto items-end text-right'}`}>
        <span className="font-ui text-xs font-bold text-ink">{isCombo || l.fare ? brl(l.amount) : '—'}</span>
        {/* Ingresso com benefício: titular embaixo do valor (Figma "Resumo · dois benefícios") */}
        {l.holder && <span className="whitespace-nowrap font-ui text-[11px] text-ink-2">{l.holder.label}</span>}
        {pending && <span className="whitespace-nowrap font-ui text-[11px] font-semibold text-orange">{pending}</span>}
      </div>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remover ${what} de ${l.sector.name}, ${sessionTitle(l.session)}`}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-danger text-danger hover:bg-[#fef2f2]"
      >
        <Ico name="trash" className="size-4" />
      </button>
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
export function MobileBuyBar({ order, derived: d, dispatch, onFees, onBuy }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const panel = useRef(null)
  // A barra cresce e encolhe como uma gaveta (antes trocava de tamanho de uma vez)
  const sheet = useHeightTween(open)
  useModalBehavior(open, () => setOpen(false))
  useEffect(() => {
    if (open) panel.current?.focus()
  }, [open])

  // Assento com benefício sem titular: fecha o resumo, abre o setor e rola até o formulário do assento
  const goToPendingHolder = () => {
    const l = d.pendingHolders[0]
    if (!l) return
    setOpen(false)
    if (order.sessionId !== l.session.id) dispatch({ type: 'session', id: l.session.id })
    if (order.open !== l.sector.id) dispatch({ type: 'open', id: l.sector.id })
    setTimeout(() => {
      const el = document.querySelector(`[data-pending-holder="${l.seat}"]`) || document.getElementById(`item-${l.sector.id}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.querySelector('input')?.focus({ preventScroll: true })
    }, 120)
  }
  // Tarifa de assento pendente: fecha o resumo, abre o setor certo e rola até o assento sem tarifa
  const goToPendingFare = () => {
    const l = d.lines.find((x) => x.kind === 'fare' && !x.fare)
    if (!l) return
    setOpen(false)
    if (order.sessionId !== l.session.id) dispatch({ type: 'session', id: l.session.id })
    if (order.open !== l.sector.id) dispatch({ type: 'open', id: l.sector.id })
    const seat = l.seats[0]
    if (seat && order.openSeat !== seat) dispatch({ type: 'openSeat', seat })
    setTimeout(() => {
      const el = document.querySelector(`[data-pending-fare="${seat}"]`) || document.getElementById(`item-${l.sector.id}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 120)
  }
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
    <div className="lg:hidden">
      {/* Fundo escuro com transição de opacidade */}
      <div
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 motion-reduce:transition-none ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={() => setOpen(false)}
        aria-hidden
      />
      <div ref={sheet} className="fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col border-t border-line bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
        {open ? (
          <div ref={panel} id={panelId} role="region" aria-label="Resumo do pedido" tabIndex={-1} className="flex min-h-0 flex-col gap-6 overflow-y-auto px-4 pb-6 pt-4 outline-none">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-expanded
              aria-controls={panelId}
              aria-label="Recolher resumo do pedido"
              className="-m-1 flex items-center gap-6 rounded-lg p-1 text-left"
            >
              <ToggleIcon open />
              <span className="flex flex-col gap-1">
                <Eyebrow>Resumo do pedido</Eyebrow>
                <span className="text-2xl font-semibold leading-none text-black">{countLabel(d.count)}</span>
              </span>
            </button>
            <SummaryDetails
              order={order}
              derived={d}
              dispatch={dispatch}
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
          </div>
        ) : (
          <>
            <div className="flex items-center gap-6 p-4">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-expanded={false}
                aria-controls={panelId}
                aria-label="Ver resumo do pedido"
                className="-m-1 flex shrink-0 items-center gap-6 rounded-lg p-1 text-left"
              >
                <ToggleIcon open={false} />
                <span className="flex flex-col gap-1 whitespace-nowrap">
                  <span className="text-xs font-light leading-4 text-ink-3">
                    {d.count} {d.count === 1 ? 'ingresso' : 'ingressos'} • total à vista
                  </span>
                  <span className="text-xl font-semibold leading-none text-black">{brl(d.total)}</span>
                </span>
              </button>
              {buy}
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
        className={`rounded-full bg-mark px-6 py-[14px] font-ui text-[15px] font-semibold leading-[18px] text-ink transition hover:brightness-95 ${className}`}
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
      className={`rounded-full bg-brand px-6 py-[14px] font-ui text-[15px] font-semibold leading-[18px] text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-brand/30 ${className}`}
    >
      Comprar
    </button>
  )
}

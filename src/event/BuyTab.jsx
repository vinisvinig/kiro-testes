import { openLogin, useAuth } from '../auth.js'
// Aba "Comprar ingressos": data → modalidade → setores (individual) ou combos + resumo.
// A data e a modalidade ficam sempre abertas (só destacam o que foi escolhido), porque o
// pedido pode ter ingressos de várias datas e misturar ingressos individuais e combos.
// Figma: 8522:122498 (sessão), 8592:124686 (individual), 8604:125959 (com assento),
// 8609:123478 (tarifa por assento), 9828:108002 (combos por setor), 9401:52957 (resumo).
import { useEffect, useId, useRef, useState } from 'react'
import {
  COMBOS,
  COMBO_LIMIT,
  EVENT,
  SECTOR_GROUPS,
  HOLDER_FIELDS,
  SECTORS,
  SECTOR_LIMIT,
  SEAT_ROWS,
  SERVICE_FEE,
  SESSIONS,
  VALIDATORS,
  checkHolder,
  comboDetail,
  comboItemsLabel,
  lotLabel,
  comboPrice,
  faresFor,
  minFare,
  maskCpf,
  occupiedFor,
} from './eventData.js'
import { deriveOrder, keyOf, roomIn, takenElsewhere, usedHolders } from './order.js'
import { Badge, Card, CardTitle, Collapse, CourtesyHint, Dialog, Eyebrow, Ico, InfoBanner, MapDialog, Note, Stepper, VenueMap, brl } from './parts.jsx'
import { OrderSummary, MobileBuyBar } from './OrderSummary.jsx'
import { useDragScroll } from '../components/home/ui.jsx'

/**
 * Taxa de serviço sempre com valor (exigência do decreto), em 12px.
 * `from`: nos cards antes da seleção (modalidade e setor) o preço é o menor, então a taxa também é "a partir de".
 */
const Fee = ({ value, from = false, as: Tag = 'span', className = '' }) => (
  <Tag className={`font-ui text-xs leading-4 ${className || 'text-ink-3'}`}>
    +taxa {from ? 'a partir de ' : ''}
    {brl(value * SERVICE_FEE)}
  </Tag>
)

const MAP_ID = 'mapa-evento'

export default function BuyTab({ order, dispatch, derived, session, onFees, onBuy, remaining = null, checkout = null, checkoutDispatch = null }) {
  const listRef = useRef(null)

  const modalityRef = useRef(null)
  // Cortesia automática (ex.: Guns N' Roses): sem a escolha Ingresso/Pacote, os setores já abrem com a data
  const auto = !!EVENT.autoCourtesy
  const pickSession = (id) => {
    if (id !== order.sessionId) dispatch({ type: 'session', id })
    if (auto && order.modality !== 'individual') dispatch({ type: 'modality', modality: 'individual' })
    // Celular: ao escolher a data, desce até o próximo bloco ("Como você quer comprar?" ou os setores)
    if (window.matchMedia('(max-width: 767px)').matches) {
      setTimeout(() => (auto ? listRef : modalityRef).current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    }
  }
  const pickModality = (m) => {
    if (m !== order.modality) dispatch({ type: 'modality', modality: m })
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const showList = session && order.modality
  // Mapa referencial agora é estático (só para o usuário se localizar). Interação desativada, mantida para reuso:
  // const openFromMap = (sectorId) => {
  //   if (!showList) return
  //   // No combo, abre o primeiro combo do setor clicado; no individual, o próprio setor.
  //   const target = order.modality === 'combo' ? COMBOS.find((c) => c.sector === sectorId)?.id : sectorId
  //   if (!target) return
  //   if (order.open !== target) dispatch({ type: 'open', id: target })
  //   requestAnimationFrame(() => document.getElementById(`item-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  // }
  // "Visualizar mapa": abre o pop-up grande do mapa (no celular também; antes rolava até o mapa no fim da página)
  const [mapOpen, setMapOpen] = useState(false)
  const toMap = () => setMapOpen(true)
  // Desktop, depois de escolher data e modalidade: o mapa vai para a coluna direita, abaixo do resumo (Figma 10470:207527)
  const mapAside = !!showList
  // A coluna direita fica fixa enquanto rola; se for mais alta que a tela, rola junto até o fim e só então para
  const asideRef = useRef(null)
  const [asideTop, setAsideTop] = useState(96)
  useEffect(() => {
    const el = asideRef.current
    if (!el) return
    const fit = () => setAsideTop(Math.min(96, window.innerHeight - el.offsetHeight - 24))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    window.addEventListener('resize', fit)
    return () => (ro.disconnect(), window.removeEventListener('resize', fit))
  }, [])

  return (
    <div className="page-x py-6 md:py-8">
      {/* Sempre em 2 colunas: o resumo (com o contador da reserva) já aparece na escolha da data */}
      <div className="evento-box evento-grid">
        <div className="flex min-w-0 flex-col gap-6">
          <SessionPicker selected={order.sessionId} counts={derived.bySession} onPick={pickSession} />

          {session && !auto && (
            <div ref={modalityRef} className="scroll-mt-24">
              <ModalityPicker session={session} selected={order.modality} onPick={pickModality} />
            </div>
          )}

          {showList && (
            <div ref={listRef} className="scroll-mt-24">
              {order.modality === 'combo' ? (
                <Combos order={order} dispatch={dispatch} session={session} onMap={toMap} />
              ) : (
                <Sectors order={order} dispatch={dispatch} session={session} onMap={toMap} progress={derived.progress} />
              )}
            </div>
          )}

          {/* Mapa no fim da coluna (no desktop, depois de escolher a modalidade, vai para baixo do resumo).
              Estático. Versão interativa antiga:
              <VenueMap onPick={showList ? openFromMap : undefined} active={showList ? (COMBOS.find((c) => c.id === order.open)?.sector ?? order.open) : undefined} /> */}
          <div id={MAP_ID} className={`scroll-mt-24 ${mapAside ? 'lg:hidden' : ''}`}>
            <VenueMap />
          </div>
        </div>

        <aside ref={asideRef} style={{ top: asideTop }} className="hidden lg:sticky lg:flex lg:flex-col lg:gap-8 lg:self-start">
          <OrderSummary order={order} derived={derived} dispatch={dispatch} onFees={onFees} onBuy={onBuy} remaining={remaining} checkout={checkout} checkoutDispatch={checkoutDispatch} />
          {mapAside && <VenueMap compact />}
        </aside>
      </div>
      <MapDialog open={mapOpen} onClose={() => setMapOpen(false)} />
      {order.sessionId && <MobileBuyBar order={order} derived={derived} dispatch={dispatch} onFees={onFees} onBuy={onBuy} checkout={checkout} checkoutDispatch={checkoutDispatch} />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Sessão: "Escolha uma data ou passaporte" (sempre aberta)            */
/* ------------------------------------------------------------------ */
function SessionPicker({ selected, counts, onPick }) {
  const railRef = useRef(null)
  useDragScroll(railRef)
  const [calendar, setCalendar] = useState(false)
  const scroll = (d) => railRef.current?.scrollBy({ left: d * 300, behavior: 'smooth' })

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <Eyebrow>Sessão</Eyebrow>
          <CardTitle className="mt-2">Escolha uma data ou passaporte</CardTitle>
        </div>
        <div className="hidden gap-2 md:flex">
          {[
            [-1, 'left', 'Datas anteriores'],
            [1, 'right', 'Próximas datas'],
          ].map(([d, icon, label]) => (
            <button key={icon} type="button" onClick={() => scroll(d)} aria-label={label} className="flex size-[38px] items-center justify-center rounded-full border border-ink-800 hover:bg-body-3">
              <Ico name={icon} />
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-5">
        <div ref={railRef} className="uhuu-scroll flex snap-x gap-3 overflow-x-auto pb-3" role="listbox" aria-label="Sessões disponíveis">
          <button
            type="button"
            onClick={() => setCalendar((v) => !v)}
            aria-expanded={calendar}
            // snap-start: sem ele o encaixe da rolagem pulava este botão e o trilho começava no Passaporte, escondendo-o
            className="flex w-[64px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-xl border border-line bg-white px-1 py-3 text-ink hover:border-brand"
          >
            <Ico name="calendar" className="size-5" />
            <span className="text-center font-ui text-[10px] leading-3 text-brand">Selecionar data</span>
          </button>
          {SESSIONS.map((s) => {
            const active = s.id === selected
            const n = counts[s.id] || 0
            return (
              <button
                key={s.id}
                type="button"
                role="option"
                aria-selected={active}
                aria-label={`${s.dow} ${s.label}, ${s.soldOut ? 'esgotado' : s.time}${n ? `, ${n} no pedido` : ''}`}
                disabled={s.soldOut}
                onClick={() => onPick(s.id)}
                className={`flex shrink-0 snap-start flex-col items-start gap-1 rounded-xl border px-3 py-3 text-left transition ${s.kind === 'passaporte' ? 'w-[108px]' : 'w-[92px]'} ${
                  active ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-brand'
                } disabled:cursor-not-allowed disabled:bg-body-2 disabled:opacity-60 disabled:hover:border-line`}
              >
                {s.kind === 'passaporte' ? (
                  <span className={`rounded px-1.5 py-0.5 font-ui text-[10px] font-medium leading-3 ${active ? 'bg-white text-brand' : 'bg-brand text-white'}`}>Passaporte</span>
                ) : (
                  <span className={`font-ui text-xs font-medium leading-4 ${active ? 'text-white' : 'text-ink-2'}`}>{s.dow}</span>
                )}
                {/* Pedido de 10/12: o dia tem mais destaque que o horário */}
                <span className={`mt-0.5 text-lg font-bold leading-6 ${active ? 'text-white' : s.soldOut ? 'text-ink-3' : 'text-ink'}`}>{s.label}</span>
                <span className={`font-ui text-sm font-medium leading-5 ${active ? 'text-white' : s.soldOut ? 'text-ink-3' : 'text-brand'}`}>{s.soldOut ? 'Esgotado' : s.time}</span>
                {n > 0 && (
                  <span className={`mt-0.5 rounded-full px-1.5 font-ui text-[10px] font-semibold leading-4 ${active ? 'bg-white text-brand' : 'bg-brand-0 text-brand'}`}>{n} no pedido</span>
                )}
              </button>
            )
          })}
        </div>
        {calendar && <CalendarPopover selected={selected} onPick={(id) => (setCalendar(false), onPick(id))} onClose={() => setCalendar(false)} />}
      </div>
    </Card>
  )
}

/** Calendário de novembro/2026 com as datas disponíveis (Figma 8529:121216). */
function CalendarPopover({ selected, onPick, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const onDown = (e) => !ref.current?.contains(e.target) && onClose()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  const first = new Date(2026, 10, 1).getDay()
  const byDay = Object.fromEntries(SESSIONS.filter((s) => s.kind === 'data').map((s) => [Number(s.id.slice(-2)), s]))
  const cells = [...Array(first).fill(null), ...Array.from({ length: 30 }, (_, i) => i + 1)]
  return (
    <div ref={ref} className="absolute left-0 top-full z-20 mt-2 w-[300px] rounded-2xl border border-line bg-white p-4 shadow-xl" role="dialog" aria-label="Calendário de sessões">
      <p className="text-center text-base font-bold text-ink">Novembro 2026</p>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center font-ui text-[11px] text-ink-3">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
        {cells.map((d, i) => {
          const s = d && byDay[d]
          if (!d) return <span key={i} />
          const ok = s && !s.soldOut
          return (
            <button
              key={i}
              type="button"
              disabled={!ok}
              onClick={() => onPick(s.id)}
              aria-label={ok ? `${d} de novembro, ${s.time}` : `${d} de novembro, indisponível`}
              className={`flex aspect-square items-center justify-center rounded-full text-sm ${
                s?.id === selected ? 'bg-brand font-bold text-white' : ok ? 'font-semibold text-ink hover:bg-brand-0' : 'text-ink-4'
              } ${s?.soldOut ? 'line-through' : ''}`}
            >
              {d}
            </button>
          )
        })}
      </div>
      <p className="mt-3 font-ui text-[11px] text-ink-3">Datas em destaque têm sessão às 20:30.</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Modalidade: "Como você quer comprar?" (sempre aberta)               */
/* ------------------------------------------------------------------ */
function ModalityPicker({ session, selected, onPick }) {
  const open = SECTORS.filter((s) => !s.soldOut)
  const individualFrom = Math.min(...open.map((s) => minFare(s, session)))
  // Figma 10376:152167: Ingresso só com título e preço; Combo com chamada e selo "Até 50% OFF" no lugar do preço
  // (os combos do protótipo dão 60% a 80% de desconto sobre 5 inteiras, então "até 50%" é verdadeiro).
  // Ingressos individuais primeiro, Ingressos em grupo em segundo (nomes pedidos em 10/12)
  const opts = [
    { id: 'individual', title: 'Ingressos individuais', from: individualFrom, icon: 'ticket', on: 'bg-brand', iconIdle: 'bg-brand-0 text-brand', iconOn: 'bg-brand-0 text-brand' },
    { id: 'combo', title: 'Ingressos em grupo', desc: 'Garante vantagens especiais', off: 50, tag: 'Limitado', icon: 'ticketStar', on: 'bg-combo', iconIdle: 'bg-combo-0 text-combo', iconOn: 'bg-combo-0 text-combo' },
  ]
  return (
    <Card className="modalidades">
      <CardTitle>Como você quer comprar?</CardTitle>
      {/* Lado a lado só quando o bloco comporta as duas opções sem apertar o texto (ver .modalidades em index.css) */}
      <div className="modalidades-grid mt-6" role="radiogroup" aria-label="Modalidade do ingresso">
        {opts.map((o) => {
          const on = selected === o.id
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPick(o.id)}
              className={`modalidade relative rounded-[14px] border p-3 text-left sm:p-4 transition ${on ? `${o.on} border-transparent text-white` : 'border-line bg-body text-ink hover:border-ink-4'}`}
            >
              {/* Tag de escassez sobre a borda de cima (Figma 10470:208301: pílula preta, 8px da esquerda, 9px acima) */}
              {o.tag && (
                <span className="absolute -top-[9px] left-2 rounded-full bg-ink px-[5.5px] py-px font-ui text-[10px] font-medium leading-4 text-white">{o.tag}</span>
              )}
              <span className="modalidade-linha">
              <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${on ? o.iconOn : o.iconIdle}`}>
                <Ico name={o.icon} className="size-6" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="block text-base font-semibold leading-6">{o.title}</span>
                {o.desc && <span className={`block font-ui text-xs leading-4 ${on ? 'text-white' : 'text-ink-3'}`}>{o.desc}</span>}
              </span>
              {o.off ? (
                // Selo de desconto: fundo lilás com texto roxo; selecionado, fundo branco
                <span className={`modalidade-preco !items-center rounded-lg p-2 text-center text-combo ${on ? 'bg-white' : 'bg-combo-0'}`}>
                  <span className="font-ui text-xs font-medium leading-4">Até</span>
                  <span className="whitespace-nowrap text-lg font-bold leading-[22px]">{o.off}% OFF</span>
                </span>
              ) : (
                <span className={`modalidade-preco ${on ? 'text-white' : ''}`}>
                  <span className={`font-ui text-[10px] font-medium leading-4 ${on ? '' : 'text-ink-3'}`}>A partir de</span>
                  <span className="text-sm font-semibold leading-5">{brl(o.from)}</span>
                  {/* Figma usa 8px; 10px para continuar legível */}
                  <span className={`font-ui text-[10px] leading-4 ${on ? 'text-white' : 'text-ink-3'}`}>+taxa {brl(o.from * SERVICE_FEE)}</span>
                </span>
              )}
              </span>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

/** "Visualizar mapa" (celular e tablet): abre o pop-up com o mapa referencial do evento. */
// Oculto no desktop (lá o mapa e o botão "Visualizar mapa" ficam na coluna direita); no celular e no tablet continua
const MapButton = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-2 rounded-full lg:hidden border border-brand px-4 py-[10px] font-ui text-[15px] font-semibold leading-none text-brand hover:border-brand-700 hover:text-brand-700"
  >
    Visualizar mapa
    {/* Ícone "map" do Figma 9961:42076 (mapa dobrado), no lugar do pin: é um mapa de setores, não a localização */}
    <svg viewBox="0 0 14 14" aria-hidden className="size-[14px] fill-current">
      <path d="M8.548 2.905 5.631 1.884a1.18 1.18 0 0 0-.758-.006l-2.328.782a1.17 1.17 0 0 0-.793 1.108v6.913c0 .822.822 1.382 1.587 1.085l1.709-.665a.6.6 0 0 1 .402-.006l2.917 1.021c.245.087.513.087.758.006l2.328-.782a1.17 1.17 0 0 0 .793-1.108V3.319c0-.823-.822-1.383-1.587-1.085l-1.709.665a.6.6 0 0 1-.403.006ZM8.752 11.019l-3.5-1.231V2.98l3.5 1.231v6.808Z" />
    </svg>
  </button>
)

/* ------------------------------------------------------------------ */
/* Setores (ingresso individual): "Escolha onde você quer ficar"       */
/* ------------------------------------------------------------------ */
function Sectors({ order, dispatch, session, onMap, progress = null }) {
  // Ícone de informação: o que cada setor tem e cobre (pedido do diretor em 10/12)
  const [info, setInfo] = useState(null)
  const countOf = (s) => {
    const k = keyOf(order.sessionId, s.id)
    return s.kind === 'assento' ? (order.seats[k] || []).length : Object.values(order.qty[k] || {}).reduce((a, n) => a + n, 0)
  }
  // Setores soltos e grupos (ex.: Camarotes) na ordem em que aparecem; esgotados sempre por último
  const items = []
  for (const s of SECTORS) {
    if (!s.group) items.push({ sector: s, soldOut: s.soldOut })
    else if (!items.some((i) => i.group?.id === s.group)) {
      const members = SECTORS.filter((x) => x.group === s.group)
      items.push({ group: SECTOR_GROUPS[s.group], members, soldOut: members.every((m) => m.soldOut) })
    }
  }
  const ordered = [...items.filter((i) => !i.soldOut), ...items.filter((i) => i.soldOut)]
  const body = (s) =>
    s.kind === 'assento' ? <SeatBody sector={s} order={order} dispatch={dispatch} session={session} nested /> : <FreeBody sector={s} order={order} dispatch={dispatch} session={session} />
  const hint = progress && <CourtesyHint progress={progress} onRestore={() => dispatch({ type: 'courtesy', on: true })} />
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Eyebrow>Setores</Eyebrow>
          <CardTitle className="mt-2">Escolha onde você quer ficar</CardTitle>
        </div>
        <MapButton onClick={onMap} />
      </div>
      {/* Com um setor aberto, o aviso aparece dentro dele (perto dos botões +); aqui só quando nenhum está aberto */}
      {progress && !order.open && <CourtesyHint progress={progress} onRestore={() => dispatch({ type: "courtesy", on: true })} className="mt-4" />}

      <ul className="mt-6 flex flex-col gap-4">
        {ordered.map((it) => {
          if (it.group) {
            const g = it.group
            const memberOpen = it.members.find((m) => m.id === order.open)
            const open = !it.soldOut && (order.open === g.id || !!memberOpen)
            const avail = it.members.filter((m) => !m.soldOut)
            const count = it.members.reduce((a, m) => a + countOf(m), 0)
            return (
              <li key={g.id} id={`item-${g.id}`} className={`scroll-mt-28 rounded-[20px] transition-[padding,background-color] ${open ? 'border border-line bg-body-2 p-2 md:p-3' : ''}`}>
                <SectorRow
                  sector={{ ...g, soldOut: it.soldOut }}
                  price={avail.length ? Math.min(...avail.map((m) => minFare(m, session))) : 0}
                  priceLabel="A partir de"
                  sub={`${avail.length} de ${it.members.length} disponíveis`}
                  open={open}
                  onToggle={() => dispatch({ type: 'open', id: memberOpen ? memberOpen.id : g.id })}
                  onInfo={() => setInfo(g)}
                  count={count}
                />
                <Collapse open={open} className="flex flex-col gap-2 pt-2">
                  {[...avail, ...it.members.filter((m) => m.soldOut)].map((m) => {
                    const subOpen = order.open === m.id
                    const quantities = order.qty[keyOf(order.sessionId, m.id)]
                    const selectedFare = faresFor(m, session).find((fare) => quantities?.[fare.id] > 0)
                    return (
                      <div key={m.id} id={`item-${m.id}`} className="scroll-mt-28">
                        <SectorRow
                          sector={m}
                          session={session}
                          price={selectedFare?.price}
                          priceLabel={selectedFare ? '' : 'A partir de'}
                          sub={`Valor do camarote inteiro, para até ${m.capacity} pessoas`}
                          small
                          open={subOpen}
                          onToggle={() => dispatch({ type: 'open', id: subOpen ? g.id : m.id })}
                          count={countOf(m)}
                        />
                        <Collapse open={subOpen && !m.soldOut} className="flex flex-col gap-2 pt-2">
                          {body(m)}
                        </Collapse>
                      </div>
                    )
                  })}
                </Collapse>
              </li>
            )
          }
          const s = it.sector
          const open = !s.soldOut && order.open === s.id
          return (
            // Pedido de 10/12: aberto, o setor e as tarifas ficam juntos num mesmo bloco cinza (proximidade gera relação)
            <li key={s.id} id={`item-${s.id}`} className={`scroll-mt-28 rounded-[20px] transition-[padding,background-color] ${open ? 'border border-line bg-body-2 p-2 md:p-3' : ''}`}>
              <SectorRow sector={s} session={session} open={open} onToggle={() => dispatch({ type: 'open', id: s.id })} onInfo={s.info ? () => setInfo(s) : undefined} count={countOf(s)} />
              {/* Abre e recolhe com animação (Collapse) */}
              <Collapse open={open} className="flex flex-col gap-2 pt-2">
                {body(s)}
                {/* Cortesia automática: o aviso acompanha quem está escolhendo dentro do setor */}
                {hint}
              </Collapse>
            </li>
          )
        })}
      </ul>
      <SectorInfoDialog sector={info} onClose={() => setInfo(null)} />
    </Card>
  )
}

/** Detalhes do setor: o que tem e o que cobre (abre pelo ícone de informação). */
function SectorInfoDialog({ sector, onClose }) {
  return (
    <Dialog open={!!sector} onClose={onClose} labelledBy="setor-info-titulo">
      {sector && (
        <>
          <div className="flex items-start justify-between gap-4">
            <div>
              <Eyebrow>Sobre o setor</Eyebrow>
              <h2 id="setor-info-titulo" className="mt-2 text-2xl font-bold leading-tight text-ink">{sector.name}</h2>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink hover:bg-body-2">
              <Ico name="close" className="size-6" />
            </button>
          </div>
          <ul className="mt-5 flex flex-col gap-3">
            {sector.info.map((t) => (
              <li key={t} className="flex items-start gap-3 font-ui text-sm leading-5 text-ink-2">
                <Ico name="checkRound" className="mt-0.5 size-4 text-brand" />
                {t}
              </li>
            ))}
            {sector.restriction && (
              <li className="flex items-start gap-3 font-ui text-sm leading-5 text-ink-2">
                <Ico name="closeRound" className="mt-0.5 size-4 text-danger" />
                {sector.restriction}
              </li>
            )}
          </ul>
          <button type="button" onClick={onClose} className="mt-6 w-full rounded-full bg-brand py-3 font-ui text-[15px] font-semibold text-white hover:brightness-110">
            Entendi
          </button>
        </>
      )}
    </Dialog>
  )
}

/**
 * Linha do setor. O botão que abre e recolhe cobre a linha inteira; o ícone de informação fica por cima
 * dele (botão separado), porque um botão não pode ficar dentro de outro.
 */
function SectorRow({ sector, session, open, onToggle, onInfo, count, price, priceLabel = 'Ingresso a partir de', sub, small = false }) {
  const icon = sector.kind === 'assento' ? 'seat' : sector.kind === 'camarote' || sector.id === 'camarotes' ? 'star' : 'ticket'
  const disabled = sector.soldOut
  const value = price ?? minFare(sector, session)
  const showStartingPrice = Boolean(priceLabel)
  return (
    <div
      className={`relative flex w-full items-center gap-3 rounded-2xl border px-4 text-left transition md:gap-4 ${small ? 'py-2.5' : 'py-3'} ${
        disabled ? 'border-line bg-body-2' : open ? 'border-brand bg-white ring-1 ring-brand' : 'border-line bg-white hover:border-ink-4'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        aria-expanded={disabled ? undefined : open}
        aria-label={`${sector.name}${disabled ? ', esgotado' : ''}`}
        className="absolute inset-0 rounded-2xl disabled:cursor-not-allowed"
      />
      {/* No celular o ícone fica oculto para sobrar espaço ao nome e ao preço (Figma 9986:126801) */}
      <span className="pointer-events-none contents">
        <Ico name={icon} className={`hidden md:block ${small ? 'size-5' : 'size-6'} ${disabled ? 'text-ink-4' : 'text-ink'}`} />
      </span>
      <span className="pointer-events-none min-w-0 flex-1">
        {/* Só "Assento marcado" tem selo (Figma 9212:119244); setor livre fica sem, e a linha só aparece se houver selo ou seleção */}
        {(sector.badge || count > 0) && (
          <span className="mb-1 flex flex-wrap items-center gap-2">
            {sector.badge && <Badge tone={disabled ? 'muted' : 'brand'}>{sector.badge}</Badge>}
            {count > 0 && <span className="whitespace-nowrap rounded-full bg-brand-0 px-2 py-0.5 font-ui text-[10px] font-semibold text-brand">{count} selecionado{count > 1 ? 's' : ''}</span>}
          </span>
        )}
        <span className={`block break-words ${small ? 'text-base' : 'text-lg'} font-semibold leading-6 ${disabled ? 'text-ink-3' : 'text-ink'}`}>
          {sector.name}
          {onInfo && (
            <button
              type="button"
              onClick={onInfo}
              aria-haspopup="dialog"
              aria-label={`Informações sobre o setor ${sector.name}`}
              className="pointer-events-auto relative z-10 -my-1 ml-1 inline-flex size-7 items-center justify-center rounded-full align-middle text-ink-3 hover:bg-body-3 hover:text-ink"
            >
              <Ico name="info" className="size-[18px]" />
            </button>
          )}
        </span>
        <span className="block font-ui text-xs leading-4 text-ink-3">{sub ?? lotLabel(sector)}</span>
      </span>
      {disabled ? (
        <span className="pointer-events-none rounded-full bg-ink-2 px-6 py-1 font-ui text-[11px] font-medium text-white">Esgotado</span>
      ) : (
        <>
          {/* Coluna de preço limitada: quando aperta, quem quebra é o "+taxa a partir de", não o nome do setor nem as tags */}
          <span className="pointer-events-none flex min-w-0 max-w-[36%] flex-col items-end text-right">
            {showStartingPrice && <span className="font-ui text-[11px] text-ink-3">{priceLabel}</span>}
            <span className={`${small ? 'text-base' : 'text-lg'} font-bold leading-6 text-brand`}>{brl(value)}</span>
            <Fee value={value} from={showStartingPrice} />
          </span>
          <span className="pointer-events-none flex size-9 items-center justify-center rounded-full bg-body-3 text-ink">
            <Ico name="expand" className={`size-5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </span>
        </>
      )}
    </div>
  )
}

/**
 * Validação do titular de 1 ingresso com benefício (Figma "Validação de benefício"), dentro da própria tarifa
 * ou do assento. Os campos dependem do benefício: Banrisul só o código; Bradesco código, nome, e-mail e CPF.
 * "Validar e adicionar" só põe o ingresso no pedido quando o titular é validado.
 */
function HolderForm({ validator, used, onValid, autoFocus = false }) {
  const v = VALIDATORS[validator]
  const id = useId()
  const [form, setForm] = useState({})
  const [errors, setErrors] = useState({})
  const first = useRef(null)
  const box = useRef(null)
  // Recém-adicionado: no desktop já põe o cursor no campo; no celular só rola até ele (abrir o teclado
  // sozinho cobria a tela). O teclado abre quando a pessoa toca no campo.
  useEffect(() => {
    if (!autoFocus) return
    const desktop = window.matchMedia('(min-width: 768px)').matches
    const t = setTimeout(() => {
      box.current?.scrollIntoView({ behavior: 'smooth', block: desktop ? 'nearest' : 'center' })
      if (desktop) first.current?.focus({ preventScroll: true })
    }, 60)
    return () => clearTimeout(t)
  }, [autoFocus])
  const set = (f, value) => {
    setForm((x) => ({ ...x, [f]: f === 'cpf' ? maskCpf(value) : value }))
    if (errors[f]) setErrors((e) => ({ ...e, [f]: undefined }))
  }
  // Segurança (pedido de 11/12): validar o código exige login, para ninguém ficar testando códigos sem conta.
  // Os campos preenchidos ficam guardados; depois de entrar, a validação segue sozinha.
  const { user } = useAuth()
  const submit = (e) => {
    e.preventDefault()
    if (!user) return openLogin(validate)
    validate()
  }
  const validate = () => {
    const r = checkHolder(validator, form, used)
    if (r.errors) {
      setErrors(r.errors)
      // Leva o foco ao primeiro campo com erro
      const bad = v.fields.find((f) => r.errors[f])
      document.getElementById(`${id}-${bad}`)?.focus()
      return
    }
    onValid(r.holder)
  }
  const many = v.fields.length > 1
  const field = (f, i) => {
    const cfg = HOLDER_FIELDS[f]
    const err = errors[f]
    return (
      <div key={f} className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={`${id}-${f}`} className="font-ui text-sm text-ink-2">
          {cfg.label}
        </label>
        <input
          ref={i === 0 ? first : undefined}
          id={`${id}-${f}`}
          type={cfg.type || 'text'}
          inputMode={cfg.inputMode}
          autoComplete={cfg.autoComplete}
          spellCheck={false}
          placeholder={cfg.placeholder}
          value={form[f] || ''}
          onChange={(e) => set(f, e.target.value)}
          aria-invalid={!!err}
          aria-describedby={err ? `${id}-${f}-e` : undefined}
          className={`h-11 w-full rounded-lg border bg-white px-3 font-ui text-sm text-ink outline-none placeholder:text-ink-4 focus:border-brand ${err ? 'border-danger text-danger' : 'border-line'}`}
        />
        {err && (
          <p id={`${id}-${f}-e`} className="font-ui text-xs text-danger" aria-live="polite">
            {err}
          </p>
        )}
      </div>
    )
  }
  const loginHint = !user && (
    <p className="mt-3 flex items-center gap-2 font-ui text-xs leading-4 text-ink-2">
      <Ico name="lock" className="size-4 shrink-0 text-ink-3" />
      Por segurança, a validação do código é feita com a sua conta Uhuu.
    </p>
  )
  const label = user ? 'Validar e adicionar' : 'Entrar e validar'
  return (
    <form ref={box} onSubmit={submit} noValidate className="scroll-mt-28 rounded-xl bg-body-2 p-3 md:p-4" aria-label={`Validar ${v.name}`}>
      {many ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">{v.fields.map(field)}</div>
          <button type="submit" className="h-11 self-stretch rounded-full bg-brand px-6 font-ui text-sm font-semibold text-white hover:brightness-110 md:self-end">
            {label}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 md:flex-row md:items-start">
          <div className="min-w-0 flex-1">{field('code', 0)}</div>
          <button type="submit" className="h-11 shrink-0 rounded-full bg-brand px-6 font-ui text-sm font-semibold text-white hover:brightness-110 md:mt-[26px]">
            {label}
          </button>
        </div>
      )}
      {loginHint}
    </form>
  )
}

/**
 * Ingresso com benefício no pedido, aguardando a validação (setor livre). Igual ao assento pendente:
 * borda amarela, "Validação pendente" e a lixeira para desistir (no lugar do antigo X).
 */
function PendingTicket({ id, title, onRemove, children }) {
  return (
    <div data-pending-holder={id} className="scroll-mt-28 rounded-xl border border-alert bg-white ring-2 ring-alert/15">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{title}</span>
          <span className="block font-ui text-xs font-semibold text-alert">Validação pendente</span>
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remover ${title}`}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-danger text-danger hover:bg-[#fef2f2]"
        >
          <Ico name="trash" className="size-4" />
        </button>
      </div>
      <div className="px-3 pb-3">{children}</div>
    </div>
  )
}

/** Ingresso com benefício já validado: "Ingresso · CPF final 8909". */
const HolderBadge = ({ holder }) => (
  <p className="flex items-center gap-2 rounded-lg bg-[#f0fdf4] px-3 py-2 font-ui text-xs text-ink-2">
    <Ico name="checkCircle" className="size-4 shrink-0 text-success" />
    Ingresso · {holder.label}
  </p>
)

/* Setor livre (pista / sem assento) */
function FreeBody({ sector, order, dispatch, session }) {
  const titleId = useId()
  const fares = faresFor(sector, session)
  const hasMultipleFares = fares.length > 1
  const k = keyOf(order.sessionId, sector.id)
  const q = order.qty[k] || {}
  const room = roomIn(order, sector.id)
  // Ingresso pendente recém-adicionado: só ele rola até o campo (os demais já estavam na tela)
  const [fresh, setFresh] = useState(null)

  return (
    <section aria-labelledby={hasMultipleFares ? titleId : undefined} className="flex flex-col gap-2">
      {hasMultipleFares && (
        <h3 id={titleId} className="px-1 pt-2 text-base font-semibold leading-5 text-ink">
          Tipos de ingresso
        </h3>
      )}
      <ul className="divide-y divide-line rounded-xl border border-line bg-white">
        {fares.map((f) => {
          const n = q[f.id] || 0
          const holders = f.validator ? (order.holders[`${k}|${f.id}`] || []).slice(0, n) : []
          // Com um ingresso pendente nesta tarifa, o + espera a validação (um titular por vez)
          const open = holders.some((h) => !h)
          const change = (v) => {
            if (f.validator && v > n) {
              setFresh(`${k}|${f.id}#${n}`)
              return dispatch({ type: 'benefitAdd', sector: sector.id, fare: f.id })
            }
            dispatch({ type: 'qty', sector: sector.id, fare: f.id, n: v })
          }
          return (
            <li key={f.id} className={`first:rounded-t-xl last:rounded-b-xl transition-colors ${n > 0 || open ? 'bg-[#fffbfd]' : ''}`}>
              {/* Celular (Figma 9986:126783): tarifa e preço na mesma linha, quantidade abaixo à direita, sem ícone */}
              <div className="flex flex-col items-end gap-2 p-3 md:flex-row md:items-center md:gap-3 md:p-4">
                <Ico name="ticket" className="hidden size-6 text-ink md:block" />
                <div className="flex w-full min-w-0 flex-1 items-start gap-3 md:items-center">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="text-sm font-bold leading-5 text-ink md:text-base md:font-semibold">{f.name}</p>
                    {f.desc && <p className="text-xs leading-4 text-ink-2 md:font-ui md:text-ink-3">{f.desc}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                    <p className="text-sm font-bold leading-5 text-ink">{brl(f.price)}</p>
                    <Fee value={f.price} as="p" />
                  </div>
                </div>
                <Stepper label={f.name} value={n} canAdd={room > 0 && !open} onChange={change} />
              </div>
              {holders.length > 0 && (
                <div className="flex flex-col gap-2 px-3 pb-3 md:px-4 md:pb-4">
                  {holders.map((h, i) =>
                    h ? (
                      <HolderBadge key={h.key} holder={h} />
                    ) : (
                      <PendingTicket
                        key={`p${i}`}
                        id={`${k}|${f.id}#${i}`}
                        title={`${i + 1}º ingresso · ${f.name}`}
                        onRemove={() => dispatch({ type: 'removeLine', key: k, fare: f.id, holder: i })}
                      >
                        <HolderForm
                          validator={f.validator}
                          used={usedHolders(order)}
                          autoFocus={fresh === `${k}|${f.id}#${i}`}
                          onValid={(holder) => {
                            dispatch({ type: 'holderSet', sector: sector.id, fare: f.id, index: i, holder })
                            setFresh(null)
                          }}
                        />
                      </PendingTicket>
                    ),
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <Note className="px-1 pt-1">{sector.kind === 'camarote' ? 'Um camarote por pedido, em cada data.' : `Limite de ${SECTOR_LIMIT} ingressos por pedido neste setor, em cada data.`}</Note>
    </section>
  )
}

/* Mapa de assentos (compartilhado entre ingresso individual e combo) */
function SeatMap({ sector, occupied, selected, full, onToggle, hint, fareFor }) {
  // Com `fareFor`, clicar no assento abre o balão de tarifas dentro do mapa (estilo seats.io).
  const wrap = useRef(null)
  const rail = useRef(null)
  const [pop, setPop] = useState(null) // { id, x, y, above }
  const click = (id, e) => {
    if (!fareFor) return onToggle(id)
    const w = wrap.current.getBoundingClientRect()
    const b = e.currentTarget.getBoundingClientRect()
    const x = Math.min(Math.max(b.left + b.width / 2 - w.left, 152), w.width - 152)
    // Abre para cima quando o assento está na metade de baixo do mapa
    const above = b.top - w.top > w.height / 2
    setPop({ id, x, y: above ? b.top - w.top - 8 : b.bottom - w.top + 8, above })
  }
  useEffect(() => {
    if (!pop) return
    const close = () => setPop(null)
    const r = rail.current
    r?.addEventListener('scroll', close, { passive: true })
    window.addEventListener('resize', close)
    return () => {
      r?.removeEventListener('scroll', close)
      window.removeEventListener('resize', close)
    }
  }, [pop])
  return (
    <div ref={wrap} className="relative rounded-2xl border border-line bg-white p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-semibold text-ink">{sector.name}</p>
        <p className="font-ui text-xs text-ink-3">{hint}</p>
      </div>
      <div className="mt-4 rounded-md bg-ink-dark py-2 text-center font-ui text-xs font-semibold uppercase text-white">Palco</div>
      <div ref={rail} className="no-scrollbar mt-5 overflow-x-auto">
        <div className="mx-auto flex w-max flex-col gap-3" role="grid" aria-label={`Mapa de assentos — ${sector.name}`}>
          {SEAT_ROWS.map((row) => (
            <div key={row[0]} role="row" className="flex items-end gap-2 md:gap-3">
              <span className="w-4 pb-5 font-ui text-xs font-semibold text-ink-3" aria-hidden>
                {row[0][0]}
              </span>
              {row.map((id, i) => {
                const taken = occupied.has(id)
                const isSel = selected.has(id)
                const blocked = taken || (!isSel && full)
                return (
                  <div key={id} role="gridcell" className={`flex flex-col items-center gap-1 ${i === 4 ? 'ml-3 md:ml-5' : ''}`}>
                    <button
                      type="button"
                      onClick={(e) => click(id, e)}
                      disabled={blocked}
                      aria-pressed={isSel}
                      aria-haspopup={fareFor ? 'dialog' : undefined}
                      aria-expanded={fareFor ? pop?.id === id : undefined}
                      aria-label={`Assento ${id}${taken ? ', ocupado' : isSel ? ', selecionado' : ', disponível'}`}
                      className={`flex size-8 items-center justify-center rounded-md border transition md:size-9 ${
                        isSel
                          ? 'border-brand bg-brand text-white'
                          : taken
                            ? 'cursor-not-allowed border-body-3 bg-body-3 text-ink-4'
                            : full
                              ? 'cursor-not-allowed border-line bg-white text-ink-4'
                              : 'border-ink-4 bg-white text-ink hover:border-brand hover:text-brand'
                      }`}
                    >
                      <Ico name="seat" className="size-4" />
                    </button>
                    <span className={`font-ui text-[10px] ${isSel && fareFor?.(id) ? 'font-semibold text-brand' : 'text-ink-3'}`}>{isSel && fareFor?.(id) ? fareFor(id).short : id}</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-6 font-ui text-xs text-ink-3">
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm border border-ink-4 bg-white" /> Disponível
        </span>
        <span className="flex items-center gap-1.5 text-brand">
          <i className="size-2.5 rounded-sm bg-brand" /> Selecionado
        </span>
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-ink-3" /> Ocupado
        </span>
      </div>
      {pop && fareFor && (
        <FarePopover
          sector={sector}
          seat={pop.id}
          current={selected.has(pop.id) ? fareFor(pop.id)?.id : null}
          fares={fareFor.fares}
          style={{ left: pop.x, top: pop.y, transform: `translate(-50%, ${pop.above ? '-100%' : '0'})` }}
          onPick={(fare) => (fareFor.pick(pop.id, fare), setPop(null))}
          onRemove={selected.has(pop.id) ? () => (onToggle(pop.id), setPop(null)) : null}
          onClose={() => setPop(null)}
        />
      )}
    </div>
  )
}

/** Balão de tarifas do assento (referência seats.io): seção, linha e assento + lista de tarifas. */
function FarePopover({ sector, seat, current, fares, style, onPick, onRemove, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.querySelector('[role=radio]')?.focus()
    const onDown = (e) => !ref.current?.contains(e.target) && !e.target.closest?.('[role=gridcell]') && onClose()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [seat, onClose])
  const cell = (label, value) => (
    <div className="flex flex-col items-center justify-center px-3 py-2 text-center">
      <span className="font-ui text-[9px] font-medium uppercase tracking-wide text-ink-3">{label}</span>
      <span className="text-base font-bold leading-tight text-ink">{value}</span>
    </div>
  )
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Tarifa do assento ${seat}`}
      style={style}
      className="absolute z-30 w-[288px] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_12px_32px_rgba(0,0,0,0.18)]"
    >
      <div className="grid grid-cols-[1fr_auto_auto] divide-x divide-line border-b border-line">
        {cell('Seção', sector.name)}
        {cell('Linha', seat[0])}
        {cell('Assento', seat.slice(1))}
      </div>
      <p className="bg-body-2 px-4 py-2 font-ui text-xs font-semibold text-brand">Escolha a tarifa</p>
      <div className="flex max-h-[220px] flex-col gap-2 overflow-y-auto bg-body-2 px-3 pb-3" role="radiogroup" aria-label="Tarifas">
        {fares.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={current === f.id}
            onClick={() => onPick(f.id)}
            className={`flex items-center justify-between gap-3 rounded-xl border bg-white px-3 py-3 text-left transition hover:border-brand focus-visible:border-brand focus-visible:outline-none ${
              current === f.id ? 'border-brand ring-1 ring-brand' : 'border-line'
            }`}
          >
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight text-ink">{f.name}</span>
              {f.validator && <span className="mt-0.5 block font-ui text-[10px] text-ink-3">Pede código validador</span>}
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <span className="text-sm font-bold text-ink">{brl(f.price)}</span>
              <Fee value={f.price} />
            </span>
          </button>
        ))}
      </div>
      <div className="flex gap-2 border-t border-line bg-white p-3">
        {onRemove && (
          <button type="button" onClick={onRemove} className="flex-1 rounded-full border border-danger py-2 font-ui text-sm font-semibold text-danger hover:bg-[#fef2f2]">
            Remover
          </button>
        )}
        <button type="button" onClick={onClose} className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-ink-3 py-2 font-ui text-sm font-semibold text-white hover:bg-ink-2">
          <Ico name="close" className="size-4" /> Cancelar
        </button>
      </div>
    </div>
  )
}

function SeatChips({ ids, onRemove }) {
  return (
    <div className="flex flex-wrap gap-2">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => onRemove(id)}
          aria-label={`Remover assento ${id}`}
          className="group flex items-center gap-1.5 rounded-full border border-brand bg-white px-3 py-1 font-ui text-xs font-semibold text-ink hover:bg-brand-0"
        >
          <Ico name="seat" className="size-3.5" />
          {id}
          <Ico name="close" className="size-3.5 text-ink-3 group-hover:text-brand" />
        </button>
      ))}
    </div>
  )
}

/**
 * Assento marcado em 2 passos (Figma 9802:105313, usado no Guns N'Roses): primeiro escolhe os lugares no mapa,
 * depois define a tarifa de cada um na lista abaixo ("Defina a tarifa · Classificação pendente").
 */
function SeatFirstBody({ sector, order, dispatch, session }) {
  const k = keyOf(order.sessionId, sector.id)
  const fares = faresFor(sector, session)
  const mine = order.seats[k] || []
  const occupied = new Set([...occupiedFor(order.sessionId), ...takenElsewhere(order, sector.id, k)])
  const toggle = (seat) => dispatch({ type: 'seat', sector: sector.id, seat })
  // Assentos que viraram cortesia automática: não precisam de tarifa
  const free = deriveOrder(order).courtesySeats
  const isFree = (s) => free.has(`${k}:${s.id}`)
  const fareOf = (s) => (isFree(s) ? null : fares.find((f) => f.id === s.fare))
  const defined = mine.filter((s) => s.fare || isFree(s)).length
  // Assento com as tarifas abertas: o escolhido pela pessoa ou, se ele virou cortesia, o próximo pendente
  const openSel = mine.find((s) => s.id === order.openSeat)
  const openId = openSel && !isFree(openSel) ? openSel.id : openSel ? mine.find((s) => !s.fare && !isFree(s))?.id : null
  return (
    <div className="flex flex-col gap-3">
      <InfoBanner>Escolha seus assentos diretamente no mapa. Você poderá definir o tipo de ingresso para cada lugar em seguida.</InfoBanner>
      <div className="flex flex-col gap-4 rounded-2xl border border-line bg-body-2 p-3 md:p-4">
        <SeatMap
          sector={sector}
          occupied={occupied}
          selected={new Set(mine.map((s) => s.id))}
          full={mine.length >= SECTOR_LIMIT}
          onToggle={toggle}
          hint={`Selecione até ${SECTOR_LIMIT} assentos`}
        />
        {mine.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-base font-semibold text-ink">
                {mine.length} {mine.length === 1 ? 'assento selecionado' : 'assentos selecionados'}
              </p>
              <p className={`font-ui text-xs font-semibold ${defined === mine.length ? 'text-success' : 'text-brand'}`}>
                {defined} de {mine.length} {mine.length === 1 ? 'definido' : 'definidos'}
              </p>
            </div>
            {/* Lugares escolhidos em pílulas; tocar remove o assento */}
            <ul className="flex flex-wrap gap-2">
              {mine.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => toggle(s.id)}
                    aria-label={`Remover assento ${s.id}`}
                    className="flex items-center gap-1.5 rounded-full border border-brand bg-white px-3 py-1.5 font-ui text-xs font-semibold text-ink hover:bg-brand-0"
                  >
                    <Ico name="seat" className="size-4" />
                    {s.id}
                    <Ico name="close" className="size-3.5 text-ink-3" />
                  </button>
                </li>
              ))}
            </ul>
            {/* Um bloco por assento: pendente (laranja) até escolher a tarifa */}
            <ul className="flex flex-col gap-2">
              {mine.map((s) => {
                const f = fareOf(s)
                // Cortesia: bloco verde, "Grátis", sem escolha de tarifa
                if (isFree(s)) {
                  const ref = Math.min(...fares.map((x) => x.price))
                  return (
                    <li key={s.id} className="flex items-center gap-3 rounded-xl border-2 border-success/40 bg-[#f0fdf4] px-3 py-2.5">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-success font-ui text-sm font-semibold text-white">{s.id}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                          Cortesia
                          <span className="rounded bg-success px-1.5 py-px font-ui text-[10px] font-semibold text-white">Grátis</span>
                        </span>
                        <span className="block font-ui text-xs text-ink-3">Não precisa definir tarifa · <s>{brl(ref)}</s></span>
                      </span>
                    </li>
                  )
                }
                const open = openId === s.id
                return (
                  <li key={s.id} data-pending-fare={f ? undefined : s.id} className={`scroll-mt-28 rounded-xl border-2 bg-white ${f ? 'border-line' : 'border-orange ring-2 ring-orange/20'}`}>
                    <button
                      type="button"
                      onClick={() => dispatch({ type: 'openSeat', seat: s.id })}
                      aria-expanded={open}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
                    >
                      <span className={`flex size-11 shrink-0 items-center justify-center rounded-md font-ui text-sm font-semibold ${f ? 'bg-brand text-white' : 'bg-body-3 text-ink'}`}>{s.id}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-ink">{f ? f.name : 'Defina a tarifa'}</span>
                        <span className="block font-ui text-xs text-ink-3">{f ? `${brl(f.price)} +taxa ${brl(f.price * SERVICE_FEE)}` : 'Classificação pendente'}</span>
                      </span>
                      {f ? (
                        <span className="font-ui text-xs font-semibold text-brand">{open ? 'Fechar' : 'Trocar'}</span>
                      ) : (
                        <Ico name="warning" className="size-5 shrink-0 text-orange" />
                      )}
                    </button>
                    {f?.validator && !open && (
                      <div data-pending-holder={s.holder ? undefined : s.id} className="scroll-mt-28 px-3 pb-3">
                        {s.holder ? (
                          <HolderBadge holder={s.holder} />
                        ) : (
                          <HolderForm
                            validator={f.validator}
                            used={usedHolders(order, `${k}:${s.id}`)}
                            onValid={(holder) => dispatch({ type: 'seatHolder', sector: sector.id, seat: s.id, holder })}
                          />
                        )}
                      </div>
                    )}
                    {open && (
                      <div role="radiogroup" aria-label={`Tarifa do assento ${s.id}`} className="flex flex-col gap-2 border-t border-line px-3 py-3">
                        <p className="font-ui text-xs font-semibold text-ink-2">Selecione a tarifa do assento</p>
                        {fares.map((x) => {
                          const on = s.fare === x.id
                          return (
                            <button
                              key={x.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() => dispatch({ type: 'seatFare', sector: sector.id, seat: s.id, fare: x.id })}
                              className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${on ? 'border-brand ring-1 ring-brand' : 'border-line hover:border-ink-4'}`}
                            >
                              <span className={`size-4 shrink-0 rounded-full ${on ? 'border-[5px] border-brand' : 'border-2 border-ink-4'}`} aria-hidden />
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-ink">{x.name}</span>
                                <span className="block font-ui text-[11px] text-ink-3">{x.desc}</span>
                              </span>
                              <span className="text-right">
                                <span className="block text-sm font-semibold text-ink">{brl(x.price)}</span>
                                <span className="block font-ui text-[10px] text-ink-3">+taxa {brl(x.price * SERVICE_FEE)}</span>
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

/* Assento marcado, ingresso individual: a tarifa é escolhida no próprio mapa */
const SHORT = { inteira: 'Inteira', meia: 'Meia', banrisul: 'Banrisul', bradesco: 'Bradesco' }

function SeatBody({ sector, order, dispatch, session, nested = false }) {
  // Guns N'Roses: primeiro os lugares, depois a tarifa de cada um
  if (EVENT.seatsFirst) return <SeatFirstBody sector={sector} order={order} dispatch={dispatch} session={session} />
  const k = keyOf(order.sessionId, sector.id)
  const fares = faresFor(sector, session)
  const mine = order.seats[k] || []
  const occupied = new Set([...occupiedFor(order.sessionId), ...takenElsewhere(order, sector.id, k)])
  const toggle = (seat) => dispatch({ type: 'seat', sector: sector.id, seat })
  const fareOf = (id) => fares.find((f) => f.id === mine.find((s) => s.id === id)?.fare)
  const ready = mine.filter((s) => !(fareOf(s.id)?.validator && !s.holder)).length
  // Assentos que acabaram de ficar pendentes nesta renderização: só eles rolam até o campo do código
  const seen = useRef(null)
  const freshSeats = useRef(new Set())
  const pendingNow = mine.filter((s) => fareOf(s.id)?.validator && !s.holder).map((s) => s.id)
  if (seen.current) freshSeats.current = new Set(pendingNow.filter((id) => !seen.current.includes(id)))
  useEffect(() => {
    seen.current = pendingNow
  })

  const fareFor = Object.assign((id) => {
    const f = fareOf(id)
    return f && { ...f, short: SHORT[f.id] || f.name }
  }, { fares, pick: (seat, fare) => dispatch({ type: 'seatPick', sector: sector.id, seat, fare }) })

  return (
    <div className="flex flex-col gap-3">
      <InfoBanner>Clique em um assento disponível no mapa e escolha a tarifa (inteira, meia etc.) ali mesmo.</InfoBanner>
      <div className={`flex flex-col gap-4 rounded-2xl border border-line p-3 md:p-4 ${nested ? 'bg-white' : 'bg-body-2'}`}>
        <SeatMap
          sector={sector}
          occupied={occupied}
          selected={new Set(mine.map((s) => s.id))}
          full={mine.length >= SECTOR_LIMIT}
          onToggle={toggle}
          fareFor={fareFor}
          hint={`Selecione até ${SECTOR_LIMIT} assentos`}
        />
        {mine.length > 0 && (
          <div className="flex flex-col gap-3">
            {/* Assento com benefício só conta depois de validado (Figma "A4 aguardando validação") */}
            <p className="text-base font-semibold text-ink">
              {ready === 0 ? 'Assento aguardando validação' : `${ready} ${ready === 1 ? 'assento selecionado' : 'assentos selecionados'}`}
            </p>
            <ul className="flex flex-col gap-2">
              {mine.map((s) => {
                const f = fareOf(s.id)
                const pending = f?.validator && !s.holder
                return (
                  <li
                    key={s.id}
                    data-pending-holder={pending ? s.id : undefined}
                    className={`scroll-mt-28 rounded-xl border bg-white ${pending ? 'border-alert ring-2 ring-alert/15' : f?.validator ? 'border-brand' : 'border-line'}`}
                  >
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand font-ui text-xs font-semibold text-white">{s.id}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-ink">{f?.name}</span>
                        <span className="block font-ui text-xs text-ink-3">
                          Linha {s.id[0]} · Assento {s.id.slice(1)} · {f ? `${brl(f.price)} +taxa ${brl(f.price * SERVICE_FEE)}` : ''}
                        </span>
                        {pending && <span className="block font-ui text-xs font-semibold text-alert">Validação pendente</span>}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggle(s.id)}
                        aria-label={`Remover assento ${s.id}`}
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-danger text-danger hover:bg-[#fef2f2]"
                      >
                        <Ico name="trash" className="size-4" />
                      </button>
                    </div>
                    {f?.validator && (
                      <div className="px-3 pb-3">
                        {s.holder ? (
                          <HolderBadge holder={s.holder} />
                        ) : (
                          <HolderForm
                            validator={f.validator}
                            used={usedHolders(order, `${k}:${s.id}`)}
                            autoFocus={freshSeats.current.has(s.id)}
                            onValid={(holder) => dispatch({ type: 'seatHolder', sector: sector.id, seat: s.id, holder })}
                          />
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <Note>Para trocar a tarifa, clique de novo no assento no mapa.</Note>
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Combos disponíveis (Figma 9828:108506)                              */
/* ------------------------------------------------------------------ */
function Combos({ order, dispatch, session, onMap }) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Eyebrow>Ingressos em grupo</Eyebrow>
          <CardTitle className="mt-1">Escolha o seu grupo</CardTitle>
        </div>
        <MapButton onClick={onMap} />
      </div>

      <ul className="mt-6 flex flex-col gap-4">
        {COMBOS.map((c) => {
          const sector = SECTORS.find((s) => s.id === c.sector)
          const state = order.combos[keyOf(order.sessionId, c.id)] || { n: 0, seats: [] }
          const seated = sector.kind === 'assento'
          const open = seated && order.open === c.id
          return (
            <li key={c.id} id={`item-${c.id}`} className="scroll-mt-28">
              <ComboRow
                combo={c}
                sector={sector}
                session={session}
                state={state}
                open={open}
                onToggle={() => dispatch({ type: 'open', id: c.id })}
                onQty={(n) => dispatch({ type: 'comboQty', combo: c.id, n })}
              />
              <Collapse open={open} className="pt-2">
                <ComboSeats combo={c} sector={sector} order={order} state={state} dispatch={dispatch} />
              </Collapse>
            </li>
          )
        })}
      </ul>
      <Note className="mt-4">As tarifas de cada grupo já estão incluídas. Nos grupos com assento marcado, escolha no mapa o assento de cada ingresso para liberar a compra.</Note>
    </Card>
  )
}

function ComboRow({ combo, sector, session, state, open, onToggle, onQty }) {
  const seated = sector.kind === 'assento'
  const price = comboPrice(combo, session)
  const missing = seated ? state.n * combo.size - state.seats.length : 0
  const selected = state.n > 0
  const body = (
    <>
      {/* Celular (Figma 11061:132029): ícone + nome numa linha; setor e preço embaixo, sem recuo; quantidade por último.
          Desktop: tudo numa linha (md:contents põe os blocos na mesma grade). */}
      <span className="flex min-w-0 flex-1 flex-col gap-4 md:grid md:grid-cols-[auto_minmax(0,1.1fr)_minmax(0,1fr)_auto] md:items-center">
        <span className="flex items-start gap-4 md:contents">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-combo text-white">
        <Ico name="ticket" className="size-6" />
      </span>
        <span className="min-w-0">
          {/* Etiquetas no topo, 4px acima do nome (mesmo espaço do "N selecionados" nos setores) */}
          {selected && (
            <span className="mb-1 flex flex-wrap gap-2">
              <span className="rounded-full bg-combo-0 px-2 py-0.5 font-ui text-[10px] font-semibold text-combo">
                {seated ? 'No pedido' : `${state.n} ${state.n === 1 ? 'grupo' : 'grupos'} no pedido`}
              </span>
              {missing > 0 && (
                <span className="rounded-full bg-[#fffbeb] px-2 py-0.5 font-ui text-[10px] font-semibold text-orange">
                  {missing === 1 ? 'Falta 1 ingresso' : `Faltam ${missing} ingressos`}
                </span>
              )}
            </span>
          )}
          {/* Pedido de 10/12: o que vem no grupo ("5 ingressos, sendo 1 cortesia") tem mais destaque que o nome e o setor */}
          <span className="block text-lg font-bold leading-6 text-combo">{comboDetail(combo)}</span>
          <span className="mt-0.5 block font-ui text-sm font-medium leading-5 text-ink-2">{combo.name}</span>
          <span className="mt-1 block font-ui text-xs leading-4 text-ink-2">{comboItemsLabel(combo)}</span>
        </span>
        </span>
        <span className="flex flex-col gap-2 md:contents">
        <span className="min-w-0">
          {sector.badge && <Badge>{sector.badge}</Badge>}
          <span className={`block text-sm font-medium leading-5 text-ink-2 ${sector.badge ? 'mt-1' : ''}`}>{sector.name}</span>
        </span>
        <span className="flex items-baseline gap-2 md:flex-col md:items-end md:gap-0">
          <span className="text-sm font-semibold leading-5 text-ink">{brl(price)}</span>
          <Fee value={price} />
        </span>
        </span>
      </span>
    </>
  )
  const frame = `flex w-full flex-col gap-4 md:flex-row md:items-center rounded-[14px] border bg-body p-4 text-left transition ${
    open || selected ? 'border-combo ring-1 ring-combo' : 'border-line hover:border-ink-4'
  }`

  // Com assento marcado: a linha expande o mapa para escolher os assentos (1 combo = 1 mapa).
  if (seated) {
    return (
      <button type="button" onClick={onToggle} aria-expanded={open} className={frame}>
        {body}
        {/* Mesma largura do Stepper (104px) no desktop, para nome, setor e preço ficarem alinhados entre combos livres e com assento */}
        <span className="flex shrink-0 justify-end md:w-[104px]">
          <span className="flex size-9 items-center justify-center rounded-full bg-body-3 text-ink">
            <Ico name="expand" className={`size-5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </span>
        </span>
      </button>
    )
  }
  // Setor livre: basta a quantidade, não há mapa nem tarifa para escolher.
  return (
    <div className={frame}>
      {body}
      {/* Quantidade alinhada à direita (Figma 11061:132029) */}
      <div className="flex shrink-0 justify-end md:w-[104px]">
        <Stepper label={combo.name} value={state.n} canAdd={state.n < COMBO_LIMIT} onChange={onQty} />
      </div>
    </div>
  )
}

function ComboSeats({ combo, sector, order, state, dispatch }) {
  const k = keyOf(order.sessionId, combo.id)
  const needed = combo.size
  const chosen = state.seats.length
  const occupied = new Set([...occupiedFor(order.sessionId), ...takenElsewhere(order, sector.id, k)])
  const toggle = (seat) => dispatch({ type: 'comboSeat', combo: combo.id, seat })
  const done = chosen === needed

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-body-2 p-3 md:p-4">
      <InfoBanner>
        Escolha no mapa os assentos dos {combo.size} ingressos deste grupo: {comboItemsLabel(combo)}. As tarifas já estão incluídas.
      </InfoBanner>
      <div className="rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ink">
            {chosen} de {needed} ingressos
          </p>
          <p className={`font-ui text-xs font-semibold ${done ? 'text-success' : 'text-orange'}`} aria-live="polite">
            {done ? 'Todos os assentos escolhidos' : needed - chosen === 1 ? 'Falta 1' : `Faltam ${needed - chosen}`}
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-body-3" role="progressbar" aria-valuemin={0} aria-valuemax={needed} aria-valuenow={chosen} aria-label={`Ingressos com assento escolhido no ${combo.name}`}>
          <div className={`h-full rounded-full transition-all ${done ? 'bg-success' : 'bg-combo'}`} style={{ width: `${(chosen / needed) * 100}%` }} />
        </div>
        {chosen > 0 && !done && <p className="mt-2 font-ui text-xs text-ink-3">O botão Comprar fica disponível quando todos os ingressos deste grupo tiverem assento escolhido.</p>}
      </div>

      <SeatMap
        sector={sector}
        occupied={occupied}
        selected={new Set(state.seats)}
        full={chosen >= needed}
        onToggle={toggle}
        hint={`Escolha exatamente ${needed} ingressos`}
      />
      {chosen > 0 && <SeatChips ids={state.seats} onRemove={toggle} />}
    </div>
  )
}

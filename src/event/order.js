// Estado do pedido (seleção de ingressos) e cálculos do resumo.
// Mantido puro (reducer + derive) para facilitar trocar pela API real depois.
//
// O pedido pode ter ingressos de várias datas: a seleção é guardada por "sessão|setor"
// (ou "sessão|combo"), e trocar de data só muda o que está sendo exibido.
import { COMBOS, COMBO_LIMIT, EVENT, INSTALLMENT_FEE, SECTOR_LIMIT, SECTORS, SERVICE_FEE, sectorLimit, SESSIONS, comboPrice, courtesyProgress, courtesyRulesProgress, faresFor } from './eventData.js'

export const initialOrder = {
  sessionId: null, // data exibida agora
  modality: null, // 'individual' | 'combo' (exibição; o pedido pode misturar os dois)
  open: null, // setor ou combo expandido
  qty: {}, // setores livres: { 'sessão|setor': { inteira: 2, meia: 1 } }
  seats: {}, // assento marcado: { 'sessão|setor': [{ id: 'A1', fare: null | 'inteira' | ..., holder?: {...} }] }
  openSeat: null, // assento com o seletor de tarifa aberto
  combos: {}, // { 'sessão|combo': { n: 1, seats: ['A1', ...] } }
  // Titulares dos ingressos com benefício (setor livre): { 'sessão|setor|tarifa': [titular | null] }.
  // null = ingresso já no pedido, aguardando a validação ("Validação pendente"), igual ao assento marcado.
  // A quantidade da tarifa é sempre o tamanho da lista. No assento marcado o titular fica no assento.
  holders: {},
  noCourtesy: false, // cortesia automática removida pela pessoa
}

export const keyOf = (sessionId, id) => `${sessionId}|${id}`
const split = (k) => k.split('|')
const sectorById = (id) => SECTORS.find((s) => s.id === id)
const sessionById = (id) => SESSIONS.find((s) => s.id === id)
export const comboById = (id) => COMBOS.find((c) => c.id === id)
const sumQty = (q = {}) => Object.values(q).reduce((a, n) => a + n, 0)
const fareById = (sectorId, sessionId, fareId) => faresFor(sectorById(sectorId), sessionById(sessionId)).find((f) => f.id === fareId)

/** Titulares já usados no pedido (o mesmo código/CPF não vale para 2 ingressos). `except`: assento que está sendo trocado. */
export function usedHolders(o, except) {
  const used = new Set()
  for (const list of Object.values(o.holders)) for (const h of list) if (h) used.add(h.key)
  for (const [k, list] of Object.entries(o.seats)) for (const s of list) if (s.holder && `${k}:${s.id}` !== except) used.add(s.holder.key)
  return used
}

/** Ingressos individuais já escolhidos no setor, na data exibida. */
export function usedIn(o, sectorId) {
  const k = keyOf(o.sessionId, sectorId)
  return sectorById(sectorId).kind === 'assento' ? (o.seats[k] || []).length : sumQty(o.qty[k])
}
export const roomIn = (o, sectorId) => sectorLimit(sectorById(sectorId)) - usedIn(o, sectorId)

/** Assentos do setor (na data exibida) já usados por outra seleção do pedido. */
export function takenElsewhere(o, sectorId, exceptKey) {
  const taken = new Set()
  const sk = keyOf(o.sessionId, sectorId)
  if (sk !== exceptKey) for (const s of o.seats[sk] || []) taken.add(s.id)
  for (const [k, c] of Object.entries(o.combos)) {
    const [sid, cid] = split(k)
    if (k !== exceptKey && sid === o.sessionId && comboById(cid).sector === sectorId) c.seats.forEach((id) => taken.add(id))
  }
  return taken
}

export function orderReducer(o, a) {
  switch (a.type) {
    case 'session':
      return { ...o, sessionId: a.id, open: null, openSeat: null }
    case 'modality':
      return { ...o, modality: a.modality, open: null, openSeat: null }
    case 'open':
      return { ...o, open: o.open === a.id ? null : a.id, openSeat: null }
    case 'qty': {
      const k = keyOf(o.sessionId, a.sector)
      const cur = o.qty[k] || {}
      const n = Math.max(0, Math.min(a.n, roomIn(o, a.sector) + (cur[a.fare] || 0)))
      if (fareById(a.sector, o.sessionId, a.fare)?.validator) {
        // Ingresso com benefício entra pelo benefitAdd (pendente); aqui só sai, do último para o primeiro
        if (n >= (cur[a.fare] || 0)) return o
        const hk = `${k}|${a.fare}`
        return { ...o, qty: { ...o.qty, [k]: { ...cur, [a.fare]: n } }, holders: { ...o.holders, [hk]: (o.holders[hk] || []).slice(0, n) } }
      }
      return { ...o, qty: { ...o.qty, [k]: { ...cur, [a.fare]: n } } }
    }
    case 'benefitAdd': {
      // Setor livre: +1 ingresso com benefício, pendente de validação (o titular vem depois, em holderSet)
      const k = keyOf(o.sessionId, a.sector)
      if (roomIn(o, a.sector) <= 0) return o
      const cur = o.qty[k] || {}
      const hk = `${k}|${a.fare}`
      return { ...o, qty: { ...o.qty, [k]: { ...cur, [a.fare]: (cur[a.fare] || 0) + 1 } }, holders: { ...o.holders, [hk]: [...(o.holders[hk] || []), a.holder ?? null] } }
    }
    case 'holderSet': {
      // Setor livre: titular validado do ingresso pendente `index`
      const hk = `${keyOf(o.sessionId, a.sector)}|${a.fare}`
      return { ...o, holders: { ...o.holders, [hk]: (o.holders[hk] || []).map((h, i) => (i === a.index ? a.holder : h)) } }
    }
    case 'seatHolder': {
      // Assento marcado: titular validado do assento com benefício
      const k = keyOf(o.sessionId, a.sector)
      return { ...o, seats: { ...o.seats, [k]: (o.seats[k] || []).map((s) => (s.id === a.seat ? { ...s, holder: a.holder } : s)) } }
    }
    case 'seat': {
      const k = keyOf(o.sessionId, a.sector)
      const list = o.seats[k] || []
      const has = list.some((s) => s.id === a.seat)
      if (!has && (roomIn(o, a.sector) <= 0 || takenElsewhere(o, a.sector, k).has(a.seat))) return o
      const next = has ? list.filter((s) => s.id !== a.seat) : [...list, { id: a.seat, fare: null }]
      // Abre o seletor de tarifa do primeiro assento ainda sem tarifa.
      const pending = next.find((s) => !s.fare)
      return { ...o, seats: { ...o.seats, [k]: next }, openSeat: pending ? pending.id : null }
    }
    case 'seatPick': {
      // Assento + tarifa escolhidos juntos no mapa; se o assento já é do usuário, só troca a tarifa.
      const k = keyOf(o.sessionId, a.sector)
      const list = o.seats[k] || []
      if (list.some((s) => s.id === a.seat)) {
        return { ...o, seats: { ...o.seats, [k]: list.map((s) => (s.id === a.seat ? { id: s.id, fare: a.fare, ...(s.fare === a.fare && s.holder && { holder: s.holder }) } : s)) } }
      }
      if (roomIn(o, a.sector) <= 0 || takenElsewhere(o, a.sector, k).has(a.seat)) return o
      return { ...o, seats: { ...o.seats, [k]: [...list, { id: a.seat, fare: a.fare }] } }
    }
    case 'seatFare': {
      const k = keyOf(o.sessionId, a.sector)
      const list = (o.seats[k] || []).map((s) => (s.id === a.seat ? { id: s.id, fare: a.fare, ...(s.fare === a.fare && s.holder && { holder: s.holder }) } : s))
      const pending = list.find((s) => !s.fare)
      return { ...o, seats: { ...o.seats, [k]: list }, openSeat: pending ? pending.id : null }
    }
    case 'openSeat':
      return { ...o, openSeat: o.openSeat === a.seat ? null : a.seat }
    case 'comboQty': {
      const c = comboById(a.combo)
      const k = keyOf(o.sessionId, c.id)
      const n = Math.max(0, Math.min(a.n, COMBO_LIMIT))
      const seats = (o.combos[k]?.seats || []).slice(0, n * c.size)
      return { ...o, combos: { ...o.combos, [k]: { n, seats } } }
    }
    case 'comboSeat': {
      // Combo com assento marcado é sempre 1 unidade: entra no pedido no 1º assento escolhido
      // e sai quando todos os assentos são removidos.
      const c = comboById(a.combo)
      const k = keyOf(o.sessionId, c.id)
      const cur = o.combos[k] || { n: 0, seats: [] }
      const has = cur.seats.includes(a.seat)
      if (!has && (cur.seats.length >= c.size || takenElsewhere(o, c.sector, k).has(a.seat))) return o
      const seats = has ? cur.seats.filter((s) => s !== a.seat) : [...cur.seats, a.seat]
      return { ...o, combos: { ...o.combos, [k]: { n: seats.length ? 1 : 0, seats } } }
    }
    case 'removeLine': {
      if (a.combo) return { ...o, combos: { ...o.combos, [a.key]: { n: 0, seats: [] } } }
      const [, sector] = split(a.key)
      if (sectorById(sector).kind === 'assento') {
        // Ingresso com benefício: a linha é de 1 assento só
        const list = (o.seats[a.key] || []).filter((s) => (a.seat ? s.id !== a.seat : (s.fare || null) !== a.fare))
        return { ...o, seats: { ...o.seats, [a.key]: list } }
      }
      const hk = `${a.key}|${a.fare}`
      if (a.holder != null) {
        // Remove só o ingresso daquele titular
        const list = (o.holders[hk] || []).filter((_, i) => i !== a.holder)
        return { ...o, qty: { ...o.qty, [a.key]: { ...o.qty[a.key], [a.fare]: list.length } }, holders: { ...o.holders, [hk]: list } }
      }
      return { ...o, qty: { ...o.qty, [a.key]: { ...o.qty[a.key], [a.fare]: 0 } }, holders: { ...o.holders, [hk]: [] } }
    }
    case 'courtesy': // remover (on: false) ou voltar a usar (on: true) a cortesia automática
      return { ...o, noCourtesy: !a.on }
    case 'reset':
      return { ...initialOrder, sessionId: o.sessionId, modality: o.modality }
    default:
      return o
  }
}

const sessionOrder = (id) => SESSIONS.findIndex((s) => s.id === id)

/** Resumo do pedido: linhas agrupadas, totais e o que falta para comprar. */
export function deriveOrder(o) {
  const lines = []

  // Ingressos individuais, agrupados por data + setor + tarifa
  const fareLine = (k, sector, session, fare) => {
    const key = `${k}:${fare?.id ?? 'pendente'}`
    let line = lines.find((l) => l.key === key)
    if (!line) {
      line = { key, groupKey: k, kind: 'fare', session, sector, fare, qty: 0, tickets: 0, seats: [], amount: 0 }
      lines.push(line)
    }
    return line
  }
  for (const [k, q] of Object.entries(o.qty)) {
    const [sid, secId] = split(k)
    const session = sessionById(sid)
    const sector = sectorById(secId)
    for (const f of faresFor(sector, session)) {
      const n = q[f.id] || 0
      if (!n) continue
      if (f.validator) {
        // Um ingresso por titular: cada um vira uma linha, com a identificação do titular
        ;(o.holders[`${k}|${f.id}`] || []).slice(0, n).forEach((h, i) => {
          lines.push({
            key: `${k}:${f.id}:${i}`, groupKey: k, kind: 'fare', session, sector, fare: f, qty: 1, tickets: 1, seats: [], amount: f.price,
            holder: h, holderIndex: i, pendingId: `${k}|${f.id}#${i}`,
          })
        })
        continue
      }
      const l = fareLine(k, sector, session, f)
      l.qty += n
      l.tickets += n
      l.amount += n * f.price
    }
  }
  for (const [k, list] of Object.entries(o.seats)) {
    const [sid, secId] = split(k)
    const session = sessionById(sid)
    const sector = sectorById(secId)
    const fares = faresFor(sector, session)
    for (const s of list) {
      const f = fares.find((x) => x.id === s.fare) || null
      if (f?.validator) {
        // Assento com benefício: linha própria; sem titular validado fica "Validação pendente"
        lines.push({ key: `${k}:${s.id}`, groupKey: k, kind: 'fare', session, sector, fare: f, qty: 1, tickets: 1, seats: [s.id], amount: f.price, holder: s.holder || null, seat: s.id, pendingId: s.id })
        continue
      }
      const l = fareLine(k, sector, session, f)
      l.qty += 1
      l.tickets += 1
      l.seats.push(s.id)
      l.amount += f?.price ?? 0
    }
  }

  // Combos
  for (const [k, c] of Object.entries(o.combos)) {
    if (!c.n) continue
    const [sid, cid] = split(k)
    const session = sessionById(sid)
    const combo = comboById(cid)
    const sector = sectorById(combo.sector)
    const needed = sector.kind === 'assento' ? c.n * combo.size : 0
    lines.push({
      key: k,
      groupKey: k,
      kind: 'combo',
      session,
      sector,
      combo,
      qty: c.n,
      tickets: c.n * combo.size,
      seats: c.seats,
      missing: Math.max(0, needed - c.seats.length),
      amount: c.n * comboPrice(combo, session),
    })
  }

  // Ordem do resumo: data, setor; dentro do setor, os ingressos com benefício por último (um por titular)
  const benefit = (l) => (l.kind === 'fare' && l.fare?.validator ? 1 : 0)
  lines.sort(
    (a, b) => sessionOrder(a.session.id) - sessionOrder(b.session.id) || SECTORS.indexOf(a.sector) - SECTORS.indexOf(b.sector) || benefit(a) - benefit(b),
  )

  const count = lines.reduce((a, l) => a + l.tickets, 0)
  const bySession = {}
  for (const l of lines) bySession[l.session.id] = (bySession[l.session.id] || 0) + l.tickets

  const paid = lines.reduce((a, l) => a + l.amount, 0)
  // Cortesia automática (eventos com EVENT.autoCourtesy): a cada N ingressos, 1 é cortesia e não tem tarifa.
  // Vai primeiro para um assento ainda sem tarifa (o último escolhido), para a pessoa não precisar classificá-lo;
  // se todos já têm tarifa, o de menor valor vira cortesia. A pessoa pode remover a cortesia (ex.: para usar cupom).
  // Com regras por tarifa (Kim Walker-Smith), só contam os ingressos com a tarifa da regra.
  const byRules = !!EVENT.autoCourtesy?.rules
  const fareCounts = {}
  if (byRules) for (const l of lines) if (l.kind === 'fare' && l.fare) fareCounts[l.fare.id] = (fareCounts[l.fare.id] || 0) + l.qty
  const progress = byRules ? courtesyRulesProgress(fareCounts) : courtesyProgress(count)
  if (progress && o.noCourtesy) progress.off = true
  let courtesy = null
  let shown = lines
  // Ingressos de uma tarifa (ou todos com tarifa), do mais barato para o mais caro
  const unitsOf = (fareId) => {
    const units = []
    for (const l of lines) {
      if (l.kind !== 'fare' || !l.fare || (fareId && l.fare.id !== fareId)) continue
      for (let i = 0; i < l.qty; i++) units.push(l)
    }
    return units.sort((a, b) => a.fare.price - b.fare.price)
  }
  if (progress?.won && !o.noCourtesy) {
    const take = new Map() // linha -> quantos viram cortesia
    if (byRules) {
      // Cada regra fechada deixa grátis 1 ingresso da tarifa `free` (o de menor valor)
      const freeBy = {}
      for (const r of progress.rules) if (r.won) freeBy[r.free] = (freeBy[r.free] || 0) + r.won
      for (const [fareId, n] of Object.entries(freeBy)) for (const l of unitsOf(fareId).slice(0, n)) take.set(l, (take.get(l) || 0) + 1)
    } else {
      let left = progress.won
      for (const l of lines) {
        if (!left || l.kind !== 'fare' || l.fare) continue
        const n = Math.min(left, l.qty)
        take.set(l, n)
        left -= n
      }
      for (const l of unitsOf(null).slice(0, left)) take.set(l, (take.get(l) || 0) + 1)
    }
    if (take.size) {
      // Valor de referência: a tarifa do ingresso; sem tarifa, o menor valor do setor naquela data
      const unit = (l) => l.fare?.price ?? Math.min(...faresFor(l.sector, l.session).map((f) => f.price))
      let n = 0
      let value = 0
      let off = 0
      shown = []
      for (const l of lines) {
        const c = take.get(l) || 0
        if (!c) {
          shown.push(l)
          continue
        }
        n += c
        value += c * unit(l)
        if (l.fare) off += c * l.fare.price
        // Assento marcado: os assentos de cortesia são os últimos escolhidos da linha
        const free = l.seats.slice(l.seats.length - Math.min(c, l.seats.length))
        if (l.qty > c) shown.push({ ...l, qty: l.qty - c, tickets: l.tickets - c, amount: l.amount - (l.fare ? c * l.fare.price : 0), seats: l.seats.slice(0, l.seats.length - free.length) })
        shown.push({ ...l, key: `${l.key}:cortesia`, kind: 'courtesy', fare: null, qty: c, tickets: c, amount: 0, value: c * unit(l), seats: free })
      }
      // `off` desconta o que já estava somado; `value` é o que aparece riscado/na linha "Cortesia"
      courtesy = { n, off: value, paidOff: off }
    }
  }
  // "Ingressos" mostra também o valor de referência da cortesia sem tarifa, para a conta fechar com a linha "Cortesia"
  const gross = paid + (courtesy ? courtesy.off - courtesy.paidOff : 0)
  const subtotal = gross - (courtesy?.off || 0)
  // Assentos de cortesia (para a lista de assentos não pedir tarifa deles)
  const courtesySeats = new Set(shown.filter((l) => l.kind === 'courtesy').flatMap((l) => l.seats.map((id) => `${l.groupKey}:${id}`)))
  const fee = subtotal * SERVICE_FEE
  const total = subtotal + fee
  const installmentFee = total * INSTALLMENT_FEE

  const pendingFares = shown.filter((l) => l.kind === 'fare' && !l.fare).reduce((a, l) => a + l.qty, 0)
  const incomplete = lines.filter((l) => l.kind === 'combo' && l.missing > 0)

  // Ingressos com benefício ainda sem titular validado (setor livre e assento marcado)
  const pendingHolders = lines.filter((l) => l.kind === 'fare' && l.fare?.validator && !l.holder)

  let blocker = null
  if (!count) blocker = 'Selecione ao menos um ingresso.'
  else if (incomplete.length) {
    const l = incomplete[0]
    blocker = `Escolha o assento de mais ${l.missing} ${l.missing === 1 ? 'ingresso' : 'ingressos'} no mapa do ${l.combo.name} (${l.sector.name}).`
  } else if (pendingFares) blocker = `Defina a tarifa de ${pendingFares} ${pendingFares === 1 ? 'assento' : 'assentos'}.`
  else if (pendingHolders.length) {
    const n = pendingHolders.length
    blocker = `Valide o código validador ${n === 1 ? 'do ingresso' : `dos ${n} ingressos`} com benefício ou remova ${n === 1 ? 'o ingresso' : 'os ingressos'}.`
  }
  // Única pendência é validar um ingresso com benefício: o Comprar vira "Pendente" (amarelo) e leva até ele
  const holderPending = !!blocker && !incomplete.length && !pendingFares && pendingHolders.length > 0

  return {
    lines: shown, // com a linha de cortesia separada (os cálculos acima usam as linhas originais)
    count,
    bySession,
    sessions: Object.keys(bySession).length,
    gross, // valor dos ingressos antes da cortesia
    courtesy, // { n, off } quando há cortesia automática
    courtesySeats, // Set de 'sessão|setor:assento' que são cortesia
    progress, // { every, won, missing } nos eventos com cortesia automática
    subtotal,
    fee,
    total,
    installmentFee,
    installment: (total + installmentFee) / 3,
    pendingFares,
    pendingHolders,
    blocker,
    holderPending,
    canBuy: !blocker,
  }
}

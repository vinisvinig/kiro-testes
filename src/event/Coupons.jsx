// Cupom de desconto: o mesmo bloco na seleção de ingressos (resumo) e na finalização.
// Pedido de 10/12: o cupom aparece já na etapa de seleção e continua na finalização, reforçando o uso.
import { useId, useState } from 'react'
import { checkCoupon } from './checkout.js'
import { Card, Ico, RemoveButton, brl } from './parts.jsx'

/** Selo do cupom no ingresso em que ele entrou ("Cupom DESCONTO10 · − R$ 19,55"). */
export function CouponTag({ items, className = '' }) {
  if (!items?.length) return null
  return (
    <span className={`flex flex-wrap gap-1.5 ${className}`}>
      {items.map((x) => (
        <span key={x.code} className="inline-flex items-center gap-1 rounded-md bg-[#f0fdf4] px-1.5 py-0.5 font-ui text-[11px] font-semibold leading-4 text-success">
          <Ico name="tag" className="size-3" />
          {x.code}
          {x.n > 1 ? ` (${x.n}x)` : ''} · − {brl(x.off)}
        </span>
      ))}
    </span>
  )
}

export function Coupons({ c, t, order, dispatch, embedded = false, title = null, collapsible = false, confirmRemoval = false }) {
  // embedded: dentro do Resumo (celular), numa caixa clara em vez de um card próprio
  const Box = embedded ? EmbeddedBox : Card
  const id = useId()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // collapsible (resumo da seleção): começa como um link "Tem um cupom de desconto?", para não pesar o resumo
  const [open, setOpen] = useState(false)
  if (collapsible && !open && t.applied.length === 0) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 rounded-2xl border border-dashed border-brand/60 bg-brand-0/40 px-4 py-3 text-left font-ui text-sm font-semibold text-brand hover:bg-brand-0"
      >
        <Ico name="tag" className="size-4" />
        <span className="flex-1">Tem um cupom de desconto?</span>
        <span className="text-xs underline">Aplicar</span>
      </button>
    )
  }
  const apply = (e) => {
    e.preventDefault()
    // Cupom e cortesia automática não se somam
    if (code.trim() && order.courtesy) return setError('Não é possível aplicar cupom junto com a cortesia. Remova a cortesia para usar o cupom.')
    if (code.trim() && !order.count) return setError('Escolha os ingressos antes de aplicar o cupom.')
    const err = checkCoupon(code, order.lines, c.coupons)
    if (err) return setError(err)
    setBusy(true)
    setError('')
    // Simula a validação na API
    setTimeout(() => {
      dispatch({ type: 'coupon', code: code.trim().toUpperCase() })
      setCode('')
      setBusy(false)
    }, 700)
  }
  return (
    <Box as="div">
      <p className="text-base font-bold text-ink">{title ?? (c.coupons.length > 1 ? 'Cupons de desconto' : 'Cupom de desconto')}</p>
      {t.applied.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {t.applied.map((a) => (
            <li key={a.code} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-body-2 px-3 py-2.5 min-[360px]:flex">
              <span className="min-w-0 flex-1">
                <span className="block font-ui text-sm font-semibold text-ink">{a.code}</span>
                {/* Em quantos ingressos o cupom entrou e, se o pedido tiver menos, até quantos ele vale */}
                {/* Regra do cupom em uma linha (pedido do teste): "Aplica em 2 ingressos" */}
                <span className="block font-ui text-xs text-ink-3">
                  Aplica em {a.max} {a.max === 1 ? 'ingresso' : 'ingressos'}
                </span>
              </span>
              <span className="col-start-1 row-start-2 whitespace-nowrap font-ui text-sm font-semibold text-success">− {brl(a.off)}</span>
              <RemoveButton
                className="col-start-2 row-start-1 mt-0.5 self-start"
                label={`Remover cupom ${a.code}`}
                onRemove={() => dispatch({ type: 'removeCoupon', code: a.code })}
                confirmTitle={confirmRemoval && 'Remover este cupom?'}
              >
                O desconto do cupom <strong>{a.code}</strong> será retirado do pedido.
              </RemoveButton>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={apply} className="mt-4 flex flex-col gap-3" noValidate>
        <label htmlFor={`${id}-c`} className="sr-only">
          Cupom de desconto
        </label>
        <input
          id={`${id}-c`}
          value={code}
          onChange={(e) => (setCode(e.target.value.toUpperCase()), setError(''))}
          placeholder="Digite seu cupom"
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby={`${id}-s`}
          className={`h-12 rounded-lg border bg-white px-4 font-ui text-sm uppercase text-ink outline-none placeholder:normal-case placeholder:text-ink-3 focus:border-brand ${error ? 'border-danger' : 'border-line'}`}
        />
        {/* Cupons de teste (não exibidos): DESCONTO10 (10%, até 2 ingressos) e UHUU20 (R$ 20, 1 ingresso) */}
        <p id={`${id}-s`} aria-live="polite" className={`font-ui text-xs empty:hidden ${error ? 'text-danger' : 'text-ink-3'}`}>
          {error || (busy ? 'Validando cupom…' : '')}
        </p>
        <button type="submit" disabled={busy} className="rounded-full border border-brand py-[13px] font-ui text-[15px] font-semibold text-brand hover:border-brand-700 hover:text-brand-700 disabled:opacity-60">
          {busy ? 'Validando…' : 'Aplicar cupom'}
        </button>
      </form>
    </Box>
  )
}
const EmbeddedBox = ({ children }) => <div className="rounded-3xl border border-line bg-body p-4">{children}</div>

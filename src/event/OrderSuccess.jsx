// "Resultado de compra" (Figma 9162:192154 / 9162:191828): pedido efetuado com sucesso.
import { useState } from 'react'
import { maskEmail } from '../auth.js'
import { EVENT } from './eventData.js'
import { Card, Ico, brl, useScrollTopOnMount } from './parts.jsx'
import EventCard from '../components/home/EventCard.jsx'
import { EVENTS } from '../search/catalog.js'

// "Você pode gostar de" (pedido de 10/12): eventos da mesma categoria primeiro, depois os mais vendidos
const SUGGESTED = (() => {
  const same = EVENTS.filter((e) => e.title !== EVENT.title && e.category === 'Musical')
  const rest = EVENTS.filter((e) => e.title !== EVENT.title && !same.includes(e))
  return [...same, ...rest].slice(0, 3)
})()

function downloadText(filename, lines) {
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function OrderSuccess({ result, onHome }) {
  useScrollTopOnMount(result?.number)
  const [copied, setCopied] = useState(false)
  const [notice, setNotice] = useState('')
  const clubDetails = result.club
    ? `${result.club.count} ${result.club.count === 1 ? 'ingresso vinculado' : 'ingressos vinculados'} · ${brl(result.club.total)}`
    : null
  const soon = (what) => setNotice(`${what} estará disponível na próxima fase do projeto.`)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.number)
    } catch {
      /* sem permissão de área de transferência */
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Comprovante simples em texto até existir o PDF real do ingresso.
  const download = () =>
    downloadText(`pedido-${result.number}.txt`, [
      'Uhuu.com — comprovante do pedido',
      `Pedido #${result.number}`,
      EVENT.title,
      `${result.tickets} ${result.tickets === 1 ? 'ingresso' : 'ingressos'}`,
      ...(result.insurance ? ['Seguro Ingresso Protegido contratado'] : []),
      ...(clubDetails ? [`Clube Planeta: ${clubDetails}`] : []),
      `Total pago: ${brl(result.total)} (${result.method === 'pix' ? 'Pix' : 'Cartão de crédito'})`,
    ])

  const downloadClubCard = () =>
    downloadText(`carteira-clube-planeta-${result.number}.txt`, [
      'Clube Planeta — carteira digital de demonstração',
      `Pedido #${result.number}`,
      EVENT.title,
      'Adesão ao Clube Planeta confirmada',
      clubDetails,
      'Arquivo de teste, sem validade para acesso a benefícios.',
    ])

  const action = (icon, label, onClick, brand = false) => (
    <button type="button" onClick={onClick} className={`flex items-center gap-2 font-ui text-xs font-semibold ${brand ? 'text-brand' : 'text-ink'}`}>
      <span className={`flex size-10 items-center justify-center rounded-full border ${brand ? 'border-brand' : 'border-line'}`}>
        <Ico name={icon} className={`size-4 ${brand ? '' : 'text-brand'}`} />
      </span>
      {label}
    </button>
  )

  return (
    <div className="bg-body-3 py-8 md:py-12">
      <div className="page-x">
        <div className="mx-auto flex max-w-[660px] flex-col gap-6">
          <Card className="md:!p-7">
            <h1 className="flex items-center gap-3 text-2xl font-bold leading-tight text-brand md:text-[28px]">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f0fdf4] text-success">
                <Ico name="checkCircle" className="size-5" />
              </span>
              Uhuu! Pedido efetuado com sucesso!
            </h1>
            <div className="mt-4 flex items-center gap-2">
              <span className="rounded-lg bg-body-2 px-3 py-1.5 font-ui text-xs text-ink-2">
                Pedido <strong className="ml-1 text-sm text-ink">#{result.number}</strong>
              </span>
              <button type="button" onClick={copy} aria-label="Copiar número do pedido" className="flex size-8 items-center justify-center rounded-lg border border-line text-ink hover:bg-body-2">
                <Ico name="copy" className="size-4" />
              </button>
              <span aria-live="polite" className="font-ui text-xs text-success">
                {copied ? 'Copiado!' : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => soon('Adicionar à carteira do Google')}
              className="mt-4 flex items-center gap-2 rounded-full bg-black px-4 py-2.5 font-ui text-sm font-medium text-white hover:bg-ink-dark"
            >
              <span className="h-4 w-5 rounded-sm bg-[linear-gradient(180deg,#ea4335_0_25%,#fbbc04_25%_50%,#34a853_50%_75%,#4285f4_75%)]" aria-hidden />
              Adicionar à carteira do Google
            </button>

            <p className="mt-6 font-ui text-base leading-6 text-ink-2">
              <strong className="text-ink">Seus ingressos serão enviados para o e-mail {maskEmail(result.email)}</strong> bem como todas as informações do pedido.
            </p>
            {/* Pedido de 10/12: mais destaque para conferir o lixo eletrônico/spam */}
            <p className="mt-3 flex items-start gap-3 rounded-xl border border-alert bg-[#fffbeb] p-3 font-ui text-sm font-semibold leading-5 text-ink">
              <Ico name="error" className="mt-0.5 size-5 shrink-0 text-alert" />
              <span>
                Não achou o e-mail? Confira a caixa de <u>spam</u> e o <u>lixo eletrônico</u>.
                <span className="mt-0.5 block text-xs font-normal text-ink-2">Às vezes ele chega lá. Marque como “não é spam” para receber os próximos.</span>
              </span>
            </p>
            <p className="mt-3 font-ui text-sm leading-6 text-ink-2">
              Confira se o endereço de e-mail está correto para garantir o recebimento dos ingressos. Caso precise corrigi-lo, entre em contato com o suporte.
            </p>
            {result.delivery === 'bilheteria' && result.pickup && (
              <p className="mt-3 rounded-xl bg-body-2 p-3 font-ui text-sm text-ink-2">
                Retire os ingressos físicos em <strong className="text-ink">{result.pickup.name}</strong> ({result.pickup.street} · {result.pickup.detail}), com documento oficial com foto.
              </p>
            )}
            {result.delivery === 'expressa' && (
              <p className="mt-3 rounded-xl bg-body-2 p-3 font-ui text-sm text-ink-2">Os ingressos físicos chegam pela entrega expressa em até 5 dias úteis.</p>
            )}
            <div className="mt-5 flex flex-wrap gap-6 border-t border-line pt-5">
              {action('download', 'Baixar', download)}
              {action('print', 'Imprimir', () => window.print())}
              {action('ticket', 'Meus Pedidos', () => soon('A área Meus Pedidos'), true)}
            </div>
            {notice && (
              <p role="status" className="mt-4 rounded-xl bg-brand-0 px-4 py-3 font-ui text-sm text-brand">
                {notice}
              </p>
            )}
          </Card>

          {/* Pedido de 10/12: o seguro vem antes da mensagem do produtor */}
          {result.insurance && (
            <Card className="!bg-[#f5f9ff]">
              <p className="flex items-center gap-3 text-base font-bold text-ink">
                <span className="flex size-7 items-center justify-center rounded-full bg-[#dbeafe] text-info">
                  <Ico name="shield" className="size-4" />
                </span>
                Seguro Ingresso Protegido Contratado
              </p>
              <p className="mt-3 font-ui text-sm leading-6 text-ink-2">
                A seguradora enviará um e-mail com todos os detalhes da sua cobertura e instruções sobre como acionar o seguro caso necessário.
              </p>
            </Card>
          )}

          {clubDetails && (
            <Card className="!bg-[#fff7fb]">
              <p className="flex items-center gap-3 text-base font-bold text-ink">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-0 text-brand-700">
                  <Ico name="tag" className="size-4" />
                </span>
                Adesão ao Clube Planeta confirmada
              </p>
              <p className="mt-3 font-ui text-sm leading-6 text-ink">{clubDetails}</p>
              <button
                type="button"
                onClick={downloadClubCard}
                className="mt-4 flex items-center gap-2 rounded-full text-left font-ui text-xs font-semibold text-brand-700 hover:underline"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-brand-700 bg-brand-0">
                  <Ico name="download" className="size-4" />
                </span>
                Baixar carteira digital
              </button>
            </Card>
          )}

          <Card className="md:!p-7">
            {/* Mensagem personalizada: um único texto livre, editado pelo produtor no AppADM */}
            <p className="whitespace-pre-line font-ui text-base leading-6 text-ink-2">{EVENT.thankYou}</p>
            <img src={EVENT.hero} alt="" className="mt-4 h-[140px] w-full rounded-lg object-cover" />
          </Card>

          {/* "Você pode gostar de": pode virar o bloco personalizado da finalização */}
          <section aria-labelledby="sugestoes-t">
            <h2 id="sugestoes-t" className="text-xl font-bold leading-tight text-ink md:text-2xl">
              Você pode gostar de
            </h2>
            <div className="-mx-1 mt-4 flex snap-x gap-4 overflow-x-auto px-1 pb-2">
              {SUGGESTED.map((ev) => (
                <div key={ev.id} className="flex shrink-0 snap-start"><EventCard {...ev} tags={[]} /></div>
              ))}
            </div>
          </section>

          <button type="button" onClick={onHome} className="self-center rounded-full border border-brand px-6 py-[11px] font-ui text-sm font-semibold text-brand hover:border-brand-700 hover:text-brand-700">
            Voltar para a home
          </button>
        </div>
      </div>
    </div>
  )
}

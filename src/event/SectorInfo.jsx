import { useId } from 'react'
import { Dialog, Eyebrow, Ico } from './parts.jsx'

export function SectorInfoButton({ sector, onInfo }) {
  if (!onInfo) return null
  return (
    <button
      type="button"
      onClick={onInfo}
      aria-haspopup="dialog"
      aria-label={`Informações sobre o setor ${sector.name}`}
      className="pointer-events-auto relative z-10 -my-1 ml-1 inline-flex size-7 shrink-0 items-center justify-center rounded-full align-middle text-ink-3 hover:bg-body-3 hover:text-ink"
    >
      <Ico name="info" className="size-[18px]" />
    </button>
  )
}

export function SectorInfoDialog({ sector, onClose }) {
  const titleId = useId()
  return (
    <Dialog open={!!sector} onClose={onClose} labelledBy={titleId}>
      {sector && (
        <>
          <div className="flex items-start justify-between gap-4">
            <div>
              <Eyebrow>Sobre o setor</Eyebrow>
              <h2 id={titleId} className="mt-2 text-2xl font-bold leading-tight text-ink">{sector.name}</h2>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar" className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink hover:bg-body-2">
              <Ico name="close" className="size-6" />
            </button>
          </div>
          <ul className="mt-5 flex flex-col gap-3">
            {sector.info.map((t) => (
              <li key={t} className="flex items-start gap-3 font-ui text-sm leading-5 text-ink-2">
                <Ico name="checkRound" className="mt-0.5 size-4 shrink-0 text-brand" />
                {t}
              </li>
            ))}
            {sector.restriction && (
              <li className="flex items-start gap-3 font-ui text-sm leading-5 text-ink-2">
                <Ico name="closeRound" className="mt-0.5 size-4 shrink-0 text-danger" />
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

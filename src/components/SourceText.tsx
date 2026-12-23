import { useEffect, useMemo } from 'react'
import type { Analysis, HighlightSpan } from '../lib/types'
import { buildHighlights } from '../lib/extract'
import type { Lang, T } from '../lib/i18n'

interface SourceTextProps {
  analysis: Analysis
  lang: Lang
  t: T
  open: boolean
  onToggle: (open: boolean) => void
  pulse: { start: number; end: number } | null
}

const KIND_LABEL: Record<HighlightSpan['kind'], { ko: string; en: string }> = {
  deadline: { ko: '마감일', en: 'Deadline' },
  date: { ko: '날짜', en: 'Date' },
  amount: { ko: '금액', en: 'Amount' },
  doc: { ko: '서류', en: 'Document' },
  contact: { ko: '연락처', en: 'Contact' },
  risk: { ko: '주의', en: 'Risk' },
}

export function SourceText({ analysis, lang, t, open, onToggle, pulse }: SourceTextProps) {
  const highlights = useMemo(() => buildHighlights(analysis), [analysis])

  const nodes = useMemo(() => {
    const out: React.ReactNode[] = []
    let pos = 0
    highlights.forEach((h, i) => {
      if (h.start > pos) out.push(analysis.source.slice(pos, h.start))
      out.push(
        <mark
          key={`${h.kind}-${h.start}-${i}`}
          id={`hl-${h.start}`}
          className={`hl hl--${h.kind}${pulse && pulse.start === h.start ? ' is-pulse' : ''}`}
          title={KIND_LABEL[h.kind][lang]}
        >
          {analysis.source.slice(h.start, h.end)}
        </mark>,
      )
      pos = h.end
    })
    if (pos < analysis.source.length) out.push(analysis.source.slice(pos))
    return out
  }, [analysis, highlights, lang, pulse])

  useEffect(() => {
    if (!open || !pulse) return
    const id = window.setTimeout(() => {
      const el = document.getElementById(`hl-${pulse.start}`)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 80)
    return () => window.clearTimeout(id)
  }, [open, pulse])

  return (
    <details className="card source" open={open} onToggle={(e) => onToggle((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="source__summary">
        <span className="source__summary-title">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 6h14M5 11h14M5 16h9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          {t('원문과 근거 보기', 'Source text & evidence')}
        </span>
        <span className="source__summary-hint">{t('색으로 표시된 문장이 각 카드의 근거예요', 'Coloured sentences are the evidence behind each card')}</span>
      </summary>

      <div className="source__legend" aria-hidden="true">
        {(['deadline', 'date', 'amount', 'doc', 'contact', 'risk'] as const).map((k) => (
          <span key={k} className={`legend legend--${k}`}>
            {KIND_LABEL[k][lang]}
          </span>
        ))}
      </div>
      <pre className="source__text">{nodes}</pre>
    </details>
  )
}

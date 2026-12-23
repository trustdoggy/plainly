import { useRef } from 'react'
import type { FormEvent } from 'react'
import type { T } from '../lib/i18n'
import { MAX_TEXT_LENGTH } from '../lib/extract'
import { SAMPLES } from '../lib/samples'
import type { HistoryEntry } from '../lib/storage'
import { typeLabel } from '../lib/summary'

interface ComposerProps {
  t: T
  lang: 'ko' | 'en'
  text: string
  sampleId: string | null
  history: HistoryEntry[]
  onTextChange: (value: string) => void
  onAnalyze: () => void
  onClear: () => void
  onSampleClick: (id: string) => void
  onFileText: (text: string, name: string) => void
  onOpenHistory: (entry: HistoryEntry) => void
  onDeleteHistory: (id: string) => void
  onClearHistory: () => void
  onToast: (message: string) => void
}

export function Composer({
  t,
  lang,
  text,
  sampleId,
  history,
  onTextChange,
  onAnalyze,
  onClear,
  onSampleClick,
  onFileText,
  onOpenHistory,
  onDeleteHistory,
  onClearHistory,
  onToast,
}: ComposerProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const overLimit = text.length > MAX_TEXT_LENGTH

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    onAnalyze()
  }

  const handleFile = (file: File | undefined) => {
    if (!file) return
    if (!/\.(txt|md|text)$/i.test(file.name) && !file.type.startsWith('text/')) {
      onToast(t('지금은 .txt 텍스트 파일만 불러올 수 있어요. PDF·사진은 텍스트를 복사해 붙여넣어 주세요.', 'Only .txt files can be loaded for now. For PDFs or photos, copy and paste the text.'))
      return
    }
    if (file.size > 200_000) {
      onToast(t('파일이 너무 커요(200KB 이하). 앞부분만 복사해 붙여넣어 주세요.', 'That file is too large (max 200 KB). Paste just the first part.'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => onFileText(String(reader.result ?? ''), file.name)
    reader.onerror = () => onToast(t('파일을 읽지 못했어요.', 'Could not read the file.'))
    reader.readAsText(file)
  }

  return (
    <section className="card composer" aria-labelledby="composer-title">
      <div className="card__head">
        <span className="step-badge">1</span>
        <h2 id="composer-title" className="card__title">
          {t('안내문 붙여넣기', 'Paste a notice')}
        </h2>
      </div>

      <div className="samples" aria-label={t('샘플 문서', 'Sample documents')}>
        <span className="samples__label">{t('샘플로 해 보기', 'Try a sample')}</span>
        <div className="samples__row">
          {SAMPLES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`chip chip--sample ${sampleId === s.id ? 'is-active' : ''}`}
              onClick={() => onSampleClick(s.id)}
              title={lang === 'ko' ? s.hintKo : s.hintEn}
            >
              {lang === 'ko' ? s.labelKo : s.labelEn}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="notice-text">
          {t('안내문 텍스트', 'Notice text')}
        </label>
        <textarea
          id="notice-text"
          className={`composer__textarea ${overLimit ? 'is-over' : ''}`}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              onAnalyze()
            }
          }}
          placeholder={t(
            '고지서, 예약 안내, 과태료 통지서 같은 안내문을 여기에 붙여넣으세요.\n\n예) 납부기한: 2026년 12월 31일(목)까지\n납부금액: 148,320원',
            'Paste a notice here — a bill, an appointment letter, a fine.\n\nExample: Payment due by December 31, 2026. Total: $148.32',
          )}
          rows={11}
          spellCheck={false}
          aria-describedby="char-count"
        />
        <div className="composer__meta">
          <span id="char-count" className={overLimit ? 'is-over' : ''}>
            {text.length.toLocaleString()} / {MAX_TEXT_LENGTH.toLocaleString()}
            {t('자', ' chars')}
          </span>
          <span className="composer__meta-hint">{t('Ctrl/⌘ + Enter로 분석', 'Ctrl/⌘ + Enter to analyze')}</span>
        </div>

        <div className="composer__actions">
          <button type="submit" className="btn btn--primary btn--lg" disabled={!text.trim()}>
            {t('안내문 분석하기', 'Analyze notice')}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div className="composer__tools">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => fileRef.current?.click()}>
              {t('.txt 불러오기', 'Load .txt')}
            </button>
            {text && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={onClear}>
                {t('지우기', 'Clear')}
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,text/plain"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                handleFile(e.target.files?.[0])
                e.currentTarget.value = ''
              }}
            />
          </div>
        </div>
      </form>

      <p className="composer__privacy">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="M8 10V7.5a4 4 0 018 0V10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
        {t(
          '붙여넣은 문서는 서버로 보내지 않습니다. 분석·요약·AI 설명이 모두 이 브라우저 안에서 실행돼요.',
          'What you paste is never sent to a server. Analysis, summary and AI all run inside this browser.',
        )}
      </p>

      {history.length > 0 && (
        <div className="history">
          <div className="history__head">
            <h3>{t('최근 분석 (이 기기에만 저장)', 'Recent (saved only on this device)')}</h3>
            <button type="button" className="link-btn" onClick={onClearHistory}>
              {t('모두 지우기', 'Clear all')}
            </button>
          </div>
          <ul className="history__list">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" className="history__item" onClick={() => onOpenHistory(h)}>
                  <span className="history__type">{typeLabel(h.docType, lang)}</span>
                  <span className="history__title">{h.title || t('제목 없는 안내문', 'Untitled notice')}</span>
                  {h.deadlineIso && <span className="history__date">{h.deadlineIso}</span>}
                </button>
                <button
                  type="button"
                  className="history__delete"
                  aria-label={t('기록 삭제', 'Delete entry')}
                  onClick={() => onDeleteHistory(h.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

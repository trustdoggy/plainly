import type { ReactNode } from 'react'
import type { Analysis } from '../lib/types'
import type { Lang, T } from '../lib/i18n'
import { dDayLabel, daysUntil, fmtEnDate, fmtKoDate, fmtMoney, fmtTime } from '../lib/format'
import { typeLabel } from '../lib/summary'
import { AiPanel } from './AiPanel'
import { SourceText } from './SourceText'

interface ResultViewProps {
  analysis: Analysis | null
  lang: Lang
  t: T
  checked: Record<string, boolean>
  onToggle: (id: string) => void
  onShowSource: (span: { start: number; end: number }) => void
  sourceOpen: boolean
  onSourceToggle: (open: boolean) => void
  pulse: { start: number; end: number } | null
  onDownloadIcs: () => void
  onCopySummary: () => void
  onShare: () => void
  onSpeak: (text: string) => void
  speaking: boolean
  canSpeak: boolean
}

function EvidenceButton({ onClick, t }: { onClick: () => void; t: T }) {
  return (
    <button type="button" className="evidence-btn" onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      {t('근거 보기', 'See source')}
    </button>
  )
}

export function ResultView(props: ResultViewProps) {
  const {
    analysis: a,
    lang,
    t,
    checked,
    onToggle,
    onShowSource,
    sourceOpen,
    onSourceToggle,
    pulse,
    onDownloadIcs,
    onCopySummary,
    onShare,
    onSpeak,
    speaking,
    canSpeak,
  } = props

  if (!a) {
    return (
      <section className="card result result--empty" aria-live="polite">
        <div className="empty-art" aria-hidden="true">
          <svg viewBox="0 0 120 96">
            <rect x="18" y="12" width="72" height="72" rx="8" fill="var(--paper-2)" stroke="var(--line-strong)" strokeWidth="2" />
            <path d="M32 34h40M32 46h44M32 58h28" stroke="var(--line-strong)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="88" cy="66" r="16" fill="var(--surface)" stroke="var(--accent)" strokeWidth="3" />
            <path d="M80 66l6 6 10-12" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h2 className="result__empty-title">{t('여기에 풀어 읽은 결과가 나타납니다', 'Your decoded notice will appear here')}</h2>
        <p className="result__empty-text">
          {t(
            '왼쪽에 안내문을 붙여넣고 ‘안내문 분석하기’를 누르세요. 마감일·금액·필요 서류·할 일을 원문 근거와 함께 정리하고, 체크리스트와 캘린더 일정으로 만들어 드려요.',
            'Paste a notice on the left and press “Analyze notice”. Plainly pulls out the deadline, amount, documents and to-dos — each linked to its sentence — and turns them into a checklist and calendar event.',
          )}
        </p>
        <p className="result__empty-hint">
          {t('아직 문서가 없다면 위의 샘플 문서로 먼저 체험해 보세요.', 'No document handy? Try one of the sample notices above.')}
        </p>
      </section>
    )
  }

  const now = new Date()
  const dl = a.deadline
  const dlDate = dl?.date ?? null
  const dday = dlDate ? dDayLabel(dlDate, now, lang) : null
  const daysLeft = dlDate ? daysUntil(dlDate, now) : null
  const isEvent = dl?.kind === 'event'
  const deadlineLabel = isEvent
    ? t('예약·방문 일시', 'Appointment')
    : a.docType === 'renewal'
      ? t('갱신 기한', 'Renew by')
      : t('마감일', 'Deadline')
  const doneCount = a.actions.filter((x) => checked[x.id]).length
  const pct = a.actions.length ? Math.round((doneCount / a.actions.length) * 100) : 0
  const primaryAmount = a.amounts[0]
  const otherAmounts = a.amounts.slice(1, 4)
  const gist = lang === 'ko' ? a.gist.ko : a.gist.en
  const gistSpeech = gist

  const factCount = (primaryAmount ? 1 : 0) + (a.documents.length ? 1 : 0) + (a.contacts.length ? 1 : 0)

  return (
    <div className="result-stack">
      <section className="card result" aria-live="polite">
        <div className="result__top">
          <div className="result__heading">
            <div className="result__pills">
              <span className="type-pill">{typeLabel(a.docType, lang)}</span>
              {a.docType !== 'general' && a.docTypeConfidence > 0 && (
                <span className="conf-pill" title={t('문서 유형 추정 신뢰도', 'Confidence of the document-type guess')}>
                  {t('유형 추정', 'type guess')} {Math.round(a.docTypeConfidence * 100)}%
                </span>
              )}
            </div>
            <h2 className="result__title">{a.title}</h2>
            {a.sender && (
              <p className="result__sender">
                {t('보낸 곳', 'From')} · <span>{a.sender}</span>
              </p>
            )}
          </div>
          {dlDate && dday && (
            <div className={`dday dday--${dday.tone}`} aria-label={dday.text}>
              <span className="dday__num">{dday.text}</span>
              <span className="dday__sub">
                {isEvent ? t('예약일', 'appointment') : t('마감까지', 'to deadline')}
              </span>
            </div>
          )}
        </div>

        {a.risks.length > 0 && (
          <ul className="risk-row" aria-label={t('주의 표시', 'Things to watch')}>
            {a.risks.map((r) => (
              <li key={r.key}>
                <button type="button" className="risk-chip" onClick={() => onShowSource(r)} title={r.quote}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 4l9 16H3L12 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    <path d="M12 10v4M12 16.8v.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  {lang === 'ko' ? r.ko : r.en}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="gist">
          <div className="gist__head">
            <span className="gist__label">{t('한 줄 요지', 'In one line')}</span>
            {canSpeak && (
              <button
                type="button"
                className={`speak-btn ${speaking ? 'is-speaking' : ''}`}
                onClick={() => onSpeak(gistSpeech)}
                aria-label={t('읽어주기', 'Read aloud')}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 10v4h3l4 3.5v-11L8 10H5z" fill="currentColor" />
                  <path d="M15.5 9.2a4 4 0 010 5.6M18 6.8a7.4 7.4 0 010 10.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                {speaking ? t('멈추기', 'Stop') : t('읽어주기', 'Read aloud')}
              </button>
            )}
          </div>
          <p className="gist__text">{gist}</p>
        </div>

        <div className="facts">
          <article className="fact fact--deadline">
            <header className="fact__head">
              <span className="fact__label">{deadlineLabel}</span>
              {dl && <EvidenceButton t={t} onClick={() => onShowSource(dl)} />}
            </header>
            {dlDate ? (
              <>
                <div className="fact__value fact__value--date">
                  {lang === 'ko' ? fmtKoDate(dlDate) : fmtEnDate(dlDate)}
                  {dl?.time && <span className="fact__time">{fmtTime(dl.time, lang)}</span>}
                </div>
                <div className="fact__meta">
                  <span className="fact__raw">“{dl?.raw}”</span>
                  {dl?.note === 'inferred-year' && (
                    <span className="fact__note">{t('연도가 없어 가장 가까운 날짜로 가정했어요.', 'No year shown — assumed the nearest date.')}</span>
                  )}
                  {dl?.note === 'relative' && (
                    <span className="fact__note">{t('문서를 받은 날 기준 상대 기한이에요. 오늘부터 계산했어요.', 'A relative deadline — counted from today.')}</span>
                  )}
                  {daysLeft !== null && daysLeft < 0 && (
                    <span className="fact__note fact__note--warn">{t('이미 지난 날짜예요. 다시 확인해 보세요.', 'This date has already passed — please double-check.')}</span>
                  )}
                </div>
              </>
            ) : (
              <div className="fact__empty">
                {t('문서에서 날짜를 찾지 못했어요.', 'No date found in this notice.')}
                {a.unparsedDeadlineLine && (
                  <span className="fact__empty-quote">
                    {t('이 문장을 확인해 보세요', 'Check this line')}: “{a.unparsedDeadlineLine}”
                  </span>
                )}
              </div>
            )}
          </article>

          {primaryAmount && (
            <article className="fact fact--amount">
              <header className="fact__head">
                <span className="fact__label">{t('금액', 'Amount')}</span>
                <EvidenceButton t={t} onClick={() => onShowSource(primaryAmount)} />
              </header>
              <div className="fact__value fact__value--amount">
                {fmtMoney(primaryAmount.value, primaryAmount.currency, lang)}
              </div>
              <div className="fact__meta">
                <span className="fact__tag">{primaryAmount.label}</span>
                {otherAmounts.length > 0 && (
                  <span className="fact__others">
                    {otherAmounts.map((m) => (
                      <span key={`${m.start}-${m.value}`}>
                        {m.label} {fmtMoney(m.value, m.currency, lang)}
                      </span>
                    ))}
                  </span>
                )}
              </div>
            </article>
          )}

          {a.documents.length > 0 && (
            <article className="fact fact--docs">
              <header className="fact__head">
                <span className="fact__label">{t('필요 서류·준비물', 'Documents & what to bring')}</span>
              </header>
              <ul className="doc-list">
                {a.documents.map((d) => (
                  <li key={d.key}>
                    <button type="button" className="doc-chip" onClick={() => onShowSource(d)} title={t('근거 보기', 'See source')}>
                      {lang === 'ko' ? d.ko : d.en}
                    </button>
                  </li>
                ))}
              </ul>
            </article>
          )}

          {a.contacts.length > 0 && (
            <article className="fact fact--contact">
              <header className="fact__head">
                <span className="fact__label">{t('문의처', 'Contact')}</span>
              </header>
              <ul className="contact-list">
                {a.contacts.map((c) => (
                  <li key={`${c.kind}-${c.start}`}>
                    <a href={c.href} target={c.kind === 'url' ? '_blank' : undefined} rel="noreferrer noopener" className="contact-link">
                      {c.value}
                    </a>
                  </li>
                ))}
              </ul>
            </article>
          )}

          {factCount === 0 && !dlDate && (
            <p className="facts__none">
              {t(
                '금액·서류·문의처는 문서에서 찾지 못했어요. 원문을 아래에서 바로 확인해 보세요.',
                'No amount, documents or contacts were found. Check the source text below.',
              )}
            </p>
          )}
        </div>

        <section className="checklist" aria-labelledby="checklist-title">
          <div className="checklist__head">
            <div>
              <h3 id="checklist-title" className="card__title">
                {t('할 일 체크리스트', 'To-do checklist')}
              </h3>
              <p className="checklist__sub">
                {t('한 일은 이 기기에만 저장돼요.', 'Ticks are saved only on this device.')}
              </p>
            </div>
            <div className="checklist__progress" aria-label={`${doneCount} / ${a.actions.length}`}>
              <span className="checklist__count">
                {doneCount} / {a.actions.length}
              </span>
              <div className="bar bar--sm" aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>

          <ul className="todo-list">
            {a.actions.map((act) => (
              <li key={act.id} className={checked[act.id] ? 'is-done' : ''}>
                <label className="todo">
                  <input type="checkbox" checked={!!checked[act.id]} onChange={() => onToggle(act.id)} />
                  <span className="todo__box" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className="todo__text">{lang === 'ko' ? act.ko : act.en}</span>
                </label>
                {act.span && (
                  <button type="button" className="evidence-btn evidence-btn--mini" onClick={() => onShowSource(act.span!)}>
                    {t('원문', 'source')}
                  </button>
                )}
              </li>
            ))}
          </ul>

          <div className="action-row">
            <button type="button" className="btn btn--outline btn--sm" onClick={onDownloadIcs} disabled={!dlDate}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="4" y="5.5" width="16" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M4 10h16M8.5 4v3M15.5 4v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              {t('캘린더에 추가 (.ics)', 'Add to calendar (.ics)')}
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={onCopySummary}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="8" y="8" width="11" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M5 16V6.5A1.5 1.5 0 016.5 5H15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              {t('요약 복사', 'Copy summary')}
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={onShare}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M10 14L20 4M15 4h5v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M19 13.5V18a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              {t('가족에게 링크로 보내기', 'Share as a link')}
            </button>
          </div>
        </section>

        <AiPanel analysis={a} lang={lang} t={t} />
      </section>

      <SourceText analysis={a} lang={lang} t={t} open={sourceOpen} onToggle={onSourceToggle} pulse={pulse} />

      <section className="card questions" aria-labelledby="questions-title">
        <h3 id="questions-title" className="card__title">
          {t('물어볼 질문', 'Questions worth asking')}
        </h3>
        <p className="questions__sub">
          {t('전화로 물어보거나 문의 글을 남길 때 그대로 써 보세요.', 'Use these when you call or write to the sender.')}
        </p>
        <ol className="question-list">
          {a.questions.map((q, i) => (
            <li key={i}>{lang === 'ko' ? q.ko : q.en}</li>
          ))}
        </ol>
        <p className="disclaimer">
          {t(
            'Plainly는 안내문에서 뽑은 사실과 기기 안 AI 설명을 보여 줄 뿐, 법적·의학적 조언을 하지 않아요. 최종 확인은 원문과 발신 기관으로 해 주세요.',
            'Plainly shows facts extracted from your notice plus an on-device AI explanation — it is not legal or medical advice. Confirm important details with the original letter and sender.',
          )}
        </p>
      </section>
    </div>
  )
}

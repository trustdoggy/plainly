import { useRef, useState } from 'react'
import type { Analysis } from '../lib/types'
import type { Lang, T } from '../lib/i18n'
import { explainNotice, forceCpuMode, MODEL_LABEL, type AiDevice, type ModelProgress } from '../lib/ai'
import { fmtKoDate, fmtEnDate, fmtMoney, fmtTime } from '../lib/format'
import { typeLabel } from '../lib/summary'

interface AiPanelProps {
  analysis: Analysis
  lang: Lang
  t: T
}

type Status = 'idle' | 'loading' | 'generating' | 'done' | 'error'
type ExplainLang = 'ko' | 'en'

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(0)} MB`
}

export function AiPanel({ analysis, lang, t }: AiPanelProps) {
  const [status, setStatus] = useState<Status>('idle')
  const [explainLang, setExplainLang] = useState<ExplainLang>(lang === 'ko' ? 'ko' : 'en')
  const [progress, setProgress] = useState<ModelProgress | null>(null)
  const [output, setOutput] = useState('')
  const [device, setDevice] = useState<AiDevice | null>(null)
  const [error, setError] = useState<string | null>(null)
  const runIdRef = useRef(0)

  const busy = status === 'loading' || status === 'generating'

  const run = async (targetLang: ExplainLang) => {
    const runId = ++runIdRef.current
    setExplainLang(targetLang)
    setStatus('loading')
    setError(null)
    setOutput('')
    setProgress(null)
    try {
      // facts for the chosen language are rebuilt inside the call below.
      const factsForLang =
        targetLang === 'ko'
          ? [
              analysis.deadline?.date
                ? `마감일/일정: ${fmtKoDate(analysis.deadline.date)}${analysis.deadline.time ? ` ${fmtTime(analysis.deadline.time, 'ko')}` : ''}`
                : '',
              analysis.amounts[0]
                ? `금액: ${analysis.amounts[0].label} ${fmtMoney(analysis.amounts[0].value, analysis.amounts[0].currency, 'ko')}`
                : '',
              analysis.documents.length ? `필요 서류/준비물: ${analysis.documents.map((d) => d.ko).join(', ')}` : '',
              analysis.contacts.length ? `문의처: ${analysis.contacts.map((c) => c.value).join(', ')}` : '',
              analysis.sender ? `보낸 곳: ${analysis.sender}` : '',
              `문서 유형: ${typeLabel(analysis.docType, 'ko')}`,
            ].filter(Boolean)
          : [
              analysis.deadline?.date
                ? `Deadline/appointment: ${fmtEnDate(analysis.deadline.date)}${analysis.deadline.time ? ` ${fmtTime(analysis.deadline.time, 'en')}` : ''}`
                : '',
              analysis.amounts[0]
                ? `Amount: ${analysis.amounts[0].label} ${fmtMoney(analysis.amounts[0].value, analysis.amounts[0].currency, 'en')}`
                : '',
              analysis.documents.length ? `Documents to bring: ${analysis.documents.map((d) => d.en).join(', ')}` : '',
              analysis.contacts.length ? `Contact: ${analysis.contacts.map((c) => c.value).join(', ')}` : '',
              analysis.sender ? `Sender: ${analysis.sender}` : '',
              `Document type: ${typeLabel(analysis.docType, 'en')}`,
            ].filter(Boolean)

      const result = await explainNotice(
        { source: analysis.source, facts: factsForLang, lang: targetLang },
        {
          onProgress: (p) => {
            if (runId === runIdRef.current) setProgress(p)
          },
          onStatus: (s) => {
            if (runId !== runIdRef.current) return
            if (s === 'loading' || s === 'generating' || s === 'done') setStatus(s)
          },
          onToken: (full) => {
            if (runId === runIdRef.current) setOutput(full)
          },
        },
      )
      if (runId !== runIdRef.current) return
      setOutput(result.text)
      setDevice(result.device)
      setStatus('done')
    } catch (e) {
      if (runId !== runIdRef.current) return
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg)
      setStatus('error')
    }
  }

  const retryCpu = async () => {
    forceCpuMode()
    await run(explainLang)
  }

  return (
    <section className="card ai" aria-labelledby="ai-title">
      <div className="ai__head">
        <div>
          <h3 id="ai-title" className="card__title">
            {t('더 쉽게 설명 (기기 안 AI)', 'Explain it simply (on-device AI)')}
          </h3>
          <p className="ai__sub">
            {t(
              '문서를 서버로 보내지 않고 이 브라우저 안에서 작은 언어 모델(Qwen2.5-0.5B)을 실행해 쉬운 말로 다시 써 드려요. 처음 한 번만 모델을 내려받고 이후에는 캐시에서 불러옵니다.',
              'A small language model (Qwen2.5-0.5B) runs inside this browser to rewrite the notice in plain words. Your document is never uploaded. The model is downloaded once, then served from cache.',
            )}
          </p>
        </div>
        <span className="ai__badge" title={MODEL_LABEL}>
          {t('약 480MB · 1회 다운로드', '~480 MB · one-time download')}
        </span>
      </div>

      <div className="ai__controls">
        <button
          type="button"
          className={`btn ${explainLang === 'ko' ? 'btn--primary' : 'btn--outline'}`}
          disabled={busy}
          onClick={() => run('ko')}
        >
          {busy && explainLang === 'ko' ? t('설명 만드는 중…', 'Writing…') : t('한국어로 쉽게 설명', 'Explain in Korean')}
        </button>
        <button
          type="button"
          className={`btn ${explainLang === 'en' ? 'btn--primary' : 'btn--outline'}`}
          disabled={busy}
          onClick={() => run('en')}
        >
          {busy && explainLang === 'en' ? t('설명 만드는 중…', 'Writing…') : t('Explain in English', 'Explain in English')}
        </button>
        {status === 'done' && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => run(explainLang)}>
            {t('다시 생성', 'Regenerate')}
          </button>
        )}
      </div>

      {status === 'loading' && (
        <div className="ai__progress" role="status" aria-live="polite">
          <div className="ai__progress-row">
            <span>{t('모델을 준비하고 있어요', 'Getting the model ready')}</span>
            <span className="mono">{progress ? `${progress.percent}%` : '…'}</span>
          </div>
          <div className="bar" aria-hidden="true">
            <span style={{ width: `${progress?.percent ?? 4}%` }} />
          </div>
          <p className="ai__progress-hint">
            {progress && progress.totalBytes > 0
              ? `${mb(progress.loadedBytes)} / ${mb(progress.totalBytes)} · `
              : ''}
            {t('처음 한 번은 네트워크에 따라 30초~2분 걸릴 수 있어요. 이 단계에서 huggingface.co와 cdn.jsdelivr.net에서 모델 파일만 내려받습니다.', 'The first run can take 30 s–2 min depending on your connection. Only model files are fetched (huggingface.co, cdn.jsdelivr.net) — not your document.')}
          </p>
        </div>
      )}

      {status === 'generating' && (
        <div className="ai__output-wrap" role="status" aria-live="polite">
          <div className="ai__output-label">
            <span className="dot dot--pulse" aria-hidden="true" />
            {t('기기 안에서 생성 중…', 'Generating on your device…')}
          </div>
          <div className="ai__output" aria-busy="true">
            {output || t('첫 문장을 준비하고 있어요…', 'Writing the first sentence…')}
          </div>
        </div>
      )}

      {status === 'done' && (
        <div className="ai__output-wrap">
          <div className="ai__output-label">
            <span className="dot dot--ok" aria-hidden="true" />
            {t('기기 안에서 생성됨', 'Generated on your device')}
            {device && <span className="ai__device">{device === 'webgpu' ? 'WebGPU' : 'CPU (WASM)'}</span>}
          </div>
          <div className="ai__output">{output}</div>
        </div>
      )}

      {status === 'error' && (
        <div className="ai__error" role="alert">
          <p>
            <strong>{t('AI 설명을 만들지 못했어요.', 'Could not generate the AI explanation.')}</strong>{' '}
            {t(
              '네트워크가 huggingface.co 또는 cdn.jsdelivr.net을 막고 있을 수 있어요. 위의 요약·체크리스트는 AI 없이도 그대로 쓸 수 있습니다.',
              'Your network may be blocking huggingface.co or cdn.jsdelivr.net. The summary and checklist above still work without AI.',
            )}
          </p>
          {error && <p className="ai__error-detail mono">{error.slice(0, 220)}</p>}
          <div className="ai__controls">
            <button type="button" className="btn btn--outline btn--sm" onClick={() => run(explainLang)}>
              {t('다시 시도', 'Try again')}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={retryCpu}>
              {t('CPU 모드로 다시 시도', 'Retry in CPU mode')}
            </button>
          </div>
        </div>
      )}

      <p className="ai__note">
        {t(
          'AI 설명은 참고용이에요. 날짜·금액·서류는 위의 ‘원문에서 확인된 사실’을 기준으로 확인하세요.',
          'The AI text is a helper. For dates, amounts and documents, trust the confirmed facts above — they are linked to the source sentences.',
        )}
      </p>
    </section>
  )
}

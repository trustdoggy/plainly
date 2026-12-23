import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { analyzeDocument } from './lib/extract'
import { SAMPLES } from './lib/samples'
import type { Analysis } from './lib/types'
import { toIsoDate } from './lib/format'
import { makeT, readSavedLang, saveLang, type Lang } from './lib/i18n'
import {
  clearHistory,
  loadHistory,
  removeHistory,
  upsertHistory,
  type HistoryEntry,
} from './lib/storage'
import { decodeDocFromUrl, encodeDocForUrl, readDocFromLocationHash, removeDocFromLocationHash } from './lib/share'
import { buildIcs, icsFileName } from './lib/ics'
import { buildPlainSummary } from './lib/summary'
import { getNetStats, subscribeNetStats } from './lib/netlog'
import { Header } from './components/Header'
import { Composer } from './components/Composer'
import { ResultView } from './components/ResultView'
import { Footer } from './components/Footer'

async function copyToClipboard(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = value
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => readSavedLang())
  const t = useMemo(() => makeT(lang), [lang])

  const [text, setText] = useState('')
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [sampleId, setSampleId] = useState<string | null>(null)
  const [sourceOpen, setSourceOpen] = useState(false)
  const [pulse, setPulse] = useState<{ start: number; end: number } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [toastSeq, setToastSeq] = useState(0)
  const [speaking, setSpeaking] = useState(false)
  const net = useSyncExternalStore(subscribeNetStats, getNetStats)
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
  const booted = useRef(false)

  const toast = useCallback((message: string) => {
    setNotice(message)
    setToastSeq((n) => n + 1)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 5200)
    return () => window.clearTimeout(id)
  }, [notice, toastSeq])

  const persistChecked = useCallback((analysisId: string, next: Record<string, boolean>, entries: HistoryEntry[]) => {
    const idx = entries.findIndex((e) => e.id === analysisId)
    if (idx < 0) return entries
    const updated: HistoryEntry = { ...entries[idx], checked: Object.keys(next).filter((k) => next[k]) }
    return upsertHistory(entries, updated)
  }, [])

  const runAnalysis = useCallback(
    (raw: string, opts?: { sampleId?: string; entry?: HistoryEntry }) => {
      const trimmed = raw.trim()
      if (!trimmed) {
        toast(t('먼저 안내문을 붙여넣어 주세요.', 'Paste a notice first.'))
        return
      }
      if (trimmed.length > 12000) {
        toast(t('문서가 길어 앞부분 12,000자까지만 분석했어요.', 'The notice is long, so only the first 12,000 characters were analysed.'))
      }
      const a = analyzeDocument(trimmed, new Date())
      if (opts?.entry) {
        a.id = opts.entry.id
        a.createdAt = opts.entry.createdAt
      }
      setAnalysis(a)
      setSampleId(opts?.sampleId ?? null)
      setPulse(null)
      setSourceOpen(false)
      const initialChecked: Record<string, boolean> = {}
      for (const id of opts?.entry?.checked ?? []) initialChecked[id] = true
      setChecked(initialChecked)

      if (!opts?.sampleId) {
        const entry: HistoryEntry = {
          id: a.id,
          createdAt: a.createdAt,
          title: a.title,
          docType: a.docType,
          deadlineIso: a.deadline?.date ? toIsoDate(a.deadline.date) : undefined,
          deadlineTime: a.deadline?.time,
          source: a.source,
          checked: opts?.entry?.checked ?? [],
        }
        setHistory((prev) => upsertHistory(prev, entry))
      }
    },
    [t, toast],
  )

  // First load: shared link → restore; else latest history → restore; else preview the first sample.
  useEffect(() => {
    if (booted.current) return
    booted.current = true
    const init = async () => {
      const hashed = readDocFromLocationHash()
      if (hashed) {
        const decoded = await decodeDocFromUrl(hashed)
        if (decoded) {
          removeDocFromLocationHash()
          setText(decoded)
          runAnalysis(decoded)
          toast(t('공유 링크에서 문서를 불러와 분석했어요.', 'Loaded and analysed the document from the shared link.'))
          return
        }
      }
      const stored = loadHistory()
      setHistory(stored)
      if (stored.length > 0) {
        setText(stored[0].source)
        runAnalysis(stored[0].source, { entry: stored[0] })
        return
      }
      const sample = SAMPLES[0]
      setText(sample.text)
      runAnalysis(sample.text, { sampleId: sample.id })
    }
    void init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onToggleLang = (next: Lang) => {
    setLang(next)
    saveLang(next)
  }

  const onTextChange = (value: string) => {
    setText(value)
    if (sampleId) setSampleId(null)
  }

  const onSampleClick = (id: string) => {
    const sample = SAMPLES.find((s) => s.id === id)
    if (!sample) return
    setText(sample.text)
    runAnalysis(sample.text, { sampleId: id })
  }

  const onClear = () => {
    setText('')
    setAnalysis(null)
    setChecked({})
    setSampleId(null)
    setPulse(null)
    setSourceOpen(false)
  }

  const onFileText = (fileText: string, name: string) => {
    setText(fileText)
    setSampleId(null)
    runAnalysis(fileText)
    toast(t(`${name} 파일을 불러와 분석했어요.`, `Loaded and analysed ${name}.`))
  }

  const onOpenHistory = (entry: HistoryEntry) => {
    setText(entry.source)
    runAnalysis(entry.source, { entry })
  }

  const onDeleteHistory = (id: string) => {
    setHistory((prev) => removeHistory(prev, id))
  }

  const onClearHistory = () => {
    setHistory(clearHistory())
    toast(t('이 기기에 저장된 최근 분석을 모두 지웠어요.', 'Cleared the recent history saved on this device.'))
  }

  const onToggleAction = (id: string) => {
    if (!analysis) return
    const next = { ...checked, [id]: !checked[id] }
    setChecked(next)
    setHistory((prev) => persistChecked(analysis.id, next, prev))
  }

  const onShowSource = (span: { start: number; end: number }) => {
    setSourceOpen(true)
    setPulse({ start: span.start, end: span.end })
  }

  const onDownloadIcs = () => {
    if (!analysis) return
    const ics = buildIcs(analysis, lang)
    if (!ics) {
      toast(t('문서에 날짜가 없어 캘린더 파일을 만들 수 없어요.', 'There is no date in this notice to put in a calendar.'))
      return
    }
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const aEl = document.createElement('a')
    aEl.href = url
    aEl.download = icsFileName(analysis)
    document.body.appendChild(aEl)
    aEl.click()
    aEl.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
    toast(t('캘린더 파일(.ics)을 내려받았어요. 열면 일정과 하루 전 알림이 추가됩니다.', 'Downloaded the .ics file — open it to add the event with a reminder one day before.'))
  }

  const onCopySummary = async () => {
    if (!analysis) return
    const textOut = buildPlainSummary(analysis, lang, checked)
    const ok = await copyToClipboard(textOut)
    toast(
      ok
        ? t('요약과 체크리스트를 복사했어요.', 'Copied the summary and checklist.')
        : t('복사하지 못했어요. 브라우저가 클립보드를 막고 있어요.', 'Could not copy — the browser blocked the clipboard.'),
    )
  }

  const onShare = async () => {
    if (!analysis) return
    const encoded = await encodeDocForUrl(analysis.source)
    const url = `${window.location.origin}${window.location.pathname}#doc=${encoded}`
    const ok = await copyToClipboard(url)
    if (ok) {
      toast(
        t(
          '공유 링크를 복사했어요. 문서 내용은 링크의 # 뒤에 들어 있어 서버로 전송되지 않아요. 받는 사람이 열면 같은 분석 결과를 봅니다.',
          'Share link copied. The document sits after the # in the link (never sent to a server); whoever opens it sees the same analysis.',
        ),
      )
    } else {
      toast(t('공유 링크를 복사하지 못했어요.', 'Could not copy the share link.'))
    }
  }

  const onSpeak = (speech: string) => {
    if (!canSpeak) return
    const synth = window.speechSynthesis
    if (speaking || synth.speaking) {
      synth.cancel()
      setSpeaking(false)
      return
    }
    synth.cancel()
    const utter = new SpeechSynthesisUtterance(speech)
    utter.lang = lang === 'ko' ? 'ko-KR' : 'en-US'
    utter.rate = 0.95
    utter.onend = () => setSpeaking(false)
    utter.onerror = () => setSpeaking(false)
    setSpeaking(true)
    synth.speak(utter)
  }

  return (
    <div className="app-shell" id="top">
      <Header lang={lang} t={t} onToggleLang={onToggleLang} />

      <main className="main">
        <section className="hero">
          <p className="hero__eyebrow">
            <span className="hero__eyebrow-dot" aria-hidden="true" />
            {t('고지서 · 예약 안내 · 과태료 · 신청 안내', 'Bills · appointments · fines · applications')}
          </p>
          <h1 className="hero__title">
            {lang === 'ko' ? (
              <>
                공식 안내문, <mark>내 기기에서</mark> 평문으로.
              </>
            ) : (
              <>
                Official letters, <mark>in plain words</mark> — on your device.
              </>
            )}
          </h1>
          <p className="hero__lead">
            {t(
              '안내문을 붙여넣으면 마감일·금액·필요 서류·할 일을 문장 근거와 함께 뽑아 드려요. 체크리스트와 캘린더 일정으로 만들고, 원하면 기기 안 AI가 더 쉬운 말로 다시 써 줍니다. 문서는 어디로도 전송되지 않아요.',
              'Paste a notice and Plainly pulls out the deadline, amount, documents and to-dos — every fact linked to the sentence it came from. It becomes a checklist and calendar event, and an on-device AI can rewrite it in plainer words. Nothing you paste leaves your browser.',
            )}
          </p>
          <ul className="hero__chips">
            <li>{t('근거 문장 하이라이트', 'Evidence linked to source sentences')}</li>
            <li>{t('체크리스트 + 캘린더(.ics)', 'Checklist + calendar (.ics)')}</li>
            <li>{t('온디바이스 AI (WebGPU)', 'On-device AI (WebGPU)')}</li>
            <li>{t('업로드 0 · 무료 · 오픈소스', '0 uploads · free · open source')}</li>
          </ul>
        </section>

        <div className="workspace">
          <Composer
            t={t}
            lang={lang}
            text={text}
            sampleId={sampleId}
            history={history}
            onTextChange={onTextChange}
            onAnalyze={() => runAnalysis(text)}
            onClear={onClear}
            onSampleClick={onSampleClick}
            onFileText={onFileText}
            onOpenHistory={onOpenHistory}
            onDeleteHistory={onDeleteHistory}
            onClearHistory={onClearHistory}
            onToast={toast}
          />

          <ResultView
            analysis={analysis}
            lang={lang}
            t={t}
            checked={checked}
            onToggle={onToggleAction}
            onShowSource={onShowSource}
            sourceOpen={sourceOpen}
            onSourceToggle={setSourceOpen}
            pulse={pulse}
            onDownloadIcs={onDownloadIcs}
            onCopySummary={onCopySummary}
            onShare={onShare}
            onSpeak={onSpeak}
            speaking={speaking}
            canSpeak={canSpeak}
          />
        </div>
      </main>

      <Footer t={t} lang={lang} net={net} />

      {notice && (
        <div className="toast" role="status" aria-live="polite">
          <span>{notice}</span>
          <button type="button" aria-label="close" onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  )
}

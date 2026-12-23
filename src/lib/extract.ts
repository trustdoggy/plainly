import type {
  ActionItem,
  AmountHit,
  Analysis,
  Bilingual,
  ContactHit,
  DateHit,
  DocHit,
  DocType,
  HighlightSpan,
  RiskHit,
} from './types'
import { addDays, daysUntil, fmtKoDate, fmtEnDate, fmtTime, fmtMoney } from './format'

export const MAX_TEXT_LENGTH = 12000

interface Line {
  text: string
  start: number
  end: number
}

interface RawDate extends DateHit {
  priority: number
}

function linesOf(source: string): Line[] {
  const out: Line[] = []
  const re = /[^\r\n]+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source))) {
    const raw = m[0]
    const lead = raw.search(/\S/)
    if (lead < 0) continue
    const trimmed = raw.replace(/\s+$/, '')
    out.push({
      text: trimmed.slice(lead),
      start: m.index + lead,
      end: m.index + trimmed.length,
    })
  }
  return out
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function makeQuote(source: string, line: Line, start: number, end: number): string {
  if (line.text.length <= 120) return line.text
  const from = Math.max(line.start, start - 46)
  const to = Math.min(line.end, end + 46)
  const body = source.slice(from, to).replace(/\s+/g, ' ').trim()
  return `${from > line.start ? '…' : ''}${body}${to < line.end ? '…' : ''}`
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end
}

function makeDate(y: number, mo: number, d: number): Date | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  const date = new Date(y, mo - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null
  return date
}

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5,
  june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9,
  october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
}
const MONTH_WORD =
  'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec'

const DEADLINE_CUE_KO = /(까지|기한|마감|납기|납부|제출|신청|예약|방문|진료|검진|내원|갱신|만료|점검|유효|도착|일시)/
const DEADLINE_CUE_EN = /\b(deadline|due|until|no later than|expires?|expiry|by|submit|renew|appointment|scheduled|pay|payment)\b/i
const ISSUE_CUE_KO = /(작성일|발행일|안내일|보낸\s*날|문서번호|접수일|기준일|작성\s*기준)/
const ISSUE_CUE_EN = /\b(issued|dated|date of|reference no)\b/i
const EVENT_CUE = /(예약|진료|검진|방문|내원|일정|일시|appointment|visit|scheduled|check-?up|screening)/i

function findTime(lineText: string): { hhmm: string; raw: string } | undefined {
  let m = lineText.match(/(오전|오후)\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/)
  if (m) {
    let h = Number(m[2]) % 12
    if (m[1] === '오후') h += 12
    const mm = m[3] ? Number(m[3]) : 0
    if (h >= 0 && h <= 23 && mm <= 59) return { hhmm: `${pad2(h)}:${pad2(mm)}`, raw: m[0] }
  }
  m = lineText.match(/(?<!\d)(\d{1,2}):(\d{2})(?!\d)/)
  if (m) {
    const h = Number(m[1])
    const mm = Number(m[2])
    if (h <= 23 && mm <= 59) return { hhmm: `${pad2(h)}:${pad2(mm)}`, raw: m[0] }
  }
  if (EVENT_CUE.test(lineText)) {
    m = lineText.match(/(?<!\d)(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/)
    if (m) {
      const h = Number(m[1])
      if (h >= 6 && h <= 23) return { hhmm: `${pad2(h)}:${pad2(m[2] ? Number(m[2]) : 0)}`, raw: m[0] }
    }
  }
  return undefined
}

function inferYear(month: number, day: number, now: Date): { date: Date | null; inferred: boolean } {
  const thisYear = makeDate(now.getFullYear(), month, day)
  if (!thisYear) return { date: null, inferred: false }
  // A notice without a year is almost always about the nearest upcoming date.
  if (daysUntil(thisYear, now) < -30) {
    return { date: makeDate(now.getFullYear() + 1, month, day), inferred: true }
  }
  return { date: thisYear, inferred: false }
}

function extractDates(source: string, lines: Line[], now: Date): RawDate[] {
  const accepted: RawDate[] = []

  const lineAt = (offset: number): Line => {
    for (const l of lines) if (offset >= l.start && offset < l.end) return l
    return lines[lines.length - 1] ?? { text: source, start: 0, end: source.length }
  }

  const add = (
    start: number,
    end: number,
    raw: string,
    date: Date | null,
    hasYear: boolean,
    priority: number,
  ) => {
    if (accepted.some((a) => overlaps(a, { start, end }))) return
    const line = lineAt(start)
    accepted.push({
      start,
      end,
      raw,
      date,
      hasYear,
      kind: 'other',
      score: 0,
      quote: makeQuote(source, line, start, end),
      priority,
    })
  }

  const scan = (re: RegExp, build: (m: RegExpExecArray) => void) => {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(source))) {
      build(m)
      if (m[0].length === 0) re.lastIndex++
    }
  }

  // Full dates with an explicit year.
  scan(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*\([^)\n]{1,6}\))?/g, (m) => {
    add(m.index, m.index + m[0].length, m[0], makeDate(+m[1], +m[2], +m[3]), true, 4)
  })
  scan(/(?<!\d)(\d{4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})(?!\d)\.?/g, (m) => {
    add(m.index, m.index + m[0].length, m[0], makeDate(+m[1], +m[2], +m[3]), true, 4)
  })
  scan(new RegExp(`\\b(${MONTH_WORD})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi'), (m) => {
    const mo = MONTHS[m[1].toLowerCase()]
    add(m.index, m.index + m[0].length, m[0], makeDate(+m[3], mo, +m[2]), true, 4)
  })
  scan(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_WORD})\\.?,?\\s+(\\d{4})\\b`, 'gi'), (m) => {
    const mo = MONTHS[m[2].toLowerCase()]
    add(m.index, m.index + m[0].length, m[0], makeDate(+m[3], mo, +m[1]), true, 4)
  })

  // Month/day without a year — Korean.
  scan(/(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*\([^)\n]{1,6}\))?/g, (m) => {
    if (accepted.some((a) => overlaps(a, { start: m.index, end: m.index + m[0].length }))) return
    const { date, inferred } = inferYear(+m[1], +m[2], now)
    add(m.index, m.index + m[0].length, m[0], date, false, 3)
    if (inferred) {
      const hit = accepted[accepted.length - 1]
      if (hit && hit.start === m.index) hit.note = 'inferred-year'
    }
  })

  // Month/day without a year — numeric (only near a deadline cue).
  scan(/(?<!\d)(\d{1,2})\s*[./]\s*(\d{1,2})\.?(?!\d)/g, (m) => {
    const start = m.index
    const end = m.index + m[0].length
    if (accepted.some((a) => overlaps(a, { start, end }))) return
    const line = lineAt(start)
    const after = source.slice(end, Math.min(line.end, end + 12))
    if (!/(까지|부터|~|∼)/.test(after) && !/(까지|기한|마감|납부|제출|신청|예약|방문)/.test(line.text)) return
    const { date, inferred } = inferYear(+m[1], +m[2], now)
    add(start, end, m[0], date, false, 2)
    if (inferred) {
      const hit = accepted[accepted.length - 1]
      if (hit && hit.start === start) hit.note = 'inferred-year'
    }
  })

  // Score each date by how much the surrounding text looks like a deadline.
  accepted.sort((a, b) => a.start - b.start)
  for (const c of accepted) {
    const line = lineAt(c.start)
    const before = source.slice(Math.max(line.start, c.start - 26), c.start)
    const after = source.slice(c.end, Math.min(line.end, c.end + 18))
    let score = 0

    if (/^\s*[)\]}】]?\s*까지/.test(after)) {
      score += 6
      c.kind = 'due'
    }
    if (/(기한|마감일|납부|제출|신청|기일|마감|due|deadline|no later than|expires?|by|until)\s*[:：]?\s*$/i.test(before)) {
      score += 4
      if (c.kind !== 'due') c.kind = 'due'
    }
    if (DEADLINE_CUE_KO.test(line.text) || DEADLINE_CUE_EN.test(line.text)) score += 2
    if (/(신청기간|접수기간|신청\s*기간|납부기한|제출기한|due\s+date|deadline|application\s+period|closes\s+on)/i.test(line.text)) score += 1
    if (/\b(expires?|expiry|expiration|valid until)\b/i.test(line.text)) {
      score += 2
      if (c.kind === 'other') c.kind = 'due'
    }
    if ((/^\s*부터/.test(after) || /부터\s*$/.test(before)) && !/^\s*[)\]}】]?\s*까지/.test(after)) {
      c.kind = 'start'
      score -= 4
    }
    if (ISSUE_CUE_KO.test(before) || ISSUE_CUE_EN.test(before)) {
      score -= 8
      c.kind = 'other'
    }
    if (/\b(by|before)\s*$/i.test(before)) {
      score += 4
      c.kind = 'due'
    }
    c.score = score
  }

  // Ranges on one line: "Jan 5 ~ Jan 20" / "1월 5일부터 1월 20일까지"
  const byLine = new Map<Line, RawDate[]>()
  for (const c of accepted) {
    const line = lineAt(c.start)
    const arr = byLine.get(line) ?? []
    arr.push(c)
    byLine.set(line, arr)
  }
  for (const arr of byLine.values()) {
    arr.sort((a, b) => a.start - b.start)
    for (let i = 0; i + 1 < arr.length; i++) {
      const between = source.slice(arr[i].end, arr[i + 1].start)
      if (/^\s*(부터\s*)?[~∼\-–—]\s*$/.test(between) || /^\s*부터\s*$/.test(between)) {
        arr[i].kind = 'start'
        arr[i].score = Math.min(arr[i].score, 0)
        arr[i + 1].kind = 'due'
        arr[i + 1].score = Math.max(arr[i + 1].score, 5)
      }
    }
  }

  // Anything else on an appointment-ish line is an event date.
  for (const c of accepted) {
    if (c.kind === 'other' && c.score >= 2) {
      const line = lineAt(c.start)
      if (EVENT_CUE.test(line.text)) c.kind = 'event'
    }
    if (c.kind === 'event' || c.kind === 'due') {
      const line = lineAt(c.start)
      const t = findTime(line.text)
      if (t) {
        c.time = t.hhmm
        c.timeRaw = t.raw
      }
    }
  }

  return accepted
}

interface AmountCandidate extends AmountHit {}

const AMOUNT_LABEL_KO =
  /(총\s*납부\s*금액|납부할\s*금액|납부\s*금액|청구\s*금액|청구금액|부과\s*금액|결제\s*금액|합계\s*금액|총액|합계|과태료|범칙금|보험료|사용료|수수료|요금|지원\s*금액|지원금|환급금|환급액|위약금|변상금|금액)/
const AMOUNT_LABEL_EN = /\b(total amount|amount due|total|amount|fee|fine|balance|charge|premium)\b/i
const PAY_CUE = /(납부|청구|결제|입금|내야|납기|과태료|부과|pay|payment|due|amount|total|balance|charge|fee)/i

function extractAmounts(source: string, lines: Line[], blockers: { start: number; end: number }[]): AmountCandidate[] {
  const found: AmountCandidate[] = []
  const lineAt = (offset: number): Line => lines.find((l) => offset >= l.start && offset < l.end) ?? lines[lines.length - 1]

  const push = (start: number, end: number, raw: string, value: number, currency: 'KRW' | 'USD') => {
    const span = { start, end }
    if (found.some((f) => overlaps(f, span)) || blockers.some((b) => overlaps(b, span))) return
    const line = lineAt(start)
    const rawBefore = source.slice(Math.max(line.start, start - 30), start)
    // Only look at the label after the last separator so a total's label does not bleed into its breakdown.
    const cut = Math.max(rawBefore.lastIndexOf('■'), rawBefore.lastIndexOf('•'), rawBefore.lastIndexOf('('), rawBefore.lastIndexOf(','), rawBefore.lastIndexOf(';'))
    const before = cut >= 0 ? rawBefore.slice(cut + 1) : rawBefore
    const labelKo = before.match(AMOUNT_LABEL_KO)?.[1]
    const labelEn = before.match(AMOUNT_LABEL_EN)?.[1]
    let score = 0
    if (labelKo || labelEn) score += 3
    if (PAY_CUE.test(line.text)) score += 2
    if (AMOUNT_LABEL_KO.test(line.text)) score += 1
    found.push({
      start,
      end,
      raw: raw.trim(),
      value,
      currency,
      label: (labelKo ?? labelEn ?? (currency === 'KRW' ? '금액' : 'Amount')).replace(/\s+/g, ' '),
      score,
      quote: makeQuote(source, line, start, end),
    })
  }

  const scan = (re: RegExp, build: (m: RegExpExecArray) => void) => {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(source))) {
      build(m)
      if (m[0].length === 0) re.lastIndex++
    }
  }

  scan(/(?<![\d,])(\d{1,3}(?:,\d{3})+|\d+)\s*(만|억)?\s*원/g, (m) => {
    const base = Number(m[1].replace(/,/g, ''))
    if (!Number.isFinite(base) || base <= 0) return
    const mult = m[2] === '만' ? 10_000 : m[2] === '억' ? 100_000_000 : 1
    push(m.index, m.index + m[0].length, m[0], base * mult, 'KRW')
  })

  scan(/(?:US\s*\$|USD\s*|\$)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/g, (m) => {
    const whole = Number(m[1].replace(/,/g, ''))
    const frac = m[2] ? Number(`0.${m[2]}`) : 0
    if (!Number.isFinite(whole) || whole <= 0) return
    push(m.index, m.index + m[0].length, m[0], whole + frac, 'USD')
  })

  scan(/(?<![\d,])(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})\s*(?:USD|dollars?)\b/gi, (m) => {
    const value = Number(`${m[1].replace(/,/g, '')}.${m[2]}`)
    if (!Number.isFinite(value) || value <= 0) return
    push(m.index, m.index + m[0].length, m[0], value, 'USD')
  })

  // Deduplicate identical values; keep the highest-scoring mention.
  const byValue = new Map<string, AmountCandidate>()
  for (const f of found) {
    const key = `${f.currency}:${f.value}`
    const prev = byValue.get(key)
    if (!prev || f.score > prev.score || (f.score === prev.score && f.start < prev.start)) byValue.set(key, f)
  }
  return [...byValue.values()].sort((a, b) => b.score - a.score || a.start - b.start)
}

interface DocPattern {
  key: string
  re: RegExp
  ko: string
  en: string
}

const DOC_PATTERNS: DocPattern[] = [
  { key: 'resident_registration', re: /주민등록\s?등본/g, ko: '주민등록등본', en: 'resident registration certificate' },
  { key: 'resident_registration_short', re: /주민등록\s?초본/g, ko: '주민등록초본', en: 'resident registration excerpt' },
  { key: 'family_relations', re: /가족관계\s?증명서/g, ko: '가족관계증명서', en: 'family relations certificate' },
  { key: 'income_proof', re: /(?:소득\s?금액\s?증명원|소득\s?증빙\s?서류|소득\s?증빙)/g, ko: '소득증빙 서류', en: 'proof of income' },
  { key: 'employment', re: /재직\s?증명서/g, ko: '재직증명서', en: 'employment certificate' },
  { key: 'enrollment', re: /재학\s?증명서/g, ko: '재학증명서', en: 'enrollment certificate' },
  { key: 'transcript', re: /성적\s?증명서/g, ko: '성적증명서', en: 'transcript' },
  { key: 'degree', re: /(?:학위\s?증명서|졸업\s?증명서)/g, ko: '학위·졸업증명서', en: 'degree certificate' },
  { key: 'bankbook', re: /통장\s?사본/g, ko: '통장 사본', en: 'copy of bankbook' },
  { key: 'id_card', re: /(?:신분증|신분\s?증명서|주민등록증|운전면허증|여권)/g, ko: '신분증', en: 'photo ID' },
  { key: 'medical_cert', re: /(?:진단서|소견서)/g, ko: '진단서·소견서', en: 'medical certificate' },
  { key: 'receipt', re: /(?:영수증|\breceipt\b)/gi, ko: '영수증', en: 'receipt' },
  { key: 'application_form', re: /(?:신청서|신고서|(?:application|renewal)\s+form)/gi, ko: '신청서', en: 'application form' },
  { key: 'business_plan', re: /(?:사업\s?계획서|계획서)/g, ko: '사업계획서', en: 'project plan' },
  { key: 'vehicle_registration', re: /vehicle\s+registration/gi, ko: '차량등록증', en: 'vehicle registration' },
  { key: 'proof_of_address', re: /proof\s+of\s+address/gi, ko: '주소 증빙', en: 'proof of address' },
  { key: 'confirmation', re: /(?:확인서|confirmation\s+letter)/gi, ko: '확인서', en: 'confirmation letter' },
  { key: 'power_of_attorney', re: /위임장/g, ko: '위임장', en: 'power of attorney' },
  { key: 'contract', re: /(?:계약서|\bcontract\b)/gi, ko: '계약서', en: 'contract' },
  { key: 'bank_statement', re: /bank\s+statement/gi, ko: '은행 거래내역서', en: 'bank statement' },
  { key: 'insurance_card', re: /(?:건강\s?보험증|자격\s?확인서)/g, ko: '건강보험증·자격확인서', en: 'health insurance card' },
  { key: 'seal', re: /(?:인감\s?도장|도장|서명)/g, ko: '도장·서명', en: 'seal or signature' },
  { key: 'photo', re: /(?:반명함판?\s?사진|사진\s?\d장|사진\s?1매)/g, ko: '사진', en: 'passport photo' },
  { key: 'bill', re: /(?:고지서|납부서)/g, ko: '고지서', en: 'bill' },
  { key: 'proof_docs', re: /(?:증빙\s?서류|구비\s?서류|첨부\s?서류)/g, ko: '증빙 서류', en: 'supporting documents' },
  { key: 'registration_excerpt', re: /(?<!주민등록\s?)등본/g, ko: '등본', en: 'registration certificate' },
]

function extractDocuments(source: string, lines: Line[]): DocHit[] {
  const hits: DocHit[] = []
  const lineAt = (offset: number): Line => lines.find((l) => offset >= l.start && offset < l.end) ?? lines[lines.length - 1]
  for (const p of DOC_PATTERNS) {
    p.re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = p.re.exec(source))) {
      const span = { start: m.index, end: m.index + m[0].length }
      if (hits.some((h) => overlaps(h, span))) continue
      if (hits.some((h) => h.key === p.key)) break
      const line = lineAt(m.index)
      hits.push({
        start: span.start,
        end: span.end,
        key: p.key,
        ko: m[0].replace(/\s+/g, ' ').trim(),
        en: p.en,
        quote: makeQuote(source, line, span.start, span.end),
      })
      break
    }
  }
  hits.sort((a, b) => a.start - b.start)
  return hits.slice(0, 10)
}

function extractContacts(source: string, lines: Line[]): ContactHit[] {
  const hits: ContactHit[] = []
  const lineAt = (offset: number): Line => lines.find((l) => offset >= l.start && offset < l.end) ?? lines[lines.length - 1]
  const add = (kind: ContactHit['kind'], value: string, start: number, end: number, href: string) => {
    const span = { start, end }
    if (hits.some((h) => overlaps(h, span))) return
    hits.push({ kind, value, href, start, end, quote: makeQuote(source, lineAt(start), start, end) })
  }
  const scan = (re: RegExp, kind: ContactHit['kind'], hrefOf: (v: string) => string) => {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(source))) {
      const raw = m[0].replace(/[.,;:)\]]+$/, '')
      const end = m.index + raw.length
      add(kind, raw, m.index, end, hrefOf(raw))
      if (m[0].length === 0) re.lastIndex++
    }
  }
  scan(/https?:\/\/[^\s<>"')\]]+/g, 'url', (v) => v)
  scan(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'email', (v) => `mailto:${v}`)
  scan(/(?:\+82[-\s]?)?(?:0\d{1,2}[\s.-]\d{3,4}[\s.-]\d{4}|1[5-9]\d{2}[\s-]\d{4})/g, 'phone', (v) => `tel:${v.replace(/[^\d+]/g, '')}`)
  scan(/(?:\(\d{3}\)\s?|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b/g, 'phone', (v) => `tel:${v.replace(/[^\d+]/g, '')}`)
  scan(/www\.[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+(?:\/[^\s<>"')\]]*)?/g, 'url', (v) => `https://${v}`)
  hits.sort((a, b) => a.start - b.start)
  return hits.slice(0, 8)
}

interface RiskPattern {
  key: string
  re: RegExp
  ko: string
  en: string
}

const RISK_PATTERNS: RiskPattern[] = [
  { key: 'fine', re: /(?:과태료|범칙금)/g, ko: '과태료·범칙금 언급', en: 'Fine or penalty mentioned' },
  { key: 'late', re: /(?:가산금|연체료|연체|미납|체납|late fee|penalt(?:y|ies) for late)/g, ko: '연체·가산금 주의', en: 'Late-payment charges mentioned' },
  { key: 'deadline', re: /(?:기한\s*(?:을)?\s*(?:넘기|지키|엄수)|기한\s*내|기한까지|기한\s*후|deadline)/g, ko: '기한 엄수 문구', en: 'Hard deadline wording' },
  { key: 'loss', re: /(?:자격\s*상실|지급\s*정지|효력\s*(?:상실|정지)|취소|철회|terminat|revok|lose eligibility)/g, ko: '취소·자격 상실 가능성', en: 'Cancellation or loss of eligibility' },
  { key: 'urge', re: /(?:긴급|중요|반드시|필수|urgent|important|must)/g, ko: '중요·필수 표시', en: 'Marked urgent or required' },
  { key: 'retroactive', re: /(?:소급|환수|추징|clawback|recover)/g, ko: '소급·환수 가능성', en: 'Retroactive charge or clawback' },
]

function extractRisks(source: string, lines: Line[]): RiskHit[] {
  const hits: RiskHit[] = []
  const lineAt = (offset: number): Line => lines.find((l) => offset >= l.start && offset < l.end) ?? lines[lines.length - 1]
  for (const p of RISK_PATTERNS) {
    p.re.lastIndex = 0
    const m = p.re.exec(source)
    if (!m) continue
    const span = { start: m.index, end: m.index + m[0].length }
    if (hits.some((h) => overlaps(h, span))) continue
    hits.push({ ...span, key: p.key, ko: p.ko, en: p.en, quote: makeQuote(source, lineAt(m.index), span.start, span.end) })
  }
  hits.sort((a, b) => a.start - b.start)
  return hits.slice(0, 5)
}

const TYPE_KEYWORDS: Record<DocType, { ko: string[]; en: string[] }> = {
  payment: {
    ko: ['납부', '고지', '청구', '보험료', '요금', '납기', '입금', '자동이체', '납부금액', '청구서', '세금'],
    en: ['invoice', 'bill', 'payment', 'premium', 'amount due', 'payable', 'balance due'],
  },
  fine: {
    ko: ['과태료', '범칙금', '위반', '단속', '부과'],
    en: ['fine', 'penalty', 'violation', 'citation'],
  },
  appointment: {
    ko: ['예약', '진료', '검진', '검사', '내원', '방문 일시', '예약 시간', '예약일'],
    en: ['appointment', 'scheduled', 'check-up', 'screening', 'visit time'],
  },
  application: {
    ko: ['신청', '접수', '모집', '신청서', '신청 기간', '구비서류'],
    en: ['application', 'apply', 'submit your', 'registration'],
  },
  benefit: {
    ko: ['지원금', '환급', '수당', '장려금', '바우처', '지급'],
    en: ['grant', 'subsidy', 'refund', 'allowance', 'voucher', 'benefit payment'],
  },
  renewal: {
    ko: ['갱신', '연장', '재계약', '만료', '만기'],
    en: ['renewal', 'renew', 'expires', 'expiry'],
  },
  inspection: {
    ko: ['점검', '소독', '안전 점검', '정기검사', '시설 점검'],
    en: ['inspection', 'maintenance visit'],
  },
  general: { ko: [], en: [] },
}

const TYPE_ORDER: DocType[] = ['fine', 'payment', 'appointment', 'application', 'benefit', 'renewal', 'inspection']

function classify(source: string): { type: DocType; confidence: number } {
  const lower = source.toLowerCase()
  const scores: Record<string, number> = {}
  let total = 0
  for (const type of TYPE_ORDER) {
    let s = 0
    for (const kw of TYPE_KEYWORDS[type].ko) {
      const count = (source.match(new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length
      s += Math.min(count, 4)
    }
    for (const kw of TYPE_KEYWORDS[type].en) {
      const count = (lower.match(new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length
      s += Math.min(count, 4)
    }
    scores[type] = s
    total += s
  }
  let best: DocType = 'general'
  let bestScore = 0
  for (const type of TYPE_ORDER) {
    if (scores[type] > bestScore) {
      best = type
      bestScore = scores[type]
    }
  }
  if (bestScore < 2) return { type: 'general', confidence: 0 }
  const confidence = Math.min(0.95, Math.max(0.45, bestScore / Math.max(1, total)))
  return { type: best, confidence }
}

function detectLang(source: string): 'ko' | 'en' | 'mixed' {
  const hangul = (source.match(/[가-힣]/g) ?? []).length
  const latin = (source.match(/[A-Za-z]/g) ?? []).length
  if (hangul === 0) return 'en'
  if (hangul > latin * 0.35) return 'ko'
  return 'mixed'
}

function cleanTitleLine(line: string): string {
  return line
    .replace(/^[\s■□●○•·※*\-–—#>]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function guessTitle(lines: Line[]): string {
  const candidates = lines.slice(0, 8).map((l) => cleanTitleLine(l.text)).filter(Boolean)
  if (candidates.length === 0) return ''
  let best = candidates[0]
  let bestScore = -1
  for (const c of candidates) {
    if (c.length < 4 || c.length > 80) continue
    if (/^(?:https?:\/\/|www\.|0\d|\+82)/.test(c)) continue
    if (/^\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일/.test(c)) continue
    if (/^[\[(<].+[\])>]$/.test(c)) continue // an org tag like [한빛건강보험공단]
    let s = 0
    if (/(안내|통지|고지|청구|예약|신청|갱신|notice|permit|renewal|appointment|invoice|statement)/i.test(c)) s += 2
    if (/(안내문|통지서|고지서|청구서|납부\s?안내|예약\s?안내|신청\s?안내)\s*$/.test(c)) s += 2
    if (/(습니다|습니까|주세요|해요|입니다|하세요)[.!?]?$/.test(c)) s -= 3
    if (/^(고객님|안녕하세요|관심|귀하|존경)/.test(c)) s -= 3
    if (c.length >= 8 && c.length <= 52) s += 1
    if (s > bestScore) {
      bestScore = s
      best = c
    }
  }
  return best.length > 72 ? `${best.slice(0, 69).trim()}…` : best
}

function guessSender(lines: Line[]): string | undefined {
  const orgKo = /(?:공단|구청|시청|군청|주민센터|행정복지센터|병원|의료원|보건소|세무서|국세청|보험공사|관리사무소|아파트|주식회사|\(주\)|재단|공사|협회|대학교|학교|은행|카드|센터|청)$/
  const orgContained = /(?:공단|구청|시청|군청|주민센터|행정복지센터|보건소|세무서|병원|의료원|재단|공사|관리사무소|주식회사|\(주\)|대학교)/
  const orgEn = /\b(City of|County of|Department of|Office of|Hospital|Clinic|University|College|Authority|Agency|Commission|District|Services)\b/i
  const bodyEnding = /(습니다|습니까|주세요|해요|입니다|하세요|합니다)[.!?]?$/
  for (const l of lines.slice(0, 12)) {
    const t = cleanTitleLine(l.text)
    if (!t || t.length > 42) continue
    if (/(문의|전화|fax|http|www\.|@)/i.test(t)) continue
    if (bodyEnding.test(t)) continue
    const bare = t.replace(/^[\[(<「『]+|[\])>」』]+$/g, '').trim()
    if (orgKo.test(bare) || (orgContained.test(bare) && t.length <= 30)) return bare
    if (orgEn.test(t) && t.length <= 60) return t.replace(/^[\[(<]+|[\])>]+$/g, '').trim()
  }
  // "[국민건강보험공단]" style tag on its own line.
  for (const l of lines.slice(0, 6)) {
    const t = cleanTitleLine(l.text)
    if (/^[\[(<].+[\])>]$/.test(t) && t.length <= 40) return t.replace(/^[\[(<]+|[>\])]+$/g, '').trim()
  }
  return undefined
}

const GENERATED_ACTIONS: Record<DocType, Bilingual[]> = {
  payment: [
    { ko: '납부 금액과 납부기한 다시 확인하기', en: 'Double-check the amount and the due date' },
    { ko: '기한 안에 납부하고 납부확인서·영수증 보관하기', en: 'Pay before the deadline and keep the receipt' },
    { ko: '납부 방법과 문의처 확인하기', en: 'Check the payment methods and contact details' },
  ],
  fine: [
    { ko: '부과 사유와 이의신청 기한 확인하기', en: 'Check the reason for the fine and the appeal deadline' },
    { ko: '기한 안에 납부하거나 이의신청 하기', en: 'Pay by the deadline or file an objection in time' },
    { ko: '납부 영수증 보관하기', en: 'Keep the payment receipt' },
  ],
  appointment: [
    { ko: '예약 일시와 장소 확인하기', en: 'Confirm the appointment date, time and location' },
    { ko: '준비물(신분증 등) 챙기기', en: 'Pack what you need (photo ID, etc.)' },
    { ko: '방문 전 예약 변경·취소 규정 확인하기', en: 'Check the reschedule and cancellation rules' },
  ],
  application: [
    { ko: '필요 서류 빠짐없이 준비하기', en: 'Gather every required document' },
    { ko: '신청 기간 안에 신청서 제출하기', en: 'Submit the application within the window' },
    { ko: '접수 확인 문자·이메일 보관하기', en: 'Keep the confirmation text or email' },
  ],
  benefit: [
    { ko: '내가 해당되는지 자격 요건 확인하기', en: 'Check whether you meet the eligibility rules' },
    { ko: '필요 서류를 준비해 기한 안에 신청하기', en: 'Prepare the documents and apply before the deadline' },
    { ko: '지급 일정과 지급 방법 확인하기', en: 'Check when and how the payment arrives' },
  ],
  renewal: [
    { ko: '갱신 금액과 갱신 기한 확인하기', en: 'Check the renewal fee and deadline' },
    { ko: '기한 안에 갱신 절차 진행하기', en: 'Complete the renewal before the deadline' },
    { ko: '갱신 후 확인증·영수증 보관하기', en: 'Keep the confirmation after renewing' },
  ],
  inspection: [
    { ko: '점검 일정과 대상 확인하기', en: 'Confirm the inspection date and what is inspected' },
    { ko: '점검 전 준비 사항(출입 가능 시간 등) 확인하기', en: 'Check what to prepare (access hours, etc.)' },
  ],
  general: [
    { ko: '안내문의 날짜·금액·해야 할 일 확인하기', en: 'Check the dates, amounts and to-dos in the notice' },
    { ko: '불확실한 부분은 문의처에 물어보기', en: 'Ask the contact for anything unclear' },
  ],
}

const IMPERATIVE_KO =
  /(?:하세요|하십시오|하시기 바랍니다|하시길 바랍니다|해야\s*합니다|해야\s*해요|마세요|마시기 바랍니다|바랍니다|필요합니다|주세요|제출하|납부하|신청하|방문하|지참하|확인하|예약하|변경하|보관하|작성하|첨부하|연락하|제출|납부|지참)/

function normalizeAction(s: string): string {
  return s.replace(/[\s.,·•'"“”‘’()[\]{}<>~!?~…]/g, '')
}

function extractImperativeLines(source: string, lines: Line[], lang: 'ko' | 'en' | 'mixed', title: string): ActionItem[] {
  const out: ActionItem[] = []
  const titleNorm = normalizeAction(title)
  const candidates = lines
    .map((l) => ({ line: l, text: cleanTitleLine(l.text) }))
    .filter(({ text }) => text.length >= 8 && text.length <= 160)
    .filter(({ text }) => normalizeAction(text) !== titleNorm)
    .filter(({ text }) => !/^(?:문의|전화|팩스|fax|담당|주소|http|www\.|이메일|e-mail)/i.test(text))
    .filter(({ text }) => !/^[\d\s,.-]+원/.test(text))

  const scored: { line: Line; text: string; score: number }[] = []
  const isFactLabel = /^[\s■□●○•※*-]*(?:납부\s?기한|신청\s?기간|접수\s?기간|마감일|기한|금액|납부\s?금액|부과\s?금액|지원\s?금액|문의|연락처|전화|장소|일시|예약\s?일시|제출\s?서류|준비물|신청\s?자격|제출\s?방법|유의\s?사항|미납\s?시|이의\s?신청|방법)\s*[:：]/
  const isGreeting = /^(?:안녕하세요|감사합니다|존경하는|고객님|귀하|※|note\s*:|questions\?|thank you)/i
  for (const c of candidates) {
    if (isFactLabel.test(c.text) || isGreeting.test(c.text)) continue
    const hasHangul = /[가-힣]/.test(c.text)
    let score = 0
    if (hasHangul) {
      const m = c.text.match(new RegExp(IMPERATIVE_KO.source, 'g'))
      score = m ? m.length : 0
      if (/(하세요|하십시오|하시기 바랍니다|해야 합니다|마세요|바랍니다|(?:해|하여)\s*주세요)/.test(c.text)) score += 2
      if (/까지/.test(c.text) && /(제출|납부|신청|방문)/.test(c.text)) score += 1
    } else if (lang === 'en' || lang === 'mixed') {
      const m = c.text.match(/\b(please|must|should|submit|pay|bring|visit|apply|contact|keep|provide|complete|renew|call|ensure|due)\b/gi)
      score = m ? m.length : 0
      if (/\b(please|must|should)\b/i.test(c.text)) score += 1
    }
    if (score >= 2) scored.push({ ...c, line: c.line, score })
  }
  scored.sort((a, b) => b.score - a.score || a.line.start - b.line.start)
  for (const s of scored) {
    if (out.length >= 3) break
    const trimmed = s.text.length > 110 ? `${s.text.slice(0, 107).trim()}…` : s.text
    const norm = normalizeAction(trimmed)
    if (out.some((o) => normalizeAction(o.ko).includes(norm) || norm.includes(normalizeAction(o.ko)))) continue
    if (out.some((o) => o.span && overlaps(o.span, { start: s.line.start, end: s.line.end }))) continue
    out.push({
      id: `doc-${out.length}`,
      ko: trimmed,
      en: trimmed,
      span: { start: s.line.start, end: s.line.end },
      source: 'document',
    })
  }
  return out
}

function buildQuestions(
  docType: DocType,
  deadline: DateHit | undefined,
  amounts: AmountHit[],
  documents: DocHit[],
  lang: 'ko' | 'en',
): Bilingual[] {
  const qs: Bilingual[] = []
  if (deadline?.date && docType === 'appointment') {
    qs.push({
      ko: `${fmtKoDate(deadline.date)}${deadline.time ? ` ${fmtTime(deadline.time, 'ko')}` : ''} 예약인데, 늦으면 어떻게 되나요?`,
      en: `What happens if I arrive late for the appointment on ${fmtEnDate(deadline.date)}${deadline.time ? ` at ${fmtTime(deadline.time, 'en')}` : ''}?`,
    })
  } else if (deadline?.date) {
    qs.push({
      ko: `${fmtKoDate(deadline.date)}${deadline.time ? ` ${fmtTime(deadline.time, 'ko')}` : ''}이 지나면 어떤 불이익이 있나요?`,
      en: `What happens if I miss the deadline (${fmtEnDate(deadline.date)}${deadline.time ? `, ${fmtTime(deadline.time, 'en')}` : ''})?`,
    })
  }
  if (documents.length > 0 && docType !== 'payment' && docType !== 'fine') {
    qs.push({
      ko: '필요 서류 중 사본이나 온라인 제출로 대체할 수 있는 게 있나요?',
      en: 'Can any of the required documents be sent as a copy or submitted online?',
    })
  }
  if (amounts.length > 0 && docType !== 'appointment') {
    qs.push({
      ko: '이 금액을 나눠 내거나 자동이체 할인을 받을 수 있나요?',
      en: 'Can I pay this amount in installments or get a discount for automatic payment?',
    })
  }
  if (docType === 'appointment') {
    qs.push({
      ko: '일정을 바꿀 수 있는 마지막 시점은 언제인가요?',
      en: 'What is the latest time I can reschedule?',
    })
  } else if (docType === 'application' || docType === 'benefit') {
    qs.push({
      ko: '결과는 언제, 어떤 방법으로 알 수 있나요?',
      en: 'When and how will I be told the result of my application?',
    })
  } else if (docType === 'payment') {
    qs.push({
      ko: '납부가 제대로 됐는지 어떻게 확인하나요?',
      en: 'How can I confirm that my payment went through?',
    })
  } else if (docType === 'fine') {
    qs.push({
      ko: '이의신청은 어떤 방법으로 할 수 있나요?',
      en: 'How do I file an objection?',
    })
  }
  qs.push({
    ko: docType === 'appointment' ? '이 예약에 대해 물어볼 담당 부서는 어디인가요?' : '이 안내문에 대해 물어볼 담당 부서는 어디인가요?',
    en: docType === 'appointment' ? 'Which department should I contact about this appointment?' : 'Which department should I contact with questions about this notice?',
  })
  // Keep the language of the UI first; questions are stored bilingually either way.
  void lang
  return qs.slice(0, 4)
}

function buildGist(
  docType: DocType,
  deadline: DateHit | undefined,
  amounts: AmountHit[],
  documents: DocHit[],
  actions: ActionItem[],
  title: string,
): Bilingual {
  const koBits: string[] = []
  const enBits: string[] = []
  const isEvent = deadline?.kind === 'event'
  const koWhen = deadline?.date
    ? `${fmtKoDate(deadline.date)}${deadline.time ? ` ${fmtTime(deadline.time, 'ko')}` : ''}${isEvent ? '' : '까지'}`
    : ''
  const enWhen = deadline?.date
    ? `${isEvent ? 'on' : 'by'} ${fmtEnDate(deadline.date)}${deadline.time ? ` at ${fmtTime(deadline.time, 'en')}` : ''}`
    : ''
  const koAmount = amounts[0] ? fmtMoney(amounts[0].value, amounts[0].currency, 'ko') : ''
  const enAmount = amounts[0] ? fmtMoney(amounts[0].value, amounts[0].currency, 'en') : ''
  const koDocs = documents.length ? documents.slice(0, 3).map((d) => d.ko).join(', ') : ''
  const enDocs = documents.length ? documents.slice(0, 3).map((d) => d.en).join(', ') : ''
  const firstDocAction = actions.find((a) => a.source === 'document')

  switch (docType) {
    case 'payment':
      koBits.push(`${koWhen ? `${koWhen} ` : '기한 표시 없이 '}${koAmount ? `${koAmount}을` : '금액을'} 납부하는 안내예요.`)
      enBits.push(`A payment notice: ${enAmount ? `${enAmount} ` : 'an amount '}${enWhen ? `due ${enWhen}` : 'with no due date shown'}.`)
      break
    case 'fine':
      koBits.push(`${koWhen ? `${koWhen} ` : ''}${koAmount ? `${koAmount}을` : ''} 내야 하는 과태료·범칙금 안내예요.`.replace(/\s+/g, ' '))
      enBits.push(`A fine or penalty notice${enAmount ? ` for ${enAmount}` : ''}${enWhen ? `, due ${enWhen}` : ''}.`)
      break
    case 'appointment':
      koBits.push(`${koWhen || '일시가 적힌'} 방문·예약 일정이 있어요.${koDocs ? ` 챙길 것: ${koDocs}.` : ''}`)
      enBits.push(`An appointment${enWhen ? ` ${enWhen}` : ''}.${enDocs ? ` Bring: ${enDocs}.` : ''}`)
      break
    case 'application':
      koBits.push(`${koWhen ? `${koWhen} ` : ''}신청하는 안내예요.${koDocs ? ` 준비물: ${koDocs}.` : ''}`)
      enBits.push(`An application notice${enWhen ? ` (${enWhen})` : ''}.${enDocs ? ` Prepare: ${enDocs}.` : ''}`)
      break
    case 'benefit':
      koBits.push(`${koWhen ? `${koWhen} ` : ''}${koAmount ? `${koAmount} ` : ''}지원·환급을 신청하는 안내예요.`)
      enBits.push(`A benefit or refund notice${enAmount ? ` (${enAmount})` : ''}${enWhen ? `, ${enWhen}` : ''}.`)
      break
    case 'renewal':
      koBits.push(`${koWhen ? `${koWhen} ` : ''}${koAmount ? `${koAmount}을 내고 ` : ''}갱신해야 하는 안내예요.`)
      enBits.push(`A renewal notice${enAmount ? ` (${enAmount})` : ''}${enWhen ? `, due ${enWhen}` : ''}.`)
      break
    case 'inspection':
      koBits.push(`${koWhen ? `${koWhen} ` : ''}점검·검사 일정 안내예요.`)
      enBits.push(`An inspection notice${enWhen ? ` ${enWhen}` : ''}.`)
      break
    default: {
      koBits.push(`${koWhen ? `${koWhen} ` : ''}${koAmount ? `${koAmount} ` : ''}${documents.length ? `${koDocs} 등이 필요한 ` : ''}${!deadline && !amounts.length && !documents.length ? '날짜·금액이 뚜렷하지 않은 안내문이에요. 원문을 확인해 보세요.' : '안내문이에요.'}`)
      enBits.push(`${enAmount ? `${enAmount} ` : ''}${enWhen ? `${enWhen}: ` : ''}${enDocs ? `bring ${enDocs}. ` : ''}${firstDocAction ? firstDocAction.en : 'Notice — check the original for details.'}`)
    }
  }
  return { ko: koBits.join(' ').trim(), en: enBits.join(' ').trim() }
}

export function analyzeDocument(source: string, now: Date = new Date()): Analysis {
  const text = source.replace(/\r\n/g, '\n').slice(0, MAX_TEXT_LENGTH)
  const lines = linesOf(text)
  const contacts = extractContacts(text, lines)
  const dates = extractDates(text, lines, now)
  const amounts = extractAmounts(text, lines, contacts)
  const documents = extractDocuments(text, lines)
  const risks = extractRisks(text, lines)
  const { type: docType, confidence } = classify(text)
  const lang = detectLang(text)
  const title = guessTitle(lines) || (lang === 'en' ? 'Untitled notice' : '제목 없는 안내문')
  const sender = guessSender(lines)

  const dated = dates.filter((d) => d.date)
  const deadlineCandidates = dated
    .filter((d) => d.kind === 'due' || d.kind === 'event')
    .sort((a, b) => b.score - a.score || (a.date!.getTime() - b.date!.getTime()))
  let deadline: DateHit | undefined = deadlineCandidates.find((d) => d.score >= 2)
  if (!deadline) {
    const due = dated.filter((d) => d.kind === 'due').sort((a, b) => b.score - a.score)
    if (due.length) deadline = due[0]
  }

  // Relative deadlines like "7일 이내" / "within 7 days" when no calendar date was found.
  let unparsedDeadlineLine: string | undefined
  if (!deadline) {
    const rel = text.match(/(\d{1,3})\s*일\s*이내|within\s+(\d{1,3})\s+days?/i)
    if (rel) {
      const n = Number(rel[1] ?? rel[2])
      const relIndex = rel.index ?? 0
      if (n > 0 && n <= 365) {
        const line = lines.find((l) => relIndex >= l.start && relIndex < l.end) ?? lines[0]
        deadline = {
          start: relIndex,
          end: relIndex + rel[0].length,
          raw: rel[0],
          date: addDays(now, n),
          hasYear: true,
          kind: 'due',
          score: 1,
          quote: makeQuote(text, line, relIndex, relIndex + rel[0].length),
          note: 'relative',
        }
      }
    }
  }
  if (!deadline) {
    const looksDeadline = lines.find((l) => /(까지|기한|마감|deadline|due\s)/i.test(l.text))
    if (looksDeadline) unparsedDeadlineLine = looksDeadline.text.length > 140 ? `${looksDeadline.text.slice(0, 137)}…` : looksDeadline.text
  }

  // If this looks like an appointment, the event date is the useful anchor.
  if (deadline && docType === 'appointment' && deadline.kind !== 'due') deadline.kind = 'event'

  const generated: ActionItem[] = GENERATED_ACTIONS[docType].map((a, i) => ({
    id: `gen-${i}`,
    ko: a.ko,
    en: a.en,
    source: 'generated',
  }))
  const fromDoc = extractImperativeLines(text, lines, lang, title)
  const actions: ActionItem[] = [...generated.slice(0, 3), ...fromDoc].slice(0, 6)
  const questions = buildQuestions(docType, deadline, amounts, documents, lang === 'en' ? 'en' : 'ko')
  const gist = buildGist(docType, deadline, amounts, documents, actions, title)

  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now.getTime(),
    source: text,
    charCount: text.length,
    lang,
    docType,
    docTypeConfidence: confidence,
    title,
    sender,
    gist,
    deadline,
    dates: dates.map((d) => ({
      start: d.start, end: d.end, raw: d.raw, date: d.date, hasYear: d.hasYear, kind: d.kind,
      score: d.score, time: d.time, timeRaw: d.timeRaw, quote: d.quote, note: d.note,
    })),
    amounts,
    documents,
    contacts,
    risks,
    actions,
    questions,
    unparsedDeadlineLine,
  }
}

/** Non-overlapping highlight spans for the source text, priority: deadline > amount > doc > contact > date > risk. */
export function buildHighlights(a: Analysis): HighlightSpan[] {
  const spans: HighlightSpan[] = []
  const tryAdd = (s: HighlightSpan) => {
    if (spans.some((p) => overlaps(p, s))) return
    spans.push(s)
  }
  if (a.deadline) tryAdd({ start: a.deadline.start, end: a.deadline.end, kind: 'deadline' })
  for (const m of a.amounts) tryAdd({ start: m.start, end: m.end, kind: 'amount' })
  for (const d of a.documents) tryAdd({ start: d.start, end: d.end, kind: 'doc' })
  for (const c of a.contacts) tryAdd({ start: c.start, end: c.end, kind: 'contact' })
  for (const d of a.dates) {
    if (a.deadline && d.start === a.deadline.start && d.end === a.deadline.end) continue
    tryAdd({ start: d.start, end: d.end, kind: 'date' })
  }
  for (const r of a.risks) tryAdd({ start: r.start, end: r.end, kind: 'risk' })
  return spans.sort((x, y) => x.start - y.start)
}

export type { DateHit, AmountHit, DocHit, ContactHit, RiskHit }

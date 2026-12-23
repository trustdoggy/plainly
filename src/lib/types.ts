export type DocType =
  | 'payment'
  | 'fine'
  | 'appointment'
  | 'application'
  | 'benefit'
  | 'renewal'
  | 'inspection'
  | 'general'

export interface Span {
  start: number
  end: number
}

export interface DateHit extends Span {
  raw: string
  /** Normalized calendar date (local midnight). null when the text could not be resolved to a real day. */
  date: Date | null
  hasYear: boolean
  kind: 'due' | 'event' | 'start' | 'other'
  score: number
  /** Attached clock time as HH:MM when the same line mentions one, e.g. an appointment time. */
  time?: string
  timeRaw?: string
  quote: string
  note?: string
}

export interface AmountHit extends Span {
  raw: string
  value: number
  currency: 'KRW' | 'USD'
  label: string
  score: number
  quote: string
}

export interface DocHit extends Span {
  key: string
  ko: string
  en: string
  quote: string
}

export interface ContactHit extends Span {
  kind: 'phone' | 'url' | 'email'
  value: string
  href: string
  quote: string
}

export interface RiskHit extends Span {
  key: string
  ko: string
  en: string
  quote: string
}

export interface ActionItem {
  id: string
  ko: string
  en: string
  /** Present when the item comes from a sentence in the document. */
  span?: Span
  source: 'generated' | 'document'
}

export interface Bilingual {
  ko: string
  en: string
}

export interface Analysis {
  id: string
  createdAt: number
  source: string
  charCount: number
  lang: 'ko' | 'en' | 'mixed'
  docType: DocType
  docTypeConfidence: number
  title: string
  sender?: string
  gist: Bilingual
  deadline?: DateHit
  dates: DateHit[]
  amounts: AmountHit[]
  documents: DocHit[]
  contacts: ContactHit[]
  risks: RiskHit[]
  actions: ActionItem[]
  questions: Bilingual[]
  /** Lines that mention something that looks like a deadline but could not be resolved. */
  unparsedDeadlineLine?: string
}

export interface HighlightSpan extends Span {
  kind: 'deadline' | 'date' | 'amount' | 'doc' | 'contact' | 'risk'
}

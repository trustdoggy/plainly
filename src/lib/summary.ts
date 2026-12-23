import type { Analysis } from './types'
import { fmtKoDate, fmtEnDate, fmtTime, fmtMoney } from './format'

const TYPE_LABEL: Record<string, { ko: string; en: string }> = {
  payment: { ko: '납부 안내', en: 'Payment notice' },
  fine: { ko: '과태료·범칙금 안내', en: 'Fine or penalty notice' },
  appointment: { ko: '예약·방문 안내', en: 'Appointment notice' },
  application: { ko: '신청 안내', en: 'Application notice' },
  benefit: { ko: '지원·환급 안내', en: 'Benefit or refund notice' },
  renewal: { ko: '갱신 안내', en: 'Renewal notice' },
  inspection: { ko: '점검 안내', en: 'Inspection notice' },
  general: { ko: '안내문', en: 'Notice' },
}

export function typeLabel(docType: string, lang: 'ko' | 'en'): string {
  return TYPE_LABEL[docType]?.[lang] ?? docType
}

/** A plain-text summary the user can paste into a chat with family or a note app. */
export function buildPlainSummary(a: Analysis, lang: 'ko' | 'en', checked: Record<string, boolean>): string {
  const lines: string[] = []
  if (lang === 'ko') {
    lines.push(`[${a.title}]`)
    lines.push(a.gist.ko)
    if (a.deadline?.date) {
      lines.push(`• 일정: ${fmtKoDate(a.deadline.date)}${a.deadline.time ? ` ${fmtTime(a.deadline.time, 'ko')}` : ''}`)
    }
    if (a.amounts[0]) {
      lines.push(`• 금액: ${a.amounts[0].label} ${fmtMoney(a.amounts[0].value, a.amounts[0].currency, 'ko')}`)
    }
    if (a.documents.length) lines.push(`• 챙길 것: ${a.documents.map((d) => d.ko).join(', ')}`)
    if (a.contacts.length) lines.push(`• 문의: ${a.contacts.map((c) => c.value).join(' / ')}`)
    lines.push('')
    lines.push('할 일:')
    a.actions.forEach((act, i) => lines.push(`${checked[act.id] ? '[x]' : '[ ]'} ${i + 1}. ${act.ko}`))
  } else {
    lines.push(`[${a.title}]`)
    lines.push(a.gist.en)
    if (a.deadline?.date) {
      lines.push(`• When: ${fmtEnDate(a.deadline.date)}${a.deadline.time ? ` ${fmtTime(a.deadline.time, 'en')}` : ''}`)
    }
    if (a.amounts[0]) {
      lines.push(`• Amount: ${a.amounts[0].label} ${fmtMoney(a.amounts[0].value, a.amounts[0].currency, 'en')}`)
    }
    if (a.documents.length) lines.push(`• Bring: ${a.documents.map((d) => d.en).join(', ')}`)
    if (a.contacts.length) lines.push(`• Contact: ${a.contacts.map((c) => c.value).join(' / ')}`)
    lines.push('')
    lines.push('To do:')
    a.actions.forEach((act, i) => lines.push(`${checked[act.id] ? '[x]' : '[ ]'} ${i + 1}. ${act.en}`))
  }
  lines.push('')
  lines.push(lang === 'ko' ? '— Plainly가 기기 안에서 정리함 · plainly' : '— Summarized on-device with Plainly')
  return lines.join('\n')
}

import type { Analysis } from './types'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function icsDateTimeUTC(d: Date): string {
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  )
}

function icsDateLocal(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
}

function escapeIcs(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

function foldLine(line: string): string {
  // RFC 5545 says lines should be at most 75 octets; most clients accept longer lines,
  // but folding keeps it valid for strict parsers.
  const enc = new TextEncoder()
  if (enc.encode(line).length <= 75) return line
  const out: string[] = []
  let current = ''
  let currentBytes = 0
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (currentBytes + b > 73) {
      out.push(current)
      current = ' '
      currentBytes = 1
    }
    current += ch
    currentBytes += b
  }
  out.push(current)
  return out.join('\r\n')
}

export interface IcsEventInput {
  title: string
  description: string
  date: Date
  time?: string
}

function buildEvent(uid: string, stamp: string, input: IcsEventInput): string[] {
  const lines: string[] = []
  lines.push('BEGIN:VEVENT')
  lines.push(`UID:${uid}`)
  lines.push(`DTSTAMP:${stamp}`)
  if (input.time) {
    const [h, m] = input.time.split(':').map(Number)
    const start = new Date(input.date.getFullYear(), input.date.getMonth(), input.date.getDate(), h, m)
    const end = new Date(start.getTime() + 60 * 60 * 1000)
    const fmt = (d: Date) =>
      `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
    lines.push(`DTSTART:${fmt(start)}`)
    lines.push(`DTEND:${fmt(end)}`)
  } else {
    lines.push(`DTSTART;VALUE=DATE:${icsDateLocal(input.date)}`)
    const next = new Date(input.date)
    next.setDate(next.getDate() + 1)
    lines.push(`DTEND;VALUE=DATE:${icsDateLocal(next)}`)
  }
  lines.push(`SUMMARY:${escapeIcs(input.title)}`)
  if (input.description) lines.push(`DESCRIPTION:${escapeIcs(input.description)}`)
  lines.push('BEGIN:VALARM')
  lines.push('TRIGGER:-P1D')
  lines.push('ACTION:DISPLAY')
  lines.push(`DESCRIPTION:${escapeIcs(input.title)}`)
  lines.push('END:VALARM')
  if (input.time) {
    lines.push('BEGIN:VALARM')
    lines.push('TRIGGER:-PT2H')
    lines.push('ACTION:DISPLAY')
    lines.push(`DESCRIPTION:${escapeIcs(input.title)}`)
    lines.push('END:VALARM')
  }
  lines.push('END:VEVENT')
  return lines
}

export function buildIcs(a: Analysis, lang: 'ko' | 'en'): string | null {
  if (!a.deadline?.date) return null
  const stamp = icsDateTimeUTC(new Date())
  const uidSeed = `${a.deadline.date.getFullYear()}${a.deadline.date.getMonth() + 1}${a.deadline.date.getDate()}-${a.title.length}`
  const desc =
    lang === 'ko'
      ? `${a.gist.ko}\n\n출처: Plainly에서 분석한 안내문 (${a.sender ?? '발신처 미상'})`
      : `${a.gist.en}\n\nSource: a notice analyzed with Plainly (${a.sender ?? 'sender unknown'})`
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Plainly//Notice Decoder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...buildEvent(`${uidSeed}@plainly.local`, stamp, {
      title: (lang === 'ko' ? `[Plainly] ${a.title}` : `[Plainly] ${a.title}`).slice(0, 120),
      description: desc,
      date: a.deadline.date,
      time: a.deadline.time,
    }),
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

export function icsFileName(a: Analysis): string {
  const iso = a.deadline?.date
  const datePart = iso ? `${iso.getFullYear()}${pad(iso.getMonth() + 1)}${pad(iso.getDate())}` : 'deadline'
  return `plainly-${datePart}.ics`
}

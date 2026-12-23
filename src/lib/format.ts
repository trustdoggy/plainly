const KO_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function addDays(d: Date, days: number): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  out.setDate(out.getDate() + days)
  return out
}

/** Whole days from `now` to `target` (positive = future). */
export function daysUntil(target: Date, now: Date): number {
  const a = startOfDay(target).getTime()
  const b = startOfDay(now).getTime()
  return Math.round((a - b) / 86_400_000)
}

export function fmtKoDate(d: Date): string {
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${KO_WEEKDAYS[d.getDay()]})`
}

export function fmtEnDate(d: Date): string {
  return `${EN_WEEKDAYS[d.getDay()]}, ${EN_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

export function fmtKoShort(d: Date): string {
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}

export function fmtEnShort(d: Date): string {
  return `${EN_MONTHS[d.getMonth()]} ${d.getDate()}`
}

export function toIsoDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function fmtTime(hhmm24: string, lang: 'ko' | 'en'): string {
  const [hStr, mStr] = hhmm24.split(':')
  const h = Number(hStr)
  const m = mStr ?? '00'
  if (lang === 'en') {
    const suffix = h < 12 ? 'AM' : 'PM'
    const h12 = h % 12 === 0 ? 12 : h % 12
    return `${h12}:${m} ${suffix}`
  }
  const suffix = h < 12 ? '오전' : '오후'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m === '00' ? `${suffix} ${h12}시` : `${suffix} ${h12}시 ${m}분`
}

export function fmtWon(value: number, currency: 'KRW' | 'USD' = 'KRW'): string {
  if (currency === 'USD') {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: value % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`
  }
  return `${Math.round(value).toLocaleString('ko-KR')}원`
}

export function fmtMoney(value: number, currency: 'KRW' | 'USD', lang: 'ko' | 'en'): string {
  if (currency === 'KRW' && lang === 'en') {
    return `₩${Math.round(value).toLocaleString('en-US')}`
  }
  return fmtWon(value, currency)
}

export function dDayLabel(date: Date, now: Date, lang: 'ko' | 'en'): { text: string; tone: 'past' | 'today' | 'soon' | 'later' } {
  const diff = daysUntil(date, now)
  let text: string
  if (diff === 0) text = lang === 'ko' ? '오늘 (D-DAY)' : 'Today (D-0)'
  else if (diff > 0) text = `D-${diff}`
  else text = lang === 'ko' ? `D+${-diff} (지남)` : `D+${-diff} (passed)`
  const tone = diff < 0 ? 'past' : diff === 0 ? 'today' : diff <= 7 ? 'soon' : 'later'
  return { text, tone }
}

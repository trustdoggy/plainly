import { describe, expect, it } from 'vitest'
import { analyzeDocument, buildHighlights, MAX_TEXT_LENGTH } from './extract'
import { SAMPLES } from './samples'
import { toIsoDate } from './format'

const NOW = new Date(2026, 11, 19, 15, 0, 0)

function sample(id: string) {
  const s = SAMPLES.find((x) => x.id === id)
  if (!s) throw new Error(`no sample ${id}`)
  return s.text
}

describe('payment notice (Korean)', () => {
  const a = analyzeDocument(sample('payment'), NOW)

  it('classifies as payment and finds the deadline', () => {
    expect(a.docType).toBe('payment')
    expect(a.lang).toBe('ko')
    expect(a.deadline?.date && toIsoDate(a.deadline.date)).toBe('2026-12-31')
    expect(a.deadline?.raw).toContain('2026년 12월 31일')
    expect(a.deadline?.score).toBeGreaterThanOrEqual(6)
  })

  it('finds the total amount first and keeps the breakdown', () => {
    expect(a.amounts[0].value).toBe(148320)
    expect(a.amounts[0].currency).toBe('KRW')
    expect(a.amounts.map((x) => x.value)).toEqual(expect.arrayContaining([132410, 15910]))
  })

  it('finds contacts, documents and risks', () => {
    expect(a.contacts.map((c) => c.value)).toEqual(expect.arrayContaining(['1588-0000', 'www.hanbit-nhis.example.kr']))
    expect(a.documents.map((d) => d.ko)).toContain('영수증')
    expect(a.risks.map((r) => r.key)).toEqual(expect.arrayContaining(['late', 'deadline']))
  })

  it('builds a Korean gist with date and amount, plus an English gist', () => {
    expect(a.gist.ko).toContain('2026년 12월 31일')
    expect(a.gist.ko).toContain('148,320원')
    expect(a.gist.en).toContain('148,320')
  })

  it('gives every fact a quote that exists in the source', () => {
    for (const f of [...a.amounts, ...a.documents, ...a.contacts, ...a.risks]) {
      expect(a.source.slice(f.start, f.end).length).toBeGreaterThan(0)
      expect(a.source).toContain(f.quote.replace(/^…|…$/g, ''))
    }
    expect(a.deadline && a.source.slice(a.deadline.start, a.deadline.end)).toBe(a.deadline?.raw)
  })

  it('produces non-overlapping highlights', () => {
    const hs = buildHighlights(a)
    for (let i = 1; i < hs.length; i++) expect(hs[i].start).toBeGreaterThanOrEqual(hs[i - 1].end)
  })
})

describe('appointment notice (Korean)', () => {
  const a = analyzeDocument(sample('appointment'), NOW)

  it('classifies as appointment and anchors the event time', () => {
    expect(a.docType).toBe('appointment')
    expect(a.deadline?.kind).toBe('event')
    expect(a.deadline?.date && toIsoDate(a.deadline.date)).toBe('2027-01-14')
    expect(a.deadline?.time).toBe('09:30')
    expect(a.gist.ko).toContain('오전 9시 30분')
  })

  it('finds documents and phone', () => {
    expect(a.documents.map((d) => d.ko)).toEqual(expect.arrayContaining(['신분증', '건강보험증']))
    expect(a.contacts.some((c) => c.kind === 'phone' && c.value === '02-0000-0000')).toBe(true)
  })

  it('does not treat the "전날 오후 6시" remark as a deadline', () => {
    expect(a.dates.filter((d) => d.kind === 'due')).toHaveLength(0)
  })
})

describe('application notice (Korean)', () => {
  const a = analyzeDocument(sample('application'), NOW)

  it('classifies as application and picks the window end as the deadline', () => {
    expect(a.docType).toBe('application')
    expect(a.deadline?.date && toIsoDate(a.deadline.date)).toBe('2027-01-20')
    const start = a.dates.find((d) => d.kind === 'start')
    expect(start?.date && toIsoDate(start.date)).toBe('2027-01-05')
  })

  it('finds grant amount and required documents', () => {
    expect(a.amounts[0].value).toBe(3_000_000)
    expect(a.documents.map((d) => d.ko)).toEqual(
      expect.arrayContaining(['신청서', '사업계획서', '주민등록등본', '통장 사본']),
    )
    expect(a.documents.map((d) => d.ko)).not.toContain('등본')
  })
})

describe('English renewal notice', () => {
  const a = analyzeDocument(sample('permit-en'), NOW)

  it('classifies as renewal, uses the "by" date as the deadline', () => {
    expect(a.docType).toBe('renewal')
    expect(a.lang).toBe('en')
    expect(a.deadline?.date && toIsoDate(a.deadline.date)).toBe('2027-01-15')
    expect(a.dates.some((d) => d.date && toIsoDate(d.date) === '2026-12-31')).toBe(true)
  })

  it('finds USD amounts, US phone, url and documents', () => {
    expect(a.amounts[0]).toMatchObject({ value: 45, currency: 'USD' })
    expect(a.amounts.map((x) => x.value)).toContain(15)
    expect(a.contacts.map((c) => c.value)).toEqual(expect.arrayContaining(['(555) 555-0199', 'www.maplewood.example.gov/parking']))
    expect(a.documents.map((d) => d.en)).toEqual(expect.arrayContaining(['vehicle registration', 'proof of address', 'application form']))
    expect(a.risks.map((r) => r.key)).toContain('late')
  })

  it('sets title and sender', () => {
    expect(a.title).toBe('Residential Parking Permit Renewal Notice')
    expect(a.sender).toContain('City of Maplewood')
    expect(a.gist.en.toLowerCase()).toContain('renewal')
  })
})

describe('fine notice (Korean)', () => {
  const a = analyzeDocument(sample('fine'), NOW)

  it('classifies as fine with risk flags', () => {
    expect(a.docType).toBe('fine')
    expect(a.deadline?.date && toIsoDate(a.deadline.date)).toBe('2027-01-08')
    expect(a.amounts[0].value).toBe(120000)
    expect(a.risks.map((r) => r.key)).toEqual(expect.arrayContaining(['fine', 'late', 'deadline']))
  })
})

describe('edge cases', () => {
  it('handles an empty-ish text without throwing', () => {
    const a = analyzeDocument('   ', NOW)
    expect(a.docType).toBe('general')
    expect(a.deadline).toBeUndefined()
    expect(a.amounts).toHaveLength(0)
  })

  it('infers the next year when a month/day has already passed', () => {
    const a = analyzeDocument('신청 기한: 1월 9일까지 제출하세요.', NOW)
    expect(a.deadline?.date && toIsoDate(a.deadline.date)).toBe('2027-01-09')
    expect(a.deadline?.note).toBe('inferred-year')
  })

  it('keeps the current year for dates still ahead', () => {
    const a = analyzeDocument('납부기한: 12월 28일까지', NOW)
    expect(a.deadline?.date && toIsoDate(a.deadline.date)).toBe('2026-12-28')
    expect(a.deadline?.note).toBeUndefined()
  })

  it('recognises relative deadlines', () => {
    const a = analyzeDocument('안내문을 받은 날부터 7일 이내에 이의신청을 하세요.', NOW)
    expect(a.deadline?.note).toBe('relative')
    expect(a.deadline?.date && toIsoDate(a.deadline.date)).toBe('2026-12-26')
  })

  it('does not treat an issue date as a deadline', () => {
    const a = analyzeDocument('작성일: 2026년 12월 10일\n안내문을 보내드립니다.', NOW)
    expect(a.deadline).toBeUndefined()
  })

  it('truncates overly long input', () => {
    const a = analyzeDocument('가'.repeat(MAX_TEXT_LENGTH + 500), NOW)
    expect(a.charCount).toBe(MAX_TEXT_LENGTH)
  })

  it('handles "만원" amounts', () => {
    const a = analyzeDocument('과태료: 5만원\n납부기한: 2027년 1월 3일까지', NOW)
    expect(a.amounts[0].value).toBe(50000)
  })
})

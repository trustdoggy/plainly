export type Lang = 'ko' | 'en'
export type T = (ko: string, en: string) => string

export function makeT(lang: Lang): T {
  return (ko, en) => (lang === 'ko' ? ko : en)
}

export function readSavedLang(): Lang {
  try {
    const saved = localStorage.getItem('plainly.lang')
    if (saved === 'ko' || saved === 'en') return saved
  } catch {
    /* ignore */
  }
  try {
    const nav = (navigator.language || '').toLowerCase()
    return nav.startsWith('ko') ? 'ko' : 'en'
  } catch {
    return 'en'
  }
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem('plainly.lang', lang)
  } catch {
    /* ignore */
  }
}

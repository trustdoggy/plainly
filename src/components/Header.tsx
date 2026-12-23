import type { Lang, T } from '../lib/i18n'

interface HeaderProps {
  lang: Lang
  t: T
  onToggleLang: (lang: Lang) => void
}

export function Header({ lang, t, onToggleLang }: HeaderProps) {
  return (
    <header className="site-header">
      <div className="site-header__inner">
        <a className="brand" href="#top" aria-label="Plainly home">
          <svg className="brand__mark" viewBox="0 0 64 64" aria-hidden="true">
            <rect width="64" height="64" rx="14" fill="currentColor" />
            <path
              d="M15 18.5c0-1.4 1.1-2.5 2.5-2.5h22.6L49 24.6V45.5c0 1.4-1.1 2.5-2.5 2.5h-29c-1.4 0-2.5-1.1-2.5-2.5v-27z"
              fill="#fbf7ec"
            />
            <path d="M40 16v7.1c0 1 .8 1.9 1.9 1.9H49" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M22 32.5h18M22 38.5h18M22 44.5h11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M22 26.5h10" stroke="#b5432e" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
          <span className="brand__text">
            <span className="brand__name">Plainly</span>
            <span className="brand__sub">{t('안내문 해독기', 'notice decoder')}</span>
          </span>
        </a>

        <div className="site-header__right">
          <span className="privacy-pill" title={t('문서는 이 기기 안에서만 처리됩니다', 'Your document stays in this browser')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path d="M9 12.2l2.1 2.1L15.3 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{t('온디바이스 · 업로드 0', 'On-device · 0 uploads')}</span>
          </span>
          <div className="lang-switch" role="group" aria-label={t('언어 선택', 'Language')}>
            <button
              type="button"
              className={lang === 'ko' ? 'is-active' : ''}
              aria-pressed={lang === 'ko'}
              onClick={() => onToggleLang('ko')}
            >
              한국어
            </button>
            <button
              type="button"
              className={lang === 'en' ? 'is-active' : ''}
              aria-pressed={lang === 'en'}
              onClick={() => onToggleLang('en')}
            >
              EN
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}

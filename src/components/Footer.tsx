import type { Lang, T } from '../lib/i18n'
import type { NetStats } from '../lib/netlog'

interface FooterProps {
  t: T
  lang: Lang
  net: NetStats
}

export function Footer({ t, lang, net }: FooterProps) {
  const noRequests = net.count === 0
  return (
    <footer className="site-footer">
      <div className="site-footer__grid">
        <section>
          <h3>{t('어떤 순서로 동작하나요', 'How it works')}</h3>
          <ol>
            <li>
              {t(
                '문장 속에서 날짜·금액·서류·연락처를 규칙 기반으로 뽑고, 어느 문장에서 나온 사실인지 연결합니다.',
                'A rules-based extractor finds dates, amounts, documents and contacts, and links every fact to the sentence it came from.',
              )}
            </li>
            <li>
              {t(
                '뽑은 사실로 한 줄 요지, 체크리스트, 캘린더(.ics), 물어볼 질문을 만듭니다.',
                'From those facts it builds a one-line gist, a checklist, an .ics calendar file and questions to ask.',
              )}
            </li>
            <li>
              {t(
                '원하면 브라우저 안에서 Qwen2.5-0.5B 모델(Transformers.js · WebGPU/CPU)로 쉬운 말 설명을 생성합니다.',
                'On request, Qwen2.5-0.5B runs inside the browser (Transformers.js · WebGPU/CPU) to write a plain-language explanation.',
              )}
            </li>
          </ol>
        </section>
        <section>
          <h3>{t('비용과 개인정보', 'Cost & privacy')}</h3>
          <ul>
            <li>
              {t(
                '호스팅: AWS Amplify Gen 3 Basic 플랜 — $0/월 (월 5 vCPU-hr 빌드, 100GB 전송, 100만 요청 포함, 초과 시 유료 과금 없이 일시정지).',
                'Hosting: AWS Amplify Gen 3 Basic — $0/month (5 vCPU-hr of builds, 100 GB transfer, 1M requests; when an allowance runs out it pauses instead of billing).',
              )}
            </li>
            <li>
              {t(
                '백엔드·데이터베이스·API 키 없음. AI 추론은 전부 사용자의 기기에서 실행됩니다.',
                'No backend, database or API keys. All AI inference runs on the visitor’s device.',
              )}
            </li>
            <li>
              {t(
                '최근 분석과 체크 표시는 이 브라우저의 localStorage에만 남고, 서버로는 아무것도 보내지 않습니다.',
                'Recent analyses and ticked items live only in this browser’s localStorage. Nothing is sent to a server.',
              )}
            </li>
            <li>
              {t('오픈 소스 · MIT 라이선스', 'Open source · MIT license')}
            </li>
          </ul>
        </section>
      </div>

      <div className={`net-meter ${noRequests ? 'net-meter--zero' : ''}`} role="status" aria-live="polite">
        <span className="net-meter__dot" aria-hidden="true" />
        {noRequests
          ? t(
              '이 페이지가 외부로 보낸 요청: 0건 — 문서가 어디로도 전송되지 않았어요.',
              'Off-site requests made by this page: 0 — nothing you pasted has left your browser.',
            )
          : t(
              `이 페이지가 외부로 보낸 요청: ${net.count}건 (${net.hosts.join(', ')}) — AI 모델 파일을 내려받기 위한 것뿐, 문서 내용은 전송되지 않아요.`,
              `Off-site requests made by this page: ${net.count} (${net.hosts.join(', ')}) — only for fetching AI model files. Your document text is never sent.`,
            )}
      </div>

      <div className="site-footer__base">
        <span>Plainly — {t('안내문을 내 기기에서, 평문으로.', 'official letters, in plain words, on your device.')}</span>
        <span className="site-footer__entry">AWS Amplify Your Ideas 2027 · #AWSAmplifyCompetition</span>
      </div>
      <p className="sr-only">{lang === 'ko' ? '한국어' : 'English'}</p>
    </footer>
  )
}

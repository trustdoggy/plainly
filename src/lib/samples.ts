export interface SampleDoc {
  id: string
  labelKo: string
  labelEn: string
  hintKo: string
  hintEn: string
  text: string
}

export const SAMPLES: SampleDoc[] = [
  {
    id: 'payment',
    labelKo: '건강보험료 납부',
    labelEn: 'Health premium bill',
    hintKo: '마감일·금액이 있는 납부 안내',
    hintEn: 'A payment notice with a due date',
    text: `[한빛건강보험공단]

2026년 12월분 지역건강보험료 납부 안내문

안녕하세요. 한빛건강보험공단입니다.
2026년 12월분 건강보험료 납부 일정을 아래와 같이 안내드립니다.

■ 납부기한: 2026년 12월 31일(목)까지
■ 납부금액: 총 148,320원 (건강보험료 132,410원, 장기요양보험료 15,910원)
■ 납부방법: 자동이체, 가상계좌 입금, 공단 홈페이지 납부
■ 유의사항: 납부기한을 넘기면 연체금과 가산금이 부과될 수 있습니다.
■ 문의: 한빛건강보험공단 1588-0000 (평일 09:00~18:00), www.hanbit-nhis.example.kr

납부 후에는 영수증을 보관해 주세요.

※ 이 문서는 샘플입니다. 실제 기관에서 발송한 안내문이 아닙니다.`,
  },
  {
    id: 'appointment',
    labelKo: '건강검진 예약',
    labelEn: 'Check-up appointment',
    hintKo: '예약 일시와 준비물 안내',
    hintEn: 'An appointment with date, time and what to bring',
    text: `서울든든병원 건강검진센터

2027년 건강검진 예약 안내

고객님, 아래 일정으로 건강검진 예약이 완료되었습니다.

■ 예약 일시: 2027년 1월 14일(목) 오전 9시 30분
■ 장소: 서울든든병원 3층 건강검진센터
■ 준비물: 신분증, 건강보험증
■ 검사 전 주의사항: 검사 8시간 전부터 금식해 주세요. 물은 소량 가능합니다.
■ 예약 변경: 방문 전날 오후 6시까지 전화로 변경할 수 있습니다.
■ 문의: 02-0000-0000 (평일 09:00~18:00)

예약 시간보다 10분 먼저 도착해 주세요.

※ 이 문서는 샘플입니다. 실제 병원에서 발송한 안내문이 아닙니다.`,
  },
  {
    id: 'application',
    labelKo: '배움터 지원사업 신청',
    labelEn: 'Grant application',
    hintKo: '신청 기간·서류·지원금 안내',
    hintEn: 'An application window with documents and funding',
    text: `영등포구청 교육지원과

2027년 우리동네 배움터 지원사업 신청 안내

영등포구에서는 주민이 직접 운영하는 마을 배움터를 지원합니다.
관심 있는 주민과 단체는 아래 내용을 확인해 신청해 주세요.

■ 신청기간: 2027년 1월 5일(화)부터 2027년 1월 20일(수)까지
■ 지원금액: 최대 3,000,000원
■ 신청자격: 영등포구에 주소를 둔 주민 또는 등록 단체
■ 제출서류: 신청서, 사업계획서, 주민등록등본, 통장 사본
■ 제출방법: 영등포구청 교육지원과 방문 또는 전자우편 제출
■ 문의: 영등포구청 교육지원과 02-0000-0000

결과는 2027년 2월 10일(수)까지 개별 통보합니다.

※ 이 문서는 샘플입니다. 실제 기관에서 발송한 안내문이 아닙니다.`,
  },
  {
    id: 'permit-en',
    labelKo: 'Parking permit (EN)',
    labelEn: 'Parking permit (EN)',
    hintKo: '영문 갱신 안내 예시',
    hintEn: 'English renewal notice',
    text: `City of Maplewood — Parking Services

Residential Parking Permit Renewal Notice

Your residential parking permit for Zone B expires on December 31, 2026. Please renew your permit by January 15, 2027 to keep parking access in your zone.

Permit fee: $45.00 (annual)
How to renew: Submit the online renewal form and upload a copy of your vehicle registration and proof of address.
Late renewals will be charged a $15.00 late fee.
Questions? Call (555) 555-0199 or visit www.maplewood.example.gov/parking

Thank you for parking with the City of Maplewood.

Note: This is a sample document, not a real notice.`,
  },
  {
    id: 'fine',
    labelKo: '과태료 부과 통지',
    labelEn: 'Fine notice',
    hintKo: '과태료·가산금·이의신청 안내',
    hintEn: 'A fine with late charges and appeal rights',
    text: `서울특별시 영등포구청 교통행정과

자동차 의무보험 미가입 과태료 부과 통지서

귀하의 차량(서울 00가 0000)은 자동차손해배상 보장법에 따른 의무보험에 가입되지 않아 과태료가 부과되었습니다.

■ 부과금액: 120,000원
■ 납부기한: 2027년 1월 8일(금)까지
■ 미납 시: 기한을 넘기면 가산금이 추가 부과되며, 번호판 영치 대상이 될 수 있습니다.
■ 이의신청: 처분을 받은 날부터 60일 이내에 이의신청을 할 수 있습니다.
■ 문의: 영등포구청 교통행정과 02-0000-0000

※ 이 문서는 샘플입니다. 실제 기관에서 발송한 안내문이 아닙니다.`,
  },
]

// 화면 개발과 초기 표시에서 사용하는 예시 문서와 할 일 데이터
export const initialDocuments = [
  {
    id: 1,
    title: "현장체험학습 안내서.pdf",
    type: "PDF",
    source: "대구소프트웨어마이스터고",
    createdAt: "2026.08.29",
    dday: 1,
    summary: "9월 18일 현장체험학습 참가 동의서와 비용 납부 안내입니다.",
    keywords: ["현장학습", "동의서", "납부"],
    tasks: [
      {
        id: 101,
        title: "참가 동의서 제출",
        dueDate: "2026-09-01",
        isDone: false,
      },
      {
        id: 102,
        title: "체험학습 비용 납부",
        dueDate: "2026-09-03",
        isDone: true,
      },
    ],
  },
  {
    id: 2,
    title: "여름방학 특강 신청 안내.docx",
    type: "DOCX",
    source: "교무부",
    createdAt: "2026.08.27",
    dday: 3,
    summary: "여름방학 특강 신청 기간과 수강 장소 안내입니다.",
    keywords: ["특강", "신청", "방학"],
    tasks: [
      {
        id: 201,
        title: "특강 신청서 제출",
        dueDate: "2026-09-03",
        isDone: false,
      },
    ],
  },
  {
    id: 3,
    title: "건강검진 결과서 제출 안내.txt",
    type: "TXT",
    source: "보건실",
    createdAt: "2026.08.25",
    dday: 6,
    summary: "건강검진 결과서 제출 대상과 제출 장소 안내입니다.",
    keywords: ["건강검진", "결과서", "보건실"],
    tasks: [
      {
        id: 301,
        title: "검진 결과서 보건실 제출",
        dueDate: "2026-09-06",
        isDone: true,
      },
      { id: 302, title: "미제출 학생 명단 확인", dueDate: "", isDone: false },
    ],
  },
];

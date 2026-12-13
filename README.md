# 요약바다

긴 공지와 문서를 요약하고, 핵심 키워드와 해야 할 일을 한곳에서 관리하는 서비스입니다.

## 실행

프런트엔드:

```bash
npm ci
npm run dev
```

API 서버:

```bash
cd server
npm ci
cp .env.example .env
npm start
```

`server/.env`에 `GEMINI_API_KEY`와 운영 환경의 `JWT_SECRET`을 설정하세요. 실제 비밀값이 든 `.env`는 Git에 포함하지 않습니다.

## 배포

프런트엔드는 GitHub Pages에서 제공하며, `.github/workflows/deploy.yml`이 `main` 브랜치 푸시 때 자동 배포합니다. API 서버는 Render에서 실행하며 프런트엔드는 `VITE_API_URL`을 통해 API 주소를 받습니다.

사용자 계정과 문서는 API 서버의 SQLite 데이터베이스에 저장됩니다. Render 재배포 후에도 데이터가 유지되도록 Render Persistent Disk를 연결하고 `DB_PATH`를 디스크 경로로 설정해야 합니다.

# scene-composer 화면 (web)

장면 그림을 조립하는 도구입니다. React, Vite, zustand로 만들었습니다. 동작하려면 서버(`../server/nodejs`)가 필요합니다.

## 개발할 때 — 터미널 두 개

```bash
# 1) 서버
cd server/nodejs && npm install && npm run dev     # :5181

# 2) 화면
cd web && npm install && npm run dev               # :5180
```

브라우저에서 http://localhost:5180 을 엽니다. 개발 서버가 `/api`와 `/art` 요청을 5181로 넘깁니다.

## 배포할 때 — 정적 파일

```bash
npm run build      # → dist/
```

빌드 결과는 두 가지 방법으로 서비스할 수 있습니다.

1. **서버가 같이 서비스**:
   - 서버 `.env`에 `WEB_DIR=../../web/dist`를 적습니다. 기본값입니다.
   - 서버만 켜고 http://localhost:5181 을 엽니다.
2. **별도 정적 호스팅** (nginx, S3 등):
   - 빌드 전에 `web/.env`에 서버 주소를 적습니다. 예: `VITE_API_BASE=http://서버주소:5181`
   - `dist/`를 올립니다. 서버는 다른 주소에서 오는 호출을 허용합니다(CORS).

빌드는 상대 경로(`base: './'`)를 쓰므로 하위 폴더에 올려도 동작합니다.

## 구조

| 위치 | 내용 |
|---|---|
| `src/api` | 서버 호출. 주소는 `VITE_API_BASE` |
| `src/store` | 상태와 동작 전부 (불러오기, 저장 예약, 생성, 실시간 진행 수신) |
| `src/lib/work.ts` | 단계·첨부·프롬프트 조립 규칙 |
| `src/components/work` | 작업 탭: 무대(그림·영역 그리기), 단계 목록, 상세 |
| `src/components/side` | 오른쪽 패널: 작업 / 리소스 / 프리셋 |
| `src/components/tabs` | 대상 탭, 프리셋 탭 |

팝업은 없습니다. 입력은 그 자리에서 합니다(Enter 확정, Esc 취소). 지우기는 두 번 누릅니다. 버튼이 "한 번 더 누르면"으로 바뀝니다.

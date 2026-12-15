# scene-composer 서버 API

web(화면)과 서버가 주고받는 약속입니다. `server/nodejs`와 앞으로 만들 `server/go`는 이 문서대로 동작해야 합니다. web은 이 API만 부르므로 어느 서버를 띄워도 그대로 동작합니다.

- 기본 주소: `http://localhost:5181`
- 요청과 응답은 JSON(UTF-8)이고, 그림은 바이트로 보냅니다.
- 모든 응답에 CORS 허용 헤더를 붙입니다. web을 다른 주소에서 정적 파일로 서비스할 때 필요합니다.
- 응답과 오류 문장은 **영어**입니다. 오류 응답은 `{ "error": "English message", "code": "SOURCE_NOT_FOUND", "params"?: { ... } }` 모양입니다. 화면은 `code`(+`params`)로 자기 언어의 글자를 찾고, 모르는 `code`면 `error` 문장을 그대로 보여 줍니다. 상태 코드: 이미 있음 409, 없음 404, 잘못된 요청 400, 지원 안 함 501.
- 오류 코드: `ASSET_NOT_FOUND` `BAD_FILE_NAME` `FILE_EXISTS` `OUTSIDE_SOURCE` `BAD_KIND` `PATH_REQUIRED` `FOLDER_NOT_FOUND` `SOURCE_EXISTS` `SOURCE_NOT_FOUND` `LAST_SOURCE` `PICKER_UNSUPPORTED` `PICKER_BUSY` `PICKER_FAILED` `BAD_PRESETS` `BAD_WORK_ID` `BAD_PATH` `BAD_GENERATE_REQUEST` `TOO_LARGE` `BAD_JSON` `WORK_NOT_FOUND` `RESULT_NOT_FOUND` `IMAGE_NOT_FOUND` `NOT_FOUND` `BAD_REQUEST`

## 목차

| 요청 | 하는 일 |
|---|---|
| [GET /api/library](#library) | 대상과 그림 목록 |
| [GET · POST /api/sources · PATCH · DELETE /api/sources/{id}](#sources) | 소스 폴더 목록 · 추가 · 별칭 · 빼기 |
| [GET /api/dirs?path=](#dirs) | 폴더 고르기용 하위 폴더 목록 |
| [GET /art/{경로}](#art) | 소스 폴더의 그림 파일 |
| [PATCH /api/assets/{id}](#asset) | 대상 정보 고치기 → asset.json |
| [PATCH /api/assets/{id}/images/{파일}](#memo) | 그림 메모 고치기 → asset.json |
| [GET · PUT /api/presets](#presets) | 프리셋과 폴더 |
| [GET /api/works · GET · PUT · DELETE /api/works/{id}](#works) | 작업 저장 |
| [POST /api/generate](#generate) | 생성 시작 |
| [GET /api/events](#events) | 서버가 보내는 알림 (SSE) |
| [GET /api/jobs/{jobId}/{n}](#jobimg) | 생성 결과 그림 |
| [GET · PUT /api/save-settings](#save-settings) | 임시 저장 위치 · 지난번 최종 저장 위치 |
| [POST /api/jobs/{jobId}/{n}/save-to](#save-to) | 결과를 지정한 폴더에 저장 (같은 이름이면 (1)…(n)) |
| [POST /api/jobs/{jobId}/{n}/save](#save) | 결과를 대상 폴더에 저장 (예전 방식) |

## 설정 (환경 변수)

| 이름 | 뜻 | 예 |
|---|---|---|
| `ART_DIR` | 소스 폴더 (그림 자료) | `../../../hardcore/docs/art` |
| `DATA_DIR` | 프리셋, 작업, 생성 결과를 둘 곳 | `./data` |
| `PORT` | 포트 | `5181` |
| `WEB_DIR` | web 빌드 결과(dist). 값이 있으면 이 서버가 화면도 같이 서비스 | `../../web/dist` |

## 소스 폴더 규칙

- `places/` 아래는 배경, `characters/` 아래는 인물, `props/` 아래는 오브젝트입니다. 이 폴더들의 **하위 폴더 하나가 대상 하나**입니다. 예: `characters/hwan/` = 대상 `hwan`
- 대상 폴더 안의 `asset.json`이 원본 정보입니다. 이름, 태그, 고정 문구, 대표 그림, 그림별 메모와 생성 정보가 들어 있습니다. 없으면 서버의 기본값을 씁니다.

```json
{
  "name": "환",
  "kind": "character",
  "tags": ["주인공", "1화"],
  "phrase": "short messy black hair …",
  "cover": "default.jpg",
  "images": {
    "face-ref.jpg": { "memo": "얼굴 참고 · 정면" },
    "step1-51120.jpg": { "memo": "P2-1 계산대 컷 최종", "generated": { "…": "GenInfo" } }
  }
}
```

## 자료 모양

```ts
type Kind = 'background' | 'character' | 'object';   // 예전 한글 값(배경·인물·오브젝트)도 읽을 때 바꿔 줌
interface GenInfo { work: string; model: string; seed: number; steps: number; size: string; method: string;
  inputs: string[]; mask: string; presets: string[]; prompt: string; node: string; when: string; freedom?: string }   // freedom = AI 자유도 이름과 두 숫자
interface AssetImage { file: string; url: string; size: number; memo: string; gen?: GenInfo }
interface Asset { id: string; name: string; kind: Kind; dir: string; tags: string[]; phrase: string; cover: number; images: AssetImage[] }
interface PFolder { id: string; name: string; parent: string | null }
interface Preset { id: string; folder: string | null; kind: string; name: string; text: string }
```

<a id="library"></a>
### GET /api/library
응답: `{ root, sources: SourceInfo[], assets: Asset[] }`.
- `root`: 첫 번째 소스 폴더 경로. `sources`: `{ id, path, alias(별칭, 없으면 폴더 이름), ok(폴더 있음), count(대상 수) }` 목록.
- 대상 폴더 모양은 `{묶음 폴더}/{대상 폴더}/그림`입니다. `Asset.dir`의 앞 부분(묶음 폴더 이름)이 화면 목록의 묶음 이름으로 그대로 쓰입니다.
- 종류: `asset.json`의 `kind` > 묶음 폴더 이름(`places` background · `characters` character · `props` object) > 그 밖은 object.
- `Asset.src`: 소스 폴더 id. 첫 번째(`main`) 소스의 대상 id는 폴더 이름 그대로, 나머지는 `{소스 id}~{폴더 이름}`.
- 그림 `url`: `main`은 `/art/…`, 나머지는 `/art/@{소스 id}/…`.

<a id="sources"></a>
### GET · POST /api/sources · DELETE /api/sources/{id}
- `GET`: `SourceInfo[]`.
- `POST` `{ path }`: 서버 컴퓨터의 폴더를 추가합니다. 없는 폴더나 이미 있는 폴더는 거절합니다.
- `PATCH` `{ alias }`: 리소스 목록 맨 위에 보이는 별칭. 비우면 폴더 이름.
- `DELETE`: 목록에서만 뺍니다 (폴더와 파일은 그대로). 마지막 하나는 뺄 수 없습니다.
- 목록은 `DATA_DIR/sources.json`에 저장됩니다. 이 파일이 없으면 `.env`의 `ART_DIR`을 씁니다. 빼서 `.env`와 같아지면 파일을 지웁니다.
- 바꾼 뒤 `library-changed` 알림을 보냅니다.

<a id="dirs"></a>
### GET /api/dirs?path=
서버 컴퓨터의 하위 폴더 이름만 돌려줍니다 (파일은 안 보냄): `{ path, parent, dirs }`. `path`가 비면 드라이브 목록(Windows). 화면의 "고르기"에서 씁니다. 서버를 외부에 열어 두면 폴더 이름이 보이므로 내 컴퓨터에서만 쓰세요.

<a id="art"></a>
### GET /art/{경로}
소스 폴더 기준 경로의 그림을 돌려줍니다. `/art/@{소스 id}/…`는 그 소스 폴더 기준입니다. 소스 폴더 밖을 가리키는 경로(`../`)는 404입니다.

<a id="asset"></a>
### PATCH /api/assets/{id}
보내는 것: `{ name?, kind?, tags?, phrase?, cover?: "파일 이름" }` → 그 대상의 `asset.json`에 씁니다(없으면 만듦). 쓴 뒤 `library-changed` 알림을 보냅니다.

<a id="memo"></a>
### PATCH /api/assets/{id}/images/{파일}
보내는 것: `{ memo: "여러 줄 가능" }` → `asset.json`의 `images[파일].memo`에 씁니다.

<a id="presets"></a>
### GET · PUT /api/presets
`{ folders: PFolder[], presets: Preset[], workFolders?: { folders: PFolder[], in: { [workId]: folderId } } }`. PUT은 전체를 바꿉니다. 저장 위치는 `DATA_DIR/presets.json`입니다. `workFolders`는 작업 패널에서 닫은 작업을 정리하는 폴더이며, 작업 파일은 바꾸지 않습니다.

<a id="works"></a>
### 작업
- `GET /api/works` → `[{ id, title, updated }]`
- `GET /api/works/{id}` → 작업 전체. 원본, 단계, 영역, 프롬프트, 결과 주소가 들어 있습니다. 내용은 web이 정하고, 서버는 그대로 보관만 합니다.
- `PUT /api/works/{id}`로 작업 전체를 저장하고, `DELETE /api/works/{id}`로 지웁니다.
- 저장 위치는 `DATA_DIR/works/{id}.json`입니다. id는 영문, 숫자, `-`, `_`만 씁니다.

<a id="generate"></a>
### POST /api/generate
```ts
{ input: string | null,       // 그림 1 주소 (/art/… · /api/jobs/… · data:) — null = 글로 생성
  size: { w, h },
  mask: string | null,        // 흑백 마스크 PNG data URL — 흰 곳만 바뀜
  images: string[],           // 그림 2, 3 … (참고 그림 → 소품 → 동작 순서. 예전 작업의 그림체 그림이 있으면 맨 뒤)
  prompt: string,             // 최종 프롬프트 (프리셋 포함)
  method: 'mask' | 'crop' | 'paste' | 'whole' | 't2i',
  seeds: number[],            // 장마다 시드 하나
  steps: number,
  label?: string,             // (가짜 생성기 전용) 넣을 것 이름
  strength?: number,          // 바꾸는 정도 0~1. 단계의 AI 자유도에서 정해짐: 엄격 0.6 · 보통 0.85 · 자유 1
  guidance?: number }         // 프롬프트를 따르는 정도: 엄격 5 · 보통 3.5 · 자유 2 (가짜 생성기는 무시함)
```
응답: `{ jobId }`. 결과는 `/api/events`로 한 장씩 옵니다. 지금 생성기는 가짜입니다. 마스크의 흰 곳에 참고 그림을 흐리게 넣고 "목업 결과" 표시를 붙입니다. sd-server나 P2P를 연결할 때는 `jobs.ts`의 `render()`만 바꾸면 됩니다.

<a id="events"></a>
### GET /api/events (SSE)
`data: {json}` 줄이 계속 옵니다.
```ts
{ type: 'image', jobId, index, seed, node, url }   // 결과 한 장
{ type: 'progress', jobId, done, total }
{ type: 'failed', jobId, index, reason }
{ type: 'done', jobId }
{ type: 'library-changed', assetIds }              // 자료실을 다시 읽어야 함
```

<a id="jobimg"></a>
### GET /api/jobs/{jobId}/{n}
n번째 결과 그림(JPEG)입니다. 저장 위치는 `DATA_DIR/jobs/{jobId}/{n}.jpg`입니다.

<a id="save-settings"></a>
### GET · PUT /api/save-settings
- GET 응답: `{ tempDir, tempDefault, lastDir, temp: { ok, count, bytes } | null }`. tempDir 는 중간 단계 결과를 저장하는 임시 저장 위치, lastDir 는 지난번 최종 저장에 쓴 폴더입니다. temp 는 임시 폴더 바로 아래 그림 개수와 용량입니다. 임시 저장 위치를 정하지 않았으면 `DATA_DIR/temp` 를 쓰고 tempDefault 가 true 입니다.
- PUT 보내는 것: `{ tempDir }`. 빈 문자열이면 기본 위치(`DATA_DIR/temp`)로 되돌립니다. 없는 폴더면 400 `FOLDER_NOT_FOUND`. 응답은 GET 과 같습니다.
- 저장 파일: `DATA_DIR/save.json`

<a id="save-to"></a>
### POST /api/jobs/{jobId}/{n}/save-to
보내는 것: `{ dir, file, kind: "mid" | "final", memo?, gen? }`
- 결과 그림을 `dir/file` 에 씁니다. **같은 이름이 있으면 덮어쓰지 않고 `이름(1).jpg`, `이름(2).jpg` … 로 저장합니다.**
- dir 는 이미 있는 폴더의 절대 경로여야 합니다 (없으면 400 `FOLDER_NOT_FOUND`, 비면 `PATH_REQUIRED`). 파일 이름 규칙은 아래 save 와 같습니다 (`BAD_FILE_NAME`).
- dir 가 소스 폴더 안의 `{묶음}/{대상}` 폴더(또는 그 아래)면 asset.json 에 메모·생성 정보를 기록하고 `library-changed` 알림을 보냅니다.
- kind 가 "final" 이면 dir 를 lastDir 로 기억합니다.
- 응답: `{ path, file, renamed, assetId | null }`. renamed 는 번호를 붙였는지입니다.

<a id="save"></a>
### POST /api/jobs/{jobId}/{n}/save
보내는 것: `{ assetId, file, memo, gen: GenInfo }`
- 결과 그림을 `ART_DIR/{대상 폴더}/{file}`에 쓰고, `asset.json`에 메모와 생성 정보를 기록합니다.
- 파일 이름에 `\ / : * ? " < > |`가 있거나 확장자가 .jpg/.jpeg/.png/.webp/.gif가 아니면 400입니다. **같은 이름이 있으면 409이고 덮어쓰지 않습니다.**
- 응답: `{ path: "characters/hwan/step1-51120.jpg", image: AssetImage }` → 이어서 `library-changed` 알림을 보냅니다.

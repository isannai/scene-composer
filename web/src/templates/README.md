# 작업 템플릿 (애드온)

새 작업을 열면 나오는 템플릿 카드는 모두 이 폴더에서 만들어집니다.
**`addons/` 폴더의 파일 하나가 템플릿 하나**입니다. 파일을 넣으면 카드가 생기고, 빼면 카드가 사라집니다. 다른 곳은 고치지 않아도 됩니다.

```
templates/
  addons/        템플릿 파일 (text.ts, scene.ts, char.ts, face.ts, act.ts, wear.ts …)
  categories.ts  카드 분류와 순서 (새로 그리기 · 장면 만들기 · 인물)
  types.ts       템플릿 파일에 쓸 수 있는 항목 설명
  index.ts       addons/ 를 읽어 등록하는 곳 (고칠 일 없음)
```

## 새 템플릿 추가하기

1. `addons/` 에 있는 파일 하나를 복사해 새 이름으로 저장합니다. 예: `addons/pet.ts`
2. `id` 를 겹치지 않는 영어 이름으로 바꿉니다. 이 값은 작업 파일에 저장되므로, 쓰기 시작한 뒤에는 바꾸지 않습니다.
3. 이름 · 설명 · 보일 칸 · 프롬프트 문장을 고칩니다.
4. 브라우저를 새로고침하면 카드가 생깁니다.

가장 짧은 예:

```ts
import { defineTemplate } from '../types';

export default defineTemplate({
  id: 'pet', category: 'char', order: 50, icon: '🐶',
  ko: { name: '동물', desc: '흰 바탕에 동물 한 마리' },
  en: { name: 'Pet', desc: 'One animal on a white background' },
  mods: ['refs', 'next'], freedom: 'free', next: ['face'],
  size: { w: 1024, h: 1024 },
  line: 'A single animal, full body, on a plain white background.',
});
```

## 항목

| 항목 | 뜻 |
|---|---|
| `id` | 템플릿 이름 (영어, 겹치면 안 됨, 나중에 바꾸지 않음) |
| `category` | `categories.ts` 의 분류 id. 없는 id면 "기타"에 들어감 |
| `order` | 같은 분류 안의 카드 순서 (작을수록 앞) |
| `icon` | 카드 그림 문자 |
| `ko` / `en` | 화면 글자. `name` 카드 이름, `desc` 설명, `drop` 그림 끌어 놓기 안내, `from` 다른 작업의 "다음" 버튼 글자(`{k}` = 결과 번호), `title` 그 버튼으로 열린 새 작업 이름(`{title}` = 원래 작업 이름), `what` 그때 알림 |
| `mods` | 화면에 보일 칸. 아래 표 |
| `freedom` | 첫 단계의 AI 자유도: `strict` 엄격 · `normal` 보통 · `free` 자유 |
| `line` | 프롬프트 끝에 늘 붙는 영어 문장 |
| `lines(w, s, imgNo)` | 단계 내용에 따라 붙이는 문장 (예: 착용의 "입고 있다/들고 있다") |
| `shared` | 영역을 모든 단계가 같이 씀 (표정의 얼굴 영역) |
| `next` | 결과 아래 "다음" 칸에 나올 템플릿 id 목록. 첫 번째가 파란 버튼 |
| `size` | 처음 그림 크기 |
| `dropStart` | 카드에 그림을 끌어 놓으면 그 그림을 배경 · 기준 그림으로 바로 시작 |
| `chips` | `variants` 칸의 고르기 칩. 칩 하나 = 단계 하나. `prompt` 는 영어 |
| `options` | 카드의 체크 상자 (예: 글로 그리기의 "사람 없이") |
| `onApply(w, ctx)` | 고르는 순간 추가 설정. `ctx.opts` 체크 상자 값, `ctx.ensurePreset(...)` 프리셋이 없으면 만듦 |

## 칸 (`mods`)

| 칸 | 화면 |
|---|---|
| `bg` | 원본의 배경 · 기준 그림 칸, 무대에 배경 끌어 놓기 |
| `keeps` | 원본의 "보호 영역" 칸 (어느 단계에서도 그대로 둘 자리) |
| `regions` | 무대의 영역 도구, 단계의 마스크 칸 |
| `input` | 단계의 입력 그림 칸 |
| `item` | 넣을 것(대상 하나)과 그 참고 그림 |
| `refs` | 참고 그림만 |
| `props` | 소품 (입기 · 들기 / 달기 · 얹기) |
| `pose` | 동작 그림 |
| `variants` | 원본 화면의 고르기 칩과 세트 저장. 단계마다 기준 그림에서 따로 시작 |
| `next` | 결과 아래 "다음" 칸 |

## 템플릿을 빼면

그 템플릿으로 만든 작업은 지워지지 않습니다. 템플릿 기록이 없는 예전 작업처럼 모든 칸이 보이는 화면으로 열립니다.

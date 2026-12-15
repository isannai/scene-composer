// 새 작업의 템플릿 고르기 (components/work/TemplatePicker.tsx). 카드 이름·설명은 templates/addons/ 의 각 파일에 있음
import { defineNS } from './index';

export default defineNS({
  ko: {
    'name': '작업 이름', 'namePh': '예: P2-1 편의점 계산대',
    'head': '무엇부터 할까요?',
    'sub': '고른 뒤에도 같은 화면에서 작업합니다. 템플릿은 보일 칸과 처음 설정을 정해 줍니다.',
    'none': '템플릿이 없습니다. web/src/templates/addons 폴더에 템플릿 파일을 넣으세요',
  },
  en: {
    'name': 'Work name', 'namePh': 'e.g. P2-1 store counter',
    'head': 'Where do you want to start?',
    'sub': 'You keep working on the same screen afterwards. A template decides which sections show and the initial setup.',
    'none': 'No templates. Put template files in web/src/templates/addons',
  },
});

// 작업 탭 (components/work/WorkTab.tsx): 배치, 단계 목록, 원본 줄, 단계 추가 줄, 경계선
import { defineNS } from './index';

export default defineNS({
  ko: {
    'notFound': '작업을 찾을 수 없습니다',
    'split.stageTip': '끌어서 무대 높이 조절 · 두 번 누르면 반반',
    'split.stepsTip': '끌어서 단계 목록 폭 조절 · 두 번 누르면 기본 폭',

    'steps.arrow': '↓ 1단계의 입력',
    'steps.arrowAll': '↓ 모든 단계의 입력',
    'finish.label': '마무리 보정',
    'role.mid': '중간',
    'role.final': '최종',
    'role.tip': '중간 / 최종: 단계 상세에서 바꿀 수 있습니다. 최종 결과만 원하는 이름으로 저장',
    'finish.tip': '마지막에 그림 전체를 약하게 다시 그린 뒤, 모든 단계 빼기 자리는 원래대로',
    'flash.finishOn': '마무리 보정 켬. 전체를 약하게 다시 그린 뒤 "모든 단계 빼기" 자리는 원래대로',
    'flash.finishOff': '마무리 보정 끔',
    'flash.presetsToStep': v => `프리셋 ${v.count}개 → ${v.n}단계`,
    'flash.presetsToWork': v => `프리셋 ${v.count}개를 작업에 넣었습니다. 모든 단계에 붙고, 단계마다 끌 수 있음`,
    'flash.workRules': v => `작업 전체 규칙 +${v.count} (모든 단계에 붙음)`,

    'origin.blankThumb': '빈',
    'origin.name': '원본',
    'origin.blank': v => `빈 그림 ${v.w}×${v.h}`,
    'origin.rules': v => `규칙 ${v.count}`,

    'badge.stale': '다시 필요',
    'badge.results': v => `결과 ${v.count}`,
    'badge.ready': '준비',
    'badge.empty': '비어 있음',

    'add.label': '＋ 단계 추가',
    'flash.stepAdded': '단계를 추가했습니다. 넣을 것을 끌어 놓거나 프롬프트를 쓰세요',

    'tools.up': '위로',
    'tools.down': '아래로',
    'tools.deleteArmed': '지움?',
    'tools.deleteTip': '단계 지우기 (두 번 누름)',
    'flash.stepDeleted': v => `${v.n}단계를 지웠습니다`,
  },
  en: {
    'notFound': 'Work not found',
    'split.stageTip': 'Drag to resize the stage · double-click to split in half',
    'split.stepsTip': 'Drag to resize the step list · double-click for the default width',

    'steps.arrow': '↓ Input for step 1',
    'steps.arrowAll': '↓ Input for every step',
    'finish.label': 'Final touch-up',
    'role.mid': 'Draft',
    'role.final': 'Final',
    'role.tip': 'Draft / Final: change it in the step details. Only final results are saved with your own name',
    'finish.tip': 'At the end, lightly redraw the whole image, then restore the all-steps cut areas',
    'flash.finishOn': 'Final touch-up on. Lightly redraws the whole image, then restores the "all-steps cut" areas',
    'flash.finishOff': 'Final touch-up off',
    'flash.presetsToStep': v => `${v.count} preset${v.count === 1 ? '' : 's'} → step ${v.n}`,
    'flash.presetsToWork': v => `Added ${v.count} preset${v.count === 1 ? '' : 's'} to the work. They apply to every step and can be turned off per step`,
    'flash.workRules': v => `Work-wide rules +${v.count} (applied to every step)`,

    'origin.blankThumb': 'Blank',
    'origin.name': 'Original',
    'origin.blank': v => `Blank ${v.w}×${v.h}`,
    'origin.rules': v => `Rules ${v.count}`,

    'badge.stale': 'Needs rerun',
    'badge.results': v => `${v.count} result${v.count === 1 ? '' : 's'}`,
    'badge.ready': 'Ready',
    'badge.empty': 'Empty',

    'add.label': '＋ Add step',
    'flash.stepAdded': 'Step added. Drag in an item or write a prompt',

    'tools.up': 'Move up',
    'tools.down': 'Move down',
    'tools.deleteArmed': 'Delete?',
    'tools.deleteTip': 'Delete step (click twice)',
    'flash.stepDeleted': v => `Step ${v.n} deleted`,
  },
});

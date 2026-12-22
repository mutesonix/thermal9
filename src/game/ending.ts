export type EndingChoice = 'smile' | 'truth';
export type EndingOutcome = 'smile' | 'truth_full' | 'truth_partial';

export const REQUIRED_INTEL_FOR_FULL_TRUTH = 5;

export function resolveEndingOutcome(choice: EndingChoice, intelFound: number): EndingOutcome {
  if (choice === 'smile') return 'smile';
  return intelFound >= REQUIRED_INTEL_FOR_FULL_TRUTH ? 'truth_full' : 'truth_partial';
}

export function epilogueSceneId(outcome: EndingOutcome): string {
  switch (outcome) {
    case 'smile':
      return 'hive_end_epilogue_smile';
    case 'truth_full':
      return 'hive_end_epilogue_truth_full';
    case 'truth_partial':
      return 'hive_end_epilogue_truth_partial';
  }
}

export const ENDING_LABEL_TH: Record<EndingOutcome, string> = {
  smile: 'ENDING // ยิ้มรับเหรียญ',
  truth_full: 'ENDING // พูดความจริง (หลักฐานครบ)',
  truth_partial: 'ENDING // พูดความจริง (หลักฐานไม่ครบ)',
};

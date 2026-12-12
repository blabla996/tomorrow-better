/** Check-in questions (SPEC §1.1). Labels live in es.json under checkin.q.* */

import type { Answers } from '../../lib/types';

export type ScaleField = 'overall' | 'fatigue' | 'sleep_quality' | 'stress' | 'activity';

export interface Question {
  field: ScaleField;
  values: number[];
}

export const QUESTIONS: Question[] = [
  { field: 'overall', values: [5, 4, 3, 2, 1] },
  { field: 'fatigue', values: [0, 1, 2, 3, 4] },
  { field: 'sleep_quality', values: [3, 2, 1] },
  { field: 'stress', values: [1, 2, 3] },
  { field: 'activity', values: [0, 1, 2, 3] },
];

/** 5 scale questions + symptoms. */
export const TOTAL_QUESTIONS = QUESTIONS.length + 1;

export const EMPTY_ANSWERS: Answers = {
  overall: null,
  fatigue: null,
  sleep_quality: null,
  stress: null,
  activity: null,
  symptoms: [],
};

/** Symptoms shown before «Ver más» (CLAUDE.md: max 6 at once). */
export const VISIBLE_SYMPTOMS = 6;

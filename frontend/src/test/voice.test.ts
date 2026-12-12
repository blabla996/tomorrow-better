/** Voice assistant: understanding short Spanish answers (SPEC §1.5). */
import { describe, expect, it } from 'vitest';

import es from '../locales/es.json';
import { QUESTIONS } from '../features/checkin/questions';
import {
  findCommand,
  findNumber,
  interpretChoice,
  interpretSymptoms,
  interpretYesNo,
  normalize,
  questionOptions,
} from '../features/voice/interpret';

const labels = es.checkin.q as unknown as Record<string, { options: Record<string, string> }>;

function options(field: string) {
  const q = QUESTIONS.find((x) => x.field === field)!;
  return questionOptions(field, q.values, (v) => labels[field].options[String(v)]);
}

function answer(field: string, said: string) {
  const intent = interpretChoice(said, options(field));
  return intent.kind === 'answer' ? intent.value : intent.kind;
}

const CODES = [
  'tingling',
  'vision',
  'balance',
  'weakness',
  'spasticity',
  'pain',
  'bladder',
  'cognitive',
  'mood',
  'fever',
];

describe('numbers and normalisation', () => {
  it('reads digits, words and ordinals', () => {
    expect(findNumber('2')).toBe(2);
    expect(findNumber('la tres')).toBe(3);
    expect(findNumber('opción cuatro')).toBe(4);
    expect(findNumber('la primera')).toBe(1);
    expect(findNumber('un poco')).toBeNull(); // "un" is not the number 1
  });

  it('removes accents and punctuation', () => {
    expect(normalize('¡Sí, AGOTADÍSIMA!')).toBe('si agotadisima');
  });
});

describe('answers by position, like a phone bot', () => {
  it('uses the order in which options were read', () => {
    // overall is read from best to worst: 1 = Muy bien (5) ... 5 = Muy mal (1)
    expect(answer('overall', 'uno')).toBe(5);
    expect(answer('overall', '5')).toBe(1);
    // fatigue: 1 = Nada (0) ... 5 = Agotador (4)
    expect(answer('fatigue', 'la cuatro')).toBe(3);
  });

  it('rejects numbers out of range', () => {
    expect(answer('sleep_quality', 'cinco')).toBe('unclear');
  });
});

describe('answers with words', () => {
  it('prefers the longest phrase', () => {
    expect(answer('overall', 'muy bien')).toBe(5);
    expect(answer('overall', 'bien')).toBe(4);
    expect(answer('overall', 'pues regular')).toBe(3);
  });

  it('understands common ways of saying it', () => {
    expect(answer('fatigue', 'estoy agotada')).toBe(4);
    expect(answer('fatigue', 'un poco')).toBe(1);
    expect(answer('sleep_quality', 'he dormido fatal')).toBe(1);
    expect(answer('stress', 'alto')).toBe(3);
    expect(answer('activity', 'di un paseo')).toBe(1);
  });

  it('asks again when the answer is negated or empty', () => {
    expect(answer('sleep_quality', 'no he dormido bien')).toBe('unclear');
    expect(answer('overall', '')).toBe('unclear');
    expect(answer('overall', 'el perro')).toBe('unclear');
  });
});

describe('commands', () => {
  it('only when they are all that was said', () => {
    expect(findCommand('para')).toBe('stop');
    expect(findCommand('para ya por favor')).toBe('stop');
    expect(findCommand('repite')).toBe('repeat');
    expect(findCommand('no sé')).toBe('skip');
    expect(answer('overall', 'para mí bien')).toBe(4); // not "stop"
    expect(answer('overall', 'salta')).toBe('skip');
  });
});

describe('symptoms said freely', () => {
  it('finds several symptoms', () => {
    const intent = interpretSymptoms('hormigueo en las piernas y algo de dolor', CODES);
    expect(intent).toEqual({ kind: 'answer', value: ['tingling', 'pain'] });
  });

  it('understands "ninguno" and ignores negated symptoms', () => {
    expect(interpretSymptoms('ninguno', CODES)).toEqual({ kind: 'answer', value: [] });
    expect(interpretSymptoms('no tengo dolor pero sí mareos', CODES)).toEqual({
      kind: 'answer',
      value: ['balance'],
    });
  });

  it('only returns symptoms of the catalog', () => {
    expect(interpretSymptoms('fiebre', ['pain'])).toEqual({ kind: 'unclear' });
  });
});

describe('save confirmation', () => {
  it('yes, no or unclear', () => {
    expect(interpretYesNo('sí')).toEqual({ kind: 'answer', value: true });
    expect(interpretYesNo('vale, guárdalo')).toEqual({ kind: 'answer', value: true });
    expect(interpretYesNo('no')).toEqual({ kind: 'answer', value: false });
    expect(interpretYesNo('sí, no, no sé')).toEqual({ kind: 'unclear' });
    expect(interpretYesNo('repite')).toEqual({ kind: 'repeat' });
  });
});

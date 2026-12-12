/**
 * Understand short spoken answers in Spanish (pure functions, no browser APIs).
 *
 * Like a phone bot: the assistant reads the options with a number ("Uno: Muy bien.
 * Dos: Bien...") and the person answers with the number or with the words.
 * When in doubt we return "unclear" and ask again: a wrong answer is worse than
 * asking twice.
 */

export type Intent<T> =
  | { kind: 'answer'; value: T }
  | { kind: 'skip' }
  | { kind: 'repeat' }
  | { kind: 'stop' }
  | { kind: 'unclear' };

/** Lowercase, no accents, no punctuation, single spaces. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(text: string): string[] {
  return normalize(text).split(' ').filter(Boolean);
}

const NUMBER_WORDS: Record<string, number> = {
  uno: 1,
  primero: 1,
  primera: 1,
  dos: 2,
  segundo: 2,
  segunda: 2,
  tres: 3,
  tercero: 3,
  tercera: 3,
  cuatro: 4,
  cuarto: 4,
  cuarta: 4,
  cinco: 5,
  quinto: 5,
  quinta: 5,
};

/** First number said (digit or word), or null. "la dos" -> 2, "opción 3" -> 3. */
export function findNumber(text: string): number | null {
  for (const token of tokens(text)) {
    if (/^\d+$/.test(token)) return Number(token);
    if (token in NUMBER_WORDS) return NUMBER_WORDS[token];
  }
  return null;
}

const SKIP = ['salta', 'saltar', 'saltala', 'paso', 'no se', 'no lo se', 'siguiente', 'ni idea'];
const REPEAT = ['repite', 'repitelo', 'repetir', 'otra vez', 'como', 'que', 'no te he oido'];
const STOP = ['para', 'parar', 'terminar', 'termina', 'salir', 'cancelar', 'cancela', 'basta'];

const FILLERS = ['por favor', 'ya', 'venga', 'oye', 'eh', 'mejor'];

/**
 * Commands only count when they are all that was said (polite words aside):
 * "para" or "para ya" is "stop", but "para mí, bien" is an answer.
 */
export function findCommand(text: string): 'skip' | 'repeat' | 'stop' | null {
  let said = ` ${normalize(text)} `;
  for (const filler of FILLERS) said = said.replaceAll(` ${filler} `, ' ');
  said = said.trim();
  if (STOP.includes(said)) return 'stop';
  if (REPEAT.includes(said)) return 'repeat';
  if (SKIP.includes(said)) return 'skip';
  return null;
}

/** True when "no" or "sin" appears just before the phrase found at `index` (in tokens). */
function negatedBefore(words: string[], index: number): boolean {
  return words.slice(Math.max(0, index - 3), index).some((w) => w === 'no' || w === 'sin');
}

/** Index (in tokens) where `phrase` starts inside `words`, or -1. Words may be prefixes ("agotad"). */
function findPhrase(words: string[], phrase: string): number {
  const parts = phrase.split(' ');
  for (let i = 0; i + parts.length <= words.length; i += 1) {
    const match = parts.every((part, j) =>
      part.endsWith('*') ? words[i + j].startsWith(part.slice(0, -1)) : words[i + j] === part,
    );
    if (match) return i;
  }
  return -1;
}

export interface SpokenOption<T> {
  value: T;
  /** Phrases that mean this option, lowercase without accents. "agotad*" = any word starting so. */
  phrases: string[];
}

/**
 * One option of a question. Order of checks: command, number (position 1..N in the order
 * the assistant read them), then words. The longest phrase wins ("muy bien" before "bien").
 */
export function interpretChoice<T>(text: string, options: SpokenOption<T>[]): Intent<T> {
  if (!normalize(text)) return { kind: 'unclear' };
  const command = findCommand(text);
  if (command) return { kind: command };

  const number = findNumber(text);
  if (number !== null) {
    return number >= 1 && number <= options.length
      ? { kind: 'answer', value: options[number - 1].value }
      : { kind: 'unclear' };
  }

  const words = tokens(text);
  let best: { value: T; length: number; index: number } | null = null;
  let tie = false;
  for (const option of options) {
    for (const phrase of option.phrases) {
      const index = findPhrase(words, phrase);
      if (index === -1) continue;
      const length = phrase.split(' ').length;
      if (!best || length > best.length) {
        best = { value: option.value, length, index };
        tie = false;
      } else if (length === best.length && option.value !== best.value) {
        tie = true;
      }
    }
  }
  if (!best || tie || negatedBefore(words, best.index)) return { kind: 'unclear' };
  return { kind: 'answer', value: best.value };
}

// ── Phrases for each question of the check-in (SPEC §1.1) ─────────────

/** Extra ways of saying each option, besides its label. Keyed by field and value. */
export const SYNONYMS: Record<string, Record<number, string[]>> = {
  overall: {
    1: ['muy mal', 'fatal', 'horrible', 'malisimo*'],
    2: ['mal'],
    3: ['regular', 'normal', 'mas o menos', 'asi asi'],
    4: ['bien'],
    5: ['muy bien', 'genial', 'estupend*', 'fenomenal'],
  },
  fatigue: {
    0: ['nada', 'ninguna', 'sin fatiga'],
    1: ['poca', 'poco', 'un poco'],
    2: ['moderada', 'regular', 'algo'],
    3: ['mucha', 'mucho', 'bastante'],
    4: ['agotad*', 'exhaust*', 'muchisima', 'muchisimo', 'reventad*'],
  },
  sleep_quality: {
    1: ['mal', 'fatal'],
    2: ['regular', 'normal', 'mas o menos'],
    3: ['bien'],
  },
  stress: {
    1: ['bajo', 'poco', 'nada'],
    2: ['medio', 'normal', 'regular'],
    3: ['alto', 'mucho'],
  },
  activity: {
    0: ['nada', 'ninguna'],
    1: ['ligera', 'poca', 'paseo', 'caminar', 'camine'],
    2: ['moderada', 'algo'],
    3: ['intensa', 'mucha', 'deporte'],
  },
};

/** Spoken options of a question, in the order shown on screen. */
export function questionOptions(
  field: string,
  values: number[],
  label: (value: number) => string,
): SpokenOption<number>[] {
  return values.map((value) => ({
    value,
    phrases: [normalize(label(value).replace(/\(.*\)/, '')), ...(SYNONYMS[field]?.[value] ?? [])],
  }));
}

// ── Symptoms: said freely ("hormigueo y dolor", "ninguno") ─────────────

export const SYMPTOM_PHRASES: Record<string, string[]> = {
  tingling: ['hormigue*', 'adormec*', 'dormida', 'dormidas', 'cosquill*'],
  vision: ['vision', 'vista', 'veo', 'ver', 'borros*'],
  balance: ['mareo*', 'marea*', 'equilibrio', 'vertigo*'],
  weakness: ['debil*', 'flojera', 'sin fuerza*'],
  spasticity: ['rigid*', 'espasmo*', 'tiesa*', 'tieso*', 'calambre*'],
  pain: ['dolor*', 'duele*', 'dolia'],
  bladder: ['orina*', 'urinari*', 'vejiga', 'pis', 'bano'],
  cognitive: ['niebla', 'memoria', 'concentr*', 'olvid*', 'despist*'],
  mood: ['animo', 'triste*', 'deprim*', 'bajon'],
  fever: ['fiebre', 'infeccion', 'febril'],
};

const NO_SYMPTOMS = [
  'ninguno',
  'ninguna',
  'nada',
  'no',
  'ningun sintoma',
  'no tengo',
  'no tengo ninguno',
];

/** Symptom codes said (only codes in `available`), [] for "ninguno". */
export function interpretSymptoms(text: string, available: string[]): Intent<string[]> {
  if (!normalize(text)) return { kind: 'unclear' };
  const command = findCommand(text);
  if (command && command !== 'skip') return { kind: command };
  if (command === 'skip') return { kind: 'skip' };

  const said = normalize(text);
  if (NO_SYMPTOMS.includes(said)) return { kind: 'answer', value: [] };

  const words = tokens(text);
  const found: string[] = [];
  for (const code of available) {
    for (const phrase of SYMPTOM_PHRASES[code] ?? []) {
      const index = findPhrase(words, phrase);
      if (index !== -1 && !negatedBefore(words, index) && !found.includes(code)) found.push(code);
    }
  }
  if (found.length > 0) return { kind: 'answer', value: found };
  if (words.some((w) => w === 'ninguno' || w === 'ninguna' || w === 'nada')) {
    return { kind: 'answer', value: [] };
  }
  return { kind: 'unclear' };
}

// ── Yes / no (save confirmation) ─────────────────────────────────────

const YES = [
  'si',
  'vale',
  'claro',
  'guardalo',
  'guarda',
  'guardar',
  'de acuerdo',
  'correcto',
  'ok',
  'okay',
  'venga',
];
const NO = ['no', 'cambiar', 'cambia', 'espera', 'todavia no'];

export function interpretYesNo(text: string): Intent<boolean> {
  const said = normalize(text);
  if (!said) return { kind: 'unclear' };
  const command = findCommand(said);
  if (command === 'repeat' || command === 'stop') return { kind: command };
  const words = tokens(said);
  const yes = YES.some((p) => findPhrase(words, p) !== -1);
  const no = NO.some((p) => findPhrase(words, p) !== -1);
  if (yes === no) return { kind: 'unclear' };
  return { kind: 'answer', value: yes };
}

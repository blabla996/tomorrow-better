/**
 * Free voice tools of the browser (no library, no API key):
 * - speechSynthesis reads the questions aloud (on the phone, offline);
 * - SpeechRecognition turns the answer into text. In Chrome for Android the audio is
 *   transcribed by Google's servers; that is why it needs the `voice_assistant` consent.
 *
 * Android Chrome sometimes never sends a "final" result and keeps listening, so we
 * decide ourselves when the person has finished: a short silence after something was
 * heard, or a maximum waiting time.
 */

// Minimal types: TypeScript's DOM library does not include SpeechRecognition.
interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: RecognitionAlternative;
}
interface RecognitionEvent {
  resultIndex: number;
  results: { length: number; [index: number]: RecognitionResult };
}
interface RecognitionErrorEvent {
  error: string;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionConstructor = new () => Recognition;

export const VOICE_LANG = 'es-ES';
const SILENCE_AFTER_SPEECH_MS = 1300; // the person stopped talking
const MAX_LISTEN_MS = 10000; // nobody answered
const PAUSE_BEFORE_LISTEN_MS = 250; // do not hear our own voice

function recognitionClass(): RecognitionConstructor | null {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** The assistant needs both reading aloud and listening (Chrome, Edge, Safari: yes; Firefox: no). */
export function isVoiceSupported(): boolean {
  return (
    typeof window !== 'undefined' && 'speechSynthesis' in window && recognitionClass() !== null
  );
}

let spanishVoice: SpeechSynthesisVoice | null | undefined;

function pickVoice(): SpeechSynthesisVoice | null {
  if (spanishVoice !== undefined && spanishVoice !== null) return spanishVoice;
  const voices = window.speechSynthesis.getVoices();
  spanishVoice =
    voices.find((v) => v.lang === VOICE_LANG) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('es')) ??
    null;
  return spanishVoice;
}

/** Read a text aloud. Resolves when finished, stopped or if the browser fails. */
export function speak(text: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = VOICE_LANG;
    utterance.rate = 0.95;
    const voice = pickVoice();
    if (voice) utterance.voice = voice;

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(safety);
      signal.removeEventListener('abort', onAbort);
      resolve();
    };
    const onAbort = () => {
      synth.cancel();
      finish();
    };
    // Some phones never fire "end": stop waiting after a generous time.
    const safety = window.setTimeout(finish, 4000 + text.length * 90);
    utterance.onend = finish;
    utterance.onerror = finish;
    signal.addEventListener('abort', onAbort);
    synth.cancel();
    synth.speak(utterance);
  });
}

export type ListenResult =
  | { kind: 'heard'; texts: string[] } // texts: alternatives, best first
  | { kind: 'silence' }
  | { kind: 'denied' } // microphone permission refused
  | { kind: 'error' };

/** Listen to one answer. */
export function listenOnce(signal: AbortSignal): Promise<ListenResult> {
  return new Promise((resolve) => {
    const Recognition = recognitionClass();
    if (!Recognition || signal.aborted) {
      resolve({ kind: 'error' });
      return;
    }
    const recognition = new Recognition();
    recognition.lang = VOICE_LANG;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 3;

    let finalTexts: string[] = [];
    let interim = '';
    let done = false;
    let silenceTimer: number | undefined;
    let maxTimer: number | undefined;

    const finish = (result?: ListenResult) => {
      if (done) return;
      done = true;
      window.clearTimeout(silenceTimer);
      window.clearTimeout(maxTimer);
      window.clearTimeout(startTimer);
      signal.removeEventListener('abort', onAbort);
      try {
        recognition.abort();
      } catch {
        // already stopped
      }
      if (result) {
        resolve(result);
        return;
      }
      // Android may end with only the interim text on screen: use it too.
      const texts = finalTexts.length > 0 ? finalTexts : interim.trim() ? [interim.trim()] : [];
      resolve(texts.length > 0 ? { kind: 'heard', texts } : { kind: 'silence' });
    };
    const onAbort = () => finish({ kind: 'silence' });

    recognition.onresult = (event) => {
      const finals: string[] = [];
      let partial = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          for (let j = 0; j < result.length; j += 1) finals.push(result[j].transcript);
        } else {
          partial += result[0].transcript;
        }
      }
      if (finals.length > 0) finalTexts = finals;
      interim = partial;
      window.clearTimeout(silenceTimer);
      silenceTimer = window.setTimeout(() => finish(), SILENCE_AFTER_SPEECH_MS);
    };
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        finish({ kind: 'denied' });
      } else if (event.error === 'no-speech' || event.error === 'aborted') {
        finish();
      } else {
        finish({ kind: 'error' });
      }
    };
    recognition.onend = () => finish();
    signal.addEventListener('abort', onAbort);

    const startTimer = window.setTimeout(() => {
      try {
        recognition.start();
      } catch {
        finish({ kind: 'error' });
        return;
      }
      maxTimer = window.setTimeout(() => finish(), MAX_LISTEN_MS);
    }, PAUSE_BEFORE_LISTEN_MS);
  });
}

/** Stop any reading in progress (when leaving the screen). */
export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

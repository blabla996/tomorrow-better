import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BigButton } from '../../components/ui/BigButton';
import { Icon } from '../../components/ui/Icon';
import { ErrorMessage } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import type { Answers } from '../../lib/types';
import { QUESTIONS, TOTAL_QUESTIONS } from '../checkin/questions';
import {
  interpretChoice,
  interpretSymptoms,
  interpretYesNo,
  questionOptions,
  type Intent,
} from './interpret';
import { listenOnce, speak, stopSpeaking } from './speech';

export type VoiceOutcome = 'save' | 'review' | 'stopped';

type Phase = 'speaking' | 'listening' | 'thinking';
type Stage = number | 'symptoms' | 'confirm';
type Asked<T> = { kind: 'answer'; value: T } | { kind: 'skip' } | { kind: 'stop' };

const MAX_MISSES = 2; // after 2 answers we do not understand, the question stays for later

interface Props {
  initial: Answers;
  symptomCodes: string[];
  onFinish: (answers: Answers, outcome: VoiceOutcome) => void;
}

/**
 * Phone-bot style check-in (SPEC §1.5): reads each question with numbered options,
 * listens to the answer and fills it in. Options can also be tapped.
 */
export function VoiceInterview({ initial, symptomCodes, onFinish }: Props) {
  const { t } = useTranslation();
  const [stage, setStage] = useState<Stage>(0);
  const [phase, setPhase] = useState<Phase>('speaking');
  const [heard, setHeard] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>(initial);
  const [micDenied, setMicDenied] = useState(false);

  const answersRef = useRef<Answers>(initial);
  const manual = useRef<{ value: unknown } | null>(null); // a tapped option
  const listenAbort = useRef<AbortController | null>(null);
  const stopAll = useRef<AbortController | null>(null);
  const finished = useRef(false);

  const optionLabel = (field: string, value: number) =>
    t(`checkin.q.${field}.options.${value}`).replace(/\s*\(.*\)/, '');

  function finish(outcome: VoiceOutcome) {
    if (finished.current) return;
    finished.current = true;
    stopAll.current?.abort();
    stopSpeaking();
    onFinish(answersRef.current, outcome);
  }

  function update(change: Partial<Answers>) {
    answersRef.current = { ...answersRef.current, ...change };
    setAnswers(answersRef.current);
  }

  /** The option tapped while the assistant was talking or listening (a tap can come at any time). */
  const tapped = (): { value: unknown } | null => manual.current;

  /** Answer by tapping: stops the current listening and uses the tapped value. */
  function tapAnswer(value: unknown) {
    manual.current = { value };
    listenAbort.current?.abort();
    stopSpeaking();
  }

  useEffect(() => {
    const controller = new AbortController();
    stopAll.current = controller;
    const { signal } = controller;

    const say = (text: string) => {
      setPhase('speaking');
      return speak(text, signal);
    };

    async function ask<T>(
      prompt: string,
      interpret: (text: string) => Intent<T>,
    ): Promise<Asked<T>> {
      let misses = 0;
      let text = prompt;
      manual.current = null;
      while (!signal.aborted) {
        await say(text);
        const tappedBefore = tapped();
        if (tappedBefore) return { kind: 'answer', value: tappedBefore.value as T };
        if (signal.aborted) break;

        setPhase('listening');
        const local = new AbortController();
        listenAbort.current = local;
        const relay = () => local.abort();
        signal.addEventListener('abort', relay);
        const result = await listenOnce(local.signal);
        signal.removeEventListener('abort', relay);
        setPhase('thinking');

        const tappedAfter = tapped();
        if (tappedAfter) return { kind: 'answer', value: tappedAfter.value as T };
        if (signal.aborted) break;
        if (result.kind === 'denied') {
          setMicDenied(true);
          return { kind: 'stop' };
        }
        if (result.kind === 'heard') {
          setHeard(result.texts[0]);
          const intent = result.texts.map(interpret).find((i) => i.kind !== 'unclear') ?? {
            kind: 'unclear',
          };
          if (intent.kind === 'answer' || intent.kind === 'skip' || intent.kind === 'stop') {
            return intent;
          }
          if (intent.kind === 'repeat') {
            text = prompt;
            continue;
          }
        }
        misses += 1;
        if (misses >= MAX_MISSES) {
          await say(t('voice.giveUp'));
          return { kind: 'skip' };
        }
        text = `${result.kind === 'heard' ? t('voice.notUnderstood') : t('voice.notHeard')} ${prompt}`;
      }
      return { kind: 'stop' };
    }

    async function run() {
      await say(t('voice.intro'));

      for (let i = 0; i < QUESTIONS.length; i += 1) {
        if (signal.aborted) return;
        const q = QUESTIONS[i];
        setStage(i);
        setHeard(null);
        const options = questionOptions(q.field, q.values, (v) => optionLabel(q.field, v));
        const spokenOptions = q.values
          .map((v, index) => t('voice.option', { n: index + 1, label: optionLabel(q.field, v) }))
          .join(' ');
        const prompt = `${t('voice.questionOf', { n: i + 1, total: TOTAL_QUESTIONS })} ${t(
          `checkin.q.${q.field}.title`,
        )} ${spokenOptions}`;
        const asked = await ask(prompt, (text) => interpretChoice(text, options));
        if (asked.kind === 'stop') return finish('stopped');
        if (asked.kind === 'answer') {
          update({ [q.field]: asked.value });
          await say(optionLabel(q.field, asked.value));
        }
      }

      // Symptoms, said freely
      setStage('symptoms');
      setHeard(null);
      const symptoms = await ask(
        `${t('voice.questionOf', { n: TOTAL_QUESTIONS, total: TOTAL_QUESTIONS })} ${t(
          'voice.symptomsPrompt',
        )}`,
        (text) => interpretSymptoms(text, symptomCodes),
      );
      if (symptoms.kind === 'stop') return finish('stopped');
      if (symptoms.kind === 'answer') {
        update({ symptoms: symptoms.value });
        await say(
          symptoms.value.length === 0
            ? t('checkin.q.symptoms.noneShort')
            : symptoms.value.map((code) => t(`symptom.${code}`)).join(', '),
        );
      }

      // Everything answered? Then read the summary and ask to save.
      const current = answersRef.current;
      if (QUESTIONS.some((q) => current[q.field] === null)) {
        await say(t('voice.incomplete'));
        return finish('review');
      }
      setStage('confirm');
      setHeard(null);
      const summary = QUESTIONS.map(
        (q) =>
          `${t(`checkin.q.${q.field}.short`)}: ${optionLabel(q.field, current[q.field] ?? 0)}.`,
      ).join(' ');
      const symptomsText =
        current.symptoms.length === 0
          ? t('checkin.q.symptoms.noneShort')
          : current.symptoms.map((code) => t(`symptom.${code}`)).join(', ');
      const confirm = await ask(
        `${t('voice.summary')} ${summary} ${t('checkin.q.symptoms.short')}: ${symptomsText}. ${t(
          'voice.confirm',
        )}`,
        interpretYesNo,
      );
      if (confirm.kind === 'answer' && confirm.value) return finish('save');
      if (confirm.kind === 'stop') return finish('stopped');
      await say(t('voice.reviewNow'));
      return finish('review');
    }

    void run();
    return () => {
      controller.abort();
      stopSpeaking();
    };
    // Runs once per visit of the screen; texts come from the stable `t`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const question = typeof stage === 'number' ? QUESTIONS[stage] : null;
  const title = question
    ? t(`checkin.q.${question.field}.title`)
    : stage === 'symptoms'
      ? t('checkin.q.symptoms.title')
      : t('voice.confirmTitle');
  const progress =
    typeof stage === 'number'
      ? t('checkin.progress', { n: stage + 1, total: TOTAL_QUESTIONS })
      : stage === 'symptoms'
        ? t('checkin.progress', { n: TOTAL_QUESTIONS, total: TOTAL_QUESTIONS })
        : undefined;

  return (
    <StepScreen
      stepKey={`voice-${String(stage)}`}
      title={title}
      progress={progress}
      onBack={() => finish('stopped')}
      footer={
        <BigButton variant="secondary" icon="x" onClick={() => finish('stopped')}>
          {t('voice.stop')}
        </BigButton>
      }
    >
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-4 rounded-2xl border-2 border-primary bg-selected p-4"
      >
        <span
          className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary ${
            phase === 'listening' ? 'motion-safe:animate-pulse' : ''
          }`}
        >
          <Icon name="mic" className="h-9 w-9" />
        </span>
        <p className="text-xl font-bold">{t(`voice.phase.${phase}`)}</p>
      </div>

      {heard && <p className="text-lg">{t('voice.heard', { text: heard })}</p>}
      {micDenied && <ErrorMessage>{t('voice.micDenied')}</ErrorMessage>}

      {question && (
        <ol className="flex flex-col gap-4" aria-label={t('voice.optionsLabel')}>
          {question.values.map((value, index) => (
            <li key={value}>
              <BigButton
                variant="option"
                selected={answers[question.field] === value}
                onClick={() => tapAnswer(value)}
              >
                {`${index + 1} · ${optionLabel(question.field, value)}`}
              </BigButton>
            </li>
          ))}
        </ol>
      )}

      {stage === 'symptoms' && (
        <>
          <p className="text-lg">{t('voice.symptomsHelp')}</p>
          <BigButton variant="option" onClick={() => tapAnswer([])}>
            {t('checkin.q.symptoms.none')}
          </BigButton>
        </>
      )}

      {stage === 'confirm' && (
        <div className="grid grid-cols-1 gap-4 min-[22rem]:grid-cols-2">
          <BigButton variant="secondary" onClick={() => tapAnswer(false)}>
            {t('voice.no')}
          </BigButton>
          <BigButton variant="primary" icon="check" onClick={() => tapAnswer(true)}>
            {t('voice.yes')}
          </BigButton>
        </div>
      )}
    </StepScreen>
  );
}

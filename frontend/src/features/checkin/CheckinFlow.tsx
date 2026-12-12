import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { autoAdvance } from '../../app/prefs';
import { BigButton } from '../../components/ui/BigButton';
import { ChoiceList } from '../../components/ui/ChoiceList';
import { ErrorMessage, Notice } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { api, ApiError } from '../../lib/api';
import { todayISO } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { enqueueCheckin } from '../../lib/offlineQueue';
import { useCatalog, useCheckin, useMe, useRefresh } from '../../lib/queries';
import type { Answers, Checkin, CheckinBody, CheckinMode, CheckinSaved } from '../../lib/types';
import { isVoiceSupported, speak } from '../voice/speech';
import { VoiceInterview, type VoiceOutcome } from '../voice/VoiceInterview';
import { EMPTY_ANSWERS, QUESTIONS, TOTAL_QUESTIONS, VISIBLE_SYMPTOMS } from './questions';

type Step =
  'start' | number | 'symptoms' | 'summary' | 'voiceConsent' | 'voice' | 'voiceUnsupported';

function pickAnswers(checkin: Checkin): Answers {
  return {
    overall: checkin.overall,
    fatigue: checkin.fatigue,
    sleep_quality: checkin.sleep_quality,
    stress: checkin.stress,
    activity: checkin.activity,
    symptoms: [...checkin.symptoms],
  };
}
type Result = { kind: 'saved'; data: CheckinSaved } | { kind: 'offline' };

/** Daily check-in in < 30 s (SPEC §1). One question per screen. */
export function CheckinFlow() {
  const today = todayISO();
  const existing = useCheckin(today);
  if (existing.isLoading) return null;
  return <Flow date={today} existing={existing.data ?? null} />;
}

function Flow({ date, existing }: { date: string; existing: Checkin | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const me = useMe();
  const catalog = useCatalog();
  const advance = autoAdvance(me.data?.profile.ui_prefs ?? {});
  const [params] = useSearchParams();
  const voiceAvailable = isVoiceSupported();
  const voiceConsent = me.data?.consents.voice_assistant ?? false;
  const usedVoice = useRef(false);

  const startedAt = useRef(performance.now());
  const taps = useRef(0);
  const [step, setStep] = useState<Step>(() => {
    if (params.get('voz') !== '1') return 'start';
    if (!isVoiceSupported()) return 'voiceUnsupported';
    return me.data?.consents.voice_assistant ? 'voice' : 'voiceConsent';
  });
  const [mode, setMode] = useState<CheckinMode>(existing?.mode ?? 'full');
  const [answers, setAnswers] = useState<Answers>(
    existing && existing.mode !== 'minimal' ? pickAnswers(existing) : EMPTY_ANSWERS,
  );
  const [returnToSummary, setReturnToSummary] = useState(false);
  const [showAllSymptoms, setShowAllSymptoms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [noPrevious, setNoPrevious] = useState(false);

  const tap = () => {
    taps.current += 1;
  };

  function goNext(from: Step) {
    if (returnToSummary) {
      setReturnToSummary(false);
      setStep('summary');
      return;
    }
    if (typeof from === 'number') setStep(from + 1 < QUESTIONS.length ? from + 1 : 'symptoms');
    else if (from === 'symptoms') setStep('summary');
  }

  function goBack() {
    if (step === 'start') navigate('/');
    else if (step === 'summary') setStep('symptoms');
    else if (step === 'symptoms') setStep(QUESTIONS.length - 1);
    else if (returnToSummary) {
      setReturnToSummary(false);
      setStep('summary');
    } else if (step === 0) setStep('start');
    else setStep((step as number) - 1);
  }

  async function save(body: CheckinBody) {
    setBusy(true);
    setError(null);
    const fullBody: CheckinBody = {
      ...body,
      duration_ms: Math.round(performance.now() - startedAt.current),
      tap_count: taps.current,
    };
    try {
      const data = await api<CheckinSaved>(`/checkins/${date}`, 'PUT', fullBody);
      await refresh('streak', 'checkin', 'rewards', 'prediction');
      setResult({ kind: 'saved', data });
      if (usedVoice.current) {
        const reward =
          data.reward_enabled && data.reward_cents > 0
            ? ` ${t('checkin.reward', { amount: formatCents(data.reward_cents) })}.`
            : '';
        void speak(`${t(data.message_key)}${reward}`, new AbortController().signal);
      }
    } catch (err) {
      if (err instanceof ApiError && err.isNetwork) {
        enqueueCheckin(date, fullBody);
        setResult({ kind: 'offline' });
      } else {
        setError(t('errors.generic'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function sameAsYesterday() {
    tap();
    setNoPrevious(false);
    try {
      const previous = await api<Checkin>(`/checkins/previous?date=${date}`);
      setAnswers(pickAnswers(previous));
      setMode('same_as_yesterday');
      setStep('summary');
    } catch {
      setNoPrevious(true);
    }
  }

  if (result) return <Done result={result} />;

  /** Start the voice assistant (asks for its consent the first time). */
  function startVoice() {
    tap();
    if (!voiceAvailable) setStep('voiceUnsupported');
    else setStep(voiceConsent ? 'voice' : 'voiceConsent');
  }

  function voiceFinished(voiceAnswers: Answers, outcome: VoiceOutcome) {
    usedVoice.current = true;
    setAnswers(voiceAnswers);
    setMode('full');
    if (outcome === 'save') {
      void save({ mode: 'full', ...voiceAnswers });
      return;
    }
    const anyAnswer = QUESTIONS.some((q) => voiceAnswers[q.field] !== null);
    setStep(anyAnswer ? 'summary' : 'start');
  }

  async function grantVoice(granted: boolean) {
    tap();
    if (!granted) {
      setStep('start');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/consents/voice_assistant', 'PUT', { granted: true });
      await refresh('me');
      setStep('voice');
    } catch {
      setError(t('errors.generic'));
    } finally {
      setBusy(false);
    }
  }

  // ── Voice assistant: this browser cannot listen (Firefox, some phone browsers) ──
  if (step === 'voiceUnsupported') {
    return (
      <StepScreen
        stepKey="voice-unsupported"
        title={t('voice.unsupportedTitle')}
        onBack={() => setStep('start')}
        footer={
          <BigButton variant="primary" onClick={() => setStep('start')}>
            {t('voice.unsupportedContinue')}
          </BigButton>
        }
      >
        <p className="text-xl">{t('voice.unsupportedText')}</p>
        <p className="text-lg">{t('voice.unsupportedHelp')}</p>
      </StepScreen>
    );
  }

  // ── Voice assistant: consent, then the questions read aloud ──
  if (step === 'voiceConsent') {
    return (
      <StepScreen
        stepKey="voice-consent"
        title={t('consent.voice_assistant.title')}
        onBack={() => setStep('start')}
        footer={
          <div className="grid grid-cols-1 gap-4 min-[22rem]:grid-cols-2">
            <BigButton variant="secondary" disabled={busy} onClick={() => void grantVoice(false)}>
              {t('consent.no')}
            </BigButton>
            <BigButton variant="secondary" disabled={busy} onClick={() => void grantVoice(true)}>
              {t('consent.yes')}
            </BigButton>
          </div>
        }
      >
        <p className="text-xl">{t('consent.voice_assistant.short')}</p>
        <p className="text-lg">{t('consent.voice_assistant.long')}</p>
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </StepScreen>
    );
  }

  if (step === 'voice') {
    return (
      <VoiceInterview
        initial={answers}
        symptomCodes={(catalog.data ?? []).map((s) => s.code)}
        onFinish={voiceFinished}
      />
    );
  }

  // ── Screen 0: shortcuts ──
  if (step === 'start') {
    return (
      <StepScreen
        stepKey="start"
        title={t('checkin.startTitle')}
        description={existing ? t('checkin.alreadyToday') : t('checkin.startText')}
        onBack={goBack}
      >
        <div className="flex flex-col gap-4">
          <BigButton variant="option" icon="mic" hint={t('voice.startHint')} onClick={startVoice}>
            {t('voice.start')}
          </BigButton>
          <BigButton
            variant="option"
            icon="copy"
            hint={t('checkin.sameHint')}
            onClick={() => void sameAsYesterday()}
          >
            {t('checkin.same')}
          </BigButton>
          <BigButton
            variant="option"
            icon="battery"
            hint={t('checkin.minimalHint')}
            disabled={busy}
            onClick={() => {
              tap();
              void save({ mode: 'minimal' });
            }}
          >
            {t('checkin.minimal')}
          </BigButton>
          <BigButton
            variant="primary"
            icon="play"
            onClick={() => {
              tap();
              setMode('full');
              setStep(0);
            }}
          >
            {t('checkin.begin')}
          </BigButton>
        </div>
        {noPrevious && <ErrorMessage>{t('checkin.noPrevious')}</ErrorMessage>}
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </StepScreen>
    );
  }

  // ── Screens 1–5: scale questions ──
  if (typeof step === 'number') {
    const question = QUESTIONS[step];
    const value = answers[question.field];
    return (
      <StepScreen
        stepKey={`q-${question.field}`}
        title={t(`checkin.q.${question.field}.title`)}
        progress={t('checkin.progress', { n: step + 1, total: TOTAL_QUESTIONS })}
        onBack={goBack}
        footer={
          !advance || value !== null ? (
            <BigButton variant="primary" disabled={value === null} onClick={() => goNext(step)}>
              {t('common.continue')}
            </BigButton>
          ) : undefined
        }
      >
        <ChoiceList
          label={t(`checkin.q.${question.field}.title`)}
          selected={value}
          options={question.values.map((v) => ({
            value: v,
            label: t(`checkin.q.${question.field}.options.${v}`),
          }))}
          onSelect={(v) => {
            tap();
            setMode('full');
            setAnswers((a) => ({ ...a, [question.field]: v }));
            if (advance) goNext(step);
          }}
        />
      </StepScreen>
    );
  }

  // ── Screen 6: symptoms ──
  if (step === 'symptoms') {
    const all = catalog.data ?? [];
    const visible = showAllSymptoms ? all : all.slice(0, VISIBLE_SYMPTOMS);
    const toggle = (code: string) => {
      tap();
      setMode('full');
      setAnswers((a) => ({
        ...a,
        symptoms: a.symptoms.includes(code)
          ? a.symptoms.filter((s) => s !== code)
          : [...a.symptoms, code],
      }));
    };
    return (
      <StepScreen
        stepKey="symptoms"
        title={t('checkin.q.symptoms.title')}
        description={t('checkin.q.symptoms.help')}
        progress={t('checkin.progress', { n: TOTAL_QUESTIONS, total: TOTAL_QUESTIONS })}
        onBack={goBack}
        footer={
          answers.symptoms.length > 0 ? (
            <BigButton
              variant="primary"
              onClick={() => {
                tap();
                goNext('symptoms');
              }}
            >
              {t('checkin.q.symptoms.continue', { count: answers.symptoms.length })}
            </BigButton>
          ) : (
            <BigButton
              variant="primary"
              onClick={() => {
                tap();
                goNext('symptoms');
              }}
            >
              {t('checkin.q.symptoms.none')}
            </BigButton>
          )
        }
      >
        <div
          role="group"
          aria-label={t('checkin.q.symptoms.title')}
          className="flex flex-col gap-4"
        >
          {visible.map((s) => (
            <BigButton
              key={s.code}
              selected={answers.symptoms.includes(s.code)}
              onClick={() => toggle(s.code)}
            >
              {t(s.label_key)}
            </BigButton>
          ))}
        </div>
        {!showAllSymptoms && all.length > VISIBLE_SYMPTOMS && (
          <BigButton variant="secondary" icon="plus" onClick={() => setShowAllSymptoms(true)}>
            {t('checkin.q.symptoms.more', { count: all.length - VISIBLE_SYMPTOMS })}
          </BigButton>
        )}
      </StepScreen>
    );
  }

  // ── Screen 7: editable summary ──
  const edit = (target: Step) => {
    setReturnToSummary(true);
    setStep(target);
  };
  const complete = QUESTIONS.every((q) => answers[q.field] !== null);
  return (
    <StepScreen
      stepKey="summary"
      title={t('checkin.summaryTitle')}
      description={mode === 'same_as_yesterday' ? t('checkin.summarySame') : undefined}
      onBack={goBack}
      footer={
        <BigButton
          variant="primary"
          icon="check"
          disabled={!complete || busy}
          onClick={() => {
            tap();
            void save({ mode, ...answers });
          }}
        >
          {t('checkin.save')}
        </BigButton>
      }
    >
      <ul className="flex flex-col gap-4">
        {QUESTIONS.map((q, index) => (
          <li key={q.field}>
            <BigButton
              hint={
                answers[q.field] === null
                  ? t('checkin.unanswered')
                  : t(`checkin.q.${q.field}.options.${answers[q.field]}`)
              }
              onClick={() => edit(index)}
              aria-label={`${t(`checkin.q.${q.field}.short`)}: ${
                answers[q.field] === null
                  ? t('checkin.unanswered')
                  : t(`checkin.q.${q.field}.options.${answers[q.field]}`)
              }. ${t('common.change')}`}
            >
              {t(`checkin.q.${q.field}.short`)}
            </BigButton>
          </li>
        ))}
        <li>
          <BigButton
            hint={
              answers.symptoms.length === 0
                ? t('checkin.q.symptoms.noneShort')
                : answers.symptoms.map((code) => t(`symptom.${code}`)).join(', ')
            }
            onClick={() => edit('symptoms')}
          >
            {t('checkin.q.symptoms.short')}
          </BigButton>
        </li>
      </ul>
      <p className="text-base text-text-muted">{t('checkin.summaryHelp')}</p>
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </StepScreen>
  );
}

function Done({ result }: { result: Result }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <StepScreen
      stepKey="done"
      title={result.kind === 'saved' ? t(result.data.message_key) : t('checkin.offlineTitle')}
      onBack={() => navigate('/')}
      backLabel={t('common.home')}
      footer={
        <>
          <BigButton variant="primary" icon="sun" onClick={() => navigate('/manana')}>
            {t('checkin.seeTomorrow')}
          </BigButton>
          <BigButton variant="secondary" icon="home" onClick={() => navigate('/')}>
            {t('common.home')}
          </BigButton>
        </>
      }
    >
      {result.kind === 'offline' ? (
        <Notice>{t('checkin.offlineSaved')}</Notice>
      ) : (
        <div className="flex flex-col gap-4">
          {result.data.reward_enabled && result.data.reward_cents > 0 && (
            <div className="flex items-center gap-4 rounded-2xl border-2 border-border bg-coin p-4 text-on-coin">
              <img src="/icons/logo.svg" alt="" width={56} height={56} className="shrink-0" />
              <p className="text-2xl font-bold">
                {t('checkin.reward', { amount: formatCents(result.data.reward_cents) })}
              </p>
            </div>
          )}
          <p className="text-xl">
            {t('streak.days', { count: result.data.streak.streak_days })} ·{' '}
            {t('streak.levelName', { level: result.data.streak.level })}
          </p>
        </div>
      )}
    </StepScreen>
  );
}

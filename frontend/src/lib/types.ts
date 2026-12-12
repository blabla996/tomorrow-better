/** Types of the backend API (SPEC §9). Keep in sync with backend/app/schemas. */

export type Scope =
  | 'essential'
  | 'weather_location'
  | 'wearable'
  | 'voice_assistant'
  | 'reward_program'
  | 'research_anonymized';
export const SCOPES: Scope[] = [
  'essential',
  'weather_location',
  'wearable',
  'voice_assistant',
  'reward_program',
  'research_anonymized',
];

export type FontScale = 'normal' | 'large' | 'xlarge';
export type ThemePref = 'auto' | 'light' | 'dark';

export interface UiPrefs {
  onboarded?: boolean;
  font_scale?: FontScale;
  theme?: ThemePref;
  high_contrast?: boolean;
  auto_advance?: boolean;
}

export interface Profile {
  display_name: string | null;
  condition: 'MS' | 'ALS' | 'OTHER';
  municipality: string | null;
  has_location: boolean;
  timezone: string;
  ui_prefs: UiPrefs;
}

export type Consents = Record<Scope, boolean>;

export interface Me {
  user: { id: string; email: string; is_demo: boolean };
  profile: Profile;
  consents: Consents;
}

export type CheckinMode = 'full' | 'same_as_yesterday' | 'minimal';

export interface Answers {
  overall: number | null;
  fatigue: number | null;
  sleep_quality: number | null;
  stress: number | null;
  activity: number | null;
  symptoms: string[];
}

export interface CheckinBody extends Partial<Answers> {
  mode: CheckinMode;
  duration_ms?: number;
  tap_count?: number;
}

export interface Checkin extends Answers {
  date: string;
  mode: CheckinMode;
}

export interface Streak {
  streak_days: number;
  level: number; // 1-10, one level per year of streak
  grace_left: number;
  next_level_at: number | null;
  registered_today: boolean;
  total_days?: number;
}

export interface CheckinSaved {
  date: string;
  streak: Streak;
  reward_cents: number;
  reward_enabled: boolean;
  message_key: string;
}

export interface Rewards {
  total_cents: number;
  this_month_cents: number;
  months: { month: string; days: number; amount_cents: number }[];
}

export interface Statement {
  program: string;
  simulated: boolean;
  beneficiary_id: string;
  month: string;
  days_registered: number;
  amount_cents: number;
  by_level: Record<string, number>; // only the levels of that month, e.g. { '2': 31 }
}

export interface DailyWeather {
  date: string;
  temp_min: number | null;
  temp_max: number | null;
  apparent_temp_max: number | null;
  humidity_mean: number | null;
  pressure_mean: number | null;
  temp_max_delta: number | null;
  pressure_delta: number | null;
}

export type AlertCode = 'temp_up' | 'temp_down' | 'pressure_drop' | 'heat';

export type WeatherTomorrow =
  | { available: false; reason: 'no_location' | 'unavailable'; municipality: string | null }
  | {
      available: true;
      fresh: boolean;
      source: 'open-meteo' | 'demo';
      municipality: string;
      today: DailyWeather | null;
      tomorrow: DailyWeather;
      alerts: { code: AlertCode; value: number }[];
    };

export interface Municipality {
  name: string;
  province: string | null;
  region: string | null;
  latitude: number;
  longitude: number;
}

export type EventType = 'class' | 'meetup' | 'medical' | 'therapy' | 'other';
export const EVENT_TYPES: EventType[] = ['class', 'meetup', 'medical', 'therapy', 'other'];

export interface AgendaEvent {
  id: number;
  title: string;
  event_type: EventType;
  date: string;
  start_time: string | null;
  duration_min: number | null;
  status: 'confirmed' | 'cancelled';
}

export type ExpenseCategory =
  | 'physiotherapy'
  | 'speech_therapy'
  | 'psychology'
  | 'transport'
  | 'home_adaptation'
  | 'assistive_products'
  | 'medication_uncovered'
  | 'professional_care'
  | 'other';

/** Most frequent first; the first 4 are shown before «Ver más». */
export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'physiotherapy',
  'transport',
  'medication_uncovered',
  'assistive_products',
  'psychology',
  'speech_therapy',
  'home_adaptation',
  'professional_care',
  'other',
];

export interface Expense {
  id: number;
  date: string;
  amount_cents: number;
  category: ExpenseCategory;
  description: string | null;
  aid_application_id: number | null;
}

export type AidType =
  | 'disability_certificate'
  | 'dependency'
  | 'regional_aid'
  | 'municipal_aid'
  | 'work_incapacity'
  | 'other';
export const AID_TYPES: AidType[] = [
  'dependency',
  'disability_certificate',
  'regional_aid',
  'municipal_aid',
  'work_incapacity',
  'other',
];

export type AidStatus = 'submitted' | 'in_review' | 'granted' | 'denied';
export const AID_STATUSES: AidStatus[] = ['submitted', 'in_review', 'granted', 'denied'];
export type AmountPeriod = 'one_off' | 'monthly' | 'yearly';
export const AMOUNT_PERIODS: AmountPeriod[] = ['one_off', 'monthly', 'yearly'];

export interface AidBody {
  aid_type: AidType;
  title: string;
  application_date: string;
  resolution_date: string | null;
  payment_start_date: string | null;
  status: AidStatus;
  amount_granted_cents: number | null;
  amount_period: AmountPeriod | null;
  retroactive_amount_cents: number | null;
}

export interface Aid extends AidBody {
  id: number;
  metrics: {
    wait_end: string;
    wait_days: number;
    is_waiting: boolean;
    cost_before_application_cents: number;
    cost_during_wait_cents: number;
    cost_before_aid_cents: number;
    net_cost_cents: number;
    linked_expenses: number;
  };
}

export interface CostSummary {
  from: string;
  to: string;
  total_cents: number;
  by_category: { category: ExpenseCategory; amount_cents: number }[];
  by_month: { month: string; amount_cents: number }[];
  pending_aid_linked_cents: number;
  headline: {
    aid_id: number;
    aid_type: AidType;
    title: string;
    net_cost_cents: number;
    wait_days: number;
  } | null;
}

// ── Wristband and prediction (SPEC §4) ──────────────────────────────

export const RISK_LEVELS = ['very_low', 'low', 'medium', 'high', 'very_high'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];
export type FactorCode = 'temp_rise' | 'temp_drop' | 'heat' | 'pressure_drop' | 'intense_activity';

export interface WearableReading {
  at: string; // UTC ISO, end of the 6-hour window
  estimate: number; // fatigue 1-10
  band: RiskLevel;
}

export interface WearableStatus {
  connected: boolean;
  source: 'demo' | null;
  readings: number;
  latest: WearableReading | null;
}

export type PredictionReason =
  | { code: 'wearable_today'; params: WearableReading }
  | { code: 'checkin_today'; params: { fatigue: number } }
  | { code: 'checkin_minimal'; params: Record<string, never> }
  | { code: 'no_today_data'; params: Record<string, never> }
  | {
      code: 'factor_sensitive';
      params: {
        factor: FactorCode;
        value: number;
        hits: number;
        total: number;
        other_hits: number;
        other_total: number;
      };
    }
  | { code: 'factor_no_effect' | 'factor_unknown'; params: { factor: FactorCode; value: number } };

export interface LearnedFactor {
  factor: FactorCode;
  exposed_days: number;
  exposed_hard: number;
  other_days: number;
  other_hard: number;
}

export interface Prediction {
  date: string;
  level: RiskLevel;
  has_today_data: boolean;
  reasons: PredictionReason[];
  learned: LearnedFactor[];
  sources: {
    wearable: 'demo' | null;
    wearable_consent: boolean;
    weather: boolean;
    days_with_checkin: number;
  };
}

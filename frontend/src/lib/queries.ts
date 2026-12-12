/** Data hooks (TanStack Query). One place for every GET the app does. */

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { api, apiCached, ApiError } from './api';
import { addDays, todayISO } from './dates';
import type {
  Aid,
  AgendaEvent,
  Checkin,
  CostSummary,
  Expense,
  Me,
  Prediction,
  Rewards,
  Statement,
  Streak,
  WearableStatus,
  WeatherTomorrow,
} from './types';

/** Do not retry auth/consent errors; retry network errors once. */
function retry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 1;
}

export const keys = {
  me: ['me'] as const,
  catalog: ['catalog'] as const,
  checkin: (date: string) => ['checkin', date] as const,
  streak: ['streak'] as const,
  rewards: ['rewards'] as const,
  statement: (month: string) => ['statement', month] as const,
  weather: ['weather', 'tomorrow'] as const,
  prediction: ['prediction', 'tomorrow'] as const,
  wearable: ['wearable'] as const,
  events: (from: string, to: string) => ['events', from, to] as const,
  eventsAll: ['events'] as const,
  costs: ['costs'] as const,
  aids: ['aids'] as const,
  expenses: ['expenses'] as const,
};

export function useMe() {
  return useQuery({ queryKey: keys.me, queryFn: () => apiCached<Me>('/me'), retry });
}

export function useCatalog() {
  return useQuery({
    queryKey: keys.catalog,
    queryFn: () => apiCached<{ code: string; label_key: string }[]>('/symptoms/catalog'),
    staleTime: Infinity,
    retry,
  });
}

export function useCheckin(date: string) {
  return useQuery({
    queryKey: keys.checkin(date),
    queryFn: async () => {
      try {
        return await api<Checkin>(`/checkins/${date}`);
      } catch (error) {
        if (error instanceof ApiError && (error.status === 404 || error.isNetwork)) return null;
        throw error;
      }
    },
    retry,
  });
}

export function useStreak() {
  return useQuery({ queryKey: keys.streak, queryFn: () => apiCached<Streak>('/streak'), retry });
}

export function useRewards(enabled: boolean) {
  return useQuery({
    queryKey: keys.rewards,
    queryFn: () => apiCached<Rewards>('/rewards'),
    enabled,
    retry,
  });
}

export function useStatement(month: string) {
  return useQuery({
    queryKey: keys.statement(month),
    queryFn: () => api<Statement>(`/rewards/statement?month=${month}`),
    retry,
  });
}

export function useWeatherTomorrow(enabled: boolean) {
  return useQuery({
    queryKey: keys.weather,
    queryFn: () => apiCached<WeatherTomorrow>('/weather/tomorrow'),
    enabled,
    staleTime: 10 * 60 * 1000,
    retry,
  });
}

/** Tomorrow's fatigue risk (SPEC §4). */
export function usePrediction() {
  return useQuery({
    queryKey: keys.prediction,
    queryFn: () => apiCached<Prediction>('/prediction/tomorrow'),
    staleTime: 5 * 60 * 1000,
    retry,
  });
}

/** Simulated wristband status and latest reading. */
export function useWearable(enabled: boolean) {
  return useQuery({
    queryKey: keys.wearable,
    queryFn: () => apiCached<WearableStatus>('/wearable'),
    enabled,
    retry,
  });
}

export function useEvents(from: string = todayISO(), to: string = addDays(todayISO(), 7)) {
  return useQuery({
    queryKey: keys.events(from, to),
    queryFn: () => apiCached<AgendaEvent[]>(`/events?from=${from}&to=${to}`),
    retry,
  });
}

export function useCostSummary() {
  return useQuery({
    queryKey: keys.costs,
    queryFn: () => apiCached<CostSummary>('/costs/summary'),
    retry,
  });
}

export function useAids() {
  return useQuery({
    queryKey: keys.aids,
    queryFn: () => apiCached<Aid[]>('/aid-applications'),
    retry,
  });
}

export function useExpenses() {
  return useQuery({
    queryKey: keys.expenses,
    queryFn: () => apiCached<Expense[]>('/expenses'),
    retry,
  });
}

/** After saving anything, refresh what depends on it. */
export function useRefresh() {
  const client = useQueryClient();
  return (...groups: (keyof typeof keys)[]) =>
    Promise.all(
      groups.map((group) => {
        const key = keys[group];
        const queryKey = typeof key === 'function' ? [group] : key;
        return client.invalidateQueries({ queryKey: queryKey as readonly unknown[] });
      }),
    );
}

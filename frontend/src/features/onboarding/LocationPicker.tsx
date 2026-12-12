import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BigButton } from '../../components/ui/BigButton';
import { ErrorMessage, Loading } from '../../components/ui/Page';
import { TextField } from '../../components/ui/TextField';
import { api } from '../../lib/api';
import type { Municipality } from '../../lib/types';

/** Search a municipality (no GPS) and save it. Only rounded coordinates are stored. */
export function LocationPicker({ onSaved }: { onSaved: () => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Municipality[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    if (query.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      setResults(await api<Municipality[]>(`/geo/search?q=${encodeURIComponent(query.trim())}`));
    } catch {
      setError(t('location.error'));
    } finally {
      setBusy(false);
    }
  }

  async function choose(place: Municipality) {
    setBusy(true);
    setError(null);
    try {
      await api('/profile/location', 'PUT', {
        municipality: place.name,
        latitude: place.latitude,
        longitude: place.longitude,
      });
      onSaved();
    } catch {
      setError(t('location.error'));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={t('location.searchLabel')}
        value={query}
        onChange={setQuery}
        autoComplete="address-level2"
        enterKeyHint="search"
        onKeyDown={(event) => {
          if (event.key === 'Enter') void search();
        }}
      />
      <BigButton variant="secondary" icon="pin" onClick={() => void search()} disabled={busy}>
        {t('location.search')}
      </BigButton>
      {busy && <Loading label={t('common.loading')} />}
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {results && results.length === 0 && <p className="text-lg">{t('location.none')}</p>}
      {results && results.length > 0 && (
        <div role="group" aria-label={t('location.results')} className="flex flex-col gap-4">
          {results.map((place) => (
            <BigButton
              key={`${place.name}-${place.latitude}-${place.longitude}`}
              hint={[place.province, place.region].filter(Boolean).join(', ')}
              onClick={() => void choose(place)}
              disabled={busy}
            >
              {place.name}
            </BigButton>
          ))}
        </div>
      )}
    </div>
  );
}

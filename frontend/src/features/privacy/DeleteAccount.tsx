import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { ConfirmScreen } from '../../components/ui/ConfirmScreen';
import { api, clearApiCache } from '../../lib/api';
import { useRefresh } from '../../lib/queries';

/** Real deletion of the account and all its data (SPEC §7.4). */
export function DeleteAccount() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <ConfirmScreen
      title={t('deleteAccount.title')}
      message={
        <div className="flex flex-col gap-3">
          <p>{t('deleteAccount.text')}</p>
          <p className="font-bold">{t('deleteAccount.irreversible')}</p>
          {failed && <p role="alert">⚠ {t('errors.generic')}</p>}
        </div>
      }
      confirmLabel={t('deleteAccount.yes')}
      cancelLabel={t('deleteAccount.no')}
      busy={busy}
      onCancel={() => navigate('/ajustes')}
      onConfirm={async () => {
        setBusy(true);
        try {
          await api('/me', 'DELETE');
          clearApiCache();
          try {
            localStorage.removeItem('mejorate.queue');
          } catch {
            // ignore
          }
          navigate('/');
          await refresh('me');
        } catch {
          setFailed(true);
          setBusy(false);
        }
      }}
    />
  );
}

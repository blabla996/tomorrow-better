import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ErrorMessage } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { TextField } from '../../components/ui/TextField';
import { api, ApiError } from '../../lib/api';
import { useRefresh } from '../../lib/queries';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    if (mode === 'register' && password.length < 8) {
      setError(t('auth.errors.shortPassword'));
      return;
    }
    setBusy(true);
    try {
      await api(mode === 'login' ? '/auth/login' : '/auth/register', 'POST', { email, password });
      await refresh('me');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.isNetwork) setError(t('auth.errors.network'));
        else if (err.detail === 'email_taken') setError(t('auth.errors.emailTaken'));
        else if (err.detail === 'invalid_credentials') setError(t('auth.errors.invalid'));
        else setError(t('auth.errors.generic'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <StepScreen
      stepKey={mode}
      title={mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
      onBack={() => navigate('/')}
      footer={
        <BigButton variant="primary" onClick={() => void submit()} disabled={busy}>
          {mode === 'login' ? t('auth.loginButton') : t('auth.registerButton')}
        </BigButton>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
        <TextField
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={setEmail}
        />
        <TextField
          label={t('auth.password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password}
          onChange={setPassword}
          help={mode === 'register' ? t('auth.passwordHelp') : undefined}
        />
        <BigButton selected={showPassword} onClick={() => setShowPassword((v) => !v)}>
          {t('auth.showPassword')}
        </BigButton>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {/* Lets the keyboard "Enter" key submit the form */}
        <button type="submit" className="sr-only" tabIndex={-1}>
          {t('auth.loginButton')}
        </button>
      </form>
    </StepScreen>
  );
}

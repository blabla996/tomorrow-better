import { useId, type InputHTMLAttributes } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
  error?: string | null;
}

/** Big text input with a visible label (used only where text is unavoidable). */
export function TextField({ label, value, onChange, help, error, ...rest }: Props) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help ? helpId : null, error ? errorId : null].filter(Boolean).join(' ');
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-lg font-bold">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className="min-h-14 w-full rounded-2xl border-2 border-border bg-surface px-4 text-lg text-text"
        {...rest}
      />
      {help && (
        <p id={helpId} className="text-base text-text-muted">
          {help}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-base font-bold">
          <span aria-hidden="true">⚠ </span>
          {error}
        </p>
      )}
    </div>
  );
}

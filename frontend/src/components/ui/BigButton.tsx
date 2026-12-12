import { useRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';

import { shouldIgnoreTap } from '../../lib/tapGuard';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'option' | 'danger';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: Variant;
  icon?: IconName;
  /** For option buttons: shows a check mark and sets aria-pressed. */
  selected?: boolean;
  /** Second line in smaller text (still ≥ 1rem). */
  hint?: ReactNode;
  /** 'center' for grids (days, hours, number pad). */
  align?: 'start' | 'center';
  /** 'large' for the number pad digits. */
  size?: 'normal' | 'large';
  children: ReactNode;
}

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary border-primary font-bold',
  secondary: 'bg-surface text-primary border-primary font-bold',
  option: 'bg-surface text-text border-border',
  // Destructive actions are not red (CLAUDE.md §4): same look as secondary, explicit text.
  danger: 'bg-surface text-text border-border font-bold',
};

/**
 * Accessible big button: ≥ 3.5rem (56 px) high, full width, protected against tremor.
 */
export function BigButton({
  variant = 'option',
  icon,
  selected,
  hint,
  align = 'start',
  size = 'normal',
  children,
  className = '',
  onClick,
  type = 'button',
  ...rest
}: Props) {
  const lastTap = useRef(-Infinity);

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    const now = performance.now();
    if (shouldIgnoreTap(lastTap.current, now)) {
      event.preventDefault();
      return;
    }
    lastTap.current = now;
    onClick?.(event);
  }

  const selectedStyle =
    selected === true ? 'bg-selected border-primary border-[3px] font-bold' : 'border-2';
  const alignStyle = align === 'center' ? 'justify-center text-center' : 'text-left';
  const sizeStyle = size === 'large' ? 'text-2xl font-bold' : 'text-lg';

  return (
    <button
      type={type}
      aria-pressed={selected === undefined ? undefined : selected}
      onClick={handleClick}
      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 disabled:opacity-60 ${alignStyle} ${sizeStyle} ${VARIANTS[variant]} ${variant === 'option' ? selectedStyle : 'border-2'} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      <span className={`flex min-w-0 flex-col ${align === 'center' ? '' : 'flex-1'}`}>
        <span>{children}</span>
        {hint && <span className="text-base font-normal">{hint}</span>}
      </span>
      {selected === true && <Icon name="check" className="h-7 w-7 text-primary" />}
    </button>
  );
}

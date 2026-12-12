import { BigButton } from './BigButton';
import type { IconName } from './Icon';

export interface Choice<T> {
  value: T;
  label: string;
  hint?: string;
  icon?: IconName;
}

interface Props<T> {
  /** Accessible name of the group (usually the question). */
  label: string;
  options: Choice<T>[];
  selected?: T | null;
  onSelect: (value: T) => void;
  /** 'list' = vertical list (default, max 5 options); 'grid' = 2 columns for days/hours. */
  layout?: 'list' | 'grid';
}

/** Big discrete options: the only way to answer questions (no sliders, CLAUDE.md §4). */
export function ChoiceList<T extends string | number>({
  label,
  options,
  selected,
  onSelect,
  layout = 'list',
}: Props<T>) {
  const layoutClass = layout === 'grid' ? 'grid grid-cols-2 gap-4' : 'flex flex-col gap-4';
  return (
    <div role="group" aria-label={label} className={layoutClass}>
      {options.map((option) => (
        <BigButton
          key={String(option.value)}
          variant="option"
          icon={option.icon}
          hint={option.hint}
          selected={selected === option.value}
          onClick={() => onSelect(option.value)}
          align={layout === 'grid' ? 'center' : 'start'}
        >
          {option.label}
        </BigButton>
      ))}
    </div>
  );
}

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { markScreenChange, setTapGuardEnabled, shouldIgnoreTap } from '../../lib/tapGuard';
import { BigButton } from './BigButton';
import { ChoiceList } from './ChoiceList';
import { NumberPad } from './NumberPad';

describe('BigButton', () => {
  it('is a real button with a 3.5rem minimum height and full width', () => {
    render(<BigButton>Guardar</BigButton>);
    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button.className).toContain('min-h-14');
    expect(button.className).toContain('w-full');
  });

  it('exposes the selected state with aria-pressed', () => {
    render(<BigButton selected>Bien</BigButton>);
    expect(screen.getByRole('button', { name: 'Bien' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('ChoiceList', () => {
  const options = [
    { value: 1, label: 'Mal' },
    { value: 2, label: 'Regular' },
    { value: 3, label: 'Bien' },
  ];

  it('renders a labelled group of option buttons', () => {
    render(<ChoiceList label="Sueño" options={options} selected={2} onSelect={() => {}} />);
    expect(screen.getByRole('group', { name: 'Sueño' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Regular' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Mal' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('calls onSelect with the value', () => {
    const onSelect = vi.fn();
    render(<ChoiceList label="Sueño" options={options} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bien' }));
    expect(onSelect).toHaveBeenCalledWith(3);
  });
});

describe('NumberPad', () => {
  it('builds an amount in euros from the keys', () => {
    let value = '';
    const { rerender } = render(
      <NumberPad value={value} onChange={(v) => (value = v)} label="Importe" />,
    );
    for (const key of ['4', '5', 'Coma decimal', '5']) {
      fireEvent.click(screen.getByRole('button', { name: key }));
      rerender(<NumberPad value={value} onChange={(v) => (value = v)} label="Importe" />);
    }
    expect(value).toBe('45,5');
    expect(screen.getByLabelText('Importe')).toHaveTextContent('45,50');
  });
});

describe('tremor guard', () => {
  it('ignores taps right after a screen change and repeated taps', () => {
    setTapGuardEnabled(true);
    markScreenChange();
    const now = performance.now();
    expect(shouldIgnoreTap(-Infinity, now + 100)).toBe(true); // < 300 ms after screen change
    expect(shouldIgnoreTap(-Infinity, now + 400)).toBe(false);
    expect(shouldIgnoreTap(now + 400, now + 600)).toBe(true); // < 500 ms after last tap
    setTapGuardEnabled(false);
  });
});

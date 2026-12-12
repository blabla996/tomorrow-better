/**
 * Simple line icons (24×24). Icons are decorative (aria-hidden): every icon is always
 * shown next to a visible text label, so screen readers read the text.
 */

const ICONS = {
  home: { d: ['M3 11l9-8 9 8', 'M5 10v10h5v-6h4v6h5V10'] },
  sun: {
    d: [
      'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    ],
    c: [[12, 12, 4]],
  },
  calendar: { d: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4', 'M16 3v4'] },
  euro: { d: ['M17 7.5A6 6 0 1 0 17 16.5', 'M4 10.5h9', 'M4 13.5h9'] },
  // Settings: three adjustment bars with knobs (clearly different from the sun).
  settings: {
    d: ['M4 6h9M17 6h3', 'M4 12h3M11 12h9', 'M4 18h11M19 18h1'],
    c: [
      [15, 6, 2],
      [9, 12, 2],
      [17, 18, 2],
    ],
  },
  back: { d: ['M15 5l-7 7 7 7'] },
  forward: { d: ['M9 5l7 7-7 7'] },
  check: { d: ['M5 12.5l4.5 4.5L19 7'] },
  plus: { d: ['M12 5v14', 'M5 12h14'] },
  coin: { d: ['M14.5 9.5a3 3 0 1 0 0 5', 'M8.5 11h4', 'M8.5 13h4'], c: [[12, 12, 9]] },
  sprout: {
    d: ['M12 21v-9', 'M12 13c-4 0-7-3-7-7 4 0 7 3 7 7z', 'M12 10.5c0-4 3-7 7-7 0 4-3 7-7 7z'],
  },
  tree: { d: ['M12 21v-6', 'M12 3l6 8h-3l4 5H5l4-5H6z'] },
  seed: { d: ['M12 20c-4 0-6-3-6-6 0-4 6-10 6-10s6 6 6 10c0 3-2 6-6 6z'] },
  info: { d: ['M12 11v5', 'M12 8h.01'], c: [[12, 12, 9]] },
  arrowUp: { d: ['M12 19V5', 'M6 11l6-6 6 6'] },
  arrowDown: { d: ['M12 5v14', 'M6 13l6 6 6-6'] },
  gauge: {
    d: ['M5 18a9 9 0 1 1 14 0', 'M12 13l4-4', 'M6.5 6.5l1 1', 'M3 12h1.5', 'M19.5 12H21'],
    c: [[12, 13, 1.5]],
  },
  thermometer: { d: ['M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0z', 'M12 9v6'] },
  clock: { d: ['M12 7v5l3 2'], c: [[12, 12, 9]] },
  trash: { d: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'] },
  x: { d: ['M6 6l12 12', 'M18 6L6 18'] },
  download: { d: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'] },
  logout: { d: ['M14 4h5v16h-5', 'M10 8l-4 4 4 4', 'M6 12h10'] },
  lock: { d: ['M6 11h12v9H6z', 'M8 11V8a4 4 0 0 1 8 0v3'] },
  undo: { d: ['M9 14L4 9l5-5', 'M4 9h11a5 5 0 0 1 0 10h-3'] },
  pin: { d: ['M12 21s-7-6-7-12a7 7 0 0 1 14 0c0 6-7 12-7 12z'], c: [[12, 9, 2.5]] },
  text: { d: ['M4 18l5-12 5 12', 'M6 14h6', 'M15 18l3-7 3 7', 'M16 16h4'] },
  contrast: { d: ['M12 3a9 9 0 0 1 0 18z'], c: [[12, 12, 9]] },
  battery: { d: ['M3 8h15v8H3z', 'M21 11v2', 'M6 11h2v2H6z'] },
  copy: { d: ['M8 8h11v12H8z', 'M5 16V4h11'] },
  play: { d: ['M7 5l12 7-12 7z'] },
  file: { d: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M9 12h6M9 16h6'] },
  print: { d: ['M7 9V3h10v6', 'M5 9h14v8H5z', 'M8 14h8v7H8z'] },
  move: { d: ['M4 12h14', 'M14 7l5 5-5 5', 'M4 5v14'] },
  heart: { d: ['M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z'] },
  mic: {
    d: [
      'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z',
      'M5.5 11a6.5 6.5 0 0 0 13 0',
      'M12 17.5V21',
      'M9 21h6',
    ],
  },
  // Wristband: round face with strap above and below.
  watch: {
    d: ['M9 7.5L9.5 3h5l.5 4.5', 'M9 16.5l.5 4.5h5l.5-4.5', 'M12 10v2.5l1.5 1'],
    c: [[12, 12, 5]],
  },
} as const;

export type IconName = keyof typeof ICONS;

interface Props {
  name: IconName;
  className?: string;
}

export function Icon({ name, className = 'h-7 w-7' }: Props) {
  const icon = ICONS[name] as { d: readonly string[]; c?: readonly (readonly number[])[] };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      {icon.c?.map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}-${r}`} cx={cx} cy={cy} r={r} />
      ))}
      {icon.d.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

import type { JSX } from 'react';

/**
 * Small inline icon set for the dashboard chrome. Icons are decorative: every
 * place that uses one also shows a text label, so assistive technology never
 * depends on the drawing.
 */
export type DashIconName =
  | 'home'
  | 'document'
  | 'notice'
  | 'plan'
  | 'court'
  | 'privacy'
  | 'sparkle'
  | 'briefcase'
  | 'shield'
  | 'arrow'
  | 'mic'
  | 'speaker'
  | 'settings';

const PATHS: Record<DashIconName, JSX.Element> = {
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  home: (
    <>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M9.75 20v-5h4.5v5" />
    </>
  ),
  document: (
    <>
      <path d="M6 3.5h8l4 4V20.5H6z" />
      <path d="M14 3.5v4h4" />
      <path d="M9 12h6M9 16h6" />
    </>
  ),
  notice: (
    <>
      <path d="M5 4.5h14v15H5z" />
      <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5" />
    </>
  ),
  plan: (
    <>
      <path d="M5 4.5h14v15H5z" />
      <path d="m8 12 2.25 2.25L16 8.75" />
    </>
  ),
  court: (
    <>
      <path d="M12 3.5v17" />
      <path d="M6 20.5h12" />
      <path d="M4 7.5h16" />
      <path d="M4 7.5 1.75 13a2.5 2.5 0 0 0 4.5 0z" />
      <path d="M20 7.5 17.75 13a2.5 2.5 0 0 0 4.5 0z" />
    </>
  ),
  privacy: (
    <>
      <path d="M12 3.5 19 6v5.5c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6z" />
      <path d="m8.75 11.75 2.25 2.25 4.25-4.25" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7L4.5 10.9 10.1 9z" />
    </>
  ),
  briefcase: (
    <>
      <path d="M3.5 7.5h17v12h-17z" />
      <path d="M9 7.5V5.5h6v2" />
      <path d="M3.5 12.5h17" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 19 6v5.5c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6z" />
    </>
  ),
  mic: (
    <>
      <path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3z" />
      <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0" />
      <path d="M12 17v3.5M8.5 20.5h7" />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9.5h4l5-4v13l-5-4H4z" />
      <path d="M16 9a4 4 0 0 1 0 6" />
      <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  arrow: (
    <>
      <path d="M4.5 12h15" />
      <path d="m14 6.5 5.5 5.5-5.5 5.5" />
    </>
  ),
};

export default function DashIcon({
  name,
  size = 20,
  className,
}: {
  name: DashIconName;
  size?: number;
  className?: string;
}): JSX.Element {
  return (
    <svg
      className={['dash-icon', className].filter(Boolean).join(' ')}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

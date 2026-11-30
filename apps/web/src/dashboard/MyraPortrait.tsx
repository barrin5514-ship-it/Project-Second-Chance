import { useId } from 'react';

interface MyraPortraitProps {
  size?: number;
  /** Decorative copies (next to a visible "Myra" label) are hidden from assistive tech. */
  decorative?: boolean;
  className?: string;
}

/**
 * A warm, human-like illustration of Myra. It is a drawing, not a photo or a
 * live avatar, and every place it appears also says Myra is an AI.
 */
export default function MyraPortrait({ size = 96, decorative = false, className }: MyraPortraitProps): JSX.Element {
  // Unique per portrait: several portraits share a page, and duplicate ids
  // are invalid. React's ids contain colons, which url(#…) must not see.
  const gradientId = `myra-bg-${useId().replace(/:/g, '')}`;
  const a11y = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img', 'aria-label': 'Myra, an AI guide (illustration)' };
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={['myra-portrait', className].filter(Boolean).join(' ')}
      focusable="false"
      {...a11y}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6dccb" />
          <stop offset="1" stopColor="#d9ece4" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="60" fill={`url(#${gradientId})`} />
      {/* hair, back */}
      <path d="M30 62c0-24 13-38 30-38s30 14 30 38c0 14-4 26-8 32H38c-4-6-8-18-8-32z" fill="#3b2a25" />
      {/* shoulders */}
      <path d="M22 120c2-20 18-30 38-30s36 10 38 30z" fill="#2f7d63" />
      <path d="M50 90h20l-10 12z" fill="#f2c7a5" />
      {/* neck and face */}
      <rect x="52" y="74" width="16" height="18" rx="6" fill="#d9a17c" />
      <ellipse cx="60" cy="58" rx="20" ry="23" fill="#e8b48f" />
      {/* hair, front sweep */}
      <path d="M40 54c2-16 12-24 22-24 10 0 18 7 19 20-8-8-20-10-30-6-4 2-8 6-11 10z" fill="#3b2a25" />
      {/* eyes, brows, smile */}
      <ellipse cx="52" cy="60" rx="2.2" ry="2.6" fill="#2a1d19" />
      <ellipse cx="68" cy="60" rx="2.2" ry="2.6" fill="#2a1d19" />
      <path d="M48 54q4-3 8 0M64 54q4-3 8 0" stroke="#3b2a25" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M53 70q7 6 14 0" stroke="#9c4f3c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <ellipse cx="47" cy="67" rx="3.5" ry="2" fill="#e79a86" opacity="0.5" />
      <ellipse cx="73" cy="67" rx="3.5" ry="2" fill="#e79a86" opacity="0.5" />
    </svg>
  );
}

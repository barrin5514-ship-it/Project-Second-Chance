interface MyraPortraitProps {
  size?: number;
  /** Decorative copies (next to a visible "Myra" label) are hidden from assistive tech. */
  decorative?: boolean;
  /** Accessible name in the selected language; defaults to the English name. */
  label?: string;
  className?: string;
}

/**
 * The owner-selected Myra avatar. This is a still image of the real selected
 * Anam avatar, not the earlier illustration and not a live stream; the live
 * avatar remains separately labelled and consent-gated.
 */
export default function MyraPortrait({
  size = 96,
  decorative = false,
  label = 'Myra, an AI guide',
  className,
}: MyraPortraitProps): JSX.Element {
  const a11y = decorative ? { 'aria-hidden': true as const, alt: '' } : { role: 'img' as const, alt: label };
  return (
    <img
      src="/myra-avatar.png"
      width={size}
      height={size}
      className={['myra-portrait', className].filter(Boolean).join(' ')}
      {...a11y}
    />
  );
}

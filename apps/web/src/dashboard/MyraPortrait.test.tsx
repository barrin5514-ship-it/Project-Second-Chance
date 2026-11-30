import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MyraPortrait from './MyraPortrait';

describe('MyraPortrait', () => {
  it('keeps element ids unique when several portraits are on the page', () => {
    const { container } = render(
      <>
        <MyraPortrait />
        <MyraPortrait decorative />
      </>,
    );
    const ids = Array.from(container.querySelectorAll('[id]')).map((el) => el.id);
    expect(ids.length).toBe(2);
    expect(new Set(ids).size).toBe(ids.length);
    for (const svg of Array.from(container.querySelectorAll('svg'))) {
      const gradientId = svg.querySelector('linearGradient')!.id;
      expect(svg.querySelector('circle')!.getAttribute('fill')).toBe(`url(#${gradientId})`);
    }
  });
});

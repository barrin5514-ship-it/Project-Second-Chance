import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MyraPortrait from './MyraPortrait';

describe('MyraPortrait', () => {
  it('uses the owner-selected Myra avatar and exposes one accessible image', () => {
    const { container } = render(
      <>
        <MyraPortrait />
        <MyraPortrait decorative />
      </>,
    );
    const images = Array.from(container.querySelectorAll('img'));
    expect(images).toHaveLength(2);
    for (const image of images) {
      expect(image.getAttribute('src')).toBe('/myra-avatar.png');
    }
    expect(screen.getByRole('img', { name: /myra, an ai guide/i })).toBeInTheDocument();
    expect(images[1]).toHaveAttribute('aria-hidden', 'true');
    expect(images[1]).toHaveAttribute('alt', '');
  });
});

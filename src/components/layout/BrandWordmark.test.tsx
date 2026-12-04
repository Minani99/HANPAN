import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandWordmark } from './BrandWordmark';

describe('BrandWordmark', () => {
  it('글자는 "HANPAN." 그대로이고 마침표만 brand-dot 색이다', () => {
    const { container } = render(
      <p className="text-ink">
        <BrandWordmark />
      </p>,
    );
    const wordmark = container.querySelector('p');
    expect(wordmark).toHaveTextContent(/^HANPAN\.$/);
    const dot = wordmark?.querySelector('span');
    expect(dot).toHaveTextContent(/^\.$/);
    expect(dot).toHaveClass('text-brand-dot');
    expect(wordmark?.querySelectorAll('span')).toHaveLength(1);
  });
});

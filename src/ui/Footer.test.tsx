import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Footer } from './Footer';

describe('Footer', () => {
  it('should link to the bundled help and privacy pages', () => {
    render(<Footer version="1.0" />);
    expect(screen.getByRole('link', { name: /help/i })).toHaveAttribute('href', 'help.html');
    expect(screen.getByRole('link', { name: /privacy/i })).toHaveAttribute(
      'href',
      'privacy-policy.html',
    );
  });

  it('should open the pages in a new tab', () => {
    render(<Footer />);
    expect(screen.getByRole('link', { name: /help/i })).toHaveAttribute('target', '_blank');
  });

  it('should show the version', () => {
    render(<Footer version="2.3" />);
    expect(screen.getByText('v2.3')).toBeInTheDocument();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { WelcomeScreen } from './WelcomeScreen';

function setup(props: Partial<Parameters<typeof WelcomeScreen>[0]> = {}) {
  const onConnect = vi.fn();
  const onExploreDemo = vi.fn();
  render(
    <WelcomeScreen
      configured={() => true}
      busy={null}
      error={null}
      onConnect={onConnect}
      onExploreDemo={onExploreDemo}
      {...props}
    />,
  );
  return { onConnect, onExploreDemo };
}

describe('WelcomeScreen', () => {
  it('should offer both Google and Microsoft connect', () => {
    setup();
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /continue with microsoft/i })).toBeInTheDocument();
  });

  it('should fire onConnect with the chosen provider', () => {
    const { onConnect } = setup();
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(onConnect).toHaveBeenCalledWith('google');
  });

  it('should let the user explore sample data instead', () => {
    const { onExploreDemo } = setup();
    fireEvent.click(screen.getByRole('button', { name: /explore with sample data/i }));
    expect(onExploreDemo).toHaveBeenCalledTimes(1);
  });

  it('should disable connect when a provider is not configured', () => {
    setup({ configured: () => false });
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeDisabled();
  });

  it('should surface a connection error', () => {
    setup({ error: 'Authorization denied' });
    expect(screen.getByText(/authorization denied/i)).toBeInTheDocument();
  });

  it('should link to the privacy policy', () => {
    setup();
    expect(screen.getByRole('link', { name: /privacy policy/i })).toHaveAttribute(
      'href',
      'privacy-policy.html',
    );
  });

  it('should explain when email connect is not configured in the build', () => {
    setup({ configured: () => false });
    expect(screen.getByText(/explore sample data to look around/i)).toBeInTheDocument();
  });
});

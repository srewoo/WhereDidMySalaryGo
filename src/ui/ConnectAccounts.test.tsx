import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConnectAccounts } from './ConnectAccounts';
import type { EmailConnection } from '../storage/connections';

function setup(props: Partial<Parameters<typeof ConnectAccounts>[0]> = {}) {
  const onConnect = vi.fn();
  const onDisconnect = vi.fn();
  render(
    <ConnectAccounts
      connections={[]}
      configured={() => true}
      busy={null}
      error={null}
      onConnect={onConnect}
      onDisconnect={onDisconnect}
      {...props}
    />,
  );
  return { onConnect, onDisconnect };
}

describe('ConnectAccounts', () => {
  it('should offer Connect for each provider when none are linked', () => {
    setup();
    expect(screen.getAllByRole('button', { name: /connect/i })).toHaveLength(2);
  });

  it('should fire onConnect with the provider id', () => {
    const { onConnect } = setup();
    fireEvent.click(screen.getAllByRole('button', { name: /^connect$/i })[0]!);
    expect(onConnect).toHaveBeenCalledWith('google');
  });

  it('should disable Connect when the provider is not configured', () => {
    setup({ configured: () => false });
    for (const btn of screen.getAllByRole('button', { name: /connect/i })) {
      expect(btn).toBeDisabled();
    }
  });

  it('should show the linked email and a Disconnect action', () => {
    const conn: EmailConnection = {
      provider: 'google',
      email: 'me@gmail.com',
      connectedAt: '2026-06-08',
      scopes: [],
    };
    const { onDisconnect } = setup({ connections: [conn] });
    expect(screen.getByText('me@gmail.com')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /disconnect/i }));
    expect(onDisconnect).toHaveBeenCalledWith('google');
  });

  it('should surface an error message', () => {
    setup({ error: 'State mismatch — aborted' });
    expect(screen.getByText(/state mismatch/i)).toBeInTheDocument();
  });

  it('should show Connecting… for the busy provider', () => {
    setup({ busy: 'google' });
    expect(screen.getByText(/connecting/i)).toBeInTheDocument();
  });

  const conn: EmailConnection = {
    provider: 'google',
    email: 'me@gmail.com',
    connectedAt: '2026-06-08',
    scopes: [],
  };

  it('should offer Re-scan for a connected provider with a live token', () => {
    const onRescan = vi.fn();
    render(
      <ConnectAccounts
        connections={[conn]}
        configured={() => true}
        busy={null}
        error={null}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
        onRescan={onRescan}
        canRescan={() => true}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /re-scan/i }));
    expect(onRescan).toHaveBeenCalledWith('google');
  });

  it('should hide Re-scan when no live token is available', () => {
    render(
      <ConnectAccounts
        connections={[conn]}
        configured={() => true}
        busy={null}
        error={null}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
        onRescan={vi.fn()}
        canRescan={() => false}
      />,
    );
    expect(screen.queryByRole('button', { name: /re-scan/i })).not.toBeInTheDocument();
  });

  it('should show last-scanned time and a truncation warning', () => {
    setup({ lastScanned: '2026-06-08', truncated: true });
    expect(screen.getByText(/last scanned 2026-06-08/i)).toBeInTheDocument();
    expect(screen.getByText(/only the most recent emails were scanned/i)).toBeInTheDocument();
  });
});

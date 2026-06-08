import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CoachScreen, type ClientFactory } from './CoachScreen';
import type { LlmClient } from '../domain/llm/client';

function factory(client: Partial<LlmClient>): ClientFactory {
  const full: LlmClient = {
    complete: vi.fn().mockResolvedValue(''),
    verifyKey: vi.fn().mockResolvedValue({ ok: true }),
    ...client,
  };
  return () => full;
}

describe('CoachScreen', () => {
  it('should show the sample notice when no key is set', () => {
    render(<CoachScreen provider="anthropic" model="claude-haiku-4-5" apiKey="" />);
    expect(screen.getByText(/add your api key/i)).toBeInTheDocument();
  });

  it('should render live insights returned by the model', async () => {
    const clientFactory = factory({
      complete: vi.fn().mockResolvedValue('{"insights":["Cancel Audible to save ₹2,388/yr"]}'),
    });
    render(
      <CoachScreen
        provider="anthropic"
        model="claude-haiku-4-5"
        apiKey="sk-ant-api03-abcdef1234567890abcdef"
        clientFactory={clientFactory}
      />,
    );
    expect(await screen.findByText(/cancel audible/i)).toBeInTheDocument();
    expect(screen.getByText(/· live ·/i)).toBeInTheDocument();
  });

  it('should fall back to a sample on provider error', async () => {
    const clientFactory = factory({
      complete: vi.fn().mockRejectedValue(new Error('network')),
    });
    render(
      <CoachScreen
        provider="openai"
        model="gpt-5-mini"
        apiKey="sk-abcdef1234567890abcdef"
        clientFactory={clientFactory}
      />,
    );
    expect(await screen.findByText(/could not reach your provider/i)).toBeInTheDocument();
  });
});

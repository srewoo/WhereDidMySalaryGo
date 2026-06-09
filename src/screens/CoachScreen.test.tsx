import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CoachScreen, type ClientFactory } from './CoachScreen';
import type { LlmClient } from '../domain/llm/client';
import { LlmError } from '../domain/llm/transport';
import { DEMO_DATA } from '../data/appData';
import { DEMO_NOW } from '../data/mock';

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
    render(<CoachScreen data={DEMO_DATA} now={DEMO_NOW} provider="anthropic" model="claude-haiku-4-5" apiKey="" />);
    expect(screen.getByText(/turn on live AI insights/i)).toBeInTheDocument();
  });

  it('should render live insights returned by the model', async () => {
    const clientFactory = factory({
      complete: vi.fn().mockResolvedValue('{"insights":["Cancel Audible to save ₹2,388/yr"]}'),
    });
    render(
      <CoachScreen data={DEMO_DATA} now={DEMO_NOW}
        provider="anthropic"
        model="claude-haiku-4-5"
        apiKey="sk-ant-api03-abcdef1234567890abcdef"
        clientFactory={clientFactory}
      />,
    );
    expect(await screen.findByText(/cancel audible/i)).toBeInTheDocument();
    expect(screen.getByText(/· live ·/i)).toBeInTheDocument();
  });

  it('should fall back to a sample on a network error', async () => {
    const clientFactory = factory({
      complete: vi.fn().mockRejectedValue(new LlmError('Network error', 'network')),
    });
    render(
      <CoachScreen data={DEMO_DATA} now={DEMO_NOW}
        provider="openai"
        model="gpt-5-mini"
        apiKey="sk-abcdef1234567890abcdef"
        clientFactory={clientFactory}
      />,
    );
    expect(await screen.findByText(/could not reach your provider/i)).toBeInTheDocument();
  });

  it('should show a key-specific message when the provider rejects the key', async () => {
    const clientFactory = factory({
      complete: vi.fn().mockRejectedValue(new LlmError('401', 'auth', 401)),
    });
    render(
      <CoachScreen data={DEMO_DATA} now={DEMO_NOW}
        provider="openai"
        model="gpt-5-mini"
        apiKey="sk-abcdef1234567890abcdef"
        clientFactory={clientFactory}
      />,
    );
    expect(await screen.findByText(/api key was rejected/i)).toBeInTheDocument();
  });

  it('should answer when a suggestion chip is clicked', async () => {
    const complete = vi
      .fn()
      .mockResolvedValueOnce('{"insights":["mount insight"]}') // initial insights
      .mockResolvedValue('Trim Audible to save ₹2,388/yr'); // the answer
    render(
      <CoachScreen data={DEMO_DATA} now={DEMO_NOW}
        provider="openai"
        model="gpt-5-mini"
        apiKey="sk-abcdef1234567890abcdef"
        clientFactory={factory({ complete })}
      />,
    );
    await screen.findByText('mount insight');
    fireEvent.click(screen.getByRole('button', { name: /where can i cut/i }));
    expect(await screen.findByText(/trim audible/i)).toBeInTheDocument();
  });

  it('should answer a typed question and echo it as a user bubble', async () => {
    const complete = vi
      .fn()
      .mockResolvedValueOnce('{"insights":["mount insight"]}')
      .mockResolvedValue('Your subscriptions cost about ₹3,795/mo.');
    render(
      <CoachScreen data={DEMO_DATA} now={DEMO_NOW}
        provider="openai"
        model="gpt-5-mini"
        apiKey="sk-abcdef1234567890abcdef"
        clientFactory={factory({ complete })}
      />,
    );
    await screen.findByText('mount insight');
    fireEvent.change(screen.getByLabelText(/ask the money coach/i), {
      target: { value: 'How much do my subs cost?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send question/i }));
    expect(await screen.findByText(/subscriptions cost about/i)).toBeInTheDocument();
    expect(screen.getByText('How much do my subs cost?')).toBeInTheDocument();
  });

  it('should disable asking when no API key is set', () => {
    render(<CoachScreen data={DEMO_DATA} now={DEMO_NOW} provider="openai" model="gpt-5-mini" apiKey="" />);
    expect(screen.getByLabelText(/ask the money coach/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: /where can i cut/i })).toBeDisabled();
  });
});

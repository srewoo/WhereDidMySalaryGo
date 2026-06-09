import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SettingsScreen, type ClientFactory } from './SettingsScreen';
import { DEFAULT_SETTINGS, type Settings } from '../storage/settings';
import type { KeyVerification, LlmClient } from '../domain/llm/client';

function renderScreen(overrides: Partial<Settings> = {}, clientFactory?: ClientFactory) {
  const onSave = vi.fn();
  render(
    <SettingsScreen
      settings={{ ...DEFAULT_SETTINGS, ...overrides }}
      onSave={onSave}
      {...(clientFactory ? { clientFactory } : {})}
    />,
  );
  return { onSave };
}

function stubFactory(verification: KeyVerification): ClientFactory {
  const client: LlmClient = {
    complete: vi.fn().mockResolvedValue(''),
    verifyKey: vi.fn().mockResolvedValue(verification),
  };
  return () => client;
}

const VALID_ANTHROPIC = 'sk-ant-api03-abcdef1234567890abcdef';

describe('SettingsScreen — BYO key', () => {
  it('should show all three providers', () => {
    renderScreen();
    expect(screen.getByRole('button', { name: /openai/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /google/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /anthropic/i })).toBeInTheDocument();
  });

  it('should reject an invalid key and keep Save disabled', () => {
    const { onSave } = renderScreen();
    const input = screen.getByLabelText('API key');
    fireEvent.change(input, { target: { value: 'not-a-key' } });
    expect(screen.getByText(/doesn't look like an? anthropic key/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save & re-scan/i }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('should accept a valid key and save the draft', () => {
    const { onSave } = renderScreen();
    const input = screen.getByLabelText('API key');
    fireEvent.change(input, { target: { value: 'sk-ant-api03-abcdef1234567890abcdef' } });
    expect(screen.getByText('✓ Valid')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save & re-scan/i }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]![0]).toMatchObject({
      apiKey: 'sk-ant-api03-abcdef1234567890abcdef',
      aiProvider: 'anthropic',
    });
  });
});

describe('SettingsScreen — model selection', () => {
  it('should not show a Plan toggle (billing not enabled)', () => {
    renderScreen();
    expect(screen.queryByRole('button', { name: /^premium$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Plan$/)).not.toBeInTheDocument();
  });

  it('should let any model be selected (no lock)', () => {
    renderScreen();
    const opus = screen.getByRole('button', { name: /claude opus 4\.8/i });
    expect(opus).not.toBeDisabled();
  });

  it('should reset the model to the new provider\'s first model on provider change', () => {
    const { onSave } = renderScreen({ aiProvider: 'anthropic', aiModel: 'claude-haiku-4-5' });
    fireEvent.click(screen.getByRole('button', { name: /openai/i }));
    fireEvent.change(screen.getByLabelText('API key'), {
      target: { value: 'sk-proj-abcdef1234567890abcdef' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save & re-scan/i }));
    // OpenAI's first model is gpt-5.1
    expect(onSave.mock.calls[0]![0]).toMatchObject({ aiProvider: 'openai', aiModel: 'gpt-5.1' });
  });
});

describe('SettingsScreen — live key verification', () => {
  it('should show success when the provider accepts the key', async () => {
    renderScreen({ apiKey: VALID_ANTHROPIC }, stubFactory({ ok: true }));
    fireEvent.click(screen.getByRole('button', { name: /verify key/i }));
    expect(await screen.findByText(/key works/i)).toBeInTheDocument();
  });

  it('should surface the provider reason on failure', async () => {
    renderScreen(
      { apiKey: VALID_ANTHROPIC },
      stubFactory({ ok: false, reason: 'Key rejected by provider' }),
    );
    fireEvent.click(screen.getByRole('button', { name: /verify key/i }));
    expect(await screen.findByText(/key rejected by provider/i)).toBeInTheDocument();
  });

  it('should disable Verify until the key shape is valid', () => {
    renderScreen({ apiKey: '' });
    expect(screen.getByRole('button', { name: /verify key/i })).toBeDisabled();
  });
});

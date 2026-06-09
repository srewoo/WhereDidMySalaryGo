import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ScanningScreen } from './ScanningScreen';

describe('ScanningScreen', () => {
  it('should render the setup header with the connected account', () => {
    render(<ScanningScreen account="sharaj@gmail.com" days={90} />);
    expect(screen.getByText(/setting things up/i)).toBeInTheDocument();
    expect(screen.getByText(/connected · sharaj@gmail.com/i)).toBeInTheDocument();
  });

  it('should show the scan-window pill and a progress percentage', () => {
    render(<ScanningScreen days={90} />);
    expect(screen.getByText(/last 90 days/i)).toBeInTheDocument();
    expect(screen.getByText('%')).toBeInTheDocument();
  });

  it('should list the pipeline steps', () => {
    render(<ScanningScreen days={90} />);
    expect(screen.getByText(/finding receipts & invoices/i)).toBeInTheDocument();
    expect(screen.getByText(/building your dashboard/i)).toBeInTheDocument();
  });

  it('should show the model pill when AI is configured, else on-device', () => {
    const { rerender } = render(<ScanningScreen days={90} modelLabel="GPT-5 mini" />);
    expect(screen.getByText(/gpt-5 mini/i)).toBeInTheDocument();
    rerender(<ScanningScreen days={90} />);
    expect(screen.getByText(/on-device/i)).toBeInTheDocument();
  });
});

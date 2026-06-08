import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DashboardScreen } from './DashboardScreen';
import { SubscriptionsScreen } from './SubscriptionsScreen';
import { LeaksScreen } from './LeaksScreen';
import { CoachScreen } from './CoachScreen';
import { DEMO_DATA, EMPTY_DATA } from '../data/appData';
import { DEMO_NOW } from '../data/mock';

describe('empty states (fresh install — no scanned data)', () => {
  it('Dashboard should show an empty state, not fabricated figures', () => {
    render(<DashboardScreen data={EMPTY_DATA} now={DEMO_NOW} />);
    expect(screen.getByText(/no spending yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/saved this month/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/₹28,000/)).not.toBeInTheDocument();
  });

  it('Subscriptions should show an empty state', () => {
    render(<SubscriptionsScreen subscriptions={EMPTY_DATA.subscriptions} now={DEMO_NOW} />);
    expect(screen.getByText(/no subscriptions found/i)).toBeInTheDocument();
  });

  it('Leaks should show an empty state', () => {
    render(<LeaksScreen subscriptions={EMPTY_DATA.subscriptions} now={DEMO_NOW} />);
    expect(screen.getByText(/no leaks to chase yet/i)).toBeInTheDocument();
  });

  it('Coach should show an empty state when there is no data', () => {
    render(<CoachScreen provider="anthropic" model="claude-haiku-4-5" apiKey="" hasData={false} />);
    expect(screen.getByText(/coach is warming up/i)).toBeInTheDocument();
  });

  it('Coach empty state should offer a CTA into Settings', () => {
    const onOpenSettings = vi.fn();
    render(
      <CoachScreen
        provider="anthropic"
        model="claude-haiku-4-5"
        apiKey=""
        hasData={false}
        onOpenSettings={onOpenSettings}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('pre-scan empty states should show a scanning affordance', () => {
    render(<DashboardScreen data={EMPTY_DATA} now={DEMO_NOW} />);
    expect(screen.getByText(/scanning the last 366 days/i)).toBeInTheDocument();
  });
});

describe('populated states (demo data)', () => {
  it('Dashboard should render the savings hero', () => {
    render(<DashboardScreen data={DEMO_DATA} now={DEMO_NOW} />);
    expect(screen.getByText(/saved this month/i)).toBeInTheDocument();
    expect(screen.getByText(/money leak score/i)).toBeInTheDocument();
  });

  it('Subscriptions should list detected subscriptions', () => {
    render(<SubscriptionsScreen subscriptions={DEMO_DATA.subscriptions} now={DEMO_NOW} />);
    expect(screen.getByText('Netflix')).toBeInTheDocument();
    expect(screen.getByText(/annual subscription cost/i)).toBeInTheDocument();
  });

  it('Leaks should surface detected leaks', () => {
    render(<LeaksScreen subscriptions={DEMO_DATA.subscriptions} now={DEMO_NOW} />);
    expect(screen.getByText(/potential annual savings/i)).toBeInTheDocument();
  });
});

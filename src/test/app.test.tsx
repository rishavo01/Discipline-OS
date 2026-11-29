import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '@/App';
import { db, resetAllData } from '@/db/database';

afterEach(async () => {
  cleanup();
  await resetAllData(db);
});

describe('Discipline OS full end-to-end integration tests', () => {
  it('supports task lifecycle, CRM lead outreach, persisted focus timer across reload, and theme switching', async () => {
    const { unmount } = render(<App />);

    // 1. Today dashboard renders with 0 initial score (no fake data)
    await waitFor(
      () => {
        expect(screen.getByText('Daily Discipline Score')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');

    // 2. Add a daily task and complete it
    fireEvent.click(screen.getByRole('button', { name: /add task/i }));
    const taskInput = await screen.findByLabelText(/task title/i);
    fireEvent.change(taskInput, { target: { value: 'Call 3 Baneshwor pharmacies' } });
    fireEvent.click(screen.getByRole('button', { name: /^add task$/i }));

    await waitFor(() => {
      expect(screen.getByText('Call 3 Baneshwor pharmacies')).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /mark "Call 3 Baneshwor pharmacies" complete/i })
    );
    await waitFor(() => {
      expect(screen.getByText('1')).toBeInTheDocument();
    });

    // 3. Navigate to Activity -> Sales CRM, add pharmacy lead in NPR and log outreach
    fireEvent.click(screen.getAllByRole('button', { name: 'Activity' })[0]);
    await waitFor(
      () => {
        expect(screen.getByText('Activity & Modules')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Sales' }));
    await waitFor(() => {
      expect(screen.getByText('MeroPharma Pharmacy Pipeline')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /add pharmacy lead/i }));
    const pharmacyInput = await screen.findByLabelText(/pharmacy name/i);
    fireEvent.change(pharmacyInput, { target: { value: 'Himalayan Medico' } });
    fireEvent.change(screen.getByLabelText(/estimated deal value/i), {
      target: { value: '25000' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^add lead$/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Himalayan Medico').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('NPR 25,000').length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /log contact/i }));

    // 4. Verify Coding default project MeroPharma
    fireEvent.click(screen.getByRole('tab', { name: 'Coding' }));
    await waitFor(() => {
      expect(screen.getByText('MeroPharma')).toBeInTheDocument();
    });

    // 5. Verify Digital Discipline honest Screen Time guide & Urge Resistance counter
    fireEvent.click(screen.getByRole('tab', { name: 'Discipline' }));
    await waitFor(() => {
      expect(
        screen.getByText(/How to Enforce Limits with Apple Screen Time/i)
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /I Resisted an Urge/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /I Resisted an Urge \(1\)/i })).toBeInTheDocument();
    });

    // 6. Start Focus timer and simulate app reload (unmount + remount)
    fireEvent.click(screen.getAllByRole('button', { name: 'Focus' })[0]);
    await waitFor(
      () => {
        expect(screen.getByText('Focus Mode')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    fireEvent.click(screen.getByRole('button', { name: /start focus/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument();
    });

    // Simulate full page reload by unmounting and remounting App
    unmount();
    render(<App />);

    // Verify task + score persisted across reload
    await waitFor(
      () => {
        expect(screen.getByText('Call 3 Baneshwor pharmacies')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    const scoreAfterReload = Number(
      screen.getByRole('progressbar').getAttribute('aria-valuenow')
    );
    expect(scoreAfterReload).toBeGreaterThan(0);

    // Verify Focus timer remained running after reload
    fireEvent.click(screen.getAllByRole('button', { name: 'Focus' })[0]);
    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // 7. Navigate to Insights and Profile (verify Light/Dark switch + Asia/Kathmandu + NPR)
    fireEvent.click(screen.getAllByRole('button', { name: 'Insights' })[0]);
    await waitFor(
      () => {
        expect(screen.getByText('Insights & Analytics')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Profile' })[0]);
    await waitFor(
      () => {
        expect(screen.getByText('Profile & Settings')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
    expect(screen.getByText('Asia/Kathmandu')).toBeInTheDocument();
    expect(screen.getByText('NPR')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('light')).toBe(true);
    });
  });
});

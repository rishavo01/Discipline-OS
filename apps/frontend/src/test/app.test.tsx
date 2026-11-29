import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '@/App';
import { db, resetAllData } from '@/db/database';

afterEach(async () => {
  cleanup();
  await resetAllData(db);
});

describe('Discipline OS redesigned end-to-end tests', () => {
  it(
    'renders bento Home, filters habits, logs via Quick Log sheet, persists Focus timer across reload, and switches pastel Light mode',
    async () => {
    const { unmount } = render(<App />);

    // 1. Home dashboard with Hero ring & 6 expressive 3D HabitCards
    await waitFor(
      () => {
        expect(screen.getByText('Daily Discipline Score')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
    expect(screen.getByText('Body')).toBeInTheDocument();
    expect(screen.getByText('English')).toBeInTheDocument();
    expect(screen.getByText('Coding')).toBeInTheDocument();
    expect(screen.getByText('Sales')).toBeInTheDocument();
    expect(screen.getByText('Discipline')).toBeInTheDocument();
    expect(screen.getByText('Sleep')).toBeInTheDocument();

    // Verify Habit Filter pills filter real habit data (In Progress starts empty)
    fireEvent.click(screen.getByRole('tab', { name: /in progress/i }));
    await waitFor(() => {
      expect(screen.getByText(/nothing partially started yet/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('tab', { name: /^all/i }));

    // 2. Add a daily priority task & complete it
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

    // 3. Open Sales pillar directly from Home HabitCard, add NPR lead & log contact
    fireEvent.click(screen.getByRole('button', { name: 'Open Sales' }));
    await waitFor(
      () => {
        expect(screen.getByText('MeroPharma Pharmacy Pipeline')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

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

    // 4. Verify Coding MeroPharma default project
    fireEvent.click(screen.getByRole('tab', { name: 'Coding' }));
    await waitFor(() => {
      expect(screen.getByText('MeroPharma')).toBeInTheDocument();
    });

    // 5. Open Calendar screen
    fireEvent.click(screen.getAllByRole('button', { name: 'Calendar' })[0]);
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: 'Calendar' })).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // 6. Launch Focus Timer, start it, and verify persistence across full reload (unmount + remount)
    fireEvent.click(screen.getByRole('button', { name: /focus timer/i }));
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: 'Focus Mode' })).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    fireEvent.click(screen.getByRole('button', { name: /start focus/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^pause$/i })).toBeInTheDocument();
    });

    unmount();
    render(<App />);

    await waitFor(
      () => {
        expect(screen.getByText('Call 3 Baneshwor pharmacies')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Verify Focus timer stayed running across reload
    const focusButtons = screen.getAllByRole('button', { name: /focus/i });
    fireEvent.click(focusButtons[0]);
    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: /^pause$/i })).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // 7. Open Add Habit lime center button sheet
    fireEvent.click(screen.getAllByRole('button', { name: 'Add Habit' })[0]);
    await waitFor(() => {
      expect(screen.getByText('Quick Log & Add Habit')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /close sheet/i }));

    // 8. Visit Insights & Profile + toggle Light pastel mode
    fireEvent.click(screen.getAllByRole('button', { name: 'Insights' })[0]);
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: /Insights & Analytics/i })).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Profile' })[0]);
    await waitFor(
      () => {
        expect(screen.getByText('Asia/Kathmandu')).toBeInTheDocument();
        expect(screen.getByText('NPR')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('light')).toBe(true);
    });
    },
    15_000
  );
});

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ReservationForm from '../components/ReservationForm.jsx';

describe('ReservationForm', () => {
  const items = [
    { id: 'item1', name: 'Tripod', condition: 'Good' },
    { id: 'item2', name: 'Broken Cable', condition: 'Needs repair' },
  ];

  it('displays server per-field validation errors and marks invalid inputs', () => {
    render(
      <ReservationForm
        items={items}
        onSubmit={vi.fn()}
        serverErrors={{
          itemId: 'Choose an item.',
          startDate: 'Start date cannot be in the past.',
          endDate: 'End date must be on or after the start date.',
          purpose: 'Describe the purpose in 5 to 200 characters.',
        }}
        message={{ ok: false, text: 'Please fix the highlighted fields.' }}
      />
    );

    expect(screen.getByText('Choose an item.')).toBeInTheDocument();
    expect(screen.getByText('Start date cannot be in the past.')).toBeInTheDocument();
    expect(screen.getByText('End date must be on or after the start date.')).toBeInTheDocument();
    expect(screen.getByText('Describe the purpose in 5 to 200 characters.')).toBeInTheDocument();

    expect(screen.getByLabelText('Item')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Purpose')).toHaveAttribute('aria-invalid', 'true');
  });

  it('excludes items that need repair from the item dropdown', () => {
    render(<ReservationForm items={items} onSubmit={vi.fn()} />);

    expect(screen.getByRole('option', { name: 'Tripod' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Broken Cable' })).not.toBeInTheDocument();
  });
});

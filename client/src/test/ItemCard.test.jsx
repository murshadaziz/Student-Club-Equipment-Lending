import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ItemCard from '../components/ItemCard.jsx';

describe('ItemCard', () => {
  it('renders item details, computed status badge, and action callbacks', async () => {
    const user = userEvent.setup();
    const onReserve = vi.fn();
    const onReport = vi.fn();
    const item = {
      id: '1',
      name: 'Canon DSLR camera',
      category: 'Media',
      condition: 'Good',
      status: 'Available',
    };

    render(<ItemCard item={item} onReserve={onReserve} onReport={onReport} />);

    expect(screen.getByText('Canon DSLR camera')).toBeInTheDocument();
    expect(screen.getByText('Media')).toBeInTheDocument();
    expect(screen.getByText('Condition: Good')).toBeInTheDocument();
    expect(screen.getByText('Available')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /reserve canon dslr camera/i }));
    expect(onReserve).toHaveBeenCalledWith(item);

    await user.click(screen.getByRole('button', { name: /report a problem with canon dslr camera/i }));
    expect(onReport).toHaveBeenCalledWith(item);
  });

  it('hides Reserve button when item needs repair', () => {
    const item = {
      id: '2',
      name: '20m extension cable',
      category: 'Power',
      condition: 'Needs repair',
      status: 'Under repair',
    };

    render(<ItemCard item={item} onReserve={vi.fn()} onReport={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /reserve/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /report a problem/i })).toBeInTheDocument();
  });
});

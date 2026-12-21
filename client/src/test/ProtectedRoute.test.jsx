import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ProtectedRoute from '../components/ProtectedRoute.jsx';
import * as AuthContext from '../context/AuthContext.jsx';

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to /login', () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: null,
      loading: false,
    });

    render(
      <MemoryRouter initialEntries={['/reservations']}>
        <Routes>
          <Route
            path="/reservations"
            element={
              <ProtectedRoute>
                <div>Private reservations</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Private reservations')).not.toBeInTheDocument();
  });

  it('redirects non-manager users away from manager-only routes', () => {
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: { id: 'u1', name: 'Member', role: 'member' },
      loading: false,
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute role="manager">
                <div>Manager Dashboard</div>
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<div>Inventory home</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Inventory home')).toBeInTheDocument();
    expect(screen.queryByText('Manager Dashboard')).not.toBeInTheDocument();
  });
});

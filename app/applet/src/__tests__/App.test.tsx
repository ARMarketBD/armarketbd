// @vitest-environment jsdom
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from '@/src/App';
import { AuthProvider } from '@/src/context/AuthContext';

describe('App Component Frontend Tests', () => {
  it('renders application navigation or landing page without crashing', () => {
    render(
      <AuthProvider>
        <App />
      </AuthProvider>
    );
    const brandElements = screen.getAllByText(/SOBAI|Global|Marketplace|Shop/i);
    expect(brandElements.length).toBeGreaterThan(0);
  });
});

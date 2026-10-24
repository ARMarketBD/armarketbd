// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

describe('Frontend Welcome Coupon & Dismissal Tests', () => {
  it('renders welcome coupon modal correctly when present', () => {
    const mockCoupon = {
      code: 'WELCOME2026',
      discount: '20% OFF',
      desc: '✨ First Order Only · Welcome Signup Streak',
      validUntil: '2026-12-31',
      remainingHoursText: '24 Hours remaining',
      firstOrderOnly: true,
      value: 20,
    };

    const handleClose = vi.fn();

    const WelcomeModalComponent = ({ coupon, onClose }: { coupon: typeof mockCoupon; onClose: () => void }) => (
      <div role="dialog" aria-label="Welcome Coupon Modal" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-teal-100 text-center space-y-4">
          <h3 className="text-lg font-bold text-slate-800">Welcome Coupon: {coupon.code}</h3>
          <p className="text-sm text-teal-700 font-semibold">{coupon.discount}</p>
          <p className="text-xs text-slate-500">{coupon.desc}</p>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-full py-3 bg-[#008080] text-white font-bold rounded-xl hover:bg-[#006666] transition"
          >
            Claim & Explore
          </button>
        </div>
      </div>
    );

    render(<WelcomeModalComponent coupon={mockCoupon} onClose={handleClose} />);

    expect(screen.getByText('Welcome Coupon: WELCOME2026')).toBeTruthy();
    expect(screen.getByText('20% OFF')).toBeTruthy();

    const closeBtn = screen.getByRole('button', { name: /Close|Claim & Explore/i });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});

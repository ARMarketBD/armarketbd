// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CustomerGroupsView } from '../../src/components/customer/CustomerGroupsView';
import { openMenu } from './openMenu';

const { secureFetch } = vi.hoisted(() => ({ secureFetch: vi.fn() }));
vi.mock('../../src/services/authApi', async (original) => ({ ...(await original<object>()), secureFetch }));

describe('group report', () => {
  afterEach(() => {
    cleanup();
    secureFetch.mockReset();
  });

  const openAndSend = async () => {
    const onShowToast = vi.fn();
    const props: any = {
      joinedGroups: [{ id: 'g1', name: 'Dhaka Traders', members: 3 }],
      posts: [],
      userId: 'u1',
      userName: 'Buyer',
      onShowToast,
      onGroupsUpdate: vi.fn(),
      onPostsUpdate: vi.fn(),
    };
    render(<CustomerGroupsView {...props} />);
    fireEvent.click(screen.getAllByText('Dhaka Traders')[0]);
    openMenu(await screen.findByRole('button', { name: 'Group Options' }));
    fireEvent.click(await screen.findByText('Report Group'));
    fireEvent.change(await screen.findByPlaceholderText(/additional details/i), { target: { value: 'Fake deals' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Report' }));
    return onShowToast;
  };

  it('sends the report to support', async () => {
    secureFetch.mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
    const onShowToast = await openAndSend();
    await waitFor(() => expect(onShowToast).toHaveBeenCalledWith(expect.stringContaining('Report sent')));
    const [url, options] = secureFetch.mock.calls.find(([path]) => path === '/api/user/support-tickets')!;
    expect(url).toBe('/api/user/support-tickets');
    expect(JSON.parse(options.body)).toMatchObject({
      title: 'Group report: Dhaka Traders',
      message: expect.stringContaining('Fake deals'),
    });
  });

  it('says so when the report was not sent', async () => {
    secureFetch.mockResolvedValue({ ok: false, json: async () => ({ success: false, error: 'Please try later.' }) });
    const onShowToast = await openAndSend();
    await waitFor(() => expect(onShowToast).toHaveBeenCalledWith('Please try later.'));
    expect(screen.getByRole('button', { name: 'Submit Report' })).toBeTruthy();
  });
});

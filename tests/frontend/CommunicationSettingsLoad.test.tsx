// @vitest-environment jsdom
import React, { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getCommunicationSettings: vi.fn() }));
vi.mock('@/src/services/adminApi', async (original) => {
  const actual = await original<any>();
  return { ...actual, adminApi: { ...actual.adminApi, ...api } };
});
vi.mock('@/src/context/AuthContext', () => {
  const user = { id: 'a', role: 'admin', admin_type: 'super_admin', permissions: ['all'] };
  return { useAuth: () => ({ user }) };
});

import { CommunicationSettingsView } from '../../src/components/admin/views/CommunicationSettingsView';

it('keeps the chosen SMS provider when settings are loaded twice and one answer is late', async () => {
  const answers: Array<(value: unknown) => void> = [];
  api.getCommunicationSettings.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  const saved = { success: true, settings: { sms_provider: 'ssl_wireless' } };

  // Strict mode runs the first load twice, as the development server does.
  render(<StrictMode><CommunicationSettingsView onShowToast={vi.fn()} /></StrictMode>);
  expect(answers).toHaveLength(2);

  await act(async () => answers[1](saved));
  fireEvent.change(await screen.findByLabelText('SMS Provider'), { target: { value: 'mimsms' } });
  await act(async () => answers[0](saved));
  expect((screen.getByLabelText('SMS Provider') as HTMLSelectElement).value).toBe('mimsms');
});

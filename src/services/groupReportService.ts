import { secureFetch } from './authApi';

/** Reports a group to staff. It opens a support ticket, so the reporter can follow the answer. */
export async function reportGroup(report: { id?: string; name: string; reason: string; details?: string }): Promise<void> {
  const res = await secureFetch('/api/user/support-tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: `Group report: ${report.name}`,
      category: 'Group Report',
      message: [
        `Group: ${report.name}${report.id ? ` (${report.id})` : ''}`,
        `Reason: ${report.reason}`,
        report.details?.trim() && `Details: ${report.details.trim()}`,
      ]
        .filter(Boolean)
        .join('\n'),
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || 'The report could not be sent. Please try again.');
}

import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import AdminPage from './AdminPage';

afterEach(() => { vi.unstubAllGlobals(); });

it('reports a failed admin request, retries, and searches drafts on the server', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ items: [], total: 0 }))
    .mockResolvedValueOnce(Response.json({
      items: [{ _id: 'draft1', title: 'Test Post1', status: 'draft', postType: 'travel' }], total: 1
    }));
  vi.stubGlobal('fetch', request);
  render(<MemoryRouter><AdminPage userToken="test" onDelete={vi.fn()} onStatusChange={vi.fn()} /></MemoryRouter>);
  fireEvent.click(await screen.findByText('আবার চেষ্টা করুন'));
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'test' } });
  expect(await screen.findByText('Test Post1')).toBeTruthy();
  const [url, options] = request.mock.calls[2];
  expect(url).toContain('admin=true');
  expect(url).toContain('search=test');
  expect(options.headers.Authorization).toBe('Bearer test');
  expect(options.cache).toBe('no-store');
});

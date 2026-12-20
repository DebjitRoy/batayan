import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import AdminPage from './AdminPage';

afterEach(() => { vi.unstubAllGlobals(); });

it('reports a failed admin request, retries, and searches drafts on the server', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ items: [], total: 0 }))
    .mockResolvedValueOnce(Response.json({
      items: [{ _id: 'draft1', title: 'Test Post1', status: 'draft', postType: 'travel' }], total: 1
    }))
    .mockResolvedValue(Response.json({ items: [], total: 0 }));
  vi.stubGlobal('fetch', request);
  render(<MemoryRouter><AdminPage onShare={vi.fn()} userToken="test" onDelete={vi.fn()} onStatusChange={vi.fn()} /></MemoryRouter>);
  fireEvent.click(await screen.findByText('আবার চেষ্টা করুন'));
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'test' } });
  expect(await screen.findByText('Test Post1')).toBeTruthy();
  const [url, options] = request.mock.calls[2];
  expect(url).toContain('admin=true');
  expect(url).toContain('search=test');
  expect(options.headers.Authorization).toBe('Bearer test');
  expect(options.cache).toBe('no-store');

  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Post type' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Travel' }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(4));
  expect(request.mock.calls[3][0]).toContain('postType=travel');
  expect(request.mock.calls[3][0]).toContain('search=test');

  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Status' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Draft' }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(5));
  expect(request.mock.calls[4][0]).toContain('postType=travel');
  expect(request.mock.calls[4][0]).toContain('status=draft');
});

it('opens the editor from the row and reserves deletion for the delete button', async () => {
  function CurrentUrl() {
    const { pathname, search } = useLocation();
    return <output>{pathname}{search}</output>;
  }
  const onDelete = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    items: [{ _id: 'post1', title: 'Selected post', status: 'draft', postType: 'travel' }], total: 1
  })));
  render(<MemoryRouter><CurrentUrl /><AdminPage onShare={vi.fn()} userToken="test" onDelete={onDelete} onStatusChange={vi.fn()} /></MemoryRouter>);
  const title = await screen.findByText('Selected post');
  fireEvent.click(screen.getByLabelText('delete'));
  expect(screen.getByRole('status', { hidden: true })).toHaveTextContent(/^\/$/);
  expect(screen.getByRole('dialog')).toHaveTextContent('Selected post');
  fireEvent.click(screen.getByText('বাতিল'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(title);
  expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('/create?edit=post1');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByLabelText('delete'));
  expect(onDelete).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('মুছুন'));
  expect(onDelete).toHaveBeenCalledExactlyOnceWith('post1');
});

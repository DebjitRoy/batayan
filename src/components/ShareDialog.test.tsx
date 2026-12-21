import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { posts } from '../data/posts';
import ShareDialog from './ShareDialog';
import ContactsPage from '../pages/ContactsPage';
import App from '../App';
import AdminPage from '../pages/AdminPage';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

const items = Array.from({ length: 21 }, (_, i) => ({
  id: String(i), name: 'Reader ' + i, phone: '+120255501' + String(i).padStart(2, '0')
}));
const post = { ...posts[0], type: 'travel', status: 'published' };
function share() {
  return render(<MemoryRouter><ShareDialog token="test" post={post} authorName="Author" close={vi.fn()} /></MemoryRouter>);
}

it('limits each batch and creates one personalized link at a time with resumable progress', async () => {
  let ownerId = 'a';
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ownerId, items })));
  const view = share();
  await screen.findByText('20/20');
  expect(screen.getAllByRole('checkbox')[21]).toBeDisabled();
  fireEvent.change(screen.getByLabelText('বার্তা'), { target: { value: '{userName} & {authorName} — {title} {link}' } });
  fireEvent.click(screen.getByText('শুরু করুন'));
  const first = screen.getByRole('link') as HTMLAnchorElement;
  const url = new URL(first.href);
  expect(url.origin + url.pathname).toBe('https://wa.me/12025550100');
  expect(url.searchParams.get('text')).toBe('Reader 0 & Author — ' + post.title + ' ' + location.origin + '/post/' + post.id);
  const sent = screen.getByText('পাঠিয়েছি, পরের জন');
  expect(sent).toBeDisabled();
  first.addEventListener('click', event => event.preventDefault());
  fireEvent.click(first);
  expect(sent).toBeEnabled();
  expect(screen.getByText(/0\/20 জনকে/)).toBeTruthy();
  fireEvent.click(sent);
  expect(screen.getByRole('link')).toHaveAttribute('href', expect.stringContaining('/12025550101?'));
  view.unmount();
  const resumed = share();
  fireEvent.click(await screen.findByText('শুরু করুন'));
  expect(screen.getByRole('link')).toHaveAttribute('href', expect.stringContaining('/12025550101?'));
  fireEvent.click(screen.getByText('এখন বাদ দিন'));
  expect(screen.getByRole('link')).toHaveAttribute('href', expect.stringContaining('/12025550102?'));
  resumed.unmount();
  ownerId = 'b';
  share();
  fireEvent.click(await screen.findByText('শুরু করুন'));
  expect(screen.getByRole('link')).toHaveAttribute('href', expect.stringContaining('/12025550100?'));
  expect(screen.getByText(/ভ্রমণকাহিনি/)).toBeTruthy();
});

it('adds, searches, edits and removes contacts using authenticated requests', async () => {
  let contacts: typeof items = [];
  const request = vi.fn(async (_url: string, options: RequestInit) => {
    expect(options.headers).toMatchObject({ Authorization: 'Bearer test' });
    if (options.method === 'GET') return Response.json({ ownerId: 'a', items: contacts });
    const data = JSON.parse(String(options.body));
    contacts = options.method === 'DELETE' ? [] : [{ id: 'a', ...data }];
    return Response.json({});
  });
  vi.stubGlobal('fetch', request);
  render(<MemoryRouter><ContactsPage token="test" /></MemoryRouter>);
  fireEvent.change(await screen.findByLabelText(/^নাম\s*\*/), { target: { value: 'Reader' } });
  fireEvent.change(screen.getByLabelText(/^WhatsApp/), { target: { value: '+1 202-555-0100' } });
  fireEvent.click(screen.getByText('যোগ করুন'));
  expect(await screen.findByText('+12025550100')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('নাম বা নম্বর খুঁজুন'), { target: { value: '0101' } });
  expect(screen.queryByText('Reader')).toBeNull();
  fireEvent.change(screen.getByLabelText('নাম বা নম্বর খুঁজুন'), { target: { value: '' } });
  fireEvent.click(screen.getByText('সম্পাদনা'));
  fireEvent.change(screen.getByLabelText(/^নাম\s*\*/), { target: { value: 'Updated' } });
  fireEvent.click(screen.getByText('সংরক্ষণ করুন'));
  expect(await screen.findByText('Updated')).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByText('মুছুন'));
  fireEvent.click(screen.getByText('সরান'));
  expect(await screen.findByText('এখনও কেউ তালিকায় নেই।')).toBeTruthy();
  expect(request.mock.calls.map(([, options]) => options.method)).toEqual(['GET','POST','GET','PUT','GET','DELETE','GET']);
});

it('offers resharing for published posts only', async () => {
  const onShare = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items: [
    { _id: 'one', title: 'First', status: 'draft' }, { _id: 'two', title: 'Second', status: 'published' }
  ] })));
  render(<MemoryRouter><AdminPage userToken="test" onShare={onShare} onStatusChange={vi.fn()} onDelete={vi.fn()} /></MemoryRouter>);
  fireEvent.click(await screen.findByLabelText('Share on WhatsApp'));
  expect(onShare).toHaveBeenCalledWith(expect.objectContaining({ id: 'two' }));
});

it('prompts the author after publishing a draft from the admin table', async () => {
  const draft = { _id: 'one', title: 'First', status: 'draft', postType: 'travel', gist: 'A journey' };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/login')) return Response.json({ token: 'test', user: { name: 'Author' } });
    if (url.endsWith('/contacts')) return Response.json({ ownerId: 'a', items: items.slice(0, 1) });
    if (url.endsWith('/status')) return Response.json({ ...draft, status: 'published' });
    return Response.json({ items: [draft], total: 1 });
  }));
  render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('আপনার ইমেইল'), { target: { value: 'test@example.com' } });
  fireEvent.change(screen.getByLabelText('আপনার পাসওয়ার্ড'), { target: { value: 'test-password' } });
  fireEvent.click(screen.getByText('প্রবেশ করুন'));
  fireEvent.mouseDown(await screen.findByText('draft', {}, { timeout: 3000 }));
  fireEvent.click(await screen.findByRole('option', { name: 'published' }));
  expect(await screen.findByText('শুরু করুন')).toBeTruthy();
  expect(screen.getByText(/A journey/)).toHaveTextContent('/post/one');
});

it('copies one editable broadcast without individual names or a Batayan contact list', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ownerId: 'a', items: [] })));
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  share();
  await screen.findByText('পরিচিতি যোগ করুন');
  fireEvent.click(screen.getByRole('tab', { name: 'ব্রডকাস্ট' }));
  const field = screen.getByLabelText('ব্রডকাস্ট বার্তা') as HTMLTextAreaElement;
  expect(field.value).toContain('প্রিয় পাঠকবন্ধুরা');
  expect(field.value).toContain(post.title);
  expect(field.value).toContain(location.origin + '/post/' + post.id);
  expect(field.value).not.toContain('{userName}');
  const edited = field.value + ' — Author';
  fireEvent.change(field, { target: { value: edited } });
  fireEvent.click(screen.getByText('বার্তা কপি করুন'));
  expect(await screen.findByText(/বার্তা কপি হয়েছে/)).toBeTruthy();
  expect(writeText).toHaveBeenCalledExactlyOnceWith(edited);
  expect(screen.queryByRole('link')).toBeNull();
});

it('keeps individual and broadcast drafts separate and allows manual copying', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ownerId: 'a', items: items.slice(0, 2) })));
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
  share();
  fireEvent.change(await screen.findByLabelText('বার্তা'), { target: { value: 'Private {userName}' } });
  fireEvent.click(screen.getByText('ব্রডকাস্ট'));
  const field = screen.getByLabelText('ব্রডকাস্ট বার্তা') as HTMLTextAreaElement;
  expect(field.value).not.toContain('Reader 0');
  fireEvent.change(field, { target: { value: 'For everyone' } });
  fireEvent.click(screen.getByText('বার্তা কপি করুন'));
  await screen.findByText(/নিজে কপি করুন/);
  expect(field.selectionEnd).toBe(field.value.length);
  fireEvent.click(screen.getByText('আলাদা বার্তা'));
  expect(screen.getByLabelText('বার্তা')).toHaveValue('Private {userName}');
  fireEvent.click(screen.getByText('ব্রডকাস্ট'));
  expect(screen.getByLabelText('ব্রডকাস্ট বার্তা')).toHaveValue('For everyone');
});

it('transliterates both WhatsApp drafts without changing placeholders or links', async () => {
  const request = vi.fn(async (url: string) => url.endsWith('/contacts')
    ? Response.json({ ownerId: 'a', items: items.slice(0, 1) })
    : Response.json(['SUCCESS', [['ami', ['আমি']]]]));
  vi.stubGlobal('fetch', request);
  share();
  const individual = await screen.findByLabelText('বার্তা');
  fireEvent.change(individual, { target: { value: '{userName} {link} ami' } });
  fireEvent.click(await screen.findByRole('option', { name: 'আমি' }));
  expect(individual).toHaveValue('{userName} {link} আমি');
  fireEvent.click(screen.getByText('ব্রডকাস্ট'));
  const broadcast = screen.getByLabelText('ব্রডকাস্ট বার্তা') as HTMLTextAreaElement;
  const original = broadcast.value;
  fireEvent.change(broadcast, { target: { value: original + ' ami' } });
  await screen.findByRole('option', { name: 'আমি' });
  fireEvent.keyDown(broadcast, { key: 'Enter' });
  expect(broadcast).toHaveValue(original + ' আমি');
  expect(request.mock.calls.slice(1).map(([url]) => new URL(url).searchParams.get('text'))).toEqual(['ami', 'ami']);
});

it('accepts Bengali contact names on add and edit without submitting on suggestion selection', async () => {
  const writes: string[] = [];
  let name = '';
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (url.startsWith('https://www.google.com/')) {
      expect(options.headers).toBeUndefined();
      const word = new URL(url).searchParams.get('text');
      return Response.json(['SUCCESS', [[word, [word === 'rima' ? 'রিমা' : 'রায়']]]]);
    }
    if (options.method === 'GET') return Response.json({ ownerId: 'a', items: name ? [{ ...items[0], name }] : [] });
    name = JSON.parse(String(options.body)).name;
    writes.push(name);
    return Response.json({});
  }));
  render(<MemoryRouter><ContactsPage token="test" /></MemoryRouter>);
  const input = await screen.findByLabelText(/^নাম\s*\*/);
  expect(input).toHaveAttribute('maxlength', '100');
  fireEvent.change(screen.getByLabelText(/^WhatsApp/), { target: { value: items[0].phone } });
  fireEvent.change(input, { target: { value: 'rima' } });
  await screen.findByRole('option', { name: 'রিমা' });
  expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
  expect(input).toHaveValue('রিমা');
  expect(writes).toEqual([]);
  fireEvent.click(screen.getByText('যোগ করুন'));
  fireEvent.click(await screen.findByText('সম্পাদনা'));
  const edit = screen.getByLabelText(/^নাম\s*\*/);
  expect(edit).toHaveValue('রিমা');
  fireEvent.change(edit, { target: { value: 'রিমা ray' } });
  fireEvent.click(await screen.findByRole('option', { name: 'রায়' }));
  expect(edit).toHaveValue('রিমা রায়');
  fireEvent.click(screen.getByText('সংরক্ষণ করুন'));
  await screen.findByText('রিমা রায়');
  expect(writes).toEqual(['রিমা', 'রিমা রায়']);
});

it('redirects direct registration attempts to login with no signup link', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items: [], total: 0 })));
  render(<MemoryRouter initialEntries={['/register']}><App /></MemoryRouter>);
  expect(await screen.findByLabelText('আপনার ইমেইল', {}, { timeout: 3000 })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /সাইন আপ/ })).toBeNull();
});

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CreatePostPage from './CreatePostPage';
import { ApiError } from '../services/postErrors';
import * as api from '../services/postsApi';

afterEach(() => { vi.restoreAllMocks(); });

it('checks only on request, supports accept and undo, and reports a clean check', async () => {
  vi.spyOn(api, 'fetchSeriesList').mockResolvedValue([]);
  const check = vi.spyOn(api, 'checkGrammerForSections').mockResolvedValue('job');
  const worker = vi.spyOn(api, 'getWorkerData');
  const save = vi.fn();
  render(<CreatePostPage userToken="token" onCreate={save} />);
  const button = screen.getByRole('button', { name: 'বানান ও ব্যাকরণ পরীক্ষা' });
  const body = screen.getByLabelText('Body');
  expect(button).toBeDisabled();
  fireEvent.change(body, { target: { value: 'আমি যাই' } });
  expect(check).not.toHaveBeenCalled();
  worker.mockImplementation(async () => {
    const [{ id }] = check.mock.calls[0][0];
    return { id: 'job', status: 'completed', jobType: 'grammarCheck', data: {}, updatedAt: '', createdAt: '',
      result: [{ sectionId: id, suggestion: 'আমি যাই।', reason: 'দাঁড়ি' }] };
  });
  fireEvent.click(button);
  fireEvent.click(await screen.findByText('Accept'));
  expect(check).toHaveBeenCalledWith([{ id: expect.any(String), text: 'আমি যাই' }], 'token');
  expect(body).toHaveValue('আমি যাই।');
  fireEvent.click(screen.getByText('Undo'));
  expect(body).toHaveValue('আমি যাই');
  worker.mockResolvedValue({ id: 'job', status: 'completed', jobType: 'grammarCheck', data: {}, updatedAt: '', createdAt: '', result: [null] });
  fireEvent.click(button);
  expect(await screen.findByText('কোনো সংশোধনের প্রয়োজন নেই।')).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
});

it('keeps long text and restores AI features at 2000 characters', () => {
  vi.spyOn(api, 'fetchSeriesList').mockResolvedValue([]);
  render(<CreatePostPage userToken="token" onCreate={vi.fn()} />);
  const body = screen.getByLabelText('Body');
  const check = screen.getByText('বানান ও ব্যাকরণ পরীক্ষা');
  const summary = screen.getByLabelText('সারাংশ');
  const limit = 'ক'.repeat(2000);
  expect(body).not.toHaveAttribute('maxlength');
  fireEvent.change(body, { target: { value: limit + 'খ' } });
  expect(body).toHaveValue(limit + 'খ');
  expect(check).toBeDisabled();
  expect(summary).toBeRequired();
  expect(screen.getByText(/স্বয়ংক্রিয় সারাংশ তৈরি বন্ধ/)).toBeTruthy();
  fireEvent.change(body, { target: { value: limit } });
  expect(check).toBeEnabled();
  expect(summary).not.toBeRequired();
  expect(screen.queryByText(/স্বয়ংক্রিয় সারাংশ তৈরি বন্ধ/)).toBeNull();
});

it('removes a saved section image and a new upload without losing the text', async () => {
  vi.spyOn(api, 'fetchSeriesList').mockResolvedValue([]);
  const save = vi.fn();
  render(<CreatePostPage userToken="token" onCreate={save} editingPost={{
    id: 'post', title: 'Title', summary: 'Summary', heroImage: 'hero.jpg',
    addedDate: '2026-01-01', postedDate: '2026-01-01', section: 'travel', type: 'travel',
    tags: [], comments: [], sections: [],
    editorSections: [{ id: 'one', header: '', body: 'Keep me', image: 'old.jpg',
      imagePreview: '/old.jpg', imageCaption: 'Old caption' }]
  }} />);
  fireEvent.click(screen.getByText('Remove image'));
  expect(screen.queryByAltText('section preview')).toBeNull();
  fireEvent.change(screen.getByLabelText('Choose image'), {
    target: { files: [new File(['photo'], 'new.jpg', { type: 'image/jpeg' })] }
  });
  expect(await screen.findByLabelText('Image description')).toHaveValue('');
  fireEvent.click(screen.getByText('Remove image'));
  fireEvent.click(screen.getByText('পরিবর্তন সংরক্ষণ করুন'));
  expect(save.mock.calls[0][0].content[0]).toMatchObject({
    content: 'Keep me', image: '', imageFile: null, imgDescription: ''
  });
});

it('generates from unsaved sections, preserves the gist until accepted and supports undo and retry', async () => {
  vi.spyOn(api, 'fetchSeriesList').mockResolvedValue([]);
  const generate = vi.spyOn(api, 'createSummary').mockRejectedValueOnce(new ApiError(413)).mockRejectedValueOnce(new Error('offline')).mockResolvedValue('job');
  vi.spyOn(api, 'getWorkerData').mockResolvedValue({
    id: 'job', jobType: 'summary', status: 'completed', data: {}, createdAt: '', updatedAt: '',
    result: { summary: 'নতুন সারাংশ' }
  });
  const save = vi.fn();
  render(<CreatePostPage userToken="token" onCreate={save} editingPost={{
    id: 'post', title: 'Title', summary: 'আগের লেখা', heroImage: 'hero.jpg',
    addedDate: '2026-01-01', postedDate: '2026-01-01', section: 'travel', type: 'travel',
    tags: [], comments: [], sections: [],
    editorSections: [{ id: 'one', header: '', body: '' }, { id: 'two', header: '', body: '' }]
  }} />);
  const button = screen.getByText('সারাংশ তৈরি করুন');
  const body = screen.getAllByLabelText('Body')[0];
  const gist = screen.getByRole('textbox', { name: /সারাংশ/ });
  expect(button).toBeDisabled();
  fireEvent.change(body, { target: { value: 'ক'.repeat(2001) } });
  expect(button).toBeDisabled();
  fireEvent.change(body, { target: { value: 'নতুন লেখা' } });
  fireEvent.change(screen.getAllByLabelText('Section header')[0], { target: { value: 'প্রথম' } });
  fireEvent.change(screen.getAllByLabelText('Body')[1], { target: { value: 'শেষ অংশ' } });
  fireEvent.change(gist, { target: { value: 'আমার খসড়া' } });
  fireEvent.click(button);
  await screen.findByText(/সারাংশ তৈরির অনুরোধটি.*413/);
  expect(gist).toHaveValue('আমার খসড়া');
  fireEvent.click(button);
  await screen.findByText(/সারাংশ তৈরি করা যায়নি/);
  expect(gist).toHaveValue('আমার খসড়া');
  fireEvent.click(button);
  await screen.findByText('নতুন সারাংশ');
  expect(generate).toHaveBeenCalledWith('প্রথম\nনতুন লেখা\n\nশেষ অংশ', 'token');
  expect(gist).toHaveValue('আমার খসড়া');
  fireEvent.click(screen.getByText('Accept'));
  expect(gist).toHaveValue('নতুন সারাংশ');
  fireEvent.click(screen.getByText('Undo'));
  expect(gist).toHaveValue('আমার খসড়া');
  fireEvent.change(body, { target: { value: 'অন্য লেখা' } });
  expect(screen.queryByText('নতুন সারাংশ')).toBeNull();
  expect(save).not.toHaveBeenCalled();
});

it('supports Bengali transliteration in the post title, section header and gist on creation', async () => {
  vi.spyOn(api, 'fetchSeriesList').mockResolvedValue([]);
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(['SUCCESS', [['ami', ['আমি']]]]));
  render(<CreatePostPage userToken="token" onCreate={vi.fn()} />);
  expect(screen.queryByText('সারাংশ তৈরি করুন')).toBeNull();
  for (const label of ['শিরোনাম', 'Section header', 'সারাংশ']) {
    const input = screen.getByLabelText(label);
    fireEvent.change(input, { target: { value: 'ami' } });
    fireEvent.click(await screen.findByRole('option', { name: 'আমি' }));
    expect(input).toHaveValue('আমি');
  }
});

it('warns before the byte limit, blocks oversized saves and preserves the draft on a 413', async () => {
  vi.spyOn(api, 'fetchSeriesList').mockResolvedValue([]);
  const save = vi.fn().mockRejectedValue(new ApiError(413));
  render(<CreatePostPage userToken="token" onCreate={save} editingPost={{
    id: 'post', title: 'Title', summary: 'Summary', heroImage: 'hero.jpg',
    addedDate: '2026-01-01', postedDate: '2026-01-01', section: 'travel', type: 'travel',
    tags: [], comments: [], sections: [], editorSections: [{ id: 's', header: '', body: '' }]
  }} />);
  const body = screen.getByLabelText('Body');
  const button = screen.getByText('পরিবর্তন সংরক্ষণ করুন');
  fireEvent.change(body, { target: { value: 'ক'.repeat(100000) } });
  expect(screen.getByText(/পোস্টের আকার সীমার কাছাকাছি/)).toBeTruthy();
  expect(button).toBeEnabled();
  fireEvent.change(body, { target: { value: 'ক'.repeat(120000) } });
  expect(screen.getByText(/সংরক্ষণ করতে অন্তত/)).toBeTruthy();
  expect(button).toBeDisabled();
  fireEvent.change(body, { target: { value: 'লেখা' } });
  fireEvent.click(button);
  expect(await screen.findByText(/আকারসীমা.*413/)).toBeTruthy();
  expect(body).toHaveValue('লেখা');
  expect(save).toHaveBeenCalledTimes(1);
});

it('previews unsaved text and returns to the unchanged editor without saving', async () => {
  vi.spyOn(api, 'fetchSeriesList').mockResolvedValue([]);
  const save = vi.fn();
  render(<CreatePostPage userToken="token" onCreate={save} />);
  const body = screen.getByLabelText('Body');
  fireEvent.change(body, { target: { value: 'খসড়ার লেখা' } });
  fireEvent.click(screen.getByText('প্রিভিউ'));
  expect(await screen.findByRole('dialog')).toHaveTextContent('খসড়ার লেখা');
  fireEvent.click(screen.getByText('প্রিভিউ বন্ধ করুন'));
  expect(body).toHaveValue('খসড়ার লেখা');
  expect(save).not.toHaveBeenCalled();
});

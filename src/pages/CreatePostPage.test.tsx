import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CreatePostPage from './CreatePostPage';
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

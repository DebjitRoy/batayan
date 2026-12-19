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

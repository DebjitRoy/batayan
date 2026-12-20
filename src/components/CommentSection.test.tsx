import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CommentSection from './CommentSection';
import * as api from '../services/postsApi';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const comment = { id: 'c1', author: 'রিমা', date: '2026-01-01', title: 'সুন্দর', text: 'Travel ভালো', likes: 0 };

it('orders comments by full timestamp newest first while displaying only dates', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items: [
    { _id: '1', description: 'Morning', createdAt: '2026-01-02T09:00:00.000Z' },
    { _id: '2', description: 'Evening', createdAt: '2026-01-02T17:00:00.000Z' },
    { _id: '3', description: 'Yesterday', createdAt: '2026-01-01T23:00:00.000Z' },
    { _id: '4', description: 'Noon', createdAt: '2026-01-02T12:00:00.000Z' }
  ] })));
  const comments = await api.fetchComments('p');
  render(<CommentSection postId="p" comments={comments} />);
  expect(screen.getAllByText(/^(Morning|Evening|Yesterday|Noon)$/).map(el => el.textContent))
    .toEqual(['Evening', 'Noon', 'Morning', 'Yesterday']);
  expect(screen.getAllByText('2026-01-02')).toHaveLength(3);
});

function suggestions() {
  const words: Record<string, string> = { rima: 'রিমা', sundor: 'সুন্দর', Travel: 'ট্র্যাভেল', bhalo: 'ভালো', dhonnobad: 'ধন্যবাদ' };
  const request = vi.fn(async (url: string) => {
    const word = new URL(url).searchParams.get('text')!;
    return Response.json(['SUCCESS', [[word, [words[word]]]]]);
  });
  vi.stubGlobal('fetch', request);
  return request;
}

async function typeAndTap(label: string, value: string, name: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(await screen.findByRole('option', { name }));
}

it('keeps one English word and resumes Bengali for the next word in a reader comment', async () => {
  suggestions();
  const save = vi.spyOn(api, 'createComment').mockResolvedValue(comment);
  render(<CommentSection postId="p" comments={[]} />);
  expect(screen.getByText(/ami লিখে/)).toBeTruthy();
  await typeAndTap('আপনার নাম', 'rima', 'রিমা');
  await typeAndTap('শিরোনাম', 'sundor', 'সুন্দর');
  await typeAndTap('আপনার মতামত', 'Travel', 'ইংরেজিতে রাখুন · Travel');
  expect(screen.getByLabelText('আপনার মতামত')).toHaveValue('Travel');
  await typeAndTap('আপনার মতামত', 'Travel bhalo', 'ভালো');
  fireEvent.click(screen.getByText('মতামত জানান'));
  expect(save).toHaveBeenCalledWith('p', { username: 'রিমা', title: 'সুন্দর', description: 'Travel ভালো' });
  await waitFor(() => expect(screen.getByLabelText('আপনার মতামত')).toHaveValue(''));
});

it('uses one English switch for all reader fields and independent Bengali author replies', async () => {
  const request = suggestions();
  const reply = vi.spyOn(api, 'replyToComment').mockResolvedValue({ ...comment, reply: 'ধন্যবাদ' });
  render(<CommentSection postId="p" comments={[comment]} userToken="test" />);
  fireEvent.click(screen.getByLabelText('English input'));
  for (const label of ['আপনার নাম', 'শিরোনাম', 'আপনার মতামত']) {
    fireEvent.change(screen.getByLabelText(label), { target: { value: 'English' } });
  }
  fireEvent.click(screen.getByText('উত্তর দিন'));
  await typeAndTap('উত্তর লিখুন', 'dhonnobad', 'ধন্যবাদ');
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('উত্তর দিন'));
  expect(reply).toHaveBeenCalledWith('p', 'c1', 'ধন্যবাদ', 'test');
  await screen.findByText('উত্তর: ধন্যবাদ');
});

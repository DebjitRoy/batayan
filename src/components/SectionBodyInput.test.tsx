import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import SectionBodyInput from './SectionBodyInput';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('offers selectable Bengali suggestions and leaves English mode untranslated', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ['SUCCESS', [['ami', ['আমি', 'আমির'], [], {}]]]
  });
  vi.stubGlobal('fetch', fetchMock);

  function Harness() {
    const [value, setValue] = useState('');
    return <SectionBodyInput value={value} onChange={setValue} maxLength={2000} />;
  }

  render(<Harness />);
  const body = screen.getByLabelText('Body');

  fireEvent.change(body, { target: { value: 'ami' } });
  fireEvent.click(await screen.findByRole('option', { name: 'আমি' }));
  expect(body).toHaveValue('আমি');
  expect(fetchMock).toHaveBeenCalledWith(
    'https://www.google.com/inputtools/request?ime=transliteration_en_bn&num=5&cp=0&cs=0&ie=utf-8&oe=utf-8&app=jsapi&text=ami',
    expect.objectContaining({ signal: expect.any(AbortSignal) })
  );

  fireEvent.click(screen.getByRole('button', { name: 'English input' }));
  fireEvent.change(body, { target: { value: 'hello' } });
  await new Promise(resolve => window.setTimeout(resolve, 300));
  expect(body).toHaveValue('hello');
  expect(fetchMock).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Bengali input' }));
  fireEvent.change(body, { target: { value: 'ami' } });
  await screen.findByRole('option', { name: 'Keep English: ami' });
  fireEvent.click(screen.getByRole('option', { name: 'Keep English: ami' }));
  expect(body).toHaveValue('ami');

  fireEvent.change(body, { target: { value: 'ami ami' } });
  await screen.findByRole('option', { name: 'Keep English: ami' });
  fireEvent.keyDown(body, { key: 'Enter', altKey: true });
  expect(body).toHaveValue('ami ami ');

  fireEvent.change(body, { target: { value: 'ami ami' } });
  await screen.findByRole('option', { name: 'আমি' });
  fireEvent.keyDown(body, { key: ' ' });
  expect(body).toHaveValue('ami আমি ');
});

it('shows a clear error when the transliteration service fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network unavailable')));

  render(<SectionBodyInput value="" onChange={vi.fn()} maxLength={2000} />);
  fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'ami' } });

  expect(await screen.findByText('বাংলা সাজেশন আনা যায়নি। নেটওয়ার্ক পরীক্ষা করে আবার লিখুন।')).toBeTruthy();
});

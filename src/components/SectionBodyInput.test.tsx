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
    return <SectionBodyInput value={value} onChange={setValue} />;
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
  await screen.findByRole('option', { name: 'ইংরেজিতে রাখুন · ami' });
  fireEvent.click(screen.getByRole('option', { name: 'ইংরেজিতে রাখুন · ami' }));
  expect(body).toHaveValue('ami');

  fireEvent.change(body, { target: { value: 'ami ami' } });
  await screen.findByRole('option', { name: 'ইংরেজিতে রাখুন · ami' });
  fireEvent.keyDown(body, { key: 'Enter', altKey: true });
  expect(body).toHaveValue('ami ami ');

  fireEvent.change(body, { target: { value: 'ami ami' } });
  await screen.findByRole('option', { name: 'আমি' });
  fireEvent.keyDown(body, { key: ' ' });
  expect(body).toHaveValue('ami আমি ');
});

it('shows a clear error when the transliteration service fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network unavailable')));

  render(<SectionBodyInput value="" onChange={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'ami' } });

  expect(await screen.findByText('বাংলা সাজেশন আনা যায়নি। নেটওয়ার্ক পরীক্ষা করে আবার লিখুন।')).toBeTruthy();
});

it('selects the numbered Bengali suggestion with Alt and leaves English on Alt+Enter', async () => {
  const words = ['আমি', 'আমির', 'আমী', 'আমিও', 'আমিন'];
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(['SUCCESS', [['ami', words]]])));
  const change = vi.fn();
  render(<SectionBodyInput value="" onChange={change} />);
  const input = screen.getByLabelText('Body');
  fireEvent.change(input, { target: { value: 'ami' } });
  const fifth = await screen.findByRole('option', { name: 'আমিন' });
  expect(fifth).toHaveAttribute('aria-keyshortcuts', 'Alt+5');
  expect(fifth.querySelector('kbd')).toHaveTextContent('5');
  expect(fireEvent.keyDown(input, { key: '2', altKey: true, ctrlKey: true })).toBe(true);
  expect(fireEvent.keyDown(input, { key: '6', altKey: true })).toBe(true);
  expect(fireEvent.keyDown(input, { key: '5', code: 'Digit5', altKey: true })).toBe(false);
  expect(change).toHaveBeenLastCalledWith('আমিন');
  expect(screen.queryByRole('listbox')).toBeNull();
});

it('inserts a Bengali danda at the selection or after a highlighted word only in Bengali mode', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(['SUCCESS', [['ami', ['আমি']]]])));
  function Harness() {
    const [value, setValue] = useState('শেষ. পরের কথা');
    return <SectionBodyInput value={value} onChange={setValue} />;
  }
  render(<Harness />);
  const input = screen.getByLabelText('Body') as HTMLTextAreaElement;
  const shortcut = { key: '.', code: 'Period', altKey: true };
  input.setSelectionRange(3, 4);
  expect(fireEvent.keyDown(input, shortcut)).toBe(false);
  expect(input).toHaveValue('শেষ। পরের কথা');
  expect(input.selectionStart).toBe(4);
  fireEvent.change(input, { target: { value: 'ami' } });
  await screen.findByRole('option', { name: 'আমি' });
  fireEvent.keyDown(input, shortcut);
  expect(input).toHaveValue('আমি।');
  expect(fireEvent.keyDown(input, { key: '.' })).toBe(true);
  fireEvent.click(screen.getByLabelText('English input'));
  expect(fireEvent.keyDown(input, shortcut)).toBe(true);
  expect(input).toHaveValue('আমি।');
});

it('accepts the highlighted suggestion with desktop and mobile punctuation', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(['SUCCESS', [['ami', ['আমি', 'আমিও']]]])));
  function Harness() {
    const [value, setValue] = useState('');
    return <SectionBodyInput value={value} onChange={setValue} />;
  }
  render(<Harness />);
  const input = screen.getByLabelText('Body') as HTMLTextAreaElement;
  for (const key of [',', '.', '?', '।']) {
    fireEvent.change(input, { target: { value: 'ami' } });
    await screen.findByRole('option', { name: 'আমিও' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(fireEvent.keyDown(input, { key, shiftKey: key === '?' })).toBe(false);
    expect(input).toHaveValue('আমিও' + key);
    expect(input.selectionStart).toBe(input.value.length);
  }
  fireEvent.change(input, { target: { value: 'ami' } });
  await screen.findByRole('option', { name: 'আমি' });
  fireEvent.input(input, { inputType: 'insertText', data: '!', target: { value: 'ami!' } });
  expect(input).toHaveValue('আমি!');
});

it('suggests replacements for selected Roman and Bengali words without consuming adjacent text', async () => {
  const request = vi.fn(async () => Response.json(['SUCCESS', [['ami', ['আমি', 'আমিও']]]]));
  vi.stubGlobal('fetch', request);
  function Harness() {
    const [value, setValue] = useState('আজ ami লিখি।');
    return <SectionBodyInput value={value} onChange={setValue} />;
  }
  render(<Harness />);
  const input = screen.getByLabelText('Body') as HTMLTextAreaElement;
  input.focus();
  input.setSelectionRange(3, 7);
  fireEvent.select(input);
  fireEvent.click(await screen.findByRole('option', { name: 'আমি' }));
  expect(input).toHaveValue('আজ আমি লিখি।');
  input.setSelectionRange(3, 6);
  fireEvent.select(input);
  await screen.findByRole('option', { name: 'আমিও' });
  fireEvent.keyDown(input, { key: '1', altKey: true });
  expect(input).toHaveValue('আজ আমিও লিখি।');
  expect(request.mock.calls).toHaveLength(2);
});

it('dismisses selection suggestions when the cursor moves away', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(['SUCCESS', [['ami', ['আমি']]]])));
  render(<SectionBodyInput value="ami লিখি" onChange={vi.fn()} />);
  const input = screen.getByLabelText('Body') as HTMLTextAreaElement;
  input.focus();
  input.setSelectionRange(0, 3);
  fireEvent.select(input);
  await screen.findByRole('option', { name: 'আমি' });
  input.setSelectionRange(5, 5);
  fireEvent.select(input);
  expect(screen.queryByRole('listbox')).toBeNull();
});

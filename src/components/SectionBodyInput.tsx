import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Alert, Box, Button, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { selectedWord, type WordRange } from './selectedWord';

export type InputLanguage = 'bn' | 'en';
const punctuation = /^\p{P}$/u;

interface TextSuggestion {
  text: string;
  keepEnglish: boolean;
}

interface SectionBodyInputProps {
  language?: InputLanguage;
  label?: string;
  name?: string;
  required?: boolean;
  maxLength?: number;
  rows?: number;
  inputRef?: RefObject<HTMLTextAreaElement>;
  value: string;
  onChange: (value: string) => void;
}

const buildTransliterationUrl = (word: string) => {
  const url = new URL('https://www.google.com/inputtools/request');
  url.searchParams.set('ime', 'transliteration_en_bn');
  url.searchParams.set('num', '5');
  url.searchParams.set('cp', '0');
  url.searchParams.set('cs', '0');
  url.searchParams.set('ie', 'utf-8');
  url.searchParams.set('oe', 'utf-8');
  url.searchParams.set('app', 'jsapi');
  url.searchParams.set('text', word);
  return url.toString();
};

const getWordAtCursor = (text: string, cursor: number): WordRange | null => {
  const beforeCursor = text.slice(0, cursor);
  const match = beforeCursor.match(/[A-Za-z]+$/);
  if (!match) return null;
  if (/(?:https?:\/\/\S*|\{\w*)$/i.test(beforeCursor)) return null;

  const afterCursor = text.slice(cursor).match(/^[A-Za-z]*/)?.[0] ?? '';
  const word = `${match[0]}${afterCursor}`;
  if (word.length < 2) return null;

  return {
    start: cursor - match[0].length,
    end: cursor + afterCursor.length,
    word
  };
};

export function LanguageControls({ label, language, onChange }: {
  label: string;
  language: InputLanguage;
  onChange: (language: InputLanguage) => void;
}) {
  return <Stack spacing={1}>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <Typography variant="caption">লেখার ভাষা</Typography>
      <ToggleButtonGroup size="small" exclusive value={language} aria-label={label + ' input language'}
        onChange={(_, next: InputLanguage | null) => { if (next) onChange(next); }}>
        <ToggleButton value="bn" aria-label="Bengali input">বাংলা</ToggleButton>
        <ToggleButton value="en" aria-label="English input">English</ToggleButton>
      </ToggleButtonGroup>
    </Box>
    {language === 'bn' && <Typography variant="body2" color="text.secondary">
      ইংরেজি অক্ষরে টাইপ করলে বাংলা শব্দের প্রস্তাব পাবেন। যেমন, ami লিখে ‘আমি’ বেছে নিন বা স্পেস চাপুন।
      আগের কোনো শব্দ বদলাতে সেটি নির্বাচন করুন।
      কমা বা পূর্ণচ্ছেদ দিলেও নির্বাচিত শব্দটি বসবে। শুধু একটি শব্দ ইংরেজিতে রাখতে ‘ইংরেজিতে রাখুন’ চাপুন।
    </Typography>}
  </Stack>;
}

export default function SectionBodyInput({
  language: sharedLanguage,
  value, onChange, label = 'Body', rows = 10, inputRef: externalRef, name, required, maxLength
}: SectionBodyInputProps) {
  const [localLanguage, setLanguage] = useState<InputLanguage>('bn');
  const language = sharedLanguage ?? localLanguage;
  const [wordRange, setWordRange] = useState<WordRange | null>(null);
  const [suggestions, setSuggestions] = useState<TextSuggestion[]>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingCaret, setPendingCaret] = useState<number | null>(null);
  const localRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const inputRef = externalRef ?? localRef;

  useEffect(() => {
    if (language !== 'bn' || !wordRange) {
      setWordRange(null);
      setSuggestions([]);
      setLoading(false);
      setError('');
      return;
    }

    const controller = new AbortController();
    setSuggestions([]);
    setSelectedSuggestion(0);
    setLoading(false);
    setError('');
    const timeout = window.setTimeout(async () => {
      setLoading(true);

      try {
        const response = await fetch(buildTransliterationUrl(wordRange.query ?? wordRange.word), {
          signal: controller.signal
        });
        if (!response.ok) throw new Error(`Transliteration request failed (${response.status})`);

        const data: unknown = await response.json();
        if (!Array.isArray(data) || data[0] !== 'SUCCESS' || !Array.isArray(data[1])) {
          throw new Error('Transliteration response was invalid');
        }
        const firstResult = data[1][0];
        if (!Array.isArray(firstResult) || !Array.isArray(firstResult[1])) {
          throw new Error('Transliteration response was invalid');
        }

        if (controller.signal.aborted) return;
        const results = [...new Set(
          firstResult[1].filter((item): item is string => typeof item === 'string').slice(0, 5)
        )];
        const candidates = results.filter(text => text !== wordRange.word && text !== wordRange.query)
          .map(text => ({ text, keepEnglish: false }));
        candidates.push({ text: wordRange.word, keepEnglish: true });
        setSuggestions(candidates);
        setSelectedSuggestion(0);
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setError('বাংলা সাজেশন আনা যায়নি। নেটওয়ার্ক পরীক্ষা করে আবার লিখুন।');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [language, wordRange]);

  useEffect(() => {
    setWordRange(current => current && value.slice(current.start, current.end) !== current.word ? null : current);
  }, [value]);

  useLayoutEffect(() => {
    if (pendingCaret === null) return;
    inputRef.current?.focus();
    inputRef.current?.setSelectionRange(pendingCaret, pendingCaret);
    setPendingCaret(null);
  }, [pendingCaret, value, inputRef]);

  const replaceRange = (start: number, end: number, replacement: string) => {
    const nextValue = value.slice(0, start) + replacement + value.slice(end);
    if (maxLength && nextValue.length > maxLength) {
      setError(`সর্বোচ্চ ${maxLength} অক্ষর লিখতে পারবেন।`);
      return;
    }
    onChange(nextValue);
    setPendingCaret(start + replacement.length);
    setWordRange(null);
    setSuggestions([]);
    setError('');
  };

  const acceptSuggestion = (suggestion: string, suffix = '') => {
    if (!wordRange) return;
    if (wordRange.query && suffix === ' ' && value[wordRange.end] === ' ') suffix = '';
    replaceRange(wordRange.start, wordRange.end, suggestion + suffix);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (language !== 'bn' || event.nativeEvent.isComposing) return;

    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      if ((event.key === '.' || event.code === 'Period') && inputRef.current) {
        event.preventDefault();
        const { selectionStart, selectionEnd } = inputRef.current;
        if (selectionStart === null || selectionEnd === null) return;
        const choice = suggestions[selectedSuggestion];
        if (choice && wordRange?.end === selectionStart && selectionStart === selectionEnd) {
          acceptSuggestion(choice.text + '।');
        } else {
          replaceRange(selectionStart, selectionEnd, '।');
        }
        return;
      }
      const digit = event.code.match(/^(?:Digit|Numpad)([1-5])$/)?.[1] ?? event.key;
      if (/^[1-5]$/.test(digit)) {
        const choice = suggestions[Number(digit) - 1];
        if (choice && !choice.keepEnglish) {
          event.preventDefault();
          acceptSuggestion(choice.text);
        }
        return;
      }
    }

    if (!suggestions.length) return;
    if (event.key === 'Enter' && event.altKey) {
      const englishSuggestion = suggestions.find(suggestion => suggestion.keepEnglish);
      if (englishSuggestion) {
        event.preventDefault();
        acceptSuggestion(englishSuggestion.text, ' ');
      }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setSelectedSuggestion(current => (current + direction + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      acceptSuggestion(suggestions[selectedSuggestion].text, event.key === ' ' ? ' ' : '');
    } else if (!event.altKey && !event.ctrlKey && !event.metaKey && punctuation.test(event.key)
      && wordRange && inputRef.current?.selectionStart === wordRange.end && inputRef.current.selectionEnd === wordRange.end) {
      event.preventDefault();
      acceptSuggestion(suggestions[selectedSuggestion].text, event.key);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      setSuggestions([]);
    }
  };

  return (
    <Stack spacing={1}>
      {!sharedLanguage && <LanguageControls label={label} language={language} onChange={setLanguage} />}

      <TextField
        label={label}
        name={name}
        required={required}
        inputProps={{ maxLength }}
        value={value}
        onSelect={() => {
          const input = inputRef.current;
          if (language !== 'bn' || !input) return;
          const { selectionStart: start, selectionEnd: end } = input;
          if (start === null || end === null) return;
          if (start !== end) {
            setWordRange(selectedWord(input.value, start, end));
          } else {
            setWordRange(current => current?.query || current?.end !== start ? null : current);
          }
        }}
        onChange={event => {
          // Mobile keyboards may insert punctuation without a usable keydown.
          const input = event.nativeEvent as InputEvent;
          if (language === 'bn' && wordRange && suggestions.length && !input.isComposing
            && input.inputType === 'insertText' && input.data && punctuation.test(input.data)
            && event.target.value === value.slice(0, wordRange.end) + input.data + value.slice(wordRange.end)) {
            acceptSuggestion(suggestions[selectedSuggestion].text, input.data);
            return;
          }
          onChange(event.target.value);
          setWordRange(language === 'bn'
            ? getWordAtCursor(event.target.value, event.target.selectionStart ?? event.target.value.length)
            : null);
        }}
        onKeyDown={handleKeyDown}
        multiline={rows > 1}
        rows={rows > 1 ? rows : undefined}
        fullWidth
        inputRef={inputRef}
        helperText={maxLength ? `${value.length}/${maxLength} অক্ষর` : `${value.length} অক্ষর`}
      />

      {loading && <Typography variant="caption" aria-live="polite">বাংলা সাজেশন খোঁজা হচ্ছে…</Typography>}
      {error && <Alert severity="error">{error}</Alert>}
      {suggestions.length > 0 && (
        <Box role="listbox" aria-label="লেখার সাজেশন" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="caption" sx={{ width: '100%', display: { xs: 'none', md: 'block' } }}>বাংলা শব্দ বাছতে Alt ও তার নম্বর চাপুন। ইংরেজিতে রাখতে Alt+Enter এবং দাঁড়ি (।) দিতে Alt+. চাপুন।</Typography>
          {suggestions.map((suggestion, index) => (
            <Button
              key={`${suggestion.text}-${index}`}
              size="small"
              role="option"
              aria-keyshortcuts={suggestion.keepEnglish ? 'Alt+Enter' : 'Alt+' + (index + 1)}
              aria-selected={selectedSuggestion === index}
              onMouseDown={event => event.preventDefault()}
              sx={{ minHeight: 44, textTransform: 'none', overflowWrap: 'anywhere', order: suggestion.keepEnglish ? -1 : 0 }}
              onClick={() => acceptSuggestion(suggestion.text)}
              variant={selectedSuggestion === index ? 'contained' : 'outlined'}
            >
              {!suggestion.keepEnglish && (
                <Box component="kbd" aria-hidden="true" sx={{ mr: 0.75, fontSize: '0.8rem' }}>{index + 1}</Box>
              )}
              {suggestion.keepEnglish
                ? `${wordRange?.query && wordRange.query !== wordRange.word ? 'আগের শব্দ রাখুন' : 'ইংরেজিতে রাখুন'} · ${suggestion.text}`
                : suggestion.text}
            </Button>
          ))}
        </Box>
      )}
    </Stack>
  );
}

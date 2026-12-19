import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Alert, Box, Button, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';

type InputLanguage = 'bn' | 'en';

interface WordRange {
  start: number;
  end: number;
  word: string;
}

interface TextSuggestion {
  text: string;
  keepEnglish: boolean;
}

interface SectionBodyInputProps {
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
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

  const afterCursor = text.slice(cursor).match(/^[A-Za-z]*/)?.[0] ?? '';
  const word = `${match[0]}${afterCursor}`;
  if (word.length < 2) return null;

  return {
    start: cursor - match[0].length,
    end: cursor + afterCursor.length,
    word
  };
};

export default function SectionBodyInput({ value, onChange, maxLength }: SectionBodyInputProps) {
  const [language, setLanguage] = useState<InputLanguage>('bn');
  const [wordRange, setWordRange] = useState<WordRange | null>(null);
  const [suggestions, setSuggestions] = useState<TextSuggestion[]>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingCaret, setPendingCaret] = useState<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (language !== 'bn' || !wordRange) {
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
        const response = await fetch(buildTransliterationUrl(wordRange.word), {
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
        const candidates = results.map(text => ({ text, keepEnglish: text === wordRange.word }));
        if (!candidates.some(candidate => candidate.keepEnglish)) {
          candidates.push({ text: wordRange.word, keepEnglish: true });
        }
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

  useLayoutEffect(() => {
    if (pendingCaret === null) return;
    inputRef.current?.focus();
    inputRef.current?.setSelectionRange(pendingCaret, pendingCaret);
    setPendingCaret(null);
  }, [pendingCaret, value]);

  const acceptSuggestion = (suggestion: string, addSpace = false) => {
    if (!wordRange) return;
    const replacement = `${suggestion}${addSpace ? ' ' : ''}`;
    const nextValue = `${value.slice(0, wordRange.start)}${replacement}${value.slice(wordRange.end)}`;
    if (nextValue.length > maxLength) {
      setError(`লেখা ${maxLength} অক্ষরের বেশি হতে পারবে না।`);
      return;
    }

    onChange(nextValue);
    setPendingCaret(wordRange.start + replacement.length);
    setWordRange(null);
    setSuggestions([]);
    setError('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (language !== 'bn' || !suggestions.length) return;

    if (event.key === 'Enter' && event.altKey) {
      const englishSuggestion = suggestions.find(suggestion => suggestion.keepEnglish);
      if (englishSuggestion) {
        event.preventDefault();
        acceptSuggestion(englishSuggestion.text, true);
      }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setSelectedSuggestion(current => (current + direction + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      acceptSuggestion(suggestions[selectedSuggestion].text, event.key === ' ');
    } else if (event.key === 'Escape') {
      setSuggestions([]);
    }
  };

  return (
    <Stack spacing={1}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="caption">লেখার ভাষা</Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={language}
          onChange={(_, nextLanguage: InputLanguage | null) => {
            if (nextLanguage) {
              setLanguage(nextLanguage);
              setWordRange(null);
            }
          }}
          aria-label="Body input language"
        >
          <ToggleButton value="bn" aria-label="Bengali input">বাংলা</ToggleButton>
          <ToggleButton value="en" aria-label="English input">English</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      <TextField
        label="Body"
        value={value}
        onChange={event => {
          onChange(event.target.value);
          setWordRange(language === 'bn'
            ? getWordAtCursor(event.target.value, event.target.selectionStart ?? event.target.value.length)
            : null);
        }}
        onKeyDown={handleKeyDown}
        multiline
        rows={10}
        fullWidth
        inputRef={inputRef}
        inputProps={{ maxLength }}
        helperText={
          <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
            <span>
              {language === 'bn'
                ? 'ইংরেজি অক্ষরে লিখুন; শব্দের সাজেশন Google Input Tools-এ পাঠানো হয়।'
                : 'English input'}
            </span>
            <span>{value.length}/{maxLength}</span>
          </Box>
        }
      />

      {loading && <Typography variant="caption" aria-live="polite">বাংলা সাজেশন খোঁজা হচ্ছে…</Typography>}
      {error && <Alert severity="error">{error}</Alert>}
      {suggestions.length > 0 && (
        <Box role="listbox" aria-label="লেখার সাজেশন" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="caption" sx={{ width: '100%' }}>Alt+Enter keeps the word in English</Typography>
          {suggestions.map((suggestion, index) => (
            <Button
              key={`${suggestion.text}-${index}`}
              size="small"
              role="option"
              aria-selected={selectedSuggestion === index}
              onMouseDown={event => event.preventDefault()}
              onClick={() => acceptSuggestion(suggestion.text)}
              variant={selectedSuggestion === index ? 'contained' : 'outlined'}
            >
              {suggestion.keepEnglish ? `Keep English: ${suggestion.text}` : suggestion.text}
            </Button>
          ))}
        </Box>
      )}
    </Stack>
  );
}

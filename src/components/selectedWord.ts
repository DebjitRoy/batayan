export interface WordRange {
  start: number;
  end: number;
  word: string;
  query?: string;
}

// Approximate the Roman spelling expected by English-to-Bengali input tools.
const sounds: Record<string, string> = {
  অ: 'o', আ: 'a', ই: 'i', ঈ: 'ee', উ: 'u', ঊ: 'oo', ঋ: 'ri', এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou',
  'া': 'a', 'ি': 'i', 'ী': 'ee', 'ু': 'u', 'ূ': 'oo', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  'ং': 'ng', 'ঃ': 'h', 'ঁ': 'n', 'ৎ': 't'
};
const consonants: Record<string, string> = {
  ক: 'k', খ: 'kh', গ: 'g', ঘ: 'gh', ঙ: 'ng', চ: 'ch', ছ: 'chh', জ: 'j', ঝ: 'jh', ঞ: 'n',
  ট: 't', ঠ: 'th', ড: 'd', ঢ: 'dh', ণ: 'n', ত: 't', থ: 'th', দ: 'd', ধ: 'dh', ন: 'n',
  প: 'p', ফ: 'ph', ব: 'b', ভ: 'bh', ম: 'm', য: 'j', র: 'r', ল: 'l', শ: 'sh', ষ: 'sh',
  স: 's', হ: 'h', 'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y'
};

function romanize(word: string) {
  const letters = word.normalize().replace(/ড়/g, 'ড়').replace(/ঢ়/g, 'ঢ়').replace(/য়/g, 'য়');
  let spelling = '';
  for (let i = 0; i < letters.length; i++) {
    const letter = letters[i];
    spelling += consonants[letter] ?? sounds[letter] ?? '';
    if (consonants[letter] && consonants[letters[i + 1]]) spelling += 'o';
  }
  return spelling;
}

export function selectedWord(text: string, start: number, end: number): WordRange | null {
  const selection = text.slice(start, end);
  const word = selection.trim();
  const bengali = /^[অ-হড়ঢ়য়ৎ][অ-হড়ঢ়য়ৎা-ৌংঃঁ়্\u200c\u200d]*$/u.test(word);
  if (!bengali && !/^[a-z]+$/i.test(word)) return null;
  start += selection.indexOf(word);
  end = start + word.length;
  if (/[\p{L}\p{M}\p{N}_]/u.test((text[start - 1] ?? '') + (text[end] ?? ''))) return null;
  const prefix = text.slice(0, start);
  if (/(?:https?:\/\/|www\.)\S*$|\{\w*$/i.test(prefix) || /^https?:\/\//i.test(text.slice(start))) return null;
  const query = bengali ? romanize(word) : word;
  return query ? { start, end, word, query } : null;
}

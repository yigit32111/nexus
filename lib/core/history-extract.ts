// Extra protection for information a topical ranking could overlook.
// Preserve the full original request if it needs an exact older turn.
export function needsVerbatimHistory(content: string) {
  return /[\d`{}<>@$€₺]|https?:|(?:^|\n)\s*(?:[-*+] |#{1,6} |\|)|(?:^|[^\p{L}])(?:not|never|without|must|only|except|cannot|don't|do not|always|remember|instead|correction|ignore|asla|değil\p{L}*|hariç|yalnızca|sadece|unutma|mutlaka|düzeltme|yerine|yapma|istemiyorum|olmasın|kullanma)(?!\p{L})/iu.test(
    content,
  );
}

// Keep an intact sentence containing the strongest match. Never join fragments
// across punctuation or claim that an excerpt is the entire original message.
export function sentenceRange(text: string, index: number) {
  if (index < 0 || index >= text.length) return;
  let start = index,
    end = index;
  const boundary = (i: number) =>
    text[i] === "\n" ||
    (/[.!?]/u.test(text[i]) &&
      (i + 1 === text.length || /\s/u.test(text[i + 1])));
  while (start > 0 && index - start < 360 && !boundary(start - 1)) start--;
  if (start > 0 && !boundary(start - 1)) return;
  while (end < text.length && end - start < 360 && !boundary(end)) end++;
  if (end < text.length && !boundary(end)) return;
  if (end < text.length) end++;
  if (end - start > 360) return;
  return { start, end };
}

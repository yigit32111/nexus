export function titleFrom(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 42) return clean || "Yeni sohbet";
  return clean.slice(0, 42).replace(/[\uD800-\uDBFF]$/, "") + "…";
}

export function titleForTurn(title: string, prompt: string) {
  if (title !== "Yeni sohbet" && title !== "Yeni çalışma") return title;
  return prompt.trim() ? titleFrom(prompt) : title;
}

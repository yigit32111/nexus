const MAX_DOCUMENT_LINES = 500;

function documentBlocks(text, structured = false) {
  if (typeof text !== "string" || !text.trim() || text.length > 24000) throw Error("Invalid document");
  const lines = text.split(/\r?\n/);
  if (lines.length > MAX_DOCUMENT_LINES) throw Error("Too many document lines");

  const blocks = [];
  let fence;
  for (const line of lines) {
    if (structured) {
      const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (marker) {
        if (!fence) fence = marker[1];
        else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
        blocks.push({ kind: "paragraph", text: line });
        continue;
      }
      if (!fence) {
        const heading = line.match(/^(#{1,6})[ \t]+(\S.*)$/);
        if (heading) {
          blocks.push({ kind: "heading", level: heading[1].length, text: heading[2] });
          continue;
        }
        const bullet = line.match(/^[-*+][ \t]+(\S.*)$/);
        if (bullet) {
          const previous = blocks[blocks.length - 1];
          if (previous?.kind === "list") previous.items.push(bullet[1]);
          else blocks.push({ kind: "list", items: [bullet[1]] });
          continue;
        }
      }
    }
    blocks.push({ kind: "paragraph", text: line });
  }
  return blocks;
}

module.exports = { documentBlocks, MAX_DOCUMENT_LINES };

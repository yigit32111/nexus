const { documentBlocks } = require("./document-blocks.cjs");

async function createDocx(text, title = "NEXUS Belgesi", structured = false) {
  const blocks = documentBlocks(text, structured);
  const { Document, HeadingLevel, Packer, Paragraph } = await import("docx");
  const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3,
    HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
  const children = [];
  if (structured) children.push(new Paragraph({ text: title.slice(0, 100), heading: HeadingLevel.TITLE }));
  for (const block of blocks) {
    if (block.kind === "list") {
      for (const text of block.items) children.push(new Paragraph({ text, bullet: { level: 0 } }));
    } else {
      const heading = block.kind === "heading" ? levels[block.level - 1] : undefined;
      children.push(new Paragraph({ text: block.text, heading }));
    }
  }
  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}

module.exports = { createDocx };

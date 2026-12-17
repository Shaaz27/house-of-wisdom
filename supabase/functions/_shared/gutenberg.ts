// Turns a Project Gutenberg plain-text file into just the book: no licence header or footer,
// no producer credits. Shared by the book-file Edge Function and its tests. No imports.

export function cleanGutenberg(raw: string): string {
  let t = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const start = t.match(/^\*{3} ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/im);
  if (start && start.index! < 40000) t = t.slice(start.index! + start[0].length);
  const end = t.match(/^\*{3} ?END OF (THE|THIS) PROJECT GUTENBERG[^\n]*$/im) || t.match(/^End of (the )?Project Gutenberg/im);
  if (end) t = t.slice(0, end.index);
  // Producer credits and e-mail addresses at the top are not part of the book.
  t = t.replace(/^\s*(Produced by|E-text prepared by|Transcribed by|This e-?text was prepared by)[^\n]*(\n[^\n]+)*\n/i, '');
  t = t.split('\n').filter((l) => !/[\w.+-]+@[\w-]+\.[\w.]+/.test(l)).join('\n');
  return t.trim() + '\n';
}

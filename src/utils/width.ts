/**
 * Display-width helpers shared by prompts and help output.
 * @internal
 */

/**
 * Split text into user-perceived characters (grapheme clusters), so an emoji,
 * a flag or a letter with a combining accent is handled as one character.
 */
export function graphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
      (s) => s.segment
    );
  }
  return Array.from(text); // code points: never splits a surrogate pair
}

/** Terminal columns of one grapheme: 2 for emoji and East Asian wide characters. */
export function graphemeWidth(grapheme: string): number {
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}|[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦\u{20000}-\u{3FFFD}]/u.test(
    grapheme
  )
    ? 2
    : 1;
}

/** Terminal columns of a string, ignoring ANSI colour sequences. */
export function stringWidth(text: string): number {
  // eslint-disable-next-line no-control-regex -- ANSI escape sequences have no width
  const plain = text.replace(/\x1b\[[0-9;]*m/g, '');
  let width = 0;
  for (const g of graphemes(plain)) width += graphemeWidth(g);
  return width;
}

/** Pad `text` with spaces to `width` terminal columns. */
export function padToWidth(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - stringWidth(text)));
}

/**
 * Word-wrap plain text to lines of at most `width` columns. Words wider than
 * `width` are broken between characters. Existing line breaks are kept.
 */
export function wrapText(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    let lineWidth = 0;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const wordWidth = stringWidth(word);
      if (lineWidth > 0 && lineWidth + 1 + wordWidth <= width) {
        line += ` ${word}`;
        lineWidth += 1 + wordWidth;
        continue;
      }
      if (lineWidth > 0) lines.push(line);
      line = '';
      lineWidth = 0;
      for (const g of graphemes(word)) {
        const w = graphemeWidth(g);
        if (lineWidth > 0 && lineWidth + w > width) {
          lines.push(line);
          line = '';
          lineWidth = 0;
        }
        line += g;
        lineWidth += w;
      }
    }
    lines.push(line);
  }
  return lines;
}

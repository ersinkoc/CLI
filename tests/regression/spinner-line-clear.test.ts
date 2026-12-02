/**
 * In a terminal the spinner redraws its line with `\r` only. A final message or an
 * updated text shorter than what was on the line left the tail of the old text
 * visible: the README's `spinner.start('Deploying...')` then `spin.succeed('Deployed!')`
 * ended as `✔ Deployed!...`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cli } from '../../src/cli.js';
import { spinnerPlugin } from '../../src/plugins/optional/spinner/index.js';

const ESC = String.fromCharCode(27);

/** What a terminal shows for `output`: `\r` returns to column 0, `ESC[2K` / `ESC[K` clear. */
function screen(output: string): string[] {
  const lines: string[] = [];
  let line = '';
  let col = 0;
  const control = new RegExp(`^${ESC}\\[([0-9;]*)([A-Za-z])`);
  for (let i = 0; i < output.length; i++) {
    const ch = output[i];
    if (ch === ESC) {
      const match = control.exec(output.slice(i));
      if (!match) continue;
      i += match[0].length - 1;
      if (match[2] === 'K') line = match[1] === '2' ? '' : line.slice(0, col);
      continue;
    }
    if (ch === '\n') {
      lines.push(line);
      line = '';
      col = 0;
    } else if (ch === '\r') {
      col = 0;
    } else {
      line = line.slice(0, col) + ch + line.slice(col + 1);
      col++;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

describe('spinner in a terminal clears the line it redraws', () => {
  const realIsTTY = process.stdout.isTTY;
  let output: string;

  beforeEach(() => {
    output = '';
    vi.stubEnv('NO_COLOR', '1');
    Object.defineProperty(process.stdout, 'isTTY', { value: true, configurable: true });
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    });
    vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      output += `${args.map(String).join(' ')}\n`;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    Object.defineProperty(process.stdout, 'isTTY', { value: realIsTTY, configurable: true });
  });

  it('succeed() with a shorter message leaves no trace of the spinner text', async () => {
    vi.useFakeTimers();
    const app = cli({ name: 'myapp', exitOnError: false }).use(spinnerPlugin());
    app.command('deploy').action(async ({ spinner }) => {
      const spin = spinner!.start('Deploying...');
      await vi.advanceTimersByTimeAsync(200);
      spin.succeed('Deployed!');
    });
    await app.runAsync(['deploy']);
    expect(screen(output)).toEqual(['✔ Deployed!']);
  });

  it('a shorter updated text replaces the old one', async () => {
    vi.useFakeTimers();
    const app = cli({ name: 'myapp', exitOnError: false }).use(spinnerPlugin());
    app.command('deploy').action(async ({ spinner }) => {
      const spin = spinner!.start('Deploying...');
      await vi.advanceTimersByTimeAsync(100);
      spin.text = 'Done';
      expect(screen(output)).toEqual(['⠙ Done']);
      spin.info();
    });
    await app.runAsync(['deploy']);
    expect(screen(output)).toEqual(['ℹ Done']);
  });
});

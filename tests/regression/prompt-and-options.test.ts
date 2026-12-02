/**
 * Regression tests for prompt input and option/argument handling fixed after 3.3.0.
 *
 * Every test here failed against 3.3.0.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { cli } from '../../src/cli.js';
import { parse } from '../../src/parser/index.js';
import { promptPlugin } from '../../src/plugins/optional/prompt/index.js';
import { validationPlugin } from '../../src/plugins/core/validation.js';
import type { ActionContext, CLIKernel, PromptUtils } from '../../src/types.js';

/** A PromptUtils reading from a fake TTY stdin; `send` emits key/paste chunks. */
function fakeTty(): {
  prompt: PromptUtils;
  send: (...chunks: string[]) => void;
  out: () => string;
} {
  const stdin = process.stdin as unknown as Record<string, unknown>;
  const keys = ['setRawMode', 'resume', 'pause', 'setEncoding'];
  const saved = keys.map((k) => [k, Object.getOwnPropertyDescriptor(stdin, k)] as const);
  for (const k of keys) {
    Object.defineProperty(stdin, k, { configurable: true, value: () => process.stdin });
  }
  let written = '';
  vi.spyOn(process.stdout, 'write').mockImplementation((s: string | Uint8Array) => {
    written += String(s);
    return true;
  });
  restore = () => {
    process.stdin.removeAllListeners('data');
    for (const [k, d] of saved) {
      if (d) Object.defineProperty(stdin, k, d);
      else delete stdin[k];
    }
  };
  let handler: ((data: unknown) => void) | undefined;
  promptPlugin().install({
    on: (_event: string, fn: (data: unknown) => void) => {
      handler = fn;
    },
  } as unknown as CLIKernel);
  const context: { prompt?: PromptUtils } = {};
  handler?.({ context });
  return {
    prompt: context.prompt!,
    send: (...chunks) => {
      for (const chunk of chunks) process.stdin.emit('data', chunk);
    },
    out: () => written,
  };
}

let restore: (() => void) | undefined;
afterEach(() => {
  restore?.();
  restore = undefined;
  vi.restoreAllMocks();
});

describe('input prompt', () => {
  it('accepts pasted text, emoji and a paste ending in a line break', async () => {
    const tty = fakeTty();
    const pasted = tty.prompt.input({ message: 'Name?' });
    tty.send('hello world', '\r');
    expect(await pasted).toBe('hello world');

    const emoji = tty.prompt.input({ message: 'Name?' });
    tty.send('a', '😀', '\r');
    expect(await emoji).toBe('a😀');

    const withEnter = tty.prompt.input({ message: 'Name?' });
    tty.send('abc\r');
    expect(await withEnter).toBe('abc');
  });

  it('backspace removes a whole character (emoji, combining accent)', async () => {
    const tty = fakeTty();
    const answer = tty.prompt.input({ message: 'Name?' });
    tty.send('x😀', '\x7f', 'é', '\x7f', '\r');
    expect(await answer).toBe('x');
  });

  it('shows an error thrown by validate and asks again', async () => {
    const tty = fakeTty();
    const answer = tty.prompt.input({
      message: 'Name?',
      validate: (v) => {
        if (v === 'bad') throw new Error('not allowed');
        return true;
      },
    });
    expect(() => tty.send('bad', '\r')).not.toThrow();
    tty.send('ok', '\r');
    expect(await answer).toBe('ok');
    expect(tty.out()).toContain('not allowed');
  });
});

describe('variadic arguments', () => {
  it('run validate and coerce for each item', () => {
    const validate = (v: unknown) => (String(v).endsWith('.ts') ? true : 'must be a .ts file');
    expect(
      parse(['a.ts', 'b.js'], [{ name: 'files', variadic: true, validate }], []).errors
    ).toEqual(['Argument files: must be a .ts file']);

    const coerce = (s: string) => {
      if (!/^\d+$/.test(s)) throw new Error('bad');
      return Number(s);
    };
    const ids = parse(['1', 'x'], [{ name: 'ids', variadic: true, coerce }], []);
    expect(ids.errors).toEqual(['Failed to coerce argument ids: "x"']);
    expect(ids.args.ids).toEqual([1, 'x']);
  });

  it('validationPlugin validates each item', async () => {
    const seen: unknown[] = [];
    const app = cli({ name: 't', exitOnError: false }).use(validationPlugin());
    app
      .command('lint')
      .argument('<files...>')
      .action(() => {});
    app.commands.get('lint')!.arguments[0].validate = (v) => {
      seen.push(v);
      return true;
    };
    await app.runAsync(['lint', 'a.ts', 'b.ts']);
    expect(seen).not.toContainEqual(['a.ts', 'b.ts']);
  });
});

describe('repeated object options', () => {
  it('merge their key=value pairs', () => {
    const defs = [{ name: 'define', alias: 'D', type: 'object' as const }];
    expect(parse(['-D', 'a=1', '--define', 'b=2', '-Dc=3'], [], defs).options.define).toEqual({
      a: '1',
      b: '2',
      c: '3',
    });
    const merged = parse(['-D', '__proto__=1', '-D', 'b=2'], [], defs).options.define as object;
    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
  });
});

describe('.option("--no-x")', () => {
  it('defaults x to true and sets it to false when given', async () => {
    const run = async (argv: string[]): Promise<Record<string, unknown>> => {
      let seen: ActionContext | undefined;
      const app = cli({ name: 't', exitOnError: false });
      app
        .command('build')
        .option('--no-cache', 'Disable cache')
        .action((ctx) => {
          seen = ctx;
        });
      await app.runAsync(['build', ...argv]);
      return seen!.options;
    };
    expect((await run([])).cache).toBe(true);
    expect((await run(['--no-cache'])).cache).toBe(false);
  });
});

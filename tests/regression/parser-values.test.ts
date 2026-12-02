/**
 * Regression tests for parser value handling fixed after 3.3.0.
 *
 * Every test here failed against 3.3.0.
 */

import { describe, it, expect, vi } from 'vitest';
import { cli } from '../../src/cli.js';
import { ValidationError } from '../../src/errors/cli-error.js';
import { parse, tokenize, TokenType } from '../../src/parser/index.js';
import type { ActionContext } from '../../src/types.js';

describe('required variadic arguments', () => {
  it('reports a missing <files...> when no value is given', () => {
    const defs = [{ name: 'files', required: true, variadic: true }];
    expect(parse([], defs, []).errors).toEqual(['Missing required argument: files']);
    expect(parse(['dest'], [{ name: 'dest', required: true }, ...defs], []).errors).toEqual([
      'Missing required argument: files',
    ]);
    expect(parse(['a'], defs, []).errors).toEqual([]);
    expect(parse([], [{ ...defs[0], default: ['.'] }], []).args.files).toEqual(['.']);
    expect(parse([], [{ name: 'files', required: false, variadic: true }], []).errors).toEqual([]);
  });

  it('does not run the action without the required values', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const action = vi.fn();
    const app = cli({ name: 't', exitOnError: false });
    app.command('copy').argument('<files...>').action(action);
    await expect(app.runAsync(['copy'])).rejects.toBeInstanceOf(ValidationError);
    expect(action).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

describe('number coercion rejects non-numeric text', () => {
  const opt = [{ name: 'n', type: 'number' as const }];

  it('options', () => {
    expect(parse(['--n', '3000abc'], [], opt).errors).toEqual([
      'Option --n expects a number, got "3000abc"',
    ]);
    expect(parse(['--n', ' '], [], opt).errors).toHaveLength(1);
    expect(parse(['--n', '1e3'], [], opt).options.n).toBe(1000);
    expect(parse(['--n', '-5'], [], opt).options.n).toBe(-5);
  });

  it('arguments and variadic arguments', () => {
    expect(parse(['12px'], [{ name: 'w', type: 'number' }], []).errors).toEqual([
      'Argument w expects a number, got "12px"',
    ]);
    const variadic = parse(['1', 'abc', '3'], [{ name: 'n', type: 'number', variadic: true }], []);
    expect(variadic.errors).toEqual(['Argument n expects a number, got "abc"']);
    expect(variadic.args.n).toEqual([1, 'abc', 3]);
  });
});

describe('a lone "-" is a value', () => {
  it('is tokenized as an argument', () => {
    expect(tokenize(['-'])[0].type).toBe(TokenType.Argument);
    expect(tokenize(['-x'])[0].type).toBe(TokenType.Option);
  });

  it('works as a positional argument and as an option value', async () => {
    expect(parse(['-'], [{ name: 'file', required: true }], [], true)).toMatchObject({
      args: { file: '-' },
      errors: [],
      unknown: [],
    });
    let seen: ActionContext | undefined;
    const app = cli({ name: 't', exitOnError: false, strict: true });
    app
      .command('cat')
      .argument('<file>')
      .option('-o, --out <path>')
      .action((ctx) => {
        seen = ctx;
      });
    await app.runAsync(['cat', '-', '--out', '-']);
    expect(seen?.args).toEqual({ file: '-' });
    expect(seen?.options).toEqual({ out: '-' });
  });
});

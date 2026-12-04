/**
 * Regression tests for defects fixed after 3.4.4: an `option()` setting passed
 * as `undefined` (forwarded unset by a wrapper) erased what the flags string
 * declared. Each `undefined` case failed against 3.4.4.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import { cli } from '../../src/cli.js';
import type { OptionDef } from '../../src/types.js';

afterEach(() => {
  vi.restoreAllMocks();
});

async function portFrom(
  settings: Partial<OptionDef>,
  argv: string[],
  global = false
): Promise<unknown> {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  let seen: unknown = 'not run';
  const app = cli('app');
  if (global) app.option('-p, --port <number>', 'Port', settings);
  const serve = app.command('serve');
  if (!global) serve.option('-p, --port <number>', 'Port', settings);
  serve.action(({ options }) => {
    seen = options.port;
  });
  await app.runAsync(['serve', ...argv]);
  return seen;
}

describe('option() settings passed as undefined', () => {
  it('keep the alias and type declared by the flags (command option)', async () => {
    const settings = { default: 3000, alias: undefined, type: undefined };
    expect(await portFrom(settings, ['-p', '8080'])).toBe(8080);
    expect(await portFrom(settings, ['--port', '8080'])).toBe(8080);
    expect(await portFrom(settings, [])).toBe(3000);
  });

  it('keep the alias and type declared by the flags (global option)', async () => {
    const settings = { default: 3000, alias: undefined, type: undefined };
    expect(await portFrom(settings, ['-p', '8080'], true)).toBe(8080);
    expect(await portFrom(settings, ['--port', '8080'], true)).toBe(8080);
  });

  it('defined settings still override the flags', async () => {
    expect(await portFrom({ type: 'string' }, ['--port', '8080'])).toBe('8080');
    expect(await portFrom({ alias: 'P' }, ['-P', '8080'])).toBe(8080);
  });
});

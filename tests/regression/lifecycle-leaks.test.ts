/**
 * Regression tests: resources a plugin or prompt registers must not outlive it.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CLIKernelImpl } from '../../src/kernel.js';
import { promptPlugin } from '../../src/plugins/optional/prompt/index.js';
import type { PromptUtils } from '../../src/types.js';

describe('CLIKernel.unregister removes the listeners the plugin installed', () => {
  it('a plugin handler no longer fires after unregister; other listeners stay', async () => {
    const kernel = new CLIKernelImpl();
    let outside = 0;
    let fired = 0;
    kernel.on('evt', () => {
      outside++;
    });
    kernel.register({
      name: 'p',
      version: '1.0.0',
      install(k) {
        k.on('evt', () => {
          fired++;
        });
      },
    });
    await kernel.emit('evt', {});
    kernel.unregister('p');
    await kernel.emit('evt', {});
    expect(fired).toBe(1);
    expect(outside).toBe(2);
  });

  it('a plugin whose install throws leaves no listener behind', async () => {
    const kernel = new CLIKernelImpl();
    let fired = 0;
    expect(() =>
      kernel.register({
        name: 'bad',
        version: '1.0.0',
        install(k) {
          k.on('evt', () => {
            fired++;
          });
          throw new Error('install failed');
        },
      })
    ).toThrow('install failed');
    await kernel.emit('evt', {});
    expect(fired).toBe(0);
  });
});

describe('prompt.editor removes its temp file on every outcome', () => {
  const dirs: string[] = [];
  const base = tmpdir();
  const env = { TMPDIR: process.env.TMPDIR, EDITOR: process.env.EDITOR };
  const restore = (key: 'TMPDIR' | 'EDITOR'): void => {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  };

  afterEach(() => {
    restore('TMPDIR');
    restore('EDITOR');
    vi.restoreAllMocks();
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  async function leftovers(editor: string): Promise<number> {
    const dir = mkdtempSync(join(base, 'cli-editor-'));
    dirs.push(dir);
    process.env.TMPDIR = dir;
    process.env.EDITOR = editor;
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const kernel = new CLIKernelImpl();
    kernel.register(promptPlugin());
    const context: { prompt?: PromptUtils } = {};
    await kernel.emit('command:before', { command: {}, context });
    await context.prompt!.editor({ message: 'Edit' }).catch(() => undefined);
    return readdirSync(dir).length;
  }

  it.runIf(process.platform !== 'win32')('editor exiting 0 (control)', async () => {
    expect(await leftovers('true')).toBe(0);
  });

  it.runIf(process.platform !== 'win32')('editor exiting non-zero', async () => {
    expect(await leftovers('false')).toBe(0);
  });

  it('editor that cannot be started', async () => {
    expect(await leftovers(join(base, 'no-such-editor-binary'))).toBe(0);
  });
});

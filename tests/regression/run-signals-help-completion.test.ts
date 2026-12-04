/**
 * Regression tests for plugin init errors, signal teardown, zsh completion
 * specs and help layout, fixed after 3.4.0.
 *
 * Every test here failed against 3.4.0.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { cli } from '../../src/cli.js';
import { CLIError } from '../../src/errors/cli-error.js';
import { helpPlugin } from '../../src/plugins/core/help.js';
import { generateZshCompletion } from '../../src/plugins/optional/completion/index.js';
import type { CLIPlugin } from '../../src/types.js';

afterEach(() => {
  vi.restoreAllMocks();
});

/** Terminal columns: emoji and CJK ideographs are two wide */
function stringWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += /\p{Extended_Pictographic}|[\u3000-\u9fff]/u.test(ch) ? 2 : 1;
  return width;
}

function deferred<T = void>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('plugin onInit errors', () => {
  it('go through the error handler and exit code instead of an unhandled rejection', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const handled: string[] = [];
    const app = cli({ name: 'x', errorHandler: (e) => void handled.push(e.message) });
    app.use({
      name: 'broken',
      version: '1.0.0',
      install() {},
      onInit() {
        throw new CLIError('init failed', 'INIT', 4);
      },
    });
    const action = vi.fn();
    app.command('go').action(action);

    await app.runAsync(['go']);

    expect(handled).toEqual(['init failed']);
    expect(exit).toHaveBeenCalledWith(4);
    expect(action).not.toHaveBeenCalled();
  });
});

describe('SIGINT / SIGTERM while a command runs', () => {
  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const)('%s runs command:after and onDestroy once, then exits %i', async (signal, code) => {
    const log: string[] = [];
    const exited = deferred<number>();
    vi.spyOn(process, 'exit').mockImplementation(((c: number) => {
      log.push(`exit ${c}`);
      exited.resolve(c);
    }) as never);
    const plugin: CLIPlugin = {
      name: 'probe',
      version: '1.0.0',
      install(kernel) {
        kernel.on('command:after', (event) => {
          log.push(`after ${String((event as { signal?: string }).signal)}`);
        });
      },
      onDestroy() {
        log.push('destroy');
      },
    };
    const started = deferred();
    const release = deferred();
    const app = cli({ name: 't' }).use(plugin);
    app.command('wait').action(async () => {
      started.resolve();
      await release.promise;
      log.push('action done');
    });
    const listeners = process.listenerCount(signal);

    const run = app.runAsync(['wait']);
    await started.promise;
    process.emit(signal, signal);
    expect(await exited.promise).toBe(code);
    release.resolve();
    await run;

    expect(log).toEqual([`after ${signal}`, 'destroy', `exit ${code}`, 'action done']);
    expect(process.listenerCount(signal)).toBe(listeners);
  });

  it('reports command:after and onDestroy failures during teardown and still exits', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const exited = deferred<number>();
    vi.spyOn(process, 'exit').mockImplementation(((c: number) => exited.resolve(c)) as never);
    const destroyed: string[] = [];
    const started = deferred();
    const release = deferred();
    const app = cli({ name: 't' })
      .use({
        name: 'first',
        version: '1.0.0',
        install() {},
        onDestroy() {
          destroyed.push('first');
        },
      })
      .use({
        name: 'broken',
        version: '1.0.0',
        install(kernel) {
          kernel.on('command:after', () => {
            throw new Error('after failed');
          });
        },
        onDestroy() {
          throw new Error('destroy failed');
        },
      });
    app.command('wait').action(async () => {
      started.resolve();
      await release.promise;
    });
    const run = app.runAsync(['wait']);
    await started.promise;
    process.emit('SIGINT', 'SIGINT');
    expect(await exited.promise).toBe(130);
    release.resolve();
    await run;

    expect(destroyed).toEqual(['first']);
    expect(consoleError).toHaveBeenCalledWith(
      '[@oxog/cli] command:after failed during signal teardown:',
      expect.objectContaining({ message: 'after failed' })
    );
    expect(consoleError).toHaveBeenCalledWith(
      '[@oxog/cli] Plugin "broken" failed:',
      expect.objectContaining({ message: 'destroy failed' })
    );
  });

  it('installs no listeners with handleSignals: false', async () => {
    const started = deferred();
    const release = deferred();
    const app = cli({ name: 't', handleSignals: false });
    app.command('wait').action(async () => {
      started.resolve();
      await release.promise;
    });
    const listeners = process.listenerCount('SIGINT');
    const run = app.runAsync(['wait']);
    await started.promise;
    expect(process.listenerCount('SIGINT')).toBe(listeners);
    release.resolve();
    await run;
  });
});

/** Decode one single-quoted zsh word and split an `_arguments` option spec. */
function optionSpec(line: string): { name: string; description: string } {
  let word = '';
  const text = line.trim().replace(/ \\$/, '');
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "'") {
      const end = text.indexOf("'", i + 1);
      word += text.slice(i + 1, end);
      i = end;
    } else if (text[i] === '\\') {
      word += text[++i];
    } else {
      word += text[i];
    }
  }
  const spec = /^(?:\([^)]*\))?((?:\\.|[^[])+)\[((?:\\.|[^\]])*)\]/.exec(word)!;
  const unescape = (s: string): string => s.replace(/\\(.)/g, '$1');
  return { name: unescape(spec[1]), description: unescape(spec[2]) };
}

describe('zsh completion', () => {
  it('escapes [ ] : in specs, splits aliased options, completes nested commands and aliases', () => {
    const app = cli('myapp');
    app
      .command('build')
      .alias('b')
      .option('-f, --force', 'Level [1-3]: force')
      .option('--debug', 'Internal', { hidden: true });
    app.command('db').command('migrate').alias('m').option('--dry', 'Dry run');
    const script = generateZshCompletion(app);
    const specs = script
      .split('\n')
      .filter((l) => /^\s+'(\(|-)/.test(l))
      .map(optionSpec);

    expect(specs).toContainEqual({ name: '-f', description: 'Level [1-3]: force' });
    expect(specs).toContainEqual({ name: '--force', description: 'Level [1-3]: force' });
    expect(specs).toContainEqual({ name: '--dry', description: 'Dry run' });
    expect(script).not.toContain('--debug');
    expect(script).toContain("'build'|'b') _myapp__build ;;");
    expect(script).toContain("'migrate'|'m') _myapp__db__migrate ;;");
  });
});

describe('help output', () => {
  const columns = Object.getOwnPropertyDescriptor(process.stdout, 'columns');
  afterEach(() => {
    if (columns) Object.defineProperty(process.stdout, 'columns', columns);
    else delete (process.stdout as { columns?: number }).columns;
  });

  async function help(argv: string[]): Promise<string[]> {
    Object.defineProperty(process.stdout, 'columns', { configurable: true, value: 40 });
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void out.push(a.join(' ')));
    const app = cli({ name: 'myapp', exitOnError: false, plugins: [helpPlugin()] });
    app.option('--token <t>', 'Token', { hidden: true });
    app
      .command('build')
      .describe('Compile every source file, then minify 🚀🚀 and 漢字漢字漢字 bundles')
      .example('myapp build --watch')
      .option('--watch', 'Rebuild whenever a source file changes on disk');
    app.command('debug').hidden();
    await app.runAsync(argv).catch(() => undefined);
    return out.join('\n').split('\n');
  }

  it('wraps to the terminal width, counting emoji and CJK as two columns', async () => {
    for (const argv of [['--help'], ['build', '--help']]) {
      const lines = await help(argv);
      expect(lines.filter((l) => stringWidth(l) > 40)).toEqual([]);
    }
  });

  it('leaves out hidden options and commands, and prints examples', async () => {
    const appHelp = (await help(['--help'])).join('\n');
    expect(appHelp).not.toMatch(/--token|debug/);
    const commandHelp = (await help(['build', '--help'])).join('\n');
    expect(commandHelp).toContain('Examples:\n  myapp build --watch');
  });
});

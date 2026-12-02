/**
 * README examples, verbatim. Every ```typescript block of README.md is reproduced
 * below between `README` markers (the `import` statements are hoisted to the top of
 * this file and point at the package source) and run. Names the examples take for
 * granted (`deploy`) are declared just before each block.
 *
 * Nothing runs as a child process: stdout / stderr are captured, `process.exit` is
 * replaced by a spy that throws, `process.argv` is set for `app.run()`, and colour
 * output is pinned with NO_COLOR / FORCE_COLOR.
 *
 * The drift guard at the bottom fails when the README changes without this file, and
 * checks that every name a README block imports is exported by the entry it is
 * imported from.
 */
/* eslint-disable @typescript-eslint/restrict-template-expressions, @typescript-eslint/no-floating-promises -- README examples: `args` values are `unknown`, and the Quick Start calls `app.run()` without awaiting it */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { cli, CLIImplementation } from '../../src/index.js';
import { ExitRequest, HelpRequestedExit, VersionRequestedExit } from '../../src/index.js';
import type { CLIPlugin, CommandBeforeEvent } from '../../src/index.js';
import type {
  MaybePromise,
  DeepPartial,
  DeepReadonly,
  Unsubscribe,
  JsonValue,
  EventMap,
} from '../../src/index.js';
import { Emitter, createEmitter } from '../../src/index.js';
import {
  colorPlugin,
  spinnerPlugin,
  loggerPlugin,
  createPigment,
} from '../../src/plugins/index.js';

class ExitCalled extends Error {
  constructor(readonly code: number | string | null | undefined) {
    super(`process.exit(${String(code)})`);
  }
}

let stdout: string;
let logs: string[];
let errors: string[];
let exit: ReturnType<typeof vi.fn>;
const realArgv = process.argv;
const realIsTTY = process.stdout.isTTY;

const format = (args: unknown[]): string => args.map(String).join(' ');

beforeEach(() => {
  stdout = '';
  logs = [];
  errors = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
    stdout += String(chunk);
    return true;
  });
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    logs.push(format(args));
  });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(format(args));
  });
  exit = vi.fn((code?: number | string | null) => {
    throw new ExitCalled(code);
  });
  vi.spyOn(process, 'exit').mockImplementation(exit as unknown as typeof process.exit);
  // Plain output unless a test asks for colour; the spinner takes its non-TTY path
  vi.stubEnv('NO_COLOR', '1');
  vi.stubEnv('FORCE_COLOR', '');
  Object.defineProperty(process.stdout, 'isTTY', { value: false, configurable: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  process.argv = realArgv;
  Object.defineProperty(process.stdout, 'isTTY', { value: realIsTTY, configurable: true });
});

/** Run the README block, then return the promise of the `app.run()` it started. */
function capturingRun(): { promise: () => Promise<void> } {
  const run = vi.spyOn(CLIImplementation.prototype, 'run');
  return {
    promise: () => {
      expect(run).toHaveBeenCalledTimes(1);
      return run.mock.results[0].value as Promise<void>;
    },
  };
}

const ESC = String.fromCharCode(27);
const stripAnsi = (text: string) => text.replace(new RegExp(`${ESC}\\[[0-9;]*m`, 'g'), '');

describe('README examples', () => {
  it('Quick Start (`myapp greet Ada --loud`)', async () => {
    process.argv = ['node', 'myapp', 'greet', 'Ada', '--loud'];
    const run = capturingRun();
    // README:begin
    const app = cli('myapp').version('1.0.0').describe('My awesome CLI application');

    app
      .command('greet')
      .describe('Greet someone')
      .argument('<name>', 'Name of the person to greet')
      .option('--loud', 'Shout the greeting')
      .action(({ args, options }) => {
        const message = `Hello, ${args.name}!`;
        console.log(options.loud ? message.toUpperCase() : message);
      });

    app.run();
    // README:end
    await run.promise();
    expect(logs).toEqual(['HELLO, ADA!']);
    expect(errors).toEqual([]);
    expect(exit).not.toHaveBeenCalled();

    // Without --loud, and the generated help / version
    await app.runAsync(['greet', 'Ada']);
    expect(logs.at(-1)).toBe('Hello, Ada!');
    logs.length = 0;
    await expect(app.runAsync(['--version'])).rejects.toThrow(new ExitCalled(0));
    expect(logs).toEqual(['1.0.0']);
    logs.length = 0;
    await expect(app.runAsync(['greet'])).rejects.toThrow(new ExitCalled(1));
    expect(errors).toEqual(['Missing required argument: name', 'Validation failed']);
  });

  it('Plugins (`myapp deploy`)', async () => {
    const deploy = vi.fn(async () => {});
    // README:begin
    const app = cli('myapp')
      .use(colorPlugin()) // Beautiful colored output
      .use(spinnerPlugin()) // Loading spinners
      .use(loggerPlugin()); // Structured logging

    app
      .command('deploy')
      .describe('Deploy to production')
      .action(async ({ spinner, logger }) => {
        // Plugin-provided context fields are optional in the types: `!` asserts the plugin is installed
        const spin = spinner!.start('Deploying...');
        logger!.info('Starting deployment...');

        await deploy();

        spin.succeed('Deployed!');
        logger!.info('Deployment complete!');
      });
    // README:end
    await app.runAsync(['deploy']);
    expect(deploy).toHaveBeenCalledTimes(1);
    // Not a terminal: the spinner prints its text once, then the result line
    expect(stdout).toBe('Deploying......\n');
    expect(logs).toEqual([
      '[INFO] Starting deployment...',
      '✔ Deployed!',
      '[INFO] Deployment complete!',
    ]);
    expect(errors).toEqual([]);
  });

  it('Built-in Foundations', () => {
    // README:begin
    // Type utilities (built-in)

    // Event emitter (built-in)

    // Terminal styling (built-in chainable API)

    const pigment = createPigment();
    console.log(pigment.red.bold('Error!'));
    // README:end
    expect(logs).toEqual(['Error!']);
    expect(createPigment({ forceColor: true }).red.bold('Error!')).toBe(
      `${ESC}[31m${ESC}[1mError!${ESC}[0m`,
    );

    // The names the block imports
    const emitter = createEmitter<{ ping: number }>();
    expect(emitter).toBeInstanceOf(Emitter);
    const seen: number[] = [];
    const off = emitter.on('ping', (n) => {
      seen.push(n);
    });
    expectTypeOf(off).toEqualTypeOf<Unsubscribe>();
    emitter.emit('ping', 1);
    off();
    emitter.emit('ping', 2);
    expect(seen).toEqual([1]);
    expectTypeOf<MaybePromise<number>>().toEqualTypeOf<number | Promise<number>>();
    expectTypeOf<DeepPartial<{ a: { b: number } }>>().toEqualTypeOf<{ a?: { b?: number } }>();
    expectTypeOf<DeepReadonly<{ a: { b: number } }>>().toEqualTypeOf<{
      readonly a: { readonly b: number };
    }>();
    expectTypeOf<{ a: [1, 'x', null] }>().toMatchTypeOf<JsonValue>();
    expectTypeOf<{ ping: [number] }>().toMatchTypeOf<EventMap>();
  });

  it('Using Terminal Styling (`myapp status`)', async () => {
    // README:begin
    const app = cli('myapp').use(colorPlugin());

    app.command('status').action(({ pigment, color }) => {
      // Built-in pigment chainable API (recommended)
      console.log(pigment!.red.bold('Error!'));
      console.log(pigment!.green.italic('Success!'));
      console.log(pigment!.hex('#ff6600').underline('Custom color'));

      // Legacy API (backward compatible)
      console.log(color!.red('Error'));
      console.log(color!.green('Success'));
    });
    // README:end
    const plain = ['Error!', 'Success!', 'Custom color', 'Error', 'Success'];
    await app.runAsync(['status']);
    expect(logs).toEqual(plain);

    logs.length = 0;
    vi.stubEnv('NO_COLOR', '');
    vi.stubEnv('FORCE_COLOR', '1');
    await app.runAsync(['status']);
    expect(logs.map(stripAnsi)).toEqual(plain);
    expect(logs[0]).toBe(`${ESC}[31m${ESC}[1mError!${ESC}[0m`);
    expect(logs[2]).toBe(`${ESC}[38;5;208m${ESC}[4mCustom color${ESC}[0m`);
    expect(logs[3]).toBe(`${ESC}[31mError${ESC}[0m`);
  });

  it('Using the Event System', async () => {
    // README:begin
    const auditPlugin: CLIPlugin = {
      name: 'audit',
      version: '1.0.0',
      install(kernel) {
        // Subscribe to events
        kernel.on('command:before', (data) => {
          const { command } = data as CommandBeforeEvent;
          console.log('Running command:', command.name);
        });
      },
    };

    const app = cli('myapp').use(auditPlugin);
    // README:end
    app.command('build').action(() => {
      console.log('building');
    });
    await app.runAsync(['build']);
    expect(logs).toEqual(['Running command: build', 'building']);
  });

  it('Library Mode', async () => {
    // README:begin
    const app = cli({
      name: 'myapp',
      exitOnError: false, // Don't call process.exit()
    });
    app.command('build').action(() => {});

    try {
      await app.runAsync(['--help']);
    } catch (error) {
      if (error instanceof HelpRequestedExit) {
        // Help was displayed, handle gracefully
      } else if (error instanceof ExitRequest) {
        // Version or other clean exit
      } else {
        // Actual error
        console.error(error);
      }
    }
    // README:end
    expect(exit).not.toHaveBeenCalled();
    expect(errors).toEqual([]);
    expect(logs.join('\n')).toMatch(/Usage:[\s\S]*build/);

    // The branches the example tells apart
    await expect(app.runAsync(['--help'])).rejects.toBeInstanceOf(HelpRequestedExit);
    const version = app.runAsync(['--version']);
    await expect(version).rejects.toBeInstanceOf(VersionRequestedExit);
    await expect(version).rejects.toBeInstanceOf(ExitRequest);
    const unknown = await app.runAsync(['nope']).catch((error: unknown) => error);
    expect(unknown).toBeInstanceOf(Error);
    expect(unknown).not.toBeInstanceOf(ExitRequest);
    expect(exit).not.toHaveBeenCalled();
  });
});

describe('README drift guard', () => {
  const readme = readFileSync(resolve(process.cwd(), 'README.md'), 'utf8');
  const source = readFileSync(resolve(process.cwd(), 'tests/readme/readme-examples.test.ts'), 'utf8');
  const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript)\n([\s\S]*?)```/g)].map(
    (m) => m[1],
  );
  /** `import` statements of the package (they are hoisted to the top of this file). */
  const IMPORT = /^import (?:type )?(?:\{[^}]*\}|[\w, ]+(?:\{[^}]*\})?) from '(@oxog\/cli[^']*)';$/gm;
  const normalize = (text: string) => text.replace(IMPORT, '').replace(/\s+/g, ' ').trim();
  /** README blocks that are not code to run, each with the reason (none so far). */
  const FRAGMENTS = new Map<string, string>();
  /** Every README import of the package, in order. */
  const README_IMPORTS = [
    "import { cli } from '@oxog/cli';",
    "import { cli } from '@oxog/cli';",
    "import { colorPlugin, spinnerPlugin, loggerPlugin } from '@oxog/cli/plugins';",
    'import type { MaybePromise, DeepPartial, DeepReadonly, Unsubscribe, JsonValue, EventMap, } from \'@oxog/cli\';',
    "import { Emitter, createEmitter } from '@oxog/cli';",
    "import { createPigment } from '@oxog/cli/plugins';",
    "import { cli } from '@oxog/cli';",
    "import { colorPlugin } from '@oxog/cli/plugins';",
    "import { cli, type CLIPlugin, type CommandBeforeEvent } from '@oxog/cli';",
    "import { cli, ExitRequest, HelpRequestedExit } from '@oxog/cli';",
  ];
  const imports = blocks.flatMap((block) =>
    [...block.matchAll(IMPORT)].map((m) => ({ text: m[0].replace(/\s+/g, ' '), from: m[1] })),
  );

  it('every README example is reproduced verbatim in this file', () => {
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map(
      (m) => normalize(m[1]),
    );
    const code = blocks.map(normalize).filter((text) => text !== '');
    expect(code.filter((text) => FRAGMENTS.has(text))).toEqual([...FRAGMENTS.keys()]);
    for (const text of code) {
      if (!FRAGMENTS.has(text)) expect(reproduced, text.slice(0, 60)).toContain(text);
    }
    expect(reproduced).toHaveLength(code.length - FRAGMENTS.size);
  });

  it('README imports of the package are the recorded ones', () => {
    expect(imports.map((i) => i.text)).toEqual(README_IMPORTS);
  });

  it('every value a README block imports is exported by that entry point', async () => {
    const entries: Record<string, Record<string, unknown>> = {
      '@oxog/cli': await import('../../src/index.js'),
      '@oxog/cli/plugins': await import('../../src/plugins/index.js'),
    };
    for (const { text, from } of imports) {
      const entry = entries[from];
      expect(entry, from).toBeDefined();
      if (text.startsWith('import type ')) continue;
      const names = /\{([^}]*)\}/.exec(text)![1].split(',').map((n) => n.trim());
      for (const name of names) {
        if (name === '' || name.startsWith('type ')) continue;
        expect(entry, `${name} from ${from}`).toHaveProperty(name);
      }
    }
  });
});

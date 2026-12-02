/**
 * Regression tests for prompt cancellation, the run() promise and nested
 * bash/fish completion, fixed after 3.4.1.
 *
 * Every test here failed against 3.4.1.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { cli } from '../../src/cli.js';
import { promptPlugin } from '../../src/plugins/optional/prompt/index.js';
import {
  generateBashCompletion,
  generateFishCompletion,
} from '../../src/plugins/optional/completion/index.js';
import type { CLIPlugin } from '../../src/types.js';

afterEach(() => {
  vi.restoreAllMocks();
});

function deferred<T = void>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('Ctrl+C in a prompt', () => {
  it('runs the SIGINT teardown and exits 130', async () => {
    const stdin = process.stdin as unknown as Record<string, unknown>;
    const keys = ['setRawMode', 'resume', 'pause', 'setEncoding'];
    const saved = keys.map((k) => [k, Object.getOwnPropertyDescriptor(stdin, k)] as const);
    for (const k of keys) {
      Object.defineProperty(stdin, k, { configurable: true, value: () => process.stdin });
    }
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      const log: string[] = [];
      vi.spyOn(process, 'exit').mockImplementation(((c: number) => {
        log.push(`exit ${c}`);
      }) as never);
      const probe: CLIPlugin = {
        name: 'probe',
        version: '1.0.0',
        install(kernel) {
          kernel.on('command:after', (event) => {
            log.push(`after ${String((event as { signal?: string }).signal)}`);
          });
        },
        onDestroy: () => {
          log.push('destroy');
        },
      };
      const asked = deferred();
      const app = cli({ name: 't', plugins: [promptPlugin(), probe] });
      app.command('ask').action(async ({ prompt }) => {
        const answer = prompt!.input({ message: 'Name?' });
        asked.resolve();
        await answer;
      });

      const run = app.runAsync(['ask']);
      await asked.promise;
      process.stdin.emit('data', '\x03');
      await run;

      expect(log).toEqual(['after SIGINT', 'destroy', 'exit 130']);
    } finally {
      process.stdin.removeAllListeners('data');
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(stdin, k, d);
        else delete stdin[k];
      }
    }
  });
});

describe('run()', () => {
  it('returns a promise that rejects with the error when exitOnError is false', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const boom = new Error('boom');
    const app = cli({ name: 'x', exitOnError: false });
    app.command('go').action(() => {
      throw boom;
    });
    await expect(app.run(['go'])).rejects.toBe(boom);
  });
});

function app() {
  const a = cli('myapp');
  a.option('-v, --verbose', 'Verbose');
  a.command('build').alias('b').describe('Build it').option('--out <dir>', 'Out');
  a.command('db').describe('Database').command('migrate').alias('m').describe('Run migrations');
  return a;
}

const hasBash = spawnSync('bash', ['-c', 'true']).status === 0;

describe('bash completion', () => {
  function complete(words: string[]): string[] {
    const script = generateBashCompletion(app());
    const list = words.map((w) => `'${w}'`).join(' ');
    const r = spawnSync(
      'bash',
      [
        '-c',
        `${script}\nCOMP_WORDS=(${list}); COMP_CWORD=${words.length - 1}; _myapp_completions; printf '%s\\n' "\${COMPREPLY[@]}"`,
      ],
      { encoding: 'utf8' }
    );
    return r.stdout.split('\n').filter(Boolean).sort();
  }

  it.skipIf(!hasBash)('completes nested subcommands and aliases', () => {
    expect(complete(['myapp', ''])).toEqual(['--verbose', '-v', 'b', 'build', 'db']);
    expect(complete(['myapp', 'db', ''])).toEqual(['--verbose', '-v', 'm', 'migrate']);
    expect(complete(['myapp', 'b', '--o'])).toEqual(['--out']);
  });
});

describe('fish completion', () => {
  it('completes nested subcommands and aliases with descriptions per level', () => {
    const script = generateFishCompletion(app());
    expect(script).toContain(`if test "$level:$w" = 'root:build'; or test "$level:$w" = 'root:b'`);
    expect(script).toContain(
      `else if test "$level:$w" = 'db:migrate'; or test "$level:$w" = 'db:m'`
    );
    expect(script).toContain(
      "complete -c 'myapp' -n '__fish_myapp_at db' -a 'm' -d 'Run migrations'"
    );
    expect(script).toContain(
      "complete -c 'myapp' -n '__fish_myapp_at build' -l 'out' -r -F -d 'Out'"
    );
  });

  it('escapes backslashes in descriptions', () => {
    const a = cli('myapp');
    a.command('win').describe('Path C:\\temp\\');
    expect(generateFishCompletion(a)).toContain("-a 'win' -d 'Path C:\\\\temp\\\\'");
  });
});

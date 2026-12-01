/**
 * Regression tests for defects fixed in 3.2.1.
 *
 * Every test here failed against 3.2.0 (at runtime, or in `npm run typecheck`
 * for the type-level assertions), except the last block, which pins the
 * documented `CommandBuilder.parent()` behaviour that 3.2.1 keeps.
 */

import { describe, it, expect, expectTypeOf, afterEach, vi } from 'vitest';
import { cli } from '../../src/cli.js';
import { CLIError } from '../../src/errors/cli-error.js';
import { helpPlugin } from '../../src/plugins/core/help.js';
import { middlewarePlugin, requireAuth } from '../../src/plugins/optional/middleware/index.js';
import { promptPlugin } from '../../src/plugins/optional/prompt/index.js';
import { progressPlugin } from '../../src/plugins/optional/progress/index.js';
import { tablePlugin } from '../../src/plugins/optional/table/index.js';
import type {
  ActionContext,
  CLI,
  CLIEvents,
  HelpContext,
  MultiProgressBar,
  TableInstance,
} from '../../src/types.js';

function captureLog(): { lines: () => string; restore: () => void } {
  const out: string[] = [];
  const log = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    out.push(args.map(String).join(' '));
  });
  const err = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    out.push(args.map(String).join(' '));
  });
  return {
    // Strip ANSI colors so assertions do not depend on the terminal
    // eslint-disable-next-line no-control-regex -- strips ANSI escape sequences
    lines: () => out.join('\n').replace(/\x1b\[[0-9;]*m/g, ''),
    restore: () => {
      log.mockRestore();
      err.mockRestore();
    },
  };
}

function deployApp(withHelpPlugin: boolean): CLI {
  const app = cli({ name: 'x', exitOnError: false });
  if (withHelpPlugin) app.use(helpPlugin());
  app.option('-v, --verbose', 'Verbose output');
  app
    .command('deploy')
    .description('Deploy the app')
    .alias('d')
    .argument('<env>', 'Target environment')
    .argument('[tags...]', 'Image tags')
    .option('-f, --force', 'Skip checks')
    .option('--region <name>', 'Region')
    .action(() => console.log('ACTION RAN'));
  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CLIOptions.errorHandler and helpFormatter are used', () => {
  it('errorHandler receives CLIErrors instead of the default message', async () => {
    const handled: CLIError[] = [];
    const app = cli({ name: 'x', exitOnError: false, errorHandler: (e) => void handled.push(e) });
    app.command('fail').action(() => {
      throw new CLIError('boom', 'BOOM', 3);
    });
    const out = captureLog();
    await expect(app.runAsync(['fail'])).rejects.toThrow('boom');
    out.restore();
    expect(handled.map((e) => e.code)).toEqual(['BOOM']);
    expect(out.lines()).not.toContain('boom');
  });

  it('errorHandler is followed by process.exit(error.exitCode)', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const calls: string[] = [];
    const app = cli({ name: 'x', errorHandler: (e) => void calls.push(e.message) });
    app.command('fail').action(() => {
      throw new CLIError('boom', 'BOOM', 3);
    });
    await app.runAsync(['fail']);
    expect(calls).toEqual(['boom']);
    expect(exit).toHaveBeenCalledWith(3);
  });

  it('errorHandler sees unknown commands, without the default suggestion', async () => {
    const handled: string[] = [];
    const app = cli({
      name: 'x',
      exitOnError: false,
      errorHandler: (e) => void handled.push(e.code),
    });
    app.command('deploy').action(() => {});
    const out = captureLog();
    await expect(app.runAsync(['deplyo'])).rejects.toThrow();
    out.restore();
    expect(handled).toEqual(['UNKNOWN_COMMAND']);
    expect(out.lines()).toBe('');
  });

  it('helpFormatter output replaces the built-in app and command help', async () => {
    const contexts: HelpContext[] = [];
    const app = cli({
      name: 'x',
      exitOnError: false,
      helpFormatter: (ctx) => {
        contexts.push(ctx);
        return `CUSTOM ${ctx.command ? ctx.command.name : 'app'}`;
      },
    });
    app.command('deploy').action(() => {});
    const out = captureLog();
    await expect(app.runAsync(['--help'])).rejects.toThrow('Help requested');
    await expect(app.runAsync(['deploy', '--help'])).rejects.toThrow('Help requested');
    await app.runAsync([]);
    out.restore();
    expect(out.lines()).toBe('CUSTOM app\nCUSTOM deploy\nCUSTOM app');
    expect(contexts[1].argv).toEqual(['deploy', '--help']);
  });

  it('helpFormatter is used by helpPlugin() unless the plugin has its own format', async () => {
    const app = cli({ name: 'x', exitOnError: false, helpFormatter: () => 'FROM APP' });
    app.use(helpPlugin());
    app.command('deploy').action(() => {});
    const out = captureLog();
    await expect(app.runAsync(['deploy', '--help'])).rejects.toThrow('Help requested');
    out.restore();
    expect(out.lines()).toBe('FROM APP');

    const custom = cli({ name: 'x', exitOnError: false, helpFormatter: () => 'FROM APP' });
    custom.use(helpPlugin({ format: (ctx) => `PLUGIN ${ctx.command} ${ctx.commandDef?.name}` }));
    custom
      .command('db')
      .command('migrate')
      .action(() => {});
    const out2 = captureLog();
    await expect(custom.runAsync(['db', 'migrate', '-h'])).rejects.toThrow('Help requested');
    out2.restore();
    expect(out2.lines()).toBe('PLUGIN db migrate migrate');
  });
});

describe('<command> --help shows command-level help', () => {
  for (const withPlugin of [false, true]) {
    it(`lists usage, arguments and options (${withPlugin ? 'helpPlugin' : 'built-in'})`, async () => {
      const app = deployApp(withPlugin);
      const out = captureLog();
      await expect(app.runAsync(['deploy', '--help'])).rejects.toThrow('Help requested');
      out.restore();
      const text = out.lines();
      expect(text).toContain('Usage: x deploy <env> [tags...] [options]');
      expect(text).toContain('Deploy the app');
      expect(text).toContain('Aliases: d');
      expect(text).toMatch(/<env>\s+Target environment/);
      expect(text).toMatch(/\[tags\.\.\.\]\s+Image tags/);
      expect(text).toMatch(/-f, --force\s+Skip checks/);
      expect(text).toMatch(/--region <string>\s+Region/);
      expect(text).toMatch(/Global Options:\n\s+-v, --verbose\s+Verbose output/);
      expect(text).not.toContain('ACTION RAN');
    });
  }

  it('app-level --help still shows the app help', async () => {
    const app = deployApp(true);
    const out = captureLog();
    await expect(app.runAsync(['--help'])).rejects.toThrow('Help requested');
    out.restore();
    expect(out.lines()).toContain('$ x [command] [options]');
    expect(out.lines()).not.toContain('Arguments:');
  });
});

describe('a command group without a subcommand prints its help', () => {
  for (const withPlugin of [false, true]) {
    it(`prints the group's subcommands (${withPlugin ? 'helpPlugin' : 'built-in'})`, async () => {
      const app = cli({ name: 'x', exitOnError: false });
      if (withPlugin) app.use(helpPlugin());
      const db = app.command('db').description('Database tasks');
      db.command('migrate')
        .description('Run migrations')
        .action(() => {});
      db.command('seed')
        .description('Seed data')
        .action(() => {});
      const out = captureLog();
      await app.runAsync(['db']); // resolves: exit code 0, like running without a command
      out.restore();
      const text = out.lines();
      expect(text).toContain('Usage: x db <command>');
      expect(text).toContain('Database tasks');
      expect(text).toMatch(/migrate\s+Run migrations/);
      expect(text).toMatch(/seed\s+Seed data/);
    });
  }
});

describe('the error event and its type', () => {
  it('listeners receive the thrown Error, matching CLIEvents["error"]', async () => {
    expectTypeOf<CLIEvents['error']>().toEqualTypeOf<Error>();
    const seen: unknown[] = [];
    const app = cli({ name: 'x', exitOnError: false });
    app.use({
      name: 'spy',
      version: '1.0.0',
      install: (k) => void k.on('error', (e) => void seen.push(e)),
    });
    app.command('fail').action(() => {
      throw new Error('kaboom');
    });
    const out = captureLog();
    await expect(app.runAsync(['fail'])).rejects.toThrow('kaboom');
    out.restore();
    expect(seen[0]).toBeInstanceOf(Error);
    expect((seen[0] as Error).message).toBe('kaboom');
  });
});

describe('ActionContext.progress / table types match the plugins', () => {
  it('multi() and create() type-check and work', async () => {
    expectTypeOf<
      NonNullable<ActionContext['progress']>['multi']
    >().returns.toEqualTypeOf<MultiProgressBar>();
    expectTypeOf<
      NonNullable<ActionContext['table']>['create']
    >().returns.toEqualTypeOf<TableInstance>();

    let rendered = '';
    const app = cli({ name: 'x', exitOnError: false }).use(progressPlugin()).use(tablePlugin());
    app.command('dl').action((ctx) => {
      const multi = ctx.progress!.multi();
      multi.create({ total: 2, showRate: true }).increment();
      multi.stop();
      rendered = ctx
        .table!.create({ border: 'ascii', rowSeparator: true })
        .addRow({ a: 1 })
        .render();
    });
    await app.runAsync(['dl']);
    expect(rendered).toContain('| a |');
  });
});

describe('middleware: await next() resolves after the action', () => {
  it('without middlewarePlugin (command middleware)', async () => {
    const order: string[] = [];
    const app = cli({ name: 'x', exitOnError: false });
    app
      .command('build')
      .use(async (_c, next) => {
        order.push('before');
        await next();
        order.push('after');
      })
      .action(() => void order.push('action'));
    await app.runAsync(['build']);
    expect(order).toEqual(['before', 'action', 'after']);
  });

  it('with middlewarePlugin (global then command middleware)', async () => {
    const order: string[] = [];
    const app = cli({ name: 'x', exitOnError: false }).use(middlewarePlugin());
    app.middleware(async (_c, next) => {
      order.push('global before');
      await next();
      order.push('global after');
    });
    app
      .command('build')
      .use(async (_c, next) => {
        order.push('cmd before');
        await next();
        order.push('cmd after');
      })
      .action(() => void order.push('action'));
    app.use({
      name: 'after-spy',
      version: '1.0.0',
      install: (k) => void k.on('command:after', () => void order.push('command:after')),
    });
    await app.runAsync(['build']);
    expect(order).toEqual([
      'global before',
      'cmd before',
      'action',
      'cmd after',
      'global after',
      'command:after',
    ]);
  });

  it('a middleware that does not call next() skips later middleware but not the action', async () => {
    const order: string[] = [];
    const app = cli({ name: 'x', exitOnError: false }).use(middlewarePlugin());
    app.middleware(async () => void order.push('global'));
    app
      .command('build')
      .use(async (_c, next) => {
        order.push('cmd');
        await next();
      })
      .action(() => void order.push('action'));
    await app.runAsync(['build']);
    expect(order).toEqual(['global', 'action']);
  });

  it('the action runs once even when next() is called twice', async () => {
    let runs = 0;
    const app = cli({ name: 'x', exitOnError: false });
    app
      .command('build')
      .use(async (_c, next) => {
        await next();
        await next();
      })
      .action(() => void runs++);
    await app.runAsync(['build']);
    expect(runs).toBe(1);
  });
});

describe('requireAuth() fails with a CLIError', () => {
  it('reports "Authentication required" without "Unexpected error"', async () => {
    const app = cli({ name: 'x', exitOnError: false });
    app
      .command('deploy')
      .use(requireAuth((ctx) => ctx.options.token as string | undefined))
      .action(() => {});
    const out = captureLog();
    const error = await app.runAsync(['deploy']).catch((e: unknown) => e);
    out.restore();
    expect(error).toBeInstanceOf(CLIError);
    expect((error as CLIError).code).toBe('AUTH_REQUIRED');
    expect(out.lines()).toBe('Authentication required');
  });
});

describe('promptPlugin() without a TTY on stdin', () => {
  it('fails with a CLIError instead of "setRawMode is not a function"', async () => {
    const stdin = process.stdin as NodeJS.ReadStream & { setRawMode?: unknown };
    const original = Object.getOwnPropertyDescriptor(stdin, 'setRawMode');
    Object.defineProperty(stdin, 'setRawMode', { value: undefined, configurable: true });
    try {
      const app = cli({ name: 'x', exitOnError: false }).use(promptPlugin());
      app.command('ask').action(async ({ prompt }) => {
        await prompt!.input({ message: 'Name?' });
      });
      const out = captureLog();
      const error = await app.runAsync(['ask']).catch((e: unknown) => e);
      out.restore();
      expect(error).toBeInstanceOf(CLIError);
      expect((error as CLIError).code).toBe('PROMPT_NOT_TTY');
      expect(out.lines()).toBe('Cannot prompt "Name?": stdin is not an interactive terminal (TTY)');
    } finally {
      if (original) Object.defineProperty(stdin, 'setRawMode', original);
      else delete (stdin as { setRawMode?: unknown }).setRawMode;
    }
  });
});

describe('CommandBuilder.parent() (unchanged, documented behaviour)', () => {
  it('returns the CLI app for top-level and nested commands', () => {
    const app = cli({ name: 'x' });
    const db = app.command('db');
    const migrate = db.command('migrate');
    expect(db.parent()).toBe(app);
    expect(migrate.parent()).toBe(app);
    expectTypeOf(db.parent()).toEqualTypeOf<CLI>();
    expectTypeOf(migrate.parent()).toEqualTypeOf<CLI>();

    // A sibling subcommand is added through the group builder
    db.command('seed');
    expect([...(app.commands.get('db')?.commands.keys() ?? [])]).toEqual(['migrate', 'seed']);
  });
});

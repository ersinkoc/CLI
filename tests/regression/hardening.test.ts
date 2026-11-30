/**
 * Regression tests for defects fixed in 3.2.0.
 *
 * Every test here failed against 3.1.0 and documents the user-visible
 * behaviour that is now guaranteed.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { cli } from '../../src/cli.js';
import * as root from '../../src/index.js';
import { parse } from '../../src/parser/index.js';
import { helpPlugin } from '../../src/plugins/core/help.js';
import { versionPlugin } from '../../src/plugins/core/version.js';
import { ConfigLoader } from '../../src/plugins/optional/config/index.js';
import { isSupported } from '../../src/utils/ansi.js';
import { supportsColor } from '../../src/utils/terminal.js';
import type { ActionContext, CLI, OptionDef } from '../../src/types.js';

async function capture(app: CLI, argv: string[]): Promise<ActionContext | undefined> {
  let seen: ActionContext | undefined;
  for (const cmd of app.commands.values()) {
    const original = cmd.action;
    cmd.action = async (ctx) => {
      seen = ctx;
      await original?.(ctx);
    };
  }
  await app.runAsync(argv);
  return seen;
}

describe('option values never leak into positional arguments', () => {
  it('a space-separated option value is not also bound to an argument', async () => {
    const app = cli({ name: 't', exitOnError: false });
    app
      .command('build')
      .argument('[file]')
      .option('--out <dir>')
      .action(() => {});
    const ctx = await capture(app, ['build', '--out', 'dist', 'file.txt']);
    expect(ctx?.options.out).toBe('dist');
    expect(ctx?.args.file).toBe('file.txt');
  });

  it('parse() leaves consumed option values out of args and remaining', () => {
    const defs: OptionDef[] = [{ name: 'tag', type: 'array' }];
    const result = parse(['--tag', 'a', '--tag', 'b', 'x'], [{ name: 'file' }], defs);
    expect(result.options.tag).toEqual(['a', 'b']);
    expect(result.args.file).toBe('x');
    expect(result.remaining).toEqual([]);
  });

  it('a repeated scalar option uses the last value and consumes every value', () => {
    const defs: OptionDef[] = [{ name: 'port', alias: 'p', type: 'number' }];
    const longForm = parse(['--port', '1', '--port', '2'], [{ name: 'file' }], defs);
    expect(longForm.options.port).toBe(2);
    expect(longForm.args.file).toBeUndefined();
    const shortForm = parse(['-p', '1', '-p', '2'], [{ name: 'file' }], defs);
    expect(shortForm.options.port).toBe(2);
    expect(shortForm.args.file).toBeUndefined();
  });
});

describe('--no-<flag> negation', () => {
  it('negatable: true makes --no-color set color to false', () => {
    const defs: OptionDef[] = [{ name: 'color', type: 'boolean', negatable: true }];
    const result = parse(['--no-color'], [], defs);
    expect(result.options.color).toBe(false);
  });

  it('an option declared as --no-cache sets cache to false (commander style)', async () => {
    const app = cli({ name: 't', exitOnError: false });
    app
      .command('run')
      .option('--no-cache', 'Disable caching')
      .action(() => {});
    const ctx = await capture(app, ['run', '--no-cache']);
    expect(ctx?.options.cache).toBe(false);
    // Backward compatible: the raw flag name is still reported
    expect(ctx?.options['no-cache']).toBe(true);
  });

  it('--no-<name> negates any declared boolean option', () => {
    const defs: OptionDef[] = [{ name: 'color', type: 'boolean', default: true }];
    const result = parse(['--no-color'], [], defs);
    expect(result.options.color).toBe(false);
  });

  it('the last of --color / --no-color wins', () => {
    const defs: OptionDef[] = [{ name: 'color', type: 'boolean', negatable: true }];
    expect(parse(['--color', '--no-color'], [], defs).options.color).toBe(false);
    expect(parse(['--no-color', '--color'], [], defs).options.color).toBe(true);
  });
});

describe('grouped short flags', () => {
  const defs: OptionDef[] = [
    { name: 'verbose', alias: 'v', type: 'boolean' },
    { name: 'force', alias: 'f', type: 'boolean' },
    { name: 'port', alias: 'p', type: 'number' },
  ];

  it('-vf sets every boolean in the group', () => {
    const result = parse(['-vf'], [], defs);
    expect(result.options).toMatchObject({ verbose: true, force: true });
    expect(result.unknown).toEqual([]);
  });

  it('-vp 3000 gives the trailing value option the next token', () => {
    const result = parse(['-vp', '3000'], [{ name: 'file' }], defs);
    expect(result.options).toMatchObject({ verbose: true, port: 3000 });
    expect(result.args.file).toBeUndefined();
  });

  it('-vp3000 gives the value option the rest of the group', () => {
    const result = parse(['-vp3000'], [], defs);
    expect(result.options).toMatchObject({ verbose: true, port: 3000 });
  });
});

describe('command routing', () => {
  it('routes past a value-taking global option placed before the subcommand', async () => {
    const app = cli({ name: 't', exitOnError: false });
    app.option('-c, --config <file>', 'Config file');
    app.command('build').action(() => {});
    const ctx = await capture(app, ['--config', 'x.json', 'build']);
    expect(ctx?.command.name).toBe('build');
    expect(ctx?.options.config).toBe('x.json');
  });

  it('reports an unknown command with a suggestion instead of exiting silently', async () => {
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
      errors.push(a.join(' '));
    });
    try {
      const app = cli({ name: 't', exitOnError: false });
      app.command('build').action(() => {});
      await expect(app.runAsync(['biuld'])).rejects.toBeInstanceOf(root.UnknownCommandError);
      expect(errors.join('\n')).toContain('Did you mean "build"?');
    } finally {
      spy.mockRestore();
    }
  });

  it('still routes a positional argument to a subcommand that accepts it', async () => {
    const app = cli({ name: 't', exitOnError: false });
    app
      .command('greet')
      .argument('<name>')
      .action(() => {});
    const ctx = await capture(app, ['greet', 'Ada']);
    expect(ctx?.args.name).toBe('Ada');
  });
});

describe('help and version plugins', () => {
  afterEach(() => vi.restoreAllMocks());

  it('--help works without declaring a help option and throws HelpRequestedExit', async () => {
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      out.push(a.join(' '));
    });
    const app = cli({ name: 'demo', exitOnError: false }).use(helpPlugin());
    app
      .command('build')
      .describe('Build it')
      .action(() => {});
    await expect(app.runAsync(['--help'])).rejects.toBeInstanceOf(root.HelpRequestedExit);
    expect(out.join('\n')).toContain('Build it');
  });

  it('prints help exactly once when run without arguments', async () => {
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      out.push(a.join(' '));
    });
    const app = cli({ name: 'demo', exitOnError: false }).use(helpPlugin());
    app
      .command('build')
      .describe('Build it')
      .action(() => {});
    await app.runAsync([]);
    expect(out.join('\n').match(/Build it/g)).toHaveLength(1);
  });

  it('--version prints the version string, not the version() method source', async () => {
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      out.push(a.join(' '));
    });
    const app = cli({ name: 'demo', exitOnError: false }).version('1.2.3').use(versionPlugin());
    app.command('build').action(() => {});
    await expect(app.runAsync(['--version'])).rejects.toBeInstanceOf(root.VersionRequestedExit);
    const printed = out.join('\n');
    expect(printed).toContain('1.2.3');
    expect(printed).not.toContain('_version');
  });

  it('does not steal a user-defined -h alias', async () => {
    const app = cli({ name: 'demo', exitOnError: false }).use(helpPlugin());
    app.option('-h, --host <host>', 'Host');
    app.command('serve').action(() => {});
    const ctx = await capture(app, ['serve', '-h', 'example.com']);
    expect(ctx?.options.host).toBe('example.com');
  });
});

describe('public API surface', () => {
  it('exports the exit request classes documented in the README', () => {
    expect(typeof root.ExitRequest).toBe('function');
    expect(new root.HelpRequestedExit()).toBeInstanceOf(root.ExitRequest);
    expect(new root.VersionRequestedExit()).toBeInstanceOf(root.CLIError);
  });

  it('CLI exposes middleware() in its type', () => {
    const app: CLI = cli('t');
    const returned: CLI = app.middleware(async (_ctx, next) => next());
    expect(returned).toBe(app);
  });
});

describe('config loader prototype pollution', () => {
  let dir: string;
  const envBackup = { ...process.env };

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in envBackup)) delete process.env[key];
    }
    const proto = Object.prototype as Record<string, unknown>;
    delete proto.polluted;
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  function tempDir(): string {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oxog-cli-cfg-'));
    return dir;
  }

  it('ignores __proto__ in a JSON config file', async () => {
    const d = tempDir();
    fs.writeFileSync(
      path.join(d, 'app.config.json'),
      '{"__proto__": {"polluted": "yes"}, "ok": 1}'
    );
    const result = await new ConfigLoader({
      name: 'app',
      searchPaths: [d],
      envPrefix: 'NOPE_X',
    }).load();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(result.config.ok).toBe(1);
  });

  it('ignores [__proto__] and [constructor.prototype] TOML sections', async () => {
    const d = tempDir();
    fs.writeFileSync(
      path.join(d, '.apprc.toml'),
      '[__proto__]\npolluted = "yes"\n[constructor.prototype]\npolluted = "yes"\n[server]\nport = 1\n'
    );
    const result = await new ConfigLoader({
      name: 'app',
      searchPaths: [d],
      envPrefix: 'NOPE_X',
    }).load();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(result.config.server).toEqual({ port: 1 });
  });

  it('ignores constructor.prototype paths in environment variables', async () => {
    const d = tempDir();
    process.env.OXOGT_CONSTRUCTOR_PROTOTYPE_POLLUTED = 'yes';
    process.env.OXOGT_SERVER_PORT = '8080';
    const result = await new ConfigLoader({
      name: 'app',
      searchPaths: [d],
      envPrefix: 'OXOGT',
    }).load();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(result.config.server).toEqual({ port: '8080' });
  });

  it('get() does not resolve inherited properties', async () => {
    const loader = new ConfigLoader({ name: 'app' });
    expect(loader.get({ a: 1 }, 'constructor', 'fallback')).toBe('fallback');
    expect(loader.get({ a: 1 }, '__proto__', 'fallback')).toBe('fallback');
  });
});

describe('FORCE_COLOR=0 disables colour', () => {
  const backup = { NO_COLOR: process.env.NO_COLOR, FORCE_COLOR: process.env.FORCE_COLOR };
  afterEach(() => {
    for (const [k, v] of Object.entries(backup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it.each(['0', 'false'])('FORCE_COLOR=%s', (value) => {
    delete process.env.NO_COLOR;
    process.env.FORCE_COLOR = value;
    expect(isSupported()).toBe(false);
    expect(supportsColor()).toBe(false);
  });

  it('FORCE_COLOR=1 still forces colour', () => {
    delete process.env.NO_COLOR;
    process.env.FORCE_COLOR = '1';
    expect(isSupported()).toBe(true);
    expect(supportsColor()).toBe(true);
  });
});

describe('built-in --help / --version without plugins', () => {
  afterEach(() => vi.restoreAllMocks());

  it('--help prints help instead of running the command action', async () => {
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      out.push(a.join(' '));
    });
    const action = vi.fn();
    const app = cli({ name: 'demo', exitOnError: false });
    app.command('deploy').describe('Deploy to production').action(action);
    await expect(app.runAsync(['deploy', '--help'])).rejects.toBeInstanceOf(root.HelpRequestedExit);
    expect(action).not.toHaveBeenCalled();
    expect(out.join('\n')).toContain('Deploy to production');
  });

  it('--version prints the version', async () => {
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      out.push(a.join(' '));
    });
    const app = cli({ name: 'demo', exitOnError: false }).version('9.8.7');
    app.command('build').action(() => {});
    await expect(app.runAsync(['--version'])).rejects.toBeInstanceOf(root.VersionRequestedExit);
    expect(out).toEqual(['9.8.7']);
  });

  it('leaves user-defined --help / --version options to the application', async () => {
    const app = cli({ name: 'demo', exitOnError: false });
    app
      .command('pkg')
      .option('--version <v>', 'Package version')
      .action(() => {});
    const ctx = await capture(app, ['pkg', '--version', '2.0.0']);
    expect(ctx?.options.version).toBe('2.0.0');
  });

  it('ignores --help after the -- separator', async () => {
    const app = cli({ name: 'demo', exitOnError: false });
    app
      .command('exec')
      .argument('[args...]')
      .action(() => {});
    const ctx = await capture(app, ['exec', '--', '--help']);
    expect(ctx?.args.args).toEqual(['--help']);
  });

  it('short-only flags such as -V are addressable by their letter', async () => {
    const app = cli({ name: 'demo', exitOnError: false });
    app
      .command('run')
      .option('-V', 'Verbose output')
      .action(() => {});
    const ctx = await capture(app, ['run', '-V']);
    expect(ctx?.options.V).toBe(true);
  });
});

describe('variadic argument definitions', () => {
  it('parseArgumentDef recognises <items...> and [items...]', async () => {
    const { parseArgumentDef } = await import('../../src/parser/arguments.js');
    expect(parseArgumentDef('<items...>')).toEqual({
      name: 'items',
      required: true,
      variadic: true,
    });
    expect(parseArgumentDef('[items...]')).toEqual({
      name: 'items',
      required: false,
      variadic: true,
    });
    expect(parseArgumentDef('<name>')).toEqual({ name: 'name', required: true, variadic: false });
  });

  it('.argument("<files...>") collects every remaining argument', async () => {
    const app = cli({ name: 'demo', exitOnError: false });
    app
      .command('add')
      .argument('<files...>')
      .action(() => {});
    const ctx = await capture(app, ['add', 'a.txt', 'b.txt']);
    expect(ctx?.args.files).toEqual(['a.txt', 'b.txt']);
  });
});

describe('edge cases around the fixes', () => {
  afterEach(() => vi.restoreAllMocks());

  it('routes past a grouped short flag whose last letter takes a value', async () => {
    const app = cli({ name: 't', exitOnError: false });
    app.option('-v, --verbose', 'Verbose');
    app.option('-c, --config <file>', 'Config file');
    app.command('build').action(() => {});
    const ctx = await capture(app, ['-vc', 'x.json', 'build']);
    expect(ctx?.command.name).toBe('build');
    expect(ctx?.options).toMatchObject({ verbose: true, config: 'x.json' });
  });

  it('does not skip the subcommand after a boolean flag group', async () => {
    const app = cli({ name: 't', exitOnError: false });
    app.option('-v, --verbose', 'Verbose');
    app.option('-q, --quiet', 'Quiet');
    app.command('build').action(() => {});
    const ctx = await capture(app, ['-vq', 'build']);
    expect(ctx?.command.name).toBe('build');
  });

  it('routes past a single-dash boolean spelled out in full', async () => {
    const app = cli({ name: 't', exitOnError: false });
    app.option('--verbose', 'Verbose', { alias: 'verbose' });
    app.command('build').action(() => {});
    const ctx = await capture(app, ['-verbose', 'build']);
    expect(ctx?.command.name).toBe('build');
    expect(ctx?.options.verbose).toBe(true);
  });

  it('exits with code 0 for --help when exitOnError is enabled', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const app = cli({ name: 'demo' });
    app.command('build').action(() => {});
    await app.runAsync(['--help']);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('rethrows unexpected errors when exitOnError is disabled', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = cli({ name: 'demo', exitOnError: false });
    app.command('boom').action(() => {
      throw new Error('kaboom');
    });
    await expect(app.runAsync(['boom'])).rejects.toThrow('kaboom');
  });

  it('parses single-dash long booleans and reports unknown letters in a group', () => {
    const defs: OptionDef[] = [
      { name: 'verbose', alias: 'v', type: 'boolean' },
      { name: 'all', type: 'boolean' },
    ];
    const whole = parse(['-all'], [], defs);
    expect(whole.options.all).toBe(true);
    const group = parse(['-vx'], [], defs, true);
    expect(group.options.verbose).toBe(true);
    expect(group.unknown).toEqual(['x']);
    expect(group.errors).toEqual(['Unknown option: -x']);
  });

  it('consumes an explicit value given to a negated flag', () => {
    const defs: OptionDef[] = [{ name: 'color', type: 'boolean' }];
    const result = parse(['--no-color=yes', 'file'], [{ name: 'file' }], defs);
    expect(result.options.color).toBe(false);
    expect(result.args.file).toBe('file');
  });

  it('reports unknown long and short options in strict mode', () => {
    const result = parse(['--nope', '-z'], [], [], true);
    expect(result.errors).toEqual(['Unknown option: --nope', 'Unknown option: -z']);
  });

  it('accepts "-p=3000" for a value option', () => {
    const defs: OptionDef[] = [{ name: 'port', alias: 'p', type: 'number' }];
    expect(parse(['-p=3000'], [], defs).options.port).toBe(3000);
  });

  it('treats an untyped single-letter option as a boolean', () => {
    const defs: OptionDef[] = [{ name: 'x' }];
    const result = parse(['-x', 'file'], [{ name: 'file' }], defs);
    expect(result.options.x).toBe(true);
    expect(result.args.file).toBe('file');
  });

  it('accepts [value] as an optional option value in flag strings', async () => {
    const app = cli({ name: 't', exitOnError: false });
    app
      .command('serve')
      .argument('[dir]')
      .option('--port [port]', 'Port')
      .action(() => {});
    const ctx = await capture(app, ['serve', '--port', '8080', 'public']);
    expect(ctx?.options.port).toBe('8080');
    expect(ctx?.args.dir).toBe('public');
  });

  it('help plugin shows --help alone when -h is taken, and keeps a user help option', async () => {
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      out.push(a.join(' '));
    });
    const app = cli({ name: 'demo', exitOnError: false }).use(helpPlugin());
    app.option('-h, --host <host>', 'Host');
    app.command('serve').action(() => {});
    await expect(app.runAsync(['--help'])).rejects.toBeInstanceOf(root.HelpRequestedExit);
    const text = out.join('\n');
    expect(text).toMatch(/--help\s+Show this help message/);
    expect(text).not.toContain('-h, --help');

    const custom = cli({ name: 'demo', exitOnError: false }).use(helpPlugin());
    custom.option('--help', 'Custom help flag');
    custom.command('serve').action(() => {});
    await expect(custom.runAsync(['--help'])).rejects.toBeInstanceOf(root.HelpRequestedExit);
    expect(custom.options.filter((o) => o.name === 'help')).toHaveLength(1);
  });

  it('help/version plugin onInit tolerates a context without an app', async () => {
    await helpPlugin().onInit?.({} as never);
    await versionPlugin().onInit?.({} as never);
    const app = cli({ name: 'demo', exitOnError: false }).use(versionPlugin());
    app.option('--version', 'Own version flag');
    app.command('x').action(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await expect(app.runAsync(['--version'])).rejects.toBeInstanceOf(root.VersionRequestedExit);
    expect(app.options.filter((o) => o.name === 'version')).toHaveLength(1);
  });

  it('--help wins over a missing required argument when the help plugin is used', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const app = cli({ name: 'demo', exitOnError: false }).use(helpPlugin());
    app
      .command('greet')
      .argument('<name>')
      .action(() => {});
    await expect(app.runAsync(['greet', '--help'])).rejects.toBeInstanceOf(root.HelpRequestedExit);
  });
});

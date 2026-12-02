/**
 * Regression tests for config loading and shell completion fixed after 3.4.0.
 *
 * Every test here failed against 3.4.0.
 */

import { describe, it, expect, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { cli } from '../../src/cli.js';
import { ConfigLoader } from '../../src/plugins/optional/config/index.js';
import { generateZshCompletion } from '../../src/plugins/optional/completion/index.js';

describe('ConfigLoader', () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  function withFiles(files: Record<string, string>): string {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oxog-cli-cfg3-'));
    for (const [name, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(dir, name), content);
    }
    return dir;
  }

  it('does not merge the config file into `defaults`, so a reload sees current sources', async () => {
    const d = withFiles({ 'app.config.json': '{"db": {"host": "prod"}, "list": ["x"]}' });
    const defaults = { db: { host: 'localhost', port: 5432 }, list: ['a'] };
    const loader = new ConfigLoader({
      name: 'app',
      searchPaths: [d],
      defaults,
      envPrefix: 'NOPE_R3',
    });

    const first = await loader.load();
    expect(first.config.db).toEqual({ host: 'prod', port: 5432 });
    (first.config.db as Record<string, unknown>).port = 1;
    expect(defaults).toEqual({ db: { host: 'localhost', port: 5432 }, list: ['a'] });

    fs.rmSync(path.join(d, 'app.config.json'));
    expect((await loader.load()).config).toEqual(defaults);
  });

  it('reports a config file that cannot be parsed instead of using defaults', async () => {
    const d = withFiles({ 'app.config.json': '{"port": 2,}', '.apprc.yaml': 'port: 3' });
    const loader = new ConfigLoader({ name: 'app', searchPaths: [d], defaults: { port: 1 } });
    await expect(loader.load()).rejects.toThrow(
      /^Failed to load config file .*app\.config\.json: /
    );
  });

  it('still reads a non-JSON .apprc as KEY=value lines', async () => {
    const d = withFiles({ '.apprc': 'PORT=4' });
    const result = await new ConfigLoader({
      name: 'app',
      searchPaths: [d],
      envPrefix: 'NOPE_R3',
    }).load();
    expect(result.config).toEqual({ PORT: '4' });
  });

  it('strips trailing # comments in TOML and YAML, keeping # inside quotes', async () => {
    const toml = withFiles({
      '.apprc.toml': 'port = 3000 # dev\nname = "a#b" # n\n[db] # database\nhost = "h"\n',
    });
    expect(
      (await new ConfigLoader({ name: 'app', searchPaths: [toml], envPrefix: 'NOPE_R3' }).load())
        .config
    ).toEqual({ port: 3000, name: 'a#b', db: { host: 'h' } });

    fs.rmSync(toml, { recursive: true, force: true });
    const yaml = withFiles({
      '.apprc.yaml': "port: 3000 # dev\ndebug: true # on\ncolor: '#fff'\nurl: http://x/#frag\n",
    });
    expect(
      (await new ConfigLoader({ name: 'app', searchPaths: [yaml], envPrefix: 'NOPE_R3' }).load())
        .config
    ).toEqual({ port: 3000, debug: true, color: '#fff', url: 'http://x/#frag' });
  });
});

/** Decode a POSIX shell word made of '...' segments and \x escapes (as zsh reads it). */
function shellWord(word: string): string {
  let out = '';
  for (let i = 0; i < word.length; i++) {
    if (word[i] === "'") {
      const end = word.indexOf("'", i + 1);
      if (end === -1) throw new Error(`Unterminated quote in ${word}`);
      out += word.slice(i + 1, end);
      i = end;
    } else if (word[i] === '\\') {
      out += word[++i] ?? '';
    } else {
      out += word[i];
    }
  }
  return out;
}

describe('zsh completion', () => {
  it('quotes apostrophes in command and option descriptions', () => {
    const app = cli('myapp');
    app.command('deploy').describe("Deploy, don't ask").option('--force', "Don't prompt");
    const lines = generateZshCompletion(app).split('\n');

    const command = lines.find((l) => l.trim().startsWith("'deploy:"))!.trim();
    expect(shellWord(command)).toBe("deploy:Deploy, don't ask");

    const option = lines.find((l) => l.trim().startsWith("'--force"))!.trim();
    expect(shellWord(option)).toBe("--force[Don't prompt]");
  });
});

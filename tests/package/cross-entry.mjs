// Runs against the installed package (scripts/check-package.mjs).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import * as root from '@oxog/cli';
import * as config from '@oxog/cli/config';
import * as decorator from '@oxog/cli/decorator';
import { helpPlugin, versionPlugin } from '@oxog/cli/plugins';

// Every entry point shares one copy of the core modules.
assert.equal(config.cli, root.cli, '@oxog/cli/config must re-export the root cli()');
assert.ok(config.cli('x') instanceof root.CLIImplementation);
assert.ok(decorator.CLIApplication, 'decorator entry loads');

// Exit requests thrown by plugins are recognised by the core (instanceof across entries).
const app = root.cli({ name: 'demo', exitOnError: false }).version('1.2.3').use(versionPlugin());
app.command('build').action(() => {});
const logs = [];
const log = console.log;
console.log = (...args) => logs.push(args.join(' '));
try {
  await assert.rejects(app.runAsync(['--version']), root.VersionRequestedExit);
} finally {
  console.log = log;
}
assert.ok(logs.join('\n').includes('1.2.3'), `version output was: ${logs.join('\n')}`);

// A real process: --help prints help and exits 0, --version exits 0.
writeFileSync(
  'demo-cli.mjs',
  `import { cli } from '@oxog/cli';
import { helpPlugin, versionPlugin } from '@oxog/cli/plugins';
const app = cli('demo').version('4.5.6').describe('Demo app').use(helpPlugin()).use(versionPlugin());
app.command('build').describe('Build the project').action(() => console.log('built'));
app.run();
`
);
const help = execFileSync(process.execPath, ['demo-cli.mjs', '--help'], { encoding: 'utf8' });
assert.match(help, /Build the project/);
const version = execFileSync(process.execPath, ['demo-cli.mjs', '--version'], {
  encoding: 'utf8',
  env: { ...process.env, NO_COLOR: '1' },
});
assert.match(version, /4\.5\.6/);
assert.equal(typeof helpPlugin, 'function');
console.log('ESM cross-entry ok');

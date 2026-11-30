// Runs against the installed package (scripts/check-package.mjs).
const assert = require('node:assert/strict');
const root = require('@oxog/cli');
const config = require('@oxog/cli/config');
const { versionPlugin } = require('@oxog/cli/plugins');

assert.equal(config.cli, root.cli, '@oxog/cli/config must re-export the root cli()');

(async () => {
  const app = root.cli({ name: 'demo', exitOnError: false }).version('1.2.3').use(versionPlugin());
  app.command('build').action(() => {});
  const log = console.log;
  console.log = () => {};
  try {
    await assert.rejects(app.runAsync(['--version']), root.VersionRequestedExit);
  } finally {
    console.log = log;
  }

  // Option values are not bound to positional arguments.
  let seen;
  const parser = root.cli({ name: 'p', exitOnError: false });
  parser
    .command('build')
    .argument('[file]')
    .option('--out <dir>')
    .action((ctx) => {
      seen = ctx;
    });
  await parser.runAsync(['build', '--out', 'dist', 'file.txt']);
  assert.equal(seen.options.out, 'dist');
  assert.equal(seen.args.file, 'file.txt');
  console.log('CJS cross-entry ok');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- **A failing `'error'` listener replaced the error being handled.** When a plugin's
  `kernel.on('error', ...)` listener threw, the original error never reached `errorHandler`,
  `exitOnError` did not exit with its code, the remaining `'error'` listeners were skipped, and a
  `run()` that was not awaited stayed silent. The listener's error is now logged with
  `console.error` (prefix `[@oxog/cli]`) and the original error is handled as usual.
- **Plugin `onDestroy` failures were silently dropped, and a throwing `onError` aborted
  `unregister()`.** Without an `onError`, an `onDestroy` error (on `CLIKernel.unregister()` or
  during Ctrl+C / SIGTERM teardown) and a failing `command:after` listener during teardown vanished;
  an `onError` that threw left the plugin registered with its listeners subscribed. These errors
  are now logged with `console.error` (prefix `[@oxog/cli]`) and cleanup always completes.
- **`Emitter`: a throwing `'error'` listener stopped the remaining `'error'` listeners**, and with
  `errorHandling: 'throw'` or an `onError` that throws, the rejection of an async handler started
  by `emit()` escaped as an unhandled rejection. Every `'error'` listener now runs, and such
  background errors are logged through the emitter's logger.

## [3.4.6] - 2026-12-04

### Fixed

- **An async `onDestroy` that rejected crashed the process on `CLIKernel.unregister()`.**
  `unregister()` only reported synchronous throws to the plugin's `onError`; a rejected
  promise from an async `onDestroy` escaped as an unhandled rejection, which terminates Node.
  The rejection is now passed to `onError` like a synchronous throw.
- **A rejecting async `'error'` listener on `Emitter` crashed the process.** With the default
  `errorHandling: 'emit'`, a handler error is passed to the `'error'` listeners; a listener that
  throws is logged as "Error in error handler", but an async listener whose promise rejected
  escaped as an unhandled rejection. It is now logged the same way.

## [3.4.5] - 2026-12-04

### Fixed

- **`option()` settings passed as `undefined` erased what the flags declared.** `option(flags,
  description, settings)` on the CLI and on a command spread `settings` over the name, alias and
  type parsed from `flags`, so a setting forwarded unset (e.g. `{ alias: spec.alias, type:
  spec.type, default: 3000 }`) removed them: `-p 8080` was no longer recognised and a
  `<number>` value arrived as the string `"8080"`. Settings whose value is `undefined` are now
  ignored; defined settings still override the flags.

## [3.4.4] - 2026-12-03

### Fixed

- **`CLIKernel.unregister()` left the plugin's event listeners behind.** Handlers a plugin added
  with `kernel.on()` in `install` kept firing after `unregister()`, and a plugin whose `install`
  threw left the listeners it had added before throwing. The kernel now removes them in both
  cases.
- **`prompt.editor()` left its temp file behind when the editor failed.** The file in the temp
  directory was only removed after a successful edit; an editor exiting non-zero or one that could
  not be started left it there. It is now removed on every outcome.

## [3.4.3] - 2026-12-02

### Fixed

- **The spinner left the tail of its old text on screen in a terminal.** It redrew its line with
  `\r` only, so a shorter final message or updated text kept the end of the longer one: the
  README's `spinner.start('Deploying...')` then `spin.succeed('Deployed!')` ended as
  `✔ Deployed!...`. Each redraw and the final message now clear the line first.

### Documentation

- **Every README example is tested.** `tests/readme/readme-examples.test.ts` runs each block
  verbatim against the sources (output captured, `process.exit` mocked) and fails when a README
  block changes without it.
- **README test figures.** The Testing section quoted 905 tests and 99.6% / 97.8% coverage,
  which went stale with every change; it now states the enforced coverage thresholds instead.

## [3.4.2] - 2026-12-02

### Added

- **`UserCancelledError`.** Prompts reject with it (still an `Error` with the message
  `User cancelled`, now a `CLIError` with exit code 130) when the user presses Ctrl+C.

### Changed

- **`run()` returns its promise.** It settles when the command is done and rejects with the error
  when `exitOnError` is `false`, so callers can `await` or `catch` it; an ignored promise is
  marked handled (the error is already reported), so it never becomes an unhandled rejection.
  `runAsync()` stays the preferred API.

### Fixed

- **Ctrl+C in a prompt exited 1 as an "Unexpected error".** It now runs the same teardown as
  `SIGINT` (`command:after` with `signal: 'SIGINT'`, plugin `onDestroy`) and exits 130. With
  `handleSignals: false` it is reported as `User cancelled` with exit code 130.
- **bash and fish completion only knew top-level commands.** Both now complete nested
  subcommands and command aliases level by level (like zsh), global options everywhere, and
  files after value-taking options and for commands with arguments; fish shows descriptions at
  every level and escapes backslashes in them (a trailing `\` broke the script). The bash script
  no longer needs the bash-completion package (`_init_completion`).

## [3.4.1] - 2026-12-02

### Added

- **Signal handling.** `SIGINT` / `SIGTERM` while a command runs now emit `command:after` once
  (with `signal` set), run every plugin's `onDestroy` once (last registered first), and exit
  with 130 / 143; a second signal exits immediately. On by default unless `exitOnError: false`;
  opt out with `handleSignals: false`. Before, the process died without running any hook.
- **Hidden commands and options, and help examples.** `.hidden()` on a command (or
  `hidden: true` in object config) and `{ hidden: true }` on an option leave them out of help,
  "Did you mean" suggestions and completion scripts; they still run and parse. `.example()` on a
  command, `examples` in object config and `CLIOptions.examples` add an `Examples:` section.
- **Help wraps to the terminal width.** Descriptions are word-wrapped to `process.stdout.columns`
  (80 when not a terminal) with continuation lines aligned; emoji and East Asian wide characters
  count as two columns. On very narrow terminals the description moves under the name.

### Fixed

- **A plugin `onInit` error escaped as an unhandled rejection.** `run()` printed a raw stack
  trace and exited 1 (ignoring `errorHandler`, the `error` event and `error.exitCode`), and
  `runAsync()` rejected without the usual reporting. Init errors are now handled like command
  errors.
- **zsh completion specs.** Options with a short alias were emitted as a literal
  `{-f,--force}` (brace expansion does not happen inside quotes), so neither flag completed;
  `[`, `]`, `:` and `\` in descriptions broke the `_arguments` spec; value-taking options were
  completed as flags; nested subcommands and command aliases were not completed. The script now
  has one function per command level with escaped specs, `(-f --force)` exclusion groups and
  value markers.

- **`configPlugin()` merged config files into `defaults`.** Nested objects from `defaults` were
  shared with the loaded config, so values from the config file (and environment) were written
  into the `defaults` object you passed in, and `config.reload()` kept them even after the file
  or variable was removed. The merged config is now a copy and never changes its sources.
- **A config file that could not be parsed was silently ignored.** A syntax error in
  `myapp.config.json` / `.myapprc.json`, or a `myapp.config.js` that threw on import, ran the
  command with only the defaults while `config.filePath` still named the broken file. Loading
  now fails with `Failed to load config file <path>: <reason>`. A `.myapprc` that is not JSON is
  still read as `KEY=value` lines.
- **Trailing `#` comments in TOML and YAML config were part of the value.** `port = 3000 # dev`
  was read as the string `"3000 # dev"`, and a commented section header such as `[db] # database`
  was ignored, putting its keys at the top level. Comments are now stripped; `#` inside quoted
  strings (and, in YAML, not preceded by a space, as in URLs) is kept.
- **zsh completion broke on an apostrophe in a description.** `generateZshCompletion()` (and
  `myapp completion zsh`) escaped `'` as `\'`, which is not an escape inside single quotes, so a
  description like `Don't prompt` produced a script with an unterminated quote.

## [3.4.0] - 2026-12-02

### Fixed

- **Required variadic arguments accepted zero values.** A command with `.argument('<files...>')`
  run without any file now fails with `Missing required argument: files` instead of running
  the action with `args.files` undefined. `[files...]` stays optional, and a `default` still
  satisfies a required variadic argument.
- **Number options and arguments accepted trailing text.** `--port 3000abc`, `<width>` given
  `12px` and `--port ''` were silently read as `3000`, `12` and an empty value; values of
  `type: 'number'` must now be numeric as a whole (surrounding whitespace is ignored) and report
  `expects a number` otherwise. Variadic number arguments (`<nums...>`) now report non-numeric
  items instead of passing `NaN` to the action.
- **A lone `-` was treated as an option.** The common stdin/stdout placeholder (`myapp cat -`,
  `--out -`) is now a positional argument or option value; before, it was dropped (or reported
  as `Unknown option: --` in strict mode) and `--out -` failed with `requires a value`.
- **Prompts ignored pasted text and emoji.** `prompt.input()`, `password()`, `number()` and
  `date()` only accepted input that arrived one UTF-16 unit at a time, so a paste, an emoji or
  IME-composed text was dropped (and a paste ending in a line break never submitted). Any text
  chunk is now inserted at the cursor, a line break in a paste submits, control characters are
  stripped, and Backspace and the arrow keys move over whole characters (emoji, flags, letters
  with combining accents). `autocomplete()` accepts pasted search text as well.
- **A `validate` that threw left the prompt hanging.** The error escaped as an uncaught
  exception from the stdin listener and the prompt promise never settled. A thrown error is now
  shown like a returned message and the question is asked again.
- **Variadic arguments skipped `validate` and `coerce` errors.** `validate` now runs for each
  item of `<files...>` (also in `validationPlugin()`, which previously passed the whole array),
  and a throwing `coerce` reports `Failed to coerce argument <name>: "<item>"` instead of
  escaping from the parser. Items are coerced like single arguments (`type: 'boolean'` included).
- **Repeated `type: 'object'` options kept only the last pair.** `-D a=1 -D b=2` now gives
  `{ a: '1', b: '2' }` instead of `{ b: '2' }`; a repeated key takes the last value.
- **`.option('--no-cache')` left `cache` undefined.** As in Commander, declaring only the
  negated form makes `options.cache` default to `true`; `--no-cache` sets it to `false`. When
  `--cache` is declared too, its own default applies.

## [3.3.0] - 2026-12-02

### Added

- `typesVersions` for TypeScript projects using `moduleResolution: "node"` (node10), which ignores `exports`: `@oxog/cli/plugins`, `@oxog/cli/config` and `@oxog/cli/decorator` now resolve to their type declarations there.

### Changed

- Tooling: adopted oxog-standard (ESLint 10 with typescript-eslint type-checked rules, TypeScript 5.9 with `noUncheckedIndexedAccess` for the sources, publint and Are The Types Wrong in `test:package`, managed CI and tag-triggered publish workflows). The type declarations are unchanged. Lint fixes in the sources do not change behaviour: the built-in plugins' kernel event listeners that never `await` are no longer `async` functions (the kernel's `emitAsync` awaits and catches them the same way), `kernel.unregister()` marks the `onDestroy()` call it does not await with `void`, the parser compares token types with the `TokenType` enum instead of string literals (same values), `case` clauses that declare variables get their own block, and a few never-reassigned `let`s are `const`.

## [3.2.1] - 2026-12-01

### Fixed

- **`errorHandler` and `helpFormatter` options were ignored.** `cli({ errorHandler })`
  is now called with every `CLIError` (unknown commands, validation errors, your own
  `CLIError`s) instead of printing the message; afterwards the CLI still exits with
  `error.exitCode`, or re-throws when `exitOnError` is `false`. `cli({ helpFormatter })`
  now replaces the built-in help for the app and for commands (`context.command` is set
  for command help). A `format` given to `helpPlugin()` still takes precedence.
- **`<command> --help` printed the app help.** It now prints help for that command:
  usage line, description, aliases, arguments, subcommands, the command's options and
  the global options. This works with and without `helpPlugin()`. The plugin's `format`
  callback receives the command path as `command` (for example `"db migrate"`) and the
  command itself as `commandDef`.
- **Running a command group without a subcommand did nothing.** `myapp db` (where
  `db` only has subcommands) now prints the help for `db` and exits with code 0, like
  running the app without a command.
- **Middleware: code after `await next()` ran before the action.** Global middleware,
  command middleware and the action now run as one chain, so `await next()` resolves
  after the action finished (with and without `middlewarePlugin()`), and
  `command:after` is emitted after the whole chain. Middleware also runs after all
  `command:before` listeners, so `--help` is handled before e.g. `requireAuth()`.
  As before, a middleware that returns without calling `next()` skips the remaining
  middleware but not the action; throw to stop the action.
- **`requireAuth()`** threw a plain `Error`, reported as
  `Unexpected error: Authentication required`. It now throws a `CLIError`
  (code `AUTH_REQUIRED`, exit code 1), printed as `Authentication required`.
- **Prompts without a terminal** (`promptPlugin()` with piped or redirected stdin)
  failed with `Unexpected error: stdin.setRawMode is not a function`. They now fail
  with a `CLIError` (code `PROMPT_NOT_TTY`):
  `Cannot prompt "Name?": stdin is not an interactive terminal (TTY)`.
- **`CommandBuilder.parent()` doc comment** said it navigates to the parent command;
  it returns the CLI app (for nested commands too), which is unchanged. To add a
  sibling subcommand, call `.command()` on the group's builder.
- **Types:** `ActionContext.progress` now has `multi()` and `ActionContext.table` has
  `create()` (both were provided at runtime but failed to type-check with TS2339).
  The progress and table option types gained the options the plugins accept
  (`showRate`, `clearOnComplete`, `hideCursor`, `maxWidth`, `truncate`,
  `rowSeparator`, `headerStyle`, `cellStyle`, …); new exported types
  `MultiProgressBar` and `TableInstance`.
- **Types:** `CLIEvents['error']` is now `Error`, matching what the kernel emits to
  `error` listeners (the thrown error itself). It was typed as the `ErrorEvent`
  object, which is never emitted.
- README: the coverage badge pointed to a non-existent repository and the test count
  was outdated.

## [3.2.0] - 2026-11-30

3.x has not been published to npm before this release; the latest published
version is 2.0.2. Read the **Migrating from 2.x** notes under 3.0.0 when upgrading.

### Fixed

- **Option values leaked into positional arguments**: `build --out dist file.txt`
  bound `file` to `"dist"`, because space-separated option values were also
  passed to the argument parser. Consumed values are now excluded, also from
  `parse().remaining`.
- **Repeated options**: `--port 1 --port 2` kept the first value and leaked `2`
  into the arguments, while `-p 1 -p 2` kept the last. Every repeated scalar
  option now uses the last value (array options still accumulate).
- **`--no-<flag>` negation** now sets the option to `false`, as documented:
  for options with `negatable: true`, for any `boolean` option, and for options
  declared as `.option('--no-cache')` (which sets `cache: false`). The raw
  `'no-<flag>': true` key is still reported for backward compatibility.
  When both `--color` and `--no-color` are given, the last one wins.
- **Grouped short flags** (`-vf`, `-vp 3000`, `-vp3000`) were reported as unknown
  options; they now expand to the individual flags.
- **Variadic arguments** declared as `.argument('<files...>')` or `[files...]`
  were not variadic (only the first value was collected); `parseArgumentDef()`
  returned the name `files...` for the same input.
- `.option('--port [port]')` (optional value) was parsed as a boolean flag.
- Short-only options such as `.option('-V')` were stored under an empty name;
  they are now available as `options.V`.
- **Routing**: a value-taking global option before the subcommand
  (`app --config x.json build`) stopped routing, so `build` never ran.
- **Unknown commands** were ignored silently with exit code 0; they now raise
  `UnknownCommandError` (exit code 1) with the "Did you mean …?" suggestion.
- **`--help` / `--version`** did nothing unless the app declared those options,
  and `deploy --help` ran the `deploy` action. The core now prints help /
  the version and throws `HelpRequestedExit` / `VersionRequestedExit` when the
  app does not define these options itself. `helpPlugin()` and `versionPlugin()`
  register `--help` (`-h` when free) and `--version`, and `--help` takes
  priority over missing-argument errors.
- `versionPlugin()` printed the source code of `app.version` instead of the
  version string.
- With `helpPlugin()` installed, running the CLI without arguments printed help twice.
- **Duplicated modules across entry points**: each entry (`@oxog/cli`,
  `/plugins`, `/config`, `/decorator`) bundled its own copy of the core, so
  `HelpRequestedExit` / `VersionRequestedExit` thrown by the plugins were not
  recognised by the CLI (`--version` printed "Unexpected error" and exited 1),
  and `cli` from `@oxog/cli/config` produced instances that failed
  `instanceof CLIImplementation`. The build now shares chunks between entries.
- **Prototype pollution in `configPlugin()` / `ConfigLoader`**: a config file
  containing `{"__proto__": {...}}`, a TOML `[__proto__]` /
  `[constructor.prototype]` section, or an environment variable such as
  `MYAPP_CONSTRUCTOR_PROTOTYPE_X` wrote to `Object.prototype`. These keys are
  now ignored, and `ConfigLoader.get()` only resolves own properties.
- `.js` config files are imported through a `file://` URL, so absolute Windows
  paths load instead of being skipped.
- `FORCE_COLOR=0` and `FORCE_COLOR=false` enabled colours; they now disable them
  (`isSupported()`, `supportsColor()`).
- README examples now compile under `strict` TypeScript.

### Added

- `ExitRequest`, `HelpRequestedExit` and `VersionRequestedExit` are exported from
  the root entry, as the README's library-mode example already assumed.
- `CLI#middleware()` and `CommandBuilder#command()` are part of the public types
  (both already existed at runtime and were documented).
- `"./package.json"` is exported.

### Changed

- `ActionHandler` may return any value (previously `void`), and `requireAuth()`
  accepts a token getter that returns `null`.
- Pattern (`'user:*'`) and wildcard (`'*'`) subscriptions on `Emitter` now infer
  the `(eventName, payload)` handler parameters.
- Release tooling: `npm run check`, `test:package` (installs the packed archive
  and imports every entry with ESM, CommonJS and NodeNext type resolution),
  CI on Node 18–24, manual trusted-publishing workflow; tests and lint now
  cover `tests/`, examples run against the sources with a local `tsx`.

## [3.1.0] - 2026-08-17

### Security

- Updated the release test and coverage toolchain to Vitest 3.2.6 and refreshed its transitive lockfile dependencies, clearing npm audit findings while preserving Node 18 support and legacy decorator test compatibility.
- Updated website build and routing dependencies (Vite, PostCSS, and React Router) and refreshed their lockfile dependencies to clear npm audit findings for the deployed documentation site.

### Fixed

- Hardened the release gate used after 3.0.0:
  - Plugin `command:before` handlers now use the shared event and action-context types instead of `any`.
  - Example integration tests tolerate cold `npx tsx` startup on Windows and CI while clearing their process watchdogs after completion.
  - Production bundles no longer emit source maps that would reference source files excluded from the npm tarball.
- Restored repository-wide Prettier conformance for source, tests, documentation, examples, and website assets.

## [3.0.0] - 2026-08-16

### Migrating from 2.x

3.0.0 and 3.1.0 were never published to npm; 3.2.0 is the first 3.x release.
The exported names are the same as in 2.0.2, but these changes can break code:

- **No peer dependencies.** `@oxog/emitter`, `@oxog/pigment`, `@oxog/plugin` and
  `@oxog/types` are no longer installed or used. Types that 2.x re-exported
  from them (`Emitter`, `createEmitter`, `EventMap`, `EmitterOptions`,
  `Pigment`, `PigmentOptions`, `Styler`, `ColorSupport`, `OxogPlugin`,
  `OxogKernel`, `MaybePromise`, `DeepPartial`, …) are now defined by
  `@oxog/cli` itself. Import them from `@oxog/cli` (or `@oxog/cli/plugins` for
  the pigment types) instead of the ecosystem packages; an `Emitter` created by
  `@oxog/emitter` is not an `instanceof` the `@oxog/cli` `Emitter`. You can
  remove the four packages from your dependencies if nothing else uses them.
- **`createPigment()` is synchronous.** In `@oxog/cli/plugins` it returns a
  `Pigment` instead of `Promise<Pigment | null>`. `await createPigment()` keeps
  working; `createPigment().then(...)` must become a direct call. `getPigment()`
  still returns a promise, but it never resolves to `null` and accepts options.
- **Global options reach subcommands.** Options declared on the app
  (`app.option(...)`) are now parsed for every command and appear in the
  action's `options`; in 2.x they were treated as unknown options and dropped,
  so a global value-taking option's value could become a positional argument. When a global
  and a command option share a name or alias, the command option wins.
- **The color plugin always provides `pigment` and `chalk`** in the action
  context (2.x only did so when `@oxog/pigment` was installed).

### Removed

- **Zero runtime dependencies**: Removed the `@oxog/emitter`, `@oxog/pigment`,
  `@oxog/plugin`, and `@oxog/types` peer dependencies
  - `dependencies` is now empty and `peerDependencies` no longer exist
  - Consumers no longer need to install ecosystem packages
  - **BREAKING**: Code importing directly from `@oxog/emitter`, `@oxog/pigment`,
    `@oxog/plugin`, or `@oxog/types` must migrate to the built-in equivalents
    (see Changed below)

### Added

- **Object Config API**: Define CLIs declaratively with `cli({ commands: {...} })`
  - Available from the root entry and the new `@oxog/cli/config` subpath
  - Nested commands, aliases, argument/option records, defaults, middleware
- **Decorator API**: `@CLI`, `@Command`, `@Argument`, `@Option` decorators plus
  the `CLIApplication` base class, via the new `@oxog/cli/decorator` subpath
  - Uses legacy (experimental) TypeScript decorators; no `reflect-metadata` needed
- Vendored typed event `Emitter` (wildcard/pattern subscriptions, `emitAsync`,
  configurable error strategies, max-listener warnings) exported from the root
- Vendored chainable color API (`createPigment()`, modifiers, 256-color,
  truecolor hex/rgb) exported from `@oxog/cli/plugins`
- 31 tests for the config/decorator APIs; 86 emitter and 77 pigment tests

### Changed

- The color plugin now uses the built-in pigment — always available, no dynamic
  import, identical Chalk-compatible surface
- README and docs repositioned around zero-dependency; ecosystem packages are
  no longer referenced
- Test count grew to 839 passing tests across 25 files; coverage 98.95% lines /
  96.52% branches against the >=95% thresholds

### Fixed

- Global (app-level) options now parse into command action contexts
- `hexToAnsi` handles `#abc` shorthand and invalid input without emitting NaN
- MCP server no longer generates duplicate `cli` imports; its decorator template
  matches the real package exports
- `tsup` declaration build: aliased the `CLI` type import in `src/api/decorator.ts`
  to avoid a value/type name collision with the exported `CLI` decorator function
- Repaired the ESLint config (registered `typescript-eslint` plugin and parser)
- Raised flaky spinner example test timeouts

## [2.0.2] - 2026-04-09

### Changed

- Removed unused internal helpers (prompt key reader, table text wrapper) and
  unused imports. No public API changes.

## [2.0.1] - 2026-01-25

### Fixed

- **Router**: Fixed command routing to allow flags before subcommands
  - `cli --verbose build` now correctly routes to the `build` command
  - Previously, options before commands would cause routing failures

- **Array Options**: Fixed naive comma splitting that broke values like "San Francisco, CA"
  - Arrays now accumulate via multiple flag occurrences: `--tag a --tag b`
  - No automatic comma splitting (use custom `coerce` function if needed)
  - Preserves values with commas as single elements

- **process.exit Pollution**: Removed `process.exit()` calls from library code
  - Added `exitOnError` option (default: `true`) to control exit behavior
  - When `exitOnError: false`, errors propagate for library users to handle
  - Added `ExitRequest`, `HelpRequestedExit`, `VersionRequestedExit` error classes
  - Help and version plugins now throw instead of calling `process.exit`

- **Middleware Plugin Coupling**: Decoupled middleware plugin from core CLI class
  - Removed `as any` casts and magic property checks
  - Added typed `_addGlobalMiddleware` and `_middlewarePluginActive` properties
  - Cleaner interface for plugin integration

- **Kernel Dependency Resolution**: Fixed plugin dependency ordering
  - Plugins can now be registered in any order
  - Dependencies resolved at `initialize()` using topological sort
  - Circular dependency detection with clear error messages
  - Example: `kernel.register(pluginB)` before `kernel.register(pluginA)` now works

- **Context Type Safety**: Improved kernel context initialization
  - Changed from unsafe `{} as TContext` to `Object.create(null)`
  - Cleaner prototype chain for context objects

### Changed

- Middleware tests updated to use new `_addGlobalMiddleware` interface
- Parser tests updated for new array accumulation behavior
- Kernel tests updated for deferred dependency resolution
- Test count increased to 667 passing tests

### Migration Guide

If you were relying on comma-separated array values:

```typescript
// Before (2.0.0): --tags "a,b,c" -> ['a', 'b', 'c']
// After (2.0.1): --tags "a,b,c" -> ['a,b,c']

// New way to pass multiple values:
// --tags a --tags b --tags c -> ['a', 'b', 'c']

// Or use custom coerce for comma splitting:
.option('--tags <tags>', 'Tags', {
  type: 'array',
  coerce: (v) => String(v).split(',').map(s => s.trim())
})
```

## [2.0.0] - 2026-01-15

### Added

- Full @oxog ecosystem integration
- Re-exports from @oxog/types, @oxog/emitter, @oxog/plugin, @oxog/pigment

### Changed

- Migrated to peer dependencies for @oxog packages
- Updated plugin interfaces to use @oxog/plugin standards

## [1.1.0] - 2026-01-07

### Added

- 🎨 **promptPlugin** - Interactive command-line prompts with 10 prompt types
  - `input()` - Text input
  - `password()` - Masked password input
  - `confirm()` - Yes/no confirmation
  - `select()` - Single choice selection
  - `multiselect()` - Multiple choice selection
  - `autocomplete()` - Fuzzy search autocomplete
  - `number()` - Numeric input with validation
  - `date()` - Date input
  - `editor()` - Multi-line text editor
  - `wizard()` - Multi-step form wizard
- 📊 **progressPlugin** - Progress bars with ETA and rate display
  - Single progress bar support
  - Multi-progress bar manager
  - Customizable format strings (:bar, :percent, :eta, :rate)
- 📋 **tablePlugin** - Formatted table output
  - 6 border styles: none, single, double, rounded, heavy, ascii
  - Column alignment (left, center, right)
  - Custom formatters
  - Auto-width calculation
- ⚙️ **configPlugin** - Configuration file support
  - JSON, YAML, TOML, .env file parsing (zero dependencies)
  - Environment variable override with prefix
  - Nested path access (e.g., `config.get('database.host')`)
  - Hot reload support
- 🔧 **completionPlugin** - Shell completion generation
  - Bash, Zsh, Fish support
  - Auto-detection of current shell
  - Built-in `completion` command

### Changed

- Added `describe()` method alias to CommandBuilder (now both `description()` and `describe()` work)
- Improved type definitions with explicit utility interfaces
- Updated LLMS.md documentation with new plugins

### Fixed

- Fixed `ColorUtils` type not being exported from types.ts
- Fixed fuzzyFilter return type handling in autocomplete

## [1.0.0] - 2026-01-03

### Added

- 🎉 Initial release of @oxog/cli
- ✅ Zero runtime dependencies CLI framework
- 🔧 Fluent builder API for command definition
- 🎨 Full TypeScript support with strict mode
- 🔌 Micro-kernel plugin architecture
- 📦 Core plugins: help, version, validation, color, spinner, logger, middleware
- 🌈 ANSI color support for beautiful terminal output
- ⏳ Elegant loading spinners with multiple states
- 📝 Structured logging with multiple levels
- ✅ Argument and option validation
- 🔀 Command middleware support
- 🌳 Nested command hierarchy support
- 🧪 100% test coverage (606/606 tests passing)
- 📚 Comprehensive documentation and examples

### Features

- Type-safe command definitions
- Argument parsing with validation and coercion
- Option parsing with aliases, types, and defaults
- Global and command-specific options
- Command aliases for alternative names
- Middleware chain execution (global before command-specific)
- Plugin lifecycle hooks (install, onInit, onDestroy)
- Event bus for plugin communication
- Context sharing between plugins
- Error handling with custom error codes
- Help text generation
- Version display
- Levenshtein distance for command suggestions

### Examples

- 17 example applications demonstrating all features
- Basic CLI usage
- API styles (fluent builder vs object config)
- Interactive prompts
- Output formatting (spinners, colors, tables)
- Validation
- Real-world scenarios
- Plugin development
- Error handling
- Config file support
- Shell completions
- Progress bars
- Advanced options

## [0.1.0] - 2025-12-XX

### Added

- Initial project setup
- TypeScript configuration
- Build system with tsup
- Test framework with vitest
- ESLint and Prettier configuration

---

## How to Update This Changelog

1. Add new entries under the "Unreleased" section
2. Move entries to appropriate version sections when releasing
3. Follow the format: [Added], [Changed], [Deprecated], [Removed], [Fixed], [Security]
4. Use semantic commit messages as reference

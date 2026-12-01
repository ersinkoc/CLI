import { CodeBlock } from '@/components/CodeBlock';
import { TableOfContents } from '@/components/TableOfContents';
import { cn } from '@/lib/utils';
import { codeExamples } from '@/lib/constants';

const docsContent =
  `# Introduction

@oxog/cli is a TypeScript framework for building command-line tools. It has zero runtime dependencies: the argument parser, plugin kernel, event emitter, colors, prompts, spinners, progress bars and tables are all implemented inside the package.

## Features

- Zero dependencies - no runtime, peer or transitive dependencies
- TypeScript first - ships its own type declarations for ESM and CommonJS
- Three API styles - fluent builder, object config, or legacy TypeScript decorators
- Plugin system - a small kernel with lifecycle events and dependency ordering
- Built-in output helpers - color, spinner, logger, progress bar and table plugins
- Parsing details handled - grouped short flags, \`--no-<flag>\` negation, variadic arguments, global options, "Did you mean ...?" suggestions

## Installation

\`\`\`bash
npm install @oxog/cli
\`\`\`

## Basic Usage

Here's the simplest CLI you can create:

\`\`\`typescript
` +
  codeExamples.quickStart.trim() +
  `
\`\`\`

\`\`\`bash
$ npx tsx cli.ts greet World
Hello, World!
$ npx tsx cli.ts greet --loud World
HELLO, WORLD!
\`\`\`

## Architecture Overview

- API layer - \`cli()\` with the fluent builder or a config object, plus the decorator API in \`@oxog/cli/decorator\`
- CLI and commands - the \`CLI\` object owns a tree of \`Command\` objects with their arguments, options, middleware and action
- Parser - tokenizes argv, routes to the matching (sub)command and parses options and arguments
- Kernel - registers plugins, orders them by their dependencies and emits lifecycle events
- Plugins - core plugins (help, version, validation) and optional plugins (color, spinner, logger, middleware, prompt, progress, table, config, completion)
- Utilities - ANSI colors, terminal helpers, Levenshtein and fuzzy matching

## Next Steps

- Learn about [Commands](/docs/commands)
- Explore [API Styles](/docs/fluent-api)
- Check out [Examples](/examples)
`;

const installationContent =
  `# Installation

@oxog/cli is available on npm and can be installed with any package manager.

## npm

\`\`\`bash
npm install @oxog/cli
\`\`\`

## yarn

\`\`\`bash
yarn add @oxog/cli
\`\`\`

## pnpm

\`\`\`bash
pnpm add @oxog/cli
\`\`\`

## bun

\`\`\`bash
bun add @oxog/cli
\`\`\`

## No Peer Dependencies

@oxog/cli 3.x has no dependencies and no peer dependencies.

## Upgrading from 2.x

3.2.0 is the first 3.x release on npm (the previous release was 2.0.2). The exported names are unchanged, but:

- \`@oxog/types\`, \`@oxog/emitter\`, \`@oxog/plugin\` and \`@oxog/pigment\` are no longer used. Import the types they provided (\`Emitter\`, \`createEmitter\`, \`EventMap\`, \`MaybePromise\`, \`DeepPartial\`, ...) from \`@oxog/cli\`, and the pigment types from \`@oxog/cli/plugins\`. You can remove the four packages if nothing else uses them.
- \`createPigment()\` from \`@oxog/cli/plugins\` is synchronous and returns a \`Pigment\` (\`await createPigment()\` still works).
- Options declared on the app are now parsed for every command and appear in the action's \`options\`.
- The color plugin always provides \`pigment\` and \`chalk\` in the action context.

## Entry Points

- \`@oxog/cli\` - \`cli()\`, the \`CLI\` and command types, error classes, parser, kernel, \`Emitter\` and utilities
- \`@oxog/cli/plugins\` - all core and optional plugins, plus \`createPigment()\`
- \`@oxog/cli/config\` - \`cli()\` for the object config API
- \`@oxog/cli/decorator\` - \`@CLI\`, \`@Command\`, \`@Argument\`, \`@Option\` and \`CLIApplication\`

Every entry point ships ESM and CommonJS builds with type declarations.

\`\`\`typescript
import { cli } from '@oxog/cli';
import { colorPlugin, spinnerPlugin } from '@oxog/cli/plugins';
import { CLI, Command, CLIApplication } from '@oxog/cli/decorator';
\`\`\`

## TypeScript Configuration

The package works with \`strict\` mode and with the \`NodeNext\` or \`bundler\` module resolution. The decorator API uses legacy (experimental) decorators, so enable them if you use it:

\`\`\`json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "experimentalDecorators": true
  }
}
\`\`\`

## Requirements

- Node.js 18 or higher
`;

const quickStartContent =
  `# Quick Start

Let's create your first CLI with @oxog/cli.

## Step 1 Create a Project

Create a new directory and initialize your project:

\`\`\`bash
mkdir my-cli
cd my-cli
npm init -y
npm pkg set type=module
npm install @oxog/cli
npm install -D typescript tsx @types/node
\`\`\`

## Step 2 Create Your CLI

Create a file named \`cli.ts\`:

\`\`\`typescript
` +
  codeExamples.quickStart.trim() +
  `
\`\`\`

## Step 3 Run It

\`\`\`bash
$ npx tsx cli.ts greet World
Hello, World!
$ npx tsx cli.ts greet --loud World
HELLO, WORLD!
$ npx tsx cli.ts --version
1.0.0
\`\`\`

Running it without arguments, or with \`--help\`, prints the generated help:

\`\`\`bash
$ npx tsx cli.ts --help
Usage: myapp [command] [options]

Commands:
  greet                Greet someone
\`\`\`

## Step 4 Make It Executable

Compile to JavaScript and point \`bin\` at the output. Add a shebang as the first line of \`cli.ts\`:

\`\`\`typescript
#!/usr/bin/env node
\`\`\`

Then compile with \`tsc\` (for example with \`"outDir": "dist"\` in \`tsconfig.json\`) and add to \`package.json\`:

\`\`\`json
{
  "name": "my-cli",
  "version": "1.0.0",
  "type": "module",
  "bin": {
    "my-cli": "./dist/cli.js"
  },
  "dependencies": {
    "@oxog/cli": "^3.2.1"
  }
}
\`\`\`

\`\`\`bash
npx tsc
npm link
my-cli greet World
\`\`\`

## Next Steps

- Add [subcommands](/docs/subcommands)
- Handle [arguments](/docs/arguments) and [options](/docs/options)
- Use [middleware](/docs/middleware)
- Create [plugins](/docs/plugins)
`;

const cliStructureContent =
  `# CLI Structure

Understanding how @oxog/cli processes a command line will help you build better CLIs.

## Architecture Overview

\`\`\`text
┌─────────────────────────────────────┐
│         API Layer                   │
│  (Fluent | Config | Decorator)      │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│         CLI                         │
│  Command tree, global options       │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│         Parser                      │
│  Tokenizer | Router | Options/Args  │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│         Kernel                      │
│  Plugins | Lifecycle events         │
└─────────────────────────────────────┘
\`\`\`

## Component Overview

### CLI
Created by \`cli(name)\` or \`cli(options)\`. Holds the version, description, global options, registered plugins and the top-level commands, and runs the application with \`run()\` or \`runAsync()\`.

### Command
A node in the command tree: its arguments, options, aliases, middleware, action and nested subcommands.

### CLIKernel
Registers plugins, calls their \`onInit\` hooks in dependency order and emits lifecycle events (\`command:before\`, \`command:after\`, \`help\`, \`version\`, \`error\`).

### Parser
Tokenizes argv (long and short options, \`--opt=value\`, grouped short flags such as \`-vf\`, the \`--\` separator) and parses option values and positional arguments.

### Router
Walks the command tree with the positional words of argv, skipping options and their values, so \`myapp --config x.json build\` still reaches \`build\`.

## Data Flow

\`\`\`text
argv → tokenize → route to command → parse options and arguments
     → command:before event (plugins, middlewarePlugin chain)
     → command middleware (when middlewarePlugin is not installed)
     → action handler
     → command:after event
\`\`\`

Errors thrown anywhere in this flow are emitted as the \`error\` event and then reported (see [Error Handling](/docs/error-handling)).

## Next Steps

- Learn about [Commands](/docs/commands)
- Explore [Arguments](/docs/arguments)
- Understand [Options](/docs/options)
`;

const commandsContent =
  `# Commands

Commands are the core building blocks of your CLI. Each command represents a specific action users can perform.

## Creating Commands

Call \`.command()\` on the app. It returns a \`CommandBuilder\` for that command, so start each new top-level command from \`app\` again:

\`\`\`typescript
` +
  codeExamples.quickStart.trim() +
  `
\`\`\`

## Command Properties

Each command can have:

- \`description\` - shown in the help output (\`.describe()\` and \`.description()\` are the same)
- \`arguments\` - positional values the command accepts
- \`options\` - flags that modify command behavior
- \`aliases\` - alternative names
- \`action\` - the function that runs when the command is invoked
- \`middleware\` - functions that wrap the action

## Command Aliases

\`.alias()\` accepts one or more alternative names:

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli('pkg');

app
  .command('install')
  .alias('i', 'add')
  .describe('Install a package')
  .argument('<package>', 'Package name')
  .action(({ args }) => {
    console.log(\`Installing \${args.package}\`);
  });

app.run();
\`\`\`

\`\`\`bash
$ pkg install lodash
Installing lodash
$ pkg i lodash
Installing lodash
\`\`\`

## Running Without a Command

There is no default command. Running the CLI without arguments prints the help. An unknown command fails with exit code 1 and a suggestion when a command name is close enough:

\`\`\`bash
$ pkg instal lodash
Command "instal" not found

Did you mean "install"?
\`\`\`

## Next Steps

- Add [Arguments](/docs/arguments) to your commands
- Add [Options](/docs/options) for configuration
- Create [Subcommands](/docs/subcommands) for organization
`;

const argumentsContent =
  `# Arguments

Arguments are positional values that commands accept, such as file paths or identifiers. In the fluent API, \`.argument(def, description)\` takes the definition string and an optional description.

## Required Arguments

Required arguments are written with angle brackets \`<name>\`:

\`\`\`typescript
app
  .command('greet')
  .argument('<name>', 'Who to greet')
  .action(({ args }) => {
    console.log(\`Hello, \${args.name}!\`);
  });
\`\`\`

When a required argument is missing, the CLI prints \`Missing required argument: name\` and \`Validation failed\` and exits with code 1.

## Optional Arguments

Optional arguments use square brackets \`[name]\`. A missing optional argument is \`undefined\`:

\`\`\`typescript
app
  .command('greet')
  .argument('<name>', 'Who to greet')
  .argument('[greeting]', 'Greeting word')
  .action(({ args }) => {
    const greeting = typeof args.greeting === 'string' ? args.greeting : 'Hello';
    console.log(\`\${greeting}, \${args.name}!\`);
  });
\`\`\`

## Variadic Arguments

Add \`...\` to collect all remaining values into an array. Only the last argument can be variadic:

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli('fs');

app
  .command('copy')
  .argument('<source>', 'Source file')
  .argument('<dest...>', 'Destination directories')
  .action(({ args }) => {
    const dest = args.dest as string[];
    console.log(\`Copying \${args.source} to: \${dest.join(', ')}\`);
  });

app.run();
\`\`\`

\`\`\`bash
$ fs copy a.txt out1 out2
Copying a.txt to: out1, out2
\`\`\`

## Argument Types and Defaults

Arguments declared with \`.argument()\` are strings. To get a number, a default value, a custom \`coerce\` or \`validate\` function, declare the argument with the [object config API](/docs/config-api), which accepts a full \`ArgumentDef\`:

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli({
  name: 'calc',
  commands: {
    add: {
      description: 'Add two numbers',
      arguments: {
        x: { type: 'number', required: true },
        y: { type: 'number', default: 1 },
      },
      action: ({ args }) => {
        console.log(Number(args.x) + Number(args.y));
      },
    },
  },
});

app.run();
\`\`\`

\`\`\`bash
$ calc add 2 3
5
$ calc add 2
3
$ calc add two
Argument x expects a number, got "two"
Validation failed
\`\`\`

## Next Steps

- Add [Options](/docs/options) for flags
- Create [Subcommands](/docs/subcommands)
`;

const optionsContent =
  `# Options

Options (also known as flags) modify command behavior. They can be short (\`-v\`) or long (\`--verbose\`). \`.option(flags, description, definition)\` is available on the app (global options) and on every command.

## Basic Options

A flag without a value placeholder is a boolean. \`<value>\` makes the option take a value:

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli('tool');

app
  .command('build')
  .option('--verbose', 'Enable verbose logging')
  .option('-o, --output <dir>', 'Output directory', { default: 'dist' })
  .action(({ options }) => {
    if (options.verbose) {
      console.log('Verbose mode enabled');
    }
    console.log(\`Output: \${options.output}\`);
  });

app.run();
\`\`\`

\`\`\`bash
$ tool build
Output: dist
$ tool build --verbose -o out
Verbose mode enabled
Output: out
$ tool build --output=lib
Output: lib
\`\`\`

A boolean flag that is not passed is absent from \`options\` (not \`false\`), unless you give it a \`default\`.

## Short Options

Short aliases can be grouped: \`-vf\` is \`-v -f\`, and in \`-vo dist\` the value goes to the last flag.

\`\`\`typescript
app.option('-v, --verbose', 'Enable verbose logging').option('-f, --force', 'Force operation');
\`\`\`

## Option Types

Values are strings unless the option has a \`type\`. A \`<number>\` placeholder implies \`type: 'number'\`; any other placeholder needs the type set explicitly:

\`\`\`typescript
app
  .option('--port <number>', 'Port number', { default: 3000 })
  .option('--retries <n>', 'Retry count', { type: 'number', default: 3 })
  .option('--host <address>', 'Host address', { default: 'localhost' });
\`\`\`

A non-numeric value for a number option fails with \`Option --port expects a number, got "abc"\`.

## Option Choices

Restrict values to specific choices:

\`\`\`typescript
app.option('--format <type>', 'Output format', {
  choices: ['json', 'yaml', 'toml'],
});
\`\`\`

Passing another value fails before the action runs:

\`\`\`text
Option --format must be one of: json, yaml, toml (got "xml")
Validation failed
\`\`\`

## Validation and Coercion

\`coerce\` converts the raw string; \`validate\` returns \`true\` or an error message:

\`\`\`typescript
app.option('--port <port>', 'Port number', {
  coerce: (value) => Number.parseInt(value, 10),
  validate: (value) => (typeof value === 'number' && value > 0 && value < 65536) || 'Invalid port',
});
\`\`\`

## Repeated and Array Options

A repeated scalar option keeps the last value. Options with \`...\` in the placeholder (or \`type: 'array'\`) collect every occurrence:

\`\`\`typescript
app.option('--include <dir...>', 'Directories to include');
// tool --include src --include lib  →  options.include = ['src', 'lib']
\`\`\`

Values are not split on commas. Use \`coerce\` if you want that.

## Negatable Options

Any boolean option can be turned off with \`--no-<name>\`; the last occurrence wins. You can also declare the negated form directly:

\`\`\`typescript
app.option('--color', 'Enable colors', { default: true });
// tool --no-color  →  options.color = false

app.option('--no-cache', 'Disable the cache');
// tool --no-cache  →  options.cache = false
\`\`\`

For backward compatibility the raw \`'no-<name>': true\` key is reported as well.

## Global Options

Options declared on the app are parsed for every command and appear in the action's \`options\`. When a global and a command option share a name, the command option wins.

## Unknown and Required Options

Unknown options are ignored by default. Create the app with \`strict: true\` to reject them (\`Unknown option: --zzz\`). The \`required\` flag of an option is enforced by the \`validationPlugin()\` (see [Core Plugins](/docs/core-plugins)).

## Next Steps

- Learn about [Subcommands](/docs/subcommands)
- Add [Middleware](/docs/middleware)
`;

const subcommandsContent =
  `# Subcommands

Subcommands organize related commands hierarchically, like Git or Docker.

## Creating Subcommands

Calling \`.command()\` on a \`CommandBuilder\` creates a nested command and returns the builder for that child. Keep a reference to the parent when it has several children:

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli('docker').version('1.0.0').describe('Container management CLI');

// docker container ...
const container = app.command('container').describe('Manage containers').alias('c');

container
  .command('ls')
  .describe('List containers')
  .alias('list', 'ps')
  .option('--all', 'Show all containers')
  .action(({ options }) => {
    console.log(options.all ? 'Listing all containers...' : 'Listing running containers...');
  });

container
  .command('stop')
  .describe('Stop a container')
  .argument('<id>', 'Container ID')
  .action(({ args }) => {
    console.log(\`Stopping container \${args.id}...\`);
  });

// docker image ...
const image = app.command('image').describe('Manage images');

image
  .command('build')
  .describe('Build an image')
  .argument('<path>', 'Build context path')
  .option('-t, --tag <name>', 'Image tag')
  .action(({ args, options }) => {
    console.log(\`Building image from \${args.path}...\`);
    if (options.tag) console.log(\`Tag: \${options.tag}\`);
  });

app.run();
\`\`\`

\`\`\`bash
$ docker container ls --all
Listing all containers...
$ docker c ps
Listing running containers...
$ docker image build . -t web:latest
Building image from ....
Tag: web:latest
$ docker container rm abc
Command "rm" not found
\`\`\`

A command group without its own action or arguments rejects an unknown subcommand with \`UnknownCommandError\` (exit code 1). Running the group without a subcommand prints its help and exits with code 0:

\`\`\`bash
$ docker image
Usage: docker image <command>

Manage images

Commands:
  build                Build an image
\`\`\`

## Deep Nesting

You can nest as deep as needed. Each \`.command()\` call goes one level down:

\`\`\`typescript
const instances = app.command('aws').command('ec2').command('instances');

instances.command('start').action(() => console.log('Starting instance'));
instances.command('stop').action(() => console.log('Stopping instance'));
// myapp aws ec2 instances start
\`\`\`

## Global Options

Options declared on the app are available to every command and subcommand, and may appear before or after the command path (\`myapp --verbose deploy\` and \`myapp deploy --verbose\` are equivalent). Options declared on a parent command are not inherited by its children.

\`\`\`typescript
app.option('--verbose', 'Enable verbose logging').option('--config <path>', 'Config file');

app.command('deploy').action(({ options }) => {
  // options.verbose and options.config are available here
  console.log(options.verbose, options.config);
});
\`\`\`

## Next Steps

- Learn about [Middleware](/docs/middleware)
- Explore [Plugins](/docs/plugins)
`;

const middlewareContent =
  `# Middleware

Middleware functions run before a command's action. Use them for cross-cutting concerns like logging, authentication or loading shared state.

A middleware has the signature \`(ctx, next) => void | Promise<void>\`. It receives the same \`ActionContext\` as the action and calls \`await next()\` to continue the chain; the action runs at the end of the chain, so \`await next()\` resolves after the action has finished. Throwing stops the chain and the action. A middleware that returns without calling \`next()\` skips the remaining middleware, but the action still runs.

## Global and Command Middleware

\`\`\`typescript
` +
  codeExamples.middleware.trim() +
  `
\`\`\`

\`\`\`bash
$ myapp deploy --token abc
[INFO] Running: deploy
Deploying...
$ myapp deploy
[INFO] Running: deploy
Authentication required
\`\`\`

- \`command.use(mw)\` adds middleware to one command. It works without any plugin.
- \`app.middleware(mw)\` adds global middleware for every command. It requires \`middlewarePlugin()\`; without the plugin, global middleware is not run.

## Execution Order

Global middleware runs first, in registration order, followed by the command's middleware and then the action. Code after \`await next()\` runs once the action has finished:

\`\`\`typescript
import { cli } from '@oxog/cli';
import { middlewarePlugin } from '@oxog/cli/plugins';

const app = cli('myapp').use(middlewarePlugin());

app.middleware(async (_ctx, next) => {
  console.log('1: before');
  await next();
  console.log('1: after next()');
});

app
  .command('test')
  .use(async (_ctx, next) => {
    console.log('2: before');
    await next();
  })
  .action(() => console.log('3: action'));

app.run();
\`\`\`

\`\`\`bash
$ myapp test
1: before
2: before
3: action
1: after next()
\`\`\`

Middleware runs after the \`command:before\` listeners of all plugins, so context utilities such as \`ctx.spinner\` are already available and \`--help\` (with \`helpPlugin()\`) is handled before any middleware runs. The \`command:after\` event is emitted after the whole chain.

## requireAuth Helper

\`requireAuth()\` from \`@oxog/cli/plugins\` builds a middleware that throws a \`CLIError\` (code \`AUTH_REQUIRED\`, exit code 1) when the token getter returns a falsy value, so the CLI prints \`Authentication required\` and exits with code 1:

\`\`\`typescript
import { requireAuth } from '@oxog/cli/plugins';

app
  .command('publish')
  .option('--token <key>', 'Auth token')
  .use(requireAuth((ctx) => (typeof ctx.options.token === 'string' ? ctx.options.token : null)))
  .action(() => console.log('Publishing...'));
\`\`\`

## Conditional Middleware

\`\`\`typescript
app.middleware(async (ctx, next) => {
  if (ctx.command.name === 'deploy') {
    console.log('Running deployment checks...');
  }
  await next();
});
\`\`\`

## Next Steps

- Explore [Plugins](/docs/plugins)
- Learn about [Error Handling](/docs/error-handling)
`;

const fluentAPIContent =
  `# Fluent Builder API

The fluent builder API provides a chainable syntax for building CLIs.

## Basic Usage

\`\`\`typescript
` +
  codeExamples.fluentApi.trim() +
  `
\`\`\`

\`\`\`bash
$ myapp build
Building to dist...
$ myapp build --watch
Building in watch mode...
$ myapp serve -p 8080
Server running on port 8080
\`\`\`

## Method Chaining

App methods return the app; \`.command()\` returns a \`CommandBuilder\`, whose methods return the same builder:

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli('myapp')
  .version('1.0.0') // CLI
  .describe('My CLI') // CLI
  .option('--verbose'); // CLI

const build = app
  .command('build') // CommandBuilder for "build"
  .option('--watch'); // CommandBuilder for "build"

build.command('docs'); // CommandBuilder for the nested "build docs"
build.parent(); // the CLI app

build
  .command('api') // CommandBuilder for "build api"
  .action(() => {})
  .parent() // back to the "build" builder
  .command('site'); // adds "build site"
\`\`\`

Calling \`.command()\` on a builder creates a subcommand, not a sibling. \`.parent()\` returns the builder of the parent command for a nested command, and the CLI app for a top-level command.

## Configuration Flow

1. Create the app with \`cli(name)\` or \`cli(options)\`
2. Configure it (version, description, global options, plugins)
3. Add commands with \`app.command(name)\`
4. Configure each command (description, arguments, options, aliases, middleware)
5. Set the action handler with \`.action(handler)\`
6. Run with \`app.run()\` or \`await app.runAsync()\`

## Next Steps

- Compare with [Object Config API](/docs/config-api)
- Explore [Decorator API](/docs/decorator-api)
`;

const configAPIContent =
  `# Object Config API

The object config API defines the CLI declaratively with a single object passed to \`cli()\`. It is exported from \`@oxog/cli\` and, for convenience, from \`@oxog/cli/config\`.

## Basic Usage

\`\`\`typescript
` +
  codeExamples.configApi.trim() +
  `
\`\`\`

\`\`\`bash
$ myapp build -o out
Building to out...
$ myapp d production --force
Deploying to production (forced)...
\`\`\`

## Configuration Structure

\`cli(options)\` accepts a \`CLIOptions\` object:

\`\`\`typescript
import type { ArgumentDef, CLIOptions, CommandDef, OptionDef } from '@oxog/cli';

// Shape of the config object (simplified)
type Config = {
  name: string;
  version?: string;
  description?: string;
  strict?: boolean; // reject unknown options
  exitOnError?: boolean; // default true
  plugins?: CLIOptions['plugins'];
  options?: Record<string, Omit<OptionDef, 'name'>>; // global options, keyed by name
  commands?: Record<string, CommandDef>; // keyed by command name
};

// A command definition
type Command = {
  description?: string;
  aliases?: string[];
  arguments?: Record<string, Omit<ArgumentDef, 'name'>>; // in positional order
  options?: Record<string, Omit<OptionDef, 'name'>>;
  commands?: Record<string, CommandDef>; // nested subcommands
  action?: CommandDef['action'];
  middleware?: CommandDef['middleware'];
};
\`\`\`

The record key is the name. Arguments are positional in the order of their keys.

## Nested Commands

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli({
  name: 'db',
  commands: {
    migrate: {
      description: 'Database migrations',
      commands: {
        up: { action: () => console.log('Migrating up') },
        down: {
          arguments: { steps: { type: 'number', default: 1 } },
          action: ({ args }) => console.log(\`Rolling back \${args.steps} step(s)\`),
        },
      },
    },
  },
});

app.run();
\`\`\`

\`\`\`bash
$ db migrate up
Migrating up
$ db migrate down 2
Rolling back 2 step(s)
\`\`\`

## Combining Styles

The object returned by \`cli(options)\` is the same \`CLI\` as in the fluent API, so you can keep adding commands, options and plugins with method calls.

## Loading Commands from Modules

Because commands are plain objects, they can live in separate modules:

\`\`\`typescript
import { cli, type CommandDef } from '@oxog/cli';

// e.g. exported from ./commands/build.ts
const build: CommandDef = {
  description: 'Build the project',
  action: () => console.log('Building...'),
};

const app = cli({ name: 'myapp', commands: { build } });

app.run();
\`\`\`

## Next Steps

- Compare with [Fluent Builder API](/docs/fluent-api)
- Explore [Decorator API](/docs/decorator-api)
`;

const decoratorAPIContent =
  `# Decorator API

The decorator API defines commands as methods of a class. It is exported from \`@oxog/cli/decorator\` and uses legacy TypeScript decorators, so set \`"experimentalDecorators": true\` in \`tsconfig.json\`. No \`reflect-metadata\` is needed.

## Basic Usage

\`\`\`typescript
` +
  codeExamples.decoratorApi.trim() +
  `
\`\`\`

\`\`\`bash
$ myapp build "src/**" -w
Building src/**...
Watch mode enabled
$ myapp test --filter parser
Running tests...
Filter: parser
\`\`\`

## Available Decorators

### CLI decorator
\`@CLI(options)\` is a class decorator that takes the same \`CLIOptions\` as \`cli()\`:

\`\`\`typescript
import { CLI, CLIApplication } from '@oxog/cli/decorator';

@CLI({ name: 'myapp', version: '1.0.0', description: 'My CLI Application' })
class MyCLI extends CLIApplication {}
\`\`\`

### Command decorator
\`@Command(name?, def?)\` registers a method as a command. The name defaults to the method name; \`def\` accepts \`description\`, \`aliases\` and \`middleware\`.

\`\`\`typescript
import { CLI, Command, CLIApplication } from '@oxog/cli/decorator';

@CLI({ name: 'myapp' })
class MyCLI extends CLIApplication {
  @Command('build', { description: 'Build the project', aliases: ['b'] })
  build() {
    console.log('Building...');
  }
}
\`\`\`

### Argument decorator
\`@Argument(name, def?)\` binds a positional argument to a parameter. Arguments are required unless \`required: false\` is passed.

\`\`\`typescript
import { CLI, Command, Argument, CLIApplication } from '@oxog/cli/decorator';

@CLI({ name: 'myapp' })
class MyCLI extends CLIApplication {
  @Command('greet', { description: 'Greet someone' })
  greet(@Argument('name') name: string) {
    console.log(\`Hello, \${name}!\`);
  }
}
\`\`\`

### Option decorator
\`@Option(name, def?)\` binds an option (name without dashes) to a parameter. \`def\` is an \`OptionDef\` without the name: \`alias\`, \`type\`, \`default\`, \`choices\`, \`description\`, ...

\`\`\`typescript
import { CLI, Command, Option, CLIApplication } from '@oxog/cli/decorator';

@CLI({ name: 'myapp' })
class MyCLI extends CLIApplication {
  @Command('serve')
  serve(@Option('port', { alias: 'p', type: 'number', default: 3000 }) port: number) {
    console.log(\`Listening on \${port}\`);
  }
}
\`\`\`

## CLIApplication

Extend \`CLIApplication\` to get:

- \`run(argv?)\` and \`runAsync(argv?)\` - assemble the CLI and run it
- \`toCLI()\` - assemble and return the underlying \`CLI\` object
- \`plugins()\` - override to return plugins to register

\`\`\`typescript
import type { CLIPlugin } from '@oxog/cli';
import { CLI, Command, CLIApplication } from '@oxog/cli/decorator';
import { spinnerPlugin } from '@oxog/cli/plugins';

@CLI({ name: 'myapp' })
class MyCLI extends CLIApplication {
  protected plugins(): CLIPlugin[] {
    return [spinnerPlugin()];
  }

  @Command('hello')
  hello() {
    console.log('Hello!');
  }
}

await new MyCLI().runAsync(['hello']);
\`\`\`

## Next Steps

- Compare with [Fluent Builder API](/docs/fluent-api)
- Explore [Object Config API](/docs/config-api)
`;

const pluginsContent =
  `# Plugin System

@oxog/cli uses a small micro-kernel with a plugin system for extensibility.

## What are Plugins

A plugin is an object with a name, a version and an \`install(kernel)\` function. Plugins can:

- Listen to lifecycle events (\`command:before\`, \`command:after\`, \`help\`, \`version\`, \`error\`)
- Add utilities to the action context (that is how \`spinner\`, \`logger\`, \`table\`, ... are provided)
- Add options or commands to the app in \`onInit\`
- Depend on other plugins

## Using Plugins

Register plugins with \`.use()\`, or pass them in the \`plugins\` array of \`cli(options)\`. The built-in plugins are factory functions exported from \`@oxog/cli/plugins\`:

\`\`\`typescript
import { cli } from '@oxog/cli';
import { promptPlugin, spinnerPlugin, tablePlugin } from '@oxog/cli/plugins';

const app = cli('myapp').use(promptPlugin()).use(spinnerPlugin()).use(tablePlugin());
\`\`\`

Context fields added by plugins (\`prompt\`, \`spinner\`, \`table\`, ...) are optional in the \`ActionContext\` type. Use \`!\` or a check when you know the plugin is installed.

## Plugin Structure

\`\`\`typescript
import type { CLIKernel } from '@oxog/cli';

// The CLIPlugin interface (simplified)
interface PluginShape {
  readonly name: string; // unique, kebab-case
  readonly version: string;
  readonly dependencies?: readonly string[]; // names of plugins to initialize first
  install(kernel: CLIKernel): void; // called by app.use()
  onInit?(context: Record<string, unknown>): void | Promise<void>; // before the first run; context.app is the CLI
  onDestroy?(): void | Promise<void>; // when unregistered
  onError?(error: Error): void;
}
\`\`\`

## Creating Simple Plugins

\`\`\`typescript
import { cli, type CLIPlugin, type CommandBeforeEvent } from '@oxog/cli';

const timingPlugin: CLIPlugin = {
  name: 'timing',
  version: '1.0.0',
  install(kernel) {
    let start = 0;
    kernel.on('command:before', (data) => {
      start = Date.now();
      console.log(\`Starting: \${(data as CommandBeforeEvent).command.name}\`);
    });
    kernel.on('command:after', () => {
      console.log(\`Finished in \${Date.now() - start}ms\`);
    });
  },
};

const app = cli('myapp').use(timingPlugin);
\`\`\`

## Plugin Configuration

Plugins that take options are usually written as factory functions:

\`\`\`typescript
import type { CLIPlugin } from '@oxog/cli';

function bannerPlugin(options: { text: string }): CLIPlugin {
  return {
    name: 'banner',
    version: '1.0.0',
    install(kernel) {
      kernel.on('command:before', () => {
        console.log(options.text);
      });
    },
  };
}

app.use(bannerPlugin({ text: '== myapp ==' }));
\`\`\`

## Next Steps

- Explore [Core Plugins](/docs/core-plugins)
- Learn [Creating Plugins](/docs/creating-plugins)
`;

const corePluginsContent =
  `# Core Plugins

The core plugins are exported from \`@oxog/cli/plugins\`. They are not loaded automatically: register the ones you want with \`.use()\`.

## Built-in Help and Version

Without any plugin, the CLI already handles:

- no arguments, \`--help\` - prints the help
- \`--version\` - prints the version set with \`.version()\`

This applies unless your app defines its own \`help\` or \`version\` options.

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli('myapp').version('1.0.0').describe('My awesome CLI');

app
  .command('build')
  .describe('Build the project')
  .option('--watch', 'Watch for changes')
  .action(() => {});

app.option('-v, --verbose', 'Verbose output');

app.run();
\`\`\`

\`\`\`bash
$ myapp --help
Usage: myapp [command] [options]

Commands:
  build                Build the project

Options:
  -v, --verbose        Verbose output
$ myapp --version
1.0.0
\`\`\`

\`myapp build --help\` prints the help for \`build\` (its usage, arguments and options, followed by the global options) and does not run \`build\`:

\`\`\`bash
$ myapp build --help
Usage: myapp build [options]

Build the project

Options:
  --watch              Watch for changes

Global Options:
  -v, --verbose        Verbose output
\`\`\`

To print your own help text, pass \`helpFormatter\` when creating the app. It receives \`{ app, command, argv }\`, where \`command\` is the command help was requested for (undefined for the app help):

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli({
  name: 'myapp',
  helpFormatter: ({ app, command }) =>
    command ? \`Help for \${app.name} \${command.name}\` : \`\${app.name}: \${[...app.commands.keys()].join(', ')}\`,
});
\`\`\`

## Help Plugin

\`helpPlugin()\` registers a \`--help\` option (with \`-h\` when that alias is free) and prints a formatted help page; \`myapp build --help\` prints the help for \`build\`. Pass \`format\` to render your own text (it takes precedence over the app's \`helpFormatter\`). It receives \`{ app, command, commandDef }\`: for command help, \`command\` is the command path such as \`"db migrate"\` and \`commandDef\` is the command itself:

\`\`\`typescript
import { cli } from '@oxog/cli';
import { helpPlugin } from '@oxog/cli/plugins';

const app = cli('myapp').describe('My awesome CLI').use(helpPlugin());

app.command('build').describe('Build the project').action(() => {});

app.run();
\`\`\`

\`\`\`bash
$ myapp -h

My awesome CLI

Usage:
  $ myapp [command] [options]

Commands:
  build            Build the project

Help:
  -h, --help            Show this help message

\`\`\`

\`\`\`typescript
import { helpPlugin } from '@oxog/cli/plugins';

app.use(
  helpPlugin({
    format: ({ app }) => \`\${app.name} - commands: \${[...app.commands.keys()].join(', ')}\`,
  })
);
\`\`\`

## Version Plugin

\`versionPlugin()\` registers a \`--version\` option and prints the version. Options: \`version\` (overrides the app version) and \`format\`:

\`\`\`typescript
import { versionPlugin } from '@oxog/cli/plugins';

app.version('1.0.0').use(versionPlugin({ format: (v) => \`myapp v\${v}\` }));
// myapp --version  →  myapp v1.0.0
\`\`\`

To use the version from \`package.json\`, read it at runtime:

\`\`\`typescript
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

app.version(pkg.version);
\`\`\`

## Validation Plugin

The parser already rejects missing required arguments, invalid numbers, values outside \`choices\` and failed \`validate\` functions. \`validationPlugin()\` adds checks before the action runs, most importantly for options marked \`required: true\`:

\`\`\`typescript
import { cli } from '@oxog/cli';
import { validationPlugin } from '@oxog/cli/plugins';

const app = cli('myapp').use(validationPlugin());

app
  .command('deploy')
  .argument('<env>', 'Environment')
  .option('--region <region>', 'Cloud region', { required: true })
  .action(({ args, options }) => {
    console.log(\`Deploying to \${args.env} in \${options.region}\`);
  });

app.run();
\`\`\`

\`\`\`bash
$ myapp deploy staging
Missing required option: --region
$ myapp deploy staging --region eu-west-1
Deploying to staging in eu-west-1
\`\`\`

## Next Steps

- Explore [Optional Plugins](/docs/optional-plugins) for additional features
- Learn [Creating Plugins](/docs/creating-plugins)
`;

const optionalPluginsContent =
  `# Optional Plugins

@oxog/cli ships a set of optional plugins. They are part of the package (no extra installs) and exported from \`@oxog/cli/plugins\`.

## Installation

\`\`\`typescript
import { cli } from '@oxog/cli';
import {
  colorPlugin,
  completionPlugin,
  configPlugin,
  loggerPlugin,
  middlewarePlugin,
  progressPlugin,
  promptPlugin,
  spinnerPlugin,
  tablePlugin,
} from '@oxog/cli/plugins';

const app = cli('myapp')
  .use(colorPlugin())
  .use(completionPlugin())
  .use(configPlugin({ name: 'myapp' }))
  .use(loggerPlugin())
  .use(middlewarePlugin())
  .use(progressPlugin())
  .use(promptPlugin())
  .use(spinnerPlugin())
  .use(tablePlugin());
\`\`\`

Each plugin adds its utility to the action context. The context fields are optional in the types, hence the \`!\` in the examples below.

## Prompt Plugin

Interactive prompts: \`input\`, \`password\`, \`confirm\`, \`select\`, \`multiselect\`, \`autocomplete\`, \`number\`, \`date\`, \`editor\` and \`wizard\`. Prompts read from an interactive terminal (TTY). When stdin is not a terminal (piped or redirected input, CI), a prompt fails with a \`CLIError\` (code \`PROMPT_NOT_TTY\`): \`Cannot prompt "Name?": stdin is not an interactive terminal (TTY)\`.

\`\`\`typescript
import { promptPlugin } from '@oxog/cli/plugins';

app.use(promptPlugin());

app.command('init').action(async ({ prompt }) => {
  // Text input
  const name = await prompt!.input({
    message: 'Project name:',
    default: 'my-project',
    validate: (v) => v.length > 0 || 'Name is required',
  });

  // Password input (masked)
  const token = await prompt!.password({ message: 'API Token:' });

  // Single selection
  const framework = await prompt!.select({
    message: 'Choose framework:',
    choices: [
      { value: 'react', label: 'React', hint: 'Popular UI library' },
      { value: 'vue', label: 'Vue', hint: 'Progressive framework' },
      { value: 'svelte', label: 'Svelte', hint: 'Compiler-based' },
    ],
  });

  // Multiple selection
  const features = await prompt!.multiselect({
    message: 'Select features:',
    choices: ['typescript', 'eslint', 'prettier', 'testing'],
    required: true,
  });

  // Confirmation
  const confirmed = await prompt!.confirm({ message: 'Create project?', default: true });

  // Number input
  const port = await prompt!.number({ message: 'Port:', default: 3000, min: 1, max: 65535 });

  // Autocomplete with search
  const country = await prompt!.autocomplete({
    message: 'Select country:',
    choices: ['USA', 'UK', 'Germany', 'France', 'Japan'],
    limit: 5,
  });

  console.log({ name, token, framework, features, confirmed, port, country });
});
\`\`\`

## Progress Plugin

Progress bars with percentage, ETA and rate:

\`\`\`typescript
import { progressPlugin } from '@oxog/cli/plugins';

app.use(progressPlugin());

app.command('download').action(async ({ progress }) => {
  const bar = progress!.create({
    total: 100,
    format: 'Downloading [:bar] :percent :eta',
  });

  for (let i = 1; i <= 100; i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    bar.update(i);
  }
  bar.complete();
});
\`\`\`

### Progress Options

- \`total\` - total value (required)
- \`current\` - initial value
- \`width\` - bar width in characters
- \`completeChar\` / \`incompleteChar\` - bar characters
- \`format\` - format string (default \`:bar :percent :eta\`)
- \`showPercentage\`, \`showETA\` - toggles

Bar methods: \`update(value)\`, \`increment(delta?)\`, \`setTotal(total)\`, \`complete()\`, \`stop()\`. The bar is drawn only when stdout is a TTY; otherwise nothing is printed.

\`progress.multi()\` returns a manager for several bars (\`create(options)\`, \`remove(bar)\`, \`stop()\`):

\`\`\`typescript
app.command('sync').action(({ progress }) => {
  const multi = progress!.multi();
  const upload = multi.create({ total: 10 });
  const download = multi.create({ total: 5 });
  upload.increment();
  download.complete();
  multi.stop();
});
\`\`\`

### Format Tokens

- \`:bar\` - the progress bar
- \`:percent\` - percentage complete
- \`:current\` / \`:total\` - current and total value
- \`:eta\` - estimated time remaining
- \`:elapsed\` - elapsed time
- \`:rate\` - items per second
- \`:bytes\` / \`:totalBytes\` - current and total value formatted as bytes

## Table Plugin

Formatted tables with six border styles: \`none\`, \`single\` (default), \`double\`, \`rounded\`, \`heavy\` and \`ascii\`.

\`\`\`typescript
import { cli } from '@oxog/cli';
import { tablePlugin } from '@oxog/cli/plugins';

const app = cli('myapp').use(tablePlugin());

app.command('list').action(({ table }) => {
  const rows = [
    { name: 'app-1', status: 'running', port: 3000 },
    { name: 'app-2', status: 'stopped', port: 3001 },
  ];

  table!.print(rows, {
    border: 'rounded',
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'status', header: 'Status' },
      { key: 'port', header: 'Port', align: 'right' },
    ],
  });
});

app.run();
\`\`\`

\`\`\`bash
$ myapp list
╭───────┬─────────┬──────╮
│ Name  │ Status  │ Port │
├───────┼─────────┼──────┤
│ app-1 │ running │ 3000 │
│ app-2 │ stopped │ 3001 │
╰───────┴─────────┴──────╯
\`\`\`

\`table.render(rows, options)\` returns the table as a string instead of printing it. \`table.create(options)\` returns a table you fill row by row:

\`\`\`typescript
app.command('status').action(({ table }) => {
  const t = table!.create({ border: 'ascii' });
  t.addRow({ name: 'api', status: 'up' }).addRow({ name: 'db', status: 'down' });
  t.print(); // or t.render() for the string
});
\`\`\`

### Table Options

- \`columns\` - keys or column definitions (\`key\`, \`header\`, \`width\`, \`align\`, \`format\`)
- \`border\` - border style
- \`header\` - show the header row (default: true)
- \`padding\` - cell padding (default: 1)

## Config Plugin

Loads configuration from files, environment variables and defaults:

\`\`\`typescript
import { configPlugin } from '@oxog/cli/plugins';

app.use(
  configPlugin({
    name: 'myapp', // used for the default file names
    defaults: { port: 3000, host: 'localhost' },
    envPrefix: 'MYAPP', // MYAPP_PORT=8080 sets "port"
  })
);

app.command('start').action(({ config }) => {
  // Get a value with a default
  const port = config!.get('port', 3000);

  // Dot paths read nested values (MYAPP_DATABASE_HOST sets "database.host")
  const dbHost = config!.get('database.host', 'localhost');

  // The whole merged object and the file it came from
  console.log(port, dbHost, config!.config, config!.filePath);
});
\`\`\`

### Supported Files

By default, these files are searched in the current directory: \`myapp.config.json\`, \`myapp.config.js\`, \`.myapprc\`, \`.myapprc.json\`, \`.myapprc.yaml\`, \`.myapprc.yml\`, \`.myapprc.toml\` and \`.env\`, then a \`myapp\` key in \`package.json\`. Use \`searchPaths\` and \`fileNames\` to change this.

## Completion Plugin

Shell completion scripts for bash, zsh and fish:

\`\`\`typescript
import { completionPlugin } from '@oxog/cli/plugins';

app.use(completionPlugin());

// Adds a "completion" command:
// myapp completion bash             - print the bash completion script
// myapp completion zsh              - print the zsh completion script
// myapp completion fish             - print the fish completion script
// myapp completion bash --install   - print installation instructions
\`\`\`

Pass \`commandName\` to rename the command. Inside actions, \`completion.generate(shell)\` returns a script and \`completion.detectShell()\` guesses the current shell.

### Installation

\`\`\`bash
# Bash
myapp completion bash >> ~/.bashrc
source ~/.bashrc

# Zsh
myapp completion zsh >> ~/.zshrc
source ~/.zshrc

# Fish
myapp completion fish > ~/.config/fish/completions/myapp.fish
\`\`\`

## Color Plugin

Terminal colors through a built-in chainable, Chalk-compatible API (\`pigment\`, also available as \`chalk\`) and the older function API (\`color\`):

\`\`\`typescript
import { colorPlugin } from '@oxog/cli/plugins';

app.use(colorPlugin());

app.command('status').action(({ color, pigment }) => {
  // Chainable API
  console.log(pigment!.red.bold('Error!'));
  console.log(pigment!.green.italic('Success!'));
  console.log(pigment!.hex('#ff6600').underline('Custom color'));
  console.log(pigment!.bgBlue.white(' Badge '));

  // Function API
  console.log(color!.green('✓ Success'));
  console.log(color!.bold(color!.cyan('Important')));
  console.log(color!.hex('#ff6600', 'Orange text'));
  console.log(color!.rgb(255, 100, 0, 'Custom color'));
});
\`\`\`

Colors are disabled automatically when output is not a terminal, when \`NO_COLOR\` is set, or with \`FORCE_COLOR=0\`. The pigment API is also available outside actions:

\`\`\`typescript
import { createPigment } from '@oxog/cli/plugins';

const pigment = createPigment();
console.log(pigment.yellow.bold('Warning'));
\`\`\`

## Spinner Plugin

Loading indicators. \`spinner.start(text)\` returns a running spinner:

\`\`\`typescript
import { spinnerPlugin } from '@oxog/cli/plugins';

app.use(spinnerPlugin());

app.command('install').action(async ({ spinner }) => {
  const spin = spinner!.start('Installing dependencies...');

  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    spin.succeed('Dependencies installed!');
  } catch {
    spin.fail('Installation failed');
  }
});
\`\`\`

### Spinner Methods

- \`update(text)\` or \`spin.text = text\` - change the text
- \`succeed(text?)\` - stop with a success mark (✔)
- \`fail(text?)\` - stop with a failure mark (✖)
- \`warn(text?)\` - stop with a warning mark (⚠)
- \`info(text?)\` - stop with an info mark (ℹ)

When stdout is not a TTY, the spinner prints its text once instead of animating.

## Logger Plugin

Leveled logging (\`debug\`, \`info\`, \`warn\`, \`error\`):

\`\`\`typescript
import { cli } from '@oxog/cli';
import { loggerPlugin } from '@oxog/cli/plugins';

const app = cli('myapp').use(loggerPlugin({ level: 'debug' }));

app.command('build').action(({ logger }) => {
  logger!.debug('Starting build...');
  logger!.info('Building project');
  logger!.warn('Deprecated API detected');

  // Extra arguments are printed after the message
  logger!.info('Request completed', { duration: 150, status: 200 });
});

app.run();
\`\`\`

\`\`\`bash
$ myapp build
[DEBUG] Starting build...
[INFO] Building project
[WARN] Deprecated API detected
[INFO] Request completed { duration: 150, status: 200 }
\`\`\`

Options: \`level\` (minimum level, default \`info\`) and \`timestamp\` (prefix ISO timestamps). When the command has a truthy \`verbose\` option, every level is printed. \`warn\` writes to stderr via \`console.warn\`, \`error\` via \`console.error\`.

## Middleware Plugin

Enables global middleware registered with \`app.middleware()\`. See [Middleware](/docs/middleware).

## Next Steps

- Learn [Creating Plugins](/docs/creating-plugins)
- Explore [Core Plugins](/docs/core-plugins)
`;

const creatingPluginsContent =
  `# Creating Plugins

Build your own plugins to extend @oxog/cli.

## Plugin Basics

A plugin is a \`CLIPlugin\` object. \`install(kernel)\` runs when the plugin is registered with \`app.use()\`; \`onInit(context)\` runs once before the first command, with \`context.app\` set to the CLI:

\`\`\`typescript
import { cli, type CLI, type CLIPlugin } from '@oxog/cli';

const myPlugin: CLIPlugin = {
  name: 'my-plugin',
  version: '1.0.0',
  install(kernel) {
    kernel.on('command:before', () => {
      console.log('Command started!');
    });
  },
  onInit(context) {
    // Add a global option and a command to the app
    const app = context.app as CLI;
    app.option('--trace', 'Print a trace line');
    app.command('plugin-info').action(() => console.log('Hello from plugin!'));
  },
};

const app = cli('myapp').use(myPlugin);

app.command('build').action(() => console.log('Building...'));

app.run();
\`\`\`

\`\`\`bash
$ myapp build
Command started!
Building...
$ myapp plugin-info
Command started!
Hello from plugin!
\`\`\`

## Event System

The kernel emits these events. Handlers receive one data argument (typed as \`unknown\`; cast it to the matching event type) and may be async:

- \`command:before\` - \`{ command, context }\` (\`CommandBeforeEvent\`), before middleware and the action
- \`command:after\` - \`{ command, context }\` (\`CommandAfterEvent\`), after the action finished
- \`help\` - \`{ app, command, argv }\` (\`HelpEvent\`) when help is printed; \`command\` is set for command help
- \`version\` - \`{ version }\` when \`versionPlugin()\` prints the version
- \`error\` - the thrown \`Error\`

\`\`\`typescript
import type { CLIPlugin, CommandAfterEvent, CommandBeforeEvent } from '@oxog/cli';

const loggerPlugin: CLIPlugin = {
  name: 'event-logger',
  version: '1.0.0',
  install(kernel) {
    kernel.on('command:before', (data) => {
      console.log(\`Started: \${(data as CommandBeforeEvent).command.name}\`);
    });
    kernel.on('command:after', (data) => {
      console.log(\`Finished: \${(data as CommandAfterEvent).command.name}\`);
    });
    kernel.on('error', (error) => {
      console.error(\`Error: \${(error as Error).message}\`);
    });
  },
};
\`\`\`

\`kernel.on()\` returns an unsubscribe function. The kernel also offers \`emit(event, data)\`, \`off(event, handler?)\`, \`has(name)\`, \`get(name)\`, \`list()\` and \`getContext()\`.

## Adding Context Utilities

Built-in plugins provide \`spinner\`, \`logger\`, etc. by setting fields on the action context in \`command:before\`. Your plugin can do the same; \`ActionContext\` has no index signature, so read custom fields with a cast:

\`\`\`typescript
import { cli, type ActionContext, type CLIPlugin, type CommandBeforeEvent } from '@oxog/cli';

interface ApiClient {
  get(path: string): Promise<string>;
}

type WithApi = ActionContext & { api: ApiClient };

function apiPlugin(options: { baseUrl: string }): CLIPlugin {
  return {
    name: 'api',
    version: '1.0.0',
    install(kernel) {
      kernel.on('command:before', (data) => {
        const { context } = data as CommandBeforeEvent;
        const api: ApiClient = { get: async (path) => \`GET \${options.baseUrl}\${path}\` };
        (context as WithApi).api = api;
      });
    },
  };
}

const app = cli('myapp').use(apiPlugin({ baseUrl: 'https://api.example.com' }));

app.command('status').action(async (ctx) => {
  console.log(await (ctx as WithApi).api.get('/status'));
});

app.run();
\`\`\`

\`\`\`bash
$ myapp status
GET https://api.example.com/status
\`\`\`

## Plugin Dependencies

List the names of plugins that must be initialized first. Registration order does not matter; missing or circular dependencies fail when the CLI starts.

\`\`\`typescript
import type { CLIPlugin } from '@oxog/cli';

const auditPlugin: CLIPlugin = {
  name: 'audit',
  version: '1.0.0',
  dependencies: ['logger'],
  install() {},
};
\`\`\`

## Publishing Plugins

\`\`\`typescript
// my-cli-plugin/src/index.ts
import type { CLIPlugin } from '@oxog/cli';

export interface Options {
  apiKey?: string;
  timeout?: number;
}

export function myPlugin(options: Options = {}): CLIPlugin {
  return {
    name: 'my-plugin',
    version: '1.0.0',
    install(kernel) {
      kernel.on('command:before', () => {
        // Plugin implementation, using options.apiKey / options.timeout
        void options;
      });
    },
  };
}

export default myPlugin;
\`\`\`

Declare \`@oxog/cli\` as a peer dependency of your plugin package.

## Next Steps

- Explore [Core Plugins](/docs/core-plugins) for reference
- Learn about [Error Handling](/docs/error-handling)
`;

const errorHandlingContent =
  `# Error Handling

## How Errors Are Reported

When a command fails, the CLI emits the \`error\` event and then:

- \`CLIError\` (and subclasses) - prints the message to stderr (or calls \`errorHandler\`, see below) and exits with the error's \`exitCode\`
- \`UnknownCommandError\` - additionally prints a "Did you mean ...?" suggestion when one is close enough
- \`HelpRequestedExit\` / \`VersionRequestedExit\` - exit with code 0 after printing help or the version
- any other error - prints \`Unexpected error: <message>\` and exits with code 1

## Custom Error Handler

Pass \`errorHandler\` to \`cli()\` to report \`CLIError\`s yourself. It replaces the printed message (and the "Did you mean ...?" suggestion); afterwards the CLI still exits with the error's \`exitCode\`, or re-throws it with \`exitOnError: false\`. Errors that are not \`CLIError\`s are reported as \`Unexpected error\` and do not reach the handler:

\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli({
  name: 'myapp',
  errorHandler: (error) => {
    console.error(\`myapp: \${error.message} [\${error.code}]\`);
  },
});

app.command('deploy').action(() => {});

app.run();
\`\`\`

\`\`\`bash
$ myapp deplyo
myapp: Command "deplyo" not found [UNKNOWN_COMMAND]
\`\`\`

## CLIError

Throw \`CLIError(message, code, exitCode = 1)\` for expected failures:

\`\`\`typescript
` +
  codeExamples.errorHandling.trim() +
  `
\`\`\`

\`\`\`bash
$ myapp process
File path is required
$ myapp process --file missing.txt
File not found: missing.txt
\`\`\`

The two commands above exit with codes 2 and 3.

## Built-in Error Classes

All are exported from \`@oxog/cli\` and extend \`CLIError\`:

- \`UnknownCommandError\` - unknown command or subcommand
- \`MissingArgumentError\` - a required argument is missing
- \`InvalidOptionError\` - an option value has the wrong type
- \`UnknownOptionError\` - unknown option in \`strict\` mode
- \`ValidationError\` - parsing or validation failed
- \`ExitRequest\` - base class for clean exits (exit code 0), with \`HelpRequestedExit\` and \`VersionRequestedExit\`

## Library Mode

With \`exitOnError: false\` the CLI never calls \`process.exit()\`. Errors (and help/version exits) are re-thrown from \`runAsync()\` instead:

\`\`\`typescript
import { cli, CLIError, ExitRequest } from '@oxog/cli';

const app = cli({ name: 'myapp', exitOnError: false });

app.command('fail').action(() => {
  throw new CLIError('Something went wrong', 'MY_ERROR', 4);
});

try {
  await app.runAsync(['fail']);
} catch (error) {
  if (error instanceof ExitRequest) {
    // --help or --version was handled
  } else if (error instanceof CLIError) {
    console.log(\`code=\${error.code} exitCode=\${error.exitCode}\`);
  } else {
    throw error;
  }
}
\`\`\`

\`\`\`bash
$ node app.js
Something went wrong
code=MY_ERROR exitCode=4
\`\`\`

The message is still printed to stderr before the error is re-thrown.

## Listening to Errors

A plugin can observe every error through the \`error\` event, for example to send it to a logging service:

\`\`\`typescript
import type { CLIPlugin } from '@oxog/cli';

const errorReporter: CLIPlugin = {
  name: 'error-reporter',
  version: '1.0.0',
  install(kernel) {
    kernel.on('error', (error) => {
      // report (error as Error) somewhere
      void error;
    });
  },
};

app.use(errorReporter);
\`\`\`

## Exit Codes

- \`0\` - success, help or version
- \`1\` - default for \`CLIError\`, validation errors, unknown commands and unexpected errors
- any other code - pass it as the third argument of \`CLIError\`

## Next Steps

- Learn about [Type Safety](/docs/type-safety)
- Explore [Testing](/docs/testing)
`;

const typeSafetyContent =
  `# Type Safety

@oxog/cli is written in TypeScript and ships complete declarations, so the whole API (builders, plugins, context utilities, events, errors) is typed. Parsed values, however, are only known at runtime.

## Parsed Values Are unknown

The action context types \`args\` and \`options\` as \`Record<string, unknown>\`. Their names and types are not inferred from the \`.argument()\` and \`.option()\` strings, so narrow them before use:

\`\`\`typescript
app
  .command('greet')
  .argument('<name>', 'Who to greet')
  .option('--times <number>', 'Number of times', { default: 1 })
  .action(({ args, options }) => {
    const name = String(args.name);
    const times = Number(options.times);
    for (let i = 0; i < times; i++) {
      console.log(\`Hello, \${name}!\`);
    }
  });
\`\`\`

Template literals accept \`unknown\` values, so interpolating \`args.name\` into a string compiles without a conversion.

## Typed Option Helpers

A small typed accessor keeps actions readable:

\`\`\`typescript
import type { ActionContext } from '@oxog/cli';

function stringOption(ctx: ActionContext, name: string): string | undefined {
  const value = ctx.options[name];
  return typeof value === 'string' ? value : undefined;
}

app
  .command('build')
  .option('--out <dir>', 'Output directory')
  .action((ctx) => {
    const out = stringOption(ctx, 'out') ?? 'dist';
    console.log(out.toUpperCase());
  });
\`\`\`

## Custom Types with coerce

\`coerce\` turns the raw string into any value; the result is still \`unknown\` in the action, so pair it with a type guard:

\`\`\`typescript
interface Person {
  name: string;
  age: number;
}

const parsePerson = (value: string): Person => {
  const [name, age] = value.split(',');
  return { name, age: Number(age) };
};

const isPerson = (value: unknown): value is Person =>
  typeof value === 'object' && value !== null && 'name' in value && 'age' in value;

app
  .command('greet')
  .option('--person <data>', 'Person data (name,age)', { coerce: parsePerson })
  .action(({ options }) => {
    if (isPerson(options.person)) {
      console.log(\`Hello \${options.person.name}, age \${options.person.age}\`);
    }
  });
\`\`\`

## Enum Choices

\`\`\`typescript
enum Format {
  JSON = 'json',
  YAML = 'yaml',
  TOML = 'toml',
}

app
  .command('export')
  .option('--format <type>', 'Output format', {
    choices: Object.values(Format),
    default: Format.JSON,
  })
  .action(({ options }) => {
    // choices are checked at runtime, so the cast is safe
    const format = options.format as Format;
    console.log(\`Exporting as \${format}\`);
  });
\`\`\`

## Typed Events

The built-in \`Emitter\` is generic over an event map, and the CLI's own events are described by \`CLIEvents\`:

\`\`\`typescript
import { createEmitter } from '@oxog/cli';

type AppEvents = {
  'build:done': { files: number };
  'build:error': { message: string };
};

const events = createEmitter<AppEvents>();

events.on('build:done', ({ files }) => console.log(\`\${files} files\`));
events.on('build:*', (event, payload) => console.log(event, payload));

events.emit('build:done', { files: 3 });
\`\`\`

## Utility Types

These utility types are exported from \`@oxog/cli\`: \`MaybePromise\`, \`DeepPartial\`, \`DeepReadonly\`, \`DeepRequired\`, \`Prettify\`, \`NonEmptyArray\`, \`Nullable\`, \`Optional\`, \`JsonValue\`, \`JsonObject\`, \`JsonArray\`, \`JsonPrimitive\` and \`Unsubscribe\`.

\`\`\`typescript
import type { DeepPartial, MaybePromise } from '@oxog/cli';

interface Settings {
  server: { host: string; port: number };
}

const overrides: DeepPartial<Settings> = { server: { port: 8080 } };
const load = (): MaybePromise<Settings> => ({ server: { host: 'localhost', port: 3000 } });
\`\`\`

## Next Steps

- Learn about [Testing](/docs/testing)
- Explore [Performance](/docs/performance)
`;

const testingContent =
  `# Testing

Create the app with \`exitOnError: false\` and call \`runAsync(argv)\` so tests can await the command and catch errors instead of the process exiting. The examples use [Vitest](https://vitest.dev); any test runner works.

## Unit Testing Commands

Build the CLI in a function so every test gets a fresh instance:

\`\`\`typescript
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cli } from '@oxog/cli';

function createApp() {
  const app = cli({ name: 'test', exitOnError: false });

  app
    .command('greet')
    .argument('<name>')
    .option('--times <number>', 'Times', { default: 1 })
    .action(({ args, options }) => {
      for (let i = 0; i < Number(options.times); i++) {
        console.log(\`Hello, \${args.name}!\`);
      }
    });

  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('greet command', () => {
  it('greets the specified name', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    await createApp().runAsync(['greet', 'World']);

    expect(log).toHaveBeenCalledWith('Hello, World!');
  });

  it('repeats the greeting', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    await createApp().runAsync(['greet', 'Alice', '--times', '3']);

    expect(log).toHaveBeenCalledTimes(3);
  });
});
\`\`\`

## Testing Error Cases

\`\`\`typescript
import { it, expect, vi } from 'vitest';
import { cli, CLIError, ValidationError } from '@oxog/cli';

it('rejects a missing file option', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});

  const app = cli({ name: 'test', exitOnError: false });
  app
    .command('process')
    .option('--file <path>', 'Input file')
    .action(({ options }) => {
      if (!options.file) {
        throw new CLIError('File is required', 'MISSING_FILE');
      }
    });

  await expect(app.runAsync(['process'])).rejects.toThrow('File is required');
});

it('reports parse errors as ValidationError', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});

  const app = cli({ name: 'test', exitOnError: false });
  app.command('greet').argument('<name>').action(() => {});

  await expect(app.runAsync(['greet'])).rejects.toBeInstanceOf(ValidationError);
});
\`\`\`

## Testing Help and Version

Help and version are reported as \`ExitRequest\` errors in library mode:

\`\`\`typescript
import { it, expect, vi } from 'vitest';
import { cli, HelpRequestedExit, VersionRequestedExit } from '@oxog/cli';

it('prints the version', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const app = cli({ name: 'test', version: '1.2.3', exitOnError: false });

  await expect(app.runAsync(['--version'])).rejects.toBeInstanceOf(VersionRequestedExit);
  expect(log).toHaveBeenCalledWith('1.2.3');

  await expect(app.runAsync(['--help'])).rejects.toBeInstanceOf(HelpRequestedExit);
});
\`\`\`

## Integration Testing

Run the built CLI as a child process to test the real binary, including exit codes:

\`\`\`typescript
import { describe, it, expect } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

describe('CLI integration tests', () => {
  it('shows help', async () => {
    const { stdout } = await run('node', ['dist/cli.js', '--help']);
    expect(stdout).toContain('Usage:');
    expect(stdout).toContain('Commands:');
  });

  it('runs a command', async () => {
    const { stdout } = await run('node', ['dist/cli.js', 'greet', 'World']);
    expect(stdout).toContain('Hello, World!');
  });
});
\`\`\`

## Next Steps

- Learn about [Performance](/docs/performance)
`;

const performanceContent =
  `# Performance

## Package Footprint

@oxog/cli has no runtime dependencies, so installing it adds a single package to \`node_modules\`. The 3.2.1 tarball is 118.8 kB (531.7 kB unpacked, 31 files), which includes ESM and CommonJS builds and type declarations for all four entry points. The package is marked \`sideEffects: false\`, so bundlers can drop the parts you do not import.

## Optimization Tips

### Lazy Loading

Import heavy modules inside the action that needs them, so other commands start faster:

\`\`\`typescript
app.command('report').action(async () => {
  const { createHash } = await import('node:crypto');
  console.log(createHash('sha256').update('report').digest('hex'));
});
\`\`\`

### Register Only the Plugins You Use

Every plugin registers \`command:before\` handlers that run on each invocation. Skip the ones a CLI doesn't need.

### Run Compiled JavaScript

\`tsx\` is convenient during development, but compiling with \`tsc\` (or a bundler) and running the \`.js\` output avoids transpiling on every start.

### Parallel Async Work

Use \`Promise.all\` for independent operations:

\`\`\`typescript
const build = async () => {};
const test = async () => {};
const lint = async () => {};

app.command('check').action(async () => {
  await Promise.all([build(), test(), lint()]);
});
\`\`\`

### Stream Large Files

Process large files incrementally instead of reading them into memory:

\`\`\`typescript
import { createReadStream } from 'node:fs';

app
  .command('count')
  .argument('<file>', 'File to read')
  .action(async ({ args }) => {
    let bytes = 0;
    for await (const chunk of createReadStream(String(args.file))) {
      bytes += (chunk as Buffer).length;
    }
    console.log(\`\${bytes} bytes\`);
  });
\`\`\`

## Profiling

Measure a command with a plugin around the \`command:before\` and \`command:after\` events:

\`\`\`typescript
import type { CLIPlugin } from '@oxog/cli';

const profilePlugin: CLIPlugin = {
  name: 'profile',
  version: '1.0.0',
  install(kernel) {
    let start = process.cpuUsage();
    kernel.on('command:before', () => {
      start = process.cpuUsage();
    });
    kernel.on('command:after', () => {
      const usage = process.cpuUsage(start);
      console.log(\`CPU: user=\${usage.user}µs, system=\${usage.system}µs\`);
    });
  },
};

app.use(profilePlugin);
\`\`\`

## Next Steps

- Explore [Plugins](/docs/plugins)
- Learn about [Error Handling](/docs/error-handling)
`;
export function DocsPage() {
  return <DocsLayout content={docsContent} title="Introduction" />;
}

export function InstallationPage() {
  return <DocsLayout content={installationContent} title="Installation" />;
}

export function QuickStartPage() {
  return <DocsLayout content={quickStartContent} title="Quick Start" />;
}

export function CLIStructurePage() {
  return <DocsLayout content={cliStructureContent} title="CLI Structure" />;
}

export function CommandsPage() {
  return <DocsLayout content={commandsContent} title="Commands" />;
}

export function ArgumentsPage() {
  return <DocsLayout content={argumentsContent} title="Arguments" />;
}

export function OptionsPage() {
  return <DocsLayout content={optionsContent} title="Options" />;
}

export function SubcommandsPage() {
  return <DocsLayout content={subcommandsContent} title="Subcommands" />;
}

export function MiddlewarePage() {
  return <DocsLayout content={middlewareContent} title="Middleware" />;
}

export function FluentAPIPage() {
  return <DocsLayout content={fluentAPIContent} title="Fluent Builder API" />;
}

export function ConfigAPIPage() {
  return <DocsLayout content={configAPIContent} title="Object Config API" />;
}

export function DecoratorAPIPage() {
  return <DocsLayout content={decoratorAPIContent} title="Decorator API" />;
}

export function PluginsPage() {
  return <DocsLayout content={pluginsContent} title="Plugin System" />;
}

export function CorePluginsPage() {
  return <DocsLayout content={corePluginsContent} title="Core Plugins" />;
}

export function CreatingPluginsPage() {
  return <DocsLayout content={creatingPluginsContent} title="Creating Plugins" />;
}

export function OptionalPluginsPage() {
  return <DocsLayout content={optionalPluginsContent} title="Optional Plugins" />;
}

export function ErrorHandlingPage() {
  return <DocsLayout content={errorHandlingContent} title="Error Handling" />;
}

export function TypeSafetyPage() {
  return <DocsLayout content={typeSafetyContent} title="Type Safety" />;
}

export function TestingPage() {
  return <DocsLayout content={testingContent} title="Testing" />;
}

export function PerformancePage() {
  return <DocsLayout content={performanceContent} title="Performance" />;
}

interface DocsLayoutProps {
  content: string;
  title: string;
}

function DocsLayout({ content, title }: DocsLayoutProps) {
  // Parse content to render with proper formatting
  const renderContent = () => {
    const lines = content.split('\n');
    let inCodeBlock = false;
    let codeLanguage = '';
    let codeContent = '';
    const elements: JSX.Element[] = [];
    let listKey = 0;
    let inList = false;
    let listItems: string[] = [];

    const flushCode = () => {
      if (inCodeBlock && codeContent.trim()) {
        elements.push(
          <CodeBlock
            key={`code-${listKey++}`}
            code={codeContent.trim()}
            language={codeLanguage as any}
            showLineNumbers={true}
          />
        );
        codeContent = '';
      }
    };

    const flushList = () => {
      if (inList && listItems.length > 0) {
        elements.push(
          <ul
            key={`list-${listKey++}`}
            className="list-disc list-inside my-4 space-y-2 text-muted-foreground"
          >
            {listItems.map((item, i) => (
              <li key={i}>{parseInline(item)}</li>
            ))}
          </ul>
        );
        listItems = [];
      }
      inList = false;
    };

    const parseInline = (text: string): React.ReactNode => {
      const parts: React.ReactNode[] = [];
      let remaining = text;

      while (remaining.length > 0) {
        const codeMatch = remaining.match(/`([^`]+)`/);
        const linkMatch = remaining.match(/\[([^\]]+)\]\(([^)]+)\)/);

        if (codeMatch && (!linkMatch || codeMatch.index < linkMatch.index)) {
          if (codeMatch.index > 0) {
            parts.push(remaining.slice(0, codeMatch.index));
          }
          parts.push(
            <code
              className="bg-muted/50 hover:bg-muted px-1.5 py-0.5 rounded text-sm font-mono text-foreground transition-colors"
              key={parts.length}
            >
              {codeMatch[1]}
            </code>
          );
          remaining = remaining.slice(codeMatch.index + codeMatch[0].length);
        } else if (linkMatch) {
          if (linkMatch.index > 0) {
            parts.push(remaining.slice(0, linkMatch.index));
          }
          parts.push(
            <a href={linkMatch[2]} className="text-primary hover:underline" key={parts.length}>
              {linkMatch[1]}
            </a>
          );
          remaining = remaining.slice(linkMatch.index + linkMatch[0].length);
        } else {
          parts.push(remaining);
          break;
        }
      }

      return <>{parts}</>;
    };

    lines.forEach((line, idx) => {
      const trimmed = line.trim();

      // Code blocks - handle both formats
      if (trimmed.startsWith('```') || trimmed.startsWith('\\`\\`\\`')) {
        flushList();
        if (inCodeBlock) {
          flushCode();
          inCodeBlock = false;
        } else {
          flushCode();
          inCodeBlock = true;
          const langMatch = trimmed.match(/`{3}(\w*)/);
          codeLanguage = langMatch?.[1]?.trim() || 'typescript';
        }
        return;
      }

      if (inCodeBlock) {
        codeContent += line + '\n';
        return;
      }

      // Flush list before other elements
      if (!trimmed.startsWith('-') && !trimmed.startsWith('*') && inList) {
        flushList();
      }

      // Headers
      if (trimmed.startsWith('#')) {
        flushList();
        const match = trimmed.match(/^(#{1,3})\s+(.+)$/);
        if (match) {
          const level = match[1].length;
          const text = match[2];
          const id = text.toLowerCase().replace(/\s+/g, '-');
          const Tag = `h${level}` as keyof JSX.IntrinsicElements;
          elements.push(
            <Tag
              key={idx}
              id={id}
              className={cn(
                'font-semibold tracking-tight scroll-mt-20',
                level === 1 ? 'text-3xl sm:text-4xl mt-12 mb-4' : '',
                level === 2 ? 'text-2xl sm:text-3xl mt-10 mb-4' : '',
                level === 3 ? 'text-xl sm:text-2xl mt-8 mb-3' : ''
              )}
            >
              {text}
            </Tag>
          );
        }
        return;
      }

      // List items
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        inList = true;
        listItems.push(trimmed.slice(2));
        return;
      }

      // Regular content with inline parsing
      if (trimmed) {
        flushList();
        elements.push(
          <p key={idx} className="my-4 leading-7 text-base text-muted-foreground">
            {parseInline(line)}
          </p>
        );
      } else if (!inList) {
        elements.push(<br key={idx} />);
      }
    });

    flushCode();
    flushList();
    return elements;
  };

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-8">
          <a href="/docs" className="hover:text-foreground">
            Docs
          </a>
          <span>/</span>
          <span className="text-foreground">{title}</span>
        </nav>

        {/* Main content */}
        <article className="prose prose-slate dark:prose-invert prose-headings:font-semibold prose-headings:tracking-tight prose-p:text-muted-foreground prose-a:text-primary prose-a:no-underline hover:prose-a:underline prose-strong:text-foreground prose-code:text-foreground prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-sm prose-pre:bg-transparent prose-pre:p-0 max-w-none">
          <h1 className="text-4xl sm:text-5xl font-bold mb-8 scroll-mt-20">{title}</h1>
          {renderContent()}
        </article>

        {/* Navigation */}
        <div className="mt-16 flex justify-between gap-4 border-t pt-8">
          <a
            href="/docs"
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            ← Previous
          </a>
          <a
            href="/docs/quick-start"
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            Next →
          </a>
        </div>
      </div>

      {/* Table of Contents */}
      <TableOfContents content={content} />
    </div>
  );
}

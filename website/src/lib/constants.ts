export const siteConfig = {
  name: '@oxog/cli',
  description: 'Zero-dependency, type-safe CLI framework with a plugin architecture',
  url: 'https://cli.oxog.dev',
  links: {
    github: 'https://github.com/ersinkoc/CLI',
    npm: 'https://www.npmjs.com/package/@oxog/cli',
  },
};

export const docsNavigation = [
  {
    title: 'Getting Started',
    items: [
      { title: 'Introduction', href: '/docs', id: 'introduction' },
      { title: 'Installation', href: '/docs/installation', id: 'installation' },
      { title: 'Quick Start', href: '/docs/quick-start', id: 'quick-start' },
      { title: 'CLI Structure', href: '/docs/cli-structure', id: 'cli-structure' },
    ],
  },
  {
    title: 'Core Concepts',
    items: [
      { title: 'Commands', href: '/docs/commands', id: 'commands' },
      { title: 'Arguments', href: '/docs/arguments', id: 'arguments' },
      { title: 'Options', href: '/docs/options', id: 'options' },
      { title: 'Subcommands', href: '/docs/subcommands', id: 'subcommands' },
      { title: 'Middleware', href: '/docs/middleware', id: 'middleware' },
    ],
  },
  {
    title: 'API Styles',
    items: [
      { title: 'Fluent Builder', href: '/docs/fluent-api', id: 'fluent-api' },
      { title: 'Object Config', href: '/docs/config-api', id: 'config-api' },
      { title: 'Decorators', href: '/docs/decorator-api', id: 'decorator-api' },
    ],
  },
  {
    title: 'Plugins',
    items: [
      { title: 'Plugin System', href: '/docs/plugins', id: 'plugins' },
      { title: 'Core Plugins', href: '/docs/core-plugins', id: 'core-plugins' },
      { title: 'Optional Plugins', href: '/docs/optional-plugins', id: 'optional-plugins' },
      { title: 'Creating Plugins', href: '/docs/creating-plugins', id: 'creating-plugins' },
    ],
  },
  {
    title: 'Advanced',
    items: [
      { title: 'Error Handling', href: '/docs/error-handling', id: 'error-handling' },
      { title: 'Type Safety', href: '/docs/type-safety', id: 'type-safety' },
      { title: 'Testing', href: '/docs/testing', id: 'testing' },
      { title: 'Performance', href: '/docs/performance', id: 'performance' },
    ],
  },
];

export const apiNavigation = [
  {
    title: 'Classes',
    items: [
      { title: 'CLI', href: '/api/cli', id: 'cli' },
      { title: 'Command', href: '/api/command', id: 'command' },
      { title: 'CommandBuilder', href: '/api/command-builder', id: 'command-builder' },
      { title: 'CLIKernel', href: '/api/kernel', id: 'kernel' },
    ],
  },
  {
    title: 'Interfaces',
    items: [
      { title: 'CLIOptions', href: '/api/cli-options', id: 'cli-options' },
      { title: 'CommandDef', href: '/api/command-def', id: 'command-def' },
      { title: 'ArgumentDef', href: '/api/argument-def', id: 'argument-def' },
      { title: 'OptionDef', href: '/api/option-def', id: 'option-def' },
      { title: 'CLIPlugin', href: '/api/plugin', id: 'plugin' },
      { title: 'ActionContext', href: '/api/action-context', id: 'action-context' },
    ],
  },
  {
    title: 'Functions',
    items: [
      { title: 'cli()', href: '/api/cli-function', id: 'cli-function' },
      { title: 'Command()', href: '/api/command-decorator', id: 'command-decorator' },
      { title: 'Option()', href: '/api/option-decorator', id: 'option-decorator' },
      { title: 'Argument()', href: '/api/argument-decorator', id: 'argument-decorator' },
    ],
  },
  {
    title: 'Types',
    items: [
      { title: 'ParsedArguments', href: '/api/parsed-arguments', id: 'parsed-arguments' },
      { title: 'ParsedOptions', href: '/api/parsed-options', id: 'parsed-options' },
      { title: 'coerce', href: '/api/coercer', id: 'coercer' },
      { title: 'validate', href: '/api/validator', id: 'validator' },
    ],
  },
];

export const examplesNavigation = [
  {
    title: 'Basic Examples',
    items: [
      { title: 'Hello World', href: '/examples/hello-world', id: 'hello-world' },
      { title: 'Greeting Command', href: '/examples/greeting', id: 'greeting' },
      { title: 'File Operations', href: '/examples/file-ops', id: 'file-ops' },
      { title: 'Data Processing', href: '/examples/data-processing', id: 'data-processing' },
    ],
  },
  {
    title: 'Intermediate',
    items: [
      { title: 'Interactive CLI', href: '/examples/interactive', id: 'interactive' },
      { title: 'Progress Bars', href: '/examples/progress', id: 'progress' },
      { title: 'Tables & Output', href: '/examples/tables', id: 'tables' },
      { title: 'Config Files', href: '/examples/config', id: 'config' },
    ],
  },
  {
    title: 'Advanced',
    items: [
      { title: 'Plugin Development', href: '/examples/plugin-dev', id: 'plugin-dev' },
      { title: 'Custom Middleware', href: '/examples/middleware', id: 'middleware' },
      { title: 'Async Commands', href: '/examples/async', id: 'async' },
      { title: 'Error Recovery', href: '/examples/error-recovery', id: 'error-recovery' },
    ],
  },
  {
    title: 'Real-world Apps',
    items: [
      { title: 'Build Tool', href: '/examples/build-tool', id: 'build-tool' },
      { title: 'Deployment CLI', href: '/examples/deployment', id: 'deployment' },
      { title: 'Database Tool', href: '/examples/database', id: 'database' },
    ],
  },
];

export const codeExamples = {
  quickStart: `import { cli } from '@oxog/cli';

const app = cli('myapp').version('1.0.0').describe('My awesome CLI application');

app
  .command('greet')
  .describe('Greet someone')
  .argument('<name>', 'Name to greet')
  .option('--loud', 'Greet loudly')
  .action(({ args, options }) => {
    const message = \`Hello, \${args.name}!\`;
    console.log(options.loud ? message.toUpperCase() : message);
  });

app.run();`,

  fluentApi: `import { cli } from '@oxog/cli';

// Fluent Builder API - chain methods
const app = cli('myapp')
  .version('1.0.0')
  .describe('My CLI Application')
  // Global options
  .option('--verbose', 'Enable verbose logging')
  .option('--config <path>', 'Config file path');

app
  .command('build')
  .describe('Build the project')
  .option('--watch', 'Watch for changes')
  .option('--output <dir>', 'Output directory', { default: 'dist' })
  .action(({ options }) => {
    if (options.watch) {
      console.log('Building in watch mode...');
    } else {
      console.log(\`Building to \${options.output}...\`);
    }
  });

app
  .command('serve')
  .describe('Start development server')
  .option('-p, --port <number>', 'Port number', { default: 3000 })
  .action(({ options }) => {
    console.log(\`Server running on port \${options.port}\`);
  });

app.run();`,

  configApi: `import { cli } from '@oxog/cli';

// Object Config API
const app = cli({
  name: 'myapp',
  version: '1.0.0',
  description: 'My CLI Application',
  options: {
    verbose: { type: 'boolean', alias: 'v', description: 'Enable verbose logging' },
  },
  commands: {
    build: {
      description: 'Build the project',
      options: {
        watch: { type: 'boolean', description: 'Watch for changes' },
        output: { type: 'string', alias: 'o', default: 'dist', description: 'Output directory' },
      },
      action: ({ options }) => {
        console.log(\`Building to \${options.output}...\`);
      },
    },
    deploy: {
      description: 'Deploy to an environment',
      aliases: ['d'],
      arguments: {
        environment: { type: 'string', required: true, description: 'Deployment environment' },
      },
      options: {
        force: { type: 'boolean', description: 'Force deployment' },
      },
      action: ({ args, options }) => {
        console.log(\`Deploying to \${args.environment}\${options.force ? ' (forced)' : ''}...\`);
      },
    },
  },
});

app.run();`,

  decoratorApi: `import { CLI, Command, Argument, Option, CLIApplication } from '@oxog/cli/decorator';

@CLI({
  name: 'myapp',
  version: '1.0.0',
  description: 'My CLI Application',
})
class MyCLI extends CLIApplication {
  @Command('build', { description: 'Build the project' })
  build(
    @Argument('pattern', { description: 'File pattern' }) pattern: string,
    @Option('watch', { type: 'boolean', alias: 'w', description: 'Watch mode' }) watch?: boolean
  ) {
    console.log(\`Building \${pattern}...\`);
    if (watch) {
      console.log('Watch mode enabled');
    }
  }

  @Command('test', { description: 'Run tests' })
  test(
    @Option('coverage', { type: 'boolean', description: 'Generate coverage' }) coverage?: boolean,
    @Option('filter', { type: 'string', description: 'Filter tests' }) filter?: string
  ) {
    console.log('Running tests...');
    if (coverage) console.log('Coverage enabled');
    if (filter) console.log(\`Filter: \${filter}\`);
  }
}

new MyCLI().run();`,

  middleware: `import { cli, CLIError } from '@oxog/cli';
import { middlewarePlugin } from '@oxog/cli/plugins';

const app = cli('myapp').version('1.0.0').use(middlewarePlugin());

// Global middleware - runs before every command (needs middlewarePlugin)
app.middleware(async (ctx, next) => {
  console.log(\`[INFO] Running: \${ctx.command.name}\`);
  await next();
});

// Command-specific middleware
app
  .command('deploy')
  .describe('Deploy application')
  .option('--token <key>', 'Auth token')
  .use(async (ctx, next) => {
    if (!ctx.options.token) {
      throw new CLIError('Authentication required', 'AUTH_REQUIRED');
    }
    await next();
  })
  .action(() => {
    console.log('Deploying...');
  });

app.run();`,

  errorHandling: `import { existsSync } from 'node:fs';
import { cli, CLIError } from '@oxog/cli';

const app = cli('myapp').version('1.0.0');

app
  .command('process')
  .option('--file <path>', 'Input file')
  .action(({ options }) => {
    if (typeof options.file !== 'string') {
      throw new CLIError('File path is required', 'MISSING_FILE', 2);
    }

    if (!existsSync(options.file)) {
      throw new CLIError(\`File not found: \${options.file}\`, 'FILE_NOT_FOUND', 3);
    }

    console.log(\`Processing \${options.file}...\`);
  });

app.run();`,
};

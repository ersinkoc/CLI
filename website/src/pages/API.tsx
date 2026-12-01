import { useParams } from 'react-router-dom';
import { CodeBlock } from '@/components/CodeBlock';
import { cn } from '@/lib/utils';

// Markdown parser for API content
function parseMarkdown(content: string): React.ReactNode {
  const lines = content.split('\n');
  const elements: JSX.Element[] = [];
  let inCodeBlock = false;
  let codeContent = '';
  let codeLanguage = '';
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

    // Code blocks
    if (trimmed.startsWith('```')) {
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
    if (!trimmed.startsWith('-') && inList) {
      flushList();
    }

    // Headers
    if (trimmed.startsWith('#')) {
      flushList();
      const match = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (match) {
        const level = match[1].length;
        const text = match[2].replace(/\*\*([^*]+)\*\*/g, '$1'); // Remove bold markdown
        const id = text.toLowerCase().replace(/\s+/g, '-');
        const Tag = `h${level}` as keyof JSX.IntrinsicElements;
        elements.push(
          <Tag
            key={idx}
            id={id}
            className={cn(
              'font-semibold tracking-tight scroll-mt-20',
              level === 1 ? 'text-2xl sm:text-3xl mt-8 mb-4' : '',
              level === 2 ? 'text-xl sm:text-2xl mt-6 mb-3' : '',
              level === 3 ? 'text-lg sm:text-xl mt-4 mb-2' : ''
            )}
          >
            {parseInline(text)}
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

    // Regular content
    if (trimmed) {
      flushList();
      elements.push(
        <p key={idx} className="my-4 leading-7 text-base text-muted-foreground">
          {parseInline(line)}
        </p>
      );
    }
  });

  flushCode();
  flushList();
  return <>{elements}</>;
}

const apiData: Record<string, { title: string; content: string; code?: string }> = {
  cli: {
    title: 'CLI Interface',
    content: `The CLI application object returned by \`cli()\`. It provides the fluent builder API. The implementation class is exported as \`CLIImplementation\`.

### Creating
\`\`\`typescript
import { cli } from '@oxog/cli';

const app = cli('myapp');
const app2 = cli({ name: 'myapp', version: '1.0.0' });
\`\`\`

### Properties
- \`name: string\` - application name
- \`commands: Map<string, Command>\` - top-level commands
- \`options: OptionDef[]\` - global options
- \`plugins: Set<string>\` - names of registered plugins

### Methods
- \`version(v: string): this\` / \`version(): string\` - set or get the version (\`setVersion(v)\` also sets it)
- \`describe(d: string): this\` - set the description; \`description(d)\` is the same, \`description()\` returns it
- \`command(name: string): CommandBuilder\` - add a top-level command
- \`option(flags: string, description?: string, def?: Partial<OptionDef>): this\` - add a global option
- \`use(plugin: CLIPlugin): this\` - register a plugin
- \`middleware(mw: Middleware): this\` - add global middleware (requires \`middlewarePlugin()\`)
- \`run(argv?: string[]): void\` - run with \`argv\` (default \`process.argv.slice(2)\`) without awaiting
- \`runAsync(argv?: string[]): Promise<void>\` - run and await completion`,
    code: `import { cli } from '@oxog/cli';

const app = cli('myapp').version('1.0.0').describe('My CLI application');

app.command('build').action(() => {
  console.log('Building...');
});

app.run();`,
  },
  command: {
    title: 'Command Class',
    content: `Represents a node of the command tree: its configuration, handler and subcommands. You normally create commands through \`app.command()\` or a config object; \`Command\` objects are what you get from \`app.commands\` and from \`ctx.command\` in actions, middleware and events.

### Properties
- \`name: string\` - command name
- \`description: string\` - help text
- \`aliases: string[]\` - alternative names
- \`parent?: Command\` - parent command (the app's root command for top-level commands)
- \`arguments: ArgumentDef[]\` - argument definitions
- \`options: OptionDef[]\` - option definitions
- \`commands: Map<string, Command>\` - subcommands
- \`action?: ActionHandler\` - action handler
- \`middleware: Middleware[]\` - command middleware

### Methods
- \`addCommand(name: string): Command\` - add a subcommand
- \`findCommand(path: string[]): Command | undefined\` - find a subcommand by path, e.g. \`['config', 'get']\`

The exported \`Command\` class additionally implements \`addArgument(def)\`, \`addOption(def)\`, \`getByNameOrAlias(name)\`, \`getFullName()\`, \`hasChildren()\` and \`getAllNames()\`; they are not part of the \`Command\` interface that \`app.commands\` and \`ctx.command\` are typed with.`,
    code: `import { cli } from '@oxog/cli';

const app = cli('myapp');
app.command('config').describe('Manage config').command('get').describe('Read a value');

const get = app.commands.get('config')?.findCommand(['get']);
console.log(get?.name, get?.description); // get Read a value`,
  },
  'command-builder': {
    title: 'CommandBuilder Interface',
    content: `Returned by \`app.command(name)\`. Every method except \`command\`, \`addCommand\` and \`parent\` returns the same builder for chaining.

### Methods
- \`describe(desc: string)\` / \`description(desc: string)\` - set the command description
- \`argument(def: string, description?: string)\` - add an argument: \`<name>\`, \`[name]\`, \`<name...>\`, \`[name...]\`
- \`option(flags: string, description?: string, def?: Partial<OptionDef>)\` - add an option, e.g. \`'-o, --output <dir>'\`
- \`alias(...aliases: string[])\` - add alternative names
- \`action(handler: ActionHandler)\` - set the action handler
- \`use(middleware: Middleware)\` - add command middleware
- \`command(name: string): CommandBuilder\` - add a subcommand (same as \`addCommand\`) and return its builder
- \`parent()\` - the parent: the CLI app for a top-level command, the parent command's builder for a nested command (\`CommandBuilder<TParent = CLI>\`)`,
    code: `import { cli } from '@oxog/cli';

const app = cli('myapp');

app
  .command('deploy')
  .describe('Deploy the app')
  .alias('d')
  .argument('<env>', 'Target environment')
  .option('-f, --force', 'Skip checks')
  .use(async (ctx, next) => {
    console.log(\`Deploying \${ctx.args.env}\`);
    await next();
  })
  .action(({ options }) => {
    console.log(options.force ? 'Forced' : 'Checked');
  });

app.run();`,
  },
  kernel: {
    title: 'CLIKernel',
    content: `The micro-kernel that manages plugins and events. Plugins receive it in \`install(kernel)\`. The implementation is exported as \`CLIKernel\`; the interface type is \`CLIKernel\` from the types.

### Methods
- \`register(plugin: CLIPlugin): void\` - register a plugin (\`app.use()\` calls this)
- \`unregister(name: string): void\` - unregister a plugin by name (calls its \`onDestroy\`)
- \`has(name: string): boolean\` - whether a plugin is registered
- \`get(name: string): CLIPlugin | undefined\` - get a plugin by name
- \`list(): CLIPlugin[]\` - all registered plugins
- \`emit(event: string, data: unknown): void | Promise<void>\` - emit an event to all listeners
- \`on(event: string, handler): Unsubscribe\` - listen to an event; returns an unsubscribe function
- \`off(event: string, handler?): void\` - remove one listener, or all listeners of the event
- \`getContext(): Readonly<CLIContext>\` - shared context (contains \`app\` once the CLI runs)

### Events
- \`command:before\` - \`{ command, context }\`
- \`command:after\` - \`{ command, context }\`
- \`help\` - \`{ app, command, argv }\` (\`command\` is set for command help)
- \`version\` - \`{ version }\`
- \`error\` - the thrown \`Error\``,
  },
  'cli-options': {
    title: 'CLIOptions Interface',
    content: `Options for \`cli(options)\` and the \`@CLI()\` decorator.

### Properties
- \`name: string\` - application name
- \`version?: string\` - version string (default \`0.0.0\`)
- \`description?: string\` - description for help output
- \`strict?: boolean\` - reject unknown options (default \`false\`)
- \`exitOnError?: boolean\` - call \`process.exit()\` on errors and help/version (default \`true\`); set to \`false\` to have \`runAsync()\` re-throw instead
- \`plugins?: CLIPlugin[]\` - plugins to register
- \`options?: Record<string, Omit<OptionDef, 'name'>>\` - global options, keyed by name
- \`commands?: Record<string, CommandDef>\` - commands, keyed by name
- \`helpFormatter?: (context: HelpContext) => string\` - replaces the built-in help; \`context\` is \`{ app, command, argv }\` and \`command\` is undefined for the app help. \`helpPlugin({ format })\` takes precedence
- \`errorHandler?: (error: CLIError) => void\` - called with every \`CLIError\` instead of printing its message; the CLI then exits with \`error.exitCode\` (or re-throws with \`exitOnError: false\`)`,
    code: `import { cli } from '@oxog/cli';
import { helpPlugin } from '@oxog/cli/plugins';

const app = cli({
  name: 'myapp',
  version: '1.0.0',
  description: 'My CLI application',
  strict: true,
  plugins: [helpPlugin()],
  options: {
    verbose: { type: 'boolean', alias: 'v', description: 'Verbose output' },
  },
});

app.run();`,
  },
  'command-def': {
    title: 'CommandDef Interface',
    content: `Declarative command definition used by the object config API (\`commands\` in \`CLIOptions\`). The record key is the command name.

### Properties
- \`name?: string\` - optional; the record key wins
- \`description?: string\` - command description
- \`aliases?: string[]\` - alternative names
- \`arguments?: Record<string, Omit<ArgumentDef, 'name'>>\` - arguments in positional order, keyed by name
- \`options?: Record<string, Omit<OptionDef, 'name'>>\` - options keyed by name
- \`commands?: Record<string, CommandDef>\` - nested subcommands
- \`action?: ActionHandler\` - action handler
- \`middleware?: Middleware[]\` - command middleware`,
    code: `import { cli, type CommandDef } from '@oxog/cli';

const build: CommandDef = {
  description: 'Build the project',
  aliases: ['b'],
  arguments: {
    input: { type: 'string', required: true, description: 'Input file' },
  },
  options: {
    output: { type: 'string', alias: 'o', default: 'dist' },
    watch: { type: 'boolean', alias: 'w' },
  },
  action: ({ args, options }) => {
    console.log(\`Building \${args.input} to \${options.output}\`);
  },
};

cli({ name: 'myapp', commands: { build } }).run();`,
  },
  'argument-def': {
    title: 'ArgumentDef Interface',
    content: `Definition of a positional argument. \`.argument('<name>')\` creates one from a string; the object config API and \`@Argument()\` accept the full definition.

### Properties
- \`name: string\` - argument name
- \`type?: 'string' | 'number' | 'boolean'\` - value type for coercion
- \`required?: boolean\` - whether the argument is required
- \`variadic?: boolean\` - collect all remaining values into an array
- \`description?: string\` - argument description
- \`default?: unknown\` - value used when the argument is not given
- \`validate?: (value: unknown) => boolean | string\` - return \`true\`, or an error message
- \`coerce?: (value: string) => unknown\` - custom conversion of the raw string`,
  },
  'option-def': {
    title: 'OptionDef Interface',
    content: `Definition of an option. The third parameter of \`.option(flags, description, def)\` is a \`Partial<OptionDef>\`; the object config API and \`@Option()\` take the definition without \`name\`.

### Properties
- \`name: string\` - option name without dashes
- \`alias?: string\` - short flag (single character)
- \`description?: string\` - description for help output
- \`type?: 'string' | 'number' | 'boolean' | 'array' | 'object'\` - value type
- \`required?: boolean\` - enforced by \`validationPlugin()\`
- \`default?: unknown\` - value used when the option is not given
- \`choices?: unknown[]\` - allowed values
- \`validate?: (value: unknown) => boolean | string\` - return \`true\`, or an error message
- \`coerce?: (value: string) => unknown\` - custom conversion of the raw string
- \`negatable?: boolean\` - accept \`--no-<name>\` (boolean options always accept it)`,
    code: `import type { OptionDef } from '@oxog/cli';

const port: OptionDef = {
  name: 'port',
  alias: 'p',
  type: 'number',
  description: 'Server port',
  default: 3000,
  validate: (v) => (typeof v === 'number' && v > 0 && v < 65536) || 'Invalid port',
};`,
  },
  plugin: {
    title: 'CLIPlugin Interface',
    content: `A plugin object registered with \`app.use()\` or the \`plugins\` option.

### Properties
- \`name: string\` - unique plugin name (kebab-case)
- \`version: string\` - plugin version
- \`dependencies?: readonly string[]\` - names of plugins to initialize first
- \`install(kernel: CLIKernel): void\` - called on registration
- \`onInit?(context: CLIContext): void | Promise<void>\` - called once before the first command runs; \`context.app\` is the CLI
- \`onDestroy?(): void | Promise<void>\` - called when the plugin is unregistered
- \`onError?(error: Error): void\` - error hook`,
    code: `import { cli, type CLIPlugin, type CommandBeforeEvent } from '@oxog/cli';

const myPlugin: CLIPlugin = {
  name: 'my-plugin',
  version: '1.0.0',
  install(kernel) {
    kernel.on('command:before', (data) => {
      console.log(\`Running: \${(data as CommandBeforeEvent).command.name}\`);
    });
  },
};

const app = cli('myapp').use(myPlugin);`,
  },
  'action-context': {
    title: 'ActionContext Interface',
    content: `The context passed to action handlers and middleware.

### Properties
- \`args: Record<string, unknown>\` - parsed arguments
- \`options: Record<string, unknown>\` - parsed options (global and command options)
- \`argv: string[]\` - the raw argv
- \`command: Command\` - the command being run
- \`app: CLI\` - the CLI application

### Plugin Utilities
Set by the corresponding plugin, otherwise \`undefined\`:

- \`prompt?: PromptUtils\` - \`promptPlugin()\`
- \`spinner?: SpinnerUtils\` - \`spinnerPlugin()\`
- \`logger?: LoggerUtils\` - \`loggerPlugin()\`
- \`color?: ColorUtils\`, \`pigment?: Pigment\`, \`chalk?: Pigment\` - \`colorPlugin()\`
- \`progress?: ProgressUtils\` - \`progressPlugin()\`: \`create(options)\` and \`multi()\`
- \`table?: TableUtils\` - \`tablePlugin()\`: \`create(options)\`, \`render(rows, options)\` and \`print(rows, options)\`
- \`config?: ConfigUtils\` - \`configPlugin()\`
- \`completion?: CompletionUtils\` - \`completionPlugin()\``,
    code: `import { cli } from '@oxog/cli';
import { loggerPlugin } from '@oxog/cli/plugins';

const app = cli('myapp').use(loggerPlugin());

app
  .command('info')
  .argument('[topic]')
  .action(({ args, options, argv, command, logger }) => {
    logger?.info(\`\${command.name} \${String(args.topic ?? '')}\`, { options, argv });
  });

app.run();`,
  },
  'cli-function': {
    title: 'cli() Function',
    content: `Creates a CLI application.

### Signature
\`\`\`typescript
import type { CLI, CLIOptions } from '@oxog/cli';

declare function cli(nameOrOptions: string | CLIOptions): CLI;
\`\`\`

### Parameters
- \`nameOrOptions\` - the application name, or a \`CLIOptions\` object (object config API)

### Returns
- \`CLI\` - the application object`,
    code: `import { cli } from '@oxog/cli';

// With a name
const app = cli('myapp');

// With options
const app2 = cli({ name: 'myapp', version: '1.0.0' });`,
  },
  'command-decorator': {
    title: 'Command Decorator',
    content: `Method decorator from \`@oxog/cli/decorator\` that registers the method as a command. Requires \`"experimentalDecorators": true\`.

### Signature
\`\`\`typescript
import type { CommandDef } from '@oxog/cli';
import type { MethodDecoratorFn } from '@oxog/cli/decorator';

declare function Command(
  name?: string,
  def?: Omit<CommandDef, 'name' | 'action' | 'arguments' | 'options' | 'commands'>
): MethodDecoratorFn;
\`\`\`

### Parameters
- \`name\` - command name; defaults to the method name
- \`def\` - \`description\`, \`aliases\` and \`middleware\``,
    code: `import { CLI, Command, Argument, CLIApplication } from '@oxog/cli/decorator';

@CLI({ name: 'myapp' })
class MyCLI extends CLIApplication {
  @Command('build', { description: 'Build the project', aliases: ['b'] })
  build(@Argument('pattern') pattern: string) {
    console.log(\`Building \${pattern}...\`);
  }
}

new MyCLI().run();`,
  },
  'option-decorator': {
    title: 'Option Decorator',
    content: `Parameter decorator from \`@oxog/cli/decorator\` that passes an option value to a command method parameter.

### Signature
\`\`\`typescript
import type { OptionDef } from '@oxog/cli';
import type { ParameterDecoratorFn } from '@oxog/cli/decorator';

declare function Option(name?: string, def?: Omit<OptionDef, 'name'>): ParameterDecoratorFn;
\`\`\`

### Parameters
- \`name\` - option name without dashes
- \`def\` - option definition: \`alias\`, \`type\`, \`default\`, \`choices\`, \`description\`, \`validate\`, \`coerce\`, ...`,
    code: `import { CLI, Command, Option, CLIApplication } from '@oxog/cli/decorator';

@CLI({ name: 'myapp' })
class MyCLI extends CLIApplication {
  @Command('test', { description: 'Run tests' })
  test(
    @Option('coverage', { type: 'boolean', description: 'Generate coverage' }) coverage?: boolean,
    @Option('filter', { type: 'string', alias: 'f' }) filter?: string
  ) {
    console.log({ coverage, filter });
  }
}

new MyCLI().run();`,
  },
  'argument-decorator': {
    title: 'Argument Decorator',
    content: `Parameter decorator from \`@oxog/cli/decorator\` that passes a positional argument to a command method parameter.

### Signature
\`\`\`typescript
import type { ArgumentDef } from '@oxog/cli';
import type { ParameterDecoratorFn } from '@oxog/cli/decorator';

declare function Argument(name?: string, def?: Omit<ArgumentDef, 'name'>): ParameterDecoratorFn;
\`\`\`

### Parameters
- \`name\` - argument name
- \`def\` - argument definition; \`required\` defaults to \`true\``,
    code: `import { CLI, Command, Argument, CLIApplication } from '@oxog/cli/decorator';

@CLI({ name: 'myapp' })
class MyCLI extends CLIApplication {
  @Command('greet', { description: 'Greet someone' })
  greet(
    @Argument('name') name: string,
    @Argument('greeting', { required: false, default: 'Hello' }) greeting: string
  ) {
    console.log(\`\${greeting}, \${name}!\`);
  }
}

new MyCLI().run();`,
  },
  'parsed-arguments': {
    title: 'ParsedArguments',
    content: `Result of the low-level \`parseArguments(tokens, definitions)\` parser function. Inside actions, the parsed values are available as \`ctx.args\`.

### Properties
- \`values: Record<string, unknown>\` - parsed argument values
- \`remaining: Token[]\` - tokens that were not consumed
- \`errors: string[]\` - errors such as \`Missing required argument: name\``,
    code: `import { tokenize, parseArguments, parseArgumentDef } from '@oxog/cli';

const result = parseArguments(tokenize(['a.txt', 'b.txt']), [
  parseArgumentDef('<input>'),
  parseArgumentDef('[output]'),
]);

console.log(result.values); // { input: 'a.txt', output: 'b.txt' }`,
  },
  'parsed-options': {
    title: 'ParsedOptions',
    content: `Result of the low-level \`parseOptions(tokens, definitions, strict?)\` parser function. Inside actions, the parsed values are available as \`ctx.options\`.

### Properties
- \`values: Record<string, unknown>\` - parsed option values, with defaults applied
- \`remaining: Token[]\` - tokens that are not options (positional arguments)
- \`errors: string[]\` - errors such as \`Option --port expects a number, got "abc"\`
- \`unknown: string[]\` - unknown options`,
    code: `import { tokenize, parseOptions } from '@oxog/cli';

const result = parseOptions(tokenize(['--port', '8080', '-v']), [
  { name: 'port', alias: 'p', type: 'number' },
  { name: 'verbose', alias: 'v', type: 'boolean' },
]);

console.log(result.values); // { port: 8080, verbose: true }`,
  },
  coercer: {
    title: 'Coerce Functions',
    content: `\`coerce\` is a property of \`ArgumentDef\` and \`OptionDef\` with the type \`(value: string) => unknown\`. It replaces the built-in conversion for that argument or option. There is no exported \`Coercer\` type alias. If the function throws, parsing fails with \`Failed to coerce option --name: "value"\`.`,
    code: `import { cli } from '@oxog/cli';

const app = cli('myapp');

app
  .command('serve')
  .option('--port <port>', 'Port number', {
    coerce: (value) => Number.parseInt(value, 10),
  })
  .option('--tags <list>', 'Comma-separated tags', {
    coerce: (value) => value.split(',').map((s) => s.trim()),
  })
  .action(({ options }) => {
    console.log(options.port, options.tags);
  });

app.run();`,
  },
  validator: {
    title: 'Validate Functions',
    content: `\`validate\` is a property of \`ArgumentDef\` and \`OptionDef\` with the type \`(value: unknown) => boolean | string\`. It receives the converted value and returns \`true\` when it is valid, or an error message (or \`false\`). There is no exported \`Validator\` type alias.`,
    code: `import { cli } from '@oxog/cli';

const app = cli('myapp');

app
  .command('serve')
  .option('--port <number>', 'Port number', {
    validate: (value) =>
      (typeof value === 'number' && value > 0 && value < 65536) || 'Port must be between 1 and 65535',
  })
  .action(({ options }) => {
    console.log(\`Port: \${options.port}\`);
  });

app.run();`,
  },
};

export function APIPage() {
  const { slug } = useParams<{ slug?: string }>();

  // If no slug, show the main API reference page
  if (!slug) {
    return <MainAPIPage />;
  }

  const data = apiData[slug];

  if (!data) {
    return (
      <div className="container px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-4xl font-bold mb-4">Not Found</h1>
          <p className="text-muted-foreground">API documentation for "{slug}" not found.</p>
          <a href="/api" className="text-primary hover:underline mt-4 inline-block">
            ← Back to API Reference
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-8">
          <a href="/api" className="hover:text-foreground">
            API
          </a>
          <span>/</span>
          <span className="text-foreground">{data.title}</span>
        </nav>

        <h1 className="text-4xl font-bold mb-4">{data.title}</h1>

        <div className="prose prose-slate dark:prose-invert max-w-none">
          {parseMarkdown(data.content)}
        </div>

        {data.code && (
          <div className="mt-8">
            <CodeBlock code={data.code} language="typescript" showLineNumbers={true} />
          </div>
        )}

        <div className="mt-12 pt-8 border-t">
          <a href="/api" className="text-primary hover:underline">
            ← Back to API Reference
          </a>
        </div>
      </div>
    </div>
  );
}

function MainAPIPage() {
  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-4xl font-bold mb-4">API Reference</h1>
        <p className="text-lg text-muted-foreground mb-12">
          Complete API reference for @oxog/cli classes, interfaces, and types.
        </p>

        {/* Classes */}
        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6">Classes</h2>
          <div className="space-y-3">
            {[
              { id: 'cli', name: 'CLI', desc: 'The CLI application object with the fluent builder API' },
              { id: 'command', name: 'Command', desc: 'Represents a command with configuration' },
              {
                id: 'command-builder',
                name: 'CommandBuilder',
                desc: 'Builder for configuring commands',
              },
              { id: 'kernel', name: 'CLIKernel', desc: 'Micro-kernel for plugins and events' },
            ].map((cls) => (
              <a
                key={cls.id}
                href={`/api/${cls.id}`}
                className="block p-4 rounded-lg border bg-background hover:bg-muted/50 transition-colors"
              >
                <h3 className="font-semibold text-primary">{cls.name}</h3>
                <p className="text-sm text-muted-foreground mt-1">{cls.desc}</p>
              </a>
            ))}
          </div>
        </section>

        {/* Interfaces */}
        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6">Interfaces</h2>
          <div className="space-y-3">
            {[
              { id: 'cli-options', name: 'CLIOptions', desc: 'Configuration options for CLI' },
              { id: 'command-def', name: 'CommandDef', desc: 'Definition of a command' },
              { id: 'argument-def', name: 'ArgumentDef', desc: 'Definition of a command argument' },
              { id: 'option-def', name: 'OptionDef', desc: 'Definition of a command option' },
              { id: 'plugin', name: 'CLIPlugin', desc: 'Plugin object interface' },
              { id: 'action-context', name: 'ActionContext', desc: 'Context passed to handlers' },
            ].map((iface) => (
              <a
                key={iface.id}
                href={`/api/${iface.id}`}
                className="block p-4 rounded-lg border bg-background hover:bg-muted/50 transition-colors"
              >
                <h3 className="font-semibold text-primary">{iface.name}</h3>
                <p className="text-sm text-muted-foreground mt-1">{iface.desc}</p>
              </a>
            ))}
          </div>
        </section>

        {/* Functions & Decorators */}
        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6">Functions & Decorators</h2>
          <div className="space-y-3">
            {[
              { id: 'cli-function', name: 'cli()', desc: 'Creates a new CLI instance' },
              {
                id: 'command-decorator',
                name: '@Command',
                desc: 'Decorator for defining commands',
              },
              { id: 'option-decorator', name: '@Option', desc: 'Decorator for injecting options' },
              {
                id: 'argument-decorator',
                name: '@Argument',
                desc: 'Decorator for injecting arguments',
              },
            ].map((item) => (
              <a
                key={item.id}
                href={`/api/${item.id}`}
                className="block p-4 rounded-lg border bg-background hover:bg-muted/50 transition-colors"
              >
                <h3 className="font-semibold text-primary">{item.name}</h3>
                <p className="text-sm text-muted-foreground mt-1">{item.desc}</p>
              </a>
            ))}
          </div>
        </section>

        {/* Types */}
        <section>
          <h2 className="text-2xl font-bold mb-6">Types</h2>
          <div className="space-y-3">
            {[
              { id: 'parsed-arguments', name: 'ParsedArguments', desc: 'Result of parseArguments()' },
              { id: 'parsed-options', name: 'ParsedOptions', desc: 'Result of parseOptions()' },
              { id: 'coercer', name: 'coerce', desc: 'Custom value conversion functions' },
              { id: 'validator', name: 'validate', desc: 'Custom validation functions' },
            ].map((type) => (
              <a
                key={type.id}
                href={`/api/${type.id}`}
                className="block p-4 rounded-lg border bg-background hover:bg-muted/50 transition-colors"
              >
                <h3 className="font-semibold text-primary">{type.name}</h3>
                <p className="text-sm text-muted-foreground mt-1">{type.desc}</p>
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

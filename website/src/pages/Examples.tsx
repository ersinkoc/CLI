import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Copy, Check, ArrowLeft } from 'lucide-react';
import { CodeBlock } from '@/components/CodeBlock';
import { codeExamples } from '@/lib/constants';

const examplesData: Record<
  string,
  {
    title: string;
    description: string;
    category: string;
    code: string;
    explanation?: string;
  }
> = {
  'hello-world': {
    title: 'Hello World',
    description: 'The simplest CLI application - greet the world!',
    category: 'Basic',
    code: `import { cli } from '@oxog/cli';

const app = cli('hello').version('1.0.0');

app
  .command('world')
  .describe('Say hello to the world')
  .action(() => {
    console.log('Hello, World!');
  });

app.run();`,
    explanation: 'This is the most basic CLI you can create. It defines a single command `world` that prints "Hello, World!" when executed: `hello world`.',
  },
  greeting: {
    title: 'Greeting Command',
    description: 'A personalized greeting with name and loud options.',
    category: 'Basic',
    code: codeExamples.quickStart,
    explanation: 'This example shows how to add arguments and options to your commands. The `<name>` argument is required, while `--loud` is an optional flag: `myapp greet --loud World` prints `HELLO, WORLD!`.',
  },
  'file-ops': {
    title: 'File Operations',
    description: 'Read and write files with arguments and options.',
    category: 'Basic',
    code: `import { readFileSync, writeFileSync } from 'node:fs';
import { cli } from '@oxog/cli';

const app = cli('fileops').version('1.0.0');

app
  .command('read')
  .describe('Read and display a file')
  .argument('<file>', 'File path to read')
  .option('-n, --lines <number>', 'Number of lines to display', { default: 10 })
  .action(({ args, options }) => {
    const content = readFileSync(String(args.file), 'utf-8');
    const lines = content.split('\\n').slice(0, Number(options.lines));
    console.log(lines.join('\\n'));
  });

app
  .command('write')
  .describe('Write content to a file')
  .argument('<file>', 'File path to write')
  .argument('<content>', 'Content to write')
  .option('--append', 'Append to the file instead of overwriting it')
  .action(({ args, options }) => {
    writeFileSync(String(args.file), \`\${args.content}\\n\`, { flag: options.append ? 'a' : 'w' });
    console.log(\`Wrote to \${args.file}\`);
  });

app.run();`,
    explanation: 'A practical example showing file reading and writing. `--lines <number>` is parsed as a number because of its `<number>` placeholder.',
  },
  'data-processing': {
    title: 'Data Processing',
    description: 'Convert a CSV file to JSON or TSV.',
    category: 'Basic',
    code: `import { readFileSync, writeFileSync } from 'node:fs';
import { cli } from '@oxog/cli';

function parseCSV(text: string): Record<string, string>[] {
  const [header, ...rows] = text.trim().split('\\n');
  const keys = header.split(',');
  return rows.map((row) => {
    const values = row.split(',');
    return Object.fromEntries(keys.map((key, i) => [key, values[i] ?? '']));
  });
}

const app = cli('process');

app
  .command('csv')
  .describe('Process CSV files')
  .argument('<input>', 'Input CSV file')
  .option('-f, --format <type>', 'Output format', { choices: ['json', 'tsv'], default: 'json' })
  .option('-o, --output <file>', 'Output file (prints to stdout if not specified)')
  .action(({ args, options }) => {
    const data = parseCSV(readFileSync(String(args.input), 'utf-8'));
    const output =
      options.format === 'json'
        ? JSON.stringify(data, null, 2)
        : data.map((row) => Object.values(row).join('\\t')).join('\\n');

    if (typeof options.output === 'string') {
      writeFileSync(options.output, output);
    } else {
      console.log(output);
    }
  });

app.run();`,
    explanation: '`choices` restricts `--format` to the listed values; anything else fails before the action runs.',
  },
  'fluent-api': {
    title: 'Fluent Builder API',
    description: 'Use the fluent builder API for a clean, chainable syntax.',
    category: 'Basic',
    code: codeExamples.fluentApi,
    explanation: 'The fluent builder API provides a chainable syntax for building CLIs. `app.command()` returns a builder for that command, so each top-level command starts from `app`.',
  },
  'decorator-api': {
    title: 'Decorator API',
    description: 'Use TypeScript decorators for class-based CLIs.',
    category: 'Intermediate',
    code: codeExamples.decoratorApi,
    explanation: 'Decorators from `@oxog/cli/decorator` turn class methods into commands. They are legacy TypeScript decorators, so enable `experimentalDecorators` in tsconfig.json.',
  },
  subcommands: {
    title: 'Subcommands',
    description: 'Organize commands with nested subcommands.',
    category: 'Intermediate',
    code: `import { cli } from '@oxog/cli';

const app = cli('git').version('1.0.0');

const remote = app.command('remote').describe('Manage remotes');

remote
  .command('add')
  .describe('Add a remote')
  .argument('<name>', 'Remote name')
  .argument('<url>', 'Remote URL')
  .action(({ args }) => {
    console.log(\`Added remote \${args.name} -> \${args.url}\`);
  });

remote
  .command('remove')
  .alias('rm')
  .describe('Remove a remote')
  .argument('<name>', 'Remote name')
  .action(({ args }) => {
    console.log(\`Removed remote \${args.name}\`);
  });

app.run();`,
    explanation: 'Subcommands organize related commands hierarchically, similar to git or docker. Calling `.command()` on a command builder creates a child command: `git remote add origin <url>`.',
  },
  interactive: {
    title: 'Interactive CLI',
    description: 'Ask questions with the prompt plugin.',
    category: 'Intermediate',
    code: `import { cli } from '@oxog/cli';
import { promptPlugin } from '@oxog/cli/plugins';

const app = cli('init').use(promptPlugin());

app
  .command('project')
  .describe('Create a new project interactively')
  .action(async ({ prompt }) => {
    const name = await prompt!.input({
      message: 'Project name:',
      default: 'my-project',
      validate: (value) => /^[a-z0-9-]+$/.test(value) || 'Use lowercase letters, digits and dashes',
    });

    const framework = await prompt!.select({
      message: 'Choose a framework:',
      choices: [
        { value: 'react', label: 'React', hint: 'A JavaScript library for building user interfaces' },
        { value: 'vue', label: 'Vue', hint: 'The Progressive JavaScript Framework' },
        { value: 'svelte', label: 'Svelte', hint: 'Cybernetically enhanced web apps' },
      ],
    });

    const features = await prompt!.multiselect({
      message: 'Select features:',
      choices: ['typescript', 'eslint', 'prettier', 'testing'],
    });

    if (await prompt!.confirm({ message: \`Create \${name}?\`, default: true })) {
      console.log(\`Creating \${name} with \${framework} (\${features.join(', ')})\`);
    }
  });

app.run();`,
    explanation: '`promptPlugin()` adds `prompt` to the action context with input, select, multiselect, confirm and more. Prompts need an interactive terminal.',
  },
  progress: {
    title: 'Progress Bars',
    description: 'Show progress for long-running operations.',
    category: 'Intermediate',
    code: `import { cli } from '@oxog/cli';
import { progressPlugin } from '@oxog/cli/plugins';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const app = cli('download').use(progressPlugin());

app
  .command('files')
  .describe('Download files')
  .option('--count <number>', 'Number of files', { default: 50 })
  .action(async ({ progress, options }) => {
    const total = Number(options.count);
    const bar = progress!.create({ total, format: 'Downloading [:bar] :current/:total :percent :eta' });

    for (let i = 0; i < total; i++) {
      await sleep(20);
      bar.increment();
    }

    bar.complete();
    console.log('Download complete!');
  });

app.run();`,
    explanation: '`progressPlugin()` adds `progress.create()` to the action context. The bar is drawn only when stdout is a terminal; otherwise it prints nothing.',
  },
  tables: {
    title: 'Tables & Output',
    description: 'Format output as tables.',
    category: 'Intermediate',
    code: `import { cli } from '@oxog/cli';
import { tablePlugin } from '@oxog/cli/plugins';

const app = cli('status').use(tablePlugin());

const services = [
  { name: 'api', status: 'running', cpu: 12.5, memory: 256 },
  { name: 'web', status: 'running', cpu: 3.1, memory: 128 },
  { name: 'worker', status: 'stopped', cpu: 0, memory: 0 },
];

app
  .command('services')
  .describe('Show service status')
  .option('--border <style>', 'Border style', {
    choices: ['none', 'single', 'double', 'rounded', 'heavy', 'ascii'],
    default: 'single',
  })
  .action(({ table, options }) => {
    table!.print(services, {
      border: options.border as 'single',
      columns: [
        { key: 'name', header: 'Service' },
        { key: 'status', header: 'Status' },
        { key: 'cpu', header: 'CPU %', align: 'right', format: (v) => Number(v).toFixed(1) },
        { key: 'memory', header: 'Memory', align: 'right', format: (v) => \`\${v} MB\` },
      ],
    });
  });

app.run();`,
    explanation: '`tablePlugin()` adds `table.print()` and `table.render()`. Columns can be plain keys or definitions with a header, width, alignment and format function.',
  },
  config: {
    title: 'Config Files',
    description: 'Load and use configuration files.',
    category: 'Intermediate',
    code: `import { cli } from '@oxog/cli';
import { configPlugin } from '@oxog/cli/plugins';

const app = cli('myapp').use(
  configPlugin({
    name: 'myapp',
    defaults: { port: 3000, host: 'localhost' },
    envPrefix: 'MYAPP',
  })
);

app
  .command('start')
  .describe('Start the server')
  .action(({ config }) => {
    const host = config!.get<string>('host');
    const port = config!.get<number>('port');
    console.log(\`Starting server on \${host}:\${port}\`);
    if (config!.filePath) {
      console.log(\`Loaded config from \${config!.filePath}\`);
    }
  });

app.run();`,
    explanation: '`configPlugin()` merges defaults, the first config file it finds (for example `.myapprc.json` or `myapp.config.json`) and `MYAPP_*` environment variables.',
  },
  'plugin-dev': {
    title: 'Plugin Development',
    description: 'Create custom plugins.',
    category: 'Advanced',
    code: `import { cli, type CLIPlugin, type CommandBeforeEvent } from '@oxog/cli';

function timingPlugin(options: { label?: string } = {}): CLIPlugin {
  const label = options.label ?? 'took';
  let start = 0;

  return {
    name: 'timing',
    version: '1.0.0',
    install(kernel) {
      kernel.on('command:before', (data) => {
        start = performance.now();
        console.log(\`> \${(data as CommandBeforeEvent).command.name}\`);
      });
      kernel.on('command:after', () => {
        console.log(\`\${label} \${(performance.now() - start).toFixed(1)}ms\`);
      });
    },
  };
}

const app = cli('myapp').use(timingPlugin({ label: 'Done in' }));

app.command('build').action(async () => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  console.log('Built!');
});

app.run();`,
    explanation: 'A plugin is an object with `name`, `version` and `install(kernel)`. This one times every command with the `command:before` and `command:after` events.',
  },
  middleware: {
    title: 'Custom Middleware',
    description: 'Add logging and authentication with middleware.',
    category: 'Advanced',
    code: codeExamples.middleware,
    explanation: 'Global middleware (`app.middleware()`) needs `middlewarePlugin()`; command middleware (`.use()`) works on its own. Middleware wraps the action: code after `await next()` runs once the action has finished.',
  },
  async: {
    title: 'Async Commands',
    description: 'Handle asynchronous operations properly.',
    category: 'Advanced',
    code: `import { cli } from '@oxog/cli';
import { spinnerPlugin } from '@oxog/cli/plugins';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchStatus(service: string): Promise<string> {
  await sleep(200);
  return \`\${service}: ok\`;
}

const app = cli('deploy').use(spinnerPlugin());

app
  .command('check')
  .describe('Check services in parallel')
  .argument('<services...>', 'Services to check')
  .action(async ({ args, spinner }) => {
    const services = args.services as string[];
    const spin = spinner!.start(\`Checking \${services.length} services\`);

    const results = await Promise.all(services.map(fetchStatus));

    spin.succeed('All checks finished');
    results.forEach((line) => console.log(line));
  });

await app.runAsync();
console.log('CLI finished');`,
    explanation: 'Actions can be async. `run()` starts the CLI without awaiting it; use `await app.runAsync()` when code must run after the command finished.',
  },
  'error-recovery': {
    title: 'Error Recovery',
    description: 'Retry failing operations and fail with a clear exit code.',
    category: 'Advanced',
    code: `import { cli, CLIError } from '@oxog/cli';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRetry<T>(fn: () => Promise<T>, retries: number): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      console.log(\`Attempt \${attempt} failed, retrying...\`);
      await sleep(100 * attempt);
    }
  }
  throw new CLIError(\`Failed after \${retries} attempts: \${(lastError as Error).message}\`, 'RETRY_FAILED', 2);
}

let calls = 0;
async function flakyMigration(): Promise<string> {
  calls++;
  if (calls < 3) throw new Error('connection reset');
  return 'migrated';
}

const app = cli('migrate');

app
  .command('up')
  .option('--retries <number>', 'Number of attempts', { default: 3 })
  .action(async ({ options }) => {
    const result = await withRetry(flakyMigration, Number(options.retries));
    console.log(\`Database \${result}\`);
  });

app.run();`,
    explanation: 'Retry transient failures inside the action and throw a `CLIError` with its own exit code when all attempts fail. The CLI prints the message and exits with that code.',
  },
  plugins: {
    title: 'Plugin System',
    description: 'Use built-in plugins for prompts, spinners, and tables.',
    category: 'Advanced',
    code: `import { cli } from '@oxog/cli';
import { promptPlugin, spinnerPlugin, tablePlugin } from '@oxog/cli/plugins';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const app = cli('myapp')
  .version('1.0.0')
  .use(promptPlugin())
  .use(spinnerPlugin())
  .use(tablePlugin());

app
  .command('init')
  .describe('Initialize project')
  .action(async ({ prompt, spinner }) => {
    const projectName = await prompt!.input({ message: 'Project name:', default: 'my-project' });

    const framework = await prompt!.select({
      message: 'Choose framework:',
      choices: [
        { value: 'react', label: 'React' },
        { value: 'vue', label: 'Vue' },
        { value: 'svelte', label: 'Svelte' },
      ],
    });

    const spin = spinner!.start('Creating project...');
    await sleep(500);
    spin.succeed(\`Project \${projectName} (\${framework}) created!\`);
  });

app
  .command('list')
  .describe('List resources')
  .action(({ table }) => {
    table!.print(
      [
        { name: 'app-1', status: 'running', port: 3000 },
        { name: 'app-2', status: 'stopped', port: 3001 },
      ],
      { columns: ['name', 'status', 'port'] }
    );
  });

app.run();`,
    explanation: 'Built-in plugins come from `@oxog/cli/plugins` and add utilities (`prompt`, `spinner`, `table`, ...) to the action context.',
  },
  'error-handling': {
    title: 'Error Handling',
    description: 'Throw CLIError for clear messages and exit codes.',
    category: 'Advanced',
    code: codeExamples.errorHandling,
    explanation: 'A thrown `CLIError` is printed to stderr and the process exits with its `exitCode`. Any other error is reported as `Unexpected error: <message>` with exit code 1.',
  },
  'build-tool': {
    title: 'Build Tool',
    description: 'A small build tool CLI.',
    category: 'Real-world Apps',
    code: `import { cli } from '@oxog/cli';
import { loggerPlugin, spinnerPlugin } from '@oxog/cli/plugins';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const app = cli('build')
  .version('1.0.0')
  .describe('Build tool')
  .option('-v, --verbose', 'Verbose output')
  .use(loggerPlugin())
  .use(spinnerPlugin());

app
  .command('compile')
  .describe('Compile sources')
  .argument('[entries...]', 'Entry files')
  .option('-o, --out-dir <dir>', 'Output directory', { default: 'dist' })
  .option('--minify', 'Minify output')
  .action(async ({ args, options, logger, spinner }) => {
    const entries = (args.entries as string[] | undefined) ?? ['src/index.ts'];
    logger!.debug(\`Entries: \${entries.join(', ')}\`);

    const spin = spinner!.start(\`Compiling \${entries.length} file(s)\`);
    await sleep(300);
    spin.succeed(\`Compiled to \${options['out-dir']}\${options.minify ? ' (minified)' : ''}\`);
  });

app
  .command('clean')
  .describe('Remove build output')
  .option('-o, --out-dir <dir>', 'Output directory', { default: 'dist' })
  .action(({ options, logger }) => {
    logger!.info(\`Removing \${options['out-dir']}\`);
  });

app.run();`,
    explanation: 'Global options (`--verbose`) reach every command, command options carry defaults, and the logger plugin prints debug output only when `--verbose` is set.',
  },
  deployment: {
    title: 'Deployment CLI',
    description: 'Deploy applications to various environments.',
    category: 'Real-world Apps',
    code: `import { cli, CLIError } from '@oxog/cli';
import { promptPlugin, requireAuth, spinnerPlugin } from '@oxog/cli/plugins';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const app = cli('deploy').version('1.0.0').use(promptPlugin()).use(spinnerPlugin());

app
  .command('run')
  .describe('Deploy the application')
  .option('-e, --env <name>', 'Target environment', {
    choices: ['staging', 'production'],
    default: 'staging',
  })
  .option('--token <token>', 'Deploy token (or DEPLOY_TOKEN)')
  .option('-y, --yes', 'Skip confirmation')
  .use(
    requireAuth((ctx) =>
      typeof ctx.options.token === 'string' ? ctx.options.token : process.env.DEPLOY_TOKEN
    )
  )
  .action(async ({ options, prompt, spinner }) => {
    if (options.env === 'production' && !options.yes) {
      const ok = await prompt!.confirm({ message: 'Deploy to production?', default: false });
      if (!ok) throw new CLIError('Deployment cancelled', 'CANCELLED', 1);
    }

    const spin = spinner!.start(\`Deploying to \${options.env}\`);
    await sleep(500);
    spin.succeed(\`Deployed to \${options.env}\`);
  });

app.run();`,
    explanation: 'Choices restrict the environment, `requireAuth()` checks for a token in middleware (without one the command fails with `Authentication required`, exit code 1), and the confirm prompt protects production deployments.',
  },
  database: {
    title: 'Database Tool',
    description: 'Database management and operations.',
    category: 'Real-world Apps',
    code: `import { cli } from '@oxog/cli';

const app = cli({
  name: 'db',
  version: '1.0.0',
  description: 'Database management',
  options: {
    url: { type: 'string', description: 'Database URL', default: 'postgres://localhost/app' },
  },
  commands: {
    migrate: {
      description: 'Run migrations',
      commands: {
        up: {
          description: 'Apply pending migrations',
          action: ({ options }) => console.log(\`Migrating \${options.url} up\`),
        },
        down: {
          description: 'Roll back migrations',
          arguments: { steps: { type: 'number', default: 1, description: 'Steps to roll back' } },
          action: ({ args }) => console.log(\`Rolling back \${args.steps} migration(s)\`),
        },
      },
    },
    seed: {
      description: 'Seed the database',
      options: { count: { type: 'number', default: 100, description: 'Rows to insert' } },
      action: ({ options }) => console.log(\`Seeding \${options.count} rows\`),
    },
  },
});

app.run();`,
    explanation: 'Nested commands declared with the object config API: `db migrate up`, `db migrate down 2`, `db seed --count 10`.',
  },
};

export function ExamplesPage() {
  const { slug } = useParams<{ slug?: string }>();

  // If no slug, show the main examples listing page
  if (!slug) {
    return <MainExamplesPage />;
  }

  const example = examplesData[slug];

  if (!example) {
    return (
      <div className="container px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-4xl font-bold mb-4">Example Not Found</h1>
          <p className="text-muted-foreground">Example "{slug}" not found.</p>
          <Link to="/examples" className="text-primary hover:underline mt-4 inline-block">
            ← Back to Examples
          </Link>
        </div>
      </div>
    );
  }

  return <ExampleDetail example={example} />;
}

function MainExamplesPage() {
  const categories = ['All', 'Basic', 'Intermediate', 'Advanced', 'Real-world Apps'];
  const [selectedCategory, setSelectedCategory] = useState('All');

  const examplesList = Object.entries(examplesData).map(([id, ex]) => ({ id, ...ex }));

  const filteredExamples =
    selectedCategory === 'All'
      ? examplesList
      : examplesList.filter((ex) => ex.category === selectedCategory);

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-4xl font-bold mb-4">Examples</h1>
        <p className="text-lg text-muted-foreground mb-8">
          Learn by example with these practical CLI applications.
        </p>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-2 mb-8">
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={cn(
                'px-4 py-2 rounded-md text-sm font-medium transition-colors',
                selectedCategory === category
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              )}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          {filteredExamples.map((example) => (
            <Link
              key={example.id}
              to={`/examples/${example.id}`}
              className="block p-4 rounded-lg border bg-background hover:bg-muted/50 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold">{example.title}</h3>
                <span className="text-xs text-muted-foreground">{example.category}</span>
              </div>
              <p className="text-sm text-muted-foreground">{example.description}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function ExampleDetail({
  example,
}: {
  example: {
    title: string;
    description: string;
    category: string;
    code: string;
    explanation?: string;
  };
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(example.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-8">
          <Link to="/examples" className="hover:text-foreground">
            Examples
          </Link>
          <span>/</span>
          <span className="text-foreground">{example.title}</span>
        </nav>

        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs px-2 py-1 rounded-full bg-primary/10 text-primary">
            {example.category}
          </span>
        </div>

        <h1 className="text-4xl font-bold mb-2">{example.title}</h1>
        <p className="text-lg text-muted-foreground mb-6">{example.description}</p>

        {example.explanation && (
          <div className="mb-6 p-4 rounded-lg bg-muted/50">
            <p className="text-sm">{example.explanation}</p>
          </div>
        )}

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold">Code</h2>
          <div className="flex gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-2 px-4 py-2 rounded-md border hover:bg-accent transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-green-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        <CodeBlock code={example.code} language="typescript" showLineNumbers={true} />

        {/* Related Links */}
        <div className="mt-8 p-4 rounded-lg bg-muted/50">
          <h3 className="font-semibold mb-3">Related Documentation</h3>
          <div className="flex flex-wrap gap-4 text-sm">
            <Link to="/docs/commands" className="text-primary hover:underline">
              Commands →
            </Link>
            <Link to="/docs/options" className="text-primary hover:underline">
              Options →
            </Link>
            <Link to="/docs/middleware" className="text-primary hover:underline">
              Middleware →
            </Link>
            <Link to="/docs/plugins" className="text-primary hover:underline">
              Plugins →
            </Link>
          </div>
        </div>

        <div className="mt-8">
          <Link
            to="/examples"
            className="text-primary hover:underline inline-flex items-center gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Examples
          </Link>
        </div>
      </div>
    </div>
  );
}

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

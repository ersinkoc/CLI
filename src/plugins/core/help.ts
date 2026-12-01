import type {
  CLIPlugin,
  CLIKernel,
  CLI,
  Command,
  CommandBeforeEvent,
  HelpEvent,
  HelpContext as AppHelpContext,
} from '../../types.js';
import { colors } from '../../utils/ansi.js';
import { HelpRequestedExit } from '../../errors/cli-error.js';
import { buildCommandHelp, commandPath, formatOptionFlags } from '../../command/help-text.js';

/**
 * Help plugin options
 */
export interface HelpPluginOptions {
  /** Custom help formatter */
  format?: (context: HelpContext) => string;
}

/**
 * Help context
 */
export interface HelpContext {
  /** CLI application */
  app: CLI;
  /** Path of the command help is shown for, e.g. `"db migrate"` (undefined for app help) */
  command?: string;
  /** The command help is shown for (undefined for app help) */
  commandDef?: Command;
}

/** CLI that may carry a `CLIOptions.helpFormatter` */
interface HelpFormatterHost {
  _helpFormatter?: (context: AppHelpContext) => string;
}

/**
 * Create help plugin
 *
 * @param options - Plugin options
 * @returns Help plugin
 *
 * @example
 * ```typescript
 * import { cli } from '@oxog/cli';
 * import { helpPlugin } from '@oxog/cli/plugins';
 *
 * const app = cli('myapp')
 *   .use(helpPlugin());
 * ```
 */
export function helpPlugin(options: HelpPluginOptions = {}): CLIPlugin {
  return {
    name: 'help',
    version: '1.0.0',

    onInit(context: unknown) {
      // Make `--help` (and `-h`, when that alias is free) a known boolean option
      // so it parses as a flag instead of being dropped as an unknown option.
      const app = (context as { app?: CLI }).app;
      if (!app) return;
      if (app.options.some((o) => o.name === 'help')) return;
      const aliasTaken = app.options.some((o) => o.alias === 'h');
      app.options.push({
        name: 'help',
        alias: aliasTaken ? undefined : 'h',
        type: 'boolean',
        description: 'Show help',
      });
    },

    install(kernel: CLIKernel) {
      // Listen for help event
      kernel.on('help', async (...args: unknown[]) => {
        const event = args[0] as HelpEvent;
        const { app } = event;
        // The root command stands for the app itself
        const command = event.command?.parent ? event.command : undefined;
        const appFormatter = (app as CLI & HelpFormatterHost)._helpFormatter;

        let helpText: string;
        if (options.format) {
          helpText = options.format({
            app,
            command: command ? commandPath(command) : undefined,
            commandDef: command,
          });
        } else if (appFormatter) {
          helpText = appFormatter({ app, command, argv: event.argv ?? [] });
        } else if (command) {
          helpText = formatCommandHelp(app, command);
        } else {
          helpText = formatHelp(app);
        }
        console.log(helpText);
      });

      // Listen for command:before to check for --help
      kernel.on('command:before', async (...args: unknown[]) => {
        const { context } = args[0] as CommandBeforeEvent;
        if (context.options?.help === true) {
          const event: HelpEvent = {
            app: context.app,
            command: context.command,
            argv: context.argv,
          };
          await kernel.emit('help', event);
          // Throw instead of process.exit to allow library users to handle gracefully
          throw new HelpRequestedExit();
        }
      });
    },
  };
}

/**
 * Default help formatter
 */
function formatHelp(app: CLI): string {
  const lines: string[] = [];

  // Title
  lines.push('');
  const description = app.description();
  if (description) {
    lines.push(colors.bold(description));
  } else {
    lines.push(colors.bold(app.name));
  }

  // Usage
  lines.push('');
  lines.push(colors.underline('Usage:'));
  lines.push(`  $ ${app.name} [command] [options]`);

  // Commands
  if (app.commands.size > 0) {
    lines.push('');
    lines.push(colors.underline('Commands:'));
    for (const [name, cmd] of app.commands) {
      const desc = cmd.description || '';
      lines.push(`  ${colors.cyan(name.padEnd(15))}  ${desc}`);
    }
  }

  // Options
  if (app.options.some((o) => o.name !== 'help')) {
    lines.push('');
    lines.push(colors.underline('Options:'));
    for (const opt of app.options) {
      if (opt.name === 'help') continue; // Listed in the Help section below
      const flags = formatOptionFlags(opt);
      const desc = opt.description || '';
      lines.push(`  ${colors.yellow(flags.padEnd(20))}  ${desc}`);
    }
  }

  // Help option
  lines.push('');
  lines.push(colors.underline('Help:'));
  const helpOption = app.options.find((o) => o.name === 'help');
  const helpFlags =
    helpOption && !helpOption.alias ? '--help' : `-${helpOption?.alias ?? 'h'}, --help`;
  lines.push(`  ${colors.yellow(helpFlags.padEnd(20))}  Show this help message`);

  lines.push('');
  return lines.join('\n');
}

/**
 * Default formatter for command help (`<command> --help`)
 */
function formatCommandHelp(app: CLI, command: Command): string {
  const text = buildCommandHelp(app, command, {
    heading: colors.underline,
    name: colors.cyan,
    flag: colors.yellow,
  });
  return `\n${text}\n`;
}

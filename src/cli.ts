import type {
  CLI,
  CLIOptions,
  CLIPlugin,
  CommandBuilder,
  ActionHandler,
  ActionContext,
  Middleware,
  OptionDef,
  HelpContext,
} from './types.js';
import type { Token } from './parser/tokenizer.js';
import { Command } from './command/command.js';
import { CLIKernelImpl, reportPluginError } from './kernel.js';
import { tokenize, TokenType } from './parser/tokenizer.js';
import { parseArguments, parseArgumentDef } from './parser/arguments.js';
import { parseOptions } from './parser/options.js';
import {
  CLIError,
  UnknownCommandError,
  ValidationError,
  UserCancelledError,
  ExitRequest,
  HelpRequestedExit,
  VersionRequestedExit,
} from './errors/cli-error.js';
import { findBestMatch } from './utils/levenshtein.js';
import { buildCommandInto } from './api/build.js';
import {
  buildCommandHelp,
  examplesSection,
  formatOptionFlags,
  formatRow,
} from './command/help-text.js';

/**
 * `opts` without its `undefined` values: an option setting forwarded unset must
 * not erase the name, alias or type that the flags string declared.
 */
function definedSettings(opts: Partial<OptionDef> | undefined): Partial<OptionDef> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(opts ?? {})) {
    if (value !== undefined) result[key] = value;
  }
  return result;
}

/** Signals handled while a command runs (see `CLIOptions.handleSignals`) */
type InterruptSignal = 'SIGINT' | 'SIGTERM';

/**
 * CLI application class
 */
export class CLIImplementation implements CLI {
  readonly name: string;
  _version = '0.0.0';
  _description = '';
  readonly commands = new Map<string, Command>();
  options: OptionDef[] = [];
  readonly plugins = new Set<string>();

  private kernel: CLIKernelImpl;
  private _strict = false;
  private _exitOnError = true;
  private _errorHandler?: CLIOptions['errorHandler'];
  private _handleSignals: boolean;
  /** Set once plugin `onDestroy` hooks have run after a signal */
  private destroyed = false;
  private root: Command;
  /** Sibling command names used for "Did you mean" suggestions */
  private suggestionCandidates?: string[];

  /**
   * Pending middleware waiting for middleware plugin initialization.
   * @internal - Used by middleware plugin
   */
  _pendingMiddleware: Middleware[] = [];

  /**
   * Function to add global middleware, set by middleware plugin during onInit.
   * @internal - Used by middleware plugin
   */
  _addGlobalMiddleware?: (mw: Middleware) => void;

  /**
   * Flag indicating the middleware plugin is installed and initialized.
   * @internal - Set by middleware plugin
   */
  _middlewarePluginActive = false;

  /**
   * Marks that `executeCommand` composes global middleware, command middleware
   * and the action into one chain, so `await next()` resolves after the action.
   * @internal - Read by the middleware plugin
   */
  readonly _composesMiddleware = true;

  /**
   * Global middleware supplier, set by the middleware plugin during onInit.
   * @internal - Used by middleware plugin
   */
  _globalMiddleware?: () => Middleware[];

  /**
   * Custom help formatter from `CLIOptions.helpFormatter`.
   * @internal - Read by the help plugin
   */
  _helpFormatter?: (context: HelpContext) => string;

  /**
   * Usage examples from `CLIOptions.examples`.
   * @internal - Read by the help formatters
   */
  _examples: string[];

  constructor(options: CLIOptions) {
    this.name = options.name;
    this._version = options.version ?? '0.0.0';
    this._description = options.description ?? '';
    this._strict = options.strict ?? false;
    this._exitOnError = options.exitOnError ?? true;
    this._errorHandler = options.errorHandler;
    this._handleSignals = options.handleSignals ?? this._exitOnError;
    this._helpFormatter = options.helpFormatter;
    this._examples = options.examples ?? [];

    this.kernel = new CLIKernelImpl();
    this.root = new Command(options.name);
    this.root.description = this._description;

    if (options.plugins) {
      for (const plugin of options.plugins) {
        this.use(plugin);
      }
    }

    // Declarative global options (Object Config API)
    if (options.options) {
      for (const [name, def] of Object.entries(options.options)) {
        this.options.push({ ...def, name });
      }
    }

    // Declarative commands (Object Config API)
    if (options.commands) {
      for (const [name, def] of Object.entries(options.commands)) {
        const cmd = this.root.addCommand(name);
        buildCommandInto(cmd, def);
        this.commands.set(name, cmd);
      }
    }
  }

  setVersion(v: string): this {
    this._version = v;
    return this;
  }

  version(): string;
  version(v: string): this;
  version(v?: string): string | this {
    if (v === undefined) {
      return this._version;
    }
    this._version = v;
    return this;
  }

  describe(d: string): this {
    this._description = d;
    this.root.description = d;
    return this;
  }

  // Fluent API for description (matches examples)
  description(): string;
  description(d: string): this;
  description(d?: string): string | this {
    if (d === undefined) {
      return this._description;
    }
    this._description = d;
    this.root.description = d;
    return this;
  }

  command(name: string): CommandBuilder {
    const cmd = this.root.addCommand(name);
    this.commands.set(name, cmd);
    return new CommandBuilderImpl(this, cmd);
  }

  option(flags: string, desc?: string, opts?: Partial<OptionDef>): this {
    const { name, alias, type } = this.parseOptionFlagsInternal(flags);
    const def: OptionDef = { name, alias, type, description: desc, ...definedSettings(opts) };
    this.options.push(def);
    return this;
  }

  use(plugin: CLIPlugin): this {
    this.kernel.register(plugin);
    this.plugins.add(plugin.name);
    return this;
  }

  // Add middleware (requires middleware plugin)
  middleware(mw: Middleware): this {
    // Store pending middleware until plugin is initialized
    this._pendingMiddleware.push(mw);
    // If middleware plugin is initialized, also add there directly
    if (this._addGlobalMiddleware) {
      this._addGlobalMiddleware(mw);
    }
    return this;
  }

  run(argv?: string[]): Promise<void> {
    const args = argv ?? process.argv.slice(2);
    // Set app in context so plugins can access it during initialization
    this.kernel.setContextValue('app', this);
    const done = this.initializeAndExecute(args);
    // Errors were already reported by handleError: a caller that ignores the
    // returned promise must not get an unhandled rejection, one that awaits
    // or catches it still sees the error.
    done.catch(() => undefined);
    return done;
  }

  async runAsync(argv?: string[]): Promise<void> {
    const args = argv ?? process.argv.slice(2);
    // Set app in context so plugins can access it during initialization
    this.kernel.setContextValue('app', this);
    await this.initializeAndExecute(args);
  }

  private async initializeAndExecute(argv: string[]): Promise<void> {
    try {
      await this.kernel.initialize();
    } catch (error) {
      // A failing plugin `onInit` is reported like any other error
      await this.handleError(error as Error);
      return;
    }
    await this.execute(argv);
  }

  private async execute(argv: string[]): Promise<void> {
    this.suggestionCandidates = undefined;
    try {
      const tokens = tokenize(argv);

      if (tokens.length === 0) {
        await this.showHelp(undefined, argv);
        return;
      }

      const { command, consumedIndices, unmatched } = this.findCommand(tokens);

      // A command group without its own action or arguments cannot accept a
      // positional word, so it must be a mistyped subcommand.
      if (
        unmatched &&
        command.commands.size > 0 &&
        !command.action &&
        command.arguments.length === 0
      ) {
        this.suggestionCandidates = [...command.commands.values()]
          .filter((c) => !c.hidden)
          .flatMap((c) => [c.name, ...c.aliases]);
        throw new UnknownCommandError(unmatched.value);
      }

      const remainingTokens = tokens.filter((_, i) => !consumedIndices.has(i));

      // Built-in `--help` / `--version` when neither a plugin nor the app defines them,
      // so these flags never fall through to (and run) a command action.
      await this.handleBuiltinExitFlags(command, remainingTokens, argv);

      const parseResult = this.parseCommandTokens(command, remainingTokens);

      // `--help` / `--version` handled by a plugin take priority over
      // validation errors such as a missing required argument.
      const exitFlagRequested =
        (parseResult.options.help === true && this.kernel.has('help')) ||
        (parseResult.options.version === true && this.kernel.has('version'));

      if (parseResult.errors.length > 0 && !exitFlagRequested) {
        for (const error of parseResult.errors) {
          console.error(error);
        }
        throw new ValidationError('Validation failed');
      }

      // A command group run without a subcommand has nothing to execute:
      // print its help, like running the app without a command.
      if (
        command !== this.root &&
        command.commands.size > 0 &&
        !command.action &&
        !exitFlagRequested
      ) {
        await this.showHelp(command, argv);
        return;
      }

      const context = {
        args: parseResult.args,
        options: parseResult.options,
        argv,
        command,
        app: this,
      };

      await this.executeCommand(command, context);
    } catch (error) {
      await this.handleError(error as Error);
    }
  }

  private async handleBuiltinExitFlags(
    command: Command,
    tokens: Token[],
    argv: string[]
  ): Promise<void> {
    const separator = tokens.findIndex((t) => t.type === TokenType.Separator);
    const flags = (separator === -1 ? tokens : tokens.slice(0, separator)).filter(
      (t) => t.type === TokenType.Option
    );
    const defined = (name: string): boolean =>
      this.options.some((o) => o.name === name) || command.options.some((o) => o.name === name);

    if (flags.some((t) => t.value === 'help') && !defined('help') && !this.kernel.has('help')) {
      await this.showHelp(command, argv);
      throw new HelpRequestedExit();
    }

    if (
      flags.some((t) => t.value === 'version') &&
      !defined('version') &&
      !this.kernel.has('version')
    ) {
      console.log(this._version);
      throw new VersionRequestedExit();
    }
  }

  private findCommand(tokens: Token[]): {
    command: Command;
    consumedIndices: Set<number>;
    unmatched?: Token;
  } {
    let command = this.root;
    const consumedIndices = new Set<number>();
    let unmatched: Token | undefined;

    // Navigate through subcommands, skipping option tokens
    // This allows: cli --verbose build (flags before subcommands)
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!;

      // Skip option/flag tokens - they'll be processed later
      if (token.type === TokenType.Option || token.type === TokenType.Flag) {
        // Also skip the next token if it's a value for this option
        // (`--opt=value`, or `--opt value` for a known value-taking option)
        const nextToken = tokens[i + 1];
        if (
          nextToken?.type === TokenType.Value ||
          (nextToken?.type === TokenType.Argument && this.optionTakesValue(token, command))
        ) {
          i++; // Skip the value token too
        }
        continue;
      }

      // Stop at separator
      if (token.type === TokenType.Separator) {
        break;
      }

      // Remaining tokens are arguments (value tokens are skipped with their option)
      const subcommand = command.getByNameOrAlias(token.value);
      if (!subcommand) {
        unmatched = token;
        break;
      }

      command = subcommand;
      consumedIndices.add(i);
    }

    return { command, consumedIndices, unmatched };
  }

  /**
   * Whether an option token (known globally or on the current command) expects
   * a separate value token, e.g. `--config file` or `-vc file`.
   */
  private optionTakesValue(token: Token, command: Command): boolean {
    const defs = command === this.root ? this.options : [...this.options, ...command.options];
    const lookup = (name: string): OptionDef | undefined => {
      let found: OptionDef | undefined;
      for (const def of defs) {
        if (def.name === name || def.alias === name) found = def;
      }
      return found;
    };
    const takesValue = (def: OptionDef | undefined, name: string): boolean =>
      def !== undefined && def.type !== 'boolean' && !(def.type === undefined && name.length === 1);

    if (token.type === TokenType.Flag) {
      const whole = lookup(token.value);
      if (whole) return takesValue(whole, token.value);
      // Flag group: only the last character can take the following token
      for (let c = 0; c < token.value.length; c++) {
        const ch = token.value[c]!;
        const def = lookup(ch);
        if (takesValue(def, ch)) return c === token.value.length - 1;
      }
      return false;
    }

    return takesValue(lookup(token.value), token.value);
  }

  private parseCommandTokens(
    command: Command,
    tokens: Token[]
  ): { args: Record<string, unknown>; options: Record<string, unknown>; errors: string[] } {
    // Global (app-level) options apply everywhere; command options take precedence on conflict
    const effectiveOptions =
      command === this.root ? this.options : [...this.options, ...command.options];
    const optResult = parseOptions(tokens, effectiveOptions, this._strict);
    const argResult = parseArguments(optResult.remaining, command.arguments);

    return {
      args: argResult.values,
      options: optResult.values,
      errors: [...optResult.errors, ...argResult.errors],
    };
  }

  private async executeCommand(command: Command, context: ActionContext): Promise<void> {
    let afterEmitted = false;
    const emitAfter = async (signal?: InterruptSignal): Promise<void> => {
      if (afterEmitted) return;
      afterEmitted = true;
      await this.kernel.emit(
        'command:after',
        signal ? { command, context, signal } : { command, context }
      );
    };
    const signals = this._handleSignals ? this.watchSignals(emitAfter) : undefined;
    try {
      await this.runCommandChain(command, context);
      await emitAfter();
    } catch (error) {
      // Ctrl+C in a prompt (raw mode, so no real SIGINT) is handled like SIGINT
      if (!(error instanceof UserCancelledError) || !signals) throw error;
      signals.interrupt('SIGINT');
    } finally {
      signals?.stop();
      // Interrupted: let the signal teardown finish and exit the process
      await signals?.teardown();
    }
  }

  /**
   * While a command runs, SIGINT / SIGTERM run `command:after` (with `signal`)
   * and every plugin's `onDestroy` once, then exit with 130 / 143.
   * A second signal during that teardown exits immediately.
   */
  private watchSignals(emitAfter: (signal: InterruptSignal) => Promise<void>): {
    stop: () => void;
    interrupt: (signal: InterruptSignal) => void;
    teardown: () => Promise<void> | undefined;
  } {
    const exitCodes: Record<InterruptSignal, number> = { SIGINT: 130, SIGTERM: 143 };
    let teardown: Promise<void> | undefined;
    const onSignal = (signal: InterruptSignal): void => {
      const code = exitCodes[signal];
      if (teardown) {
        process.exit(code);
        return;
      }
      teardown = (async () => {
        try {
          await emitAfter(signal);
        } catch (error) {
          // Teardown continues: the process is exiting anyway
          console.error('[@oxog/cli] command:after failed during signal teardown:', error);
        }
        await this.destroyPlugins();
        process.exit(code);
      })();
    };
    for (const signal of Object.keys(exitCodes)) process.on(signal, onSignal);
    return {
      stop: () => {
        for (const signal of Object.keys(exitCodes)) process.off(signal, onSignal);
      },
      interrupt: onSignal,
      teardown: () => teardown,
    };
  }

  /** Run every plugin's `onDestroy` once, last registered first. */
  private async destroyPlugins(): Promise<void> {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const plugin of this.kernel.list().reverse()) {
      try {
        await plugin.onDestroy?.();
      } catch (error) {
        // Reported without stopping the remaining teardown
        reportPluginError(plugin, error);
      }
    }
  }

  private async runCommandChain(command: Command, context: ActionContext): Promise<void> {
    await this.kernel.emit('command:before', { command, context });

    // Global middleware (middleware plugin), then command middleware, then the
    // action, composed into one chain: `await next()` in the last middleware
    // runs the action, so code after it runs once the action has finished.
    const chain: Middleware[] = [...(this._globalMiddleware?.() ?? []), ...command.middleware];

    let actionRan = false;
    const runAction = async (): Promise<void> => {
      if (actionRan) return;
      actionRan = true;
      if (command.action) {
        await command.action(context);
      }
    };
    const dispatch = async (index: number): Promise<void> => {
      if (index < chain.length) {
        await chain[index]!(context, () => dispatch(index + 1));
      } else {
        await runAction();
      }
    };

    await dispatch(0);
    // A middleware that returns without calling next() skips the rest of the
    // chain, but (as before) does not prevent the action; only throwing does.
    await runAction();
  }

  private async handleError(error: Error): Promise<void> {
    await this.kernel.emit('error', error);

    // Handle graceful exit requests (help, version)
    // These are not errors - just signals to exit cleanly
    if (error instanceof ExitRequest) {
      if (this._exitOnError) {
        process.exit(error.exitCode);
        return;
      }
      throw error; // Re-throw for library users to handle
    }

    if (error instanceof CLIError) {
      if (this._errorHandler) {
        // eslint-disable-next-line @typescript-eslint/await-thenable -- an async handler (typed `void`) is still awaited before run() settles
        await this._errorHandler(error);
      } else {
        console.error(error.message);

        if (error instanceof UnknownCommandError) {
          const suggestion = this.suggestCommand(error.command);
          if (suggestion) {
            console.error(`\nDid you mean "${suggestion}"?`);
          }
        }
      }

      if (this._exitOnError) {
        process.exit(error.exitCode);
        return;
      }
      throw error; // Re-throw for library users to handle
    }

    console.error('Unexpected error:', error.message);
    if (this._exitOnError) {
      process.exit(1);
      return;
    }
    throw error; // Re-throw for library users to handle
  }

  private suggestCommand(name: string): string | undefined {
    const candidates =
      this.suggestionCandidates ??
      [...this.commands.values()].filter((c) => !c.hidden).map((c) => c.name);
    return findBestMatch(name, candidates, 0.6);
  }

  private buildHelpText(): string[] {
    const lines: string[] = [];

    // Usage
    lines.push(`Usage: ${this.name} [command] [options]`);

    // Commands
    const commands = [...this.commands.values()].filter((cmd) => !cmd.hidden);
    if (commands.length > 0) {
      lines.push('');
      lines.push('Commands:');
      for (const cmd of commands) {
        lines.push(...formatRow(cmd.name, cmd.description, 20, 1));
      }
    }

    // Options
    const options = this.options.filter((opt) => !opt.hidden);
    if (options.length > 0) {
      lines.push('');
      lines.push('Options:');
      for (const opt of options) {
        lines.push(...formatRow(formatOptionFlags(opt), opt.description, 20, 1));
      }
    }

    lines.push(...examplesSection(this._examples));

    return lines;
  }

  /**
   * Print help for the app, or for `command` when it is not the root command.
   */
  private async showHelp(command: Command | undefined, argv: string[]): Promise<void> {
    const target = command && command !== this.root ? command : undefined;
    await this.kernel.emit('help', { app: this, command: target, argv });
    // A registered help plugin renders help itself; don't print it twice
    if (this.kernel.has('help')) {
      return;
    }
    if (this._helpFormatter) {
      console.log(this._helpFormatter({ app: this, command: target, argv }));
      return;
    }
    if (target) {
      console.log(buildCommandHelp(this, target));
      return;
    }
    const lines = this.buildHelpText();
    for (const line of lines) {
      console.log(line);
    }
  }

  parseOptionFlagsInternal(flags: string): {
    name: string;
    alias?: string;
    type: OptionDef['type'];
  } {
    const parts = flags.split(/[,\s]+/).filter(Boolean);

    let name = '';
    let alias: string | undefined;
    let expectsValue = false;

    for (const part of parts) {
      if (part.startsWith('--')) {
        name = part.slice(2);
      } else if (part.startsWith('-')) {
        alias = part.slice(1);
      } else if (part.startsWith('<') || part.startsWith('[')) {
        // <value> is a required value, [value] an optional one
        expectsValue = true;
      }
    }

    // Short-only flags such as `-V` are addressed by their short name
    if (!name && alias) {
      name = alias;
    }

    let type: OptionDef['type'] = 'string';
    if (!expectsValue) {
      type = 'boolean';
    } else if (parts.some((p) => p.includes('<number>'))) {
      type = 'number';
    } else if (parts.some((p) => p.includes('...'))) {
      type = 'array';
    }

    return { name, alias, type };
  }
}

/**
 * Command builder implementation
 */
class CommandBuilderImpl implements CommandBuilder {
  private cli: CLIImplementation;
  readonly _command: Command;

  constructor(cli: CLIImplementation, command: Command) {
    this.cli = cli;
    this._command = command;
  }

  description(description: string): this {
    this._command.description = description;
    return this;
  }

  describe(description: string): this {
    this._command.description = description;
    return this;
  }

  argument(def: string, description?: string): this {
    this._command.addArgument({ ...parseArgumentDef(def), description });
    return this;
  }

  option(flags: string, description?: string, options?: Partial<OptionDef>): this {
    const { name, alias, type } = this.cli.parseOptionFlagsInternal(flags);
    this._command.addOption({ name, alias, type, description, ...definedSettings(options) });
    return this;
  }

  alias(...aliases: string[]): this {
    this._command.aliases.push(...aliases);
    return this;
  }

  hidden(hidden = true): this {
    this._command.hidden = hidden;
    return this;
  }

  example(example: string): this {
    this._command.examples.push(example);
    return this;
  }

  action(handler: ActionHandler): this {
    this._command.action = handler;
    return this;
  }

  use(middleware: Middleware): this {
    this._command.middleware.push(middleware);
    return this;
  }

  command(name: string): CommandBuilder {
    return this.addCommand(name);
  }

  addCommand(name: string): CommandBuilder {
    const cmd = this._command.addCommand(name);
    // Don't add to cli.commands - subcommands are stored in parent command's commands map
    return new CommandBuilderImpl(this.cli, cmd);
  }

  parent(): CLI {
    return this.cli;
  }
}

/**
 * Create a CLI application
 */
export function cli(nameOrOptions: string | CLIOptions): CLI {
  const options = typeof nameOrOptions === 'string' ? { name: nameOrOptions } : nameOrOptions;
  return new CLIImplementation(options);
}

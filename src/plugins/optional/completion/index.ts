import type {
  ActionContext,
  CLIPlugin,
  CLIKernel,
  CLI,
  Command,
  CommandBeforeEvent,
  OptionDef,
} from '../../../types.js';
import { ValidationError } from '../../../errors/cli-error.js';

/**
 * Completion plugin options
 */
export interface CompletionPluginOptions {
  /** Command name to generate completions */
  commandName?: string;
}

/**
 * Shell types
 */
export type ShellType = 'bash' | 'zsh' | 'fish';

/**
 * Generate Bash completion script
 */
function generateBashCompletion(app: CLI): string {
  const name = app.name;
  const commands = Array.from(app.commands.values()).filter((c) => !c.hidden);

  const commandNames = commands.map((c) => c.name).join(' ');
  const commandCompletions = commands
    .map((cmd) => {
      const options = cmd.options
        .filter((o) => !o.hidden)
        .map((o) => `--${o.name}${o.alias ? ` -${o.alias}` : ''}`)
        .join(' ');
      return `      ${cmd.name})
        COMPREPLY=($(compgen -W "${options}" -- "\${cur}"))
        return 0
        ;;`;
    })
    .join('\n');

  return `# Bash completion for ${name}
# Add to ~/.bashrc or ~/.bash_completion

_${name.replace(/-/g, '_')}_completions() {
  local cur prev words cword
  _init_completion || return

  local commands="${commandNames}"

  case "\${cword}" in
    1)
      COMPREPLY=($(compgen -W "\${commands}" -- "\${cur}"))
      return 0
      ;;
    *)
      case "\${words[1]}" in
${commandCompletions}
      esac
      ;;
  esac
}

complete -F _${name.replace(/-/g, '_')}_completions ${name}
`;
}

/**
 * Escape text for a single-quoted zsh word. Backslash escapes do not work
 * inside '...', so a quote closes the word, adds an escaped quote and reopens.
 */
function zshQuote(text: string | undefined): string | undefined {
  return text?.replace(/'/g, "'\\''");
}

/**
 * Escape text used inside an `_arguments` spec or a `_describe` name, where
 * `\\`, `[`, `]` and `:` are special.
 */
function zshSpecEscape(text: string): string {
  return text.replace(/[\\[\]:]/g, '\\$&');
}

/** Whether an option takes a value (mirrors the parser) */
function takesValue(option: OptionDef): boolean {
  return option.type !== 'boolean' && !(option.type === undefined && option.name.length === 1);
}

/** `_arguments` specs for options: `-a` and `--name` exclude each other */
function zshOptionSpecs(options: OptionDef[]): string[] {
  return options
    .filter((o) => !o.hidden)
    .flatMap((o) => {
      const names = o.alias ? [`-${o.alias}`, `--${o.name}`] : [`--${o.name}`];
      const group = o.alias ? `(${names.join(' ')})` : '';
      const desc = zshSpecEscape(o.description || o.name);
      const value = takesValue(o) ? `:${zshSpecEscape(o.name)}: ` : '';
      return names.map((n) => `'${zshQuote(`${group}${zshSpecEscape(n)}[${desc}]${value}`)}'`);
    });
}

/**
 * Generate Zsh completion script: one function per command with
 * subcommands (names and aliases), global and command options.
 */
function generateZshCompletion(app: CLI): string {
  const name = app.name;
  const base = `_${name.replace(/[^A-Za-z0-9_]/g, '_')}`;
  const used = new Set<string>([base]);
  const functions: string[] = [];

  const functionName = (path: string[]): string => {
    const candidate = `${base}__${path.join('__').replace(/[^A-Za-z0-9_]/g, '_')}`;
    let unique = candidate;
    for (let n = 2; used.has(unique); n++) unique = `${candidate}_${n}`;
    used.add(unique);
    return unique;
  };

  const emit = (fn: string, path: string[], command: Command | undefined): void => {
    const options = command ? [...app.options, ...command.options] : app.options;
    const subcommands = [...(command ? command.commands : app.commands).values()].filter(
      (c) => !c.hidden
    );
    const specs = zshOptionSpecs(options);
    const body: string[] = [];

    if (subcommands.length > 0) {
      const entries = subcommands.flatMap((c) =>
        [c.name, ...c.aliases].map(
          (n) => `        '${zshQuote(`${zshSpecEscape(n)}:${c.description || c.name}`)}'`
        )
      );
      const cases = subcommands.map((c) => {
        const child = functionName([...path, c.name]);
        emit(child, [...path, c.name], c);
        const patterns = [c.name, ...c.aliases].map((n) => `'${zshQuote(n)}'`).join('|');
        return `        ${patterns}) ${child} ;;`;
      });
      body.push(
        '  local curcontext="$curcontext" state line',
        '  typeset -A opt_args',
        '  _arguments -C \\',
        ...specs.map((spec) => `    ${spec} \\`),
        "    '1: :->command' \\",
        "    '*:: :->args'",
        '',
        '  case $state in',
        '    command)',
        '      local -a commands',
        '      commands=(',
        ...entries,
        '      )',
        "      _describe -t commands 'command' commands",
        '      ;;',
        '    args)',
        '      case $words[1] in',
        ...cases,
        '      esac',
        '      ;;',
        '  esac'
      );
    } else {
      const positional = command && command.arguments.length > 0 ? ["'*: :_files'"] : [];
      const all = [...specs, ...positional];
      if (all.length === 0) body.push('  return 1');
      else
        body.push(
          '  _arguments -s \\',
          ...all.map((spec, i) => `    ${spec}${i < all.length - 1 ? ' \\' : ''}`)
        );
    }

    functions.push(`${fn}() {\n${body.join('\n')}\n}`);
  };

  emit(base, [], undefined);

  return `#compdef ${name}
# Zsh completion for ${name}
# Add to ~/.zshrc or place in $fpath

${functions.reverse().join('\n\n')}

${base} "$@"
`;
}

/**
 * Generate Fish completion script
 */
function generateFishCompletion(app: CLI): string {
  const name = app.name;
  const commands = Array.from(app.commands.values()).filter((c) => !c.hidden);

  const commandCompletions = commands
    .map((cmd) => {
      const desc = cmd.description?.replace(/'/g, "\\'") || cmd.name;
      return `complete -c ${name} -n __fish_use_subcommand -a ${cmd.name} -d '${desc}'`;
    })
    .join('\n');

  const optionCompletions = commands
    .flatMap((cmd) => {
      return cmd.options
        .filter((o) => !o.hidden)
        .map((o) => {
          const desc = o.description?.replace(/'/g, "\\'") || o.name;
          const short = o.alias ? `-s ${o.alias} ` : '';
          return `complete -c ${name} -n "__fish_seen_subcommand_from ${cmd.name}" ${short}-l ${o.name} -d '${desc}'`;
        });
    })
    .join('\n');

  return `# Fish completion for ${name}
# Add to ~/.config/fish/completions/${name}.fish

# Disable file completion by default
complete -c ${name} -f

# Commands
${commandCompletions}

# Options
${optionCompletions}
`;
}

/**
 * Detect current shell
 */
function detectShell(): ShellType {
  const shell = process.env.SHELL || '';

  if (shell.includes('zsh')) return 'zsh';
  if (shell.includes('fish')) return 'fish';
  return 'bash';
}

/**
 * Get completion installation instructions
 */
function getInstallInstructions(shell: ShellType, name: string): string {
  switch (shell) {
    case 'bash':
      return `# Add to ~/.bashrc or ~/.bash_completion:
${name} completion bash >> ~/.bashrc
# Or save to a file:
${name} completion bash > /etc/bash_completion.d/${name}`;

    case 'zsh':
      return `# Add to ~/.zshrc or save to fpath:
${name} completion zsh > ~/.zsh/completions/_${name}
# Then add to ~/.zshrc:
fpath=(~/.zsh/completions $fpath)
autoload -Uz compinit && compinit`;

    case 'fish':
      return `# Save to fish completions directory:
${name} completion fish > ~/.config/fish/completions/${name}.fish`;
  }
}

/**
 * Completion utilities interface
 */
export interface CompletionUtils {
  /** Generate completion script for a shell */
  generate(shell?: ShellType): string;
  /** Get installation instructions */
  instructions(shell?: ShellType): string;
  /** Detect current shell */
  detectShell(): ShellType;
}

/**
 * Completion plugin
 * Provides shell completion generation
 *
 * @example
 * ```typescript
 * import { cli } from '@oxog/cli';
 * import { completionPlugin } from '@oxog/cli/plugins';
 *
 * const app = cli('myapp')
 *   .use(completionPlugin());
 *
 * // This adds a 'completion' command that generates shell scripts
 * // Usage: myapp completion bash
 * //        myapp completion zsh
 * //        myapp completion fish
 * ```
 */
export function completionPlugin(options: CompletionPluginOptions = {}): CLIPlugin {
  const commandName = options.commandName || 'completion';

  return {
    name: 'completion',
    version: '1.0.0',

    install(kernel: CLIKernel) {
      // Add completion utilities to context
      kernel.on('command:before', (data: unknown) => {
        const { context } = data as CommandBeforeEvent;
        const app = context.app;

        const completionUtils: CompletionUtils = {
          generate: (shell?: ShellType) => {
            const targetShell = shell || detectShell();
            switch (targetShell) {
              case 'bash':
                return generateBashCompletion(app);
              case 'zsh':
                return generateZshCompletion(app);
              case 'fish':
                return generateFishCompletion(app);
            }
          },
          instructions: (shell?: ShellType) => {
            return getInstallInstructions(shell || detectShell(), app.name);
          },
          detectShell,
        };

        context.completion = completionUtils;
      });
    },

    onInit(context: unknown) {
      const app = (context as { app?: CLI }).app;

      // Add completion command
      if (app && typeof app.command === 'function') {
        app
          .command(commandName)
          .describe('Generate shell completion script')
          .argument('[shell]', 'Shell type (bash, zsh, fish)')
          .option('--install', 'Show installation instructions')
          .action(({ args, options }: ActionContext) => {
            const shell = (args.shell as ShellType) || detectShell();

            if (!['bash', 'zsh', 'fish'].includes(shell)) {
              throw new ValidationError(
                `Unknown shell: ${shell}. Supported shells: bash, zsh, fish`
              );
            }

            if (options.install) {
              console.log(getInstallInstructions(shell, app.name));
            } else {
              let script: string;
              switch (shell) {
                case 'bash':
                  script = generateBashCompletion(app);
                  break;
                case 'zsh':
                  script = generateZshCompletion(app);
                  break;
                case 'fish':
                  script = generateFishCompletion(app);
                  break;
                default:
                  script = generateBashCompletion(app);
              }
              console.log(script);
            }
          });
      }
    },
  };
}

// Export generators for direct use
export { generateBashCompletion, generateZshCompletion, generateFishCompletion, detectShell };

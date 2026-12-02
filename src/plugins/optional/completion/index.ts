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
 * One completion level: the app itself (`root`) or a command with its
 * visible subcommands and the options valid there (global + its own).
 */
interface CompletionLevel {
  /** Shell-safe identifier: `root`, `build`, `db__migrate`, ... */
  id: string;
  command?: Command;
  children: { command: Command; id: string }[];
  options: OptionDef[];
}

/** All completion levels, depth first, with unique shell-safe ids */
function completionLevels(app: CLI): CompletionLevel[] {
  const levels: CompletionLevel[] = [];
  const used = new Set<string>(['root']);
  const visit = (id: string, path: string[], command: Command | undefined): void => {
    const options = (command ? [...app.options, ...command.options] : app.options).filter(
      (o) => !o.hidden
    );
    const level: CompletionLevel = { id, command, children: [], options };
    levels.push(level);
    const subcommands = [...(command ? command.commands : app.commands).values()];
    for (const sub of subcommands.filter((c) => !c.hidden)) {
      const base = [...path, sub.name].join('__').replace(/[^A-Za-z0-9_]/g, '_');
      let childId = base;
      for (let n = 2; used.has(childId); n++) childId = `${base}_${n}`;
      used.add(childId);
      level.children.push({ command: sub, id: childId });
      visit(childId, [...path, sub.name], sub);
    }
  };
  visit('root', [], undefined);
  return levels;
}

/** Name and aliases of a command */
function commandNames(command: Command): string[] {
  return [command.name, ...command.aliases];
}

/** Flag words of an option: `-a` and `--name` */
function optionFlags(option: OptionDef): string[] {
  return option.alias ? [`-${option.alias}`, `--${option.name}`] : [`--${option.name}`];
}

/** Whether a command takes positional arguments (completed as files) */
function hasArguments(level: CompletionLevel): boolean {
  return (level.command?.arguments.length ?? 0) > 0;
}

/** Single-quoted POSIX (bash/zsh) word */
function shQuote(text: string): string {
  return `'${text.replace(/'/g, "'\\''")}'`;
}

/**
 * Generate Bash completion script. The current level is found by walking the
 * words typed so far through subcommand names and aliases.
 */
function generateBashCompletion(app: CLI): string {
  const name = app.name;
  const fn = `_${name.replace(/[^A-Za-z0-9_]/g, '_')}_completions`;
  const levels = completionLevels(app);

  const transitions = levels.flatMap((level) =>
    level.children.map(({ command, id }) => {
      const patterns = commandNames(command)
        .map((n) => shQuote(`${level.id}:${n}`))
        .join('|');
      return `      ${patterns}) level=${id} ;;`;
    })
  );
  const valueOptions = levels.flatMap((level) => {
    const patterns = level.options
      .filter(takesValue)
      .flatMap(optionFlags)
      .map((flag) => shQuote(`${level.id}:${flag}`));
    return patterns.length > 0 ? [`    ${patterns.join('|')}) files=1 ;;`] : [];
  });
  const wordLists = levels.map((level) => {
    const words = [
      ...level.children.flatMap(({ command }) => commandNames(command)),
      ...level.options.flatMap(optionFlags),
    ];
    return `    ${level.id}) words=${shQuote(words.join(' '))}${hasArguments(level) ? '; files=1' : ''} ;;`;
  });

  return `# Bash completion for ${name}
# Add to ~/.bashrc or ~/.bash_completion

${fn}() {
  local cur=\${COMP_WORDS[COMP_CWORD]}
  local prev=\${COMP_WORDS[COMP_CWORD-1]}
  local level=root words='' files=0 i
  for ((i = 1; i < COMP_CWORD; i++)); do
    case "$level:\${COMP_WORDS[i]}" in
${transitions.join('\n')}
    esac
  done

  # The word after an option that takes a value: complete files
  case "$level:$prev" in
${valueOptions.join('\n')}
  esac
  if [ "$files" = 1 ] && [ "\${cur:0:1}" != - ]; then
    COMPREPLY=($(compgen -f -- "$cur"))
    return 0
  fi

  case $level in
${wordLists.join('\n')}
  esac
  COMPREPLY=($(compgen -W "$words" -- "$cur"))
  if [ "$files" = 1 ]; then
    COMPREPLY+=($(compgen -f -- "$cur"))
  fi
  return 0
}

complete -F ${fn} ${shQuote(name)}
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
 * `\`, `[`, `]` and `:` are special.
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
  return options.flatMap((o) => {
    const names = optionFlags(o);
    const group = o.alias ? `(${names.join(' ')})` : '';
    const desc = zshSpecEscape(o.description || o.name);
    const value = takesValue(o) ? `:${zshSpecEscape(o.name)}: ` : '';
    return names.map((n) => `'${zshQuote(`${group}${zshSpecEscape(n)}[${desc}]${value}`)}'`);
  });
}

/**
 * Generate Zsh completion script: one function per command level with
 * subcommands (names and aliases), global and command options.
 */
function generateZshCompletion(app: CLI): string {
  const name = app.name;
  const base = `_${name.replace(/[^A-Za-z0-9_]/g, '_')}`;
  const fnName = (id: string): string => (id === 'root' ? base : `${base}__${id}`);

  const functions = completionLevels(app).map((level) => {
    const specs = zshOptionSpecs(level.options);
    const body: string[] = [];

    if (level.children.length > 0) {
      const entries = level.children.flatMap(({ command }) =>
        commandNames(command).map(
          (n) =>
            `        '${zshQuote(`${zshSpecEscape(n)}:${command.description || command.name}`)}'`
        )
      );
      const cases = level.children.map(({ command, id }) => {
        const patterns = commandNames(command)
          .map((n) => `'${zshQuote(n)}'`)
          .join('|');
        return `        ${patterns}) ${fnName(id)} ;;`;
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
      const all = [...specs, ...(hasArguments(level) ? ["'*: :_files'"] : [])];
      if (all.length === 0) body.push('  return 1');
      else
        body.push(
          '  _arguments -s \\',
          ...all.map((spec, i) => `    ${spec}${i < all.length - 1 ? ' \\' : ''}`)
        );
    }

    return `${fnName(level.id)}() {\n${body.join('\n')}\n}`;
  });

  return `#compdef ${name}
# Zsh completion for ${name}
# Add to ~/.zshrc or place in $fpath

${functions.join('\n\n')}

${base} "$@"
`;
}

/** Single-quoted fish word: `\` and `'` are escaped with a backslash */
function fishQuote(text: string): string {
  return `'${text.replace(/[\\']/g, '\\$&')}'`;
}

/**
 * Generate Fish completion script. A helper function finds the current level
 * by walking the tokens typed so far through subcommand names and aliases.
 */
function generateFishCompletion(app: CLI): string {
  const name = app.name;
  const prefix = `__fish_${name.replace(/[^A-Za-z0-9_]/g, '_')}`;
  const levels = completionLevels(app);
  const complete = `complete -c ${fishQuote(name)}`;
  const at = (id: string): string => `-n ${fishQuote(`${prefix}_at ${id}`)}`;

  const transitions = levels.flatMap((level) =>
    level.children.map(({ command, id }) => {
      const tests = commandNames(command)
        .map((n) => `test "$level:$w" = ${fishQuote(`${level.id}:${n}`)}`)
        .join('; or ');
      return [tests, `            set level ${id}`];
    })
  );
  const walker = transitions.flatMap(([tests, body], i) => [
    `        ${i === 0 ? 'if' : 'else if'} ${tests}`,
    body!,
  ]);
  if (walker.length > 0) walker.push('        end');

  const option = (o: OptionDef, condition: string): string =>
    [
      complete,
      condition,
      o.alias ? `${o.alias.length === 1 ? '-s' : '-o'} ${fishQuote(o.alias)}` : '',
      `-l ${fishQuote(o.name)}`,
      takesValue(o) ? '-r -F' : '',
      `-d ${fishQuote(o.description || o.name)}`,
    ]
      .filter(Boolean)
      .join(' ');

  const sections = levels.map((level) => {
    const lines = [`# ${level.id}`];
    for (const { command } of level.children) {
      for (const n of commandNames(command)) {
        lines.push(
          `${complete} ${at(level.id)} -a ${fishQuote(n)} -d ${fishQuote(command.description || command.name)}`
        );
      }
    }
    // Global options (root, no condition) complete at every level
    const own = level.command ? level.command.options.filter((o) => !o.hidden) : level.options;
    for (const o of own) lines.push(option(o, level.command ? at(level.id) : ''));
    if (hasArguments(level)) lines.push(`${complete} ${at(level.id)} -F`);
    return lines.join('\n');
  });

  return `# Fish completion for ${name}
# Add to ~/.config/fish/completions/${name}.fish

function ${prefix}_level
    set -l tokens (commandline -opc)
    set -e tokens[1]
    set -l level root
    for w in $tokens
${walker.join('\n')}
    end
    echo $level
end

function ${prefix}_at
    test (${prefix}_level) = $argv[1]
end

# Disable file completion by default
${complete} -f

${sections.join('\n\n')}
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

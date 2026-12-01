import type { ArgumentDef, CLI, Command, OptionDef } from '../types.js';

/**
 * Styling hooks for help output
 * @internal
 */
export interface HelpStyle {
  heading: (text: string) => string;
  name: (text: string) => string;
  flag: (text: string) => string;
}

const plain: HelpStyle = {
  heading: (text) => text,
  name: (text) => text,
  flag: (text) => text,
};

/**
 * Format option flags for display, e.g. `-p, --port <number>`
 * @internal
 */
export function formatOptionFlags(opt: OptionDef): string {
  let flags = '';
  if (opt.alias) {
    flags += `-${opt.alias}, `;
  }
  flags += `--${opt.name}`;
  if (opt.type !== 'boolean') {
    flags += ` <${opt.type || 'value'}>`;
  }
  return flags;
}

function formatArgument(arg: ArgumentDef): string {
  const name = arg.variadic ? `${arg.name}...` : arg.name;
  return arg.required ? `<${name}>` : `[${name}]`;
}

/**
 * Space-separated command path without the app name, e.g. `db migrate`
 * @internal
 */
export function commandPath(command: Command): string {
  const names: string[] = [];
  for (let current: Command | undefined = command; current?.parent; current = current.parent) {
    names.unshift(current.name);
  }
  return names.join(' ');
}

/**
 * Build the help text for a single command: usage, description, aliases,
 * arguments, subcommands, the command's options and the global options.
 * @internal
 */
export function buildCommandHelp(app: CLI, command: Command, style: HelpStyle = plain): string {
  const lines: string[] = [];
  const row = (left: string, right: string | undefined, color: (t: string) => string): string =>
    `  ${color(left.padEnd(20))} ${right ?? ''}`.trimEnd();

  const usage = [app.name, commandPath(command)];
  if (command.commands.size > 0) usage.push('<command>');
  usage.push(...command.arguments.map(formatArgument));
  if (command.options.length > 0 || app.options.length > 0) usage.push('[options]');
  lines.push(`${style.heading('Usage:')} ${usage.join(' ')}`);

  if (command.description) {
    lines.push('', command.description);
  }

  if (command.aliases.length > 0) {
    lines.push('', `${style.heading('Aliases:')} ${command.aliases.join(', ')}`);
  }

  if (command.arguments.length > 0) {
    lines.push('', style.heading('Arguments:'));
    for (const arg of command.arguments) {
      lines.push(row(formatArgument(arg), arg.description, style.name));
    }
  }

  if (command.commands.size > 0) {
    lines.push('', style.heading('Commands:'));
    for (const sub of command.commands.values()) {
      lines.push(row(sub.name, sub.description, style.name));
    }
  }

  if (command.options.length > 0) {
    lines.push('', style.heading('Options:'));
    for (const opt of command.options) {
      lines.push(row(formatOptionFlags(opt), opt.description, style.flag));
    }
  }

  if (app.options.length > 0) {
    lines.push('', style.heading('Global Options:'));
    for (const opt of app.options) {
      lines.push(row(formatOptionFlags(opt), opt.description, style.flag));
    }
  }

  return lines.join('\n');
}

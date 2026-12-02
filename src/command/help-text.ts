import type { ArgumentDef, CLI, Command, OptionDef } from '../types.js';
import { padToWidth, stringWidth, wrapText } from '../utils/width.js';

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

/** Narrowest description column; below it the description moves under the name */
const MIN_DESCRIPTION_WIDTH = 16;

/**
 * Width help is wrapped to: the terminal's columns, or 80 when not a terminal
 * @internal
 */
export function helpColumns(): number {
  const columns = process.stdout.columns;
  return typeof columns === 'number' && columns > 0 ? columns : 80;
}

/**
 * One help row: `left` padded to `pad` columns, then `right` word-wrapped to
 * the terminal width with continuation lines aligned under the first line.
 * @internal
 */
export function formatRow(
  left: string,
  right: string | undefined,
  pad: number,
  gap: number,
  color: (text: string) => string = (text) => text,
  columns: number = helpColumns()
): string[] {
  const indent = 2;
  if (!right) return [`${' '.repeat(indent)}${color(left)}`];
  const head = `${' '.repeat(indent)}${color(padToWidth(left, pad))}`;
  const start = indent + Math.max(pad, stringWidth(left)) + gap;
  if (columns - start >= MIN_DESCRIPTION_WIDTH) {
    const [first, ...rest] = wrapText(right, columns - start);
    return [`${head}${' '.repeat(gap)}${first}`, ...rest.map((l) => ' '.repeat(start) + l)];
  }
  // Narrow terminal or very long name: description on the following lines
  const sub = indent + 4;
  return [
    `${' '.repeat(indent)}${color(left)}`,
    ...wrapText(right, Math.max(columns - sub, MIN_DESCRIPTION_WIDTH)).map(
      (l) => ' '.repeat(sub) + l
    ),
  ];
}

/**
 * Paragraph text (descriptions) wrapped to the terminal width
 * @internal
 */
export function wrapParagraph(text: string, columns: number = helpColumns()): string[] {
  return wrapText(text, Math.max(columns, MIN_DESCRIPTION_WIDTH));
}

/**
 * `Examples:` section lines (empty when there are none)
 * @internal
 */
export function examplesSection(
  examples: string[] | undefined,
  style: HelpStyle = plain
): string[] {
  if (!examples || examples.length === 0) return [];
  return ['', style.heading('Examples:'), ...examples.map((e) => `  ${e}`)];
}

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
  const row = (left: string, right: string | undefined, color: (t: string) => string): string[] =>
    formatRow(left, right, 20, 1, color);
  const subcommands = [...command.commands.values()].filter((c) => !c.hidden);
  const options = command.options.filter((o) => !o.hidden);
  const globalOptions = app.options.filter((o) => !o.hidden);

  const usage = [app.name, commandPath(command)];
  if (command.commands.size > 0) usage.push('<command>');
  usage.push(...command.arguments.map(formatArgument));
  if (options.length > 0 || globalOptions.length > 0) usage.push('[options]');
  lines.push(`${style.heading('Usage:')} ${usage.join(' ')}`);

  if (command.description) {
    lines.push('', ...wrapParagraph(command.description));
  }

  if (command.aliases.length > 0) {
    lines.push('', `${style.heading('Aliases:')} ${command.aliases.join(', ')}`);
  }

  if (command.arguments.length > 0) {
    lines.push('', style.heading('Arguments:'));
    for (const arg of command.arguments) {
      lines.push(...row(formatArgument(arg), arg.description, style.name));
    }
  }

  if (subcommands.length > 0) {
    lines.push('', style.heading('Commands:'));
    for (const sub of subcommands) {
      lines.push(...row(sub.name, sub.description, style.name));
    }
  }

  if (options.length > 0) {
    lines.push('', style.heading('Options:'));
    for (const opt of options) {
      lines.push(...row(formatOptionFlags(opt), opt.description, style.flag));
    }
  }

  if (globalOptions.length > 0) {
    lines.push('', style.heading('Global Options:'));
    for (const opt of globalOptions) {
      lines.push(...row(formatOptionFlags(opt), opt.description, style.flag));
    }
  }

  lines.push(...examplesSection(command.examples, style));

  return lines.join('\n');
}

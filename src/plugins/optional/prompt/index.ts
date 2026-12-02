import type {
  CLIPlugin,
  CLIKernel,
  PromptUtils,
  PromptInputOptions,
  PromptConfirmOptions,
  PromptSelectOptions,
  PromptMultiSelectOptions,
  PromptAutocompleteOptions,
  PromptNumberOptions,
  PromptDateOptions,
  PromptEditorOptions,
  PromptWizardOptions,
  PromptSelectOption,
  CommandBeforeEvent,
  PromptInputOptions as WizardInputOptions,
  PromptConfirmOptions as WizardConfirmOptions,
  PromptSelectOptions as WizardSelectOptions,
  PromptMultiSelectOptions as WizardMultiSelectOptions,
  PromptAutocompleteOptions as WizardAutocompleteOptions,
  PromptNumberOptions as WizardNumberOptions,
  PromptDateOptions as WizardDateOptions,
  PromptEditorOptions as WizardEditorOptions,
} from '../../../types.js';
import { colors } from '../../../utils/ansi.js';
import { fuzzyFilter } from '../../../utils/fuzzy.js';
import { CLIError } from '../../../errors/cli-error.js';

/**
 * Prompt plugin options
 */
export interface PromptPluginOptions {
  /** Default prompt prefix */
  prefix?: string;
  /** Theme colors */
  theme?: {
    primary?: string;
    success?: string;
    error?: string;
    muted?: string;
  };
}

type WizardPrompt =
  | ({ type: 'input' | 'password' } & WizardInputOptions)
  | ({ type: 'confirm' } & WizardConfirmOptions)
  | ({ type: 'select' } & WizardSelectOptions<unknown>)
  | ({ type: 'multiselect' } & WizardMultiSelectOptions<unknown>)
  | ({ type: 'autocomplete' } & WizardAutocompleteOptions<unknown>)
  | ({ type: 'number' } & WizardNumberOptions)
  | ({ type: 'date' } & WizardDateOptions)
  | ({ type: 'editor' } & WizardEditorOptions);

/**
 * Interactive prompts read keys in raw mode, which needs a terminal on stdin.
 * Fail with a clear CLIError when stdin is piped, redirected or closed.
 */
function assertInteractive(message: string): void {
  const stdin = process.stdin as NodeJS.ReadStream & { setRawMode?: unknown };
  if (typeof stdin.setRawMode !== 'function') {
    throw new CLIError(
      `Cannot prompt "${message}": stdin is not an interactive terminal (TTY)`,
      'PROMPT_NOT_TTY',
      1
    );
  }
}

/**
 * Split text into user-perceived characters (grapheme clusters), so an emoji,
 * a flag or a letter with a combining accent is edited as one character.
 */
function graphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
      (s) => s.segment
    );
  }
  return Array.from(text); // code points: never splits a surrogate pair
}

/** Terminal columns of one grapheme: 2 for emoji and East Asian wide characters. */
function graphemeWidth(grapheme: string): number {
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFD}]/u.test(
    grapheme
  )
    ? 2
    : 1;
}

/** Text with control characters (C0, DEL, C1) removed. */
function printable(text: string): string {
  // eslint-disable-next-line no-control-regex -- stripping control characters is the point
  return text.replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
}

/**
 * Read a line of input
 */
async function readLine(options: {
  hidden?: boolean;
  default?: string;
  validate?: (value: string) => boolean | string;
}): Promise<string> {
  const stdin = process.stdin;
  const stdout = process.stdout;

  // The value as grapheme clusters; the cursor is an index into it
  let chars: string[] = [];
  let cursorPos = 0;

  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');

  return new Promise((resolve, reject) => {
    const render = () => {
      // Clear line and write value
      stdout.write('\r\x1b[K');
      if (options.hidden) {
        stdout.write('*'.repeat(chars.length));
      } else {
        stdout.write(chars.join(''));
      }
      // Position cursor
      if (cursorPos < chars.length) {
        const after = chars.slice(cursorPos);
        const columns = options.hidden
          ? after.length
          : after.reduce((sum, g) => sum + graphemeWidth(g), 0);
        stdout.write(`\x1b[${columns}D`);
      }
    };

    // Insert typed, pasted or IME-composed text at the cursor. Re-segmenting
    // lets a combining mark join the character before it.
    const insert = (text: string) => {
      const clean = printable(text);
      if (!clean) return;
      const before = graphemes(chars.slice(0, cursorPos).join('') + clean);
      chars = [...before, ...graphemes(chars.slice(cursorPos).join(''))];
      cursorPos = before.length;
      render();
    };

    const submit = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');

      const finalValue = chars.join('') || options.default || '';

      // Validate. A throwing validator is shown like a returned message.
      if (options.validate) {
        let result: boolean | string;
        try {
          result = options.validate(finalValue);
        } catch (error) {
          result = error instanceof Error ? error.message : String(error);
        }
        if (result !== true) {
          stdout.write(
            colors.red(typeof result === 'string' && result ? result : 'Invalid input') + '\n'
          );
          resolve(readLine(options));
          return;
        }
      }

      resolve(finalValue);
    };

    const onData = (data: string) => {
      // Handle special keys
      if (data === '\x03') {
        // Ctrl+C
        stdin.removeListener('data', onData);
        stdin.setRawMode(false);
        stdin.pause();
        reject(new Error('User cancelled'));
        return;
      }

      if (data === '\r' || data === '\n' || data === '\r\n') {
        // Enter
        submit();
        return;
      }

      if (data === '\x7f' || data === '\b') {
        // Backspace: remove the whole character before the cursor
        if (cursorPos > 0) {
          chars.splice(cursorPos - 1, 1);
          cursorPos--;
          render();
        }
        return;
      }

      if (data === '\x1b[D') {
        // Left arrow
        if (cursorPos > 0) {
          cursorPos--;
          render();
        }
        return;
      }

      if (data === '\x1b[C') {
        // Right arrow
        if (cursorPos < chars.length) {
          cursorPos++;
          render();
        }
        return;
      }

      if (data === '\x1b[H' || data === '\x01') {
        // Home or Ctrl+A
        cursorPos = 0;
        render();
        return;
      }

      if (data === '\x1b[F' || data === '\x05') {
        // End or Ctrl+E
        cursorPos = chars.length;
        render();
        return;
      }

      // Ignore other escape sequences
      if (data.startsWith('\x1b')) {
        return;
      }

      // Regular text: a key, a pasted chunk or composed input. A line break
      // inside a pasted chunk submits the text before it.
      const lineBreak = data.search(/[\r\n]/);
      if (lineBreak === -1) {
        insert(data);
        return;
      }
      insert(data.slice(0, lineBreak));
      submit();
    };

    stdin.on('data', onData);
    render();
  });
}

/**
 * Prompt implementation
 */
class PromptImpl implements PromptUtils {
  private prefix: string;

  constructor(options: PromptPluginOptions = {}) {
    this.prefix = options.prefix || colors.cyan('?');
  }

  /**
   * Text input prompt
   */
  async input(options: PromptInputOptions): Promise<string> {
    assertInteractive(options.message);
    const defaultHint = options.default ? colors.gray(` (${options.default})`) : '';
    process.stdout.write(`${this.prefix} ${options.message}${defaultHint} `);

    return readLine({
      default: options.default,
      validate: options.validate,
    });
  }

  /**
   * Password input prompt (hidden)
   */
  async password(options: PromptInputOptions): Promise<string> {
    assertInteractive(options.message);
    process.stdout.write(`${this.prefix} ${options.message} `);

    return readLine({
      hidden: true,
      validate: options.validate,
    });
  }

  /**
   * Yes/No confirmation prompt
   */
  async confirm(options: PromptConfirmOptions): Promise<boolean> {
    assertInteractive(options.message);
    const defaultHint =
      options.default !== undefined
        ? colors.gray(` (${options.default ? 'Y/n' : 'y/N'})`)
        : colors.gray(' (y/n)');

    process.stdout.write(`${this.prefix} ${options.message}${defaultHint} `);

    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    return new Promise((resolve, reject) => {
      const onData = (data: string) => {
        stdin.removeListener('data', onData);
        stdin.setRawMode(false);
        stdin.pause();

        if (data === '\x03') {
          reject(new Error('User cancelled'));
          return;
        }

        const char = data.toLowerCase();
        let result: boolean;

        if (char === 'y') {
          result = true;
          process.stdout.write(colors.green('Yes') + '\n');
        } else if (char === 'n') {
          result = false;
          process.stdout.write(colors.red('No') + '\n');
        } else if (char === '\r' || char === '\n') {
          result = options.default ?? false;
          process.stdout.write((result ? colors.green('Yes') : colors.red('No')) + '\n');
        } else {
          // Invalid, try again
          process.stdout.write('\n');
          resolve(this.confirm(options));
          return;
        }

        resolve(result);
      };

      stdin.on('data', onData);
    });
  }

  /**
   * Single selection from list
   */
  async select<T>(options: PromptSelectOptions<T>): Promise<T> {
    assertInteractive(options.message);
    const choices = options.choices.map((c): PromptSelectOption<T> => {
      if (typeof c === 'string') {
        return { value: c as unknown as T, label: c };
      }
      return c;
    });

    let selectedIndex = 0;

    // Find default
    if (options.default !== undefined) {
      const idx = choices.findIndex((c) => c.value === options.default);
      if (idx >= 0) selectedIndex = idx;
    }

    const stdin = process.stdin;
    const stdout = process.stdout;

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const render = () => {
      // Move cursor up and clear
      stdout.write(`\x1b[${choices.length}A`);

      for (let i = 0; i < choices.length; i++) {
        stdout.write('\x1b[2K'); // Clear line
        const choice = choices[i]!;
        const prefix = i === selectedIndex ? colors.cyan('> ') : '  ';
        const label = i === selectedIndex ? colors.cyan(choice.label) : choice.label;
        const hint = choice.hint ? colors.gray(` - ${choice.hint}`) : '';
        stdout.write(`${prefix}${label}${hint}\n`);
      }
    };

    // Initial render
    stdout.write(`${this.prefix} ${options.message}\n`);
    for (let i = 0; i < choices.length; i++) {
      const choice = choices[i]!;
      const prefix = i === selectedIndex ? colors.cyan('> ') : '  ';
      const label = i === selectedIndex ? colors.cyan(choice.label) : choice.label;
      const hint = choice.hint ? colors.gray(` - ${choice.hint}`) : '';
      stdout.write(`${prefix}${label}${hint}\n`);
    }

    return new Promise((resolve, reject) => {
      const onData = (data: string) => {
        if (data === '\x03') {
          stdin.removeListener('data', onData);
          stdin.setRawMode(false);
          stdin.pause();
          reject(new Error('User cancelled'));
          return;
        }

        if (data === '\x1b[A' || data === 'k') {
          // Up
          selectedIndex = Math.max(0, selectedIndex - 1);
          render();
          return;
        }

        if (data === '\x1b[B' || data === 'j') {
          // Down
          selectedIndex = Math.min(choices.length - 1, selectedIndex + 1);
          render();
          return;
        }

        if (data === '\r' || data === '\n') {
          stdin.removeListener('data', onData);
          stdin.setRawMode(false);
          stdin.pause();

          // Clear and show selected
          stdout.write(`\x1b[${choices.length}A`);
          for (let i = 0; i < choices.length; i++) {
            stdout.write('\x1b[2K\n');
          }
          stdout.write(`\x1b[${choices.length}A`);
          stdout.write(colors.green(`  ${choices[selectedIndex]!.label}`) + '\n');

          resolve(choices[selectedIndex]!.value);
        }
      };

      stdin.on('data', onData);
    });
  }

  /**
   * Multiple selection from list
   */
  async multiselect<T>(options: PromptMultiSelectOptions<T>): Promise<T[]> {
    assertInteractive(options.message);
    const choices = options.choices.map((c): PromptSelectOption<T> & { selected: boolean } => {
      if (typeof c === 'string') {
        return { value: c as unknown as T, label: c, selected: false };
      }
      return { ...(c), selected: false };
    });

    let cursorIndex = 0;

    const stdin = process.stdin;
    const stdout = process.stdout;

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const render = () => {
      stdout.write(`\x1b[${choices.length}A`);

      for (let i = 0; i < choices.length; i++) {
        stdout.write('\x1b[2K');
        const choice = choices[i]!;
        const cursor = i === cursorIndex ? colors.cyan('>') : ' ';
        const checkbox = choice.selected ? colors.green('[x]') : '[ ]';
        const label = i === cursorIndex ? colors.cyan(choice.label) : choice.label;
        const hint = choice.hint ? colors.gray(` - ${choice.hint}`) : '';
        stdout.write(`${cursor} ${checkbox} ${label}${hint}\n`);
      }
    };

    // Initial render
    const minHint = options.min ? `min: ${options.min}` : '';
    const maxHint = options.max ? `max: ${options.max}` : '';
    const rangeHint =
      minHint || maxHint ? colors.gray(` (${[minHint, maxHint].filter(Boolean).join(', ')})`) : '';

    stdout.write(
      `${this.prefix} ${options.message}${rangeHint} ${colors.gray('(space to select, enter to confirm)')}\n`
    );
    for (let i = 0; i < choices.length; i++) {
      const choice = choices[i]!;
      const cursor = i === cursorIndex ? colors.cyan('>') : ' ';
      const checkbox = choice.selected ? colors.green('[x]') : '[ ]';
      const label = i === cursorIndex ? colors.cyan(choice.label) : choice.label;
      const hint = choice.hint ? colors.gray(` - ${choice.hint}`) : '';
      stdout.write(`${cursor} ${checkbox} ${label}${hint}\n`);
    }

    return new Promise((resolve, reject) => {
      const onData = (data: string) => {
        if (data === '\x03') {
          stdin.removeListener('data', onData);
          stdin.setRawMode(false);
          stdin.pause();
          reject(new Error('User cancelled'));
          return;
        }

        if (data === '\x1b[A' || data === 'k') {
          cursorIndex = Math.max(0, cursorIndex - 1);
          render();
          return;
        }

        if (data === '\x1b[B' || data === 'j') {
          cursorIndex = Math.min(choices.length - 1, cursorIndex + 1);
          render();
          return;
        }

        if (data === ' ') {
          choices[cursorIndex]!.selected = !choices[cursorIndex]!.selected;
          render();
          return;
        }

        if (data === '\r' || data === '\n') {
          const selected = choices.filter((c) => c.selected);

          // Validate min/max
          if (options.min && selected.length < options.min) {
            stdout.write(colors.red(`\n  Select at least ${options.min} items\n`));
            return;
          }
          if (options.max && selected.length > options.max) {
            stdout.write(colors.red(`\n  Select at most ${options.max} items\n`));
            return;
          }
          if (options.required && selected.length === 0) {
            stdout.write(colors.red('\n  Selection required\n'));
            return;
          }

          stdin.removeListener('data', onData);
          stdin.setRawMode(false);
          stdin.pause();

          // Clear and show selected
          stdout.write(`\x1b[${choices.length}A`);
          for (let i = 0; i < choices.length; i++) {
            stdout.write('\x1b[2K\n');
          }
          stdout.write(`\x1b[${choices.length}A`);
          stdout.write(colors.green(`  ${selected.map((c) => c.label).join(', ')}`) + '\n');

          resolve(selected.map((c) => c.value));
        }
      };

      stdin.on('data', onData);
    });
  }

  /**
   * Autocomplete with fuzzy search
   */
  async autocomplete<T>(options: PromptAutocompleteOptions<T>): Promise<T> {
    assertInteractive(options.message);
    let query = '';
    let selectedIndex = 0;
    const limit = options.limit || 10;

    const stdin = process.stdin;
    const stdout = process.stdout;

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const getFiltered = (): T[] => {
      if (!query) return options.choices.slice(0, limit);
      const stringChoices = options.choices.map((c) => String(c));
      const matches = fuzzyFilter(query, stringChoices);
      return matches.slice(0, limit).map((m) => options.choices[stringChoices.indexOf(m.value)]!);
    };

    let filtered = getFiltered();

    const render = () => {
      // Clear previous
      stdout.write(`\x1b[${filtered.length + 1}A`);

      // Query line
      stdout.write('\x1b[2K');
      stdout.write(`${this.prefix} ${colors.gray('Search:')} ${query}\n`);

      // Results
      for (let i = 0; i < limit; i++) {
        stdout.write('\x1b[2K');
        if (i < filtered.length) {
          const item = String(filtered[i]);
          const prefix = i === selectedIndex ? colors.cyan('> ') : '  ';
          const label = i === selectedIndex ? colors.cyan(item) : item;
          stdout.write(`${prefix}${label}\n`);
        } else {
          stdout.write('\n');
        }
      }
    };

    // Initial render
    stdout.write(`${this.prefix} ${colors.gray('Search:')} ${query}\n`);
    for (let i = 0; i < limit; i++) {
      if (i < filtered.length) {
        const item = String(filtered[i]);
        const prefix = i === selectedIndex ? colors.cyan('> ') : '  ';
        const label = i === selectedIndex ? colors.cyan(item) : item;
        stdout.write(`${prefix}${label}\n`);
      } else {
        stdout.write('\n');
      }
    }

    return new Promise((resolve, reject) => {
      const onData = (data: string) => {
        if (data === '\x03') {
          stdin.removeListener('data', onData);
          stdin.setRawMode(false);
          stdin.pause();
          reject(new Error('User cancelled'));
          return;
        }

        if (data === '\x1b[A') {
          selectedIndex = Math.max(0, selectedIndex - 1);
          render();
          return;
        }

        if (data === '\x1b[B') {
          selectedIndex = Math.min(filtered.length - 1, selectedIndex + 1);
          render();
          return;
        }

        if (data === '\x7f' || data === '\b') {
          query = graphemes(query).slice(0, -1).join('');
          filtered = getFiltered();
          selectedIndex = 0;
          render();
          return;
        }

        if (data === '\r' || data === '\n') {
          if (filtered.length === 0) return;

          stdin.removeListener('data', onData);
          stdin.setRawMode(false);
          stdin.pause();

          // Clear
          stdout.write(`\x1b[${limit + 1}A`);
          for (let i = 0; i <= limit; i++) {
            stdout.write('\x1b[2K\n');
          }
          stdout.write(`\x1b[${limit + 1}A`);
          stdout.write(colors.green(`  ${String(filtered[selectedIndex])}`) + '\n');

          resolve(filtered[selectedIndex]!);
          return;
        }

        // Regular text: a key, a pasted chunk or composed input
        const text = data.startsWith('\x1b') ? '' : printable(data);
        if (text) {
          query += text;
          filtered = getFiltered();
          selectedIndex = 0;
          render();
        }
      };

      stdin.on('data', onData);
    });
  }

  /**
   * Number input with min/max/step validation
   */
  async number(options: PromptNumberOptions): Promise<number> {
    assertInteractive(options.message);
    const hints: string[] = [];
    if (options.min !== undefined) hints.push(`min: ${options.min}`);
    if (options.max !== undefined) hints.push(`max: ${options.max}`);
    if (options.step !== undefined) hints.push(`step: ${options.step}`);
    const defaultHint = options.default !== undefined ? ` (${options.default})` : '';
    const rangeHint = hints.length > 0 ? colors.gray(` [${hints.join(', ')}]`) : '';

    process.stdout.write(
      `${this.prefix} ${options.message}${rangeHint}${colors.gray(defaultHint)} `
    );

    const value = await readLine({
      default: options.default?.toString(),
      validate: (v) => {
        const num = parseFloat(v);
        if (isNaN(num)) return 'Please enter a valid number';
        if (options.min !== undefined && num < options.min) {
          return `Number must be at least ${options.min}`;
        }
        if (options.max !== undefined && num > options.max) {
          return `Number must be at most ${options.max}`;
        }
        if (options.step !== undefined && (num - (options.min || 0)) % options.step !== 0) {
          return `Number must be a multiple of ${options.step}`;
        }
        return true;
      },
    });

    return parseFloat(value);
  }

  /**
   * Date input with format validation
   */
  async date(options: PromptDateOptions): Promise<Date> {
    assertInteractive(options.message);
    const format = options.format || 'YYYY-MM-DD';
    const formatHint = colors.gray(` (${format})`);

    process.stdout.write(`${this.prefix} ${options.message}${formatHint} `);

    const value = await readLine({
      validate: (v) => {
        const date = new Date(v);
        if (isNaN(date.getTime())) return 'Please enter a valid date';
        if (options.min && date < options.min) {
          return `Date must be after ${options.min.toISOString().split('T')[0]}`;
        }
        if (options.max && date > options.max) {
          return `Date must be before ${options.max.toISOString().split('T')[0]}`;
        }
        return true;
      },
    });

    return new Date(value);
  }

  /**
   * Editor input (opens $EDITOR)
   */
  async editor(options: PromptEditorOptions): Promise<string> {
    const { spawn } = await import('child_process');
    const { writeFileSync, readFileSync, unlinkSync } = await import('fs');
    const { tmpdir } = await import('os');
    // eslint-disable-next-line @typescript-eslint/unbound-method -- path.join does not use `this`
    const { join } = await import('path');

    const editor = process.env.EDITOR || process.env.VISUAL || 'nano';
    const ext = options.extension || '.txt';
    const tmpFile = join(tmpdir(), `prompt-${Date.now()}${ext}`);

    // Write default content
    writeFileSync(tmpFile, options.default || '');

    process.stdout.write(
      `${this.prefix} ${options.message} ${colors.gray(`(opening ${editor}...)`)}\n`
    );

    return new Promise((resolve, reject) => {
      const child = spawn(editor, [tmpFile], {
        stdio: 'inherit',
      });

      child.on('exit', (code) => {
        if (code !== 0) {
          reject(new Error(`Editor exited with code ${code}`));
          return;
        }

        try {
          const content = readFileSync(tmpFile, 'utf8');
          unlinkSync(tmpFile);
          resolve(content);
        } catch (err) {
          reject(err);
        }
      });

      child.on('error', reject);
    });
  }

  /**
   * Multi-step wizard with conditional steps
   */
  async wizard<T>(options: PromptWizardOptions<T>): Promise<T> {
    const answers: Partial<T> = {};

    for (const step of options.steps) {
      // Check condition
      if (step.when && !step.when(answers as T)) {
        continue;
      }

      // Execute prompt
      const promptOptions = step.prompt as WizardPrompt;
      let result: unknown;

      switch (promptOptions.type) {
        case 'input':
          result = await this.input(promptOptions);
          break;
        case 'password':
          result = await this.password(promptOptions);
          break;
        case 'confirm':
          result = await this.confirm(promptOptions);
          break;
        case 'select':
          result = await this.select(promptOptions);
          break;
        case 'multiselect':
          result = await this.multiselect(promptOptions);
          break;
        case 'number':
          result = await this.number(promptOptions);
          break;
        case 'date':
          result = await this.date(promptOptions);
          break;
        case 'editor':
          result = await this.editor(promptOptions);
          break;
        case 'autocomplete':
          result = await this.autocomplete(promptOptions);
          break;
        default:
          result = await this.input(promptOptions);
      }

      (answers as Record<string, unknown>)[step.name] = result;
    }

    return answers as T;
  }
}

/**
 * Prompt plugin
 * Provides interactive prompts
 *
 * @example
 * ```typescript
 * import { cli } from '@oxog/cli';
 * import { promptPlugin } from '@oxog/cli/plugins';
 *
 * const app = cli('myapp')
 *   .use(promptPlugin());
 *
 * app.command('init').action(async ({ prompt }) => {
 *   const name = await prompt.input({ message: 'Project name:' });
 *   const useTs = await prompt.confirm({ message: 'Use TypeScript?' });
 *   const framework = await prompt.select({
 *     message: 'Framework:',
 *     choices: ['React', 'Vue', 'Svelte']
 *   });
 * });
 * ```
 */
export function promptPlugin(options: PromptPluginOptions = {}): CLIPlugin {
  return {
    name: 'prompt',
    version: '1.0.0',

    install(kernel: CLIKernel) {
      kernel.on('command:before', (data: unknown) => {
        const { context } = data as CommandBeforeEvent;
        const promptUtils = new PromptImpl(options);
        context.prompt = promptUtils;
      });
    },
  };
}

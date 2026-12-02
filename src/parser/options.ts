import type { OptionDef } from '../types.js';
import { TokenType, type Token } from './tokenizer.js';
import { toNumber } from './number.js';

/**
 * Parsed option result
 */
export interface ParsedOptions {
  /** Parsed option values */
  values: Record<string, unknown>;
  /** Remaining tokens after parsing */
  remaining: Token[];
  /** Errors encountered */
  errors: string[];
  /** Unknown options found */
  unknown: string[];
}

/**
 * Parse options from tokens
 *
 * @param tokens - Array of tokens
 * @param definitions - Option definitions
 * @param strict - Whether to error on unknown options (default: false)
 * @returns Parsed options
 *
 * @example
 * ```typescript
 * const tokens = [
 *   { type: 'option', value: 'port', index: 0 },
 *   { type: 'value', value: '3000', index: 0 },
 *   { type: 'flag', value: 'v', index: 1 }
 * ];
 *
 * const definitions: OptionDef[] = [
 *   { name: 'port', alias: 'p', type: 'number', description: 'Port number' },
 *   { name: 'verbose', alias: 'v', type: 'boolean', description: 'Verbose output' }
 * ];
 *
 * parseOptions(tokens, definitions);
 * // { values: { port: 3000, verbose: true }, remaining: [], errors: [], unknown: [] }
 * ```
 */
export function parseOptions(
  tokens: Token[],
  definitions: OptionDef[],
  strict = false
): ParsedOptions {
  const values: Record<string, unknown> = {};
  const errors: string[] = [];
  const unknown: string[] = [];

  // Create lookup maps. Later definitions win, so command options override
  // global options that share a name or alias.
  const byName = new Map<string, OptionDef>();
  const byAlias = new Map<string, OptionDef>();

  for (const def of definitions) {
    byName.set(def.name, def);
    if (def.alias) {
      byAlias.set(def.alias, def);
    }
  }

  // Indices of tokens consumed as option values. They must not be reported as
  // positional arguments afterwards.
  const consumed = new Set<number>();

  const isBoolean = (def: OptionDef, name: string): boolean =>
    def.type === 'boolean' || (!def.type && name.length === 1);

  const store = (def: OptionDef, value: unknown): void => {
    if (def.type === 'array') {
      const existing = values[def.name];
      if (Array.isArray(existing)) {
        existing.push(value);
      } else {
        values[def.name] = [value];
      }
      return;
    }
    const existing = values[def.name];
    if (def.type === 'object' && isPlainObject(existing) && isPlainObject(value)) {
      // Repeated `key=value` options merge: `-D a=1 -D b=2` -> { a: '1', b: '2' }.
      // Spread defines own properties, so a `__proto__` key stays a plain key.
      values[def.name] = { ...existing, ...value };
    } else {
      // Repeated scalar options: the last occurrence wins
      values[def.name] = value;
    }
  };

  // Read the value for a value-taking option from the token after `index`
  const takeValue = (index: number, def: OptionDef): string | undefined => {
    const next = tokens[index + 1];
    if (next && (next.type === TokenType.Value || next.type === TokenType.Argument)) {
      consumed.add(index + 1);
      return next.value;
    }
    if (def.default !== undefined) {
      // eslint-disable-next-line @typescript-eslint/no-base-to-string -- a default is a primitive in practice; String() is the documented conversion
      return String(def.default);
    }
    errors.push(`Option --${def.name} requires a value`);
    return undefined;
  };

  const reportUnknown = (name: string, prefix: string): void => {
    if (strict) {
      errors.push(`Unknown option: ${prefix}${name}`);
    }
    unknown.push(name);
  };

  // Apply a fully named option (`--name`, `-n`, or a whole short token)
  const applyOption = (index: number, def: OptionDef, name: string): void => {
    if (isBoolean(def, name)) {
      const next = tokens[index + 1];
      if (next?.type === TokenType.Value) {
        // `--flag=value`
        consumed.add(index + 1);
        const strValue = next.value.toLowerCase();
        values[def.name] = strValue === 'true' || strValue === '1' || strValue === 'yes';
      } else {
        values[def.name] = true;
      }
      // `--no-x` declared explicitly (e.g. `.option('--no-cache')`) also negates `x`
      if (def.name.startsWith('no-') && values[def.name] === true) {
        values[def.name.slice(3)] = false;
      }
      return;
    }

    const value = takeValue(index, def);
    if (value !== undefined) {
      store(def, coerceOptionValue(value, def, errors));
    }
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;

    // Skip non-option tokens and values already consumed by an option
    if ((token.type !== TokenType.Option && token.type !== TokenType.Flag) || consumed.has(i)) {
      continue;
    }

    const name = token.value;

    if (token.type === TokenType.Flag) {
      // Multi-character short token: `-p3000`, `-abc`, or a multi-char alias
      const first = byName.get(name[0]!) ?? byAlias.get(name[0]!);
      if (first && !isBoolean(first, name[0]!)) {
        // `-p3000` / `-p=3000`: attached value
        const attached = name.slice(1).replace(/^=/, '');
        store(first, coerceOptionValue(attached, first, errors));
        continue;
      }

      // A boolean option spelled with a single dash (`-verbose`, multi-char alias)
      const whole = byName.get(name) ?? byAlias.get(name);
      if (whole && isBoolean(whole, name)) {
        applyOption(i, whole, name);
        continue;
      }

      // Flag group `-abc` = `-a -b -c`; a value-taking option inside the group
      // takes the rest of the group (`-vp3000`) or the next token (`-vp 3000`).
      for (let c = 0; c < name.length; c++) {
        const ch = name[c]!;
        const def = byName.get(ch) ?? byAlias.get(ch);
        if (!def) {
          reportUnknown(ch, '-');
          continue;
        }
        if (isBoolean(def, ch)) {
          values[def.name] = true;
          continue;
        }
        const rest = name.slice(c + 1).replace(/^=/, '');
        if (rest) {
          store(def, coerceOptionValue(rest, def, errors));
        } else {
          const value = takeValue(i, def);
          if (value !== undefined) {
            store(def, coerceOptionValue(value, def, errors));
          }
        }
        break;
      }
      continue;
    }

    const def = byName.get(name) ?? byAlias.get(name);
    if (def) {
      applyOption(i, def, name);
      continue;
    }

    // `--no-x` negates a boolean (or negatable) option `x`
    if (name.startsWith('no-')) {
      const base = byName.get(name.slice(3));
      if (base && (base.negatable || base.type === 'boolean')) {
        if (tokens[i + 1]?.type === TokenType.Value) {
          consumed.add(i + 1);
        }
        values[base.name] = false;
        // Backward compatibility: earlier versions reported `'no-x': true`
        values[name] = true;
        continue;
      }
    }

    reportUnknown(name, name.length === 1 ? '-' : '--');
  }

  // Apply defaults for options not provided
  for (const def of definitions) {
    if (def.name.startsWith('no-')) {
      // `.option('--no-cache')` alone means `cache` defaults to true
      // (Commander semantics); `--no-cache` sets it to false.
      const base = def.name.slice(3);
      if (
        !Object.prototype.hasOwnProperty.call(values, base) &&
        !definitions.some((d) => d.name === base)
      ) {
        values[base] = true;
      }
      continue;
    }
    if (!(def.name in values) && def.default !== undefined) {
      values[def.name] = def.default;
    }
  }

  // Remaining tokens: positional arguments that were not consumed as option values
  const remaining = tokens.filter(
    (t, index) => t.type === TokenType.Argument && !consumed.has(index)
  );

  return { values, remaining, errors, unknown };
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Coerce option value to specified type
 *
 * @param value - String value to coerce
 * @param def - Option definition
 * @param errors - Array to collect errors
 * @returns Coerced value
 *
 * @example
 * ```typescript
 * coerceOptionValue('3000', { name: 'port', type: 'number' }, []);
 * // 3000
 * coerceOptionValue('a,b,c', { name: 'items', type: 'array' }, []);
 * // ['a', 'b', 'c']
 * ```
 */
export function coerceOptionValue(value: string, def: OptionDef, errors: string[]): unknown {
  let coerced: unknown;

  // Use custom coercion if provided
  if (def.coerce) {
    try {
      return def.coerce(value);
    } catch {
      errors.push(`Failed to coerce option --${def.name}: "${value}"`);
      return value;
    }
  }

  // Type coercion
  switch (def.type) {
    case 'number': {
      const num = toNumber(value);
      if (Number.isNaN(num)) {
        errors.push(`Option --${def.name} expects a number, got "${value}"`);
        return value;
      }
      coerced = num;
      break;
    }

    case 'boolean':
      coerced = value === 'true' || value === '1' || value === 'yes';
      break;

    case 'array':
      // Arrays are accumulated via multiple flag occurrences (--tag a --tag b)
      // NOT split by comma (which would break "San Francisco, CA")
      // If you need comma-splitting, use a custom coerce function
      coerced = value;
      break;

    case 'object': {
      // Parse key=value format
      const eqIndex = value.indexOf('=');
      if (eqIndex !== -1) {
        const key = value.slice(0, eqIndex);
        const val = value.slice(eqIndex + 1);
        coerced = { [key]: val };
      } else {
        coerced = { [value]: true };
      }
      break;
    }

    default:
      coerced = value;
  }

  // Validate choices
  if (def.choices && def.choices.length > 0) {
    const valuesToCheck = Array.isArray(coerced) ? coerced : [coerced];
    for (const v of valuesToCheck) {
      if (!def.choices.includes(v)) {
        errors.push(`Option --${def.name} must be one of: ${def.choices.join(', ')} (got "${v}")`);
      }
    }
  }

  // Custom validation
  if (def.validate) {
    const result = def.validate(coerced);
    if (result !== true) {
      errors.push(`Option --${def.name}: ${result}`);
    }
  }

  return coerced;
}

/**
 * Parse option flags from string
 *
 * @param flags - Option flags string (e.g., "-p, --port <number>")
 * @returns Parsed flags
 *
 * @example
 * ```typescript
 * parseOptionFlags('-p, --port <number>');
 * // { name: 'port', alias: 'p', type: 'string' }
 * ```
 */
export function parseOptionFlags(flags: string): {
  name: string;
  alias?: string;
  type: 'string' | 'boolean' | 'array' | 'object' | 'number';
} {
  const parts = flags.split(/[,\s]+/).filter(Boolean);

  let name = '';
  let alias: string | undefined;
  let expectsValue = false;

  for (const part of parts) {
    if (part.startsWith('--')) {
      name = part.slice(2);
      // Check for --no-xxx
      if (name.startsWith('no-')) {
        name = name.slice(3);
      }
    } else if (part.startsWith('-')) {
      alias = part.slice(1);
    } else if (part.startsWith('<') || part.startsWith('[')) {
      expectsValue = true;
    }
  }

  // Determine type
  let type: 'string' | 'boolean' | 'array' | 'object' | 'number' = 'string';
  if (!expectsValue) {
    type = 'boolean';
  } else if (flags.includes('<number>')) {
    type = 'number';
  } else if (flags.includes('...')) {
    type = 'array';
  } else if (flags.includes('<key=')) {
    type = 'object';
  }

  return { name, alias, type };
}

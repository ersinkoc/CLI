import type { ArgumentDef } from '../types.js';
import { TokenType, type Token } from './tokenizer.js';
import { toNumber } from './number.js';

/**
 * Parsed argument result
 */
export interface ParsedArguments {
  /** Parsed argument values */
  values: Record<string, unknown>;
  /** Remaining tokens after parsing */
  remaining: Token[];
  /** Errors encountered */
  errors: string[];
}

/**
 * Parse positional arguments from tokens
 *
 * @param tokens - Array of tokens
 * @param definitions - Argument definitions
 * @returns Parsed arguments
 *
 * @example
 * ```typescript
 * const tokens = [
 *   { type: 'argument', value: 'myfile.txt', index: 0 },
 *   { type: 'argument', value: 'output.txt', index: 1 }
 * ];
 *
 * const definitions: ArgumentDef[] = [
 *   { name: 'input', required: true, type: 'string', description: 'Input file' },
 *   { name: 'output', required: false, type: 'string', description: 'Output file' }
 * ];
 *
 * parseArguments(tokens, definitions);
 * // { values: { input: 'myfile.txt', output: 'output.txt' }, remaining: [], errors: [] }
 * ```
 */
export function parseArguments(tokens: Token[], definitions: ArgumentDef[]): ParsedArguments {
  const values: Record<string, unknown> = {};
  const errors: string[] = [];
  const remaining: Token[] = [];

  // Filter only argument tokens
  const argTokens = tokens.filter(
    (t) => t.type === TokenType.Argument || t.type === TokenType.Value
  );

  let tokenIndex = 0;
  let defIndex = 0;

  while (defIndex < definitions.length && tokenIndex < argTokens.length) {
    const def = definitions[defIndex]!;
    const token = argTokens[tokenIndex]!;

    // Check if this is a variadic argument
    if (def.variadic) {
      // Consume all remaining tokens; each value is coerced and validated
      // like a single argument
      const items: unknown[] = [];
      while (tokenIndex < argTokens.length) {
        items.push(parseArgumentValue(argTokens[tokenIndex]!.value, def, errors));
        tokenIndex++;
      }

      values[def.name] = items;
      defIndex++;
      break;
    }

    const value = parseArgumentValue(token.value, def, errors);
    values[def.name] = value;
    tokenIndex++;
    defIndex++;
  }

  // Check for missing required arguments
  for (let i = defIndex; i < definitions.length; i++) {
    const def = definitions[i]!;

    if (def.required) {
      if (def.default !== undefined) {
        values[def.name] = def.default;
      } else {
        errors.push(`Missing required argument: ${def.name}`);
      }
    } else if (def.default !== undefined) {
      values[def.name] = def.default;
    }
  }

  // Remaining tokens are unparsed arguments
  if (tokenIndex < argTokens.length) {
    remaining.push(...argTokens.slice(tokenIndex));
  }

  // Also keep non-argument tokens
  for (const token of tokens) {
    if (token.type !== TokenType.Argument && token.type !== TokenType.Value) {
      remaining.push(token);
    }
  }

  return { values, remaining, errors };
}

/**
 * Coerce and validate one positional value (a single argument, or one item of
 * a variadic argument). Problems are pushed to `errors`; the raw string is kept
 * when coercion fails.
 */
function parseArgumentValue(raw: string, def: ArgumentDef, errors: string[]): unknown {
  let value: unknown = raw;

  // Apply type coercion
  if (def.type === 'number') {
    const num = toNumber(raw);
    if (Number.isNaN(num)) {
      errors.push(`Argument ${def.name} expects a number, got "${raw}"`);
    } else {
      value = num;
    }
  } else if (def.type === 'boolean') {
    value = raw === 'true' || raw === '1';
  } else if (def.coerce) {
    try {
      value = def.coerce(raw);
    } catch {
      errors.push(`Failed to coerce argument ${def.name}: "${raw}"`);
      value = raw;
    }
  }

  // Apply validation
  if (def.validate) {
    const result = def.validate(value);
    if (result !== true) {
      errors.push(`Argument ${def.name}: ${result}`);
    }
  }

  return value;
}

/**
 * Parse argument definition from string
 *
 * @param def - Argument definition string (e.g., "<name>", "[file]", "<files...>")
 * @returns Parsed definition
 *
 * @example
 * ```typescript
 * parseArgumentDef('<name>'); // { name: 'name', required: true, variadic: false }
 * parseArgumentDef('[file]'); // { name: 'file', required: false, variadic: false }
 * parseArgumentDef('<items...>'); // { name: 'items', required: true, variadic: true }
 * parseArgumentDef('[items...]'); // { name: 'items', required: false, variadic: true }
 * ```
 */
export function parseArgumentDef(def: string): Omit<ArgumentDef, 'description'> {
  let trimmed = def.trim();

  // Variadic marker outside the brackets: <files>... / [files]...
  let variadic = false;
  if (trimmed.endsWith('...') && /[>\]]\.\.\.$/.test(trimmed)) {
    variadic = true;
    trimmed = trimmed.slice(0, -3);
  }

  // Strip the surrounding <...> / [...] brackets (a bare name is accepted as-is)
  const bracketed =
    (trimmed.startsWith('<') && trimmed.endsWith('>')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'));
  let name = bracketed ? trimmed.slice(1, -1).trim() : trimmed;

  // Variadic marker inside the brackets: <files...> / [files...]
  if (name.endsWith('...')) {
    variadic = true;
    name = name.slice(0, -3);
  }

  // Check if required
  const required = trimmed.startsWith('<');

  return {
    name,
    required,
    variadic,
  };
}

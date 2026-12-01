import type { ActionContext, CLIPlugin, CLIKernel, Middleware } from '../../../types.js';
import { CLIError } from '../../../errors/cli-error.js';

/**
 * Interface for CLI apps that support middleware plugin integration.
 * @internal
 */
interface MiddlewareCapableCLI {
  _pendingMiddleware?: Middleware[];
  _addGlobalMiddleware?: (mw: Middleware) => void;
  _middlewarePluginActive: boolean;
  /** Set by the CLI when it runs middleware and the action as one chain */
  _composesMiddleware?: boolean;
  _globalMiddleware?: () => Middleware[];
}

/**
 * Middleware plugin
 * Enables global middleware (`app.middleware()`) for every command.
 *
 * Global middleware runs first, in registration order, then the command's own
 * middleware (`.use()`), then the action. `await next()` resolves after the
 * rest of the chain, including the action, has finished. A middleware that
 * throws stops the chain and the action; one that returns without calling
 * `next()` skips the remaining middleware, but the action still runs.
 *
 * @example
 * ```typescript
 * import { cli } from '@oxog/cli';
 * import { middlewarePlugin } from '@oxog/cli/plugins';
 *
 * const app = cli('myapp')
 *   .use(middlewarePlugin());
 *
 * // Add global middleware
 * app.middleware(async (ctx, next) => {
 *   console.log('Before:', ctx.command.name);
 *   await next();
 *   console.log('After:', ctx.command.name);
 * });
 *
 * // Add command-specific middleware
 * app.command('deploy')
 *   .use(authMiddleware)
 *   .action(() => { ... });
 * ```
 */
export function middlewarePlugin(): CLIPlugin {
  // Track global middleware at plugin level
  const globalMiddleware: Middleware[] = [];
  // True when the CLI composes the chain itself (see onInit)
  let composedByCli = false;

  return {
    name: 'middleware',
    version: '1.0.0',

    install(kernel: CLIKernel) {
      // Listen for command:before to execute global and command-specific middleware
      kernel.on('command:before', async (data: unknown) => {
        // The CLI runs global middleware together with the command middleware
        // and the action, so `await next()` resolves after the action.
        if (composedByCli) {
          return;
        }

        const { command, context } = data as {
          command: { middleware?: Middleware[] };
          context: unknown;
        };

        // Combine global and command-specific middleware
        const allMiddleware = [...globalMiddleware, ...(command.middleware || [])];

        if (allMiddleware.length === 0) {
          return;
        }

        // Execute middleware chain
        let index = 0;
        const next = async () => {
          if (index < allMiddleware.length) {
            const mw = allMiddleware[index++]!;
            await mw(context as Parameters<Middleware>[0], next);
          }
        };

        await next();
      });
    },

    onInit(context: unknown) {
      const ctx = context as { app?: MiddlewareCapableCLI };
      // Add use method to CLI and process any pending middleware
      if (ctx.app) {
        const app = ctx.app;

        // Move any pending middleware to global middleware
        if (Array.isArray(app._pendingMiddleware)) {
          globalMiddleware.push(...app._pendingMiddleware);
        }

        // Set up _addGlobalMiddleware for future middleware additions
        app._addGlobalMiddleware = (middleware: Middleware) => {
          globalMiddleware.push(middleware);
        };

        // Set flag to indicate middleware plugin is active
        app._middlewarePluginActive = true;

        // Let the CLI run global middleware as part of its middleware chain
        if (app._composesMiddleware === true) {
          app._globalMiddleware = () => globalMiddleware;
          composedByCli = true;
        }
      }
    },
  };
}

/**
 * Create authentication middleware
 *
 * @param getToken - Function to get auth token from context
 * @returns Authentication middleware
 *
 * @example
 * ```typescript
 * const auth = requireAuth((ctx) => ctx.options.token);
 * app.command('deploy').use(auth);
 * ```
 */
export function requireAuth(
  getToken: (ctx: ActionContext) => string | null | undefined
): Middleware {
  return async (ctx, next) => {
    const token = getToken(ctx);
    if (!token) {
      throw new CLIError('Authentication required', 'AUTH_REQUIRED', 1);
    }
    await next();
  };
}

import type { CLI, CLIPlugin, CLIKernel, CommandBeforeEvent } from '../../types.js';
import { colors } from '../../utils/ansi.js';
import { VersionRequestedExit } from '../../errors/cli-error.js';

/**
 * Version plugin options
 */
export interface VersionPluginOptions {
  /** Custom version string */
  version?: string;
  /** Custom formatter */
  format?: (version: string) => string;
}

/**
 * Create version plugin
 *
 * @param options - Plugin options
 * @returns Version plugin
 *
 * @example
 * ```typescript
 * import { cli } from '@oxog/cli';
 * import { versionPlugin } from '@oxog/cli/plugins';
 *
 * const app = cli('myapp')
 *   .use(versionPlugin());
 * ```
 */
export function versionPlugin(options: VersionPluginOptions = {}): CLIPlugin {
  return {
    name: 'version',
    version: '1.0.0',

    onInit(context: unknown) {
      // Make `--version` a known boolean option so it parses as a flag
      const app = (context as { app?: CLI }).app;
      if (!app) return;
      if (app.options.some((o) => o.name === 'version')) return;
      app.options.push({ name: 'version', type: 'boolean', description: 'Show version number' });
    },

    install(kernel: CLIKernel) {
      // Listen for version event
      kernel.on('version', (...args: unknown[]) => {
        const data = args[0] as { version: string };
        const version = options.version ?? data.version;
        const text = options.format ? options.format(version) : formatVersion(version);
        console.log(text);
      });

      // Listen for command:before to check for --version
      kernel.on('command:before', async (...args: unknown[]) => {
        const { context } = args[0] as CommandBeforeEvent;
        if (context.options?.version === true || context.options?.V === true) {
          // `app.version` is the CLI's getter/setter method; plain objects may carry a string
          // eslint-disable-next-line @typescript-eslint/unbound-method -- called with .call(context.app) below
          const appVersion = context.app.version as unknown;
          const version =
            typeof appVersion === 'function'
              ? (appVersion as () => string).call(context.app)
              : String(appVersion);
          await kernel.emit('version', { version });
          // Throw instead of process.exit to allow library users to handle gracefully
          throw new VersionRequestedExit();
        }
      });
    },
  };
}

/**
 * Default version formatter
 */
function formatVersion(version: string): string {
  return colors.cyan(`${version}`);
}

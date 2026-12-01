import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      // No `include`: vitest 4 then only reports files executed by tests (former `all: false`)
      exclude: [
        'node_modules/',
        'tests/',
        'website/',
        'examples/',
        'mcp-server/',
        '*.config.*',
        'dist/',
        // Exclude barrel files (re-exports only)
        'src/index.ts',
        'src/types.ts',
        'src/plugins/index.ts',
        'src/command/index.ts',
        'src/parser/index.ts',
        'src/utils/index.ts',
        'src/events/index.ts',
        'src/errors/index.ts',
        'src/plugins/core/index.ts',
        'src/plugins/optional/*/index.ts',
      ],
      thresholds: {
        lines: 95,
        functions: 95,
        branches: 95,
        statements: 95,
      },
    },
  },
});

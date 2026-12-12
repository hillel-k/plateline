import { defineConfig } from 'vitest/config';
// exploratory reports (print tables); run with `npm run sim`
export default defineConfig({ test: { include: ['sim/**/*.report.test.ts'], testTimeout: 120000 } });

import { defineConfig } from 'tsup';

// Type declarations come from `tsc` (tsconfig.build.json) because tsup's own dts step injects
// `baseUrl`, which TypeScript 6 rejects. `onSuccess` runs after every build, including each
// rebuild in watch mode, so the .d.ts files never go missing. `clean` stays off so watch mode
// does not delete them first.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: false,
  clean: false,
  sourcemap: true,
  onSuccess: 'tsc -p tsconfig.build.json',
});

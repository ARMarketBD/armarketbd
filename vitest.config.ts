import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default defineConfig((env) =>
  mergeConfig(typeof viteConfig === 'function' ? viteConfig(env) : viteConfig, {
    test: { setupFiles: ['./tests/setupDom.ts'], globalSetup: ['./tests/globalSetup.ts'] },
  })
);

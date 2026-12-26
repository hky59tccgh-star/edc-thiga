import { bindings, defineConfig, exports } from 'cf/config';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'edc-thiga-api',
    entrypoint,
    compatibilityDate: '2026-04-01',
    compatibilityFlags: ['nodejs_compat'],
    observability: {
      enabled: true,
      logs: {
        enabled: true,
        headSamplingRate: 1,
      },
      traces: {
        enabled: true,
        headSamplingRate: 0.25,
      },
    },
    env: {
      WORKSPACE_DO: bindings.durableObject({
        exportName: 'PulsePOWorkspaceDO',
        worker: 'edc-thiga-api',
      }),
    },
    exports: {
      PulsePOWorkspaceDO: exports.durableObject({
        storage: 'sqlite',
      }),
    },
  },
});

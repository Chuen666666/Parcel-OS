import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./server/worker.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "parcel-os",
    entrypoint,
    compatibilityDate: "2027-01-01",
    env: { ASSETS: bindings.assets() },
    assets: { runWorkerFirst: ["/api/*"] },
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { invocationLogs: false },
      traces: { enabled: true },
    },
    triggers: [triggers.scheduled({ schedule: "*/15 * * * *" })],
    workersDev: false,
  },
});

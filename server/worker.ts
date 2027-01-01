import { handleApi } from "./api";
import { syncDueAccounts } from "./gmail";
import type { Environment } from "./platform";

interface WorkerEnvironment extends Environment {
  ASSETS: Fetcher;
}

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname.startsWith("/api/"))
      return handleApi(request, env);
    return env.ASSETS.fetch(request);
  },
  scheduled(_event, env, context) {
    context.waitUntil(syncDueAccounts(env));
  },
} satisfies ExportedHandler<WorkerEnvironment>;

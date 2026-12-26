import { defineResourceProvider, type ProviderComponentApi } from "jive-abstract-resource-provider";
import { logResourceType } from "./logs";
import { metricResourceType } from "./metrics";
import { monitorResourceType } from "./monitors";

/** Resource provider definition for observability platforms (metrics, monitors, and logs). */
export const observability = defineResourceProvider({
  kind: "observability",
  resourceTypes: {
    metric: metricResourceType,
    monitor: monitorResourceType,
    log: logResourceType,
  },
});

/** The Convex component API every observability connector implements and is validated against. */
export type ObservabilityComponentApi<Name extends string | undefined = string | undefined> =
  ProviderComponentApi<typeof observability, Name>;

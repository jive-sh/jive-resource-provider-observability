import { defineResourceProvider, type ComponentName, type ProviderComponentApi } from "jive-abstract-resource-provider";
import { dashboardResourceType } from "./dashboards";
import { logResourceType } from "./logs";
import { metricResourceType } from "./metrics";
import { monitorResourceType } from "./monitors";
import { traceResourceType } from "./traces";

/** Resource provider definition for observability platforms (metrics, monitors, logs, dashboards, and traces). */
export const observability = defineResourceProvider({
  kind: "observability",
  resourceTypes: {
    metric: metricResourceType,
    monitor: monitorResourceType,
    log: logResourceType,
    dashboard: dashboardResourceType,
    trace: traceResourceType,
  },
});

/** The Convex component API every observability connector implements and is validated against. */
export type ObservabilityComponentApi<Name extends ComponentName = ComponentName> = ProviderComponentApi<typeof observability, Name>;

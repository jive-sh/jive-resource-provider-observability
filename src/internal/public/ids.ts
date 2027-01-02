import { segmentedId } from "jive-abstract-resource-provider";

const NAMESPACE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,62}$/;
const METRIC_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9._-]{0,199}$/;
const MONITOR_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const LOG_STREAM_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const DASHBOARD_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const TRACE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** Namespace scope shared across observability resources, e.g. `prod` or `team-core`. */
export const namespaceId = segmentedId({
  parts: [{ name: "namespace", allowed: NAMESPACE_PATTERN }],
  ignoresCase: false,
  reach: "namespace",
});

/** Metric identifier scoped to a namespace, e.g. `prod/http.server.request_duration`. */
export const metricId = segmentedId({
  parts: [
    { name: "namespace", allowed: NAMESPACE_PATTERN },
    { name: "name", allowed: METRIC_NAME_PATTERN },
  ],
  ignoresCase: false,
  reach: "namespace",
});

/** Monitor identifier scoped to a namespace, e.g. `prod/high-error-rate`. */
export const monitorId = segmentedId({
  parts: [
    { name: "namespace", allowed: NAMESPACE_PATTERN },
    { name: "monitor", allowed: MONITOR_NAME_PATTERN },
  ],
  ignoresCase: false,
  reach: "namespace",
});

/** Log stream identifier scoped to a namespace, e.g. `prod/api-gateway`. */
export const logStreamId = segmentedId({
  parts: [
    { name: "namespace", allowed: NAMESPACE_PATTERN },
    { name: "stream", allowed: LOG_STREAM_NAME_PATTERN },
  ],
  ignoresCase: false,
  reach: "namespace",
});

/** Dashboard identifier scoped to a namespace, e.g. `prod/dash_01HZX`. */
export const dashboardId = segmentedId({
  parts: [
    { name: "namespace", allowed: NAMESPACE_PATTERN },
    { name: "dashboard", allowed: DASHBOARD_NAME_PATTERN },
  ],
  ignoresCase: false,
  reach: "namespace",
});

/** Trace identifier scoped to a namespace, e.g. `prod/4bf92f3577b34da6a3ce929d0e0e4736`. */
export const traceId = segmentedId({
  parts: [
    { name: "namespace", allowed: NAMESPACE_PATTERN },
    { name: "trace", allowed: TRACE_NAME_PATTERN },
  ],
  ignoresCase: false,
  reach: "namespace",
});

import { v, type Infer } from "convex/values";
import { defineResourceType, OPERATION_DEFAULTS } from "jive-abstract-resource-provider";
import { monitorId, namespaceId } from "./ids";
import { logSeverity } from "./logs";
import { metricAggregation } from "./metrics";

export const metricMonitorQuery = v.object({
  kind: v.literal("metric"),
  metric: v.string(),
  aggregation: metricAggregation,
  filter: v.optional(v.record(v.string(), v.string())),
});
export type MetricMonitorQuery = Infer<typeof metricMonitorQuery>;

export const logMonitorQuery = v.object({
  kind: v.literal("log"),
  search: v.string(),
  severity: v.optional(logSeverity),
  filter: v.optional(v.record(v.string(), v.string())),
});
export type LogMonitorQuery = Infer<typeof logMonitorQuery>;

/** Provider-native query expression such as PromQL or ClickHouse SQL. */
export const rawMonitorQuery = v.object({
  kind: v.literal("raw"),
  expression: v.string(),
});
export type RawMonitorQuery = Infer<typeof rawMonitorQuery>;

export const monitorQuery = v.union(metricMonitorQuery, logMonitorQuery, rawMonitorQuery);
export type MonitorQuery = Infer<typeof monitorQuery>;

export const monitorOperator = v.union(v.literal("gt"), v.literal("gte"), v.literal("lt"), v.literal("lte"));
export type MonitorOperator = Infer<typeof monitorOperator>;

export const monitorSeverity = v.union(v.literal("warning"), v.literal("critical"));
export type MonitorSeverity = Infer<typeof monitorSeverity>;

export const monitorState = v.union(v.literal("ok"), v.literal("warn"), v.literal("alert"), v.literal("noData"));
export type MonitorState = Infer<typeof monitorState>;

export const monitorSpec = v.object({
  namespace: v.string(),
  name: v.string(),
  query: monitorQuery,
  message: v.string(),
  threshold: v.number(),
  operator: monitorOperator,
  windowSeconds: v.number(),
  severity: v.optional(monitorSeverity),
  enabled: v.optional(v.boolean()),
});
export type MonitorSpec = Infer<typeof monitorSpec>;

export const monitorResource = v.object({
  id: v.string(),
  immutableId: v.string(),
  ...monitorSpec.fields,
  severity: monitorSeverity,
  enabled: v.boolean(),
  state: monitorState,
  mutedUntil: v.union(v.number(), v.null()),
  url: v.union(v.string(), v.null()),
});
export type MonitorResource = Infer<typeof monitorResource>;

export const monitorChanges = v.object({
  name: v.optional(v.string()),
  query: v.optional(monitorQuery),
  message: v.optional(v.string()),
  threshold: v.optional(v.number()),
  operator: v.optional(monitorOperator),
  windowSeconds: v.optional(v.number()),
  severity: v.optional(monitorSeverity),
  enabled: v.optional(v.boolean()),
});
export type MonitorChanges = Infer<typeof monitorChanges>;

export const monitorResourceType = defineResourceType({
  module: "monitors",
  label: "Monitors",
  description: "Alert rules, monitors, and silence windows scoped by namespace",
  spec: monitorSpec,
  resource: monitorResource,
  changes: monitorChanges,
  parent: v.object({ namespace: v.string() }),
  id: monitorId,
  createdIn: {
    id: namespaceId,
    readId: ({ namespace }) => namespaceId.fromParts({ namespace }),
    write: (spec, { parts }) => ({ ...spec, namespace: parts.namespace }),
  },
  listedIn: {
    id: namespaceId,
    readId: ({ namespace }) => namespaceId.fromParts({ namespace }),
    write: (parent, { parts }) => ({ ...parent, namespace: parts.namespace }),
  },
  idAfterChanges: () => "unchanged",
  permissions: ["read", "write"],
  permissionCapabilities: {
    read: ["Read monitor configurations and list monitors in a namespace", "Check monitor alert status, trigger times, and silence windows"],
    write: ["Create and update alert monitors in a namespace", "Mute and unmute monitors to manage silence windows", "Delete monitors"],
  },
  requires: {
    create: "write",
    get: "read",
    list: "read",
    update: "write",
    remove: "write",
  },
  operations: {
    status: {
      ...OPERATION_DEFAULTS,
      requires: "read",
      args: {},
      returns: v.object({
        status: v.literal("found"),
        state: monitorState,
        enabled: v.boolean(),
        lastTriggeredAt: v.union(v.number(), v.null()),
        mutedUntil: v.union(v.number(), v.null()),
      }),
    },
    mute: {
      ...OPERATION_DEFAULTS,
      requires: "write",
      args: {
        until: v.number(),
        reason: v.string(),
      },
      returns: v.object({
        status: v.literal("muted"),
        silenceId: v.string(),
        mutedUntil: v.number(),
      }),
    },
    unmute: {
      ...OPERATION_DEFAULTS,
      requires: "write",
      args: {
        silenceId: v.optional(v.string()),
      },
      returns: v.object({
        status: v.literal("unmuted"),
      }),
    },
  },
});

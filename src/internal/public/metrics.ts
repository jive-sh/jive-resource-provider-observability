import { v, type Infer } from "convex/values";
import { Option } from "effect";
import { defineResourceType, OPERATION_DEFAULTS } from "jive-abstract-resource-provider";
import { metricId, namespaceId } from "./ids";

export const metricKind = v.union(v.literal("gauge"), v.literal("counter"), v.literal("histogram"));
export type MetricKind = Infer<typeof metricKind>;

export const metricAggregation = v.union(
  v.literal("avg"),
  v.literal("sum"),
  v.literal("min"),
  v.literal("max"),
  v.literal("count"),
  v.literal("p95"),
  v.literal("p99"),
);
export type MetricAggregation = Infer<typeof metricAggregation>;

export const metricSample = v.object({
  timestamp: v.number(),
  value: v.number(),
  kind: metricKind,
  attributes: v.optional(v.record(v.string(), v.string())),
});
export type MetricSample = Infer<typeof metricSample>;

export const metricBatchItem = v.object({
  name: v.string(),
  unit: v.optional(v.string()),
  samples: v.array(metricSample),
});
export type MetricBatchItem = Infer<typeof metricBatchItem>;

export const metricPoint = v.object({
  timestamp: v.number(),
  value: v.number(),
});
export type MetricPoint = Infer<typeof metricPoint>;

export const metricSeries = v.object({
  attributes: v.record(v.string(), v.string()),
  points: v.array(metricPoint),
});
export type MetricSeries = Infer<typeof metricSeries>;

export const metricResource = v.object({
  id: v.string(),
  namespace: v.string(),
  name: v.string(),
  kind: metricKind,
  unit: v.union(v.string(), v.null()),
});
export type MetricResource = Infer<typeof metricResource>;

export const metricResourceType = defineResourceType({
  module: "metrics",
  label: "Metrics",
  description: "Time-series metrics and telemetry samples grouped by namespace",
  spec: v.object({}),
  resource: metricResource,
  changes: v.object({}),
  parent: v.object({ namespace: v.string() }),
  id: metricId,
  // Metrics are created implicitly on ingest: `create` is refused at the gate while `ingestBatch` authorizes at `namespaceId`.
  createdIn: {
    id: namespaceId,
    readId: () => Option.none(),
    write: (spec) => spec,
  },
  listedIn: {
    id: namespaceId,
    readId: ({ namespace }) => namespaceId.fromParts({ namespace }),
    write: (parent, { parts }) => ({ ...parent, namespace: parts.namespace }),
  },
  idAfterChanges: () => "unchanged",
  permissions: ["read", "ingest"],
  permissionCapabilities: {
    read: ["Read metric details and list metrics in a namespace", "Query aggregated time-series metric data"],
    ingest: ["Ingest samples into a metric", "Ingest batches of metrics into a namespace", "Update and remove metrics"],
  },
  requires: {
    create: "ingest",
    get: "read",
    list: "read",
    update: "ingest",
    remove: "ingest",
  },
  operations: {
    ingest: {
      ...OPERATION_DEFAULTS,
      requires: "ingest",
      args: {
        samples: v.array(metricSample),
      },
      returns: v.object({
        status: v.literal("accepted"),
        count: v.number(),
      }),
    },
    ingestBatch: {
      ...OPERATION_DEFAULTS,
      authorizeOn: "createdIn",
      requires: "ingest",
      args: {
        metrics: v.array(metricBatchItem),
      },
      returns: v.object({
        status: v.literal("accepted"),
        count: v.number(),
      }),
    },
    query: {
      ...OPERATION_DEFAULTS,
      requires: "read",
      args: {
        from: v.number(),
        to: v.number(),
        aggregation: metricAggregation,
        stepSeconds: v.optional(v.number()),
        filter: v.optional(v.record(v.string(), v.string())),
        groupBy: v.optional(v.array(v.string())),
      },
      returns: v.object({
        status: v.literal("queried"),
        series: v.array(metricSeries),
      }),
    },
  },
});

import { v, type Infer } from "convex/values";
import { Option } from "effect";
import { defineResourceType, OPERATION_DEFAULTS } from "jive-abstract-resource-provider";
import { namespaceId, traceId } from "./ids";

const OTLP_TRACE_ID_PATTERN = /^[0-9a-f]{32}$/;
const OTLP_SPAN_ID_PATTERN = /^[0-9a-f]{16}$/;
const ALL_ZEROS_PATTERN = /^0+$/;

/** Checks whether a string is a valid non-zero 32-character lowercase hex OTLP / W3C trace ID. */
export const isOtlpTraceId = (value: string): boolean => OTLP_TRACE_ID_PATTERN.test(value) && !ALL_ZEROS_PATTERN.test(value);

/** Checks whether a string is a valid non-zero 16-character lowercase hex OTLP / W3C span ID. */
export const isOtlpSpanId = (value: string): boolean => OTLP_SPAN_ID_PATTERN.test(value) && !ALL_ZEROS_PATTERN.test(value);

export const spanKind = v.union(v.literal("internal"), v.literal("server"), v.literal("client"), v.literal("producer"), v.literal("consumer"));
export type SpanKind = Infer<typeof spanKind>;

export const spanStatusCode = v.union(v.literal("unset"), v.literal("ok"), v.literal("error"));
export type SpanStatusCode = Infer<typeof spanStatusCode>;

export const spanStatus = v.object({
  code: spanStatusCode,
  message: v.optional(v.string()),
});
export type SpanStatus = Infer<typeof spanStatus>;

export const spanEvent = v.object({
  name: v.string(),
  timestamp: v.number(),
  attributes: v.optional(v.record(v.string(), v.string())),
});
export type SpanEvent = Infer<typeof spanEvent>;

export const traceSpanIngest = v.object({
  traceId: v.string(),
  spanId: v.string(),
  parentSpanId: v.optional(v.string()),
  name: v.string(),
  kind: spanKind,
  startTime: v.number(),
  endTime: v.number(),
  status: v.optional(spanStatus),
  serviceName: v.optional(v.string()),
  attributes: v.optional(v.record(v.string(), v.string())),
  events: v.optional(v.array(spanEvent)),
});
export type TraceSpanIngest = Infer<typeof traceSpanIngest>;

export const traceSpan = v.object({
  traceId: v.string(),
  spanId: v.string(),
  parentSpanId: v.union(v.string(), v.null()),
  name: v.string(),
  kind: spanKind,
  startTime: v.number(),
  endTime: v.number(),
  status: spanStatus,
  serviceName: v.union(v.string(), v.null()),
  attributes: v.record(v.string(), v.string()),
  events: v.array(spanEvent),
});
export type TraceSpan = Infer<typeof traceSpan>;

export const traceResource = v.object({
  id: v.string(),
  namespace: v.string(),
  trace: v.string(),
  rootSpanName: v.union(v.string(), v.null()),
  serviceName: v.union(v.string(), v.null()),
  startTime: v.number(),
  endTime: v.number(),
  spanCount: v.number(),
  status: spanStatusCode,
});
export type TraceResource = Infer<typeof traceResource>;

export const traceResourceType = defineResourceType({
  module: "traces",
  label: "Traces",
  description: "Distributed traces and OpenTelemetry spans grouped by namespace",
  spec: v.object({}),
  resource: traceResource,
  changes: v.object({}),
  parent: v.object({ namespace: v.string() }),
  id: traceId,
  // Traces are created implicitly on ingest: `create` is refused at the gate while `ingestBatch` and `query` authorize at `namespaceId`.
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
    read: ["Read trace summaries and list traces in a namespace", "Search and query distributed trace spans in a namespace"],
    ingest: ["Ingest batches of trace spans into a namespace", "Update and remove traces where the connector supports those actions"],
  },
  requires: {
    create: "ingest",
    get: "read",
    list: "read",
    update: "ingest",
    remove: "ingest",
  },
  operations: {
    ingestBatch: {
      ...OPERATION_DEFAULTS,
      authorizeOn: "createdIn",
      requires: "ingest",
      args: {
        spans: v.array(traceSpanIngest),
      },
      returns: v.object({
        status: v.literal("accepted"),
        count: v.number(),
      }),
    },
    query: {
      ...OPERATION_DEFAULTS,
      authorizeOn: "createdIn",
      requires: "read",
      args: {
        from: v.number(),
        to: v.number(),
        traceId: v.optional(v.string()),
        serviceName: v.optional(v.string()),
        name: v.optional(v.string()),
        statusCode: v.optional(spanStatusCode),
        hasError: v.optional(v.boolean()),
        minDurationMs: v.optional(v.number()),
        maxDurationMs: v.optional(v.number()),
        limit: v.optional(v.number()),
        cursor: v.optional(v.string()),
      },
      returns: v.object({
        status: v.literal("listed"),
        spans: v.array(traceSpan),
        cursor: v.union(v.string(), v.null()),
      }),
    },
  },
});

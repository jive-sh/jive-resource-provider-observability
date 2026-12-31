import { v, type Infer } from "convex/values";
import { Option } from "effect";
import { defineResourceType, OPERATION_DEFAULTS } from "jive-abstract-resource-provider";
import { logStreamId, namespaceId } from "./ids";

export const logSeverity = v.union(v.literal("debug"), v.literal("info"), v.literal("warn"), v.literal("error"), v.literal("fatal"));
export type LogSeverity = Infer<typeof logSeverity>;

export const logIngestEntry = v.object({
  timestamp: v.number(),
  severity: logSeverity,
  body: v.string(),
  attributes: v.optional(v.record(v.string(), v.string())),
});
export type LogIngestEntry = Infer<typeof logIngestEntry>;

export const logEntry = v.object({
  timestamp: v.number(),
  severity: logSeverity,
  body: v.string(),
  attributes: v.record(v.string(), v.string()),
});
export type LogEntry = Infer<typeof logEntry>;

export const logStreamResource = v.object({
  id: v.string(),
  namespace: v.string(),
  stream: v.string(),
});
export type LogStreamResource = Infer<typeof logStreamResource>;

export const logResourceType = defineResourceType({
  module: "logs",
  label: "Logs",
  description: "Structured log streams and log entries grouped by namespace",
  spec: v.object({}),
  resource: logStreamResource,
  changes: v.object({}),
  parent: v.object({ namespace: v.string() }),
  id: logStreamId,
  // Log streams are created implicitly on ingest, so `create` is refused at the gate.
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
    read: ["Read log stream details and list log streams in a namespace", "Search and query structured log entries"],
    ingest: ["Ingest structured log entries into a log stream", "Update and remove log streams"],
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
        entries: v.array(logIngestEntry),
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
        search: v.optional(v.string()),
        severity: v.optional(logSeverity),
        limit: v.optional(v.number()),
        cursor: v.optional(v.string()),
      },
      returns: v.object({
        status: v.literal("listed"),
        entries: v.array(logEntry),
        cursor: v.union(v.string(), v.null()),
      }),
    },
  },
});

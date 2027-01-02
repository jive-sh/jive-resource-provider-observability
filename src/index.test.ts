import { describe, expect, expectTypeOf, test } from "bun:test";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import type { Infer } from "convex/values";
import { Option, Result, Schema } from "effect";
import {
  extractResourceProviderManifest,
  isSafeId,
  ResourceProviderManifestSchema,
  validateResourceProvider,
  type OperationDefinition,
} from "jive-abstract-resource-provider";
import * as providerModule from "./index";
import {
  dashboardId,
  dashboardPromqlQuery,
  dashboardResource,
  dashboardSpec,
  isOtlpSpanId,
  isOtlpTraceId,
  logIngestEntry,
  logStreamId,
  metricId,
  monitorId,
  monitorResource,
  monitorSpec,
  namespaceId,
  observability,
  spanEvent,
  traceId,
  traceResource,
  traceSpan,
  traceSpanIngest,
  type DashboardChanges,
  type DashboardPanelType,
  type DashboardPromqlQuery,
  type DashboardResource,
  type DashboardSpec,
  type DashboardTimeRange,
  type DashboardVariable,
  type DashboardWidget,
  type DashboardWidgetQuery,
  type LogEntry,
  type LogIngestEntry,
  type LogSeverity,
  type LogStreamResource,
  type MetricAggregation,
  type MetricBatchItem,
  type MetricKind,
  type MetricPoint,
  type MetricResource,
  type MetricSample,
  type MetricSeries,
  type MonitorChanges,
  type MonitorOperator,
  type MonitorQuery,
  type MonitorResource,
  type MonitorSeverity,
  type MonitorSpec,
  type MonitorState,
  type ObservabilityComponentApi,
  type SpanEvent,
  type SpanKind,
  type SpanStatus,
  type SpanStatusCode,
  type TraceResource,
  type TraceSpan,
  type TraceSpanIngest,
} from "./index";

/** What a listing under a parent is decided on. */
const placeListed = <Place extends object>(listed: Place | "everything"): Place =>
  listed === "everything" ? expect.unreachable("the type is listed under a parent") : listed;

const prod = { id: "prod", reach: "prod", parts: { namespace: "prod" } };

const UNSAFE_SINGLE_SEGMENTS = [
  { label: "empty string", value: "" },
  { label: "single dot", value: "." },
  { label: "double dot", value: ".." },
  { label: "wildcard star", value: "*" },
  { label: "embedded star", value: "a*b" },
  { label: "backslash", value: "a\\b" },
  { label: "question mark", value: "a?b" },
  { label: "hash", value: "a#b" },
  { label: "percent encoding", value: "a%20b" },
  { label: "space", value: "a b" },
  { label: "newline", value: "a\nb" },
  { label: "tab", value: "a\tb" },
  { label: "null byte", value: "a\x00b" },
  { label: "non-ASCII", value: "héllo" },
  { label: "embedded slash", value: "a/b" },
] as const;

describe("namespaceId", () => {
  test.each([
    { label: "single lowercase letter", raw: "a" },
    { label: "single digit", raw: "0" },
    { label: "hyphens and underscores", raw: "prod_us-east-1" },
    { label: "maximum length (63 chars)", raw: `a${"b".repeat(62)}` },
  ])("parses and round-trips $label", ({ raw }) => {
    const parsed = { id: raw, reach: raw, parts: { namespace: raw } };
    expect(namespaceId.parseId(raw)).toEqual(Option.some(parsed));
    expect(namespaceId.fromParts(parsed.parts)).toEqual(Option.some(parsed));
    expect(isSafeId(parsed)).toBe(true);
  });

  test.each([
    { label: "uppercase letters", raw: "Prod" },
    { label: "leading hyphen", raw: "-prod" },
    { label: "leading underscore", raw: "_prod" },
    { label: "dot in namespace", raw: "prod.us" },
    { label: "exceeds max length (64 chars)", raw: `a${"b".repeat(63)}` },
    { label: "two segments", raw: "prod/sub" },
    ...UNSAFE_SINGLE_SEGMENTS.map(({ label, value }) => ({ label: `unsafe: ${label}`, raw: value })),
  ])("rejects $label", ({ raw }) => {
    expect(namespaceId.parseId(raw)).toEqual(Option.none());
    expect(namespaceId.fromParts({ namespace: raw })).toEqual(Option.none());
  });
});

describe("metricId", () => {
  test.each([
    { label: "dotted metric name", raw: "prod/http.server.request_duration", namespace: "prod", name: "http.server.request_duration" },
    { label: "case preserved in metric name", raw: "staging/HttpServer.LatencyMs", namespace: "staging", name: "HttpServer.LatencyMs" },
    { label: "single-letter name", raw: "dev/x", namespace: "dev", name: "x" },
    { label: "maximum length name (200 chars)", raw: `prod/A${"b".repeat(199)}`, namespace: "prod", name: `A${"b".repeat(199)}` },
  ])("parses, preserves case, and round-trips $label", ({ raw, namespace, name }) => {
    const parsed = { id: raw, reach: namespace, parts: { namespace, name } };
    expect(metricId.parseId(raw)).toEqual(Option.some(parsed));
    expect(metricId.fromParts(parsed.parts)).toEqual(Option.some(parsed));
    expect(isSafeId(parsed)).toBe(true);
  });

  test("treats metric names differing in case as distinct IDs", () => {
    const idAndReach = (text: string) => Option.map(metricId.parseId(text), ({ id, reach }) => ({ id, reach }));
    expect(idAndReach("prod/http.latency")).toEqual(Option.some({ id: "prod/http.latency", reach: "prod" }));
    expect(idAndReach("prod/Http.Latency")).toEqual(Option.some({ id: "prod/Http.Latency", reach: "prod" }));
  });

  test.each([
    { label: "uppercase namespace", raw: "Prod/http.latency" },
    { label: "leading digit in metric name", raw: "prod/1http.latency" },
    { label: "leading dot in metric name", raw: "prod/.hidden" },
    { label: "leading hyphen in metric name", raw: "prod/-metric" },
    { label: "leading underscore in metric name", raw: "prod/_metric" },
    { label: "exceeds max length (201 chars)", raw: `prod/A${"b".repeat(200)}` },
    { label: "single segment only", raw: "prod" },
    { label: "three segments", raw: "prod/a/b" },
    { label: "empty leading segment", raw: "/http.latency" },
    { label: "empty trailing segment", raw: "prod/" },
    { label: "double slash", raw: "prod//http.latency" },
    ...UNSAFE_SINGLE_SEGMENTS.map(({ label, value }) => ({ label: `unsafe name: ${label}`, raw: `prod/${value}` })),
  ])("rejects $label", ({ raw }) => {
    expect(metricId.parseId(raw)).toEqual(Option.none());
  });

  test.each(UNSAFE_SINGLE_SEGMENTS)("ofParts rejects unsafe segment $label", ({ value }) => {
    expect(metricId.fromParts({ namespace: value, name: "validMetric" })).toEqual(Option.none());
    expect(metricId.fromParts({ namespace: "prod", name: value })).toEqual(Option.none());
  });
});

describe("monitorId", () => {
  test.each([
    { label: "slug monitor", raw: "prod/high-error-rate", namespace: "prod", monitor: "high-error-rate" },
    { label: "numeric leading monitor", raw: "prod/5xx.checkout_alert", namespace: "prod", monitor: "5xx.checkout_alert" },
    { label: "case preserved in monitor", raw: "prod/AlertRule_42", namespace: "prod", monitor: "AlertRule_42" },
    { label: "maximum length monitor (128 chars)", raw: `prod/m${"9".repeat(127)}`, namespace: "prod", monitor: `m${"9".repeat(127)}` },
  ])("parses and round-trips $label", ({ raw, namespace, monitor }) => {
    const parsed = { id: raw, reach: namespace, parts: { namespace, monitor } };
    expect(monitorId.parseId(raw)).toEqual(Option.some(parsed));
    expect(monitorId.fromParts(parsed.parts)).toEqual(Option.some(parsed));
    expect(isSafeId(parsed)).toBe(true);
  });

  test.each([
    { label: "uppercase namespace", raw: "PROD/alert-1" },
    { label: "leading dot", raw: "prod/.alert" },
    { label: "leading hyphen", raw: "prod/-alert" },
    { label: "exceeds max length (129 chars)", raw: `prod/m${"9".repeat(128)}` },
    { label: "missing monitor segment", raw: "prod" },
    { label: "extra segment", raw: "prod/a/b" },
    ...UNSAFE_SINGLE_SEGMENTS.map(({ label, value }) => ({ label: `unsafe monitor: ${label}`, raw: `prod/${value}` })),
  ])("rejects $label", ({ raw }) => {
    expect(monitorId.parseId(raw)).toEqual(Option.none());
  });
});

describe("logStreamId", () => {
  test.each([
    { label: "service stream", raw: "prod/api-gateway", namespace: "prod", stream: "api-gateway" },
    { label: "numeric leading stream", raw: "prod/01.worker_logs", namespace: "prod", stream: "01.worker_logs" },
    { label: "case preserved in stream", raw: "prod/AuthService.Audit", namespace: "prod", stream: "AuthService.Audit" },
    { label: "maximum length stream (128 chars)", raw: `prod/s${"a".repeat(127)}`, namespace: "prod", stream: `s${"a".repeat(127)}` },
  ])("parses and round-trips $label", ({ raw, namespace, stream }) => {
    const parsed = { id: raw, reach: namespace, parts: { namespace, stream } };
    expect(logStreamId.parseId(raw)).toEqual(Option.some(parsed));
    expect(logStreamId.fromParts(parsed.parts)).toEqual(Option.some(parsed));
    expect(isSafeId(parsed)).toBe(true);
  });

  test.each([
    { label: "uppercase namespace", raw: "Prod/api" },
    { label: "leading underscore", raw: "prod/_api" },
    { label: "leading dot", raw: "prod/.api" },
    { label: "exceeds max length (129 chars)", raw: `prod/s${"a".repeat(128)}` },
    { label: "single segment", raw: "prod" },
    { label: "three segments", raw: "prod/api/v2" },
    ...UNSAFE_SINGLE_SEGMENTS.map(({ label, value }) => ({ label: `unsafe stream: ${label}`, raw: `prod/${value}` })),
  ])("rejects $label", ({ raw }) => {
    expect(logStreamId.parseId(raw)).toEqual(Option.none());
  });
});

describe("dashboardId", () => {
  test.each([
    { label: "Maple public dashboard id", raw: "jive-sh/dash_01HZX42", namespace: "jive-sh", dashboard: "dash_01HZX42" },
    { label: "dotted slug", raw: "prod/convex.overview-1", namespace: "prod", dashboard: "convex.overview-1" },
    { label: "maximum length dashboard (128 chars)", raw: `prod/d${"a".repeat(127)}`, namespace: "prod", dashboard: `d${"a".repeat(127)}` },
  ])("parses and round-trips $label", ({ raw, namespace, dashboard }) => {
    const parsed = { id: raw, reach: namespace, parts: { namespace, dashboard } };
    expect(dashboardId.parseId(raw)).toEqual(Option.some(parsed));
    expect(dashboardId.fromParts(parsed.parts)).toEqual(Option.some(parsed));
    expect(isSafeId(parsed)).toBe(true);
  });

  test.each([
    { label: "uppercase namespace", raw: "Prod/dash_1" },
    { label: "leading underscore", raw: "prod/_dash" },
    { label: "leading dot", raw: "prod/.dash" },
    { label: "exceeds max length (129 chars)", raw: `prod/d${"a".repeat(128)}` },
    { label: "single segment", raw: "prod" },
    { label: "three segments", raw: "prod/dash/extra" },
    ...UNSAFE_SINGLE_SEGMENTS.map(({ label, value }) => ({ label: `unsafe dashboard: ${label}`, raw: `prod/${value}` })),
  ])("rejects $label", ({ raw }) => {
    expect(dashboardId.parseId(raw)).toEqual(Option.none());
  });
});

describe("traceId", () => {
  test.each([
    {
      label: "OTLP 32-hex trace id",
      raw: "prod/4bf92f3577b34da6a3ce929d0e0e4736",
      namespace: "prod",
      trace: "4bf92f3577b34da6a3ce929d0e0e4736",
    },
    { label: "dotted service/trace identifier", raw: "prod/checkout.trace-01", namespace: "prod", trace: "checkout.trace-01" },
    { label: "case preserved in trace", raw: "prod/Trace_01HZX", namespace: "prod", trace: "Trace_01HZX" },
    { label: "maximum length trace (128 chars)", raw: `prod/t${"a".repeat(127)}`, namespace: "prod", trace: `t${"a".repeat(127)}` },
  ])("parses, preserves case, and round-trips $label", ({ raw, namespace, trace }) => {
    const parsed = { id: raw, reach: namespace, parts: { namespace, trace } };
    expect(traceId.parseId(raw)).toEqual(Option.some(parsed));
    expect(traceId.fromParts(parsed.parts)).toEqual(Option.some(parsed));
    expect(isSafeId(parsed)).toBe(true);
  });

  test("treats trace identifiers differing in case as distinct IDs", () => {
    const idAndReach = (text: string) => Option.map(traceId.parseId(text), ({ id, reach }) => ({ id, reach }));
    expect(idAndReach("prod/trace_01")).toEqual(Option.some({ id: "prod/trace_01", reach: "prod" }));
    expect(idAndReach("prod/Trace_01")).toEqual(Option.some({ id: "prod/Trace_01", reach: "prod" }));
  });

  test.each([
    { label: "uppercase namespace", raw: "Prod/4bf92f3577b34da6a3ce929d0e0e4736" },
    { label: "leading underscore", raw: "prod/_trace" },
    { label: "leading dot", raw: "prod/.trace" },
    { label: "leading hyphen", raw: "prod/-trace" },
    { label: "exceeds max length (129 chars)", raw: `prod/t${"a".repeat(128)}` },
    { label: "single segment", raw: "prod" },
    { label: "three segments", raw: "prod/trace/extra" },
    { label: "empty leading segment", raw: "/4bf92f3577b34da6a3ce929d0e0e4736" },
    { label: "empty trailing segment", raw: "prod/" },
    { label: "double slash", raw: "prod//4bf92f3577b34da6a3ce929d0e0e4736" },
    ...UNSAFE_SINGLE_SEGMENTS.map(({ label, value }) => ({ label: `unsafe trace: ${label}`, raw: `prod/${value}` })),
  ])("rejects $label", ({ raw }) => {
    expect(traceId.parseId(raw)).toEqual(Option.none());
  });
});

describe("OTLP hex ID helpers", () => {
  test("isOtlpTraceId accepts valid 32-char lowercase non-zero hex and rejects invalid values", () => {
    expect(isOtlpTraceId("4bf92f3577b34da6a3ce929d0e0e4736")).toBe(true);
    expect(isOtlpTraceId("00000000000000000000000000000001")).toBe(true);
    expect(isOtlpTraceId("00000000000000000000000000000000")).toBe(false);
    expect(isOtlpTraceId("4BF92F3577B34DA6A3CE929D0E0E4736")).toBe(false);
    expect(isOtlpTraceId("4bf92f3577b34da6")).toBe(false);
    expect(isOtlpTraceId("4bf92f3577b34da6a3ce929d0e0e4736a")).toBe(false);
    expect(isOtlpTraceId("4bf92f3577b34da6a3ce929d0e0e473g")).toBe(false);
    expect(isOtlpTraceId("")).toBe(false);
  });

  test("isOtlpSpanId accepts valid 16-char lowercase non-zero hex and rejects invalid values", () => {
    expect(isOtlpSpanId("00f067aa0ba902b7")).toBe(true);
    expect(isOtlpSpanId("0000000000000001")).toBe(true);
    expect(isOtlpSpanId("0000000000000000")).toBe(false);
    expect(isOtlpSpanId("00F067AA0BA902B7")).toBe(false);
    expect(isOtlpSpanId("00f067aa")).toBe(false);
    expect(isOtlpSpanId("00f067aa0ba902b70")).toBe(false);
    expect(isOtlpSpanId("00f067aa0ba902bz")).toBe(false);
    expect(isOtlpSpanId("")).toBe(false);
  });
});

describe("resource type gate hooks", () => {
  test("metric refuses explicit create and lists by namespace", () => {
    const { metric } = observability.resourceTypes;
    expect(metric.createdIn.id).toBe(namespaceId);
    expect(metric.createdIn.readId({})).toEqual(Option.none());
    expect(metric.createdIn.write({}, prod)).toEqual({});

    const listedIn = placeListed(metric.listedIn);
    expect(listedIn.readId({ namespace: "prod" })).toEqual(Option.some(prod));
    expect(listedIn.write({ namespace: "ignored" }, prod)).toEqual({ namespace: "prod" });
    expect(listedIn.readId({ namespace: "INVALID" })).toEqual(Option.none());
    const cpuUsage = { id: "prod/cpu.usage", reach: "prod", parts: { namespace: "prod", name: "cpu.usage" } };
    expect(metric.idAfterChanges(cpuUsage, {})).toBe("unchanged");
  });

  test("monitor creates and lists in namespace while preserving human-readable names", () => {
    const { monitor } = observability.resourceTypes;
    const spec: MonitorSpec = {
      namespace: "prod",
      name: "High API 5xx error rate",
      query: { kind: "metric", metric: "http.requests.errors", aggregation: "sum", filter: { service: "checkout" } },
      message: "Checkout 5xx error rate exceeded threshold",
      threshold: 25,
      operator: "gte",
      windowSeconds: 300,
      severity: "critical",
      enabled: true,
    };
    expect(monitor.createdIn.readId(spec)).toEqual(Option.some(prod));
    expect(monitor.createdIn.write(spec, prod)).toEqual(spec);

    const listedIn = placeListed(monitor.listedIn);
    expect(listedIn.readId({ namespace: "prod" })).toEqual(Option.some(prod));
    expect(listedIn.write({ namespace: "other" }, prod)).toEqual({ namespace: "prod" });
    // A monitor's name is no part of its id, so renaming one leaves the id as it was.
    const monitorOne = { id: "prod/mon_1", reach: "prod", parts: { namespace: "prod", monitor: "mon_1" } };
    expect(monitor.idAfterChanges(monitorOne, { name: "Renamed Monitor" })).toBe("unchanged");
  });

  test("log refuses explicit create and lists by namespace", () => {
    const { log } = observability.resourceTypes;
    expect(log.createdIn.id).toBe(namespaceId);
    expect(log.createdIn.readId({})).toEqual(Option.none());
    expect(log.createdIn.write({}, prod)).toEqual({});

    const listedIn = placeListed(log.listedIn);
    expect(listedIn.readId({ namespace: "prod" })).toEqual(Option.some(prod));
    expect(listedIn.write({ namespace: "other" }, prod)).toEqual({ namespace: "prod" });
    expect(listedIn.readId({ namespace: "prod/sub" })).toEqual(Option.none());
    const api = { id: "prod/api", reach: "prod", parts: { namespace: "prod", stream: "api" } };
    expect(log.idAfterChanges(api, {})).toBe("unchanged");
  });

  test("dashboard creates and lists in namespace while preserving human-readable names", () => {
    const { dashboard } = observability.resourceTypes;
    const spec: DashboardSpec = {
      namespace: "prod",
      name: "Jive Observability",
      description: "Convex deployments, CI steps, and workflow timings",
      tags: ["jive-observability"],
      timeRange: { type: "relative", value: "24h" },
      refreshIntervalSeconds: 60,
      sections: [{ id: "sec-convex", title: "Convex Deployments", tabs: [{ id: "tab-usage", title: "Usage" }] }],
      variables: [
        {
          type: "metric",
          name: "deployment",
          label: "Deployment",
          includeAll: true,
          metricType: "gauge",
          metricNames: ["jive.convex.database_io_gb.monthly_total"],
          attributeKey: "deployment",
        },
      ],
      widgets: [
        {
          id: "w-db-io",
          title: "Convex Database I/O Rate",
          panelType: "line",
          unit: "GB/h",
          sectionId: "sec-convex",
          tabId: "tab-usage",
          layout: { x: 0, y: 0, w: 6, h: 6 },
          query: {
            kind: "metric",
            metric: "jive.convex.database_io_gb.rate_per_hour",
            aggregation: "max",
            metricType: "gauge",
            groupBy: ["deployment"],
          },
        },
      ],
    };
    expect(dashboard.createdIn.readId(spec)).toEqual(Option.some(prod));
    expect(dashboard.createdIn.write(spec, prod)).toEqual(spec);

    const listedIn = placeListed(dashboard.listedIn);
    expect(listedIn.readId({ namespace: "prod" })).toEqual(Option.some(prod));
    expect(listedIn.write({ namespace: "other" }, prod)).toEqual({ namespace: "prod" });
    const dashOne = { id: "prod/dash_1", reach: "prod", parts: { namespace: "prod", dashboard: "dash_1" } };
    expect(dashboard.idAfterChanges(dashOne, { name: "Renamed Dashboard" })).toBe("unchanged");
  });

  test("trace refuses explicit create and lists by namespace", () => {
    const { trace } = observability.resourceTypes;
    expect(trace.createdIn.id).toBe(namespaceId);
    expect(trace.createdIn.readId({})).toEqual(Option.none());
    expect(trace.createdIn.write({}, prod)).toEqual({});

    const listedIn = placeListed(trace.listedIn);
    expect(listedIn.readId({ namespace: "prod" })).toEqual(Option.some(prod));
    expect(listedIn.write({ namespace: "other" }, prod)).toEqual({ namespace: "prod" });
    expect(listedIn.readId({ namespace: "prod/sub" })).toEqual(Option.none());
    const sampleTrace = {
      id: "prod/4bf92f3577b34da6a3ce929d0e0e4736",
      reach: "prod",
      parts: { namespace: "prod", trace: "4bf92f3577b34da6a3ce929d0e0e4736" },
    };
    expect(trace.idAfterChanges(sampleTrace, {})).toBe("unchanged");
  });
});

describe("jive-abstract-resource-provider contract validation", () => {
  const source = { packageName: "jive-resource-provider-observability", maybeConfiguredKind: Option.none() };

  test("extractResourceProviderManifest discovers observability as the single provider export", () => {
    const manifest = Result.getOrThrow(extractResourceProviderManifest({ ...source, entry: providerModule }));
    expect(manifest.kind).toBe("observability");
    expect(manifest.exportName).toBe("observability");
    expect(manifest.resourceTypes.map(({ name, module, idParts }) => ({ name, module, idParts }))).toEqual([
      { name: "metric", module: "metrics", idParts: Option.some(["namespace", "name"]) },
      { name: "monitor", module: "monitors", idParts: Option.some(["namespace", "monitor"]) },
      { name: "log", module: "logs", idParts: Option.some(["namespace", "stream"]) },
      { name: "dashboard", module: "dashboards", idParts: Option.some(["namespace", "dashboard"]) },
      { name: "trace", module: "traces", idParts: Option.some(["namespace", "trace"]) },
    ]);
    expect(manifest.resourceTypes.map(({ name, permissionCapabilities }) => ({ name, permissionCapabilities }))).toEqual([
      { name: "metric", permissionCapabilities: Option.some(observability.resourceTypes.metric.permissionCapabilities) },
      { name: "monitor", permissionCapabilities: Option.some(observability.resourceTypes.monitor.permissionCapabilities) },
      { name: "log", permissionCapabilities: Option.some(observability.resourceTypes.log.permissionCapabilities) },
      { name: "dashboard", permissionCapabilities: Option.some(observability.resourceTypes.dashboard.permissionCapabilities) },
      { name: "trace", permissionCapabilities: Option.some(observability.resourceTypes.trace.permissionCapabilities) },
    ]);
    expect(
      manifest.resourceTypes.flatMap(({ name: typeName, operations }) =>
        operations.filter(({ authorizeAt }) => Option.isSome(authorizeAt)).map(({ name }) => `${typeName}.${name}`),
      ),
    ).toEqual(["metric.ingestBatch", "trace.ingestBatch", "trace.query"]);

    const published = Schema.encodeSync(ResourceProviderManifestSchema)(manifest);
    expect(published.resourceTypes.map((type) => ({ name: type.name, permissionCapabilities: Option.fromUndefinedOr(type.permissionCapabilities) }))).toEqual([
      { name: "metric", permissionCapabilities: Option.some(observability.resourceTypes.metric.permissionCapabilities) },
      { name: "monitor", permissionCapabilities: Option.some(observability.resourceTypes.monitor.permissionCapabilities) },
      { name: "log", permissionCapabilities: Option.some(observability.resourceTypes.log.permissionCapabilities) },
      { name: "dashboard", permissionCapabilities: Option.some(observability.resourceTypes.dashboard.permissionCapabilities) },
      { name: "trace", permissionCapabilities: Option.some(observability.resourceTypes.trace.permissionCapabilities) },
    ]);
    expect(Schema.decodeUnknownSync(ResourceProviderManifestSchema, { onExcessProperty: "error" })(published)).toEqual(manifest);
  });

  test("validateResourceProvider succeeds directly on observability", () => {
    const validated = validateResourceProvider({ ...source, provider: observability, exportName: "observability" });
    expect(Result.isSuccess(validated)).toBe(true);
  });
});

describe("ObservabilityComponentApi and exported types", () => {
  test("type-checks component modules, operations, and domain shapes", () => {
    type Api = ObservabilityComponentApi;
    type StandardFunction = "create" | "get" | "list" | "update" | "remove";
    type Refused = { status: "refused"; reason: string };

    expectTypeOf<keyof Api>().toEqualTypeOf<"connection" | "metrics" | "monitors" | "logs" | "dashboards" | "traces">();
    expectTypeOf<keyof Api["metrics"]>().toEqualTypeOf<StandardFunction | "ingest" | "ingestBatch" | "query">();
    expectTypeOf<keyof Api["monitors"]>().toEqualTypeOf<StandardFunction | "status" | "mute" | "unmute">();
    expectTypeOf<keyof Api["logs"]>().toEqualTypeOf<StandardFunction | "ingest" | "query">();
    expectTypeOf<keyof Api["dashboards"]>().toEqualTypeOf<StandardFunction>();
    expectTypeOf<keyof Api["traces"]>().toEqualTypeOf<StandardFunction | "ingestBatch" | "query">();

    expectTypeOf<MetricKind>().toEqualTypeOf<"gauge" | "counter" | "histogram">();
    expectTypeOf<MetricAggregation>().toEqualTypeOf<"avg" | "sum" | "min" | "max" | "count" | "p95" | "p99">();
    expectTypeOf<LogSeverity>().toEqualTypeOf<"debug" | "info" | "warn" | "error" | "fatal">();
    expectTypeOf<MonitorOperator>().toEqualTypeOf<"gt" | "gte" | "lt" | "lte">();
    expectTypeOf<MonitorSeverity>().toEqualTypeOf<"warning" | "critical">();
    expectTypeOf<MonitorState>().toEqualTypeOf<"ok" | "warn" | "alert" | "noData">();
    expectTypeOf<SpanKind>().toEqualTypeOf<"internal" | "server" | "client" | "producer" | "consumer">();
    expectTypeOf<SpanStatusCode>().toEqualTypeOf<"unset" | "ok" | "error">();

    expectTypeOf<FunctionArgs<Api["metrics"]["ingest"]>["samples"]>().toEqualTypeOf<Array<MetricSample>>();
    expectTypeOf<FunctionArgs<Api["metrics"]["ingestBatch"]>["metrics"]>().toEqualTypeOf<Array<MetricBatchItem>>();
    expectTypeOf<FunctionReturnType<Api["metrics"]["query"]>>().toEqualTypeOf<{ status: "queried"; series: Array<MetricSeries> } | Refused>();

    expectTypeOf<FunctionArgs<Api["monitors"]["create"]>["spec"]>().toEqualTypeOf<MonitorSpec>();
    expectTypeOf<FunctionArgs<Api["monitors"]["update"]>["changes"]>().toEqualTypeOf<MonitorChanges>();
    expectTypeOf<FunctionArgs<Api["dashboards"]["create"]>["spec"]>().toEqualTypeOf<DashboardSpec>();
    expectTypeOf<FunctionArgs<Api["dashboards"]["update"]>["changes"]>().toEqualTypeOf<DashboardChanges>();
    expectTypeOf<FunctionReturnType<Api["monitors"]["mute"]>>().toEqualTypeOf<{ status: "muted"; silenceId: string; mutedUntil: number } | Refused>();
    expectTypeOf<FunctionReturnType<Api["monitors"]["unmute"]>>().toEqualTypeOf<{ status: "unmuted" } | Refused>();
    expectTypeOf<FunctionArgs<Api["logs"]["ingest"]>["entries"]>().toEqualTypeOf<Array<LogIngestEntry>>();
    expectTypeOf<FunctionArgs<Api["traces"]["ingestBatch"]>["spans"]>().toEqualTypeOf<Array<TraceSpanIngest>>();
    expectTypeOf<FunctionReturnType<Api["traces"]["ingestBatch"]>>().toEqualTypeOf<{ status: "accepted"; count: number } | Refused>();
    const traceQueryArgs = observability.resourceTypes.trace.operations.query.args;
    expect(Object.entries(traceQueryArgs).map(([field, validator]) => [field, validator.isOptional])).toEqual([
      ["from", "required"],
      ["to", "required"],
      ["traceId", "optional"],
      ["serviceName", "optional"],
      ["name", "optional"],
      ["statusCode", "optional"],
      ["hasError", "optional"],
      ["minDurationMs", "optional"],
      ["maxDurationMs", "optional"],
      ["limit", "optional"],
      ["cursor", "optional"],
    ]);
    expectTypeOf<FunctionArgs<Api["traces"]["query"]>["from"]>().toEqualTypeOf<number>();
    expectTypeOf<FunctionArgs<Api["traces"]["query"]>["to"]>().toEqualTypeOf<number>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["traceId"]>>().toEqualTypeOf<string>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["serviceName"]>>().toEqualTypeOf<string>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["name"]>>().toEqualTypeOf<string>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["statusCode"]>>().toEqualTypeOf<SpanStatusCode>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["hasError"]>>().toEqualTypeOf<boolean>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["minDurationMs"]>>().toEqualTypeOf<number>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["maxDurationMs"]>>().toEqualTypeOf<number>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["limit"]>>().toEqualTypeOf<number>();
    expectTypeOf<NonNullable<FunctionArgs<Api["traces"]["query"]>["cursor"]>>().toEqualTypeOf<string>();

    // What has no value yet is null where it crosses Convex: a monitor that never triggered or isn't muted, a last page.
    const monitorStatus = observability.resourceTypes.monitor.operations.status.returns;
    expectTypeOf<FunctionReturnType<Api["monitors"]["status"]>>().toEqualTypeOf<Infer<typeof monitorStatus> | Refused>();
    expect(monitorStatus.fields.lastTriggeredAt.members.map(({ kind }) => kind)).toEqual(["float64", "null"]);
    expect(monitorStatus.fields.mutedUntil.members.map(({ kind }) => kind)).toEqual(["float64", "null"]);
    const listedLogs = observability.resourceTypes.log.operations.query.returns;
    expectTypeOf<FunctionReturnType<Api["logs"]["query"]>>().toEqualTypeOf<Infer<typeof listedLogs> | Refused>();
    expectTypeOf<Infer<typeof listedLogs>["entries"]>().toEqualTypeOf<Array<LogEntry>>();
    expect(listedLogs.fields.cursor.members.map(({ kind }) => kind)).toEqual(["string", "null"]);
    const listedSpans = observability.resourceTypes.trace.operations.query.returns;
    expectTypeOf<FunctionReturnType<Api["traces"]["query"]>>().toEqualTypeOf<Infer<typeof listedSpans> | Refused>();
    expectTypeOf<Infer<typeof listedSpans>["spans"]>().toEqualTypeOf<Array<TraceSpan>>();
    expect(listedSpans.fields.cursor.members.map(({ kind }) => kind)).toEqual(["string", "null"]);

    // A monitor always has a severity and says whether it is enabled, while the spec it is created from may leave both out.
    expect([monitorSpec.fields.severity.isOptional, monitorSpec.fields.enabled.isOptional]).toEqual(["optional", "optional"]);
    expect([monitorResource.fields.severity.isOptional, monitorResource.fields.enabled.isOptional]).toEqual(["required", "required"]);
    expectTypeOf<MonitorResource["severity"]>().toEqualTypeOf<MonitorSeverity>();
    expectTypeOf<MonitorResource["enabled"]>().toEqualTypeOf<boolean>();

    // An ingested entry may leave its attributes out, while a queried one always has them.
    expect(logIngestEntry.fields.attributes.isOptional).toBe("optional");
    expectTypeOf<LogEntry["attributes"]>().toEqualTypeOf<Record<string, string>>();

    // Ingested spans may omit optional parent/status/service/attributes/events; queried spans always normalize them.
    expect([
      traceSpanIngest.fields.parentSpanId.isOptional,
      traceSpanIngest.fields.status.isOptional,
      traceSpanIngest.fields.serviceName.isOptional,
      traceSpanIngest.fields.attributes.isOptional,
      traceSpanIngest.fields.events.isOptional,
    ]).toEqual(["optional", "optional", "optional", "optional", "optional"]);
    expect(spanEvent.fields.attributes.isOptional).toBe("optional");
    expect(traceSpan.fields.parentSpanId.members.map(({ kind }) => kind)).toEqual(["string", "null"]);
    expect(traceSpan.fields.serviceName.members.map(({ kind }) => kind)).toEqual(["string", "null"]);
    expect([traceSpan.fields.status.isOptional, traceSpan.fields.attributes.isOptional, traceSpan.fields.events.isOptional]).toEqual([
      "required",
      "required",
      "required",
    ]);
    expect(traceResource.fields.rootSpanName.members.map(({ kind }) => kind)).toEqual(["string", "null"]);
    expect(traceResource.fields.serviceName.members.map(({ kind }) => kind)).toEqual(["string", "null"]);
    expectTypeOf<TraceSpan["attributes"]>().toEqualTypeOf<Record<string, string>>();
    expectTypeOf<TraceSpan["events"]>().toEqualTypeOf<Array<SpanEvent>>();
    expectTypeOf<TraceSpan["status"]>().toEqualTypeOf<SpanStatus>();

    // Confirm all discriminated MonitorQuery branches are assignable.
    const queries: ReadonlyArray<MonitorQuery> = [
      { kind: "metric", metric: "cpu.usage", aggregation: "p95", filter: { env: "prod" } },
      { kind: "log", search: "timeout", severity: "error" },
      { kind: "raw", expression: "rate(http_requests_total[5m])" },
    ];
    expect(queries).toHaveLength(3);

    const samplePoint: MetricPoint = { timestamp: 1700000000000, value: 42.5 };
    const sampleMetricResource: MetricResource = {
      id: "prod/cpu.usage",
      namespace: "prod",
      name: "cpu.usage",
      kind: "gauge",
      unit: "percent",
    };
    const sampleLogStream: LogStreamResource = {
      id: "prod/api",
      namespace: "prod",
      stream: "api",
    };
    const metricQuery: DashboardWidgetQuery = {
      kind: "metric",
      metric: "jive.convex.database_io_gb.rate_per_hour",
      aggregation: "max",
      groupBy: ["deployment"],
    };
    const promqlQuery: DashboardPromqlQuery = {
      kind: "promql",
      query: "sum by (deployment) (jive_convex_database_io_gb_monthly_total)",
      legendFormat: "{{deployment}}",
      minStepSeconds: 60,
      displayType: "hbar",
    };
    const dashboardQueries: ReadonlyArray<DashboardWidgetQuery> = [
      metricQuery,
      { kind: "log", search: "error", severity: "error" },
      { kind: "promql", query: "sum by (deployment) (jive_convex_database_io_gb_monthly_total)" },
      promqlQuery,
      { kind: "raw", expression: "SELECT 1", displayType: "table" },
      { kind: "static", markdown: "## Overview" },
    ];
    const dashboardVariables: ReadonlyArray<DashboardVariable> = [
      { type: "metric", name: "deployment", metricType: "gauge", metricNames: ["jive.convex.database_io_gb.monthly_total"], attributeKey: "deployment" },
      { type: "promql", name: "repo", labelName: "repo" },
      { type: "custom", name: "env", options: [{ value: "prod", label: "Production" }] },
    ];
    const samplePanel: DashboardPanelType = "line";
    const sampleRange: DashboardTimeRange = { type: "relative", value: "24h" };
    const sampleWidget: DashboardWidget = {
      id: "w-1",
      title: "Database I/O",
      panelType: samplePanel,
      layout: { x: 0, y: 0, w: 6, h: 6 },
      query: metricQuery,
    };
    expect(dashboardSpec.fields.timeRange.isOptional).toBe("optional");
    expect(dashboardPromqlQuery.fields.displayType.isOptional).toBe("optional");
    expect(dashboardResource.fields.version.isOptional).toBe("required");
    expectTypeOf<DashboardResource["version"]>().toEqualTypeOf<number>();
    expect(dashboardQueries).toHaveLength(6);
    expect(dashboardVariables).toHaveLength(3);
    expect(sampleRange.type).toBe("relative");
    expect(sampleWidget.panelType).toBe("line");
    expect(samplePoint.value).toBe(42.5);
    expect(sampleMetricResource.kind).toBe("gauge");
    expect(sampleLogStream.stream).toBe("api");

    const sampleEvent: SpanEvent = { name: "http.retry", timestamp: 1700000000500, attributes: { attempt: "2" } };
    const sampleSpanIngest: TraceSpanIngest = {
      traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
      spanId: "00f067aa0ba902b7",
      name: "POST /v1/publish",
      kind: "client",
      startTime: 1700000000000,
      endTime: 1700000001000,
      status: { code: "error", message: "HTTP 403" },
      serviceName: "jive-connector-npm",
      attributes: { "http.status_code": "403" },
      events: [sampleEvent],
    };
    const sampleSpan: TraceSpan = {
      traceId: sampleSpanIngest.traceId,
      spanId: sampleSpanIngest.spanId,
      parentSpanId: "00f067aa0ba902b6",
      name: sampleSpanIngest.name,
      kind: sampleSpanIngest.kind,
      startTime: sampleSpanIngest.startTime,
      endTime: sampleSpanIngest.endTime,
      status: { code: "error", message: "HTTP 403" },
      serviceName: "jive-connector-npm",
      attributes: { "http.status_code": "403" },
      events: [sampleEvent],
    };
    const sampleTraceResource: TraceResource = {
      id: "prod/4bf92f3577b34da6a3ce929d0e0e4736",
      namespace: "prod",
      trace: "4bf92f3577b34da6a3ce929d0e0e4736",
      rootSpanName: "POST /v1/publish",
      serviceName: "jive-connector-npm",
      startTime: 1700000000000,
      endTime: 1700000001000,
      spanCount: 1,
      status: "error",
    };
    expect(sampleSpan.status.code).toBe("error");
    expect(sampleTraceResource.spanCount).toBe(1);
  });
});

describe("what a grant on an observability platform is checked against", () => {
  const { metric, monitor, log, dashboard, trace } = observability.resourceTypes;
  const metricListedIn = placeListed(metric.listedIn);
  const monitorListedIn = placeListed(monitor.listedIn);
  const logListedIn = placeListed(log.listedIn);
  const dashboardListedIn = placeListed(dashboard.listedIn);
  const traceListedIn = placeListed(trace.listedIn);
  const newMonitor: MonitorSpec = {
    namespace: "prod",
    name: "High error rate",
    query: { kind: "raw", expression: "errors > 1" },
    message: "Too many errors",
    threshold: 1,
    operator: "gt",
    windowSeconds: 60,
  };
  const newDashboard: DashboardSpec = {
    namespace: "prod",
    name: "Overview",
    widgets: [],
  };

  test.each(UNSAFE_SINGLE_SEGMENTS)("a namespace that is a $label is refused, wherever it says which one is meant", ({ value }) => {
    expect(monitor.createdIn.readId({ ...newMonitor, namespace: value })).toEqual(Option.none());
    expect(dashboard.createdIn.readId({ ...newDashboard, namespace: value })).toEqual(Option.none());
    expect(monitorListedIn.readId({ namespace: value })).toEqual(Option.none());
    expect(metricListedIn.readId({ namespace: value })).toEqual(Option.none());
    expect(logListedIn.readId({ namespace: value })).toEqual(Option.none());
    expect(dashboardListedIn.readId({ namespace: value })).toEqual(Option.none());
    expect(traceListedIn.readId({ namespace: value })).toEqual(Option.none());
  });

  test.each(UNSAFE_SINGLE_SEGMENTS)("a monitor's, dashboard's, log stream's, or trace's id is made of no part that is a $label", ({ value }) => {
    expect(monitorId.fromParts({ namespace: value, monitor: "errors" })).toEqual(Option.none());
    expect(monitorId.fromParts({ namespace: "prod", monitor: value })).toEqual(Option.none());
    expect(logStreamId.fromParts({ namespace: value, stream: "api" })).toEqual(Option.none());
    expect(logStreamId.fromParts({ namespace: "prod", stream: value })).toEqual(Option.none());
    expect(dashboardId.fromParts({ namespace: value, dashboard: "dash_1" })).toEqual(Option.none());
    expect(dashboardId.fromParts({ namespace: "prod", dashboard: value })).toEqual(Option.none());
    expect(traceId.fromParts({ namespace: value, trace: "4bf92f3577b34da6a3ce929d0e0e4736" })).toEqual(Option.none());
    expect(traceId.fromParts({ namespace: "prod", trace: value })).toEqual(Option.none());
  });

  test("a monitor or dashboard is created in, and every type is listed under, the namespace that was checked", () => {
    expect(monitor.createdIn.id).toBe(namespaceId);
    expect(monitor.createdIn.write({ ...newMonitor, namespace: "other" }, prod)).toEqual(newMonitor);
    expect(dashboard.createdIn.id).toBe(namespaceId);
    expect(dashboard.createdIn.write({ ...newDashboard, namespace: "other" }, prod)).toEqual(newDashboard);
    for (const listedIn of [metricListedIn, monitorListedIn, logListedIn, dashboardListedIn, traceListedIn]) {
      expect(listedIn.id).toBe(namespaceId);
      expect(listedIn.write({ namespace: "other" }, prod)).toEqual({ namespace: "prod" });
    }
  });

  test("each function needs its permission", () => {
    expect(metric.id).toBe(metricId);
    expect(metric.permissions).toEqual(["read", "ingest"]);
    expect(metric.requires).toEqual({ create: "ingest", get: "read", list: "read", update: "ingest", remove: "ingest" });
    expect(monitor.id).toBe(monitorId);
    expect(monitor.permissions).toEqual(["read", "write"]);
    expect(monitor.requires).toEqual({ create: "write", get: "read", list: "read", update: "write", remove: "write" });
    expect(log.id).toBe(logStreamId);
    expect(log.permissions).toEqual(["read", "ingest"]);
    expect(log.requires).toEqual({ create: "ingest", get: "read", list: "read", update: "ingest", remove: "ingest" });
    expect(dashboard.id).toBe(dashboardId);
    expect(dashboard.permissions).toEqual(["read", "write"]);
    expect(dashboard.requires).toEqual({ create: "write", get: "read", list: "read", update: "write", remove: "write" });
    expect(trace.id).toBe(traceId);
    expect(trace.permissions).toEqual(["read", "ingest"]);
    expect(trace.requires).toEqual({ create: "ingest", get: "read", list: "read", update: "ingest", remove: "ingest" });
  });

  test("every resource type declares non-empty permissionCapabilities covering all of its permissions", () => {
    for (const resourceType of Object.values(observability.resourceTypes)) {
      const capabilities: Readonly<Record<string, ReadonlyArray<string>>> = resourceType.permissionCapabilities;
      const entries = Object.entries(capabilities);
      expect(entries.map(([permission]) => permission)).toEqual([...resourceType.permissions]);
      for (const [, bullets] of entries) {
        expect(bullets.length).toBeGreaterThan(0);
        for (const bullet of bullets) expect(bullet.trim().length).toBeGreaterThan(0);
      }
    }

    expect(metric.permissionCapabilities).toEqual({
      read: ["Read metric details and list metrics in a namespace", "Query aggregated time-series metric data"],
      ingest: ["Ingest samples into a metric", "Ingest batches of metrics into a namespace", "Update and remove metrics"],
    });
    expect(monitor.permissionCapabilities).toEqual({
      read: ["Read monitor configurations and list monitors in a namespace", "Check monitor alert status, trigger times, and silence windows"],
      write: ["Create and update alert monitors in a namespace", "Mute and unmute monitors to manage silence windows", "Delete monitors"],
    });
    expect(log.permissionCapabilities).toEqual({
      read: ["Read log stream details and list log streams in a namespace", "Search and query structured log entries"],
      ingest: ["Ingest structured log entries into a log stream", "Update and remove log streams"],
    });
    expect(dashboard.permissionCapabilities).toEqual({
      read: ["Read dashboard layouts, variables, and query widgets", "List dashboards in a namespace"],
      write: ["Create dashboards in a namespace", "Update dashboard layouts, variables, and query widgets", "Delete dashboards"],
    });
    expect(trace.permissionCapabilities).toEqual({
      read: ["Read trace summaries and list traces in a namespace", "Search and query distributed trace spans in a namespace"],
      ingest: ["Ingest batches of trace spans into a namespace", "Update and remove traces where the connector supports those actions"],
    });
  });

  test("each operation needs its permission, and namespace-scoped batch/trace operations are decided on createdIn", () => {
    const asked = (operations: Readonly<Record<string, OperationDefinition>>) =>
      Object.entries(operations).map(([name, { requires, authorizeOn, idArguments }]) => ({ name, requires, authorizeOn, idArguments }));
    expect(asked(metric.operations)).toEqual([
      { name: "ingest", requires: "ingest", authorizeOn: "resource", idArguments: [] },
      { name: "ingestBatch", requires: "ingest", authorizeOn: "createdIn", idArguments: [] },
      { name: "query", requires: "read", authorizeOn: "resource", idArguments: [] },
    ]);
    expect(asked(monitor.operations)).toEqual([
      { name: "status", requires: "read", authorizeOn: "resource", idArguments: [] },
      { name: "mute", requires: "write", authorizeOn: "resource", idArguments: [] },
      { name: "unmute", requires: "write", authorizeOn: "resource", idArguments: [] },
    ]);
    expect(asked(log.operations)).toEqual([
      { name: "ingest", requires: "ingest", authorizeOn: "resource", idArguments: [] },
      { name: "query", requires: "read", authorizeOn: "resource", idArguments: [] },
    ]);
    expect(asked(trace.operations)).toEqual([
      { name: "ingestBatch", requires: "ingest", authorizeOn: "createdIn", idArguments: [] },
      { name: "query", requires: "read", authorizeOn: "createdIn", idArguments: [] },
    ]);
  });
});

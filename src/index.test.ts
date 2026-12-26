import { describe, expect, test } from "bun:test";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { Result, Schema } from "effect";
import {
  extractResourceProviderManifest,
  isSafeId,
  ResourceProviderManifestSchema,
  validateResourceProvider,
} from "jive-abstract-resource-provider";
import * as providerModule from "./index";
import {
  logStreamId,
  metricId,
  monitorId,
  namespaceId,
  observability,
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
} from "./index";

type AssertEqual<Actual, Expected> =
  (<T>() => T extends Actual ? 1 : 2) extends (<T>() => T extends Expected ? 1 : 2) ? true : false;

const assertType = <Check extends true>(_proof?: Check): void => {};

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
    const parsed = namespaceId.parse(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.id).toBe(raw);
    expect(parsed!.reach).toBe(raw);
    expect(parsed!.parts).toEqual({ namespace: raw });
    expect(isSafeId(parsed!)).toBe(true);
    expect(namespaceId.ofParts(parsed!.parts)).toEqual(parsed);
    expect(namespaceId.parse(namespaceId.ofParts(parsed!.parts)!.id)).toEqual(parsed);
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
    expect(namespaceId.parse(raw)).toBeNull();
    expect(namespaceId.ofParts({ namespace: raw })).toBeNull();
  });
});

describe("metricId", () => {
  test.each([
    { label: "dotted metric name", raw: "prod/http.server.request_duration", namespace: "prod", name: "http.server.request_duration" },
    { label: "case preserved in metric name", raw: "staging/HttpServer.LatencyMs", namespace: "staging", name: "HttpServer.LatencyMs" },
    { label: "single-letter name", raw: "dev/x", namespace: "dev", name: "x" },
    { label: "maximum length name (200 chars)", raw: `prod/A${"b".repeat(199)}`, namespace: "prod", name: `A${"b".repeat(199)}` },
  ])("parses, preserves case, and round-trips $label", ({ raw, namespace, name }) => {
    const parsed = metricId.parse(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.id).toBe(raw);
    expect(parsed!.reach).toBe(namespace);
    expect(parsed!.parts).toEqual({ namespace, name });
    expect(isSafeId(parsed!)).toBe(true);
    expect(metricId.ofParts(parsed!.parts)).toEqual(parsed);
  });

  test("treats metric names differing in case as distinct IDs", () => {
    const lower = metricId.parse("prod/http.latency");
    const upper = metricId.parse("prod/Http.Latency");
    expect(lower).not.toBeNull();
    expect(upper).not.toBeNull();
    expect(lower!.id).not.toBe(upper!.id);
    expect(lower!.reach).toBe("prod");
    expect(upper!.reach).toBe("prod");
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
    expect(metricId.parse(raw)).toBeNull();
  });

  test.each(UNSAFE_SINGLE_SEGMENTS)("ofParts rejects unsafe segment $label", ({ value }) => {
    expect(metricId.ofParts({ namespace: value, name: "validMetric" })).toBeNull();
    expect(metricId.ofParts({ namespace: "prod", name: value })).toBeNull();
  });
});

describe("monitorId", () => {
  test.each([
    { label: "slug monitor", raw: "prod/high-error-rate", namespace: "prod", monitor: "high-error-rate" },
    { label: "numeric leading monitor", raw: "prod/5xx.checkout_alert", namespace: "prod", monitor: "5xx.checkout_alert" },
    { label: "case preserved in monitor", raw: "prod/AlertRule_42", namespace: "prod", monitor: "AlertRule_42" },
    { label: "maximum length monitor (128 chars)", raw: `prod/m${"9".repeat(127)}`, namespace: "prod", monitor: `m${"9".repeat(127)}` },
  ])("parses and round-trips $label", ({ raw, namespace, monitor }) => {
    const parsed = monitorId.parse(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.id).toBe(raw);
    expect(parsed!.reach).toBe(namespace);
    expect(parsed!.parts).toEqual({ namespace, monitor });
    expect(isSafeId(parsed!)).toBe(true);
    expect(monitorId.ofParts(parsed!.parts)).toEqual(parsed);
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
    expect(monitorId.parse(raw)).toBeNull();
  });
});

describe("logStreamId", () => {
  test.each([
    { label: "service stream", raw: "prod/api-gateway", namespace: "prod", stream: "api-gateway" },
    { label: "numeric leading stream", raw: "prod/01.worker_logs", namespace: "prod", stream: "01.worker_logs" },
    { label: "case preserved in stream", raw: "prod/AuthService.Audit", namespace: "prod", stream: "AuthService.Audit" },
    { label: "maximum length stream (128 chars)", raw: `prod/s${"a".repeat(127)}`, namespace: "prod", stream: `s${"a".repeat(127)}` },
  ])("parses and round-trips $label", ({ raw, namespace, stream }) => {
    const parsed = logStreamId.parse(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.id).toBe(raw);
    expect(parsed!.reach).toBe(namespace);
    expect(parsed!.parts).toEqual({ namespace, stream });
    expect(isSafeId(parsed!)).toBe(true);
    expect(logStreamId.ofParts(parsed!.parts)).toEqual(parsed);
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
    expect(logStreamId.parse(raw)).toBeNull();
  });
});

describe("resource type gate hooks", () => {
  test("metric refuses explicit create and lists by namespace", () => {
    const { metric } = observability.resourceTypes;
    expect(metric.createdIn.id).toBe(namespaceId);
    expect(metric.createdIn.read({})).toBeNull();
    expect(metric.createdIn.write({}, namespaceId.parse("prod")!)).toEqual({});

    const parsedParent = metric.listedIn.read({ namespace: "prod" });
    expect(parsedParent).toEqual(namespaceId.parse("prod"));
    expect(metric.listedIn.write({ namespace: "ignored" }, parsedParent as Exclude<typeof parsedParent, null | "everything">)).toEqual({
      namespace: "prod",
    });
    expect(metric.listedIn.read({ namespace: "INVALID" })).toBeNull();
    expect(metric.idAfter(metricId.parse("prod/cpu.usage")!, {})).toBe("unchanged");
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
    const parsedPlace = monitor.createdIn.read(spec);
    expect(parsedPlace).toEqual(namespaceId.parse("prod"));
    const rewritten = monitor.createdIn.write(spec, parsedPlace!);
    expect(rewritten).toEqual(spec);
    expect(monitor.createdIn.read(rewritten)).toEqual(parsedPlace);

    expect(monitor.listedIn.read({ namespace: "prod" })).toEqual(namespaceId.parse("prod"));
    expect(monitor.listedIn.write({ namespace: "other" }, namespaceId.parse("prod")!)).toEqual({ namespace: "prod" });
    expect(monitor.idAfter(monitorId.parse("prod/mon_1")!, { name: "Renamed Monitor" })).toBe("unchanged");
  });

  test("log refuses explicit create and lists by namespace", () => {
    const { log } = observability.resourceTypes;
    expect(log.createdIn.id).toBe(namespaceId);
    expect(log.createdIn.read({})).toBeNull();
    expect(log.createdIn.write({}, namespaceId.parse("prod")!)).toEqual({});

    const parsedParent = log.listedIn.read({ namespace: "prod" });
    expect(parsedParent).toEqual(namespaceId.parse("prod"));
    expect(log.listedIn.write({ namespace: "other" }, parsedParent as Exclude<typeof parsedParent, null | "everything">)).toEqual({
      namespace: "prod",
    });
    expect(log.listedIn.read({ namespace: "prod/sub" })).toBeNull();
    expect(log.idAfter(logStreamId.parse("prod/api")!, {})).toBe("unchanged");
  });
});

describe("jive-abstract-resource-provider contract validation", () => {
  test("extractResourceProviderManifest discovers observability as the single provider export", () => {
    const extracted = extractResourceProviderManifest({
      packageName: "jive-resource-provider-observability",
      entry: providerModule,
    });
    expect(Result.isSuccess(extracted)).toBe(true);
    if (Result.isFailure(extracted)) return;

    const manifest = extracted.success;
    expect(manifest.kind).toBe("observability");
    expect(manifest.exportName).toBe("observability");
    expect(manifest.resourceTypes.map((rt) => rt.name)).toEqual(["metric", "monitor", "log"]);
    expect(manifest.resourceTypes.map((rt) => rt.module)).toEqual(["metrics", "monitors", "logs"]);

    const metric = manifest.resourceTypes[0]!;
    expect(metric.permissions).toEqual(["read", "ingest"]);
    expect(metric.idParts).toEqual(["namespace", "name"]);
    expect(metric.operations.map((op) => ({ name: op.name, requires: op.requires, authorizeAt: op.authorizeAt }))).toEqual([
      { name: "ingest", requires: "ingest", authorizeAt: undefined },
      { name: "ingestBatch", requires: "ingest", authorizeAt: "createdIn" },
      { name: "query", requires: "read", authorizeAt: undefined },
    ]);

    const monitor = manifest.resourceTypes[1]!;
    expect(monitor.permissions).toEqual(["read", "write"]);
    expect(monitor.idParts).toEqual(["namespace", "monitor"]);
    expect(monitor.operations.map((op) => ({ name: op.name, requires: op.requires }))).toEqual([
      { name: "status", requires: "read" },
      { name: "mute", requires: "write" },
      { name: "unmute", requires: "write" },
    ]);

    const log = manifest.resourceTypes[2]!;
    expect(log.permissions).toEqual(["read", "ingest"]);
    expect(log.idParts).toEqual(["namespace", "stream"]);
    expect(log.operations.map((op) => ({ name: op.name, requires: op.requires }))).toEqual([
      { name: "ingest", requires: "ingest" },
      { name: "query", requires: "read" },
    ]);

    expect(() =>
      Schema.decodeUnknownSync(ResourceProviderManifestSchema, { onExcessProperty: "error" })(manifest),
    ).not.toThrow();
  });

  test("validateResourceProvider succeeds directly on observability", () => {
    const validated = validateResourceProvider({
      provider: observability,
      exportName: "observability",
      packageName: "jive-resource-provider-observability",
    });
    expect(Result.isSuccess(validated)).toBe(true);
  });
});

describe("ObservabilityComponentApi and exported types", () => {
  test("type-checks component modules, operations, and domain shapes", () => {
    type Api = ObservabilityComponentApi;

    assertType<AssertEqual<keyof Api, "connection" | "metrics" | "monitors" | "logs">>();
    assertType<
      AssertEqual<
        keyof Api["metrics"],
        "create" | "get" | "list" | "update" | "remove" | "ingest" | "ingestBatch" | "query"
      >
    >();
    assertType<
      AssertEqual<
        keyof Api["monitors"],
        "create" | "get" | "list" | "update" | "remove" | "status" | "mute" | "unmute"
      >
    >();
    assertType<
      AssertEqual<
        keyof Api["logs"],
        "create" | "get" | "list" | "update" | "remove" | "ingest" | "query"
      >
    >();

    assertType<AssertEqual<MetricKind, "gauge" | "counter" | "histogram">>();
    assertType<AssertEqual<MetricAggregation, "avg" | "sum" | "min" | "max" | "count" | "p95" | "p99">>();
    assertType<AssertEqual<LogSeverity, "debug" | "info" | "warn" | "error" | "fatal">>();
    assertType<AssertEqual<MonitorOperator, "gt" | "gte" | "lt" | "lte">>();
    assertType<AssertEqual<MonitorSeverity, "warning" | "critical">>();
    assertType<AssertEqual<MonitorState, "ok" | "warn" | "alert" | "noData">>();

    assertType<AssertEqual<FunctionArgs<Api["metrics"]["ingest"]>["samples"], Array<MetricSample>>>();
    assertType<AssertEqual<FunctionArgs<Api["metrics"]["ingestBatch"]>["metrics"], Array<MetricBatchItem>>>();
    assertType<
      AssertEqual<
        FunctionReturnType<Api["metrics"]["query"]>,
        { status: "queried"; series: Array<MetricSeries> } | { status: "refused"; reason: string }
      >
    >();

    assertType<AssertEqual<FunctionArgs<Api["monitors"]["create"]>["spec"], MonitorSpec>>();
    assertType<AssertEqual<FunctionArgs<Api["monitors"]["update"]>["changes"], MonitorChanges>>();
    assertType<
      AssertEqual<
        FunctionReturnType<Api["monitors"]["status"]>,
        | { status: "found"; state: MonitorState; enabled: boolean; lastTriggeredAt: number | null; mutedUntil: number | null }
        | { status: "refused"; reason: string }
      >
    >();
    assertType<
      AssertEqual<
        FunctionReturnType<Api["monitors"]["mute"]>,
        { status: "muted"; silenceId: string; mutedUntil: number } | { status: "refused"; reason: string }
      >
    >();
    assertType<
      AssertEqual<
        FunctionReturnType<Api["monitors"]["unmute"]>,
        { status: "unmuted" } | { status: "refused"; reason: string }
      >
    >();

    assertType<AssertEqual<FunctionArgs<Api["logs"]["ingest"]>["entries"], Array<LogIngestEntry>>>();
    assertType<
      AssertEqual<
        FunctionReturnType<Api["logs"]["query"]>,
        { status: "listed"; entries: Array<LogEntry>; cursor: string | null } | { status: "refused"; reason: string }
      >
    >();

    // Confirm MonitorResource requires severity & enabled while MonitorSpec leaves them optional.
    assertType<AssertEqual<MonitorSpec["severity"], MonitorSeverity | undefined>>();
    assertType<AssertEqual<MonitorSpec["enabled"], boolean | undefined>>();
    assertType<AssertEqual<MonitorResource["severity"], MonitorSeverity>>();
    assertType<AssertEqual<MonitorResource["enabled"], boolean>>();

    // Confirm LogIngestEntry leaves attributes optional while queried LogEntry always includes attributes.
    assertType<AssertEqual<LogIngestEntry["attributes"], Record<string, string> | undefined>>();
    assertType<AssertEqual<LogEntry["attributes"], Record<string, string>>>();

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
    expect(samplePoint.value).toBe(42.5);
    expect(sampleMetricResource.kind).toBe("gauge");
    expect(sampleLogStream.stream).toBe("api");
  });
});

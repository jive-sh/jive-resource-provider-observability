import { v, type Infer } from "convex/values";
import { defineResourceType } from "jive-abstract-resource-provider";
import { dashboardId, namespaceId } from "./ids";
import { logSeverity } from "./logs";
import { metricAggregation } from "./metrics";

export const dashboardRelativeTimeRange = v.object({
  type: v.literal("relative"),
  value: v.string(),
});
export type DashboardRelativeTimeRange = Infer<typeof dashboardRelativeTimeRange>;

export const dashboardAbsoluteTimeRange = v.object({
  type: v.literal("absolute"),
  startTime: v.number(),
  endTime: v.number(),
});
export type DashboardAbsoluteTimeRange = Infer<typeof dashboardAbsoluteTimeRange>;

export const dashboardTimeRange = v.union(dashboardRelativeTimeRange, dashboardAbsoluteTimeRange);
export type DashboardTimeRange = Infer<typeof dashboardTimeRange>;

export const dashboardPanelType = v.union(
  v.literal("line"),
  v.literal("bar"),
  v.literal("hbar"),
  v.literal("area"),
  v.literal("stat"),
  v.literal("gauge"),
  v.literal("table"),
  v.literal("list"),
  v.literal("pie"),
  v.literal("histogram"),
  v.literal("heatmap"),
  v.literal("markdown"),
);
export type DashboardPanelType = Infer<typeof dashboardPanelType>;

export const dashboardMetricType = v.union(v.literal("sum"), v.literal("gauge"), v.literal("histogram"), v.literal("exponential_histogram"));
export type DashboardMetricType = Infer<typeof dashboardMetricType>;

export const dashboardSpaceAggregation = v.union(v.literal("sum"), v.literal("avg"), v.literal("min"), v.literal("max"), v.literal("count"));
export type DashboardSpaceAggregation = Infer<typeof dashboardSpaceAggregation>;

export const dashboardQueryResultShape = v.union(v.literal("timeseries"), v.literal("breakdown"), v.literal("list"));
export type DashboardQueryResultShape = Infer<typeof dashboardQueryResultShape>;

export const dashboardMetricQuery = v.object({
  kind: v.literal("metric"),
  metric: v.string(),
  aggregation: metricAggregation,
  metricType: v.optional(dashboardMetricType),
  spaceAggregation: v.optional(dashboardSpaceAggregation),
  filter: v.optional(v.record(v.string(), v.string())),
  groupBy: v.optional(v.array(v.string())),
  legend: v.optional(v.string()),
  resultShape: v.optional(dashboardQueryResultShape),
});
export type DashboardMetricQuery = Infer<typeof dashboardMetricQuery>;

export const dashboardLogQuery = v.object({
  kind: v.literal("log"),
  search: v.string(),
  severity: v.optional(logSeverity),
  filter: v.optional(v.record(v.string(), v.string())),
  groupBy: v.optional(v.array(v.string())),
  resultShape: v.optional(dashboardQueryResultShape),
});
export type DashboardLogQuery = Infer<typeof dashboardLogQuery>;

export const dashboardPromqlQuery = v.object({
  kind: v.literal("promql"),
  query: v.string(),
  legendFormat: v.optional(v.string()),
  minStepSeconds: v.optional(v.number()),
  displayType: v.optional(v.string()),
});
export type DashboardPromqlQuery = Infer<typeof dashboardPromqlQuery>;

/** Provider-native query expression such as ClickHouse SQL. */
export const dashboardRawQuery = v.object({
  kind: v.literal("raw"),
  expression: v.string(),
  displayType: v.optional(v.string()),
});
export type DashboardRawQuery = Infer<typeof dashboardRawQuery>;

export const dashboardStaticQuery = v.object({
  kind: v.literal("static"),
  markdown: v.string(),
});
export type DashboardStaticQuery = Infer<typeof dashboardStaticQuery>;

export const dashboardWidgetQuery = v.union(dashboardMetricQuery, dashboardLogQuery, dashboardPromqlQuery, dashboardRawQuery, dashboardStaticQuery);
export type DashboardWidgetQuery = Infer<typeof dashboardWidgetQuery>;

export const dashboardWidgetLayout = v.object({
  x: v.number(),
  y: v.number(),
  w: v.number(),
  h: v.number(),
});
export type DashboardWidgetLayout = Infer<typeof dashboardWidgetLayout>;

export const dashboardWidget = v.object({
  id: v.string(),
  title: v.string(),
  description: v.optional(v.string()),
  panelType: dashboardPanelType,
  unit: v.optional(v.string()),
  stacked: v.optional(v.boolean()),
  sectionId: v.optional(v.string()),
  tabId: v.optional(v.string()),
  layout: dashboardWidgetLayout,
  query: dashboardWidgetQuery,
});
export type DashboardWidget = Infer<typeof dashboardWidget>;

export const dashboardSectionTab = v.object({
  id: v.string(),
  title: v.string(),
});
export type DashboardSectionTab = Infer<typeof dashboardSectionTab>;

export const dashboardSection = v.object({
  id: v.string(),
  title: v.string(),
  collapsed: v.optional(v.boolean()),
  collapsible: v.optional(v.boolean()),
  tabs: v.array(dashboardSectionTab),
});
export type DashboardSection = Infer<typeof dashboardSection>;

export const dashboardVariableOption = v.object({
  value: v.string(),
  label: v.optional(v.string()),
});
export type DashboardVariableOption = Infer<typeof dashboardVariableOption>;

export const dashboardMetricVariable = v.object({
  type: v.literal("metric"),
  name: v.string(),
  label: v.optional(v.string()),
  includeAll: v.optional(v.boolean()),
  defaultValue: v.optional(v.string()),
  metricType: dashboardMetricType,
  metricNames: v.array(v.string()),
  attributeKey: v.string(),
});
export type DashboardMetricVariable = Infer<typeof dashboardMetricVariable>;

export const dashboardPromqlVariable = v.object({
  type: v.literal("promql"),
  name: v.string(),
  label: v.optional(v.string()),
  includeAll: v.optional(v.boolean()),
  defaultValue: v.optional(v.string()),
  labelName: v.string(),
  match: v.optional(v.string()),
});
export type DashboardPromqlVariable = Infer<typeof dashboardPromqlVariable>;

export const dashboardCustomVariable = v.object({
  type: v.literal("custom"),
  name: v.string(),
  label: v.optional(v.string()),
  includeAll: v.optional(v.boolean()),
  defaultValue: v.optional(v.string()),
  options: v.array(dashboardVariableOption),
});
export type DashboardCustomVariable = Infer<typeof dashboardCustomVariable>;

export const dashboardVariable = v.union(dashboardMetricVariable, dashboardPromqlVariable, dashboardCustomVariable);
export type DashboardVariable = Infer<typeof dashboardVariable>;

export const dashboardSpec = v.object({
  namespace: v.string(),
  name: v.string(),
  description: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  timeRange: v.optional(dashboardTimeRange),
  refreshIntervalSeconds: v.optional(v.number()),
  sections: v.optional(v.array(dashboardSection)),
  variables: v.optional(v.array(dashboardVariable)),
  widgets: v.array(dashboardWidget),
});
export type DashboardSpec = Infer<typeof dashboardSpec>;

export const dashboardResource = v.object({
  id: v.string(),
  immutableId: v.string(),
  namespace: v.string(),
  name: v.string(),
  description: v.union(v.string(), v.null()),
  tags: v.array(v.string()),
  timeRange: dashboardTimeRange,
  refreshIntervalSeconds: v.union(v.number(), v.null()),
  sections: v.array(dashboardSection),
  variables: v.array(dashboardVariable),
  widgets: v.array(dashboardWidget),
  version: v.number(),
  url: v.union(v.string(), v.null()),
});
export type DashboardResource = Infer<typeof dashboardResource>;

export const dashboardChanges = v.object({
  name: v.optional(v.string()),
  description: v.optional(v.union(v.string(), v.null())),
  tags: v.optional(v.array(v.string())),
  timeRange: v.optional(dashboardTimeRange),
  refreshIntervalSeconds: v.optional(v.union(v.number(), v.null())),
  sections: v.optional(v.array(dashboardSection)),
  variables: v.optional(v.array(dashboardVariable)),
  widgets: v.optional(v.array(dashboardWidget)),
  expectedVersion: v.optional(v.number()),
});
export type DashboardChanges = Infer<typeof dashboardChanges>;

export const dashboardResourceType = defineResourceType({
  module: "dashboards",
  label: "Dashboards",
  description: "Saved observability dashboards with sections, variables, and query widgets scoped by namespace",
  spec: dashboardSpec,
  resource: dashboardResource,
  changes: dashboardChanges,
  parent: v.object({ namespace: v.string() }),
  id: dashboardId,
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
    read: ["Read dashboard layouts, variables, and query widgets", "List dashboards in a namespace"],
    write: ["Create dashboards in a namespace", "Update dashboard layouts, variables, and query widgets", "Delete dashboards"],
  },
  requires: {
    create: "write",
    get: "read",
    list: "read",
    update: "write",
    remove: "write",
  },
  operations: {},
});

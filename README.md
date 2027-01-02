# jive-resource-provider-observability

The Jive resource provider for observability platforms. It declares the `metric`, `monitor`, `log`, `dashboard`, and
`trace` resource types, their ID formats, permissions, and custom operations using
[`jive-abstract-resource-provider`](https://www.npmjs.com/package/jive-abstract-resource-provider), and connectors such
as `jive-connector-maple` implement it against `ObservabilityComponentApi`.

## Resource types

| Resource type | Module | ID format | Permissions | Operations |
| --- | --- | --- | --- | --- |
| `metric` | `metrics` | `<namespace>/<name>` | `read`, `ingest` | `ingest`, `ingestBatch`, `query` |
| `monitor` | `monitors` | `<namespace>/<monitor>` | `read`, `write` | `status`, `mute`, `unmute` |
| `log` | `logs` | `<namespace>/<stream>` | `read`, `ingest` | `ingest`, `query` |
| `dashboard` | `dashboards` | `<namespace>/<dashboard>` | `read`, `write` | — |
| `trace` | `traces` | `<namespace>/<trace>` | `read`, `ingest` | `ingestBatch`, `query` |

### ID formats

All IDs are case-sensitive (`ignoresCase: false`) and use `namespace` as their reach segment:

- `namespaceId`: `<namespace>` (`^[a-z0-9][a-z0-9_-]{0,62}$`)
- `metricId`: `<namespace>/<name>` (`name`: `^[A-Za-z][A-Za-z0-9._-]{0,199}$`)
- `monitorId`: `<namespace>/<monitor>` (`monitor`: `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`)
- `logStreamId`: `<namespace>/<stream>` (`stream`: `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`)
- `dashboardId`: `<namespace>/<dashboard>` (`dashboard`: `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`)
- `traceId`: `<namespace>/<trace>` (`trace`: `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`)

### Resource semantics

- **Metrics (`metric`)**: Created implicitly on ingest (`createdIn.readId` answers none, refusing explicit `create` at
  the gate). `ingest` appends samples to a single metric ID; `ingestBatch` sets `authorizeOn: "createdIn"` to authorize
  multi-metric ingestion against `namespaceId`; `query` returns aggregated time-series points (`avg`, `sum`, `min`,
  `max`, `count`, `p95`, `p99`).
- **Monitors (`monitor`)**: Full CRUD lifecycle scoped by `namespaceId` (`createdIn` and `listedIn`) with a
  discriminated `monitorQuery` union (`metric`, `log`, or provider-native `raw` expressions), threshold/operator/window
  settings, and `status`, `mute`, and `unmute` operations.
- **Logs (`log`)**: Created implicitly on ingest (`createdIn.readId` answers none). `ingest` appends structured entries
  (`debug`, `info`, `warn`, `error`, `fatal`) to a log stream; `query` searches and paginates entries with a cursor.
- **Dashboards (`dashboard`)**: Full CRUD lifecycle scoped by `namespaceId` (`createdIn` and `listedIn`) with relative
  or absolute time ranges, auto-refresh intervals, collapsible/tabbed sections, query/PromQL/custom variables, typed
  widgets (`metric`, `log`, `promql`, `raw`, or `static` markdown, with optional `displayType` hints on `promql` and
  `raw` queries for non-timeseries panels such as `hbar`, `stat`, or `table`), and optimistic concurrency via
  `expectedVersion`.
- **Traces (`trace`)**: Created implicitly on ingest (`createdIn.readId` answers none, refusing explicit `create` at
  the gate). `ingestBatch` sets `authorizeOn: "createdIn"` to authorize OTLP-compatible span batches (`internal`,
  `server`, `client`, `producer`, `consumer`) against `namespaceId`; `query` sets `authorizeOn: "createdIn"` to search
  and paginate spans across a namespace by time window (`from`, `to`) with optional `traceId`, `serviceName`, `name`,
  `statusCode`, `hasError`, `minDurationMs`, `maxDurationMs`, `limit`, and `cursor` filters.

Every resource type also declares `permissionCapabilities`: concise, plain-English bullet points for each permission
describing the actions it grants, published in the provider manifest for grant review and inspection.

## Usage

```ts
import {
  observability,
  type ObservabilityComponentApi,
} from "jive-resource-provider-observability";
```

Connectors declare `providers: [observability]` and check their generated Convex `ComponentApi` against
`ObservabilityComponentApi`.

## Developing

```sh
bun install
bun run jive:cicd:build:plan
bun run jive:cicd:build
bun run jive:cicd:audit
bun run validate
```

`jive-resource-provider cicd build` compiles the package, validates the exported provider contract, and writes the
serialized `jive.resourceProvider` metadata into `dist/base/package.json`.

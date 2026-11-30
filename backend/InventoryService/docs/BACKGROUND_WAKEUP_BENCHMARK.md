# Inventory background wakeup benchmark

## Reproduce

Build the two NuGet packages in the library workspace. Run this command from the candidate Inventory worktree.

```bash
scripts/benchmarks/compare-wakeups.sh \
  ../InventoryService-adaptive-baseline "$PWD" ../AdaptiveBackgroundProcessing/artifacts/nuget
```

The baseline worktree is Inventory `288af56d`. The script temporarily includes
the same xUnit harness in each worktree and removes the source after each run.
Use a disposable PostgreSQL instance with `pg_stat_statements` preloaded and a
test role allowed to create databases, roles, and the extension. The harness
uses the normal Inventory test DB endpoint and Kafka at `127.0.0.1:29092`.
Use a dedicated Kafka broker with topic autocreation enabled.

## What is measured

- The three actual Inventory queue workers and listener registrations run during
  healthy idle (32 s) and forced listener outage (36 s). The database remains
  available to workers during the outage. The harness disables its own listener
  role and terminates its PostgreSQL sessions, then restores login.
- A warm Kafka topic serves 20 isolated commits and a 64-event burst with one
  and two worker hosts against the same database. Individual latency is measured
  after the database commit returns and through Kafka ACK. Burst throughput
  includes inserts and waits for all rows to reach Published.
- Queue SQL calls and server execution time come from `pg_stat_statements`
  filters for the three queues and advisory locks. Listener setup, keepalive
  and observer queries are outside those counts. CPU and peak resident memory describe the local .NET test/worker process. PostgreSQL
  sessions are sampled once per second and exclude the observer. Cached
  connections and the dedicated listener are included in total sessions.
- The burst workload targets the Kafka Outbox. Cache and search workers are
  registered for the idle/outage measurements. Meilisearch indexing throughput
  and Valkey invalidation throughput are outside this workload and have
  separate Inventory integration tests.

## Local result — 2026-11-27

PostgreSQL 17, Kafka 4.3.1, .NET 10.0.13. One run per variant, sequentially.

| Metric | Before | After |
|---|---:|---:|
| Healthy idle queue SQL calls (32 s) | 7 | 6 |
| Healthy SQL execution time | 0.114 ms | 0.119 ms |
| Healthy worker-process CPU time | 859 ms | 843 ms |
| Healthy peak RSS | 198.2 MiB | 199.7 MiB |
| Healthy peak PostgreSQL sessions | 4 | 4 |
| Listener outage queue SQL calls (36 s) | 79 | 8 |
| Listener outage SQL execution time | 2.230 ms | 0.540 ms |
| Listener outage worker-process CPU time | 1,680 ms | 996 ms |
| Listener outage peak RSS | 219.6 MiB | 212.9 MiB |
| Listener outage peak PostgreSQL sessions | 3 | 3 |
| Single-host commit → Kafka ACK p50 / p95 / p99 | 10.34 / 13.01 / 16.65 ms | 8.95 / 9.60 / 10.84 ms |
| Two-host commit → Kafka ACK p50 / p95 / p99 | 8.23 / 10.36 / 30.69 ms | 8.11 / 10.36 / 10.52 ms |
| Burst throughput, one host | 109.2 jobs/s | 111.2 jobs/s |
| Burst throughput, two hosts | 163.7 jobs/s | 180.9 jobs/s |
| Job committed during outage → Kafka ACK | 25.48 s | 25.67 s |

Healthy idle already benefited from LISTEN/NOTIFY before this change. The
largest reduction was during listener failure, with approximately 90% fewer
queue SQL calls. In both versions the job committed during the outage reached
Kafka before the listener was restored. A worker already sleeping when the
session drops can wait until its original fallback deadline. After that scan,
the old implementation polled every second while disconnected. The new
implementation keeps the 30-second fallback and rescans promptly when LISTEN
reconnects or work is due. Treat throughput, latency tails, and CPU/RSS as
local observations from one run. These measurements do not establish
production performance, pool checkout waits, network bytes, or thread counts.

## Verification

- The two benchmark runs completed successfully. The standalone NuGet smoke
  app received real notifications directly and through PgBouncer 1.25.2 in
  session pooling mode. The Inventory Docker image built with the local feed.
- The full Inventory suite ran 1,337 tests, with 1,336 passed. The one failure
  was `Warehouse_Put_CoordinateValidation_RejectsMissingNullAndInvalid`
  returning 200 instead of 400. The same failure was reproduced in the
  unmodified baseline with the same PostgreSQL fixture.
- The targeted worker suite passed 52 tests. The Kafka-to-Meilisearch
  end-to-end test passed when run separately and in the final suite.

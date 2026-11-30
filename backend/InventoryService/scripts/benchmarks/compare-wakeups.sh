#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 3 ]]; then
    echo "Usage: $0 BASELINE_WORKTREE CANDIDATE_WORKTREE NUGET_FEED" >&2
    exit 2
fi

benchmark="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/InventoryWakeupBenchmark.cs"
feed="$(realpath "$3")"

run_benchmark() (
    cd "$1"
    scratch="$(mktemp InventoryService/tests/Api.Tests/Integration/WakeupBench.XXXXXX.cs)"
    trap 'rm -f -- "$scratch"' EXIT
    if [[ "$2" == legacy ]]; then
        printf '#define BENCHMARK_LEGACY\n' > "$scratch"
    fi
    cat "$benchmark" >> "$scratch"
    dotnet restore InventoryService.sln --source "$feed" --source https://api.nuget.org/v3/index.json
    dotnet test InventoryService.sln -c Release --no-restore \
        --filter FullyQualifiedName~InventoryWakeupBenchmark --logger 'console;verbosity=detailed'
)

run_benchmark "$1" legacy
run_benchmark "$2" candidate

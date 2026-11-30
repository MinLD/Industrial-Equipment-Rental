#!/usr/bin/env python3
"""Build every imported .NET solution and preserve a log for each result."""
import json
import os
import pathlib
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parents[1]
logs = pathlib.Path('/tmp/dprental-validation')
logs.mkdir(exist_ok=True)
results = []
extra = []
if os.environ.get('DPR_NUGET_FEED'):
    extra = ['-p:RestoreSources=' + os.environ['DPR_NUGET_FEED'],
             '-p:RestoreFallbackFolders=' + str(pathlib.Path.home() / '.nuget/packages')]
for service in json.loads((root / 'deploy/services.json').read_text()):
    path = logs / (service['id'] + '-build.log')
    with path.open('w') as log:
        run = subprocess.run(['dotnet', 'build', service['solution'], '--configuration', 'Release', '--disable-build-servers', '-m:1', '-v', 'minimal', *extra],
                             cwd=root / 'backend' / service['name'], stdout=log, stderr=subprocess.STDOUT)
    results.append({'service': service['id'], 'exit_code': run.returncode, 'log': str(path)})
    print(json.dumps(results[-1]), flush=True)
(logs / 'build-results.json').write_text(json.dumps(results, indent=2) + '\n')
sys.exit(any(r['exit_code'] for r in results))

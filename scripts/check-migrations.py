#!/usr/bin/env python3
"""Check EF model/migration parity using generated local keys; no database changes."""
import argparse
import json
import os
import shutil
from pathlib import Path
import subprocess
import sys

from env import ROOT, read_env

env_file = Path(os.environ.get('DPR_ENV_FILE', ROOT / '.env')).resolve()
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--service', help='Check just one service after a CI matrix build')
args = parser.parse_args()
values = read_env(env_file)
config = json.loads(subprocess.check_output(['docker', 'compose', '--env-file', str(env_file),
                                             '-f', str(ROOT / 'compose.yaml'), 'config', '--format', 'json']))
directory = Path(values['SECRETS_DIR'])
if not directory.is_absolute():
    directory = env_file.parent / directory
secret_paths = {'auth_jwt_private': 'auth-jwt-private.pem', 'auth_jwt_public': 'auth-jwt-public.pem',
                'payment_encryption': 'payment-encryption.b64', 'payment_signing': 'payment-signing-private.b64'}
logs = Path('/tmp/dprental-validation')
logs.mkdir(exist_ok=True)
results = []
ef_tool = os.environ.get('DPR_EF_TOOL') or shutil.which('dotnet-ef') or str(Path.home() / '.dotnet/tools/dotnet-ef')
for service in json.loads((ROOT / 'deploy/services.json').read_text()):
    if args.service and args.service != service['id']:
        continue
    name = service['id'] + '-service'
    if not service['contexts']:
        continue
    environment = {**os.environ, **config['services'][name]['environment']}
    # Migration metadata checks do not require credentials or contact Firebase.
    environment['Auth__Firebase__Enabled'] = 'false'
    for key, value in list(environment.items()):
        if value and value.startswith('/run/secrets/'):
            filename = secret_paths.get(value.rsplit('/', 1)[-1])
            if filename:
                environment[key] = str(directory / filename)
    for context in service['contexts']:
        path = logs / (service['id'] + '-' + context + '-migrations.log')
        with path.open('w') as log:
            startup = service.get('migration_startup', service['project'])
            result = subprocess.run([ef_tool, 'migrations', 'has-pending-model-changes',
                                     '--project', service['domain'], '--startup-project', startup,
                                     '--context', context, '--configuration', 'Release', '--no-build'],
                                    cwd=ROOT / 'backend' / service['name'], env=environment,
                                    stdout=log, stderr=subprocess.STDOUT)
        results.append({'service': service['id'], 'context': context, 'exit_code': result.returncode, 'log': str(path)})
        print(json.dumps(results[-1]), flush=True)
(logs / 'migration-results.json').write_text(json.dumps(results, indent=2) + '\n')
sys.exit(any(result['exit_code'] for result in results))

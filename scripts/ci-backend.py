#!/usr/bin/env python3
"""Build and run a complete service suite on an isolated CI runner with Docker."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile

from env import generate, read_env

root = Path(__file__).resolve().parents[1]
def build_test_environment(service_id, fixture_file):
    values = read_env(fixture_file)
    secrets = Path(values['SECRETS_DIR'])
    connection = 'Host=127.0.0.1;Port=15432;Database=dprental_test;Username=postgres;Password=postgres;Include Error Detail=true'
    if service_id == 'media':
        connection = 'Host=127.0.0.1;Port=5434;Database=mediaservice;Username=mediaservice;Password=mediasecret;Include Error Detail=true'
    environment = {**os.environ,
               'ConnectionStrings__Postgres': connection,
               'ConnectionStrings__IntegrityPostgres': connection.replace('dprental_test', 'integrity_test'),
               'POSTGRESQL_TEST_CONNECTION_STRING': connection,
               'ANALYTICS_TEST_POSTGRES': connection,
               'TEST_POSTGRES_CONNECTION_STRING': connection,
               'BENCH_POSTGRES': connection,
               'TEST_KAFKA_BOOTSTRAP_SERVERS': '127.0.0.1:29092',
               'RENTAL_TEST_KAFKA_BOOTSTRAP_SERVERS': '127.0.0.1:29092',
               'BENCH_KAFKA': '127.0.0.1:29092',
               'TEST_REDIS_CONNECTION_STRING': '127.0.0.1:26379',
               'BENCH_MEILI': 'http://127.0.0.1:7700',
               'BENCH_MEILI_KEY': 'dev_meili_master_key_32_chars_long'}
    if service_id == 'auth':
        environment.update({
            'ASPNETCORE_ENVIRONMENT': 'Development',
            'InternalAuthentication__ApiKey': 'dev-internal-api-key-dprental-2026',
            'MediaService__ApiKey': values['INTERNAL_API_KEY'],
            'Auth__Jwt__Issuer': 'dprental-authservice-dev',
            'Auth__Jwt__Audience': 'dprental-clients',
            'Auth__Jwt__ActiveKeyId': 'ci-auth-v1',
            'Auth__Jwt__Keys__0__KeyId': 'ci-auth-v1',
            'Auth__Jwt__Keys__0__PrivateKeyPem': str(secrets / 'auth-jwt-private.pem'),
            'Auth__Jwt__Keys__0__PublicKeyPem': str(secrets / 'auth-jwt-public.pem'),
            'Auth__AdminBootstrap__CreationKey': values['AUTH_ADMIN_BOOTSTRAP_CREATION_KEY'],
            'Auth__Firebase__Enabled': 'false',
        })
    if service_id == 'catalog':
        environment['MediaService__ApiKey'] = values['INTERNAL_API_KEY']
    return environment


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('service')
    args = parser.parse_args()
    service = next(s for s in json.loads((root / 'deploy/services.json').read_text()) if s['id'] == args.service)
    directory = root / 'backend' / service['name']
    with tempfile.TemporaryDirectory(prefix='dprental-ci-test-') as temporary:
        fixture_file = Path(temporary) / '.env'
        # Fresh disposable keys for tests, never deployment credentials.
        generate(fixture_file)
        environment = build_test_environment(service['id'], fixture_file)
        subprocess.run(['dotnet', 'build', service['solution'], '--configuration', 'Release', '--disable-build-servers', '-m:1'], cwd=directory, env=environment, check=True)
        subprocess.run(['python3', str(root / 'scripts/check-migrations.py'), '--service', service['id']], cwd=root, check=True)
        if service['id'] == 'payment':
            subprocess.run(['docker', 'compose', '-f', str(root / 'deploy/compose.ci.yaml'), 'exec', '-T', 'postgres',
                            'createdb', '-U', 'postgres', 'integrity_test'], check=True)
        for context in service['contexts']:
            subprocess.run([os.environ['DPR_EF_TOOL'], 'database', 'update', '--project', service['domain'],
                            '--startup-project', service.get('migration_startup', service['project']),
                            '--context', context, '--configuration', 'Release', '--no-build'],
                           cwd=directory, env=environment, check=True)
        for project in service['tests']:
            subprocess.run(['dotnet', 'test', project, '--configuration', 'Release', '--no-build', '--no-restore', '-m:1',
                            '--logger', 'trx', '--results-directory', str(root / 'TestResults' / service['id'])], cwd=directory, env=environment, check=True)


if __name__ == '__main__':
    main()

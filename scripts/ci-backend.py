#!/usr/bin/env python3
"""Build and run a complete service suite on an isolated CI runner with Docker."""
import argparse
import json
import os
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('service')
args = parser.parse_args()
service = next(s for s in json.loads((root / 'deploy/services.json').read_text()) if s['id'] == args.service)
directory = root / 'backend' / service['name']
connection = 'Host=127.0.0.1;Port=15432;Database=dprental_test;Username=postgres;Password=postgres;Include Error Detail=true'
environment = {**os.environ,
               'ConnectionStrings__Postgres': connection,
               'ConnectionStrings__IntegrityPostgres': connection.replace('dprental_test', 'integrity_test'),
               'POSTGRESQL_TEST_CONNECTION_STRING': connection,
               'TEST_POSTGRES_CONNECTION_STRING': connection,
               'BENCH_POSTGRES': connection,
               'TEST_KAFKA_BOOTSTRAP_SERVERS': '127.0.0.1:29092',
               'RENTAL_TEST_KAFKA_BOOTSTRAP_SERVERS': '127.0.0.1:29092',
               'BENCH_KAFKA': '127.0.0.1:29092',
               'TEST_REDIS_CONNECTION_STRING': '127.0.0.1:26379',
               'BENCH_MEILI': 'http://127.0.0.1:7700',
               'BENCH_MEILI_KEY': 'dev_meili_master_key_32_chars_long'}
subprocess.run(['dotnet', 'build', service['solution'], '--configuration', 'Release', '--disable-build-servers', '-m:1'], cwd=directory, env=environment, check=True)
subprocess.run(['python3', str(root / 'scripts/check-migrations.py'), '--service', service['id']], cwd=root, check=True)
for project in service['tests']:
    subprocess.run(['dotnet', 'test', project, '--configuration', 'Release', '--no-build', '--no-restore', '-m:1',
                    '--logger', 'trx', '--results-directory', str(root / 'TestResults' / service['id'])], cwd=directory, env=environment, check=True)

#!/usr/bin/env python3
"""Fail on credential files or recognizable private credentials in publishable files."""
from pathlib import Path
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
files = subprocess.run(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], cwd=root, capture_output=True, check=True).stdout.decode().split('\0')
patterns = [re.compile(r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/]{40}'),
            re.compile(r'\bgh[pousr]_[A-Za-z0-9]{36,}\b'),
            re.compile(r'\bgithub_pat_[A-Za-z0-9_]{40,}\b'),
            re.compile(r'\bAKIA[A-Z0-9]{16}\b')]
errors = []
for name in sorted(set(filter(None, files))):
    path = Path(name)
    if not (root / path).is_file():
        continue
    if path.name in ('.env', '.env.local', '.env.production', 'firebase-service-account.json') or path.suffix in ('.pem', '.key', '.dump') or 'secrets' in path.parts:
        errors.append(f'{name}: credential file must not be published')
        continue
    text = (root / path).read_bytes().decode('utf-8', errors='replace')
    if any(pattern.search(text) for pattern in patterns):
        errors.append(f'{name}: recognizable private credential; remove it before publishing')
if errors:
    print('\n'.join(errors))
    sys.exit(1)
print(f'Credential scan passed for {len(set(filter(None, files)))} publishable files. Secret values were not printed.')

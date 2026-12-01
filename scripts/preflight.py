#!/usr/bin/env python3
"""Validate deployment inputs without disclosing values or starting containers."""
import argparse
import base64
import ipaddress
import json
import os
from pathlib import Path
import re
import subprocess
import sys

from env import ROOT, read_env


def validate(path, release=False):
    values = read_env(path)
    for key in ('RELEASE_SHA', 'IMAGE_PREFIX'):
        if key in os.environ:
            values[key] = os.environ[key]
    errors = []
    expected = read_env(ROOT / '.env.example')
    smtp_enabled = values.get('SMTP_ENABLED', 'false').lower()
    if smtp_enabled not in ('true', 'false'):
        errors.append('SMTP_ENABLED: expected true or false')
    for key in expected:
        value = values.get(key, 'false' if key == 'SMTP_ENABLED' else '')
        if key.startswith('SMTP_') and key != 'SMTP_ENABLED' and smtp_enabled == 'false':
            continue
        if key == 'PAYMENT_SEPAY_VA_PARENT_ACCOUNT' and not value:
            continue
        if not release and key == 'RELEASE_SHA':
            continue
        if not value or any(marker in value for marker in ('CHANGE_ME', 'GENERATE_', 'GENERATED_BY_SCRIPT')):
            errors.append(f'{key}: missing configuration')
    for key in ('APP_DOMAIN', 'API_DOMAIN'):
        domain = values.get(key, '')
        if not re.fullmatch(r'[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}', domain) or domain.endswith('.example.com'):
            errors.append(f'{key}: provide your own domain, without https:// or a path')
    if values.get('AUTH_JWT_ISSUER') != 'https://' + values.get('API_DOMAIN', ''):
        errors.append('AUTH_JWT_ISSUER must match https://API_DOMAIN')
    if values.get('PAYMENT_SIGNING_KEY_ID') != 'payment-proof-v1':
        errors.append('PAYMENT_SIGNING_KEY_ID must stay payment-proof-v1; rotation requires retaining old public keys in all proof consumers')
    for key, template in expected.items():
        if template == 'GENERATE_HEX' and not re.fullmatch(r'[0-9a-f]{64}', values.get(key, '')):
            errors.append(f'{key}: expected a generated 32-byte hexadecimal secret')
    if len({values.get(k) for k, v in expected.items() if v == 'GENERATE_HEX'}) != sum(v == 'GENERATE_HEX' for v in expected.values()):
        errors.append('Generated secrets must be distinct')
    if release and not re.fullmatch(r'[0-9a-f]{40}', values.get('RELEASE_SHA', '')):
        errors.append('RELEASE_SHA: expected the full 40-character commit SHA')
    if path.stat().st_mode & 0o077:
        errors.append('Deployment env file must have mode 0600')
    directory = Path(values.get('SECRETS_DIR', './secrets'))
    if not directory.is_absolute():
        directory = path.parent / directory
    for filename in ('auth-jwt-private.pem', 'auth-jwt-public.pem', 'payment-signing-private.b64', 'payment-encryption.b64', 'firebase-service-account.json'):
        if not (directory / filename).is_file():
            errors.append(f'secrets/{filename}: missing file')
    try:
        firebase = json.loads((directory / 'firebase-service-account.json').read_text())
        if firebase.get('type') != 'service_account' or firebase.get('project_id') != values.get('FIREBASE_PROJECT_ID') or not firebase.get('private_key'):
            errors.append('Firebase service account must belong to FIREBASE_PROJECT_ID')
    except (OSError, ValueError):
        pass
    try:
        key = base64.b64decode((directory / 'payment-encryption.b64').read_text().strip(), validate=True)
        if len(key) != 32:
            errors.append('Payment encryption key must contain exactly 32 bytes')
        private = base64.b64decode((directory / 'payment-signing-private.b64').read_text().strip(), validate=True)
        public = subprocess.run(['openssl', 'pkey', '-inform', 'DER', '-pubout', '-outform', 'DER'], input=private, capture_output=True, check=True).stdout
        if base64.b64encode(public).decode() != values.get('PAYMENT_SIGNING_PUBLIC_KEY_BASE64'):
            errors.append('Payment signing private and public keys do not match')
    except (OSError, ValueError, subprocess.CalledProcessError):
        errors.append('Invalid payment key files')
    try:
        network = ipaddress.ip_network(values.get('PRIVATE_NETWORK_CIDR', ''))
        for key in ('GATEWAY_PRIVATE_IP', 'CADDY_PRIVATE_IP'):
            if ipaddress.ip_address(values.get(key, '')) not in network:
                errors.append(f'{key} must be inside PRIVATE_NETWORK_CIDR')
    except ValueError:
        errors.append('Invalid private network address configuration')
    return errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file', type=Path, default=ROOT / '.env')
    parser.add_argument('--release', action='store_true', help='Also require an immutable image SHA')
    args = parser.parse_args()
    if not args.env_file.is_file():
        sys.exit('Env file missing; run python3 scripts/env.py first.')
    problems = validate(args.env_file.resolve(), args.release)
    if problems:
        print('\n'.join('- ' + problem for problem in problems))
        sys.exit(1)
    print('Deployment inputs validated. No secrets printed.')

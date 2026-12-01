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
    dynamic_network_default = expected['PRIVATE_DYNAMIC_CIDR']
    flags = {key: values.get(key, default).lower() for key, default in (
        ('SMTP_ENABLED', 'false'), ('FIREBASE_ENABLED', 'true'), ('RENTAL_CHECKOUT_ENABLED', 'true'))}
    for key, value in flags.items():
        if value not in ('true', 'false'):
            errors.append(f'{key}: expected true or false')
    for key in expected:
        value = values.get(key, flags.get(key, dynamic_network_default if key == 'PRIVATE_DYNAMIC_CIDR' else ''))
        if key.startswith('SMTP_') and key != 'SMTP_ENABLED' and flags['SMTP_ENABLED'] == 'false':
            continue
        if key.startswith('RENTAL_TERMS_') and flags['RENTAL_CHECKOUT_ENABLED'] == 'false':
            continue
        if key in ('ACME_EMAIL', 'PAYMENT_SEPAY_VA_PARENT_ACCOUNT', 'FIREBASE_SERVICE_ACCOUNT_FILE') and not value:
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
    if (email := values.get('ACME_EMAIL')) and not re.fullmatch(r'[A-Za-z0-9.!%_+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', email):
        errors.append('ACME_EMAIL: expected an email address or blank')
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
    for filename in ('auth-jwt-private.pem', 'auth-jwt-public.pem', 'payment-signing-private.b64', 'payment-encryption.b64'):
        if not (directory / filename).is_file():
            errors.append(f'secrets/{filename}: missing file')
    credential_override = values.get('FIREBASE_SERVICE_ACCOUNT_FILE')
    if flags['FIREBASE_ENABLED'] == 'false':
        if credential_override != '/dev/null':
            errors.append('Set FIREBASE_SERVICE_ACCOUNT_FILE=/dev/null when Firebase is disabled')
    else:
        credential = Path(credential_override) if credential_override else directory / 'firebase-service-account.json'
        if not credential.is_absolute():
            credential = path.parent / credential
        if not credential.is_file():
            errors.append('secrets/firebase-service-account.json: missing file')
        else:
            try:
                firebase = json.loads(credential.read_text())
                if not isinstance(firebase, dict) or firebase.get('type') != 'service_account' or firebase.get('project_id') != values.get('FIREBASE_PROJECT_ID') or not firebase.get('private_key'):
                    errors.append('Firebase service account must belong to FIREBASE_PROJECT_ID')
            except (OSError, ValueError):
                errors.append('Firebase service account must be readable JSON')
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
        dynamic = ipaddress.ip_network(values.get('PRIVATE_DYNAMIC_CIDR', dynamic_network_default))
        if not dynamic.subnet_of(network):
            errors.append('PRIVATE_DYNAMIC_CIDR must be inside PRIVATE_NETWORK_CIDR')
        fixed = set()
        for key in ('GATEWAY_PRIVATE_IP', 'CADDY_PRIVATE_IP'):
            address = ipaddress.ip_address(values.get(key, ''))
            if address not in network:
                errors.append(f'{key} must be inside PRIVATE_NETWORK_CIDR')
            if address in dynamic:
                errors.append(f'{key} must be outside PRIVATE_DYNAMIC_CIDR')
            fixed.add(address)
        if len(fixed) != 2:
            errors.append('GATEWAY_PRIVATE_IP and CADDY_PRIVATE_IP must be distinct')
    except (ValueError, TypeError):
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

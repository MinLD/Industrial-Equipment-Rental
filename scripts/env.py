#!/usr/bin/env python3
"""Generate local deployment secrets once, without printing or replacing them."""
import argparse
import base64
import os
from pathlib import Path
import secrets
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def read_env(path):
    values = {}
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        if line.strip() and not line.lstrip().startswith('#'):
            key, sep, value = line.partition('=')
            if not sep or not key.replace('_', '').isalnum():
                raise ValueError(f'Invalid env entry in {path}: {key}')
            values[key] = value
    return values


def generate(output):
    output = output.resolve()
    if output.exists():
        sys.exit(f'{output} already exists. Refusing to replace deployment keys.')
    directory = output.parent / 'secrets'
    if directory.exists():
        sys.exit(f'{directory} already exists. Reuse the existing keys and .env together.')
    os.umask(0o077)
    directory.mkdir(mode=0o700, parents=True)
    subprocess.run(['openssl', 'genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:3072',
                    '-out', str(directory / 'auth-jwt-private.pem')], check=True, capture_output=True)
    subprocess.run(['openssl', 'pkey', '-in', str(directory / 'auth-jwt-private.pem'), '-pubout',
                    '-out', str(directory / 'auth-jwt-public.pem')], check=True, capture_output=True)
    private = subprocess.run(['openssl', 'genpkey', '-algorithm', 'EC', '-pkeyopt', 'ec_paramgen_curve:P-256',
                              '-outform', 'DER'], check=True, capture_output=True).stdout
    # .NET ImportPkcs8PrivateKey requires PKCS#8, not the ECPrivateKey format.
    private = subprocess.run(['openssl', 'pkcs8', '-topk8', '-nocrypt', '-inform', 'DER', '-outform', 'DER'],
                             input=private, check=True, capture_output=True).stdout
    public = subprocess.run(['openssl', 'pkey', '-inform', 'DER', '-pubout', '-outform', 'DER'],
                            input=private, check=True, capture_output=True).stdout
    (directory / 'payment-signing-private.b64').write_text(base64.b64encode(private).decode() + '\n')
    (directory / 'payment-encryption.b64').write_text(base64.b64encode(secrets.token_bytes(32)).decode() + '\n')
    values = read_env(ROOT / '.env.example')
    for key, value in values.items():
        if value == 'GENERATE_HEX':
            values[key] = secrets.token_hex(32)
    values['PAYMENT_SIGNING_PUBLIC_KEY_BASE64'] = base64.b64encode(public).decode()
    values['SECRETS_DIR'] = str(directory)
    # File mounts must be readable by the non-root app UID inside their container.
    # The host directory remains 0700; only explicitly mounted containers see each file.
    for path in directory.iterdir():
        path.chmod(0o444)
    output.write_text('\n'.join(f'{key}={value}' for key, value in values.items()) + '\n')
    output.chmod(0o600)
    print(f'Created {output} and {directory}; no secret values printed.')
    print('Fill the external settings listed in docs/PREPARATION.vi.md, then run scripts/preflight.py.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / '.env')
    args = parser.parse_args()
    generate(args.output)

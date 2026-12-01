import base64
import contextlib
import io
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from env import generate, read_env
from preflight import validate


class DeploymentTests(unittest.TestCase):
    def test_dynamic_network_range_reserves_gateway_and_proxy_addresses(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / '.env'
            with contextlib.redirect_stdout(io.StringIO()):
                generate(target)
            self.assertFalse(any('PRIVATE_DYNAMIC_CIDR' in error for error in validate(target)))
            target.write_text(target.read_text().replace('PRIVATE_DYNAMIC_CIDR=172.29.247.128/25',
                                                       'PRIVATE_DYNAMIC_CIDR=172.29.247.0/25'))
            errors = validate(target)
            for key in ('GATEWAY_PRIVATE_IP', 'CADDY_PRIVATE_IP'):
                self.assertIn(f'{key} must be outside PRIVATE_DYNAMIC_CIDR', errors)

    def test_public_preview_can_start_without_firebase_credentials_or_rental_terms(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / '.env'
            with contextlib.redirect_stdout(io.StringIO()):
                generate(target)
            target.write_text(target.read_text().replace('FIREBASE_ENABLED=true', 'FIREBASE_ENABLED=false')
                              .replace('FIREBASE_SERVICE_ACCOUNT_FILE=', 'FIREBASE_SERVICE_ACCOUNT_FILE=/dev/null')
                              .replace('RENTAL_CHECKOUT_ENABLED=true', 'RENTAL_CHECKOUT_ENABLED=false'))
            errors = validate(target)
            self.assertFalse(any('firebase-service-account.json' in error for error in errors))
            self.assertFalse(any(error.startswith(('RENTAL_TERMS_', 'ACME_EMAIL:')) for error in errors))
            target.write_text(target.read_text().replace('RENTAL_CHECKOUT_ENABLED=false', 'RENTAL_CHECKOUT_ENABLED=true'))
            self.assertTrue(any(error.startswith('RENTAL_TERMS_VERSION:') for error in validate(target)))

    def test_smtp_credentials_follow_enabled_flag(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / '.env'
            with contextlib.redirect_stdout(io.StringIO()):
                generate(target)
            disabled = validate(target)
            self.assertFalse(any(error.startswith('SMTP_') for error in disabled))
            target.write_text(target.read_text().replace('SMTP_ENABLED=false', 'SMTP_ENABLED=true'))
            enabled = validate(target)
            self.assertTrue(any(error.startswith('SMTP_HOST:') for error in enabled))
            self.assertTrue(any(error.startswith('SMTP_PASSWORD:') for error in enabled))
            target.write_text(target.read_text().replace('SMTP_ENABLED=true', 'SMTP_ENABLED=invalid'))
            self.assertTrue(any(error.startswith('SMTP_ENABLED:') for error in validate(target)))

    def test_ci_uses_disposable_auth_keys_and_service_fixture_endpoints(self):
        spec = importlib.util.spec_from_file_location('ci_backend', ROOT / 'scripts/ci-backend.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with tempfile.TemporaryDirectory() as directory:
            fixture = Path(directory) / '.env'
            with contextlib.redirect_stdout(io.StringIO()):
                generate(fixture)
            auth = module.build_test_environment('auth', fixture)
            self.assertTrue(Path(auth['Auth__Jwt__Keys__0__PrivateKeyPem']).is_file())
            self.assertTrue(auth['Auth__Jwt__Keys__0__PrivateKeyPem'].startswith(directory))
            self.assertEqual(auth['Auth__Jwt__ActiveKeyId'], auth['Auth__Jwt__Keys__0__KeyId'])
            self.assertEqual(auth['Auth__Firebase__Enabled'], 'false')
            self.assertEqual(len(auth['Auth__AdminBootstrap__CreationKey']), 64)
            analytics = module.build_test_environment('analytics', fixture)
            self.assertEqual(analytics['ANALYTICS_TEST_POSTGRES'], analytics['ConnectionStrings__Postgres'])
            media = module.build_test_environment('media', fixture)
            self.assertIn('Port=5434;', media['ConnectionStrings__Postgres'])
            self.assertIn('Database=mediaservice;', media['ConnectionStrings__Postgres'])
            catalog = module.build_test_environment('catalog', fixture)
            self.assertEqual(catalog['MediaService__ApiKey'], read_env(fixture)['INTERNAL_API_KEY'])

    def test_generation_creates_distinct_keys_and_cannot_replace_existing_keys(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / '.env'
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                generate(target)
            values = read_env(target)
            secret = values['POSTGRES_PASSWORD']
            self.assertNotIn(secret, output.getvalue())
            self.assertEqual(len(secret), 64)
            self.assertNotEqual(secret, values['PAYMENT_RENTAL_API_KEY'])
            self.assertNotEqual(values['PAYMENT_RENTAL_API_KEY'], values['PAYMENT_INTEGRITY_API_KEY'])
            self.assertEqual(target.stat().st_mode & 0o777, 0o600)
            encryption = base64.b64decode((Path(directory) / 'secrets/payment-encryption.b64').read_text())
            self.assertEqual(len(encryption), 32)
            self.assertTrue(any('firebase-service-account.json' in error for error in validate(target)))
            self.assertFalse(any('do not match' in error or 'Invalid payment key' in error for error in validate(target)))
            original = target.read_bytes()
            with self.assertRaises(SystemExit):
                generate(target)
            self.assertEqual(target.read_bytes(), original)

    def test_image_plan_covers_all_api_migration_and_integrity_images(self):
        plan = json.loads(subprocess.check_output([sys.executable, ROOT / 'scripts/image-plan.py']))['include']
        ids = [image['id'] for image in plan]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(ids), 23)
        self.assertIn('notification', ids)
        self.assertIn('review', ids)
        self.assertIn('analytics', ids)
        self.assertIn('payment-integrity', ids)
        self.assertIn('payment-migrator', ids)
        for image in plan:
            self.assertTrue((ROOT / image['dockerfile']).is_file())
            if image['project']:
                self.assertTrue((ROOT / image['context'] / image['project']).is_file())


if __name__ == '__main__':
    unittest.main()

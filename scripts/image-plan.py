#!/usr/bin/env python3
"""Print the immutable application image matrix used by the release workflow."""
import json
from pathlib import Path
root = Path(__file__).resolve().parents[1]
matrix = []
for service in json.loads((root / 'deploy/services.json').read_text()):
    item = dict(id=service['id'], context='backend/' + service['name'], dockerfile='deploy/Dockerfile.dotnet',
                project=service['project'], domain=service['domain'], dll=service['dll'], target='runtime')
    matrix.append(item)
    if service['domain']:
        matrix.append({**item, 'id': service['id'] + '-migrator', 'target': 'migrator',
                       'project': service.get('migration_startup', service['project'])})
matrix.append(dict(id='payment-integrity', context='backend/PaymentService', dockerfile='deploy/Dockerfile.dotnet',
                   project='PaymentService/src/IntegrityHost/PaymentService.IntegrityHost.csproj',
                   domain='', dll='PaymentService.IntegrityHost.dll', target='runtime'))
matrix.append(dict(id='frontend', context='frontend', dockerfile='frontend/Dockerfile', project='', domain='', dll='', target='runtime'))
print(json.dumps({'include': matrix}))

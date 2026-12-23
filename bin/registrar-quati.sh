#!/usr/bin/env bash
set -euo pipefail
set +x
casa="$(cd "$(dirname "$0")/.." && pwd)"
quati="${1:?Informe o diretório do Quati como argumento}"
[[ -f "$quati/bin/register-oidc-client" ]] || { echo "Diretório do Quati incorreto." >&2; exit 1; }
cd "$casa"
php bin/verificar.php
CASAPLANEJADA_OIDC_SECRET=$(php -r '$data=json_decode(file_get_contents("var/config.json"),true,8,JSON_THROW_ON_ERROR); echo $data["secret"];')
export CASAPLANEJADA_OIDC_SECRET
cd "$quati"
exec php bin/register-oidc-client "$casa/var/client.json"

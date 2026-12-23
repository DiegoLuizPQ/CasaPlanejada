#!/usr/bin/env bash
# Primeira instalação no Hestia, como goootech. Nunca recebe segredos na linha de comando.
set +x
set -Eeuo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
domain=casaplanejada.goootech.net
web=/home/goootech/web/$domain
site=$web/public_html
app=$web/private/casaplanejada
quati=/home/goootech/web/quati.goootech.net/public_html
branch=feature/quati-casaplanejada-sso
target=20d732d8957578041b6029b786c4e3f6740e349b
previous=421f2291c461c191e3ca0edfcb653901e523ef5b
base=c12521c2483a2cf3017b7439dd37f10a0efbf054
stop() { echo "INTERROMPIDO: $*" >&2; exit 1; }
qgit() { git -C "$quati" "$@"; }
test "$(id -un)" = goootech || stop 'Execute como goootech.'
cd "$app"
[[ $(pwd -P) == "$app" && -d $site && ! -L $site && -w $site ]] || stop 'Confira as pastas do Hestia.'
[[ $(git rev-parse HEAD) == "${1:?Informe o commit validado}" && -z $(git status --porcelain) ]] || stop 'Clone do CasaPlanejada divergente.'
exec 9>"$web/private/.casa-install.lock"
flock -n 9 || stop 'Instalação em andamento.'
[[ -f $quati/bin/register-oidc-client && -f $quati/oidc/vendor/autoload.php ]] || stop 'Quati não localizado.'
case "$(qgit remote get-url origin)" in
    git@github.com:DiegoLuizPQ/Quati.git|ssh://git@ssh.github.com:443/DiegoLuizPQ/Quati.git) ;;
    *) stop 'Confira a origem SSH do Quati.' ;;
esac
old=$(qgit rev-parse HEAD)
oldbranch=$(qgit branch --show-current)
echo "Quati atual $old. CasaPlanejada $1."
qgit diff --quiet && qgit diff --cached --quiet || stop 'Há mudanças locais no Quati.'
qgit fetch --no-tags origin "refs/heads/$branch:refs/remotes/origin/$branch"
[[ $(qgit rev-parse "origin/$branch") == "$target" && $(qgit rev-parse "$target^") == "$previous" && $(qgit rev-parse "$previous^") == "$base" ]] || stop 'Versão remota do Quati divergente.'
files=(README.md backend/src/Release.php config/oidc-trusted-clients.php docs/security/official-sso.md tests/TrustedOidcClientsTest.php)
next=$target
if qgit diff --quiet "$old" "$target" -- "${files[@]}"; then
    next=$old
elif qgit diff --quiet "$old" "$previous" -- "${files[@]}"; then
    base=$previous
elif ! qgit diff --quiet "$old" "$base" -- "${files[@]}"; then
    stop 'Há outra versão da política ou dos arquivos do Quati. Informe apenas o SHA.'
fi
for item in "$site"/* "$site"/.[!.]* "$site"/..?*; do
    [[ -e "$item" || -L "$item" ]] || continue
    case "$(basename "$item")" in
        .well-known|.well-known.*) continue ;;
        index.html|robots.txt|favicon.ico) [[ -f $item && ! -L $item ]] || stop 'Arquivo inicial inesperado.' ;;
        *) stop "public_html não está vazio. Conferir $(basename "$item") antes da publicação." ;;
    esac
done
php -r 'exit(PHP_VERSION_ID >= 80300 && extension_loaded("pdo_mysql") ? 0 : 1);' || stop 'Requer PHP 8.3+ com pdo_mysql.'
curl -fsS --max-time 20 -o /dev/null "https://$domain/index.html" 2>/dev/null ||
    curl -sS --max-time 20 -o /dev/null "https://$domain/"
echo '[1/5] Dependências e arquivos privados'
composer install --no-dev --prefer-dist --no-interaction --no-plugins --no-scripts --optimize-autoloader
composer check-platform-reqs --no-dev --no-plugins
if [[ ! -e var/config.json && ! -e var/client.json ]]; then
    php bin/configurar.php "https://$domain"
fi
[[ -f var/config.json && -f var/client.json && ! -L var && ! -L var/config.json && ! -L var/client.json ]] || stop 'Configuração parcial. Não gere outro segredo.'
mkdir -p var/sessions
chmod 700 var var/sessions
chmod 600 var/client.json var/config.json
backup=$(mktemp -d "$web/private/casa-before.XXXXXXXX")
echo "Resguardo: $backup"
printf '%s\n' "$old" > "$backup/quati.sha"
printf '%s\n' "$oldbranch" > "$backup/quati.branch"
stage=$backup/stage
mkdir -p "$stage/oidc" "$backup/original" "$backup/retirado"
cp -R public/assets public/favicon.ico "$stage/"
for ext in css js; do
    digest=$(sha256sum "public/assets/site.$ext" | cut -d' ' -f1)
    cp "public/assets/site.$ext" "$stage/assets/site.$digest.$ext"
done
# A raiz padrão serve apenas recursos públicos e pontos de entrada sem credenciais.
for page in public/*.php public/oidc/*.php; do
    file=${page#public/}
    printf "<?php\nrequire '%s/%s';\n" "$app" "$page" > "$stage/$file"
    php -l "$stage/$file" >/dev/null
done
find "$stage" -type d -exec chmod 755 {} +
find "$stage" -type f -exec chmod 644 {} +
echo '[2/5] Preparação da confiança sem modificar a instalação ativa'
if [[ $next != "$old" ]] && ! qgit diff --quiet "$base" "$old"; then
    # Se a VM contém a versão do cancelamento do Mutum, preserve seus arquivos.
    # Compor apenas o delta do SSO em checkout temporário, sem push nem troca da branch existente.
    qgit worktree add --detach "$backup/preparo" "$old"
    git -C "$backup/preparo" -c user.name='Implantacao Goootech' -c user.email='deploy@localhost' cherry-pick -x "$base..$target"
    next=$(git -C "$backup/preparo" rev-parse HEAD)
    qgit branch "deploy/casaplanejada-${backup##*.}" "$next"
    qgit worktree remove "$backup/preparo"
fi
qgit diff --quiet "$next" "$target" -- "${files[@]}" || stop 'Política final inesperada.'
qgit diff --quiet "$old" "$next" -- . ':(exclude)README.md' ':(exclude)backend/src/Release.php' ':(exclude)config/oidc-trusted-clients.php' ':(exclude)docs/security/official-sso.md' ':(exclude)tests/TrustedOidcClientsTest.php' || stop 'Mudança fora do escopo.'
echo '[3/5] Registro do cliente, sem substituir credenciais'
status=0
php bin/conferir-registro.php "$quati" || status=$?
case $status in
  3) bash bin/registrar-quati.sh "$quati" >"$backup/registro.log" 2>&1 || stop 'Falha no cadastro. Não compartilhe o log bruto.'
     php bin/conferir-registro.php "$quati" ;;
  0) php bin/verificar.php ;;
  *) stop 'Registro incompatível ou indisponível.' ;;
esac
published=()
php bin/conferir-registro.php "$quati" --grant-avatar
php bin/conferir-registro.php "$quati" --require-avatar
switched=0
restore() {
    local rc=$?
    trap - EXIT
    set +e
    echo "Falha na publicação. Restaurando arquivos. Registro e segredos preservados em área privada." >&2
    for item in "${published[@]}"; do mv -T "$site/$item" "$backup/retirado/$item" || echo "Confira $item"; done
    for item in index.html favicon.ico; do
        if [[ -f $backup/original/$item && ! -e $site/$item ]]; then mv "$backup/original/$item" "$site/$item"; fi
    done
    if [[ $switched == 1 && $(qgit rev-parse HEAD) == "$next" ]]; then
        if [[ -n $oldbranch && $(qgit rev-parse "refs/heads/$oldbranch") == "$old" ]]; then
            qgit switch "$oldbranch"
        else
            qgit switch --detach "$old"
        fi
    fi
    echo "Quati após tentativa: $(qgit rev-parse HEAD). Resguardo: $backup"
    exit "$rc"
}
echo '[4/5] Ativação do Quati e publicação do CasaPlanejada'
[[ $(qgit rev-parse HEAD) == "$old" ]] && qgit diff --quiet && qgit diff --cached --quiet || stop 'Quati mudou durante a instalação.'
trap restore EXIT
if [[ $next != "$old" ]]; then
    qgit switch --detach "$next"
    switched=1
fi
(cd "$quati" && php bin/check-oidc-trust)
for item in index.html favicon.ico; do
    if [[ -f $site/$item ]]; then mv "$site/$item" "$backup/original/"; fi
done
for item in assets favicon.ico oidc foto.php entrar.php sair.php estado.php fontes.php manifest.php index.php; do
    [[ ! -e $site/$item && ! -L $site/$item ]] || stop "Conflito na publicação de $item."
    mv -T "$stage/$item" "$site/$item"
    published+=("$item")
done
echo '[5/5] HTTPS, versão pública, sessão anônima e início de login'
php bin/testar-site.php
trap - EXIT
echo "PUBLICADO | CasaPlanejada $(cat VERSION.txt) | Quati $(qgit rev-parse HEAD) | $backup"
echo "Pendente: entrar no navegador, conferir o perfil, sair e entrar outra vez."

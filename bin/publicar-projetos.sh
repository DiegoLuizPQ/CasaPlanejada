#!/usr/bin/env bash
# Uma execução, duas etapas coordenadas. Não há push nem merge no servidor.
set +x
set -Eeuo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
web=/home/goootech/web/casaplanejada.goootech.net
app=$web/private/casaplanejada
site=$web/public_html
q=/home/goootech/web/quati.goootech.net/public_html
base=e86c50fe5a06865ba6d68dd97bf706e53fc07b1c
qb=feature/quati-casaplanejada-sso
qbase=20d732d8957578041b6029b786c4e3f6740e349b
nav=761494dde799ed7ab6bb5fd9c40fbb72aa9211f6
qt=122dc70bae67889cf3e91b9decbb7ab60aabdd04
to=$1
stop() { echo "INTERROMPIDO | $*" >&2; exit 1; }
trap 'echo "Falha na linha $LINENO" >&2' ERR
qgit() { git -C "$q" "$@"; }
clean() {
    [[ -z $(git status --porcelain) ]] && qgit diff --quiet && qgit diff --cached --quiet || stop 'Há mudanças locais.'
}
origin() {
    case "$(git -C "$1" remote get-url origin)" in
        "git@github.com:DiegoLuizPQ/$2.git"|"ssh://git@ssh.github.com:443/DiegoLuizPQ/$2.git") ;;
        *) stop "Origem SSH de $2 divergente." ;;
    esac
}
cd "$app"
[[ $(id -un) == goootech && $(pwd -P) == "$app" && $(realpath "$q") == "$q" && -d $site/assets && ! -L $site && ! -L $site/assets ]] || stop 'Verifique usuário e caminhos.'
exec 9>"$web/private/.casa-install.lock"
flock -n 9 || stop 'Há outra publicação em andamento.'
origin "$app" CasaPlanejada
origin "$q" Quati
old=$(qgit rev-parse HEAD)
echo "[1/5] CasaPlanejada $(git rev-parse HEAD) | Quati $old"
[[ $to =~ ^[0-9a-f]{40}$ && $(git rev-parse "$to^") == "$base" && $(git show "$to:VERSION.txt") == 1.1.0 ]] || stop 'Destino inválido.'
files=(frontend/templates/_account-navigation.html.twig frontend/templates/_icons.html.twig tests/e2e/account-responsive.spec.mjs backend/src/Release.php docs/responsive-navigation.md config/oidc-trusted-clients.php backend/src/Service/TrustedOidcClients.php oidc/modules/quati/src/Continuity.php tests/TrustedOidcClientsTest.php)
if [[ ${2:-} == --conferir ]]; then
    [[ $(git rev-parse HEAD) == "$to" && $(cat VERSION.txt) == 1.1.0 && $(qgit rev-parse HEAD~2) == 107bddb* ]] || stop 'Commits publicados divergentes.'
    clean
    qgit diff --quiet "$old" "$qt" -- "${files[@]}" || stop 'Conteúdo da atualização do Quati divergente.'
    exclude=()
    for f in "${files[@]}"; do exclude+=(":(exclude)$f"); done
    qgit diff --quiet HEAD~2 HEAD -- . "${exclude[@]}" || stop 'Arquivos extras modificados no Quati.'
    [[ -f var/projects.sqlite && ! -L var/projects.sqlite && $(stat -c %a var/projects.sqlite) == 600 ]] || stop 'SQLite privado inválido.'
    php -r '$db=new PDO("sqlite:var/projects.sqlite"); exit($db->query("PRAGMA quick_check")->fetchColumn()==="ok" ? 0 : 1);'
    (cd "$q" && php bin/check-oidc-trust)
    php bin/conferir-registro.php "$q" --require-session
    php bin/verificar.php
    php bin/testar-site.php
    echo "VALIDACAO_FINAL_OK | CasaPlanejada $to | Quati $old"
    exit 0
fi
[[ $# == 1 ]] || stop 'Parâmetros inválidos.'
[[ $(git rev-parse HEAD) == "$base" && $(cat VERSION.txt) == 1.0.3 && $old == 107bddb* ]] || stop 'Estado inicial divergente.'
clean
for f in index.php estado.php entrar.php foto.php sair.php oidc/callback.php; do
    [[ ! -L $site/$f ]] && printf "<?php\nrequire '%s/public/%s';\n" "$app" "$f" | cmp -s - "$site/$f" || stop "Entrada Hestia divergente em $f"
done
for f in var var/sessions var/config.json var/client.json; do
    [[ -O $f && ! -L $f ]] || stop "Confira $f"
done
[[ -d var/sessions && -w var && -w var/sessions ]] || stop 'Pasta privada indisponível.'
php -r 'exit(PHP_VERSION_ID >= 80300 && extension_loaded("pdo_sqlite") && extension_loaded("pdo_mysql") ? 0 : 1);' || stop 'Confira PHP 8.3+, pdo_sqlite e pdo_mysql na CLI e no FPM.'
(cd "$q" && php bin/oidc-continuity --check) | php -r '
$r=json_decode(stream_get_contents(STDIN),true);
exit(($r["enabled"]??false) === true && ($r["schema_ready"]??false) === true ? 0 : 1);' || stop 'Continuidade central ou esquema inativo. Não alterei flags nem migrações.'
(cd "$q" && php bin/check-oidc-trust)
php bin/conferir-registro.php "$q" --require-avatar
php bin/testar-site.php
qgit fetch --no-tags origin "refs/heads/$qb:refs/remotes/origin/$qb"
[[ $(qgit rev-parse "origin/$qb") == "$qt" && $(qgit rev-parse "$qt^") == "$nav" && $(qgit rev-parse "$nav^") == "$qbase" ]] || stop 'Destino remoto do Quati divergente.'
qgit diff --quiet "$old" "$qbase" -- "${files[@]}" || stop 'Quati local diferente nos arquivos de destino.'
backup=$(mktemp -d "$web/private/projetos-before.XXXXXXXX")
echo "Resguardo privado $backup"
printf '%s\n' "$base" "$old" > "$backup/commits"
mkdir -p "$backup/var" "$backup/app" "$backup/bin" "$backup/public/assets"
ln -s "$app/var/config.json" "$app/var/client.json" "$backup/var/"
cleanup() {
    rm -f "$backup/var/config.json" "$backup/var/client.json"
}
trap cleanup EXIT
echo '[2/5] Preparação privada, banco e recursos'
for file in bin/conferir-registro.php bin/testar-site.php bin/projetos.php app/Projects.php app/Quati.php app/core.php; do
    git show "$to:$file" > "$backup/$file"
    php -l "$backup/$file" >/dev/null
done
for file in public/index.php public/estado.php public/foto.php app/projects-view.php; do
    git show "$to:$file" | php -l >/dev/null
done
registry() { php "$backup/bin/conferir-registro.php" "$q" "$1"; }
[[ $(registry --avatar-state) == avatar ]] || stop 'Escopos iniciais divergentes.'
php -r 'require "vendor/autoload.php"; require $argv[1]."/app/Quati.php";
try { $c=json_decode(file_get_contents("var/config.json"),true); $s=[]; (new Quati($c))->start($s); }
catch (Throwable $e) {exit(1);}' "$backup" || stop 'Descoberta HTTPS sem continuidade ou indisponível.'
db=$app/var/projects.sqlite
[[ ! -L $db ]] || stop 'Destino SQLite inesperado.'
if [[ -e $db ]]; then
    [[ -f $db && -O $db && $(stat -c %a "$db") == 600 ]] || stop 'Confira o SQLite existente.'
    php -r '$d=new PDO("sqlite:".$argv[1]); $d->exec("VACUUM INTO ".$d->quote($argv[2]));' "$db" "$backup/projects-before.sqlite"
    cp "$backup/projects-before.sqlite" "$backup/var/projects.sqlite"
fi
php "$backup/bin/projetos.php"
if [[ ! -e $db ]]; then
    mv -nT "$backup/var/projects.sqlite" "$db"
    [[ ! -e $backup/var/projects.sqlite ]] || stop 'Conflito criando SQLite.'
fi
for ext in css js; do
    src="$backup/public/assets/site.$ext"
    git show "$to:public/assets/site.$ext" > "$src"
    dst="$site/assets/site.$(sha256sum "$src" | cut -d' ' -f1).$ext"
    [[ ! -L $dst ]] || stop 'Link inesperado em assets.'
    if [[ ! -e $dst ]]; then
        install -m 0644 "$src" "$backup/new-$ext"
        mv -nT "$backup/new-$ext" "$dst"
    fi
    [[ -f $dst ]] && cmp -s "$src" "$dst" || stop "Conflito em site.$ext"
done
php "$backup/bin/testar-site.php" --recursos
qgit worktree add --detach "$backup/quati" "$old"
git -C "$backup/quati" -c user.name='Implantacao Goootech' -c user.email='deploy@localhost' cherry-pick -x "$nav" "$qt"
next=$(git -C "$backup/quati" rev-parse HEAD)
qgit branch "deploy/projetos-${backup##*.}" "$next"
qgit worktree remove "$backup/quati"
qgit diff --quiet "$next" "$qt" -- "${files[@]}" || stop 'Quati preparado divergente.'
exclude=()
for f in "${files[@]}"; do exclude+=(":(exclude)$f"); done
qgit diff --quiet "$old" "$next" -- . "${exclude[@]}" || stop 'Diferenças fora do escopo no Quati.'
echo "Quati local previsto $next | MFA preservado"
printf '%s\n' "$next" > "$backup/quati-next"
refresh() {
    (cd "$q" && php bin/console cache:clear --no-interaction) >>"$backup/cache.log" 2>&1
}
restore() {
    local rc=$? ok=1
    trap - EXIT ERR TERM INT
    set +e
    echo 'Falha na ativação. Recuperando versões e escopo anteriores.'
    if [[ $(git rev-parse HEAD) == "$to" ]]; then git switch --detach "$base" || ok=0; fi
    if [[ $(qgit rev-parse HEAD) == "$next" ]]; then
        qgit switch --detach "$old" || ok=0
        refresh || ok=0
    fi
    registry --remove-session || ok=0
    if [[ $ok == 1 && $(git rev-parse HEAD) == "$base" && $(qgit rev-parse HEAD) == "$old" && $(registry --avatar-state) == avatar ]] &&
        (cd "$q" && php bin/check-oidc-trust) && php bin/testar-site.php; then
        echo 'RECUPERACAO_CONFIRMADA | Projetos preservados.'
    else
        echo "ATENÇÃO | Recuperação não confirmada. Resguardo $backup"
    fi
    cleanup
    exit "$rc"
}
clean
[[ $(git rev-parse HEAD) == "$base" && $(qgit rev-parse HEAD) == "$old" && $(registry --avatar-state) == avatar ]] || stop 'Estado inicial mudou.'
echo '[3/5] Quati 0.1.42 e permissão de sessão do CasaPlanejada'
trap restore EXIT
trap 'exit 143' TERM INT
registry --grant-session
qgit switch --detach "$next"
refresh || stop 'Falha ao atualizar cache do Quati.'
(cd "$q" && php bin/console lint:twig frontend/templates/_account-navigation.html.twig frontend/templates/_icons.html.twig) >>"$backup/cache.log" 2>&1 || stop 'Templates inválidos.'
(cd "$q" && php bin/check-oidc-trust)
registry --require-session
echo '[4/5] CasaPlanejada 1.1.0'
git switch --detach "$to"
php bin/projetos.php
php bin/verificar.php
echo '[5/5] Disco, HTTPS, recursos, foto e OIDC'
[[ $(php -r 'require "app/core.php"; echo VERSION;') == 1.1.0 ]] || stop 'Versão local divergente.'
php bin/testar-site.php --publicacao
clean
[[ $(git rev-parse HEAD) == "$to" && $(qgit rev-parse HEAD) == "$next" ]] || stop 'HEAD alterado.'
trap - EXIT TERM INT
cleanup
echo "PUBLICACAO_CONFIRMADA | CasaPlanejada $to | Quati $next | Resguardo $backup"

#!/usr/bin/env bash
# Executar a partir do objeto Git conferido, como goootech, sem segredos em argumentos.
set +x
set -Eeuo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
web=/home/goootech/web/casaplanejada.goootech.net
site=$web/public_html
app=$web/private/casaplanejada
q=/home/goootech/web/quati.goootech.net/public_html
base=a96caa946992a5ec5709c1ccb84905c0bda4bf50
prior=81e6ed5d838f5ba35d443d88d076f98da68be54f
menu=eeda8b2e7aece7e4099488bee3443cae8d7d5dc1
to=${1:?SHA do CasaPlanejada ausente}
qb=feature/quati-casaplanejada-sso
qbase=421f2291c461c191e3ca0edfcb653901e523ef5b
qt=20d732d8957578041b6029b786c4e3f6740e349b
stop() { echo "INTERROMPIDO: $*" >&2; exit 1; }
qgit() { git -C "$q" "$@"; }
trap 'echo "Falha na linha $LINENO. Envie somente o resumo sem credenciais." >&2' ERR
cd "$app"
[[ $(id -un) == goootech && $(pwd -P) == "$app" && -d $site && ! -L $site && ! -L $site/assets ]] || stop 'Ambiente inesperado.'
exec 9>"$web/private/.casa-install.lock"
flock -n 9 || stop 'Publicação em andamento.'
[[ $to =~ ^[0-9a-f]{40}$ && $(git rev-parse "$to^") == "$prior" && $(git rev-parse "$prior^") == "$menu" && $(git rev-parse "$menu^") == "$base" ]] || stop 'Destino divergente.'
[[ $(git show "$to:VERSION.txt") == 1.0.3 ]] || stop 'VERSION.txt do destino divergente.'
git diff --quiet "$menu" "$to" -- app public composer.json composer.lock ':(exclude)app/core.php' || stop 'O conteúdo da aplicação mudou.'
head=$(git rev-parse HEAD)
old=$(qgit rev-parse HEAD)
echo "Antes | CasaPlanejada $head | Quati $old"
verify_disk() {
    local commit=$1 expected=$2 actual
    [[ $(git rev-parse HEAD) == "$commit" ]] || stop 'HEAD não corresponde ao commit solicitado.'
    for f in VERSION.txt app/core.php app/Quati.php public/index.php public/estado.php public/entrar.php; do
        [[ ! -L $f ]] && git show "$commit:$f" | cmp -s - "$f" || stop "Disco divergente em $f"
    done
    actual=$(php -d opcache.enable_cli=0 -r 'require "app/core.php"; echo VERSION;')
    echo "LOCAL | HEAD=$commit Git=$(git show "$commit:VERSION.txt") disco=$(cat VERSION.txt) PHP-CLI=$actual"
    [[ $actual == "$expected" && $(cat VERSION.txt) == "$expected" ]] || stop 'Versão local incorreta.'
}
verify_disk "$base" 1.0.1
version=$(cat VERSION.txt)
live=$(curl -fsS --max-time 20 https://casaplanejada.goootech.net/estado.php |
    php -r '$v=json_decode(stream_get_contents(STDIN),true)["version"]??""; echo preg_match("/^[0-9]+[.][0-9]+[.][0-9]+$/D",$v)?$v:"indefinida";')
echo "Versão Git $(git show HEAD:VERSION.txt) | arquivo $version | site $live"
[[ $head == "$base" && $version == 1.0.1 && $live == 1.0.1 ]] || stop 'Versão de origem divergente. Nenhuma publicação iniciada.'
[[ -z $(git status --porcelain) ]] || stop 'Alterações locais no CasaPlanejada.'
qgit diff --quiet && qgit diff --cached --quiet || stop 'Alterações locais no Quati.'
case "$(qgit remote get-url origin)" in
    git@github.com:DiegoLuizPQ/Quati.git|ssh://git@ssh.github.com:443/DiegoLuizPQ/Quati.git) ;;
    *) stop 'Origem SSH do Quati divergente.' ;;
esac
[[ ! -e $site/foto.php && ! -L $site/foto.php ]] || stop 'Já existe foto.php.'
for page in index.php estado.php entrar.php; do
    [[ ! -L $site/$page ]] && printf "<?php\nrequire '%s/public/%s';\n" "$app" "$page" | cmp -s - "$site/$page" || stop "Entrada do Hestia divergente em $page"
done
for f in site.js site.css; do
    [[ ! -L $site/assets/$f ]] && cmp -s "public/assets/$f" "$site/assets/$f" || stop "Recurso diferente do Git: $f"
done
# A versão 1.0.1 do conferidor rejeita o escopo da foto. Usar o conferidor do destino.
php bin/testar-site.php
qgit fetch --no-tags origin "refs/heads/$qb:refs/remotes/origin/$qb"
[[ $(qgit rev-parse "origin/$qb") == "$qt" && $(qgit rev-parse "$qt^") == "$qbase" ]] || stop 'Commit remoto do Quati divergente.'
files=(README.md backend/src/Release.php config/oidc-trusted-clients.php docs/security/official-sso.md tests/TrustedOidcClientsTest.php)
qgit diff --quiet "$old" "$qbase" -- "${files[@]}" || stop 'Política de origem do Quati diferente da esperada.'
backup=$(mktemp -d "$web/private/menu-before.XXXXXXXX")
echo "Resguardo privado: $backup"
printf '%s\n' "$head" "$old" > "$backup/commits"
cbefore=$(git branch --show-current)
qbefore=$(qgit branch --show-current)
printf '%s\n' "$cbefore" "$qbefore" > "$backup/branches"
cp -p "$site/assets/site.css" "$site/assets/site.js" "$backup/"
mkdir -p "$backup/bin"
mkdir "$backup/var"
ln -s "$app/var/config.json" "$app/var/client.json" "$backup/var/"
cleanup_links() { unlink "$backup/var/client.json"; unlink "$backup/var/config.json"; }
trap cleanup_links EXIT
git show "$to:bin/conferir-registro.php" > "$backup/bin/conferir-registro.php"
registry() { php "$backup/bin/conferir-registro.php" "$q" "$1"; }
initial=$(registry --avatar-state)
[[ $initial == basic || $initial == avatar ]] || stop 'Cadastro inesperado.'
printf '%s\n' "$initial" > "$backup/escopo-inicial"
echo "Registro validado antes da publicação | escopo=$initial"
for file in app/core.php app/Quati.php public/index.php public/foto.php bin/conferir-registro.php bin/testar-site.php; do
    git show "$to:$file" | php -l >/dev/null
done
printf "<?php\nrequire '%s/public/foto.php';\n" "$app" > "$backup/foto.php"
chmod 644 "$backup/foto.php"
# Novos nomes imutáveis. A versão ativa continua usando os dois arquivos anteriores.
mkdir -p "$backup/public/assets"
git show "$to:bin/testar-site.php" > "$backup/bin/testar-site.php"
declare -A paths
created=()
for ext in css js; do
    src="$backup/public/assets/site.$ext"
    git show "$to:public/assets/site.$ext" > "$src"
    digest=$(sha256sum "$src" | cut -d' ' -f1)
    paths[$ext]="$site/assets/site.$digest.$ext"
    [[ ! -L ${paths[$ext]} ]] || stop 'Link inesperado na publicação.'
    if [[ -e ${paths[$ext]} ]]; then
        [[ -f ${paths[$ext]} ]] && cmp -s "$src" "${paths[$ext]}" || stop "Conflito no destino de site.$ext"
    fi
done
next=$qt
if [[ $old != "$qbase" ]]; then
    qgit worktree add --detach "$backup/quati" "$old"
    git -C "$backup/quati" -c user.name='Implantacao Goootech' -c user.email='deploy@localhost' cherry-pick -x "$qt"
    next=$(git -C "$backup/quati" rev-parse HEAD)
    qgit branch "deploy/menu-${backup##*.}" "$next"
    qgit worktree remove "$backup/quati"
fi
qgit diff --quiet "$next" "$qt" -- "${files[@]}" || stop 'Conteúdo do Quati divergente.'
qgit diff --quiet "$old" "$next" -- . ':(exclude)README.md' ':(exclude)backend/src/Release.php' ':(exclude)config/oidc-trusted-clients.php' ':(exclude)docs/security/official-sso.md' ':(exclude)tests/TrustedOidcClientsTest.php' || stop 'Mudança inesperada no Quati.'
echo "Quati preparado $next. Todos os demais arquivos, inclusive MFA, preservados."
[[ $(git rev-parse HEAD) == "$head" && $(qgit rev-parse HEAD) == "$old" ]] || stop 'Origem mudou durante a preparação.'
grant=0
restore_git() {
    local dir=$1 before=$2 name=$3 after=$4
    [[ $(git -C "$dir" rev-parse HEAD) == "$after" ]] || return 0
    if [[ -n $name && $(git -C "$dir" rev-parse "refs/heads/$name") == "$before" ]]; then
        git -C "$dir" switch "$name"
    else
        git -C "$dir" switch --detach "$before"
    fi
}
restore() {
    local rc=$?
    trap - EXIT ERR
    set +e
    echo 'Falha. Restaurando a implantação anterior.'
    restore_git "$app" "$head" "$cbefore" "$to"
    if [[ -e $site/foto.php && ! -e $backup/foto.php ]]; then mv "$site/foto.php" "$backup/"; fi
    for ext in "${created[@]}"; do
        if cmp -s "$backup/public/assets/site.$ext" "${paths[$ext]}"; then
            mv -T "${paths[$ext]}" "$backup/retirado.$ext"
        else
            echo "Recurso site.$ext alterado externamente. Verifique a pasta pública." >&2
        fi
    done
    restore_git "$q" "$old" "$qbefore" "$next"
    if [[ $grant == 1 ]]; then registry --remove-avatar; fi
    restored=$(registry --avatar-state)
    echo "Escopo inicial=$initial após recuperação=$restored"
    if [[ $(git rev-parse HEAD) == "$head" && $(qgit rev-parse HEAD) == "$old" && $restored == "$initial" ]] &&
        cmp -s "$backup/site.js" "$site/assets/site.js" && cmp -s "$backup/site.css" "$site/assets/site.css" &&
        [[ ! -e $site/foto.php ]] && php bin/testar-site.php; then
        echo 'Recuperação conferida.'
    else
        echo "ATENÇÃO: recuperação não confirmada. Resguardo em $backup" >&2
    fi
    cleanup_links
    echo "Após recuperação: CasaPlanejada $(git rev-parse HEAD) | Quati $(qgit rev-parse HEAD)"
    exit "$rc"
}
trap restore EXIT
echo 'Pré-publicação de CSS e JS sem trocar os sistemas'
for ext in css js; do
    if [[ ! -e ${paths[$ext]} ]]; then
        install -m 0644 "$backup/public/assets/site.$ext" "$backup/new-$ext"
        mv -nT "$backup/new-$ext" "${paths[$ext]}"
        [[ ! -e $backup/new-$ext ]] || stop 'Conflito durante a instalação do recurso.'
        created+=("$ext")
    fi
    cmp -s "$backup/public/assets/site.$ext" "${paths[$ext]}" || stop "Disco divergente em site.$ext"
done
php "$backup/bin/testar-site.php" --recursos
[[ $(git rev-parse HEAD) == "$head" && $(qgit rev-parse HEAD) == "$old" ]] || stop 'Origem mudou durante a pré-publicação.'
if [[ $initial == basic ]]; then
    registry --grant-if-basic
    grant=1
else
    echo 'Permissão da foto já presente. Cadastro preservado.'
fi
registry --require-avatar
qgit switch --detach "$next"
(cd "$q" && php bin/check-oidc-trust)
git switch --detach "$to"
verify_disk "$to" 1.0.3
mv -T "$backup/foto.php" "$site/foto.php"
for ext in css js; do
    cmp -s "public/assets/site.$ext" "${paths[$ext]}" || stop "Recurso no disco divergente: site.$ext"
done
php bin/conferir-registro.php "$q" --require-avatar
php bin/verificar.php
php bin/testar-site.php --publicacao
[[ $(qgit rev-parse HEAD) == "$next" && $(git rev-parse HEAD) == "$to" ]] || stop 'Commits alterados durante a verificação.'
trap - EXIT
cleanup_links
echo "PUBLICADO | CasaPlanejada $(cat VERSION.txt) $(git rev-parse HEAD) | Quati $(qgit rev-parse HEAD)"

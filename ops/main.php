<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/terreno-3d
parent=94840c69ba00521abdd2f5392d337a39ceaa6e58
first=c45fbe2df2825631426fc1f483411d234405f1f5
fullscreen=4df87e946af11883fb44b019f1cb80cdf404102f
base=213aed74bd383a3e8086cb3092a577f7c9ab8db1
root=$HOME/web/casaplanejada.goootech.net/private/casaplanejada
domain=casaplanejada.goootech.net
target=${1:?Informe o commit aprovado}
fail(){ echo "INTERROMPIDO | $*" >&2; exit 1; }
[[ $(id -un) == goootech && $target =~ ^[0-9a-f]{40}$ ]] || fail "Usuário ou commit incorreto."
cd "$root"
[[ $(pwd -P) == "$root" && $(git rev-parse --show-toplevel) == "$root" && -d .git && ! -L .git ]] || fail "Clone incorreto."
original=$(git config --get-all remote.origin.url)
url=git@github.com:DiegoLuizPQ/$repo.git
case "$original" in
    "$url") ;;
    ssh://git@ssh.github.com:443/DiegoLuizPQ/"$repo".git) url=$original ;;
    git@github-goootech:DiegoLuizPQ/"$repo".git)
        [[ $original == *"/$repo.git" ]] || fail Origem
        export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="url.$url.insteadOf" GIT_CONFIG_VALUE_0="$original" ;;
    *) fail "Origem incorreta." ;;
esac
[[ $(git remote get-url --all origin) == "$url" ]] || fail URL
host=github.com
[[ $url != ssh:* ]] || host=ssh.github.com
cfg=$(ssh -G "git@$host")
grep -Exq 'hostname (github\.com|ssh\.github\.com)' <<< "$cfg" || fail SSH
echo "Destino efetivo | $url"
exec 9>>.git/goootech-publish.lock
flock -n 9 || fail "Outro publicador está ativo."
exec 8>>../.casa-install.lock
flock -n 8 || fail "Instalação ocupada."
clean(){
    local changes
    changes=$(git status --porcelain --untracked-files=normal) || fail "Falha ao consultar o Git."
    [[ -z $changes ]] || fail "Há arquivos locais. Preservados."
    for op in rebase-apply rebase-merge MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD sequencer index.lock BISECT_START; do
        [[ ! -e .git/$op ]] || fail "Operação Git pendente."
    done
}
clean
old=$(git rev-parse HEAD)
previous=$(git branch --show-current)
echo "INÍCIO | $repo | $old | ${previous:-destacado}"
if [[ $old == "$parent" && -z $previous ]]; then
    version=1.11.0
elif [[ $old == "$target" && -z $previous ]]; then
    version=1.11.1
else
    fail "Esperava a revisão destacada 1.11.0 publicada ou o destino já ativo."
fi
verify_main(){
    [[ $(git rev-parse refs/heads/main) == "$base" ]] || fail "Main local divergente."
    [[ $(git ls-remote --exit-code origin refs/heads/main) == "$base"$'\trefs/heads/main' ]] || fail "Main remota divergente."
}
verify_main
ref=refs/heads/$branch
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch divergente"
git fetch --no-recurse-submodules --no-auto-maintenance --no-tags --no-prune origin "$ref:refs/remotes/origin/$branch"
[[ $(git rev-parse "refs/remotes/origin/$branch") == "$target" ]] || fail "Destino divergente."
[[ $(git rev-list --parents -1 "$target") == "$target $parent" &&
   $(git rev-list --parents -1 "$parent") == "$parent $first" &&
   $(git rev-list --parents -1 "$first") == "$first $fullscreen" &&
   $(git rev-list --parents -1 "$fullscreen") == "$fullscreen $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$parent" "$target") == $'M\tVERSION.txt\nM\tdocs/ambiente-3d.md\nA\teditor/divisorias.ts\nM\teditor/esquadrias.ts\nM\teditor/maquete.ts\nM\teditor/visita.test.mjs\nM\tops/main.php\nM\tpublic/assets/visita.js\nM\ttests/visita-pc.cjs' ]] || fail "Mudança fora do escopo."
git diff --check "$base" "$target"
[[ $(git ls-tree "$target" VERSION.txt docs/ambiente-3d.md editor/divisorias.ts editor/esquadrias.ts editor/maquete.ts editor/visita.test.mjs ops/main.php public/assets/visita.js tests/visita-pc.cjs | grep -c '^100644 blob ') == 9 ]] || fail "Modo inválido."
checks='4f9416d650bd28343244b868dfebdb11e70d7b32423536cb87b8c31fde62f993  VERSION.txt
cc550db2f475b80a081aa3d8aac6e06618d3e6d01f36cb4e71c10aeb69abc890  docs/ambiente-3d.md
b202b4372b3d93dc887f9bce604715dcf4a192656313576bacfee6bcd95141eb  editor/divisorias.ts
5c5c51cab9c601dea2a3153e501a0fb3919e7cdd724ac4ac39e21e2c9dd14fe0  editor/esquadrias.ts
40b4ef6c1b9cc480a3953196ebb4f16e9be24f76c16be283eaf19da3d8bc1541  editor/maquete.ts
d40d2c29562a037a17384eefbb92fcf1dc958a808b94248939090381e228df2d  editor/visita.test.mjs
5d9e65680dc4ecebcfe74c51f553ca2e1219377c6467b692de05da51d7ef9edd  public/assets/visita.js
3fed6399dede2a7b4102c7833083241967d1c7977bc963ddf015439b6a470b10  tests/visita-pc.cjs'
stage=$(mktemp -d "$HOME/.publish-$repo.XXXXXXXX")
active=0
finish(){
    local rc=$?
    trap - EXIT
    if ((rc && active)); then
        echo "FALHA | Voltando ao código $old"
        if [[ $(git rev-parse HEAD) == "$target" && $(git rev-parse refs/heads/main) == "$base" && -z $(git branch --show-current) ]] && git diff --quiet && git diff --cached --quiet; then
            umask 022
            if [[ -n $previous ]]; then git switch -q "$previous"; else git switch -q --detach "$old"; fi
            [[ $(git rev-parse HEAD) == "$old" ]] || fail "Revise o HEAD anterior."
            echo "CÓDIGO RESTAURADO | $old"
            php8.3 bin/testar-site.php || echo "ATENÇÃO | Confira HTTPS após a restauração." >&2
        else echo "ATENÇÃO | Mudança concorrente. Confira o clone." >&2; fi
    fi
    rm -rf -- "$stage"
    exit "$rc"
}
trap finish EXIT
activate(){
    clean
    [[ $(git rev-parse HEAD) == "$old" && $(git branch --show-current) == "$previous" ]] || fail "HEAD mudou."
    if [[ $old != "$target" ]]; then
        umask 022
        git switch -q --detach "$target"
        active=1
        umask 077
    fi
    [[ $(git rev-parse HEAD) == "$target" ]] || fail "Checkout divergente."
}
site=$HOME/web/$domain/public_html
verify_runtime(){
    [[ $(realpath "$site") == "$site" && $(realpath "$site/assets") == "$site/assets" ]] || fail "Raiz Hestia"
    [[ -f var/mariadb.ready && $(cat VERSION.txt) == "$1" ]] || fail "MariaDB ou versão"
    local p
    for p in bin/testar-site.php app/Menu.php public/index.php; do
        git cat-file blob "HEAD:$p" | cmp - "$p" || fail "Arquivo divergente: $p"
    done
}
https(){
    local code
    code=$(curl -qfsS --proto '=https' --connect-timeout 6 --max-time 25 \
        -H 'Cache-Control: no-cache' "$1" -o "$stage/body" -w '%{http_code}') || fail "HTTPS $1"
    [[ $code == 200 ]] || fail "Status inesperado $code em $1"
}
menu(){
    local ext=$1 hash=$2 dest
    dest=$site/assets/quati-$hash.$ext
    if [[ $ext == html ]]; then dest=$root/var/menu-$hash.html; fi
    [[ -f $dest && ! -L $dest ]] || fail "Menu ausente ou link: $ext"
    echo "$hash  $dest" | sha256sum -c -
    https "https://quati.goootech.net/assets/conta-v1/menu.$ext"
    cmp -s "$stage/body" "$dest" || fail "Menu do Quati divergente: $ext"
    if [[ $ext != html ]]; then
        https "https://$domain/assets/quati-$hash.$ext"
        cmp -s "$stage/body" "$dest" || fail "Recurso do menu divergente: $ext"
    fi
}
web(){
    php8.3 bin/testar-site.php --publicacao
    https "https://$domain/?v=$target"
    grep -Fq 'data-example' "$stage/body" || fail "Demonstracao"
    grep -Fq 'Entrar com Quati' "$stage/body" || fail "Entrada"
    if grep -Fq 'data-account-menu' "$stage/body"; then fail "Menu privado no visitante"; fi
    echo "HTTPS OK | CasaPlanejada $(cat VERSION.txt) | demonstração, login e foto protegida"
    menu html a276fea5125e70e9f6748fdbb5bd23a4275faabf78be229624468e418fef4c66
    menu css c4a796815d2ca871ab6ade13d48b14cc8071dc07789a2a252965c8c46fe33ffa
    menu js 0a3104a28d3a4b61151c61ff812193c478bacc064f0d669853468a7e1656981e
    echo "HTTPS OK | menu do Quati | HTML, CSS e JS conferidos"
    rm -f "$stage/body"
}
# Instalar apenas arquivos imutáveis. Manter os antigos em caso de restauração.
verify_runtime "$version"
web
git archive "$target" | tar -x -C "$stage"
(cd "$stage"; sha256sum -c - <<< "$checks")
for p in app/Planning.php app/core.php app/workspace-view.php bin/testar-site.php ops/main.php; do
    php8.3 -l "$stage/$p"
done
for file in site.css site.js editor.js visita.js; do
    src=$stage/public/assets/$file
    digest=$(sha256sum < "$src")
    dest=$site/assets/${file%.*}.${digest%% *}.${file##*.}
    [[ ! -L $dest ]] || fail "Link no destino de $file"
    if [[ ! -e $dest ]]; then
        tmp=$(mktemp "$site/assets/.novo.XXXXXXXX")
        install -m 0644 "$src" "$tmp"
        mv -nT "$tmp" "$dest"
        rm -f -- "$tmp"
    fi
    [[ -f $dest && ! -L $dest ]] && cmp -s "$src" "$dest" || fail "Recurso divergente: $file"
done
php8.3 "$stage/bin/testar-site.php" --recursos
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
activate
sha256sum -c - <<< "$checks"
git cat-file blob "$target:ops/main.php" | cmp - ops/main.php
verify_runtime 1.11.1
web
echo "HTTPS OK | 1.11.1 | visita.js, paredes compartilhadas e editor 2D"
clean
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
[[ $(git rev-parse HEAD) == "$target" && -z $(git branch --show-current) ]] || fail "Checkout final divergente."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail "Origem mudou."
echo "ORIGIN PRESERVADO | $branch | main preservada"
echo "HEAD=$target | detached"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

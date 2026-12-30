<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/terreno-3d
demo=5f81f9d71833c25fc1cb757d6ad1f93ce4f8197a
parent=ba8384230d9443ca96391ab92771be5b249320f5
finishes=4b80316451fc39cda26d7ee0d9b0df4660e4aba1
shared=62b47717cfbd13cb776eaa8d068a31875d208689
fps=94840c69ba00521abdd2f5392d337a39ceaa6e58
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
    version=1.12.1
elif [[ $old == "$target" && -z $previous ]]; then
    version=1.13.0
else
    fail "Esperava a revisão destacada 1.12.1 publicada ou o destino já ativo."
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
[[ $(git rev-list --parents -1 "$target") == "$target $demo" &&
   $(git rev-list --parents -1 "$demo") == "$demo $parent" &&
   $(git rev-list --parents -1 "$parent") == "$parent $finishes" &&
   $(git rev-list --parents -1 "$finishes") == "$finishes $shared" &&
   $(git rev-list --parents -1 "$shared") == "$shared $fps" &&
   $(git rev-list --parents -1 "$fps") == "$fps $first" &&
   $(git rev-list --parents -1 "$first") == "$first $fullscreen" &&
   $(git rev-list --parents -1 "$fullscreen") == "$fullscreen $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$parent" "$target") == $'M\tREADME.md\nM\tVERSION.txt\nA\tapp/tour-view.php\nM\tapp/workspace-view.php\nM\tdocs/ambiente-3d.md\nM\tops/main.php\nM\tpublic/assets/site.css\nM\tpublic/assets/site.js\nM\tpublic/index.php\nM\ttests/login.mjs\nM\ttests/visita-pc.cjs\nA\ttests/visita-publica.cjs' ]] || fail "Mudança fora do escopo."
git diff --check "$base" "$target"
[[ $(git ls-tree "$target" README.md VERSION.txt app/tour-view.php app/workspace-view.php docs/ambiente-3d.md ops/main.php public/assets/site.css public/assets/site.js public/index.php tests/login.mjs tests/visita-pc.cjs tests/visita-publica.cjs | grep -c '^100644 blob ') == 12 ]] || fail "Modo inválido."
checks='fe88ddb8b7067e63901b59031561b2e78976da9c5ecf40416dd7c5b9e0ec8530  README.md
b4a9545a385e9701482be56a0efee678d467d9c586ec476f2c5986cfaa24e96c  VERSION.txt
38daadf0c8e24421850ff3740c68ee41025ef610a48bbf1a76e79cc0ba67a098  app/tour-view.php
dbfdc8dc1c227f94c4d537a72670f70e7fc15ea1c052f1f924408af2ee6d6f9b  app/workspace-view.php
47cb2e5d0534155c4512ffeb1c1855df2a763ead9992ae437b1adf2f428b165b  docs/ambiente-3d.md
b9b9df75a42505f2ceba4abd74d62c73729cb3c56844d6dadd9efa38ddbbe790  public/assets/site.css
8b257f89129df6096576c37da3e95e5c96db5ad53cdd1e45d9c1d0db8ca689ea  public/assets/site.js
5f7f09d435e5ca5b5e81fa41ac16fc3e1dcabdfbfde7688528e732a6c53b2be2  public/index.php
66ea9e59c45ae2c709a5c6d4b079bbd455709a22c4322fc3c775a09f15bc118a  tests/login.mjs
610ebab0a0e3da26670466cbcc498cc5e3a0d096377ae97a0a6ccdde46044065  tests/visita-pc.cjs
91c9534fc3f4c8b1e09a68487f548ac7c511d138be9e686fd2eb445d70734057  tests/visita-publica.cjs'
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
    local file v module
    v=$(cat VERSION.txt)
    grep -Fq 'id="visita-3d"' "$stage/body" || fail "Seção da visita"
    grep -Fq 'property="og:title"' "$stage/body" || fail "Metadados"
    if [[ $v == 1.13.0 ]]; then
        grep -Fq 'data-login=""' "$stage/body" || fail "Sessão inesperada"
        if grep -Eq 'data-model=|id="planner"|name="csrf"' "$stage/body"; then fail "Dados privados na página pública"; fi
        [[ $(grep -Fc 'data-demo-tour' "$stage/body") == 2 ]] || fail "Botões da demonstração"
        [[ $(grep -Fc '<dialog id="tour"' "$stage/body") == 1 ]] || fail "Diálogo da demonstração"
        module=$(sha256sum < public/assets/visita.js)
        grep -Fq "data-module=\"/assets/visita.${module%% *}.js\"" "$stage/body" || fail "Módulo da visita"
        echo "HTTPS OK | demonstração 3D pública | visitante, botões e módulo"
    fi
    for file in maquete-3d.webp primeira-pessoa.webp; do
        grep -Fq "src=\"/assets/$file?v=$v\"" "$stage/body" || fail "Prévia ausente: $file"
    done
    for file in maquete-3d.webp primeira-pessoa.webp; do
        https "https://$domain/assets/$file?v=$v"
        cmp -s "$stage/body" "public/assets/$file" || fail "Imagem divergente: $file"
    done
    echo "HTTPS OK | página pública, maquete e primeira pessoa"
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
for p in public/index.php app/workspace-view.php app/tour-view.php bin/testar-site.php ops/main.php; do
    php8.3 -l "$stage/$p"
done
for file in site.css site.js editor.js visita.js maquete-3d.webp primeira-pessoa.webp; do
    src=$stage/public/assets/$file
    digest=$(sha256sum < "$src")
    dest=$site/assets/${file%.*}.${digest%% *}.${file##*.}
    if [[ $file == *.webp ]]; then dest=$site/assets/$file; fi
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
verify_runtime 1.13.0
web
echo "HTTPS OK | 1.13.0 | editor 2D e visita 3D"
clean
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
[[ $(git rev-parse HEAD) == "$target" && -z $(git branch --show-current) ]] || fail "Checkout final divergente."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail "Origem mudou."
echo "ORIGIN PRESERVADO | $branch | main preservada"
echo "HEAD=$target | detached"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

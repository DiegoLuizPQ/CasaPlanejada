<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/itens-fixos
base=9aa12585e2c58c04053fc65db9d760bea973da12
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
if [[ $old == "$base" && $previous == main ]]; then
    version=1.13.1
elif [[ $old == "$target" && -z $previous ]]; then
    version=1.14.0
else
    fail "Esperava a main 1.13.1 publicada ou o destino já ativo."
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
[[ $(git rev-list --parents -1 "$target") == "$target $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$base" "$target") == $'M\tREADME.md\nM\tVERSION.txt\nM\tapp/FloorPlan.php\nM\tapp/Planning.php\nA\tapp/fixtures.json\nM\tapp/workspace-view.php\nM\tdocs/ambiente-3d.md\nM\teditor/geometry.ts\nM\teditor/index.ts\nA\teditor/itens-3d.ts\nA\teditor/itens-painel.ts\nA\teditor/itens.test.mjs\nA\teditor/itens.ts\nM\teditor/lot-map.ts\nM\teditor/maquete.ts\nM\teditor/tests.mjs\nM\teditor/view.ts\nM\tops/main.php\nM\tpublic/assets/editor.js\nM\tpublic/assets/site.css\nM\tpublic/assets/site.js\nM\tpublic/assets/visita.js\nM\ttests/login.mjs' ]] || fail "Mudança fora do escopo."
git diff --check "$base" "$target"
[[ $(git ls-tree "$target" README.md VERSION.txt app/FloorPlan.php app/Planning.php app/fixtures.json app/workspace-view.php docs/ambiente-3d.md editor/geometry.ts editor/index.ts editor/itens-3d.ts editor/itens-painel.ts editor/itens.test.mjs editor/itens.ts editor/lot-map.ts editor/maquete.ts editor/tests.mjs editor/view.ts ops/main.php public/assets/editor.js public/assets/site.css public/assets/site.js public/assets/visita.js tests/login.mjs | grep -c '^100644 blob ') == 23 ]] || fail "Modo inválido."
checks='077c8cc572e8f12a318bde269c00875ecc8257be8144b44145e09a588efbbbd6  README.md
bb0df1bd902faba507c15975eb9973e695f2732f760d851b4f9c7ba17068f5ff  VERSION.txt
a0995d66f58550bccb090c2e543eff2cf59a6c3ed4a0c1c6007fd04078b4c342  app/FloorPlan.php
dd9b3b4207c62e2aae5a26f7a75e6f7a75ee5e90b6522f3c7a7af0822cc17a8a  app/Planning.php
d1ab58402d1ce6befd54021bc1f5a9e230aad0ca9411c00c4a65aa3fadb3e059  app/fixtures.json
6d28c0a2595e3e30a3b2c21069684be463c925d3c26c3e0e30091d4ebf167ccd  app/workspace-view.php
af053c8fdf0bc807bf2f3cfd4ccc00274e2612bea7e01dc52b315b0857f14338  docs/ambiente-3d.md
91feb85428b807b71308e823b878befdc43f3582a290aebd2d4db2a2a9225a9e  editor/geometry.ts
83a55d867e53b314cad8b44f12ea535693077193c4549a2a52488c4be07bf51f  editor/index.ts
08f9d07434791de6be8c688833f6c232a5e03bcaab476fc2ddeda46de427e064  editor/itens-3d.ts
626f365c98e934ae2d381c1d9ea0ba2329a34c1301bea09c1d873e0cc255a25e  editor/itens-painel.ts
5a89c0d41ca0ddbaca4c542dd28248ac9e87e77f15b1f36388e5227e4d99a13b  editor/itens.test.mjs
92afc4e4c5d6e1f2303cc7cd6afbc00e5012260079cae682adf6369f974ff2c3  editor/itens.ts
f6a7d9de1e0881a21ae7faa0d67f949e2da8ef45c2bd0ba24e44fc37b174ac34  editor/lot-map.ts
2f1fb3982bbaa417a4bc9cb12f4244a725525b83e950fc010be48a78fc796565  editor/maquete.ts
f99f4464049acac4443a55aa66c817ef7006f63314f7df47a7fa81cd628ced0d  editor/tests.mjs
575411f8d6571f28d1253376788e6f5453de8d52e0e21a0823fa733c6dfb2603  editor/view.ts
e46eda2cdb87d488ba97505456188370a81c3f4dbc7310e9e068b6ebd16783c9  public/assets/editor.js
de8d0cce1cac04b4c039d4664a61952cc9ff91ed6537f45e538fbe09f5f6020e  public/assets/site.css
68faa83d91061f5c31d263343ae4dd5f4baebfad273480e0183c0ff86b7f6363  public/assets/site.js
5cf61dbc566bb7e3d225e9bbccb91f39f8f4753dd3c4e8e1747a1bb273ce97bc  public/assets/visita.js
732a3d39345d4704b0eb3612c1c98ebdaa75e3bab53bb984b96f73729798fd2b  tests/login.mjs'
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
    grep -Fq '<a class="button small" href="/entrar.php">' "$stage/body" || fail "Entrada"
    if grep -Fq 'data-account-menu' "$stage/body"; then fail "Menu privado no visitante"; fi
    local file v module controls
    v=$(cat VERSION.txt)
    grep -Fq 'id="visita-3d"' "$stage/body" || fail "Seção da visita"
    grep -Fq 'property="og:title"' "$stage/body" || fail "Metadados"
    if [[ $v == 1.13.1 || $v == 1.14.0 ]]; then
        controls=$(grep -F -A6 '<div class="sample-controls">' "$stage/body") || fail "Controles ausentes"
        [[ $controls == *'Terreno</button>'*'Planta 2D</button>'*'data-demo-tour'*'Testar em 3D</button>'* ]] || fail "Controles da demonstração"
        [[ $(grep -Fo 'href="/entrar.php"' "$stage/body" | wc -l) == 1 ]] || fail "Entrada duplicada"
        echo "HTTPS OK | Terreno, Planta 2D e Testar em 3D | Entrar no topo"
    fi
    if [[ $v == 1.13.1 || $v == 1.14.0 ]]; then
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
for p in app/FloorPlan.php app/Planning.php public/index.php app/workspace-view.php app/tour-view.php bin/testar-site.php ops/main.php; do
    php8.3 -l "$stage/$p"
done
php8.3 -r 'if (count(json_decode(file_get_contents($argv[1]),true,4,JSON_THROW_ON_ERROR)) !== 21) exit(1);' "$stage/app/fixtures.json"
grep -Fq 'id="ed-items"' "$stage/app/workspace-view.php" || fail "Itens ausentes"
echo "CATÁLOGO OK | 21 modelos | editor e visita conferidos por SHA-256"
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
verify_runtime 1.14.0
web
echo "HTTPS OK | 1.14.0 | itens fixos, editor 2D e visita 3D"
clean
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
[[ $(git rev-parse HEAD) == "$target" && -z $(git branch --show-current) ]] || fail "Checkout final divergente."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail "Origem mudou."
echo "ORIGIN PRESERVADO | $branch | main preservada"
echo "HEAD=$target | detached"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

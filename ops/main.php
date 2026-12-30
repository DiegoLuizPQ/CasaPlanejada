<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/terreno-3d
parent=62b47717cfbd13cb776eaa8d068a31875d208689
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
    version=1.11.1
elif [[ $old == "$target" && -z $previous ]]; then
    version=1.12.0
else
    fail "Esperava a revisão destacada 1.11.1 publicada ou o destino já ativo."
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
   $(git rev-list --parents -1 "$parent") == "$parent $fps" &&
   $(git rev-list --parents -1 "$fps") == "$fps $first" &&
   $(git rev-list --parents -1 "$first") == "$first $fullscreen" &&
   $(git rev-list --parents -1 "$fullscreen") == "$fullscreen $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$parent" "$target") == $'M\tVERSION.txt\nM\tapp/FloorPlan.php\nM\tapp/Planning.php\nM\tapp/RoomPlan.php\nM\tapp/openings.json\nM\tapp/workspace-view.php\nM\tdocs/ambiente-3d.md\nA\teditor/acabamento.ts\nM\teditor/caminhada.ts\nM\teditor/divisorias.ts\nM\teditor/esquadrias.ts\nM\teditor/geometry.ts\nM\teditor/index.ts\nM\teditor/lot-map.ts\nM\teditor/maquete.ts\nA\teditor/muro.ts\nM\teditor/openings.ts\nM\teditor/primeira-pessoa.ts\nM\teditor/projecao.ts\nM\teditor/symbols.ts\nM\teditor/tests.mjs\nM\teditor/view.ts\nM\teditor/visita.test.mjs\nM\teditor/volumes.ts\nM\tops/main.php\nM\tpublic/assets/editor.js\nM\tpublic/assets/site.css\nM\tpublic/assets/site.js\nM\tpublic/assets/visita.js\nM\ttests/login.mjs\nM\ttests/visita-pc.cjs' ]] || fail "Mudança fora do escopo."
git diff --check "$base" "$target"
[[ $(git ls-tree "$target" VERSION.txt app/FloorPlan.php app/Planning.php app/RoomPlan.php app/openings.json app/workspace-view.php docs/ambiente-3d.md editor/acabamento.ts editor/caminhada.ts editor/divisorias.ts editor/esquadrias.ts editor/geometry.ts editor/index.ts editor/lot-map.ts editor/maquete.ts editor/muro.ts editor/openings.ts editor/primeira-pessoa.ts editor/projecao.ts editor/symbols.ts editor/tests.mjs editor/view.ts editor/visita.test.mjs editor/volumes.ts ops/main.php public/assets/editor.js public/assets/site.css public/assets/site.js public/assets/visita.js tests/login.mjs tests/visita-pc.cjs | grep -c '^100644 blob ') == 31 ]] || fail "Modo inválido."
checks='c92df6bdde330be219d62f48ec6490b01889436f2f59027aab200e74de619168  VERSION.txt
886dc299f1d07d88faee5d192b2bbc4f944ef41a648f77186699985fab0f0ec4  app/FloorPlan.php
f8a906b9edd970d6ca0eeeef9621983d36b6ca032f7dcbb58e6aadf588988489  app/Planning.php
94f845f0c7a1436697eb1e56a24f9bb6ef858ea0af8dc5aa3169e8917bf4175d  app/RoomPlan.php
8962eb6951411f67acb45d5e86d059b33316b008fe38a676db8888b6e175a9d9  app/openings.json
401ff836015b0e59d0508c1b7ee2e66241cd759188b1c7f44597e66f232ea17c  app/workspace-view.php
21e6a09560198a2474d25dc4c479b8526257f133a761b81513d568ac3679a715  docs/ambiente-3d.md
c6cf55de1cef298cc6a302d10ab47e6da21b07962ac411dcfbae0fde00c13a4b  editor/acabamento.ts
1e7c363172120e2a7da1ef35d10fa1b030da3373cb3cbc6ff9f8b27c19fd1c23  editor/caminhada.ts
d3b57085e147d9a3d62217a86c27528a78da7bb12bef9971e60235e661272955  editor/divisorias.ts
e63365af3e0458deea6abd5bac9e8c36e2456b382c7b870593ce53e4ca67f0ce  editor/esquadrias.ts
ff973739b7ed1b6e532e9524b946877990daa2435fac100574866eaed35e3be2  editor/geometry.ts
fce17ea9ee72bddbb65ebbc12684dc23b24a54e9163fc866bf36b13299a1abe5  editor/index.ts
2517298ce76456515c857ff0eea142ffb3cc6ee594c3bc4d4aedfc0a0811e81e  editor/lot-map.ts
4d727e6b9160ac290f858e5b335b9357e2a8740581846e36eeec5a8591abc5c4  editor/maquete.ts
7bdcd34db10a6ebaba56bc7ff271fae086424df77ff30d4b62f6269075224759  editor/muro.ts
b844688403d59a37672d19930db51954b72259177fbf443ab730a608ef86ae5b  editor/openings.ts
5f557f4a1cb904a064c26122d42db2640656deee9b9bfe908caf1057ef916d23  editor/primeira-pessoa.ts
56f1cc0ba599e1512ae9aab8572619c34012fc41f6c6b04b70d63926e167879a  editor/projecao.ts
2b133dcbd8e22ebf0ac1543d858698caf3cba74276639b53d4b30538cc654265  editor/symbols.ts
d90bc0e70d2d2c31f81316cd1ac1fc0d225c113b4c46543842d56d5089df509c  editor/tests.mjs
2784c0f11b38659c38e65f097671fdac1d40b721181ec72d8571ff319d7908d0  editor/view.ts
b53b858fbce0322b18f52bd76f3d33ebdf46a2871e59b8f6b7363597c5c5590d  editor/visita.test.mjs
860dd754b501841f306f48b9c1177e855eb8c3c4a749581b2032dd225f35de2d  editor/volumes.ts
80ce13fc9128ee06f62511df2f0b9bb6a38a86e60e5d2c2c19be2382a24fc4d0  public/assets/editor.js
2603eebd91633308e1aa9251c9f5bcd26c76213ab09869eaeab8d7a71fde4159  public/assets/site.css
c59356ad79f27128216f093149b4a9adb3c3c2bcde5e33c055525a05185020d7  public/assets/site.js
05a333c77c7bc97b2c461bee097467ce1044ef63c98f2b0e8d80b6dae8e3d296  public/assets/visita.js
024c2929e401daf59e65c9d939d72aeee02ecdc3bc27470110ab8161dd7a737c  tests/login.mjs
e6d991a7c8ae86ac39c6d5251f9ea937802296a96f99bfd46e1d73f086dc8a66  tests/visita-pc.cjs'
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
for p in app/FloorPlan.php app/RoomPlan.php app/Planning.php app/core.php app/workspace-view.php bin/testar-site.php ops/main.php; do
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
verify_runtime 1.12.0
web
echo "HTTPS OK | 1.12.0 | editor 2D e visita 3D"
clean
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
[[ $(git rev-parse HEAD) == "$target" && -z $(git branch --show-current) ]] || fail "Checkout final divergente."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail "Origem mudou."
echo "ORIGIN PRESERVADO | $branch | main preservada"
echo "HEAD=$target | detached"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/itens-fixos
parent=71c37716c13153e7372ea5aef4537f513d4753b9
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
if [[ $old == "$parent" && -z $previous ]]; then
    version=1.14.0
elif [[ $old == "$target" && -z $previous ]]; then
    version=1.15.0
else
    fail "Esperava a revisão destacada 1.14.0 publicada ou o destino já ativo."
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
[[ $(git rev-list --parents -1 "$target") == "$target $parent" && $(git rev-list --parents -1 "$parent") == "$parent $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$parent" "$target") == $'M\tREADME.md\nM\tVERSION.txt\nM\tapp/FloorPlan.php\nM\tapp/fixtures.json\nM\tapp/workspace-view.php\nM\tdocs/ambiente-3d.md\nM\teditor/acabamento.ts\nM\teditor/caminhada.ts\nM\teditor/divisorias.ts\nM\teditor/esquadrias.ts\nM\teditor/itens-3d.ts\nM\teditor/itens-painel.ts\nM\teditor/itens.test.mjs\nM\teditor/itens.ts\nM\teditor/maquete.ts\nM\teditor/muro.ts\nA\teditor/parede.ts\nM\teditor/view.ts\nM\teditor/visita.test.mjs\nM\teditor/visita.ts\nM\teditor/volumes.ts\nM\tops/main.php\nM\tpublic/assets/editor.js\nM\tpublic/assets/site.css\nM\tpublic/assets/visita.js\nM\tpublic/index.php\nM\ttests/login.mjs' ]] || fail "Mudança fora do escopo."
git diff --check "$parent" "$target"
[[ $(git ls-tree "$target" README.md VERSION.txt app/FloorPlan.php app/fixtures.json app/workspace-view.php docs/ambiente-3d.md editor/acabamento.ts editor/caminhada.ts editor/divisorias.ts editor/esquadrias.ts editor/itens-3d.ts editor/itens-painel.ts editor/itens.test.mjs editor/itens.ts editor/maquete.ts editor/muro.ts editor/parede.ts editor/view.ts editor/visita.test.mjs editor/visita.ts editor/volumes.ts ops/main.php public/assets/editor.js public/assets/site.css public/assets/visita.js public/index.php tests/login.mjs | grep -c '^100644 blob ') == 27 ]] || fail "Modo inválido."
checks='5ba9dfa225d676a0e10aed8c175c33ac9f94005333f559b9ed261536689a91bb  README.md
d5b1f46669d1cff3be556b1656732c8777ad8ad3f3d05459cfb11dadb1f17d19  VERSION.txt
0c737618f48e3aad1bf17851f9b5dbf332da6001f7a0043dcd4baecc895890c4  app/FloorPlan.php
d9b2a13f2db93d7abcf8b21d95b4653151cac2f8f0456e2f8d67b1fc9a8deb39  app/fixtures.json
0d7c4c3cecb6a59412716106291953114af2481c4f00dd356e2bcffe652fd72f  app/workspace-view.php
3fe4768eaac059ebd1c7ead8d0d4c7fcd90f7e948b4220f997ee4b30eeda2624  docs/ambiente-3d.md
2c9fdc4f43aea5a14e65325e813d459d468784a0effafd9bd8b2a074491958c8  editor/acabamento.ts
3ac4d2b992a2d7a3f88dc3eeb9e24ed5ae19c2e4cf693424e6d1a55870eda65c  editor/caminhada.ts
405968e1952fe72c045272ad192daf1178102da790888f76b3b7f069a71ea503  editor/divisorias.ts
b11cc25acb2c16f4c0a263cbcd17ec378b02019bbda0581762896999dfae6773  editor/esquadrias.ts
ae7fff49a3812ff4aa3f4bcb284d4106a9b2ae82552ac4f25dd13fabb4162dac  editor/itens-3d.ts
4b912b4bb601857555ec8bf5ff51f8d06e75015ce59b41dcf5d559d60694e4e0  editor/itens-painel.ts
2eed2955192ae902d7acec75e177d82bb8f03f6f3943ae9dddf9033e89c03961  editor/itens.test.mjs
35f67f46c23769033d297de71902384c08b6a2b0b85d07be85181a265fedcffe  editor/itens.ts
1c79e64fa068136f5cb0a81f839103128e1b3dd17cbe8c666ba47ada3cbaa7f3  editor/maquete.ts
84362ca1bfe71cc00918bc891029599ea92e3d15d2024a59b23f9c32e29e3f12  editor/muro.ts
c9e207acf58fa4f022e40889729a5ae14a7112e67dffe377f1b3617af90fee17  editor/parede.ts
0d406a566469f2b451fcd75b23fe3ec709a7abe57523c02bd11efd5207edc989  editor/view.ts
75ade62133fe44f595f65db3cc69fb8b45a3baf2fc8f428be78c61fc14939d0d  editor/visita.test.mjs
37baca02699a15f68087445fc61ad5c7e8b59294a7af757c8031c9de55474168  editor/visita.ts
9871086bcf7ba484e61d94b9c33a26d96995e6f640fb5ac52e74a68e4cf7b034  editor/volumes.ts
904fa8be786dca762508394043e0f115b410fcad39a6c839e088938134e86366  public/assets/editor.js
71991a1157202b9295485937382f1e269add336f526e995f36267bc8e5aeae8f  public/assets/site.css
736a31f9d6e9cc1150876894f01d0470f1a438baf60eca35e65d1b9e85fe127c  public/assets/visita.js
c636b00abdbafbf3af1c6c65e2b651adcaed4c8afda477f8248a8393eda096ac  public/index.php
07ddbb01f17bf96fc6e3fd5b9ba87b0bda2de335fa11689109724f8038ba919e  tests/login.mjs'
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
    if [[ $v == 1.14.0 || $v == 1.15.0 ]]; then
        controls=$(grep -F -A6 '<div class="sample-controls">' "$stage/body") || fail "Controles ausentes"
        [[ $controls == *'Terreno</button>'*'Planta 2D</button>'*'data-demo-tour'*'Testar em 3D</button>'* ]] || fail "Controles da demonstração"
        [[ $(grep -Fo 'href="/entrar.php"' "$stage/body" | wc -l) == 1 ]] || fail "Entrada duplicada"
        echo "HTTPS OK | Terreno, Planta 2D e Testar em 3D | Entrar no topo"
    fi
    if [[ $v == 1.14.0 || $v == 1.15.0 ]]; then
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
php8.3 -r 'if (count(json_decode(file_get_contents($argv[1]),true,4,JSON_THROW_ON_ERROR)) !== 22) exit(1);' "$stage/app/fixtures.json"
grep -Fq 'id="ed-items"' "$stage/app/workspace-view.php" || fail "Itens ausentes"
for control in fx-door finish-counter finish-widen; do
    grep -Fq "id=\"$control\"" "$stage/app/workspace-view.php" || fail "Controle ausente: $control"
done
grep -Fq '"granite"' "$stage/app/fixtures.json" || fail "Bancada ausente"
echo "CATÁLOGO OK | 22 modelos | editor e visita conferidos por SHA-256"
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
verify_runtime 1.15.0
web
echo "HTTPS OK | 1.15.0 | box, portas, bancada, balcão e visita 3D"
clean
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
[[ $(git rev-parse HEAD) == "$target" && -z $(git branch --show-current) ]] || fail "Checkout final divergente."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail "Origem mudou."
echo "ORIGIN PRESERVADO | $branch | main preservada"
echo "HEAD=$target | detached"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

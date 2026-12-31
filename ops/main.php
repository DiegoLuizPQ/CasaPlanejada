<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/itens-fixos
parent=56250f6141a9d20cb98c011e5f11f8df10236a7a
prior=71c37716c13153e7372ea5aef4537f513d4753b9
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
    version=1.15.0
elif [[ $old == "$target" && -z $previous ]]; then
    version=1.16.0
else
    fail "Esperava a revisão destacada 1.15.0 publicada ou o destino já ativo."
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
[[ $(git rev-list --parents -1 "$target") == "$target $parent" && $(git rev-list --parents -1 "$parent") == "$parent $prior" && $(git rev-list --parents -1 "$prior") == "$prior $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$parent" "$target") == $'M\tREADME.md\nM\tVERSION.txt\nM\tapp/FloorPlan.php\nM\tapp/fixtures.json\nM\tapp/workspace-view.php\nM\tdocs/ambiente-3d.md\nM\teditor/index.ts\nM\teditor/itens-3d.ts\nM\teditor/itens-painel.ts\nM\teditor/itens.test.mjs\nM\teditor/itens.ts\nM\tops/main.php\nM\tpublic/assets/editor.js\nM\tpublic/assets/site.css\nM\tpublic/assets/site.js\nM\tpublic/assets/visita.js\nM\ttests/login.mjs' ]] || fail "Mudança fora do escopo."
git diff --check "$parent" "$target"
[[ $(git ls-tree "$target" README.md VERSION.txt app/FloorPlan.php app/fixtures.json app/workspace-view.php docs/ambiente-3d.md editor/index.ts editor/itens-3d.ts editor/itens-painel.ts editor/itens.test.mjs editor/itens.ts ops/main.php public/assets/editor.js public/assets/site.css public/assets/site.js public/assets/visita.js tests/login.mjs | grep -c '^100644 blob ') == 17 ]] || fail "Modo inválido."
checks='f4bdd4f905ed890162d9a6fe1685ee5927c0b0f0767dbfca8e93bf8feed45033  README.md
46081fd90571a274160408ebc81fc91b78ffca4049d477998e3b6909ac245e05  VERSION.txt
d55906e879f5e102c7c9d2e95cda4e8fc4354d71c726fe7597589c413e8a0920  app/FloorPlan.php
a97fc1609664060ca7616395a22abf99f40d3868402d8346bbb6c97e89ea2387  app/fixtures.json
f10c099d1c92cd6fa19918c138b1a4bea292bdb55d2a4863174ceeac4d2a7823  app/workspace-view.php
4a441a7906334e6657193ee3ee3c28afea870ee65e0af3bb2c3099289bd5e813  docs/ambiente-3d.md
ef3c864323efecd7cf4fa510499807e4cbee8ff2998a1e0ff152e7f44b5e2e23  editor/index.ts
41269f6fce39a0fd09be2d549c4adc3ef35f23bb492e1007cf913694753136a9  editor/itens-3d.ts
6002093a0996e5789a93618b767d600e59b03108994e8dc9bc943b281e87a77a  editor/itens-painel.ts
17a5f73d18a2b97095bfedbd1c3cae3242efebb8fcbe38d62846cc116e2d3871  editor/itens.test.mjs
b3ba797d00c9f66b1f498d77e5bc3113c77026c05e8f88d3b4d48804cc4665f5  editor/itens.ts
3b66b98bb431f138ef62c90a15eace43aa00daf037bbaf5a4f9e1bcef5683da9  public/assets/editor.js
c59d00c31ebbfd38878f68071af4184ec6fac9752c314c176e85e13470bebccc  public/assets/site.css
9a413b4fb86e5f0f4b7217858e12380e8914a6defe928eef39d139bc83468f96  public/assets/site.js
90c36ac2cb3fe10b059396c88eda350064f599cf11186669de73f04e9f85f5c8  public/assets/visita.js
f758a463b139bea2f3af9096a84be9f8535c7029761f47911f7133e605871004  tests/login.mjs'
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
    if [[ $v == 1.15.0 || $v == 1.16.0 ]]; then
        controls=$(grep -F -A6 '<div class="sample-controls">' "$stage/body") || fail "Controles ausentes"
        [[ $controls == *'Terreno</button>'*'Planta 2D</button>'*'data-demo-tour'*'Testar em 3D</button>'* ]] || fail "Controles da demonstração"
        [[ $(grep -Fo 'href="/entrar.php"' "$stage/body" | wc -l) == 1 ]] || fail "Entrada duplicada"
        echo "HTTPS OK | Terreno, Planta 2D e Testar em 3D | Entrar no topo"
    fi
    if [[ $v == 1.15.0 || $v == 1.16.0 ]]; then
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
php8.3 -r 'if (count(json_decode(file_get_contents($argv[1]),true,4,JSON_THROW_ON_ERROR)) !== 24) exit(1);' "$stage/app/fixtures.json"
grep -Fq 'id="ed-items"' "$stage/app/workspace-view.php" || fail "Itens ausentes"
for control in fx-shell fx-door finish-counter finish-widen; do
    grep -Fq "id=\"$control\"" "$stage/app/workspace-view.php" || fail "Controle ausente: $control"
done
grep -Fq '"granite"' "$stage/app/fixtures.json" || fail "Bancada ausente"
for kind in cabin cabinLeft; do
    grep -Fq "\"$kind\"" "$stage/app/fixtures.json" || fail "Cabine ausente"
done
grep -Fq 'Mostrar itens fixos' "$stage/public/assets/site.js" || fail "Controle de visibilidade ausente"
echo "CATÁLOGO OK | 24 modelos | editor e visita conferidos por SHA-256"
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
verify_runtime 1.16.0
web
echo "HTTPS OK | 1.16.0 | visibilidade 2D, cabines e visita 3D"
clean
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
[[ $(git rev-parse HEAD) == "$target" && -z $(git branch --show-current) ]] || fail "Checkout final divergente."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail "Origem mudou."
echo "ORIGIN PRESERVADO | $branch | main preservada"
echo "HEAD=$target | detached"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

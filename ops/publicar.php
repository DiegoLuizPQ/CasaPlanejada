<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/terreno-3d
parent=4df87e946af11883fb44b019f1cb80cdf404102f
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
if [[ $old == "$base" && $previous == main ]]; then
    version=1.9.1
elif [[ $old == "$parent" && -z $previous ]]; then
    version=1.9.2
elif [[ $old == "$target" && -z $previous ]]; then
    version=1.10.0
else
    fail "Checkout inesperado. Esperava main 1.9.1 ou revisão destacada 1.9.2/1.10.0."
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
   $(git rev-list --parents -1 "$parent") == "$parent $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$parent" "$target") == $'M\tVERSION.txt\nM\tapp/Planning.php\nM\tapp/core.php\nM\tapp/workspace-view.php\nM\tbin/instalar-hestia.sh\nM\tbin/testar-site.php\nA\tdocs/ambiente-3d.md\nM\teditor/build.mjs\nA\teditor/maquete.ts\nA\teditor/projecao.ts\nM\teditor/tests.mjs\nA\teditor/visita.ts\nM\tops/publicar.php\nM\tpublic/assets/site.css\nM\tpublic/assets/site.js\nA\tpublic/assets/visita.js\nM\ttests/publicacao.mjs' ]] || fail "Mudança fora do escopo."
git diff --check "$base" "$target"
[[ $(git ls-tree "$target" VERSION.txt app/Planning.php app/core.php app/workspace-view.php bin/instalar-hestia.sh bin/testar-site.php docs/ambiente-3d.md editor/build.mjs editor/maquete.ts editor/projecao.ts editor/tests.mjs editor/visita.ts ops/publicar.php public/assets/site.css public/assets/site.js public/assets/visita.js tests/publicacao.mjs | grep -c '^100644 blob ') == 17 ]] || fail "Modo inválido."
checks='4f5ba6a3e380bf810cc968b58d30a8d7163eafe9e2fb1ad19bdc6d9d64a1e549  VERSION.txt
7e9149476092bd3566a03c36895ad1178ec9b9a98e68fed8151f071ca2edfc37  app/Planning.php
c861ac62ace4e825c3f30d262fba659a430d9a83af6c900ed5813165389499c3  app/core.php
f7c5c948c0423440770d57b9d184d461492218ebc05b92495c337e338233c4fb  app/workspace-view.php
e459eb55dc4ea109c7b0f412a20578fee4540f7be95e57b5c51b1c1a95b8da5c  bin/instalar-hestia.sh
b114345749dcd81bcf30c515f4db6f2990609cadceea06e98fbc84373fd61955  bin/testar-site.php
f73f535c880dcb2f1be7eb1e24e42a2b5d09b8dac3e8d21b9b6dcdc212566d9d  docs/ambiente-3d.md
3988718f2692ea54f808759c8e1031c437726654546eafe58ddfe8c18abe78cf  editor/build.mjs
96d008d18c1a5e361933016f2958eaa3082bffce4e503e462c33e7cd3163b2d6  editor/maquete.ts
26bb9c4beebe72c758aeb64a0a7b9e91a80679adb41f2cef9cdcaa87d5543f43  editor/projecao.ts
99a44fbee90a1e5ce80c7e3df0f8d5c489830876cdb769ff111d828a7a6d876f  editor/tests.mjs
f04fbb73fb7675b2d8316aee7a6d3663ec0ba4ac5130e11494b79df97a19e92a  editor/visita.ts
e52ff2e176d907c17efdae410012bcea9da8286aa243f05df86d11152428bb92  public/assets/site.css
3cae638ae55f47d1eada4f1e50662794da80e4bb9e4dea8716830404ddcf2f4c  public/assets/site.js
541ff52025ce4189262462e904f34725fbea7fca6aab922c6e77a425849935ff  public/assets/visita.js
546ebf579167fed9063f5f1eaf436f0a7265977e65270eaabf503b8de666d7d5  tests/publicacao.mjs'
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
for p in app/Planning.php app/core.php app/workspace-view.php bin/testar-site.php ops/publicar.php; do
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
git cat-file blob "$target:ops/publicar.php" | cmp - ops/publicar.php
verify_runtime 1.10.0
web
echo "HTTPS OK | 1.10.0 | módulo visita.js e editor 2D"
clean
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
[[ $(git rev-parse HEAD) == "$target" && -z $(git branch --show-current) ]] || fail "Checkout final divergente."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail "Origem mudou."
echo "ORIGIN PRESERVADO | $branch | main preservada"
echo "HEAD=$target | detached"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

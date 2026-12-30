<?php http_response_code(404); exit; __halt_compiler();
# CasaPlanejada 1.13.1 | Ativar a main sem reinstalar a aplicação. Limpeza somente da branch 3D.
# Padrão Muse: um comando SSH sem upload, com continuações curtas. O lançador busca o commit imutável, confere
# o SHA-256 deste arquivo inteiro e executa o Bash da linha 2 em systemd-run
# como goootech. Não executar via PHP. Verificar o journal e o retorno.
set -Eeuo pipefail
umask 077
export HOME=/home/goootech LC_ALL=C GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
root=$HOME/web/casaplanejada.goootech.net/private/casaplanejada
domain=casaplanejada.goootech.net
demo=5f81f9d71833c25fc1cb757d6ad1f93ce4f8197a
parent=a518b1ddc15fad582bd4bff468db209199341193
landing=ba8384230d9443ca96391ab92771be5b249320f5
finishes=4b80316451fc39cda26d7ee0d9b0df4660e4aba1
shared=62b47717cfbd13cb776eaa8d068a31875d208689
fps=94840c69ba00521abdd2f5392d337a39ceaa6e58
first=c45fbe2df2825631426fc1f483411d234405f1f5
fullscreen=4df87e946af11883fb44b019f1cb80cdf404102f
base=213aed74bd383a3e8086cb3092a577f7c9ab8db1
approved=6ce0c95db71099da351738ead92e683942d9560b
feature=feature/terreno-3d
keep=feature/terreno-tela-cheia
target=$1
main=refs/heads/main
tracking=refs/remotes/origin/main
repo=DiegoLuizPQ/CasaPlanejada.git
fail(){ echo "ERRO | $*" >&2; exit 1; }
trap 'echo "ERRO | linha $LINENO" >&2' ERR
[[ $target =~ ^[a-f0-9]{40}$ && $(id -un) == goootech ]] || fail "Commit ou usuario"
cd "$root"
[[ $(pwd -P) == "$root" && $(git rev-parse --show-toplevel) == "$root" ]] || fail "Raiz do clone"
[[ -d .git && ! -L .git ]] || fail "Diretorio Git"
exec 9>>.git/goootech-publish.lock
flock -n 9 || fail "Outro publicador ativo"
exec 8>>../.casa-install.lock
flock -n 8 || fail "Instalacao CasaPlanejada ocupada"
for op in MERGE_HEAD rebase-apply rebase-merge CHERRY_PICK_HEAD REVERT_HEAD sequencer index.lock BISECT_START; do
    [[ ! -e .git/$op ]] || fail "Git ocupado: $op"
done
origin=$(git config --get-all remote.origin.url)
canonical=git@github.com:$repo
host=github.com
case "$origin" in
    "$canonical") ;;
    ssh://git@ssh.github.com:443/"$repo") canonical=$origin; host=ssh.github.com ;;
    git@github-goootech:"$repo")
        export GIT_CONFIG_COUNT=1
        export GIT_CONFIG_KEY_0="url.$canonical.insteadOf"
        export GIT_CONFIG_VALUE_0="$origin" ;;
    *) fail "Origem divergente" ;;
esac
[[ $(git remote get-url --all origin) == "$canonical" ]] || fail "URL de leitura"
[[ $(git remote get-url --push --all origin) == "$canonical" ]] || fail "URL de escrita"
cfg=$(ssh -G "git@$host")
grep -Exq 'hostname (github\.com|ssh\.github\.com)' <<< "$cfg" || fail "Host SSH"
echo "Destino efetivo | $canonical"

# Não remover diretórios de trabalho nem podar registros de worktrees.
worktrees(){
    git worktree list --porcelain -z > "$dir/trees"
    python3 -I - "$dir/trees" <<'PY'
import os, pathlib, subprocess, sys
data = pathlib.Path(sys.argv[1]).read_bytes()
rows = [dict(os.fsdecode(field).partition(' ')[::2] for field in row.split(b'\0'))
        for row in data.split(b'\0\0') if row]
if not rows or rows[0].get('worktree') != os.getcwd():
    sys.exit('WORKTREE | raiz divergente')
for row in rows[1:]:
    path = pathlib.Path(row['worktree'])
    print('WORKTREE |', ascii(str(path)), '|', ascii(row.get('branch','detached')), flush=True)
    if ('detached' not in row or {'locked','prunable','branch','bare'} & row.keys()
            or not (path/'.git').is_file() or path.resolve() != path):
        sys.exit('WORKTREE | registro divergente preservado')
    if subprocess.check_output(['git','-C',str(path),'status','--porcelain','-uall']):
        sys.exit('WORKTREE | alterações preservadas')
PY
    echo "WORKTREES OK | $1"
}
clean(){
    local changes
    changes=$(git status --porcelain -uall) || fail Status
    [[ -z $changes ]] || fail "Clone com alteracoes"
}
check(){
    clean
    [[ $(git symbolic-ref HEAD) == "$main" ]] || fail "Branch atual"
    [[ $(git rev-parse HEAD) == "$target" && $(git rev-parse "$tracking") == "$target" ]] || fail "HEAD ou origin/main"
}
clean
old=$(git rev-parse HEAD)
initial=$(git branch --show-current)
echo "HEAD_INICIAL=$old | BRANCH_INICIAL=${initial:-detached}"
if [[ $initial == main ]]; then
    [[ $old == "$target" ]] || fail "Main local não está na revisão esperada"
else
    [[ -z $initial && $old == "$approved" ]] || fail "Esperava o HEAD destacado da 1.13.1"
fi
dir=$(mktemp -d "$HOME/.muse-casa-1131main.XXXXXXXX")
echo "INVENTARIO=$dir"
restore=0
finish(){
    local rc=$?
    trap - EXIT
    rm -f -- "$dir/body"
    if ((rc && restore)); then
        if [[ $(git symbolic-ref -q HEAD) == "$main" && $(git rev-parse HEAD) == "$target" ]] &&
            git diff --quiet && git diff --cached --quiet; then
            umask 022
            git switch --detach "$approved"
            echo "CÓDIGO RESTAURADO | $approved"
            php8.3 bin/testar-site.php || echo "Confira o HTTPS da revisão restaurada." >&2
        else
            echo "ATENÇÃO | Estado concorrente preservado." >&2
        fi
    fi
    exit "$rc"
}
trap finish EXIT
[[ $(git rev-list --parents -1 "$target") == "$target $approved" &&
   $(git rev-list --parents -1 "$approved") == "$approved $parent" &&
   $(git rev-list --parents -1 "$parent") == "$parent $demo" &&
   $(git rev-list --parents -1 "$demo") == "$demo $landing" &&
   $(git rev-list --parents -1 "$landing") == "$landing $finishes" &&
   $(git rev-list --parents -1 "$finishes") == "$finishes $shared" &&
   $(git rev-list --parents -1 "$shared") == "$shared $fps" &&
   $(git rev-list --parents -1 "$fps") == "$fps $first" &&
   $(git rev-list --parents -1 "$first") == "$first $fullscreen" &&
   $(git rev-list --parents -1 "$fullscreen") == "$fullscreen $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$approved" "$target") == $'M\tops/main.php' ]] || fail "Mudanca fora do script"
git diff --check "$approved" "$target"
[[ $(git ls-tree "$target" ops/main.php) == "100644 blob "* ]] || fail "Modo do script"
git merge-base --is-ancestor "$approved" "$target" || fail "Versão aprovada fora da main"
echo "VISITA 3D INTEGRADA | $approved"
[[ $(git symbolic-ref -q "$main" || :) == "" ]] || fail "Main simbolica"
heads(){ git for-each-ref --format='%(objectname) %(refname) %(symref)' refs/heads/; }
remote(){ git ls-remote --heads origin | sort -k2; }
echo "LOCAIS ANTES"
heads | tee "$dir/locais"
echo "GITHUB ANTES"
remote | tee "$dir/remotas"
only="$target"$'\t'"$main"
grep -Fxq "$only" "$dir/remotas" || fail "Main remota divergente"
delete_remote=0
while read -r oid ref; do
    [[ $ref != "$main" ]] || continue
    if [[ $ref == "refs/heads/$keep" && $oid == "$fullscreen" ]]; then
        echo "PRESERVADA | $keep | $oid"
        continue
    fi
    [[ $ref == "refs/heads/$feature" && $oid == "$approved" ]] || fail "Ref remota preservada: $ref $oid"
    delete_remote=1
done < "$dir/remotas"
prior=''
while read -r oid ref sym; do
    [[ -z $sym ]] || fail "Ref simbolica preservada: $ref"
    case "$ref" in
        "$main") [[ $oid == "$base" || $oid == "$approved" || $oid == "$target" ]] || fail "Main local divergente"
                 prior=$oid ;;
        "refs/heads/$keep") [[ $oid == "$fullscreen" ]] || fail "Tela cheia local divergente" ;;
        "refs/heads/$feature")
            [[ $oid == "$approved" ]] || fail "Commit local divergente: $ref $oid"
            echo "delete $ref $oid" >> "$dir/excluir" ;;
        *) fail "Branch local preservada: $ref $oid" ;;
    esac
done < "$dir/locais"
git for-each-ref --format='%(objectname) %(refname) %(symref)' refs/remotes/origin/ > "$dir/tracking"
while read -r oid ref sym; do
    case "$ref" in
        refs/remotes/origin/HEAD) [[ $sym == "$tracking" ]] || fail "origin/HEAD divergente" ;;
        "$tracking") [[ -z $sym && ( $oid == "$base" || $oid == "$approved" || $oid == "$target" ) ]] || fail "origin/main divergente" ;;
        "refs/remotes/origin/$keep")
            [[ -z $sym && $oid == "$fullscreen" ]] || fail "Rastreamento de tela cheia divergente" ;;
        "refs/remotes/origin/$feature")
            [[ -z $sym && $oid == "$approved" ]] || fail "Rastreamento preservado: $ref $oid" ;;
        *) fail "Rastreamento inesperado: $ref" ;;
    esac
done < "$dir/tracking"
worktrees antes
git fetch --no-auto-maintenance --no-tags --no-prune --no-recurse-submodules origin "$main:$tracking"
[[ $(git rev-parse "$tracking") == "$target" ]] || fail "Fetch divergente"
site=$HOME/web/$domain/public_html
verify_runtime(){
    [[ $(realpath "$site") == "$site" && $(realpath "$site/assets") == "$site/assets" ]] || fail "Raiz Hestia"
    [[ -f var/mariadb.ready && $(cat VERSION.txt) == 1.13.1 ]] || fail "MariaDB ou versão"
    sha256sum -c - <<'HASHES'
ca0bc79c4cde0ad64e1ec9df2882425197b5ba85704a4ac6bd67f8f99936eb25  VERSION.txt
a471f93ba2867c4aebfa64a9107b44607035e0c8a6c8e4755d9523db6c1448fd  ops/publicar.php
38daadf0c8e24421850ff3740c68ee41025ef610a48bbf1a76e79cc0ba67a098  app/tour-view.php
c6e08063caf8e3d9932661dcc7dc91623ce785befe4e672dd85374cdc41c6a65  public/index.php
7b6d68147bda9d8ceb16801621affcf2e62631bb425980962b6774400c3a6f7f  public/assets/site.css
9d278df88b9e767f9bfdd52a17be43402df7a5d251418b9079e4aba437f4beca  public/assets/site.js
80ce13fc9128ee06f62511df2f0b9bb6a38a86e60e5d2c2c19be2382a24fc4d0  public/assets/editor.js
05a333c77c7bc97b2c461bee097467ce1044ef63c98f2b0e8d80b6dae8e3d296  public/assets/visita.js
HASHES
    local p
    for p in bin/testar-site.php app/Menu.php public/index.php; do
        git cat-file blob "$approved:$p" | cmp - "$p" || fail "Arquivo divergente: $p"
    done
}
https(){
    local code
    code=$(curl -qfsS --proto '=https' --connect-timeout 6 --max-time 25 \
        -H 'Cache-Control: no-cache' "$1" -o "$dir/body" -w '%{http_code}') || fail "HTTPS $1"
    [[ $code == 200 ]] || fail "Status inesperado $code em $1"
}
menu(){
    local ext=$1 hash=$2 dest
    dest=$site/assets/quati-$hash.$ext
    if [[ $ext == html ]]; then dest=$root/var/menu-$hash.html; fi
    [[ -f $dest && ! -L $dest ]] || fail "Menu ausente ou link: $ext"
    echo "$hash  $dest" | sha256sum -c -
    https "https://quati.goootech.net/assets/conta-v1/menu.$ext"
    cmp -s "$dir/body" "$dest" || fail "Menu do Quati divergente: $ext"
    if [[ $ext != html ]]; then
        https "https://$domain/assets/quati-$hash.$ext"
        cmp -s "$dir/body" "$dest" || fail "Recurso do menu divergente: $ext"
    fi
}
web(){
    php8.3 bin/testar-site.php --publicacao
    https "https://$domain/?v=$target"
    grep -Fq 'data-example' "$dir/body" || fail "Demonstracao"
    grep -Fq '<a class="button small" href="/entrar.php">' "$dir/body" || fail "Entrada"
    if grep -Fq 'data-account-menu' "$dir/body"; then fail "Menu privado no visitante"; fi
    local file v module controls
    v=$(cat VERSION.txt)
    grep -Fq 'id="visita-3d"' "$dir/body" || fail "Seção da visita"
    grep -Fq 'property="og:title"' "$dir/body" || fail "Metadados"
    if [[ $v == 1.13.1 ]]; then
        controls=$(grep -F -A6 '<div class="sample-controls">' "$dir/body") || fail "Controles ausentes"
        [[ $controls == *'Terreno</button>'*'Planta 2D</button>'*'data-demo-tour'*'Testar em 3D</button>'* ]] || fail "Controles da demonstração"
        [[ $(grep -Fo 'href="/entrar.php"' "$dir/body" | wc -l) == 1 ]] || fail "Entrada duplicada"
        echo "HTTPS OK | Terreno, Planta 2D e Testar em 3D | Entrar no topo"
    fi
    if [[ $v == 1.13.0 || $v == 1.13.1 ]]; then
        grep -Fq 'data-login=""' "$dir/body" || fail "Sessão inesperada"
        if grep -Eq 'data-model=|id="planner"|name="csrf"' "$dir/body"; then fail "Dados privados na página pública"; fi
        [[ $(grep -Fc 'data-demo-tour' "$dir/body") == 2 ]] || fail "Botões da demonstração"
        [[ $(grep -Fc '<dialog id="tour"' "$dir/body") == 1 ]] || fail "Diálogo da demonstração"
        module=$(sha256sum < public/assets/visita.js)
        grep -Fq "data-module=\"/assets/visita.${module%% *}.js\"" "$dir/body" || fail "Módulo da visita"
        echo "HTTPS OK | demonstração 3D pública | visitante, botões e módulo"
    fi
    for file in maquete-3d.webp primeira-pessoa.webp; do
        grep -Fq "src=\"/assets/$file?v=$v\"" "$dir/body" || fail "Prévia ausente: $file"
    done
    for file in maquete-3d.webp primeira-pessoa.webp; do
        https "https://$domain/assets/$file?v=$v"
        cmp -s "$dir/body" "public/assets/$file" || fail "Imagem divergente: $file"
    done
    echo "HTTPS OK | página pública, maquete e primeira pessoa"
    echo "HTTPS OK | CasaPlanejada $(cat VERSION.txt) | demonstração, login e foto protegida"
    menu html a276fea5125e70e9f6748fdbb5bd23a4275faabf78be229624468e418fef4c66
    menu css c4a796815d2ca871ab6ade13d48b14cc8071dc07789a2a252965c8c46fe33ffa
    menu js 0a3104a28d3a4b61151c61ff812193c478bacc064f0d669853468a7e1656981e
    echo "HTTPS OK | menu do Quati | HTML, CSS e JS conferidos"
    rm -f "$dir/body"
}
verify_runtime
web
worktrees pre-checkout
[[ $(git rev-parse HEAD) == "$old" && $(git branch --show-current) == "$initial" ]] || fail "Checkout mudou"
heads | cmp - "$dir/locais" || fail "Inventario local mudou"
clean
umask 022
if [[ $initial != main ]]; then
    [[ -n $prior ]] || fail "Main local ausente"
    git merge-base --is-ancestor "$prior" "$target" || fail "Histórico divergente"
    git update-ref --no-deref -m "CasaPlanejada 1.13.1 main" "$main" "$target" "$prior"
    restore=1
    git switch main
fi
umask 077
git branch --set-upstream-to=origin/main main
check
git cat-file blob "$target:ops/main.php" | cmp - ops/main.php
php8.3 -l ops/main.php
verify_runtime
web
check
echo "MAIN ATIVA | $target"
remote | cmp - "$dir/remotas" || fail "Inventario remoto mudou"
worktrees pre-push
heads > "$dir/ativos"
grep -v ' refs/heads/main ' "$dir/ativos" > "$dir/outros" || [[ $? == 1 ]]
grep -v ' refs/heads/main ' "$dir/locais" > "$dir/esperados" || [[ $? == 1 ]]
cmp "$dir/outros" "$dir/esperados" || fail "Branches locais mudaram"
check
git merge-base --is-ancestor "$approved" refs/heads/main || fail "Branch nao integrada"
[[ $(git ls-remote --exit-code origin "$main") == "$only" ]] || fail "Main remota mudou"
# A main passou nas verificações. Uma falha de limpeza não deve desfazer a ativação.
restore=0
awk -v branch="refs/heads/$feature" '$2 != branch' "$dir/remotas" > "$dir/esperadas"
if ((delete_remote)); then
    ref=refs/heads/$feature
    git -c remote.origin.mirror=false push --atomic --no-follow-tags "--force-with-lease=$ref:$approved" origin ":$ref" || fail "Limpeza remota recusada"
    echo "REMOVIDA NO GITHUB | $feature | $approved"
fi
echo "GITHUB DEPOIS"
remote | tee "$dir/final"
cmp "$dir/final" "$dir/esperadas" || fail "GitHub divergente"
check
worktrees pre-exclusao-local
if [[ -s $dir/excluir ]]; then
    { echo "verify $main $target"; cat "$dir/excluir"; } | git update-ref --no-deref --stdin
    sed 's/^delete /REMOVIDA LOCAL | /' "$dir/excluir"
fi
git remote set-head origin main
ref=refs/remotes/origin/$feature
if git show-ref --verify --quiet "$ref"; then
    [[ $(git for-each-ref --format='%(objectname):%(symref)' "$ref") == "$approved:" ]] || fail "Rastreamento divergente"
    git update-ref --no-deref -d "$ref" "$approved"
fi
if git show-ref --verify --quiet "$ref"; then fail "Rastreamento 3D restante"; fi
[[ $(git symbolic-ref refs/remotes/origin/HEAD) == "$tracking" ]] || fail "origin/HEAD"
echo "LOCAIS DEPOIS"
git show-ref --heads
awk -v branch="refs/heads/$feature" '$2 != branch' "$dir/ativos" > "$dir/esperadas-locais"
heads | cmp - "$dir/esperadas-locais" || fail "Branches locais divergentes"
git branch -r
worktrees final
verify_runtime
web
git cat-file blob "$target:ops/main.php" | cmp - ops/main.php
remote | cmp -s - "$dir/final" || fail "GitHub mudou"
check
unset GIT_CONFIG_COUNT GIT_CONFIG_KEY_0 GIT_CONFIG_VALUE_0
[[ $(git config --get-all remote.origin.url) == "$origin" ]] || fail "Origin alterado"
echo "ORIGIN PRESERVADO"
echo "BRANCH=main"
echo "HEAD=$target"
echo "CICLO 3D ENCERRADO | feature/terreno-3d ausente no clone e no GitHub"

echo "PUBLICAÇÃO VERIFICADA | CasaPlanejada | $target | HTTPS OK | Git limpo"

<?php http_response_code(404); exit; __halt_compiler();
# CasaPlanejada 1.9.1 | Concluir o ciclo do README aprovado.
# Padrão Muse: um comando SSH sem upload, com continuações curtas. O lançador busca o commit imutável, confere
# o SHA-256 deste arquivo inteiro e executa o Bash da linha 2 em systemd-run
# como goootech. Não executar via PHP. Verificar o journal e o retorno.
set -Eeuo pipefail
umask 077
export HOME=/home/goootech LC_ALL=C GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
root=$HOME/web/casaplanejada.goootech.net/private/casaplanejada
domain=casaplanejada.goootech.net
base=1646fa8429b480f7644162495d217ad3a6ee750f
approved=30d1a557a30b55e5d7efe10b4574613853f1370e
feature=docs/readme-portfolio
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
case "$initial" in main|"$feature"|"") ;; *) fail "Branch inesperada" ;; esac
[[ $old == "$approved" || $old == "$target" ]] || fail "HEAD fora da publicacao aprovada"
dir=$(mktemp -d "$HOME/.muse-c-docs-main.XXXXXXXX")
echo "INVENTARIO=$dir"
trap 'rm -f -- "$dir/response" "$dir/body" "$dir/h" "$dir/answer" "$dir/headers"' EXIT
[[ $(git rev-list --parents -1 "$target") == "$target $approved" ]] || fail "Pai da main"
[[ $(git rev-list --parents -1 "$approved") == "$approved $base" ]] || fail "Base publicada"
[[ $(git diff --no-renames --name-status "$approved" "$target") == $'M\tops/main.php' ]] || fail "Mudanca fora do script"
git diff --check "$approved" "$target"
[[ $(git ls-tree "$target" ops/main.php) == "100644 blob "* ]] || fail "Modo do script"
git merge-base --is-ancestor "$approved" "$target" || fail "README fora da main"
echo "README INTEGRADO | $approved"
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
    [[ $ref == "refs/heads/$feature" && $oid == "$approved" ]] || fail "Ref remota preservada: $ref $oid"
    delete_remote=1
done < "$dir/remotas"
prior=''
while read -r oid ref sym; do
    [[ -z $sym ]] || fail "Ref simbolica preservada: $ref"
    case "$ref" in
        "$main") [[ $oid == "$base" || $oid == "$approved" || $oid == "$target" ]] || fail "Main local divergente"
                 prior=$oid ;;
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
    sha256sum -c - <<'HASHES'
2856a14bf0aa1dbb62ef9c461c1fd4bb9ad7cb6eb9b8189ca476beed2cb5d857  README.md
7d4c7e52b4d12ed407a1836c9dea24f42950f9898ed09bf47db33d3d9ca1ffdd  ops/readme.php
80917da5be3eb91167ca1c45db3562555b6b05d55d354f54b4b6ab82f5d19bc2  docs/terreno.png
6ea567ffc319fba5ced29ed4a9617d8d8ec2c14a7ddc82f072e1f5659552e11e  docs/planta-2d.png
HASHES
    [[ $(realpath "$site") == "$site" && $(realpath "$site/assets") == "$site/assets" ]] || fail "Raiz Hestia"
    [[ -f var/mariadb.ready && $(cat VERSION.txt) == 1.9.1 ]] || fail "MariaDB ou versao"
    echo "28cf4921fb93e398f4124fa2e98f10a914df25753dfb25e43aeec220e9ac035a  ops/publicar.php" | sha256sum -c -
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
    grep -Fq 'Entrar com Quati' "$dir/body" || fail "Entrada"
    if grep -Fq 'data-account-menu' "$dir/body"; then fail "Menu privado no visitante"; fi
    echo "HTTPS OK | CasaPlanejada 1.9.1 | demonstração, login e foto protegida"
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
if [[ $initial == main ]]; then
    git merge --ff-only --no-edit "$target"
else
    if [[ -n $prior ]]; then
        git merge-base --is-ancestor "$prior" "$target" || fail "Historico divergente"
        git update-ref --no-deref -m 'CasaPlanejada README main' "$main" "$target" "$prior"
    else
        git branch main "$target"
    fi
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
if ((delete_remote)); then
    ref=refs/heads/$feature
    git -c remote.origin.mirror=false push --atomic --no-follow-tags "--force-with-lease=$ref:$approved" origin ":$ref" || fail "Limpeza remota recusada"
    echo "REMOVIDA NO GITHUB | $feature | $approved"
fi
echo "GITHUB DEPOIS"
remote | tee "$dir/final"
[[ $(cat "$dir/final") == "$only" ]] || fail "GitHub divergente"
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
git for-each-ref --format='%(refname)' refs/remotes/origin/ | sort > "$dir/rastreamento-final"
printf '%s\n' refs/remotes/origin/HEAD "$tracking" | cmp -s - "$dir/rastreamento-final" || fail "Rastreamento"
[[ $(git symbolic-ref refs/remotes/origin/HEAD) == "$tracking" ]] || fail "origin/HEAD"
echo "LOCAIS DEPOIS"
git show-ref --heads
[[ $(git for-each-ref --format='%(refname)' refs/heads/) == "$main" ]] || fail "Branches locais restantes"
git branch -r
worktrees final
verify_runtime
git ls-remote --heads origin | cmp -s - "$dir/final" || fail "Main mudou"
web
check
unset GIT_CONFIG_COUNT GIT_CONFIG_KEY_0 GIT_CONFIG_VALUE_0
[[ $(git config --get-all remote.origin.url) == "$origin" ]] || fail "Origin alterado"
echo "ORIGIN PRESERVADO"
echo "BRANCH=main"
echo "HEAD=$target"
echo "SOMENTE MAIN | local e GitHub"

echo "PUBLICAÇÃO VERIFICADA | CasaPlanejada | $target | HTTPS OK | Git limpo"

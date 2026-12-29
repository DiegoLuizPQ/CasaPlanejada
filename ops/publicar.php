<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/menu-quati-compartilhado
base=fe0b9d2b7e1753f1fa1d979933a59cb9304e7c6d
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
    git@github-goootech:DiegoLuizPQ/"$repo".git|git@github-quati:DiegoLuizPQ/Quati.git)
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
clean(){
    local changes
    changes=$(git status --porcelain --untracked-files=normal) || fail Git
    [[ -z $changes ]] || fail "Há arquivos locais. Preservados."
    for op in rebase-apply rebase-merge MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD sequencer index.lock; do
        [[ ! -e .git/$op ]] || fail "Operação Git pendente."
    done
}
clean
old=$(git rev-parse HEAD)
previous=$(git branch --show-current)
echo "INÍCIO | $repo | $old | ${previous:-destacado}"
[[ $old == "$base" || $old == "$target" ]] || fail "HEAD diferente da base prevista."
ref=refs/heads/$branch
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch divergente"
git fetch --no-auto-maintenance --no-tags --no-prune origin "$ref:refs/remotes/origin/$branch"
[[ $(git rev-parse "$target^") == "$base" && $(git rev-parse "refs/remotes/origin/$branch") == "$target" ]] || fail "Destino divergente."
git diff --check "$base" "$target"
stage=$(mktemp -d "$HOME/.publish-$repo.XXXXXXXX")
active=0
recover(){ :; }
finish(){
    local rc=$?
    trap - EXIT
    if ((rc && active)); then
        echo "FALHA | Voltando ao código $old"
        if [[ $(git rev-parse HEAD) == "$target" ]] && git diff --quiet && git diff --cached --quiet; then
            if [[ -n $previous ]]; then git switch -q "$previous"; else git switch -q --detach "$old"; fi
            [[ $(git rev-parse HEAD) == "$old" ]] || fail "Revise o HEAD anterior."
            recover
            echo "CÓDIGO RESTAURADO | $old"
        else echo "ATENÇÃO | Mudança concorrente. Confira o clone." >&2; fi
    fi
    rm -rf -- "$stage"
    exit "$rc"
}
trap finish EXIT
activate(){
    clean
    [[ $(git rev-parse HEAD) == "$old" ]] || fail "HEAD mudou."
    if [[ $old != "$target" ]]; then
        umask 022
        git switch -q --detach "$target"
        active=1
        umask 077
    fi
    [[ $(git rev-parse HEAD) == "$target" ]] || fail "Checkout divergente."
}
https(){
    curl -qfsS --proto '=https' --connect-timeout 6 --max-time 25 -H 'Cache-Control: no-cache' "https://$domain$1" -o "$stage/body"
}
site=$HOME/web/casaplanejada.goootech.net/public_html
[[ $(realpath "$site") == "$site" && $(realpath "$site/assets") == "$site/assets" && -f var/mariadb.ready ]] || fail "Verifique Hestia e MariaDB."
exec 8>>"$HOME/web/casaplanejada.goootech.net/private/.casa-install.lock"
flock -n 8 || fail "Outra instalação está em andamento."
git archive "$target" public app/Menu.php bin/testar-site.php VERSION.txt | tar -x -C "$stage"
php8.3 -l "$stage/app/Menu.php"
php8.3 -l "$stage/public/index.php"
for file in site.css site.js editor.js; do
    sourceFile=$stage/public/assets/$file
    hash=$(sha256sum < "$sourceFile")
    dest=$site/assets/${file%.*}.${hash%% *}.${file##*.}
    [[ ! -L $dest ]] || fail "Destino inesperado."
    if [[ -e $dest ]]; then cmp "$sourceFile" "$dest"
    else
        tmp=$(mktemp "$site/assets/.novo.XXXXXXXX")
        install -m 0644 "$sourceFile" "$tmp"
        mv -n "$tmp" "$dest"
        cmp "$sourceFile" "$dest"
    fi
done
php8.3 "$stage/bin/testar-site.php" --recursos
private=$root/var
install_menu(){
    local ext=$1 hash=$2 dest mode=0644 tmp
    dest=$site/assets/quati-$hash.$ext
    if [[ $ext == html ]]; then dest=$private/menu-$hash.html; mode=0600; fi
    curl -qfsS --proto '=https' --max-time 20 "https://quati.goootech.net/assets/conta-v1/menu.$ext" -o "$stage/menu.$ext"
    echo "$hash  $stage/menu.$ext" | sha256sum -c -
    [[ ! -L $dest ]] || fail "Link inesperado"
    if [[ ! -e $dest ]]; then
        tmp=$(mktemp "$(dirname "$dest")/.conta-XXXXXXXX")
        install -m "$mode" "$stage/menu.$ext" "$tmp"
        mv -n "$tmp" "$dest"
    fi
    cmp "$stage/menu.$ext" "$dest"
    if [[ $ext != html ]]; then
        https "/assets/quati-$hash.$ext"
        cmp "$stage/body" "$dest"
    fi
}
install_menu html a276fea5125e70e9f6748fdbb5bd23a4275faabf78be229624468e418fef4c66
install_menu css c4a796815d2ca871ab6ade13d48b14cc8071dc07789a2a252965c8c46fe33ffa
install_menu js 0a3104a28d3a4b61151c61ff812193c478bacc064f0d669853468a7e1656981e
echo "HTTPS OK | menu do Quati | HTML, CSS e JS fixados"
activate
php8.3 bin/testar-site.php --publicacao
https "/?v=$target"
grep -Fq 'data-example' "$stage/body"
grep -Fq 'Entrar com Quati' "$stage/body"
if grep -Fq 'data-account-menu' "$stage/body"; then fail "Menu privado no visitante"; fi
echo "HTTPS OK | CasaPlanejada 1.9.1 | demonstração, login e foto protegida"
clean
[[ $(git rev-parse HEAD) == "$target" ]] || fail "HEAD mudou durante a verificação."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail Origin
echo "ORIGIN PRESERVADO | HEAD=$target | sem merge"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

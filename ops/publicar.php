<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/inicio-planta-terreno
base=f70426161096c0a0fe42211f4778cec31965455a
root=$HOME/web/casaplanejada.goootech.net/private/casaplanejada
domain=casaplanejada.goootech.net
target=${1:?Informe o commit aprovado}
fail(){ echo "INTERROMPIDO | $*" >&2; exit 1; }
[[ $(id -un) == goootech && $target =~ ^[0-9a-f]{40}$ ]] || fail "Usuário ou commit incorreto."
cd "$root"
[[ $(pwd -P) == "$root" && $(git rev-parse --show-toplevel) == "$root" && -d .git && ! -L .git ]] || fail "Clone incorreto."
case "$(git remote get-url origin)" in
    git@github.com:DiegoLuizPQ/"$repo".git|ssh://git@ssh.github.com:443/DiegoLuizPQ/"$repo".git) ;;
    *) fail "Origem incorreta." ;;
esac
exec 9>>.git/goootech-publish.lock
flock -n 9 || fail "Outro publicador está ativo."
clean(){
    [[ -z $(git status --porcelain --untracked-files=normal) ]] || fail "Há arquivos locais. Preservados."
    for op in rebase-apply rebase-merge MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD sequencer index.lock; do
        [[ ! -e .git/$op ]] || fail "Operação Git pendente."
    done
}
clean
old=$(git rev-parse HEAD)
previous=$(git branch --show-current)
echo "INÍCIO | $repo | $old | ${previous:-destacado}"
[[ $old == "$base" || $old == "$target" ]] || fail "HEAD diferente da base prevista."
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
    curl -fsS --proto '=https' --connect-timeout 6 --max-time 25 -H 'Cache-Control: no-cache' "https://$domain$1" -o "$stage/body"
}
site=$HOME/web/casaplanejada.goootech.net/public_html
[[ $(realpath "$site") == "$site" && $(realpath "$site/assets") == "$site/assets" && -f var/mariadb.ready ]] || fail "Verifique Hestia e MariaDB."
exec 8>>"$HOME/web/casaplanejada.goootech.net/private/.casa-install.lock"
flock -n 8 || fail "Outra instalação está em andamento."
git archive "$target" public bin/testar-site.php VERSION.txt | tar -x -C "$stage"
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
activate
php8.3 bin/testar-site.php --publicacao
https "/?v=$target"
grep -Fq 'data-example' "$stage/body"
grep -Fq 'Entrar com Quati' "$stage/body"
clean
[[ $(git rev-parse HEAD) == "$target" ]] || fail "HEAD mudou durante a verificação."
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

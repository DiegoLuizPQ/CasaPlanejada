<?php http_response_code(404); exit; __halt_compiler();
# O lançador confere o SHA-256 do arquivo inteiro e executa a partir da segunda linha.
set +x
set -Eeuo pipefail
umask 077
export HOME=/home/goootech GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
repo=CasaPlanejada
branch=feature/terreno-3d
parent=4b80316451fc39cda26d7ee0d9b0df4660e4aba1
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
    version=1.12.0
elif [[ $old == "$target" && -z $previous ]]; then
    version=1.12.1
else
    fail "Esperava a revisão destacada 1.12.0 publicada ou o destino já ativo."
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
   $(git rev-list --parents -1 "$parent") == "$parent $shared" &&
   $(git rev-list --parents -1 "$shared") == "$shared $fps" &&
   $(git rev-list --parents -1 "$fps") == "$fps $first" &&
   $(git rev-list --parents -1 "$first") == "$first $fullscreen" &&
   $(git rev-list --parents -1 "$fullscreen") == "$fullscreen $base" ]] || fail "Histórico divergente."
[[ $(git diff --no-renames --name-status "$parent" "$target") == $'M\tREADME.md\nM\tVERSION.txt\nM\tapp/projects-view.php\nM\tdocs/ambiente-3d.md\nM\tops/main.php\nA\tpublic/assets/maquete-3d.webp\nA\tpublic/assets/primeira-pessoa.webp\nM\tpublic/assets/site.css\nM\tpublic/index.php\nM\tpublic/manifest.php' ]] || fail "Mudança fora do escopo."
git diff --check "$base" "$target"
[[ $(git ls-tree "$target" README.md VERSION.txt app/projects-view.php docs/ambiente-3d.md ops/main.php public/assets/maquete-3d.webp public/assets/primeira-pessoa.webp public/assets/site.css public/index.php public/manifest.php | grep -c '^100644 blob ') == 10 ]] || fail "Modo inválido."
checks='72202d0379b8dbe5a76c0dd13f8dcbbe88392cb5acf01d2be390983f57eb0671  README.md
d723798f2436b46872ee9a012632d6f5602ab9297be05780a79ba29733f8a532  VERSION.txt
1dd82563fe69dc0090fd5395c0da88a1efad1a3fafd63ad525b4cf55b2cc35ca  app/projects-view.php
d4a7ea99cc4c39f1ab4fe38afe6d3b8b805f9a15c486a36ce39431046f89d57c  docs/ambiente-3d.md
a4647ec02f034e8a190cacf72aaf043055022f7e894b26bb884327c9eb69f393  public/assets/maquete-3d.webp
349fda7c0bb851e3becc4704e88b3d3bad3529ea337f26df77fdf73382ec5f94  public/assets/primeira-pessoa.webp
073101dfbe62ba4e40721bcdf4cae3e6a488f9cfe85b3484239f080845e19c19  public/assets/site.css
1fa0c3fb8683f4f3f6001f865abf92671ed453a76bc45adbc56b877d85289521  public/index.php
ce83fb7403ae7a00846facf23c456f0ab84215e7dc959a5e01cd432420566089  public/manifest.php'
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
    if [[ $(cat VERSION.txt) == 1.12.1 ]]; then
        local file
        grep -Fq 'id="visita-3d"' "$stage/body" || fail "Seção da visita"
        grep -Fq 'property="og:title"' "$stage/body" || fail "Metadados"
        for file in maquete-3d.webp primeira-pessoa.webp; do
            grep -Fq "src=\"/assets/$file?v=1.12.1\"" "$stage/body" || fail "Prévia ausente: $file"
        done
        for file in maquete-3d.webp primeira-pessoa.webp; do
            https "https://$domain/assets/$file?v=1.12.1"
            cmp -s "$stage/body" "public/assets/$file" || fail "Imagem divergente: $file"
        done
        echo "HTTPS OK | página pública, maquete e primeira pessoa"
    fi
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
for p in public/index.php public/manifest.php app/projects-view.php bin/testar-site.php ops/main.php; do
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
verify_runtime 1.12.1
web
echo "HTTPS OK | 1.12.1 | editor 2D e visita 3D"
clean
verify_main
[[ $(git ls-remote --exit-code origin "$ref") == "$target"$'\t'"$ref" ]] || fail "Branch mudou."
[[ $(git rev-parse HEAD) == "$target" && -z $(git branch --show-current) ]] || fail "Checkout final divergente."
[[ $(git config --get-all remote.origin.url) == "$original" ]] || fail "Origem mudou."
echo "ORIGIN PRESERVADO | $branch | main preservada"
echo "HEAD=$target | detached"
echo "PUBLICAÇÃO VERIFICADA | $repo | $target | HTTPS OK | Git limpo"

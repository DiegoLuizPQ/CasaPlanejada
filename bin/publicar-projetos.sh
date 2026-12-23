#!/usr/bin/env bash
# Uma execução, duas etapas coordenadas. Não há push nem merge no servidor.
set +x
set -Eeuo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND='ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
web=/home/goootech/web/casaplanejada.goootech.net
app=$web/private/casaplanejada
site=$web/public_html
q=/home/goootech/web/quati.goootech.net/public_html
base=e86c50fe5a06865ba6d68dd97bf706e53fc07b1c
qb=feature/quati-casaplanejada-sso
qbase=20d732d8957578041b6029b786c4e3f6740e349b
nav=761494dde799ed7ab6bb5fd9c40fbb72aa9211f6
qt=122dc70bae67889cf3e91b9decbb7ab60aabdd04
release=fc52db17191752aec7da3f016699331ff6089718
priorRepair=23d6a2430445b22c046920c07c8a14d38577ef32
to=$1
stop() { echo "INTERROMPIDO | $*" >&2; exit 1; }
trap 'echo "Falha na linha $LINENO" >&2' ERR
qgit() { git -C "$q" "$@"; }
clean() {
    [[ -z $(git status --porcelain) ]] && qgit diff --quiet && qgit diff --cached --quiet || stop 'Há mudanças locais.'
}
origin() {
    case "$(git -C "$1" remote get-url origin)" in
        "git@github.com:DiegoLuizPQ/$2.git"|"ssh://git@ssh.github.com:443/DiegoLuizPQ/$2.git") ;;
        *) stop "Origem SSH de $2 divergente." ;;
    esac
}
# O SimpleSAMLphp executa a cópia em vendor, não o arquivo do checkout.
sourcePath=oidc/modules/quati/src/Continuity.php
runtime=$q/oidc/vendor/simplesamlphp/simplesamlphp/modules/quati/src/Continuity.php
previousHash=67ada8dc28138b06fdfdc99eccdc418af3e3ee8f985ff5459433bd7a641a1bd9
targetHash=6daed8bb0b728c9dfde83780905e05596ba1fa551f116299a056fdaf8caa169f
changed=0
digest() { sha256sum -- "$1" | cut -d' ' -f1; }
runtime_state() {
    [[ -f $runtime && ! -L $runtime && $(realpath "$runtime") == "$runtime" && -r $runtime ]] ||
        stop 'Caminho inesperado do módulo instalado.'
    local installed
    installed=$(digest "$runtime")
    echo "Continuity.php | instalado=$installed | esperado=$targetHash"
    case "$installed" in
        "$targetHash") echo 'RUNTIME_ATUAL' ;;
        "$previousHash") echo 'RUNTIME_ANTERIOR | a cópia instalada aceita somente mutum-web.' ;;
        *) stop 'Módulo fora das duas versões conhecidas. Nenhum arquivo sobrescrito.' ;;
    esac
}
verify_entry() {
    # A VM mantém a rota de cancelamento do Mutum. O par de arquivos veio de
    # feature/quati-mutum-cancelamento-mfa em 8b35a1f5fbe1cb04aabe44aae24d146b4eaf1175.
    local entry=public/oidc/module.php policy=backend/src/Service/OidcEntryPolicy.php
    local file entryHash policyHash
    for file in "$entry" "$policy"; do
        [[ -f $q/$file && $(realpath "$q/$file") == "$q/$file" ]] || stop "Caminho OIDC inesperado: $file"
        qgit show "HEAD:$file" | cmp -s - "$q/$file" || stop "Arquivo divergente do HEAD do Quati: $file"
    done
    qgit diff --quiet HEAD~2 HEAD -- "$entry" "$policy" || stop 'A publicação modificou a entrada OIDC local.'
    entryHash=$(digest "$q/$entry")
    policyHash=$(digest "$q/$policy")
    if [[ $entryHash == 90418d6fe41d92949a6bb3283fdf7a6328f9d287880c639c4e1d2b27a3684c17 &&
          $policyHash == 13cfad7686a9c80d7c5ea39d50d81ac767d5930973414ced5f84bc48f76d9dd3 ]]; then
        echo 'ENTRADA_OIDC_OK | MFA de cancelamento do Mutum preservado.'
    elif qgit diff --quiet "$qt" HEAD -- "$entry" "$policy"; then
        echo 'ENTRADA_OIDC_OK | Revisão de referência do Quati.'
    else
        echo "SHA256 | module.php=$entryHash | OidcEntryPolicy.php=$policyHash" >&2
        stop 'Par de arquivos OIDC fora das revisões aprovadas.'
    fi
}
verify_source() {
    [[ $(qgit show "$qt:$sourcePath" | sha256sum | cut -d' ' -f1) == "$targetHash" &&
       $(digest "$q/$sourcePath") == "$targetHash" ]] || stop 'Fonte do módulo divergente.'
    verify_entry
    php -l "$q/$sourcePath" >/dev/null
}
replace_runtime() {
    local from=$1 expected=$2 wanted=$3 temp
    [[ $(digest "$from") == "$wanted" && -w $(dirname "$runtime") ]] || return 1
    temp=$(mktemp "$(dirname "$runtime")/.casa-XXXXXXXX.php") || return 1
    if cat "$from" > "$temp" && chmod --reference="$runtime" "$temp" &&
       [[ $(digest "$temp") == "$wanted" && $(digest "$runtime") == "$expected" ]] &&
       mv -T "$temp" "$runtime"; then
        return 0
    fi
    rm -f -- "$temp"
    return 1
}
install_runtime() {
    verify_source
    runtime_state
    if [[ $(digest "$runtime") == "$previousHash" ]]; then
        cp -- "$runtime" "$backup/Continuity.before.php"
        [[ $(digest "$backup/Continuity.before.php") == "$previousHash" ]] || stop 'Resguardo inválido.'
        changed=1
        replace_runtime "$q/$sourcePath" "$previousHash" "$targetHash" || stop 'Troca do módulo falhou.'
        echo 'RUNTIME_SINCRONIZADO'
    fi
    cmp -s "$runtime" "$q/$sourcePath" || stop 'Cópia do módulo divergente.'
}
undo_runtime() {
    if [[ $changed == 1 && $(digest "$runtime") != "$previousHash" ]]; then
        replace_runtime "$backup/Continuity.before.php" "$targetHash" "$previousHash" &&
            [[ $(digest "$runtime") == "$previousHash" ]] || return 1
    fi
    return 0
}
# O contrato do Quati autentica o cliente ANTES de validar o corpo.
# Sem access_token, 400 invalid_request comprova que passou pelo portão de cliente.
# Nenhum usuário, sessão, desafio ou token é criado. Nunca imprimir a resposta.
probe_client() {
    php -d display_errors=0 -d zend.exception_ignore_args=1 -r '
    try {
        $c=json_decode(file_get_contents("var/config.json"),true,8,JSON_THROW_ON_ERROR);
        if ($c["client"] !== "casaplanejada-web" || $c["issuer"] !== "https://quati.goootech.net"
            || !preg_match("/^[a-f0-9]{64}$/D",$c["secret"])) exit(1);
        $h=curl_init("https://quati.goootech.net/oidc/module.php/quati/activity-challenge");
        curl_setopt_array($h, [
            CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION=>false,
            CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
            CURLOPT_CONNECTTIMEOUT=>5, CURLOPT_TIMEOUT=>12, CURLOPT_RETURNTRANSFER=>true,
            CURLOPT_HTTPAUTH=>CURLAUTH_BASIC, CURLOPT_USERPWD=>$c["client"].":".$c["secret"],
            CURLOPT_HTTPHEADER=>["Accept: application/json"], CURLOPT_POSTFIELDS=>""
        ]);
        $body=curl_exec($h);
        $status=curl_getinfo($h,CURLINFO_RESPONSE_CODE);
        $payload=is_string($body) ? json_decode($body,true) : null;
        $error=is_array($payload) && count($payload) === 1 ? ($payload["error"] ?? "") : "";
        if ($status===400 && $error==="invalid_request") {
            echo "CLIENTE_ACEITO | Quati validou o cliente antes de recusar a ausência de token de usuário.\n";
            exit(0);
        }
        if ($status===401 && $error==="invalid_client") {
            echo "CLIENTE_RECUSADO | HTTP 401 invalid_client\n";
            exit(2);
        }
        echo "Resposta inesperada na continuidade | HTTP $status | curl ".curl_errno($h)."\n";
    } catch (Throwable $e) { echo "Falha local no teste de continuidade.\n"; }
    exit(1);'
}
confirm_runtime() {
    verify_source
    [[ $(digest "$runtime") == "$targetHash" ]] || stop 'Runtime OIDC desatualizado.'
    local delay result
    for delay in 0 3 6; do
        if ((delay)); then sleep "$delay"; fi
        if probe_client; then return 0; else result=$?; fi
        [[ $result == 2 && $changed == 1 ]] || break
    done
    stop 'Não foi possível confirmar a autenticação do cliente no Quati.'
}

cd "$app"
[[ $(id -un) == goootech && $(pwd -P) == "$app" && $(realpath "$q") == "$q" && -d $site/assets && ! -L $site && ! -L $site/assets ]] || stop 'Verifique usuário e caminhos.'
exec 9>"$web/private/.casa-install.lock"
flock -n 9 || stop 'Há outra publicação em andamento.'
origin "$app" CasaPlanejada
origin "$q" Quati
old=$(qgit rev-parse HEAD)
echo "Estado inicial | CasaPlanejada $(git rev-parse HEAD) | Quati $old"
[[ $to =~ ^[0-9a-f]{40}$ && $(git rev-parse "$to^") == "$priorRepair" &&
   $(git rev-parse "$priorRepair^") == "$release" && $(git rev-parse "$release^") == "$base" &&
   $(git show "$to:VERSION.txt") == 1.1.0 ]] || stop 'Destino inválido.'
[[ $(git diff --name-only "$release" "$to") == bin/publicar-projetos.sh ]] || stop 'Alterações fora do atualizador.'
files=(frontend/templates/_account-navigation.html.twig frontend/templates/_icons.html.twig tests/e2e/account-responsive.spec.mjs backend/src/Release.php docs/responsive-navigation.md config/oidc-trusted-clients.php backend/src/Service/TrustedOidcClients.php oidc/modules/quati/src/Continuity.php tests/TrustedOidcClientsTest.php)
if [[ ${2:-} == --conferir || ${2:-} == --reparar-runtime ]]; then
    start=$(git rev-parse HEAD)
    [[ ( $2 == --conferir || $old == 3f23f15* ) && ( $start == "$to" || ( $2 == --reparar-runtime && $start == "$release" ) ) && $(cat VERSION.txt) == 1.1.0 && $(qgit rev-parse HEAD~2) == 107bddb* ]] || stop 'Commits publicados divergentes.'
    clean
    qgit diff --quiet "$old" "$qt" -- "${files[@]}" || stop 'Conteúdo da atualização do Quati divergente.'
    exclude=()
    for f in "${files[@]}"; do exclude+=(":(exclude)$f"); done
    qgit diff --quiet HEAD~2 HEAD -- . "${exclude[@]}" || stop 'Arquivos extras modificados no Quati.'
    [[ -f var/projects.sqlite && ! -L var/projects.sqlite && $(stat -c %a var/projects.sqlite) == 600 ]] || stop 'SQLite privado inválido.'
    php -r '$db=new PDO("sqlite:var/projects.sqlite"); exit($db->query("PRAGMA quick_check")->fetchColumn()==="ok" ? 0 : 1);'
    (cd "$q" && php bin/check-oidc-trust)
    php bin/conferir-registro.php "$q" --require-session
    php bin/verificar.php
    php bin/testar-site.php
    (cd "$q" && php bin/oidc-continuity --check) | php -r '
    $r=json_decode(stream_get_contents(STDIN),true);
    exit(($r["enabled"]??false) === true && ($r["schema_ready"]??false) === true ? 0 : 1);' || stop 'Continuidade central indisponível.'
    runtime_state
    verify_source
    if [[ $2 == --reparar-runtime ]]; then
        if [[ $start == "$release" && $(digest "$runtime") == "$targetHash" ]]; then
            if probe_client; then echo 'CLIENTE_JA_ACEITO | Investigue o retorno OIDC nos logs filtrados.'; fi
            stop 'A cópia já estava atualizada. Nada foi alterado.'
        fi
        backup=$(mktemp -d "$web/private/continuidade-before.XXXXXXXX")
        echo "Resguardo privado $backup"
        printf '%s\n' "$start" "$old" > "$backup/commits"
        if [[ $(digest "$runtime") == "$previousHash" ]]; then
            if probe_client; then stop 'Cliente aceito apesar da cópia antiga. Confira o runtime efetivo.'
            else rc=$?; [[ $rc == 2 ]] || stop 'Resposta inicial diferente da recusa prevista. Nenhuma troca.'; fi
        fi
        rollback_repair() {
            local rc=$? ok=1
            trap - ERR EXIT TERM INT
            set +e
            undo_runtime || ok=0
            if [[ $(git rev-parse HEAD) == "$to" && $start == "$release" ]]; then
                git switch --detach "$start" || ok=0
            fi
            if [[ $ok == 1 && $(git rev-parse HEAD) == "$start" && $(qgit rev-parse HEAD) == "$old" ]]; then
                echo 'ALTERACAO_DESFEITA | Estado anterior preservado. Login ainda não confirmado.'
            else
                echo "ATENÇÃO | Confira o resguardo $backup"
            fi
            exit "$rc"
        }
        clean
        [[ $(qgit rev-parse HEAD) == "$old" && $(git rev-parse HEAD) == "$start" ]] || stop 'HEAD alterado.'
        trap rollback_repair EXIT
        trap 'exit 143' TERM INT
        install_runtime
        if [[ $start != "$to" ]]; then git switch --detach "$to"; fi
    fi
    confirm_runtime
    clean
    [[ $(git rev-parse HEAD) == "$to" && $(qgit rev-parse HEAD) == "$old" ]] || stop 'Commits alterados.'
    trap - EXIT TERM INT
    if [[ $2 == --reparar-runtime ]]; then echo "REPARO_CONFIRMADO | Quati mantido em $old"
    else echo "VALIDACAO_FINAL_OK | CasaPlanejada $to | Quati $old"; fi
    exit 0
fi
[[ $# == 1 ]] || stop 'Parâmetros inválidos.'
[[ $(git rev-parse HEAD) == "$base" && $(cat VERSION.txt) == 1.0.3 && $old == 107bddb* ]] || stop 'Estado inicial divergente.'
clean
for f in index.php estado.php entrar.php foto.php sair.php oidc/callback.php; do
    [[ ! -L $site/$f ]] && printf "<?php\nrequire '%s/public/%s';\n" "$app" "$f" | cmp -s - "$site/$f" || stop "Entrada Hestia divergente em $f"
done
for f in var var/sessions var/config.json var/client.json; do
    [[ -O $f && ! -L $f ]] || stop "Confira $f"
done
[[ -d var/sessions && -w var && -w var/sessions ]] || stop 'Pasta privada indisponível.'
php -r 'exit(PHP_VERSION_ID >= 80300 && extension_loaded("pdo_sqlite") && extension_loaded("pdo_mysql") ? 0 : 1);' || stop 'Confira PHP 8.3+, pdo_sqlite e pdo_mysql na CLI e no FPM.'
(cd "$q" && php bin/oidc-continuity --check) | php -r '
$r=json_decode(stream_get_contents(STDIN),true);
exit(($r["enabled"]??false) === true && ($r["schema_ready"]??false) === true ? 0 : 1);' || stop 'Continuidade central ou esquema inativo. Não alterei flags nem migrações.'
(cd "$q" && php bin/check-oidc-trust)
php bin/conferir-registro.php "$q" --require-avatar
php bin/testar-site.php
qgit fetch --no-tags origin "refs/heads/$qb:refs/remotes/origin/$qb"
[[ $(qgit rev-parse "origin/$qb") == "$qt" && $(qgit rev-parse "$qt^") == "$nav" && $(qgit rev-parse "$nav^") == "$qbase" ]] || stop 'Destino remoto do Quati divergente.'
qgit diff --quiet "$old" "$qbase" -- "${files[@]}" || stop 'Quati local diferente nos arquivos de destino.'
backup=$(mktemp -d "$web/private/projetos-before.XXXXXXXX")
echo "Resguardo privado $backup"
printf '%s\n' "$base" "$old" > "$backup/commits"
mkdir -p "$backup/var" "$backup/app" "$backup/bin" "$backup/public/assets"
ln -s "$app/var/config.json" "$app/var/client.json" "$backup/var/"
cleanup() {
    rm -f "$backup/var/config.json" "$backup/var/client.json"
}
trap cleanup EXIT
echo '[2/5] Preparação privada, banco e recursos'
for file in bin/conferir-registro.php bin/testar-site.php bin/projetos.php app/Projects.php app/Quati.php app/core.php; do
    git show "$to:$file" > "$backup/$file"
    php -l "$backup/$file" >/dev/null
done
for file in public/index.php public/estado.php public/foto.php app/projects-view.php; do
    git show "$to:$file" | php -l >/dev/null
done
registry() { php "$backup/bin/conferir-registro.php" "$q" "$1"; }
[[ $(registry --avatar-state) == avatar ]] || stop 'Escopos iniciais divergentes.'
php -r 'require "vendor/autoload.php"; require $argv[1]."/app/Quati.php";
try { $c=json_decode(file_get_contents("var/config.json"),true); $s=[]; (new Quati($c))->start($s); }
catch (Throwable $e) {exit(1);}' "$backup" || stop 'Descoberta HTTPS sem continuidade ou indisponível.'
db=$app/var/projects.sqlite
[[ ! -L $db ]] || stop 'Destino SQLite inesperado.'
if [[ -e $db ]]; then
    [[ -f $db && -O $db && $(stat -c %a "$db") == 600 ]] || stop 'Confira o SQLite existente.'
    php -r '$d=new PDO("sqlite:".$argv[1]); $d->exec("VACUUM INTO ".$d->quote($argv[2]));' "$db" "$backup/projects-before.sqlite"
    cp "$backup/projects-before.sqlite" "$backup/var/projects.sqlite"
fi
php "$backup/bin/projetos.php"
if [[ ! -e $db ]]; then
    mv -nT "$backup/var/projects.sqlite" "$db"
    [[ ! -e $backup/var/projects.sqlite ]] || stop 'Conflito criando SQLite.'
fi
for ext in css js; do
    src="$backup/public/assets/site.$ext"
    git show "$to:public/assets/site.$ext" > "$src"
    dst="$site/assets/site.$(sha256sum "$src" | cut -d' ' -f1).$ext"
    [[ ! -L $dst ]] || stop 'Link inesperado em assets.'
    if [[ ! -e $dst ]]; then
        install -m 0644 "$src" "$backup/new-$ext"
        mv -nT "$backup/new-$ext" "$dst"
    fi
    [[ -f $dst ]] && cmp -s "$src" "$dst" || stop "Conflito em site.$ext"
done
php "$backup/bin/testar-site.php" --recursos
qgit worktree add --detach "$backup/quati" "$old"
git -C "$backup/quati" -c user.name='Implantacao Goootech' -c user.email='deploy@localhost' cherry-pick -x "$nav" "$qt"
next=$(git -C "$backup/quati" rev-parse HEAD)
qgit branch "deploy/projetos-${backup##*.}" "$next"
qgit worktree remove "$backup/quati"
qgit diff --quiet "$next" "$qt" -- "${files[@]}" || stop 'Quati preparado divergente.'
exclude=()
for f in "${files[@]}"; do exclude+=(":(exclude)$f"); done
qgit diff --quiet "$old" "$next" -- . "${exclude[@]}" || stop 'Diferenças fora do escopo no Quati.'
echo "Quati local previsto $next | MFA preservado"
printf '%s\n' "$next" > "$backup/quati-next"
refresh() {
    (cd "$q" && php bin/console cache:clear --no-interaction) >>"$backup/cache.log" 2>&1
}
restore() {
    local rc=$? ok=1
    trap - EXIT ERR TERM INT
    set +e
    echo 'Falha na ativação. Recuperando versões e escopo anteriores.'
    if [[ $(git rev-parse HEAD) == "$to" ]]; then git switch --detach "$base" || ok=0; fi
    if [[ $(qgit rev-parse HEAD) == "$next" ]]; then
        qgit switch --detach "$old" || ok=0
        refresh || ok=0
    fi
    undo_runtime || ok=0
    registry --remove-session || ok=0
    if [[ $ok == 1 && $(git rev-parse HEAD) == "$base" && $(qgit rev-parse HEAD) == "$old" && $(registry --avatar-state) == avatar ]] &&
        (cd "$q" && php bin/check-oidc-trust) && php bin/testar-site.php; then
        echo 'RECUPERACAO_CONFIRMADA | Projetos preservados.'
    else
        echo "ATENÇÃO | Recuperação não confirmada. Resguardo $backup"
    fi
    cleanup
    exit "$rc"
}
clean
[[ $(git rev-parse HEAD) == "$base" && $(qgit rev-parse HEAD) == "$old" && $(registry --avatar-state) == avatar ]] || stop 'Estado inicial mudou.'
echo '[3/5] Quati 0.1.42 e permissão de sessão do CasaPlanejada'
trap restore EXIT
trap 'exit 143' TERM INT
registry --grant-session
qgit switch --detach "$next"
install_runtime
refresh || stop 'Falha ao atualizar cache do Quati.'
(cd "$q" && php bin/console lint:twig frontend/templates/_account-navigation.html.twig frontend/templates/_icons.html.twig) >>"$backup/cache.log" 2>&1 || stop 'Templates inválidos.'
(cd "$q" && php bin/check-oidc-trust)
registry --require-session
confirm_runtime
echo '[4/5] CasaPlanejada 1.1.0'
git switch --detach "$to"
php bin/projetos.php
php bin/verificar.php
echo '[5/5] Disco, HTTPS, recursos, foto e OIDC'
[[ $(php -r 'require "app/core.php"; echo VERSION;') == 1.1.0 ]] || stop 'Versão local divergente.'
php bin/testar-site.php --publicacao
clean
[[ $(git rev-parse HEAD) == "$to" && $(qgit rev-parse HEAD) == "$next" ]] || stop 'HEAD alterado.'
trap - EXIT TERM INT
cleanup
echo "PUBLICACAO_CONFIRMADA | CasaPlanejada $to | Quati $next | Resguardo $backup"

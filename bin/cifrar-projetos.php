<?php
declare(strict_types=1);

// Transição 1.2 -> 1.3. stdout de --backup contém exclusivamente o arquivo cifrado.
if (PHP_SAPI !== 'cli') exit(1);
ini_set('display_errors','0');
ini_set('log_errors','0');
ini_set('zend.exception_ignore_args','1');
require __DIR__.'/../app/Projects.php';
const FIELDS = 'seq,id,owner,revision,created_at,updated_at';
const DATA = ['seq','id','owner','revision','created_at','updated_at','key_version','wrapped_key','sealed'];

function ensure(bool $condition): void
{
    if (!$condition) throw new RuntimeException('Conferência falhou.');
}

function original(PDO $db): PDOStatement
{
    return $db->query('SELECT '.FIELDS.',name,description FROM projects_120_locked ORDER BY seq');
}

function verifyRow(ProjectVault $vault, array $row, array $before): void
{
    $doc = ProjectVault::document($before['name'],$before['description']);
    unset($before['name'],$before['description']);
    ensure(array_intersect_key($row,$before) === $before && $vault->open($row) === $doc);
}

function outputLine(array $value): void
{
    $line = json_encode($value,JSON_THROW_ON_ERROR)."\n";
    ensure(fwrite(STDOUT,$line) === strlen($line));
}

function exportBackup(PDO $db, ProjectVault $vault): void
{
    $n = 0;
    outputLine(['CasaPlanejada',1,$vault->fingerprint()]);
    foreach (original($db) as $before) {
        $meta = $before;
        unset($meta['name'],$meta['description']);
        $r = $vault->seal($meta,ProjectVault::document($before['name'],$before['description']));
        verifyRow($vault,$r,$before);
        foreach (['wrapped_key','sealed'] as $field) $r[$field] = base64_encode($r[$field]);
        outputLine(array_replace(array_fill_keys(DATA,null),$r));
        ++$n;
    }
    outputLine(['end',$n]);
}

function inputRow(HashContext $digest): array
{
    $s = fgets(STDIN,6000000);
    ensure(is_string($s) && str_ends_with($s,"\n"));
    hash_update($digest,$s);
    return json_decode($s,true,12,JSON_THROW_ON_ERROR);
}

function restoreBackup(PDO $db, ProjectVault $vault, ?string $expected=null): int
{
    if ($expected !== null) {
        ensure(preg_match('/^casa_(restore|test)_[a-z0-9_]+$/D',$db->query('SELECT DATABASE()')->fetchColumn()) === 1);
        ensure(preg_match('/^[a-f0-9]{64}$/D',$expected) === 1);
    }
    $digest = hash_init('sha256');
    ensure(inputRow($digest) === ['CasaPlanejada',1,$vault->fingerprint()]);
    $db->beginTransaction();
    ensure($db->query('SELECT seq FROM project_vault FOR UPDATE')->fetchColumn() === false);
    $insert = $db->prepare('INSERT INTO project_vault ('.implode(',',DATA).') VALUES (?,?,?,?,?,?,?,?,?)');
    $n = 0;
    $last=0;
    while (($row = inputRow($digest)) !== ['end',$n]) {
        ensure(array_keys($row) === DATA);
        foreach (['wrapped_key','sealed'] as $field) {
            $row[$field] = base64_decode($row[$field],true);
            ensure(is_string($row[$field]));
        }
        ensure(is_int($row['seq']) && $row['seq'] > $last);
        $last = $row['seq'];
        $vault->open($row);
        $insert->execute(array_values($row));
        ++$n;
    }
    ensure(fgetc(STDIN) === false && feof(STDIN));
    if ($expected === null) ensure(compareVault($db,$vault)===$n);
    else ensure(hash_equals($expected,hash_final($digest)));
    $db->commit();
    return $n;
}

function compareVault(PDO $db, ProjectVault $vault): int
{
    $rows = $db->query('SELECT '.implode(',',DATA).' FROM project_vault ORDER BY seq');
    $n = 0;
    foreach (original($db) as $before) {
        $r = $rows->fetch();
        ensure(is_array($r));
        verifyRow($vault,$r,$before);
        ++$n;
    }
    ensure($rows->fetch() === false);
    return $n;
}

try {
    $mode = $argv[1] ?? '';
    $vault = new ProjectVault();
    $db = Database::connect();
    if ($mode === '--probe') {
        echo $vault->fingerprint().PHP_EOL;
        exit;
    }
    ensure(!Database::ready());
    Database::check($db);
    if ($mode === '--snapshot') {
        // Formato compatível com --recover. A saída contém somente registros cifrados.
        ensure(!stream_isatty(STDOUT));
        outputLine(['CasaPlanejada',1,$vault->fingerprint()]);
        $n=0;
        foreach ($db->query('SELECT '.implode(',',DATA).' FROM project_vault ORDER BY seq') as $row) {
            $vault->open($row);
            foreach (['wrapped_key','sealed'] as $field) $row[$field]=base64_encode($row[$field]);
            outputLine($row);
            ++$n;
        }
        outputLine(['end',$n]);
        exit;
    }
    if ($mode === '--recover') {
        $n = restoreBackup($db,$vault,$argv[2] ?? '');
        echo "RESTAURACAO_OK | projetos=$n\n";
        exit;
    }
    if ($mode === '--rotate') {
        // Uso em manutenção com as versões de chave antiga e nova disponíveis.
        $db->beginTransaction();
        $update=$db->prepare('UPDATE project_vault SET key_version=?,wrapped_key=?,sealed=? WHERE seq=? AND revision=?');
        $n=0;
        foreach ($db->query('SELECT * FROM project_vault ORDER BY seq FOR UPDATE') as $row) {
            $doc=$vault->open($row);
            $new=$vault->seal($row,$doc);
            ensure($vault->open($new)===$doc);
            $update->execute([$new['key_version'],$new['wrapped_key'],$new['sealed'],$row['seq'],$row['revision']]);
            ensure($update->rowCount()===1);
            ++$n;
        }
        $db->commit();
        echo "ROTACAO_OK | projetos=$n\n";
        exit;
    }
    if ($mode === '--backup') {
        exportBackup($db,$vault);
        exit;
    }
    if ($mode === '--restore') restoreBackup($db,$vault);
    elseif ($mode !== '--compare') throw new InvalidArgumentException();
    $db = Database::connect();
    $n = compareVault($db,$vault);
    echo "DADOS_IDENTICOS | origem=$n | cifrados=$n\n";
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    fwrite(STDERR,'MIGRACAO_INTERROMPIDA | '.get_class($e).' '.(int)$e->getCode().PHP_EOL);
    exit(1);
}

<?php
declare(strict_types=1);

// Ferramenta de transição 1.1.1 -> 1.2.0. Executar a partir do clone privado.
if (PHP_SAPI !== 'cli') exit(1);
require __DIR__.'/../app/Database.php';
umask(0077);
ini_set('display_errors', '0');
const SOURCE = 'var/projects.sqlite';
const FIELDS = 'id,owner,name,description,revision,created_at,updated_at';
const EVENTS = ['INSERT','UPDATE','DELETE'];

function demand(bool $condition): void
{
    if (!$condition) throw new RuntimeException('Divergência na migração.');
}

function sqliteSource(string $path, bool $write): PDO
{
    demand(is_file($path) && !is_link($path) && !is_link(dirname($path)) && (fileperms($path) & 0777) === 0600);
    $src = new PDO('sqlite:'.$path, null, null, [
        PDO::SQLITE_ATTR_OPEN_FLAGS => $write ? PDO::SQLITE_OPEN_READWRITE : PDO::SQLITE_OPEN_READONLY,
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 10,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $src->exec('PRAGMA trusted_schema=OFF');
    demand($src->query('PRAGMA journal_mode')->fetchColumn() === 'delete');
    demand($src->query('PRAGMA integrity_check')->fetchAll(PDO::FETCH_COLUMN) === ['ok']);
    demand($src->query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")->fetchAll(PDO::FETCH_COLUMN) === ['projects']);
    demand(array_column($src->query('PRAGMA table_xinfo(projects)')->fetchAll(), 'name') === explode(',', FIELDS));
    return $src;
}

function blockWrites(PDO $src, bool $freeze): void
{
    $src->exec('BEGIN EXCLUSIVE');
    if ($freeze) demand((int)$src->query("SELECT COUNT(*) FROM sqlite_master WHERE type='trigger'")->fetchColumn() === 0);
    foreach (EVENTS as $event) {
        $name = 'casa_migrate_120_'.$event;
        $src->exec($freeze
            ? "CREATE TRIGGER $name BEFORE $event ON projects BEGIN SELECT RAISE(ABORT, 'migration'); END"
            : "DROP TRIGGER IF EXISTS $name");
    }
    $src->exec('COMMIT');
}

function rowsOf(PDO $db, bool $legacy): PDOStatement
{
    $seq = $legacy ? 'rowid' : 'seq';
    return $db->query("SELECT $seq AS seq,".FIELDS." FROM projects ORDER BY $seq");
}

function sameRows(PDO $source, PDO $copy, bool $legacy): int
{
    $a = rowsOf($source, true);
    $b = rowsOf($copy, $legacy);
    $n = 0;
    while (($row = $a->fetch()) !== false) {
        demand($row === $b->fetch());
        ++$n;
    }
    demand($b->fetch() === false);
    return $n;
}

$step = 'ORIGEM';
try {
    demand(!file_exists('var/mariadb.ready') && !is_link('var/mariadb.ready'));
    $mode = $argv[1] ?? '';
    $src = sqliteSource(SOURCE, $mode === '--import' || $mode === '--thaw');
    if ($mode === '--check') {
        demand((int)$src->query("SELECT COUNT(*) FROM sqlite_master WHERE type='trigger'")->fetchColumn() === 0);
        echo "SQLITE_OK | projetos=".$src->query('SELECT COUNT(*) FROM projects')->fetchColumn().PHP_EOL;
        exit;
    }
    if ($mode === '--thaw') {
        blockWrites($src, false);
        echo "SQLITE_LIBERADO\n";
        exit;
    }
    demand(in_array($mode, ['--import','--compare'], true));
    $dir = $argv[2] ?? '';
    demand(is_dir($dir) && !is_link($dir) && (fileperms($dir) & 0777) === 0700);
    $copy = $dir.'/projects-before.sqlite';
    $step = 'DESTINO';
    $db = Database::connect();
    Database::check($db);
    if ($mode === '--import') {
        demand(!file_exists($copy) && !is_link($copy));
        demand((int)$db->query('SELECT COUNT(*) FROM projects')->fetchColumn() === 0);
        $step = 'BLOQUEIO';
        // Fica protegido inclusive de processos PHP que já carregaram a versão anterior.
        blockWrites($src, true);
        echo "GRAVACOES_PAUSADAS\n";
        $step = 'BACKUP';
        demand(copy(SOURCE, $copy) && chmod($copy, 0600));
        $snapshot = sqliteSource($copy, true);
        blockWrites($snapshot, false);
        unset($snapshot);
        $snapshot = sqliteSource($copy, false);
        $count = sameRows($src, $snapshot, true);
        echo "BACKUP_OK | projetos=$count\n";
        $step = 'IMPORTACAO';
        $db->beginTransaction();
        demand($db->query('SELECT seq FROM projects FOR UPDATE')->fetchColumn() === false);
        $insert = $db->prepare('INSERT INTO projects (seq,'.FIELDS.') VALUES (?,?,?,?,?,?,?,?)');
        foreach (rowsOf($snapshot, true) as $row) {
            demand(is_int($row['seq']) && $row['seq'] > 0 && preg_match('/^[a-f0-9]{32}$/D', $row['id']) === 1
                && preg_match('/^[a-f0-9]{64}$/D', $row['owner']) === 1);
            $insert->execute(array_values($row));
        }
        $step = 'CONFERENCIA_TRANSACAO';
        demand(sameRows($snapshot, $db, false) === $count);
        $db->commit();
        $db = Database::connect();
    }
    $step = 'CONFERENCIA_FINAL';
    $snapshot = sqliteSource($copy, false);
    $count = sameRows($src, $snapshot, true);
    demand(sameRows($snapshot, $db, false) === $count);
    echo "DADOS_IDENTICOS | SQLite=$count | MariaDB=$count | backup=$count\n";
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    fwrite(STDERR, "MIGRACAO_INTERROMPIDA | $step | ".get_class($e).' '.(int)$e->getCode().PHP_EOL);
    exit(1);
}

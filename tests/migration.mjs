// Execute em outra base vazia, com o mesmo formato de CASA_TEST_DB de login.mjs.
import {installFixture} from './database.mjs';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {cpSync,mkdirSync,mkdtempSync,rmSync,renameSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const repo = fileURLToPath(new URL('../',import.meta.url));
const dir = mkdtempSync(tmpdir()+'/casa-migration-');
const php = (...args) => execFileSync('php',args,{cwd:dir,stdio:'pipe'}).toString();
const run = mode => php('bin/migrar.php',mode,dir+'/backup');
const sqlite = sql => php('-r','(new PDO("sqlite:var/projects.sqlite"))->exec($argv[1]);',sql);
const mysql = code => php('-r','require "app/Database.php"; $db=Database::connect(); '+code);
try {
    for (const path of ['app','bin']) cpSync(repo+path,dir+'/'+path,{recursive:true});
    for (const path of ['var','backup']) mkdirSync(dir+'/'+path,{mode:0o700});
    installFixture(dir,'--prepare');
    php('-r', 'umask(0077); $db=new PDO("sqlite:var/projects.sqlite"); $db->exec("CREATE TABLE projects (id TEXT PRIMARY KEY,owner TEXT,name TEXT,description TEXT,revision INTEGER,created_at INTEGER,updated_at INTEGER)");');
    sqlite("INSERT INTO projects VALUES ('"+'1'.repeat(32)+"','"+'a'.repeat(64)+"','Sítio 🏡','A\nB',4,1,22),"+
        "('"+'2'.repeat(32)+"','"+'b'.repeat(64)+"','Campo','',5,2,22),"+
        "('invalid','"+'b'.repeat(64)+"','Falha','',1,2,22)");
    assert.match(run('--check'),/projetos=3/);
    assert.throws(()=>run('--import'));
    assert.equal(mysql('echo $db->query("SELECT COUNT(*) FROM projects")->fetchColumn();'),'0');
    assert.throws(()=>sqlite("DELETE FROM projects"));
    run('--thaw');
    renameSync(dir+'/backup',dir+'/previous');
    mkdirSync(dir+'/backup',{mode:0o700});
    sqlite("DELETE FROM projects WHERE id='invalid'");
    sqlite("INSERT INTO projects(rowid,id,owner,name,description,revision,created_at,updated_at) VALUES (8,'"+'3'.repeat(32)+"','"+'a'.repeat(64)+"','Casa','Descrição',9,11,22)");
    assert.match(run('--import'),/DADOS_IDENTICOS.*MariaDB=3/);
    for (const sql of ["UPDATE projects SET name='x'","DELETE FROM projects","INSERT INTO projects SELECT * FROM projects"]) {
        assert.throws(()=>sqlite(sql));
    }
    assert.throws(()=>php('-r','require "app/Projects.php"; (new Projects(["issuer"=>"a","sub"=>"b"]))->change(["action"=>"create","name"=>"test"]);'));
    assert.throws(()=>run('--import'));
    assert.match(run('--compare'),/DADOS_IDENTICOS/);
    assert.equal(mysql('echo $db->query("SELECT GROUP_CONCAT(seq ORDER BY updated_at DESC,seq DESC) FROM projects")->fetchColumn();'),'8,2,1');
    mysql('$db->exec("UPDATE projects SET revision=10 WHERE seq=8");');
    assert.throws(()=>run('--compare'));
    mysql('$db->exec("UPDATE projects SET revision=9 WHERE seq=8");');
    run('--compare');
    renameSync(dir+'/var/projects.sqlite',dir+'/backup/frozen.sqlite');
    writeFileSync(dir+'/var/mariadb.ready','',{mode:0o600});
    assert.throws(()=>run('--thaw'));
    assert.match(php('bin/projetos.php'),/projetos=3/);
    console.log('OK · backup, Unicode, ordem, bloqueio, rollback, comparação integral, destino ocupado e ativação sem SQLite');
} finally {
    rmSync(dir,{recursive:true,force:true});
}

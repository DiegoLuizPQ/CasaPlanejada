import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

export function installFixture(dir, mode) {
    const source = process.env.CASA_TEST_DB;
    assert.ok(source, 'Informe CASA_TEST_DB com o caminho do JSON de uma base MariaDB de teste vazia.');
    const config = JSON.parse(readFileSync(source,'utf8'));
    assert.match(config.database, /^casa_test_[a-z0-9_]+$/);
    writeFileSync(dir+'/var/database.json',JSON.stringify(config),{mode:0o600,flag:'wx'});
    execFileSync('php',['bin/projetos.php',mode],{cwd:dir,stdio:'pipe'});
}

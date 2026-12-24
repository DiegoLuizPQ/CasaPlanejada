import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

export function installFixture(dir, mode) {
    const source = process.env.CASA_TEST_DB;
    assert.ok(source, 'Informe CASA_TEST_DB com o caminho do JSON de uma base MariaDB de teste vazia.');
    const config = JSON.parse(readFileSync(source,'utf8'));
    assert.match(config.database, /^casa_test_[a-z0-9_]+$/);
    writeFileSync(dir+'/var/database.json',JSON.stringify(config),{mode:0o600,flag:'wx'});
    if(mode==='--install') {
        writeFileSync(dir+'/keyring',JSON.stringify({active:1,keys:{1:randomBytes(32).toString('hex')}}),{mode:0o600,flag:'wx'});
        // O servidor PHP de teste usa o mesmo agente por pipes temporários.
        const source=dir+'/app/ProjectVault.php';
        writeFileSync(source,readFileSync(source,'utf8').replace("PHP_SAPI === 'cli' &&", "true &&"));
    }
    execFileSync('php',['bin/projetos.php',mode],{cwd:dir,stdio:'pipe',env:{...process.env,CASA_KEYS_TEST:dir}});
}

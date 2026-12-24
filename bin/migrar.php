<?php
declare(strict_types=1);

// Ferramenta de transição 1.1.1 -> 1.2.0. Executar a partir do clone privado.
if (PHP_SAPI !== 'cli') exit(1);
fwrite(STDERR, "Migração SQLite encerrada na versão 1.2.0.\n");
exit(1);

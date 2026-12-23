# CasaPlanejada

Um espaço gratuito para quem vai construir a própria casa. A primeira versão inclui a página pública, entrada e cadastro pelo Quati, área pessoal com nome e e-mail confirmado e saída local. Não exige empresa, licença, assinatura ou integração com o Mutum.

O Quati mantém a conta. O CasaPlanejada identifica a pessoa pelo par `iss` e `sub` e usa a sessão do PHP. Na 1.2.0 cada pessoa gerencia seus próprios projetos, com nome e descrição opcional. A edição e a exclusão conferem conta e revisão. Não há conteúdo interno nesta etapa.

## MariaDB no Hestia · 1.2.0

A aplicação usa exclusivamente MariaDB, InnoDB e utf8mb4. O PHP da aplicação e o CLI precisam de PDO MySQL. O banco local da Goootech é `goootech_casaplanejada`. A conta `goootech_casaweb` usa o socket local e recebe apenas SELECT, INSERT, UPDATE e DELETE na tabela projects após a instalação. A identidade continua sendo o mesmo hash de emissor e identificador do Quati.

### Migração da 1.1.1

Use somente o publicador verificado de `ops/casa-maria-120` em serviço independente. Ele cria o banco e o usuário pelo Hestia, limita os privilégios, testa o acesso e confere o módulo OIDC sem alterar o Quati. Requer PDO SQLite uma última vez no CLI. Não execute os instaladores antigos ou um pull direto no servidor.

Durante a transição a origem fica protegida contra gravações. Em `private/casa-db-120.*`, o arquivo `projects-before.sqlite` é a cópia verificada e `legacy.sqlite` é a origem congelada. O publicador compara cada projeto, inclusive a ordem original, antes e depois do commit da transação. Ele só habilita a gravação pelo site após as verificações de HTTPS, banco e autenticação. A ausência de `var/mariadb.ready` mantém as alterações bloqueadas.

Antes da liberação, uma falha na troca aciona a recuperação da 1.1.1. Banco, usuário e resguardos são preservados para investigação. Nunca apague um banco ocupado para repetir a operação. Após a liberação, não volte para o SQLite, pois ele não contém alterações posteriores. Em uma interrupção abrupta, confira o marcador, os commits e o diário da unidade antes de intervir.

Inclua o MariaDB nos backups do Hestia, proteja os arquivos privados e teste a restauração separadamente. Reconfira as permissões e o bloqueio de acesso remoto da conta após restauração ou mudança de usuário no painel. Para conferir o sistema em operação, rode `php bin/projetos.php` e `php bin/testar-site.php` no clone privado.

### Instalações novas

Prepare um banco MariaDB local vazio e uma conta própria. Crie `var/` em modo 0700 e `var/database.json` em modo 0600 sob o proprietário do site, com os campos `database`, `user` e `password` (senha aleatória com pelo menos 24 caracteres). Nunca inclua credenciais no Git, na linha de comando, na pasta pública ou nos logs. Para a criação inicial da tabela, a conta também precisa de CREATE. O instalador executa `php bin/projetos.php --install` uma única vez. Depois, restrinja a conta aos quatro privilégios da aplicação. Não execute essa instalação sobre um SQLite existente.

## Histórico de publicação

## Menu de conta · 1.0.2

O avatar abre o Menu de Conta v1 da Goootech com nome, e-mail, Dados pessoais no Quati e saída local.
A foto privada é consultada com o token da sessão e o escopo `goootech:avatar` pelo servidor.
O navegador recebe somente a imagem via `/foto.php`, sem cache. Sem foto, aparece o ícone de pessoa.
Após a atualização, saia e entre de novo para obter o escopo. Não há acesso ao CPF nem à renovação do Mutum.

Para atualizar a instalação 1.0.1 no Hestia, use o script `bin/atualizar-menu.sh` do commit aprovado,
passando o SHA completo desse mesmo commit antes de trocar a versão ativa. Ele confere a origem,
preserva os demais arquivos do Quati e habilita o escopo exclusivamente no registro de casaplanejada-web.
A versão local do Quati pode ter SHA diferente por incluir as mudanças de MFA. O script salva os commits
anteriores no diretório privado de resguardo e tenta restaurar o estado anterior em caso de falha.

### Publicação 1.0.3 no Hestia

O ponto de partida é o commit `a96caa9` do CasaPlanejada.
O script aceita o cadastro original ou o cadastro com a foto já autorizada. Uma recuperação remove
apenas a permissão que a própria tentativa adicionou. O resguardo é exclusivo de cada execução.

No Hestia, o CSS e o JavaScript recebem o SHA-256 do seu conteúdo no nome. O instalador coloca
as novas cópias em `public_html/assets/` e mantém as antigas disponíveis. Antes de trocar o PHP
ou modificar a permissão da foto, testa os dois novos endereços por HTTPS. A verificação compara
cada resposta decodificada byte a byte com o arquivo do commit, confere o tipo MIME e repete o
pedido com revalidação e preferência por conteúdo sem compressão. Se houver divergência, as linhas
`ASSET` informam tipo, codificação, bytes recebidos/esperados e o resultado. O nome na URL contém
o hash esperado. O diagnóstico omite o corpo da resposta. Depois da ativação, a página inicial
também precisa apontar para esses dois endereços.

Antes e depois da troca, o script compara Git, arquivos do clone privado e a versão que o PHP local
lê em `app/core.php`. Em seguida, `php bin/testar-site.php --publicacao` compara a página inicial e
`/estado.php` com e sem revalidação. Exige duas rodadas consecutivas válidas, incluindo CSS, JS,
proteção da foto e redirecionamento OIDC. Uma resposta antiga persistente na URL normal bloqueia
a publicação mesmo se a consulta com parâmetro novo estiver atualizada.

Em caso de falha, confira as linhas LOCAL, normal e revalidação. Se o disco estiver correto e apenas
a consulta normal estiver antiga, investigue caches HTTP. Se ambas estiverem antigas, verifique a
raiz efetiva do domínio, o destino do tráfego e a configuração do PHP-FPM. O símbolo `-` indica
metadado ausente ou não reconhecido. Os testes isolados estão em `node tests/publicacao.mjs`.

## Instalação automatizada no Hestia da Goootech · 1.2.0

Use uma única modalidade de instalação. Na VM goootech-clientes, mantenha a raiz padrão do domínio em
`public_html`, PHP-FPM como `goootech`, HTTPS obrigatório e acesso do PHP à pasta `private` do domínio.
O clone SSH fica em `/home/goootech/web/casaplanejada.goootech.net/private/casaplanejada`.
O instalador publica somente recursos estáticos e pontos de entrada PHP, preserva `.well-known`,
guarda os arquivos iniciais substituídos em `private/casa-before.*` e recusa uma aplicação já instalada.
Oculte a query do callback nos logs do servidor. Não compartilhe logs brutos, cookies ou arquivos de configuração.

Na raiz desse clone, como `goootech`, execute `bash bin/instalar-hestia.sh SHA_APROVADO` com o SHA completo
da versão conferida. O script busca o commit fixado de `feature/quati-casaplanejada-sso`. O Quati já deve ter a política correspondente e a continuidade habilitada.

O cadastro ocorre apenas se o cliente estiver ausente. A conferência local compara os metadados
e o segredo sem exibi-lo. Se houver divergência, preserve os arquivos e investigue o registro.
Na falha de publicação, o script tenta repor os arquivos públicos.
O registro, o clone privado e as credenciais permanecem para nova tentativa. Em caso de interrupção,
confira `quati.sha`, `quati.branch` e `original/` na pasta de resguardo antes de intervir.

Após publicar, use `php bin/testar-site.php` para repetir a checagem pública e complete o teste
de navegador descrito abaixo. O cliente usa autenticação HTTP Basic sobre TLS na troca do código.
A confiança dispensa a aprovação comum com sessão ativa. Login e segundo fator continuam no Quati.
Para versões futuras, atualize o clone privado e publique os recursos correspondentes de `public/`.
Não execute a instalação inicial novamente sobre um site ativo.

## Instalação manual alternativa com raiz personalizada

Use PHP 8.3 ou 8.4 com PDO MySQL, cURL, OpenSSL, Sodium e sessões, Composer 2, relógio sincronizado e HTTPS válido. Defina o domínio `casaplanejada.goootech.net` e habilite o redirecionamento para HTTPS. O PHP-FPM deve executar como proprietário dos arquivos privados, com diretório de sessões gravável e isolado.

**Sirva somente o conteúdo de [public/](public/).** Nunca exponha a raiz do repositório, nem `var/`, `.git/` ou `vendor/`. No Hestia com raiz padrão `public_html`, configure antes a raiz personalizada `public_html/public` tanto no Nginx quanto no Apache. Se houver restrições de open_basedir, libere a leitura do projeto pelo PHP. Mantenha o cache de páginas do servidor desativado para PHP e preserve a query string dos recursos estáticos. Omita a query do retorno OIDC nos logs de acesso.

### 1. Preparar a aplicação

O exemplo supõe o usuário de hospedagem `goootech` e um diretório de destino vazio. Execute como esse usuário, após ajustar a raiz pública. Se o Hestia gerou uma página padrão, guarde-a fora do destino antes de clonar.

```bash
set -eu
cd /home/goootech/web/casaplanejada.goootech.net/public_html
git clone --branch main https://github.com/DiegoLuizPQ/CasaPlanejada.git .
composer install --no-dev --prefer-dist --no-interaction --optimize-autoloader
composer check-platform-reqs
php bin/configurar.php https://casaplanejada.goootech.net
php bin/projetos.php --install
php bin/verificar.php
```

A configuração cria `var/config.json` com segredos aleatórios e `var/client.json` com os dados de registro. O diretório é privado e ignorado pelo Git. Preserve os arquivos em atualizações e backups protegidos. O configurador recusa sobrescrita. Não envie o conteúdo de config.json por mensagem. O verificador consulta os metadados públicos do Quati sem enviar o segredo.

### 2. Registrar o cliente no Quati uma única vez

Com os dois projetos na mesma máquina e sob o mesmo usuário, rode o comando abaixo **na raiz do CasaPlanejada**. Ajuste o argumento para a pasta que contém `bin/register-oidc-client` no Quati. A operação cadastra o aplicativo no provedor. Se ele já existir, confira o registro no servidor antes de qualquer mudança.

```bash
bash bin/registrar-quati.sh /home/goootech/web/quati.goootech.net/public_html
php bin/conferir-registro.php /home/goootech/web/quati.goootech.net/public_html --grant-avatar
php bin/conferir-registro.php /home/goootech/web/quati.goootech.net/public_html --grant-session
```

| Parâmetro | Valor |
| --- | --- |
| Emissor | https://quati.goootech.net |
| Cliente confidencial | `casaplanejada-web` |
| Retorno exato | `https://casaplanejada.goootech.net/oidc/callback.php` |
| Escopos | `openid email profile goootech:avatar goootech:session` |
| Variável temporária do registro | `CASAPLANEJADA_OIDC_SECRET` |

Em servidores separados, transfira somente `var/client.json` para o Quati e injete o mesmo segredo na variável indicada por meio do cofre do servidor. No Quati, execute `php bin/register-oidc-client /caminho/privado/client.json`. Evite colocar o segredo na linha de comando. A política do Quati 0.1.41 e o escopo da foto no registro são necessários. O Quati pode solicitar confirmação antes do retorno.

### 3. Homologar com uma conta de teste

1. Abra [CasaPlanejada](https://casaplanejada.goootech.net) em janela privada. Confira a versão do rodapé e os arquivos estáticos.
2. Clique em **Entrar**. No Quati, crie uma conta e confirme o e-mail. Se o cadastro levar mais de dez minutos ou terminar no portal, volte ao CasaPlanejada e entre novamente.
3. Confirme o acesso quando solicitado. Depois do retorno, confira nome, e-mail e endereço limpo na raiz do site. Recarregue e confirme a continuidade da sessão.
4. Teste **Sair** e o botão Voltar do navegador. A saída é local. Caso o Quati ainda esteja conectado, uma nova entrada pode reaproveitar a conta.
5. Entre outra vez. Revogue a sessão no Quati e confira a próxima revalidação. Se a sessão expirar, use **Entrar** novamente.

## Sessão e proteção dos dados

O fluxo usa Authorization Code com PKCE S256, state e nonce descartáveis. O backend confere assinatura RS256 pelas chaves do emissor, destinatário, tempos, nonce e perfil. O cookie de sessão tem Secure, HttpOnly e SameSite=Lax. Os tokens ficam cifrados na sessão privada. O acesso vale até cinco minutos. O servidor renova sob o lock da sessão PHP, com rotação e sem repetir uma tentativa ambígua. Requisições operacionais confirmam o perfil novamente depois de 60 segundos ou antes de cada gravação. O estado passivo não usa refresh nem sinaliza atividade. Quando o token já venceu, só retorna a marca de sessão local e o tempo restante. A próxima operação autenticada exige renovação e perfil válido. Os sinais de interação exigem POST e CSRF, com confirmação por desafio único no Quati e intervalo de 31 segundos. O prazo é de 3.600 segundos desde a última atividade confirmada, limitado também pela sessão central de até 12 horas. Revogação, expiração ou falha ao validar bloqueiam o acesso.

Ao adicionar operações sensíveis, use a validação forçada de perfil antes de executá-las e proteja cada alteração com CSRF. A saída do portal não é instantânea nas demais abas.

## Atualizar o sistema na instalação manual com raiz personalizada

[VERSION.txt](VERSION.txt) é a fonte única da versão. Para uma correção, troque, por exemplo, `1.0.0` por `1.0.1` no mesmo commit da alteração. O PHP lê o arquivo a cada requisição. HTML e estado de sessão usam no-store. Em instalações que servem diretamente public/, os recursos recebem a versão na URL. No Hestia com clone privado, CSS e JS usam os nomes com hash descritos acima. Use `asset()` para novos arquivos. A aba visível verifica mudanças a cada minuto, ao voltar ao primeiro plano e ao recuperar conexão. Com JavaScript desligado, basta navegar ou atualizar a página. Atalhos já instalados podem seguir o cache do sistema operacional.

```bash
set -eu
cd /home/goootech/web/casaplanejada.goootech.net/public_html
git pull --ff-only origin main
composer install --no-dev --prefer-dist --no-interaction --optimize-autoloader
php bin/verificar.php
cat VERSION.txt
```

Se o PHP-FPM não revalidar arquivos alterados no OPcache, recarregue o serviço no deploy. Preserve `var/`. Não repita o registro.

## Testes locais

Instale também Node.js 22+ e OpenSSL CLI. Execute `composer install`. Aponte CASA_TEST_DB para um JSON privado no mesmo formato de database.json, com um banco MariaDB local vazio cujo nome comece por `casa_test_`. Opcionalmente use o campo inteiro local_port para TCP em 127.0.0.1. Execute `composer test`. Aponte CASA_TEST_DB para outra base descartável vazia e rode `node tests/migration.mjs` com PDO SQLite também ativo no CLI. Descarte os bancos de teste ao terminar. A suíte cria uma cópia descartável com provedor HTTPS local, chaves temporárias e conta fictícia. Exercita o retorno, vínculo com o perfil, falhas, saída, sessão e atualização de versão. Não acessa contas reais.

## Identidade visual

O símbolo une o contorno da casa, as divisórias da planta e a porta aberta. A marca utiliza verde #174B3C, terracota #B95431 e papel #FCFAF4. [Símbolo vetorial](public/assets/logo.svg) · [Favicon](public/assets/favicon.svg) · [Ícone 512 px](public/assets/icon-512.png). DM Sans e Fraunces estão hospedadas localmente com as licenças OFL no diretório de recursos.

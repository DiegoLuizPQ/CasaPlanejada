# CasaPlanejada

Um espaço gratuito para quem vai construir a própria casa. A primeira versão inclui a página pública, entrada e cadastro pelo Quati, área pessoal com nome e e-mail confirmado e saída local. Não exige empresa, licença, assinatura ou integração com o Mutum.

O Quati mantém a conta. O CasaPlanejada identifica a pessoa pelo par `iss` e `sub` e usa a sessão do PHP. A edição e a exclusão conferem conta e revisão.

## Página inicial · 1.9.0

A página pública usa a projeção do editor para alternar entre terreno e planta de uma casa fictícia. Não lê projetos privados nem grava dados do exemplo. O acesso continua pelo Quati.

## Planta dentro do terreno · 1.8.2

A visualização do terreno, a ampliação e o editor desenham os cômodos na escala e no giro de cada construção. A planta vem da revisão atual do projeto. Antes de salvar a primeira planta, o desenho segue o esboço de Construções. Depois de salvar, aparecem somente os cômodos posicionados. Uma simulação de redução das dimensões externas não redimensiona a planta interna.

A posição da construção no terreno continua independente dos cômodos. Não há migração do banco. Entre abas do mesmo navegador, uma alteração salva em Construções sinaliza a revisão para a aba Terreno. A atualização aguarda o fechamento de editores e protege anotações pendentes. A navegação entre as duas áreas também consulta a versão salva.

## Inserir uma construção · 1.8.1

Em **Terreno → + Inserir construção**, escolha o item pelo nome e pelas medidas. Se o terreno tiver limites definidos e faltarem recuos, informe as distâncias ou escolha explicitamente 0 m para os lados em branco. O editor mantém a construção selecionada e as distâncias já informadas. Arraste a construção até a posição desejada e toque em **Salvar**. Antes de salvar, **Desfazer** reverte a inserção e o preenchimento dos recuos juntos.

## Terreno e implantação · 1.8.0

Em **Terreno → Editar terreno**, selecione **Contorno** para mover vértices, inserir um ponto em uma divisa ou desenhar outro perímetro em **Formatos**. Toque em **Concluir** para sair do contorno. Use **+ Inserir construção** para inserir ou selecionar uma construção. As opções no celular começam recolhidas. A frente da construção é indicada por um triângulo. O desenho usa milímetros inteiros, com X para a direita e Y para baixo. Cada terreno admite até 20 construções distintas, com medidas definidas e giro de 0° a 359°.

- O perímetro é um polígono simples com 3 a 64 vértices, sem furos. X e Y vão de 0 a 1.000 metros. Cada divisa tem o recuo do vértice inicial até o próximo. É possível deixar recuos pendentes enquanto não houver implantação. Informe zero explicitamente quando for o caso.
- A validação no navegador e em PHP considera a distância a cada segmento, reentrâncias e colisões entre as projeções retangulares. Contato exato é permitido. A área do polígono prevalece sobre medidas de cadastro. O editor mantém o retângulo original para restauração.
- A busca amostra posições, alinhamentos e ângulos com prioridade para a dimensão real. Se necessário, mostra simulações de redução em azul. A busca é limitada e pode deixar de encontrar uma solução. O estudo geométrico depende dos recuos informados. Verifique as exigências locais, a planta interna e as medidas com um profissional antes de construir.
- O documento cifrado mantém os vínculos por ID e a chave individual do projeto. As implantações retangulares antigas continuam relativas à origem após os recuos. Em polígonos, a posição é absoluta no desenho, pelo canto superior esquerdo da caixa envolvente. As anotações de Encaixe permanecem em Terreno → Anotações → Implantação. O histórico continua recuperável. Não é necessário converter o banco nem gerar novas chaves.
- Para testar o editor, execute `npm ci`, `npm run build` e `npm test` em `editor/`. O pacote compilado está no repositório e é servido localmente.

## Ampliar · 1.7.5

O desenho ampliado mostra as aberturas salvas dos cômodos, banheiros de suíte e do contorno. Os símbolos vetoriais acompanham o giro e o zoom. Cômodos sem posição mantêm seus vãos na miniatura separada. A ampliação é somente para leitura. Para mover ou alterar uma abertura, use **Editar planta → Aberturas**.

## Anotações e aberturas · 1.7.4

Expanda **Anotações** para editar o texto da construção selecionada. A opção **Gerais das construções** conserva o texto compartilhado das versões anteriores. Terreno e Encaixe continuam com anotações por aba. As notas ficam no documento cifrado do projeto e acompanham o histórico. A troca de construção aguarda a confirmação das edições pendentes.

Em **Editar planta**, selecione um cômodo, o banheiro da suíte ou **Contorno da construção**. O contorno permite desenhar o portão de uma garagem sem cômodos. Em **Aberturas → + Adicionar abertura**, escolha entre portas, portões, janelas e vãos livres. Arraste o símbolo e ajuste as medidas em **Opções** no celular. Salve o conjunto para aplicá-lo à planta.

O catálogo local em `app/openings.json` é compartilhado pelo editor e pelo servidor. As larguras iniciais são sugestões ajustadas ao trecho livre da parede. Os símbolos são esquemáticos. A validação confere a largura e a sobreposição no mesmo lado do mesmo elemento. Paredes de elementos distintos não são vinculadas automaticamente.

## Aberturas no celular · 1.7.3

O modal abre com o desenho ampliado. Adicione uma porta, janela ou passagem e arraste no desenho. Com uma abertura selecionada, **Opções** mostra a lista, as medidas e a exclusão. **Recolher** volta ao desenho ampliado. **Salvar** aplica as mudanças e **Cancelar** as descarta. No computador, os controles continuam visíveis.

## Passagens e suíte · 1.7.2

Em **Editar planta → Portas, janelas e passagens**, a área azul mostra o banheiro dentro da suíte, inclusive após um giro. Para editar as aberturas do banheiro, selecione o próprio banheiro na planta. Os nomes e as medidas se ajustam ao espaço livre. Em espaços muito pequenos, aumente o zoom para ver o texto completo.

Use **+ Passagem** para desenhar um vão livre entre dois batentes. A largura sugerida é de 1 m quando há espaço. Como a porta, a passagem pertence à parede do cômodo selecionado. As medidas são editáveis e o sistema verifica sobreposições na mesma parede.

## Editor de portas e janelas · 1.7.1

Em **Editar planta → Portas e janelas**, selecione uma abertura no desenho ou na lista. Arraste para outra posição ou parede, edite as medidas ou use **Excluir**. Os botões **+ Porta** e **+ Janela** inserem uma abertura em um trecho livre. **Salvar** aplica todas as alterações da janela de uma vez e **Cancelar** descarta o lote. A planta permite desfazer o lote salvo.

## Construções e aberturas · 1.7.0

Em **Construções**, escolha um tipo sugerido ou escreva outro. Os registros anteriores conservam seus nomes e assumem o tipo Casa. Em **Encaixe → Editar encaixe**, posicione e gire várias construções no mesmo terreno. Informe os dois lados de cada construção e do terreno com medidas definidas e os quatro recuos, inclusive quando forem zero. Cada terreno guarda sua própria distribuição. As coordenadas partem do canto superior esquerdo da área útil. O encaixe é geométrico e não avalia regras urbanísticas.

Em **Editar planta**, selecione um cômodo ou o banheiro da suíte. Aproxime o mouse de um canto ou toque perto dele, depois arraste o quadrado para redimensionar mantendo o canto oposto fixo. Arraste pelo centro para mover. Em **Portas e janelas**, escolha a parede na miniatura ou na lista. A posição é medida da esquerda ou do topo até o início da abertura. No celular, abra **Opções**. As aberturas acompanham o giro do cômodo.

Os dados continuam no documento criptografado do projeto, sem migração de tabelas. O botão **Ampliar** abre a prévia com cabeçalho separado e rolagem própria.

## Banheiro da suíte · 1.6.4

Toque no banheiro para selecioná-lo. Arraste seu interior para movê-lo ou o quadrado de um dos cantos para redimensioná-lo. Para selecionar a suíte, toque na área do quarto. Também é possível escolher **Banho** na lista da planta. O arraste para nas bordas internas e medidas inválidas voltam ao valor anterior ao soltar. O banheiro acompanha o deslocamento e o giro da suíte. Sua área já está incluída na área da suíte.

Na planta, X e Y são medidos a partir do canto superior esquerdo da casa. O cadastro da suíte continua usando coordenadas locais antes da rotação. O servidor valida os dois lados e a posição no documento cifrado do projeto. Versões anteriores que enviam apenas X e Y preservam as medidas gravadas.

## Redimensionamento direto · 1.6.3

Ao selecionar um cômodo com lados fixos e sem restrição adicional de área, arraste o quadrado do canto inferior direito para mudar as medidas. Arraste o corpo do cômodo para movê-lo. A alça funciona com o painel recolhido. Em **Mover vista**, o arraste controla a câmera.

## Reorganização da planta · 1.6.2

É possível deixar um cômodo fora do contorno ou sobre outro durante a edição. Um toque na sobreposição alterna a seleção. Arraste para mover o selecionado. O destaque tracejado mostra os conflitos. Só a planta válida entra na fila de gravação.

Após 15 segundos de inatividade no editor, ao tocar em **Ajustar** ou ao concluir, o editor tenta o encaixe livre mais próximo. Interações com a planta e os controles reiniciam o prazo, inclusive zoom, navegação e digitação. Durante um gesto a contagem fica suspensa. Quando necessário, o ajuste pode deslocar até dois vizinhos em até 50 cm cada, preservando as medidas. Se o ajuste local falhar, volta a última planta válida. **Desfazer** permite voltar um passo durante a reorganização ou desfazer o conjunto já aceito. Redimensionamentos inválidos são recusados imediatamente ao soltar.

## Opções do editor no celular · 1.6.1

Em plantas com cômodos posicionados, toque em **Opções** para acessar as ferramentas e o painel do cômodo. **Recolher** libera a área de desenho. Em plantas vazias, o cadastro fica visível inicialmente. A escolha vale enquanto a página estiver aberta e não gera uma revisão. O zoom e o centro da vista são preservados ao alternar os controles. No computador, os painéis continuam abertos.

O publicador de `ops/casa-161` parte da 1.6.0 em `6efb939` com a main preservada em `5cfcd05`. Não há mudanças no formato dos projetos, no banco ou nas chaves.

## Corredores, sugestões e suíte · 1.6.0

Em **Casa → Planta padrão**, confira as medidas e a prévia antes de aplicar o modelo. São dois quartos, uma suíte com banheiro interno, corredor, cozinha, sala e banheiro comum. Em casas ocupadas, a ação cria uma alternativa com as mesmas medidas e espessura de parede. Os cômodos originais continuam intactos. O modelo testa os dois sentidos, com uma opção lateral para casas estreitas. Sem encaixe, o cadastro manual continua disponível.

Em **+ Cômodo**, a sugestão local considera a forma estimada da casa, o saldo de área, a espessura das paredes e os blocos já posicionados. **Usar** preenche os lados e seleciona **Posicionar**. A sugestão de corredor favorece bordas compartilhadas com os quartos. Para uma curva, cadastre trechos separados. As propostas são esboços retangulares ajustáveis, sem avaliação de normas, portas ou acessibilidade.

Na suíte com lados definidos, escolha medidas e canto do banheiro ou informe X e Y locais em metros. Arraste o banheiro pelo bloco interno no editor. O giro da suíte também gira o banheiro. A área total da suíte inclui seu banheiro. A subárea não entra novamente no saldo. Suítes antigas continuam como foram cadastradas até serem editadas.

O PHP confere dimensões, limites e posições antes de gravar o documento cifrado e seu histórico em uma revisão. Sem migração SQL ou alteração de chaves. O publicador em `ops/casa-160` parte da main 1.5.0 em `5cfcd05` e ativa o commit da 1.6.0 em HEAD destacado.

## Planta 2D · 1.5.0

Em Casa, abra **Editar planta**. Arraste um cômodo ou informe X e Y em metros a partir do canto superior esquerdo. As coordenadas digitadas preservam até três casas decimais. A grade adapta as linhas visíveis ao zoom. O encaixe usa o passo selecionado e prioriza as bordas próximas. Alt suspende o encaixe durante o arraste. Com o foco no desenho, use as setas para mover pelo passo escolhido ou Shift e as setas para mover 1 mm. Use a roda, a pinça e o arraste no fundo. O percentual central recentraliza a planta.

Selecione um item fora da planta e toque no local desejado ou use **Posicionar**. **Retirar** mantém o cômodo no cadastro e no saldo. Para alterar faixas ou restrições de área, use **Cadastro**. **Organizar** refaz a disposição com uma única espessura entre blocos vizinhos e no perímetro. O padrão é 0 cm. A circulação pode ser cadastrada como outro bloco. No terreno, os recuos completos delimitam a área disponível.

Cada casa guarda posições em milímetros, giro e espessura no documento cifrado existente. O navegador agrupa movimentos e aguarda a confirmação ao concluir. Abrir, selecionar ou ampliar preserva a revisão. O PHP recalcula os limites e confere sobreposição, vínculo, revisão e saldo. Uma alteração pelo cadastro que inviabiliza uma posição devolve o bloco à lista. A distribuição é retangular, em um pavimento. Tracejados representam estimativas. Uma tentativa automática incompleta pode ser ajustada manualmente.

O código TypeScript em `editor/` usa Konva local. Nesse diretório execute `npm ci --ignore-scripts`, `npm test` e `npm run build`. Versione também o resultado `public/assets/editor.js` com a licença. Produção serve o arquivo pré-compilado na origem da aplicação, sem npm e sem CDN. O publicador de `ops/casa-editor-150` parte da 1.4.2 em `8aa4fbb`. Ele mantém a main intacta e compara o conteúdo cifrado antes de liberar novas gravações.

## Esboço e saldo de área · 1.4.2

O navegador gera os desenhos em SVG a partir das medidas cifradas já existentes. O esboço distribui blocos retangulares sem girar ou alterar os lados informados. Um contorno tracejado representa uma forma aproximada quando faltam lados. Blocos que não recebem posição nessa tentativa aparecem à parte. As miniaturas são individuais. O esboço permite ampliação de até 400%. Ainda não há desenho de paredes ou circulação automática.

O saldo soma a área escolhida dos cômodos. Em uma faixa aberta, reserva o mínimo aplicável. Cômodos sem área mínima conhecida ficam pendentes. O teto da casa usa a área escolhida ou, na falta dela, o menor máximo conhecido entre a área e o produto dos lados. Se nenhum teto foi informado, a soma continua visível e a criação de rascunhos permanece livre.

O navegador e o PHP conferem os valores em mm², inclusive em inclusões múltiplas e ao diminuir a casa. Um projeto anterior acima do limite permanece legível e pode ser corrigido gradativamente. A restauração de revisões que excedam a capacidade é recusada. O publicador de ops/casa-esboco-142 parte da 1.4.1 b848472 e verifica o banco sem regravar os projetos.

## Medidas · 1.4.1

Em casa, cômodo e terreno, escolha **Pelos lados** para calcular a área ou **Só pela área** para deixar largura e profundidade em aberto. A área calculada é uma sugestão ao trocar de modo. Só a opção ativa é gravada. Nas faixas dos lados, **Também limitar a área** permite manter restrições combinadas.

A edição de dados da 1.4.0 reconhece a área fixa que repete exatamente o produto de dois lados fixos. Nesse caso, a área acompanha mudanças dos lados. Restrições combinadas e recuos permanecem disponíveis. A publicação parte de 1ae87b5 e não modifica registros.

## Planejamento · 1.4.0

Cada projeto admite até 20 alternativas de casa e 20 terrenos, em qualquer ordem. Cada casa admite até 100 cômodos, com criação de até 20 de uma vez. Cada item recebe um ID próprio. O tipo Suíte identifica um dos quartos. Para medir separadamente o banheiro privativo, adicione-o como banheiro com nome próprio. As anotações existentes seguem independentes e não são interpretadas automaticamente.

- No modo Fixa, digite o valor absoluto ou deixe em branco. Em Faixa, mínimo, máximo e valor escolhido são opcionais. A largura e a profundidade aceitam até 3 casas decimais em metros (até 1.000 m). A área admite 6 casas em m². Usam-se inteiros em mm e mm². Somente recuos admitem zero. Um recuo em branco continua pendente.
- Salve cada inclusão, alteração ou exclusão no diálogo. As anotações são gravadas após uma pausa de 900 ms e antes da troca de área. A gravação em segundo plano não envia sinal de atividade ao Quati. Em caso de conflito, confira o conteúdo local antes de reabrir. Ao bloquear a tela, a reentrada pelo Quati retorna ao último estado salvo se a conta tiver acesso ao projeto.
- O histórico fica no próprio documento cifrado e conserva até 12 revisões anteriores, sujeito ao tamanho do documento. Restaurar cria nova revisão e recupera o projeto inteiro. Excluir o projeto pela listagem exclui também o histórico.
- Encaixe compara os contornos retangulares com medidas fixas ou escolhidas e os quatro recuos. Permite giro de 90°. A comparação é temporária e não certifica distribuição dos ambientes, circulação, legislação ou viabilidade de construção. Desenho, paredes e estudos salvos ficam para as etapas seguintes.

A publicação usa o transporte de `ops/casa-planejamento-140` sobre o commit 6cbbe1d da 1.3.0. Não troca chave, tabela nem regras do Quati. O documento anterior continua compatível. A cópia cifrada em private/planejamento-before.*/projetos.jsonl é gerada com gravações suspensas, verificada contra nova leitura do banco e recuperável em ambiente isolado com --recover, conforme as instruções do cofre. Preserve os backups externos e as chaves em custódias separadas. Não restaure esse arquivo sobre gravações novas.

## Projetos protegidos · 1.3.0

Abra o projeto pelo título ou pelo menu. Cada área (Casa, Terreno e Encaixe) tem notas independentes com salvamento explícito. A revisão é do projeto inteiro. Uma gravação concorrente impede sobrescrever a revisão mais nova. Na 1.3.0 o contador ainda não armazenava histórico de versões. A estrutura reserva coleções de casas, terrenos e estudos, medidas em milímetros e eixos x, y, z para as etapas seguintes. Ainda não há desenho ou cálculo de encaixe.

Cada projeto usa uma chave aleatória de 32 bytes. PHP Sodium cifra e autentica o documento em XChaCha20-Poly1305 com nonce aleatório de 24 bytes por gravação. Nome, descrição e notas só entram cifrados no MariaDB. O identificador, dono pseudônimo, revisão, datas, sequência, tamanho aproximado e versão do envelope continuam observáveis. A autenticação vincula o conteúdo ao identificador, dono, revisão e datas. Não evita a reposição integral de um estado anterior válido por um administrador.

O processo casaplanejada-keys@ recebe o chaveiro via LoadCredential do systemd. O cofre entrega ao PHP apenas chaves de projeto mediante apresentação do envelope. A chave mestra fica fora do site, do Git, do banco e do diretório da conta Hestia. Não exponha o socket à rede. O usuário goootech compartilha permissões com outros sites, inclusive acesso ao socket e às credenciais do banco. Para isolar uma aplicação comprometida, separe usuário Hestia, arquivos, pool PHP-FPM e socket. A proteção atual cobre uma cópia isolada do banco. O servidor autorizado lê os dados ao abri-los.

### Operação no Hestia

Use o publicador conferido de `ops/casa-cofre-130` sobre a 1.2.0 verificada, com MariaDB local e serviço systemd. Não rode instaladores antigos. Antes da troca o publicador pausa gravações e renomeia a tabela de origem. A restauração em project_vault exige destino vazio e confere o conteúdo completo em transação e por nova conexão. A tabela original é retirada após validar a migração, o serviço de chaves, o site e a nova versão. Após reabrir gravações, não volte para 1.2.0 nem sobrescreva o banco atual com o arquivo da transição. Preserve as chaves, faça nova cópia e corrija para frente.

- Mantenha backups regulares da tabela project_vault e das configurações privadas. O arquivo cifrado em /var/backups da transição só contém os dados existentes naquele instante.
- Guarde uma cópia de recuperação do chaveiro de /etc/casaplanejada em cofre externo protegido e separado dos dados. A cópia provisória sob /root está na mesma VM. Verifique a recuperação fora da máquina. A perda do chaveiro inviabiliza a leitura. Exclua esses caminhos dos backups conjuntos com os dados.
- Em ambiente isolado, disponibilize o chaveiro original ao serviço com a versão ativa da época do arquivo. Configure um clone sem var/mariadb.ready para um MariaDB casa_restore_* vazio, crie a tabela com bin/schema-130.sql e execute `php bin/cifrar-projetos.php --recover "$SHA256" < "$ARQUIVO"` usando o hash confiável registrado no dia. Confira com `php bin/projetos.php --verify-locked`. Nunca restaure sobre produção.
- Para rotação, pause as gravações, drene as requisições, faça backup e adicione uma versão nova ao chaveiro mantendo as antigas. Após validar a versão ativa em novos processos, rode `php bin/cifrar-projetos.php --rotate` e confira com --verify-locked antes de reabrir. O processo troca os envelopes e preserva as chaves de projeto. Mantenha versões antigas durante a retenção dos backups.
- Revise cópias legadas em private/casa-db-120.*, snapshots, backups Hestia e logs binários do MariaDB. A migração não cifra retroativamente essas mídias. Proteja-as e descarte-as conforme a retenção autorizada.

### Ensaios

Use duas bases MariaDB descartáveis vazias com prefixo casa_test_. Aponte CASA_TEST_DB para o JSON privado de cada ensaio. Execute `composer test` na primeira e `node tests/migration.mjs` na segunda. Os testes usam o agente por pipes. A publicação também valida o socket com CLI e PHP web.

## Histórico do MariaDB no Hestia · 1.2.0

A aplicação usa exclusivamente MariaDB, InnoDB e utf8mb4. O PHP da aplicação e o CLI precisam de PDO MySQL. O banco local da Goootech é `goootech_casaplanejada`. A conta `goootech_casaweb` usa o socket local e recebe apenas SELECT, INSERT, UPDATE e DELETE na tabela projects após a instalação. A identidade continua sendo o mesmo hash de emissor e identificador do Quati.

### Migração da 1.1.1

Use somente o publicador verificado de `ops/casa-maria-120` em serviço independente. Ele cria o banco e o usuário pelo Hestia, limita os privilégios, testa o acesso e confere o módulo OIDC sem alterar o Quati. Requer PDO SQLite uma última vez no CLI. Não execute os instaladores antigos ou um pull direto no servidor.

Durante a transição a origem fica protegida contra gravações. Em `private/casa-db-120.*`, o arquivo `projects-before.sqlite` é a cópia verificada e `legacy.sqlite` é a origem congelada. O publicador compara cada projeto, inclusive a ordem original, antes e depois do commit da transação. Ele só habilita a gravação pelo site após as verificações de HTTPS, banco e autenticação. A ausência de `var/mariadb.ready` mantém as alterações bloqueadas.

Antes da liberação, uma falha na troca aciona a recuperação da 1.1.1. Banco, usuário e resguardos são preservados para investigação. Nunca apague um banco ocupado para repetir a operação. Após a liberação, não volte para o SQLite, pois ele não contém alterações posteriores. Em uma interrupção abrupta, confira o marcador, os commits e o diário da unidade antes de intervir.

Inclua o MariaDB nos backups do Hestia, proteja os arquivos privados e teste a restauração separadamente. Reconfira as permissões e o bloqueio de acesso remoto da conta após restauração ou mudança de usuário no painel. Para conferir o sistema em operação, rode `php bin/projetos.php` e `php bin/testar-site.php` no clone privado.

### Instalações novas com serviço de chaves já configurado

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

<p align="center">
  <img src="public/assets/icon-192.png" width="88" height="88" alt="Símbolo do CasaPlanejada">
</p>

<h1 align="center">CasaPlanejada</h1>
<p align="center"><strong>Desenhe a planta em 2D e caminhe pela casa em 3D.</strong></p>
<p align="center">
  <a href="https://casaplanejada.goootech.net/">Ver demonstração</a> ·
  <a href="#visita-3d">Visita 3D</a> ·
  <a href="#arquitetura">Arquitetura</a> ·
  <a href="#segurança">Segurança</a> ·
  <a href="#execução-local">Execução local</a>
</p>

O **CasaPlanejada** ajuda a testar uma ideia de casa antes da obra. Distribua as construções no terreno, desenhe os ambientes e confira em primeira pessoa se o caminho da garagem até a cozinha funciona com as portas que você escolheu.

Na [demonstração pública](https://casaplanejada.goootech.net/), alterne entre **Terreno** e **Planta 2D** ou clique em **Testar em 3D** sem criar uma conta. O exemplo mostra uma casa de 100 m² e três anexos em um lote de 288 m². As faixas em bege representam os recuos.

<p align="center">
  <img src="docs/terreno.png" width="49%" alt="Terreno de 18 por 16 metros com casa, garagem, academia e área de lazer entre os recuos">
  <img src="docs/planta-2d.png" width="49%" alt="Planta da mesma casa, com dois quartos, banheiro, cozinha, sala, portas e janelas">
</p>

## Visita 3D

Para experimentar, abra a [casa de exemplo](https://casaplanejada.goootech.net/#visita-3d), clique em **Visitar casa em 3D** e depois em **Entrar** para começar na sala. A demonstração usa apenas dados fictícios e recomeça ao fechar.

Para visitar seu próprio projeto, entre com o Quati e abra **Terreno → Ver em 3D**. A maquete usa a planta do projeto. Para testar outra distribuição, edite a planta em 2D, salve e abra a visita novamente.

<p align="center">
  <img src="public/assets/maquete-3d.webp" width="46%" alt="Maquete de exemplo sem laje, com casa, área de lazer, academia e garagem">
  <img src="public/assets/primeira-pessoa.webp" width="52%" alt="Porta de vidro de correr em destaque na visita em primeira pessoa">
</p>

- **Maquete no computador e no celular** — gire, aproxime, escolha uma construção e alterne a laje para observar os ambientes. No toque, arraste para olhar e use as setas na tela ao entrar. Toque nas portas próximas para abrir e fechar.
- **Primeira pessoa no PC** — clique em **Entrar**, use o mouse para olhar e caminhe com WASD ou as setas. Aproxime-se de uma folha móvel e pressione **E** ou clique para abrir ou fechar. Uma porta fechada bloqueia a passagem.
- **Pausa no PC** — com **Esc**, oculte o muro, alterne a gravidade para voar ou volte à maquete. As escolhas da visita são temporárias.

Veja os [controles, regras de geometria e testes da visita](docs/ambiente-3d.md).

## Do terreno à planta

| Etapa | O que a pessoa pode fazer |
| --- | --- |
| Definir o terreno | Informar as medidas de um lote retangular ou editar os vértices de um lote irregular. Definir um recuo para cada divisa. |
| Distribuir as construções | Posicionar e girar a casa e os anexos. Conferir se alguma construção invade um recuo ou se sobrepõe a outra. |
| Organizar os ambientes | Experimentar sugestões de distribuição, mover e redimensionar cômodos e acompanhar a área disponível. |
| Detalhar a planta | Escolher entre [20 tipos de abertura](app/openings.json), incluindo portas, janelas, passagens e portões. Ajustar a parede, a posição e a largura. |
| Definir acabamentos | Em **Paredes e cobertura**, escolher vidro ou meia parede com altura e passagem ajustáveis. Uma construção aberta pode ter só colunas e teto. Em **Aberturas**, escolher uma porta de vidro de correr. |
| Posicionar itens fixos | Em **Editar planta → Itens fixos**, escolha o ambiente e arraste pias, vasos, ralos, chuveiros, torneiras e boxes. Troque o box por uma cabine completa com porta de correr e teste a entrada na visita 3D. Use **Mostrar itens fixos** para ver as peças na planta 2D, que começa com elas ocultas. |
| Montar a cozinha americana | Posicione a bancada de pedra preta com cuba inox e bica alta branca. Em **Paredes e cobertura**, adicione o balcão à meia parede e ajuste o vão da passagem. |
| Conferir a circulação | Cadastrar uma porta em uma face da divisória. A visita recorta as paredes em contato, inclusive em construções encostadas. |
| Retomar o estudo | Salvar projetos na conta, registrar anotações e comparar a mesma construção em terrenos diferentes. |

Os recuos são informados por quem desenha. O editor verifica a geometria do estudo. A análise das normas locais e o projeto executivo ficam a cargo do profissional responsável pela obra.

## Arquitetura

**PHP 8.3+ · MariaDB · TypeScript · Konva · Canvas 2D · WebGL 2**

A planta pertence à construção. O terreno guarda a referência a essa construção, sua posição e seu giro. Assim, ao mover uma porta, a próxima visualização do terreno já usa a planta atualizada. O sistema evita manter uma segunda cópia dos cômodos.

| Decisão | Implementação |
| --- | --- |
| Separar medida e escala visual | O modelo usa milímetros inteiros. O [editor](editor/index.ts) projeta a planta na tela com Konva. Mudar o zoom preserva as medidas. |
| Gerar a visita sob demanda | A [maquete](editor/maquete.ts) deriva do mesmo desenho. O [renderizador](editor/projecao.ts) usa WebGL 2 ou Canvas 2D no navegador. A [visita](editor/visita.ts) não grava uma cópia 3D do projeto. |
| Validar o desenho em duas etapas | O [navegador](editor/parcel.ts) dá retorno durante a edição. O PHP confere [divisas e recuos](app/Parcel.php), [posições e sobreposições](app/SitePlan.php) e [ambientes e aberturas](app/FloorPlan.php) antes de gravar. |
| Evitar perda de alterações entre abas | [Projects.php](app/Projects.php) confere o proprietário e a revisão na escrita. Se outra aba já salvou uma revisão mais recente, a gravação antiga é recusada. |

## Segurança

- **Autenticação.** O [cliente OpenID Connect](app/Quati.php) usa o fluxo de código de autorização com PKCE. A senha da conta fica com o Quati.
- **Sessão.** O CasaPlanejada mantém sua própria sessão, com cookie seguro e inacessível ao JavaScript. As operações de escrita exigem validação contra CSRF.
- **Dados em repouso.** O [ProjectVault](app/ProjectVault.php) cifra o conteúdo de cada projeto no servidor com uma chave individual e criptografia autenticada via Sodium. Um serviço separado protege as chaves dos projetos.
- **Menu de conta.** O [componente compartilhado](app/Menu.php) usa um modelo com integridade verificada. O CasaPlanejada preenche os dados da sessão local e restringe a foto a usuários autenticados.

## Como os três sistemas se conectam

A [Goootech](https://goootech.net/) apresenta o produto. O [Quati](https://quati.goootech.net/entrar) autentica a pessoa e fornece o menu de conta comum aos sites. O [CasaPlanejada](https://casaplanejada.goootech.net/) controla o acesso aos projetos e reúne o editor 2D e a visita 3D.

## Estrutura do projeto

| Diretório | Responsabilidade |
| --- | --- |
| [public/](public/) | Entrada HTTP, demonstração, estilos, fontes e JavaScript compilado. |
| [editor/](editor/) | Código TypeScript, geometria da planta, maquete, primeira pessoa e testes. |
| [app/](app/) | Regras de planejamento, integração com o Quati e persistência via PDO. |
| [tests/](tests/) | Testes de integração, migração e verificação da publicação. |
| [bin/](bin/) · [ops/](ops/) | Ferramentas de linha de comando e rotinas de publicação. |

## Execução local

### Ver a demonstração

Na raiz do repositório, use PHP 8.3 ou superior. Os recursos da interface já estão compilados.

```bash
php -S 127.0.0.1:8080 -t public
```

Abra [127.0.0.1:8080](http://127.0.0.1:8080/) e experimente Terreno, Planta 2D e **Testar em 3D**. A demonstração funciona sem banco de dados e sem conta. A área autenticada depende de HTTPS, cliente registrado no Quati, MariaDB, serviço de chaves e configuração privada da aplicação.

### Testar e compilar o editor

Com Node.js 22+ e npm, execute na raiz do repositório.

```bash
cd editor
npm ci
npm test
npm run build
```

O build verifica os tipos e gera [editor.js](public/assets/editor.js) e [visita.js](public/assets/visita.js) com esbuild. O módulo da visita é carregado sob demanda, tanto na demonstração quanto na área autenticada.

Com Playwright e Chromium disponíveis, execute `node tests/visita-publica.cjs` e `node tests/visita-pc.cjs` na raiz para testar a navegação com projetos fictícios. Defina `CHROMIUM` se precisar indicar o caminho do executável.

<details>
<summary><strong>Testes de integração com MariaDB e identidade simulada</strong></summary>

Use Composer, Node.js 22+, OpenSSL CLI e as extensões PHP listadas em [composer.json](composer.json). A suíte cria um provedor de identidade HTTPS local e usa uma conta fictícia.

1. Prepare um banco MariaDB local vazio e descartável com prefixo `casa_test_`.
2. Aponte `CASA_TEST_DB` para um arquivo JSON privado fora do repositório, no formato de [Database.php](app/Database.php). Use apenas credenciais de teste.
3. Aponte `QUATI_MENU` para uma cópia local do [modelo de menu do Quati](https://quati.goootech.net/assets/conta-v1/menu.html) compatível com esta versão.
4. Na raiz do repositório, execute os comandos abaixo.

```bash
composer install
composer test
```

Para testar a migração, habilite também PDO SQLite, aponte `CASA_TEST_DB` para outro banco de teste vazio e execute `node tests/migration.mjs`.

</details>

<p align="center">
  <img src="public/assets/icon-192.png" width="88" height="88" alt="Símbolo do CasaPlanejada">
</p>

<h1 align="center">CasaPlanejada</h1>
<p align="center"><strong>Desenhe a planta da casa e veja como ela cabe no terreno.</strong></p>
<p align="center">
  <a href="https://casaplanejada.goootech.net/">Ver demonstração</a> ·
  <a href="#arquitetura">Arquitetura</a> ·
  <a href="#segurança">Segurança</a> ·
  <a href="#execução-local">Execução local</a>
</p>

O **CasaPlanejada** é um editor 2D para quem está planejando construir. Com ele, você pode testar se a casa, a garagem e a área de lazer cabem no lote depois de descontar os recuos e ver quanto espaço sobra para o quintal.

Na [demonstração pública](https://casaplanejada.goootech.net/), alterne entre **Terreno** e **Planta 2D** sem criar uma conta. O exemplo mostra uma casa de 100 m² e três anexos em um lote de 288 m². As faixas em bege representam os recuos.

<p align="center">
  <img src="docs/terreno.png" width="49%" alt="Terreno de 18 por 16 metros com casa, garagem, academia e área de lazer entre os recuos">
  <img src="docs/planta-2d.png" width="49%" alt="Planta da mesma casa, com dois quartos, banheiro, cozinha, sala, portas e janelas">
</p>

## Do terreno à planta

| Etapa | O que a pessoa pode fazer |
| --- | --- |
| Definir o terreno | Informar as medidas de um lote retangular ou editar os vértices de um lote irregular. Definir um recuo para cada divisa. |
| Distribuir as construções | Posicionar e girar a casa e os anexos. Conferir se alguma construção invade um recuo ou se sobrepõe a outra. |
| Organizar os ambientes | Experimentar sugestões de distribuição, mover e redimensionar cômodos e acompanhar a área disponível. |
| Detalhar a planta | Escolher entre [19 tipos de abertura](app/openings.json), incluindo portas, janelas, passagens e portões. Ajustar a parede, a posição e a largura. |
| Retomar o estudo | Salvar projetos na conta, registrar anotações e comparar a mesma construção em terrenos diferentes. |

Os recuos são informados por quem desenha. O editor verifica a geometria do estudo. A análise das normas locais e o projeto executivo ficam a cargo do profissional responsável pela obra.

## Arquitetura

**PHP 8.3+ · MariaDB · TypeScript · Konva · Canvas 2D**

A planta pertence à construção. O terreno guarda a referência a essa construção, sua posição e seu giro. Assim, ao mover uma porta, a próxima visualização do terreno já usa a planta atualizada. O sistema evita manter uma segunda cópia dos cômodos.

| Decisão | Implementação |
| --- | --- |
| Separar medida e escala visual | O modelo usa milímetros inteiros. O [editor](editor/index.ts) projeta a planta na tela com Konva. Mudar o zoom preserva as medidas. |
| Validar o desenho em duas etapas | O [navegador](editor/parcel.ts) dá retorno durante a edição. O PHP confere [divisas e recuos](app/Parcel.php), [posições e sobreposições](app/SitePlan.php) e [ambientes e aberturas](app/FloorPlan.php) antes de gravar. |
| Evitar perda de alterações entre abas | [Projects.php](app/Projects.php) confere o proprietário e a revisão na escrita. Se outra aba já salvou uma revisão mais recente, a gravação antiga é recusada. |

## Segurança

- **Autenticação.** O [cliente OpenID Connect](app/Quati.php) usa o fluxo de código de autorização com PKCE. A senha da conta fica com o Quati.
- **Sessão.** O CasaPlanejada mantém sua própria sessão, com cookie seguro e inacessível ao JavaScript. As operações de escrita exigem validação contra CSRF.
- **Dados em repouso.** O [ProjectVault](app/ProjectVault.php) cifra o conteúdo de cada projeto no servidor com uma chave individual e criptografia autenticada via Sodium. Um serviço separado protege as chaves dos projetos.
- **Menu de conta.** O [componente compartilhado](app/Menu.php) usa um modelo com integridade verificada. O CasaPlanejada preenche os dados da sessão local e restringe a foto a usuários autenticados.

## Como os três sistemas se conectam

A [Goootech](https://goootech.net/) apresenta o produto. O [Quati](https://quati.goootech.net/entrar) autentica a pessoa e fornece o menu de conta comum aos sites. O [CasaPlanejada](https://casaplanejada.goootech.net/) controla o acesso aos projetos e executa a edição das plantas.

## Estrutura do projeto

| Diretório | Responsabilidade |
| --- | --- |
| [public/](public/) | Entrada HTTP, demonstração, estilos, fontes e JavaScript compilado. |
| [editor/](editor/) | Código TypeScript, geometria, interação com a planta e testes do editor. |
| [app/](app/) | Regras de planejamento, integração com o Quati e persistência via PDO. |
| [tests/](tests/) | Testes de integração, migração e verificação da publicação. |
| [bin/](bin/) · [ops/](ops/) | Ferramentas de linha de comando e rotinas de publicação. |

## Execução local

### Ver a demonstração

Na raiz do repositório, use PHP 8.3 ou superior. Os recursos da interface já estão compilados.

```bash
php -S 127.0.0.1:8080 -t public
```

Abra [127.0.0.1:8080](http://127.0.0.1:8080/) e alterne entre as duas vistas do exemplo. A demonstração funciona sem banco de dados e sem conta. A área autenticada depende de HTTPS, cliente registrado no Quati, MariaDB, serviço de chaves e configuração privada da aplicação.

### Testar e compilar o editor

Com Node.js 22+ e npm, execute na raiz do repositório.

```bash
cd editor
npm ci
npm test
npm run build
```

O build verifica os tipos e gera [public/assets/editor.js](public/assets/editor.js) com esbuild.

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

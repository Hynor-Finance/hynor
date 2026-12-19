# 02 — Estrutura e navegação

O produto abandona a sidebar tradicional. Toda a navegação principal vive numa dock
flutuante, e a área de conteúdo é um bento grid inteiramente arrastável.

## Header

Faixa superior, altura ~104px, sem borda inferior — a separação vem do gap para o
grid.

**O header não mora no container de 1440px; o conteúdo sim.** Marca e ações vão para
os cantos da janela, o bento continua centralizado e limitado. Numa tela de 1920 o
header preso ao container deixava 240px de vazio de cada lado, com a logo flutuando
longe da borda.

O padding lateral é o mesmo `px-6` do container, e não um valor menor: a 1440px — a
largura de referência — a logo alinha exatamente com a borda do primeiro card, e acima
disso ela caminha para o canto junto com a janela.

**Esquerda.** O lockup da marca — monograma "M" com gráfico de barras ascendentes no
vão inferior, ao lado de "Hynor" em uma linha (lockup) — renderizado por
`<Logo className="h-11 w-auto" />` (SVG inline, nunca imagem raster). Altura 44px,
alinhada aos botões circulares da direita. Ver `07-marca.md`.

**Centro-esquerda.** Título da rota em **18px peso 600** — no painel, a saudação
personalizada "Olá, Pedro 👋" — com linha secundária de contexto em 13px
`--color-text-muted`: "Aqui está o resumo do seu mercado hoje."

**O título alinha com o container do conteúdo e caminha 64px para dentro dele**, mesmo
com a marca no canto da janela. São dois movimentos somados:

- o bloco da marca recebe a largura mínima que falta para chegar ao container —
  `max(0px, calc(50% − 720px))`, onde 720 é metade dos 1440. Acima de 1440 o valor é
  positivo e empurra o título até a borda do primeiro card; em 1440 ou menos é negativo,
  o `max()` zera, e o título volta a vir logo depois da marca — o único arranjo possível
  quando a borda do container e a da janela são a mesma linha;
- e o próprio título leva `ps-16` a partir de `lg`, o passo que separa "colado no
  primeiro card" de "andando para o centro". Fica no padding, e não na largura mínima da
  marca, para valer em qualquer largura de janela.

`50%` e não `50vw`: `vw` inclui a barra de rolagem e o container não, o que
desalinharia por meia largura de barra no Windows.

> **Desvio deliberado do mockup.** O mockup desenha a saudação em 24px. Reduzida a 18
> por decisão do usuário, em dois passos: com o header ocupando a largura da janela,
> 24px puxava peso demais para um texto que não é dado, e disputava hierarquia com o
> valor de 34px do card de portfólio.

**Direita.** Nesta ordem:

1. **Pill de ação da rota** — fundo `--color-surface`, borda 1px `--color-border`,
   altura 44px, padding horizontal 20px. **O ícone vem depois do texto**, com 8px de
   gap. O conteúdo muda por página, porque a ação muda:
   - `/` → "Adicionar widget", a única rota com bento para montar;
   - `/carteira` → "Configurar carteira", que leva à distribuição-alvo;
  - `/historico` → "Adicionar lançamento";
   - `/carteira/distribuicao` → "Voltar à carteira".
2. Três botões circulares de 44px, mesmo fundo e borda:
   - **Recompensas** (ícone de presente);
   - **Notificações** (sino) — exibe ponto vermelho de 6px no canto superior direito
     quando há pendências, posicionado com `top: 10px; right: 10px`;
   - **Busca** (lupa) — tooltip revela o atalho `⌘K`.
3. **Ícone de olho** para alternar o modo privacidade — mesmo formato circular,
   documentado em `05-estados-a11y.md`.

Em telas abaixo de 1024px o botão "Adicionar widget" se contrai para apenas o ícone.

## Dock flutuante

Ancorada 24px acima do rodapé, centralizada horizontalmente, `position: fixed`,
`z-index` acima de todo o conteúdo.

Contêiner totalmente arredondado em `--color-surface-dock` a 95% de opacidade com
`backdrop-filter: blur(20px)` e `--shadow-dock`.

Medidas do mockup: **962 × 80px**, centralizada. O espaçamento é muito maior do que
o tamanho do glifo sugere — o **pitch entre ícones é de ~126px**, com 40px de
padding nas pontas. Implementado como slots de largura fixa, não como ícones com
gap. Abaixo de `lg` o slot encolhe para 64px.

Sete itens, nesta ordem:

| # | Item | Ícone | Rota |
| --- | --- | --- | --- |
| 1 | Educação | `GraduationCap` | `/educacao` |
| 2 | Carteira | `PieChart` | `/carteira` |
| 3 | Histórico | `Clock` | `/historico` |
| 4 | **Central — Início** | `LayoutGrid` | `/` |
| 5 | Proventos | `HandCoins` | `/proventos` |
| 6 | Relatórios | `Zap` | `/relatorios` |
| 7 | Perfil | `CircleUser` | `/perfil` |

O círculo de **86px** com `--shadow-dock-fab` própria é maior que a altura da dock
(80px), então transborda por cima dela. É esse transbordo que produz a leitura de
elemento elevado; um círculo menor que a dock não a tem.

**O círculo viaja.** Ele não é o item central: é o indicador de rota, e desliza até o
item aceso em 320ms com o easing expressivo. Em `/` para no meio, exatamente onde o
mockup o desenha — o estado padrão continua idêntico, e o movimento só aparece quando
se navega. `/carteira/distribuicao` mantém Carteira acesa, porque é onde o usuário
está.

A posição sai de **índice de slot em variável CSS**, não de medição com `ref`: medir
obrigaria a guardar o resultado em estado dentro de um efeito, o que dispara render em
cascata a cada navegação. O `calc` faz a conta com a largura do slot de cada
breakpoint — `índice × slot + (slot − círculo) / 2`. Abaixo de 640px dois itens somem
da dock, então o índice visual é outro, e é o que a segunda variável carrega; se o item
aceso for justamente um dos escondidos, o círculo desaparece em vez de apontar para o
slot errado.

**A dock mora no `layout.tsx`, não na casca de cada página.** Renderizada por rota, ela
desmontava e remontava a cada navegação, e o círculo aparecia direto na posição nova em
vez de deslizar até ela.

A bolinha de 4px que marcava o item ativo saiu: com o círculo chegando até ele, eram
dois indicadores dizendo a mesma coisa.

> **Correção da especificação original.** O mockup traz uma casa para o Início e o
> círculo central abrindo o seletor de widgets. **Não há ícone de casa:** o Início
> é o próprio círculo, os quatro quadrados. O seletor de widgets continua acessível
> pelo botão "Adicionar widget" do header, que já existia — a dock era um segundo
> caminho para a mesma coisa.
>
> A vaga que a casa deixou na esquerda ficou com **Educação**. Não é enfeite de
> simetria: com cinco itens fora do centro, número ímpar, o círculo não cairia no
> meio exato da dock. Com três de cada lado, cai.

**Estados.** Ícone inativo em `--color-text-muted`, ganha `--color-text` no hover. O
item ativo fica branco, dentro do círculo.

**Responsivo.** Abaixo de 640px a dock reduz para cinco ícones, escondendo Histórico
e Relatórios — que migram para o menu de Perfil.

## Bento grid

**Colunas livres num canvas fixo de 20 unidades × 36 linhas de 24px**, container
`max-width: 1440px` centralizado com padding lateral de 24px. O painel se divide
em até 4 colunas, e cada coluna é uma pilha de cards. O motor
(`src/lib/bento-grid.ts`, sem React, testado no runner do Node) garante duas
invariantes depois de qualquer operação:

- as larguras das colunas somam a largura do painel;
- as alturas dos cards de cada coluna somam a altura do painel.

Por construção, então, **nunca há buraco e nada passa da tela**. A primeira versão
era uma grade livre de retângulos `{x, y, w, h}` com colisão: deixava buracos,
sobrepunha cards e cada correção abria outro caso de borda. Foi trocada por esta.

**O padrão é o mockup.** Colunas de 6 / 8 / 6 — os 3 / 4 / 3 de dez medidos no
mockup (411 / 537 / 393 px num comp de 1448; doze colunas 4/5/3 errava 18% na
direita):

```
┌──────────────┬───────────────────┬──────────────┐
│ 6            │ 8                 │ 6            │
├──────────────┼───────────────────┼──────────────┤
│ Sentimento   │ Performance       │ Portfólio    │
│ 14 linhas    │ 14 linhas         │ 23 linhas    │
├──────────────┼───────────────────┤              │
│ Proventos 12 │ Atividade 12      │              │
├──────────────┼───────────────────┼──────────────┤
│ Ações 10     │ Destaques 10      │ Últimas 13   │
└──────────────┴───────────────────┴──────────────┘
```

14 / 12 / 10 são os 328 / 268 / 219 px do mockup; 23 / 13, os 526 : 299 da direita.
O layout de quem vinha da versão que só guardava a ordem sobe sem perda: cada
widget vai para a coluna e a posição da vaga que ocupava.

**Linhas de 24px e painel que cabe na tela.** São sempre 36
(`grid-template-rows: repeat(36, 24px)`), nunca `auto-rows`, e não encolhem: os
mínimos dos cards são medidos nelas, e encolher só as linhas punha texto sobre
texto. Numa tela baixa, o que encolhe é o **painel inteiro, conteúdo junto**, com
`zoom` de CSS — como o zoom do navegador, mas só no painel. O fator é o espaço
entre o header e o rodapé dividido pelos 864px do painel, de 0,65 a 1: 0,9 em
1440×900, 0,77 numa janela de 780px, 0,65 em 1366×650. Abaixo de 0,65 o texto
ficaria pequeno demais, e a página rola um pouco. Com `zoom`, a largura automática
continua sendo a do container, então o painel ocupa a página toda. As medidas do
gesto vêm de `getBoundingClientRect` (já com o zoom), e a conferência de conteúdo
recebe o fator para comparar `data-min-width` / `data-min-height`, escritos sem ele.
O espaço entre cards é padding de cada célula, e não `gap`: com linhas de 24px, um
gap de 16px entre todas as linhas comeria metade do painel.

**Limites.** `minHeight` / `maxHeight` (px) e `minSpan` (décimos do painel) de cada
widget no `CATALOG` viram linhas e unidades: `ceil((minHeight + 16) / 24)`,
`floor((maxHeight + 16) / 24)` e `minSpan × 2`. A largura mínima de uma coluna é a
maior entre as dos cards dela. Sobra de altura vai para o card mais longe do
próprio máximo — passar do máximo deixa o card quase vazio, e só acontece se
nenhum outro card da coluna puder receber.

**O conteúdo é a hitbox (`src/lib/fit-check.ts`).** Os mínimos em px são só um
primeiro palpite: o que um card precisa depende dos dados (duas classes de ativo
ou seis), da fonte, da janela. Por isso o painel confere o DOM de verdade. Um card
está quebrado quando:

- algo sai dele, ou é cortado por uma caixa com `overflow: hidden` — o botão "Ver
  todos os ativos" empurrado para fora, a última linha da legenda cortada;
- uma linha de texto sai do bloco que a contém — o que acontece quando o flex
  espreme um bloco e o texto dele invade o de baixo (folga proporcional à fonte,
  porque a caixa do glifo passa de um `line-height` justo);
- um elemento com `data-min-width` / `data-min-height` ficou menor do que diz
  aguentar (o arco do sentimento, cujo vão guarda a frase);
- dois elementos com `data-no-overlap` se tocam.

Conteúdo dentro de um contêiner com rolagem não conta — rolar é como ele cabe — e
`data-fit-ignore` marca o que sangra de propósito.

**Durante um gesto**, depois de cada passo renderizado e antes da pintura, a
conferência roda; se o passo quebrou um card que não estava quebrado, ele é
desfeito e o gesto para no último passo bom — o usuário nunca vê o estado
quebrado. **Fora de gesto** (carga, dados chegando, widget voltando, janela
mudando), a conferência roda a cada 1,5s: um card quebrado ganha as linhas que
precisa como novo mínimo, se o painel ainda couber com ele. A célula quebrada
recebe `data-fit-broken`, para depuração e para os testes de navegador.

## Drag & drop

Sem biblioteca: ponteiro + motor puro.

**Mover.** O card vai para qualquer coluna, em qualquer posição — o lugar entre
os cards acima e abaixo do ponteiro. Perto da lateral de uma coluna (até 1,2
unidade), ele **abre uma coluna nova** ali, se houver menos de 4 e os mínimos de
largura couberem. A coluna de destino reparte a altura com ele, e a de origem
devolve a altura dele aos vizinhos; coluna que fica vazia some e a largura dela
vai para a coluna mais estreita.

**Troca de lugar.** Se a coluna sob o ponteiro não tem altura para mais um card,
o card troca de lugar com o que está sob o ponteiro, cada um com a altura do
outro. Com os oito widgets o painel fica quase cheio, e sem a troca quase nenhum
card mudaria de coluna.

**Sem espaço.** Se nem a troca cabe — ou o passo quebra o conteúdo de algum
card —, a prévia volta ao lugar de origem, e o contorno muda de "Solte aqui"
para "Sem espaço ali: volta para cá", em vermelho. Nunca fica numa posição
intermediária por onde o ponteiro só passou.

**Durante o arraste** o card segue o ponteiro por `translate`, ancorado na célula
de origem; os outros mostram a prévia, e o contorno marca onde ele cai. Os cards
que mudam de lugar deslizam (FLIP, 300ms); o solto desliza do ponto onde foi
largado até a vaga.

**8px antes de virar arraste.** Sem a folga, clicar num botão dentro do card —
período do gráfico, heatmap — começaria um arraste. Os handlers de ponteiro ficam
na `window`, para o gesto sobreviver ao ponteiro sair do card.

**Redimensionar.** O lápis põe o card em edição (balanço, conteúdo travado). A
alça fica no canto das bordas que o card divide: a largura é da coluna e é
negociada com a coluna vizinha (a da direita; a da esquerda na última coluna); a
altura é negociada com o card de baixo (o de cima no último card). O cursor e o
ícone dizem o eixo livre — diagonal, horizontal ou vertical. Para no primeiro
limite que encontrar: mínimo do card, mínimo do vizinho, máximo do card, ou
conteúdo quebrando. O rótulo mostra "35% da largura · 431 px".

**Teclado.** Dois `<button>` de verdade, porque o card é um contêiner de links e
botões e não pode ser um controle:

- alça de mover (canto superior esquerdo): ↑ ↓ andam uma posição na coluna; ← →
  passam para a coluna vizinha, na mesma posição, ou abrem uma coluna nova na
  borda do painel;
- alça de redimensionar: setas movem as bordas uma unidade ou uma linha.

Cada passo é anunciado numa região `aria-live` ("Sentimento do mercado na coluna 1,
posição 2.", ou "Sem espaço para … ali."). A ordem do DOM não muda com o layout —
só a propriedade `order` — para o foco não se perder durante a troca.

**Persistência.** `columns` em `stores/layout-store.ts` (Zustand + `persist`, chave
`hynor:layout:v1`) e na coluna `layout` da conta, pela `LayoutSync`: a largura de
cada coluna e a pilha de cards com a altura de cada um. Widget oculto continua na
pilha salva (`withHidden`) e volta ao mesmo lugar. Na leitura, `resolveBoard`
descarta id desconhecido ou repetido, põe widget novo na coluna padrão dele e, se
uma coluna não comporta os mínimos — um widget oculto voltando a uma coluna
cheia —, passa o último card dela para a coluna com mais folga ou abre uma nova.
Só se nada disso couber vale o padrão.

## Responsividade

| Breakpoint | Comportamento |
| --- | --- |
| ≥ 1024px | Colunas livres sobre 20 unidades, layout completo |
| 640–1023px | Grid colapsa para **2 colunas**, na ordem das colunas do desktop (a última primeiro, depois da esquerda para a direita); posições e tamanhos só valem no desktop; heatmap ganha rolagem horizontal; gauge reduz para 220px e a frase interpretativa volta ao fluxo; últimas atividades trocam `justify-between` por gap fixo; "Adicionar widget" vira só ícone |
| < 640px | **Coluna única**; dock reduz a 5 ícones; demais ajustes de 640–1023 permanecem |

> **Correção da especificação original.** O texto pedia que o portfólio
> distribuísse a legenda em duas colunas entre 640 e 1023px. Não há o que
> redistribuir: nesse intervalo o card mantém os mesmos 406px de largura que tem em
> `lg`. E as últimas atividades precisaram do ajuste inverso do previsto — abaixo
> de `lg` a altura do card passa a ser ditada pelo vizinho da linha, e as quatro
> transações se espalhavam com 60px entre uma e outra até parecer erro de
> renderização.

O heatmap nunca comprime as células — sempre rolagem horizontal, com as células
mantendo 14px. Comprimir destrói a legibilidade da escala de intensidade.

## Telas menores

O painel cabe na janela em vez de ter altura fixa: o bento ocupa o que sobra abaixo
do header e acima da folga do rodapé, até 863px (a altura do mockup). O mínimo é o
piso de cada card (`minHeight` no catálogo do `BentoGrid`): a página só rola quando os
cards não cabem.

Abaixo de 1536px de largura ou 860px de altura — notebooks, monitores de 1280 e
qualquer tela com zoom de navegador acima de 100% — entra a **densidade compacta**
(`globals.css`): os tokens de texto, padding de card, gutter, raio e a folga do header
encolhem. Como tudo é token, o produto inteiro diminui na mesma proporção sem classe
nova em componente. Textos de 11 e 12px ficam como estão.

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

**Dez colunas** com spans **3 / 4 / 3**, gap uniforme de 16px, container
`max-width: 1440px` centralizado com padding lateral de 24px.

> **Correção da especificação original.** O texto inicial pedia doze colunas com
> spans 4 / 5 / 3. Medido no mockup, as colunas são de 411 / 537 / 393 px num comp
> de 1448 — ou seja 30,6% / 40,0% / 29,3%. Um span de 3/12 daria só 24% à coluna
> direita, 5pp a menos, e o card de portfólio não comportaria "R$ 249.196,00" em
> 34px ao lado da pill de rentabilidade na mesma linha. Entre os sistemas de
> colunas inteiras, 3/4/3 de dez é o que mais se aproxima: rende 406 / 548 / 406,
> dentro de 3,3% do mockup em todas as três. Doze colunas 4/5/3 erra 18% na
> direita.

Três faixas verticais, reproduzindo o mockup:

```
┌─────────────────┬──────────────────────┬──────────────┐
│ col 1–4         │ col 5–9              │ col 10–12    │
├─────────────────┼──────────────────────┼──────────────┤
│ Sentimento      │ Performance          │ Portfólio    │
│ do mercado      │ da carteira          │ (row-span 2) │
├─────────────────┼──────────────────────┤              │
│ Proteção        │ Atividade            │              │
│ patrimonial     │ de negociação        ├──────────────┤
├─────────────────┼──────────────────────┤ Últimas      │
│ Ações rápidas   │ Destaques do mercado │ atividades   │
└─────────────────┴──────────────────────┴──────────────┘
```

| Coluna | Largura | Widgets |
| --- | --- | --- |
| Esquerda | 3 de 10 | Sentimento do mercado, Proventos, Ações rápidas |
| Central | 4 de 10 | Performance da carteira, Atividade de negociação, Destaques do mercado |
| Direita | 3 de 10 | Meu portfólio, Últimas atividades |

**As colunas esquerda e central compartilham as mesmas três linhas** — 328 / 268 /
219 px no mockup — e por isso seus cards alinham horizontalmente. **A coluna da
direita não segue essas linhas**: divide a altura total (847px) entre portfólio e
atividades numa razão própria, 526 : 299. Forçar um `row-span-2` no portfólio o
deixaria com 613px em vez de 530 e espremeria as atividades — visivelmente errado.
Por isso a coluna direita é um contêiner flex independente, dissolvido com
`display: contents` abaixo de `lg` para que os dois cards fluam no grid.

Uma armadilha ao distribuir essa razão: com `box-sizing: border-box`,
`flex-basis: 0` ainda reserva padding + borda (50px por card), e só a sobra é
repartida pelo `flex-grow`. Os valores de grow que produzem 526 : 299 são
**191 : 100**, não 526 : 299.

## Drag & drop

Cada widget é arrastável via **dnd-kit**.

**O slot é a geometria, o widget é o conteúdo.** `SLOTS`, em `BentoGrid.tsx`, são
as oito posições com suas classes de coluna, linha e altura; a ordem persistida diz
qual widget ocupa cada uma. Arrastar reordena só a segunda lista. É o que permite
um widget da coluna esquerda assumir a altura da coluna direita ao ser solto lá.

**Nenhuma estratégia de deslocamento serve aqui.** As prontas do dnd-kit
pressupõem itens de tamanho parecido, e estas posições vão de 219 a 530px de
altura — aplicadas, arrastam os vizinhos para fora do grid durante o gesto. A
`strategy` é nula: ninguém se desloca, e o alvo do drop é indicado por contorno de
2px em `--color-focus` sobre a posição sob o cursor.

**`id` fixo no `DndContext`.** O gerador de ids do dnd-kit é um contador em escopo
de módulo. No servidor o módulo sobrevive entre requisições, então o
`aria-describedby` sai diferente a cada render enquanto o cliente começa do zero, e
o React descarta a árvore hidratada.

**Sensores.**

```ts
useSensors(
  useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
)
```

Os 8px de deslocamento no `PointerSensor` são obrigatórios: sem eles, cliques em
botões dentro dos cards (fechar proteção, trocar período, célula do heatmap) são
capturados como início de arraste.

**Dois acionadores, não um.** O ponteiro arrasta pelo card inteiro; o teclado, por
uma alça dedicada no canto superior esquerdo, visível no hover e no foco. Servir os
dois pelo mesmo nó exigiria dar `role="button"` e `tabIndex` ao card, que é um
contêiner cheio de links e botões — controle dentro de controle. A alça é um
`<button>` de verdade e é o único nó que o `KeyboardSensor` observa.

**Teclado.** Reordenação por setas, ativação e confirmação pela barra de espaço.

**Anúncios.** `DndContext` recebe `accessibility.announcements` com mensagens em
pt-BR para `onDragStart`, `onDragOver`, `onDragEnd` e `onDragCancel`, publicadas em
região `aria-live="assertive"`. Exemplo: `"Sentimento do mercado movido para a
posição 3 de 8."`

**Persistência.** A ordem resultante vive em `stores/layout-store.ts` (Zustand +
`persist` no `localStorage`, chave `hynor:layout:v1`). Na fase 2, sincroniza com a
coluna `layout` em JSONB no banco — o store expõe uma única função de escrita para
que isso seja um ponto de mudança.

O estado é um array de ids na ordem, nunca coordenadas. Widget novo desconhecido no
array persistido entra ao final; id ausente do catálogo é descartado na leitura.

## Responsividade

| Breakpoint | Comportamento |
| --- | --- |
| ≥ 1024px | Bento de 10 colunas, layout completo |
| 640–1023px | Grid colapsa para **2 colunas**; portfólio perde a altura dupla; heatmap ganha rolagem horizontal; gauge reduz para 220px e a frase interpretativa volta ao fluxo; últimas atividades trocam `justify-between` por gap fixo; "Adicionar widget" vira só ícone |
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

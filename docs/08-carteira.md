# 08 — Carteira

Segunda rota do produto, em `/carteira`. Mesma linguagem visual do painel: dez
colunas, gap de 16px, cards sem sombra, tudo em `tabular-nums`.

## Casca compartilhada

`components/layout/Shell.tsx` passou a envolver toda rota — container de 1440px,
header, `<main>` e dock. Ficou num componente e não no `layout.tsx` do App Router
porque **o título do header muda por página**: no painel é a saudação, aqui é o nome
da seção. Um layout não tem como saber qual das duas renderizar.

O título virou `<h1>`. Antes era um `<p>`, e a página não tinha cabeçalho de nível 1
— os widgets abriam direto em `<h2>`. O preflight do Tailwind zera tamanho e margem
de heading, então a troca não mexeu em nenhum pixel.

## Layout

```
┌─────────────────┬──────────────────────┬──────────────┐
│ col 1–3         │ col 4–7              │ col 8–10     │
├─────────────────┼──────────────────────┼──────────────┤
│ Patrimônio      │ Performance          │ Alocação     │
│ investido       │ da carteira          │ por classe   │
├─────────────────┴──────────────────────┴──────────────┤
│ Meus ativos                                           │
└───────────────────────────────────────────────────────┘
```

Primeira linha em 328px, o mesmo ritmo 3 / 4 / 3 da primeira linha do painel.
Segunda linha é faixa única: uma tabela de sete colunas não cabe em três décimos de
tela sem virar rolagem horizontal permanente.

**Não é arrastável, ao contrário do painel.** O bento do painel é a superfície que o
usuário monta; aqui a ordem é a leitura — resumo, evolução, composição, extrato — e
embaralhar isso só tiraria sentido. Também evita um segundo array de ordem no
`layout-store`, que precisaria de chave e reconciliação próprias.

`PortfolioPerformance` é reaproveitado inteiro, sem variante.

## Widgets

**Patrimônio investido.** Anatomia do card de portfólio do painel — valor em 34px,
pill de variação alinhada ao topo dele, ação ao pé. O miolo é a conta que a quebra
por classe não mostra: custo total, resultado não realizado e caixa disponível. Os
três pares vão num `<dl>`, não em `<div>`s: o leitor de tela anuncia "Custo total,
R$ 227.255,60" em vez de dois fragmentos soltos na mesma linha.

**Alocação por classe.** Donut em **SVG puro**, ao lado da legenda. Cada fatia é um
`<circle>` com `stroke-dasharray`: o traço desenha o arco, o vão desenha o resto.
Recharts entregaria um `<PieChart>` pronto, mas traria junto uma árvore de contexto,
um `<svg>` focável e o `<title>` vazio que já custou uma parada de foco muda na
Etapa 9 — para cinco arcos estáticos, é peso sem contrapartida. O vão de 3px entre
fatias sai do comprimento da própria fatia, não do espaço entre elas, para que cada
arco continue começando no ângulo exato da sua proporção.

O donut cresce do nada até a proporção final no primeiro quadro depois da montagem,
como o arco do gauge; sob `prefers-reduced-motion` a regra global zera a duração e
ele aparece pronto. É `aria-hidden`: a legenda ao lado diz as mesmas cinco
proporções em texto.

No miolo cabem 88px de diâmetro — a contagem de classes, não "R$ 249.196,00". O
patrimônio já está em 34px no card ao lado. O valor em reais de cada classe também
saiu daqui: ele agora abre cada grupo da tabela, e repeti-lo gastaria a largura de
que a legenda precisa para não truncar "ETFs Internacionais". O percentual leva uma
casa decimal — arredondar 12,9% e 13,4% para "13%" apagaria a diferença entre duas
fatias.

`AllocationBar` e `ASSET_COLOR` continuam em `components/ui/Allocation.tsx`, usados
pelo card do painel e pela barra de participação da tabela.

**Meus ativos.** `<table>` de verdade, com `<caption>` em `sr-only`, `scope="col"` no
cabeçalho e `scope="row"` na primeira célula de cada linha. Sete colunas: classe e
ativos, quantidade, preço médio, cotação, valor, resultado e participação.

**Agrupada por classe, com expansão.** Cada classe é um `<tbody>` próprio — agrupa
de verdade em vez de fingir hierarquia com recuo, e dá ao leitor de tela a fronteira
entre um grupo e o seguinte. A linha da classe traz nome, contagem de ativos, valor
consolidado, resultado e participação com uma barra proporcional; o botão que a abre
carrega `aria-expanded`.

Todos os grupos começam fechados: a tabela abre como um resumo de cinco linhas, e a
leitura que importa primeiro é a composição da carteira, não as oito posições de uma
vez.

A linha da classe e a da posição **compartilham as mesmas sete colunas**. A
alternativa seria uma tabela aninhada dentro da linha expandida, com outro conjunto
de colunas — pior de ler e pior de anunciar. Quantidade, preço médio e cotação não
existem para um conjunto de ativos de unidades diferentes, então essas três células
trazem "—" em `--color-text-muted`. Não é `--color-text-faint`: a regra 4 restringe
aquele tom a eixo de gráfico, abreviação de mês e timestamp.

- A bolinha ao lado do nome repete a cor da classe usada no donut — é o que liga uma
  linha da tabela à fatia correspondente sem gastar outra coluna.
- **Cotação não leva `data-sensitive`**: é preço público de mercado, como os índices
  em Destaques do mercado. Quantidade, preço médio, valor, resultado e participação
  levam.
- Rolagem horizontal a partir de 780px, nunca compressão: apertar a tabela quebra
  "R$ 249.196,00" no meio e destrói a leitura da coluna.

## Dados

`useWallet()` sobre `/wallet`, mesma camada de sempre — nenhum componente toca no
mock.

**A aritmética do mock acontece em centavos inteiros**, com um único arredondamento,
no produto `quantidade × preço`. Multiplicar reais em ponto flutuante e arredondar
depois é exatamente o defeito que a regra 9 existe para impedir: num extrato de oito
linhas a soma das partes deixa de bater com o total exibido.

`Wallet.groups` consolida cada classe — contagem, valor, custo, resultado e
participação — e é estruturalmente compatível com `AllocationSlice`, então serve
direto ao donut e à barra sem uma segunda lista no payload.

**Os subtotais por classe reproduzem os do card de portfólio** — 74.758,80 em ações,
37.389,60 em ETFs, 62.299,00 em FIIs, 62.299,00 em renda fixa, 12.449,60 em cripto,
somando os mesmos R$ 249.196,00. Há teste para isso: se quebrar, o usuário vê dois
patrimônios diferentes conforme a página que abrir.

O BTC entra com quantidade fracionária de propósito. É a única linha em que
`quantidade × preço` não é inteiro, e a única que exerce as oito casas decimais de
`formatQuantity`.

## Verificação

Feita por CDP, como as etapas anteriores. Os três cards da primeira linha medem
exatamente 328px de altura; a ordem de foco cobre a página em 14 paradas, do header
à dock, sem elemento interativo sem nome; a tabela expõe `<caption>`, 7 cabeçalhos de
coluna e um por grupo; expandir uma classe acrescenta suas posições sem mexer nas
demais; nenhum texto abaixo do contraste AA. A 900px o layout cai para
duas colunas e a 500px para uma, sem rolagem horizontal na página — só dentro da
tabela.

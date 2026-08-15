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
│ Seus ativos                                           │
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

**Alocação por classe.** A mesma barra e a mesma legenda do painel — `AllocationBar`
e `ASSET_COLOR` foram extraídos para `components/ui/Allocation.tsx` e agora servem
aos dois. Muda uma casa decimal no percentual: aqui os números saem das posições
reais, e arredondar 12,9% e 13,4% para "13%" apagaria a diferença entre duas linhas.

**Seus ativos.** `<table>` de verdade, com `<caption>` em `sr-only`, `scope="col"` no
cabeçalho e `scope="row"` na célula do ativo. Sete colunas: ativo, quantidade, preço
médio, cotação, valor, resultado e participação.

- A bolinha ao lado do código repete a cor da classe usada na barra de alocação — é
  o que liga uma linha da tabela à fatia correspondente sem gastar outra coluna.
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
coluna e 8 de linha; nenhum texto abaixo do contraste AA. A 900px o layout cai para
duas colunas e a 500px para uma, sem rolagem horizontal na página — só dentro da
tabela.

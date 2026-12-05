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

A pill do header aqui é **"Configurar carteira"**, e leva a `/carteira/distribuicao`.
"Adicionar widget" só existe no painel — é a única rota com bento para montar.

## Widgets

**Patrimônio investido.** Anatomia do card de portfólio do painel — valor em 34px,
pill de variação alinhada ao topo dele, ação ao pé. O miolo é a conta que a quebra
por classe não mostra: custo total, resultado não realizado e caixa disponível. Os
três pares vão num `<dl>`, não em `<div>`s: o leitor de tela anuncia "Custo total,
R$ 227.255,60" em vez de dois fragmentos soltos na mesma linha.

A ação ao pé é **"Adicionar lançamento"** — registrar aporte, compra ou venda. Não é
"Depositar": aqui não se transfere dinheiro para lugar nenhum, se registra o que já
aconteceu na corretora.

**Alocação por classe.** Donut em **SVG puro**, ao lado da legenda. Apontar uma fatia
— ou a linha correspondente da legenda — apaga as outras, destaca a linha e abre um
balão **preso ao cursor** com o que aquela fatia é: nome, participação e valor. É a
informação que a legenda compacta deixou de fora, sem gastar largura fixa com ela.

No cursor, e não no miolo do donut: o miolo cabia o texto, mas obrigava o olho a sair
de onde o ponteiro está para ler o que ele aponta. O balão entra com `pop-in` — 140ms
de opacidade e escala —, vai num portal para o `body` e é preso à janela pelas
laterais, para não nascer metade fora da tela. O miolo do donut voltou a ser fixo, com
a contagem de classes.

A fatia captura o ponteiro com `pointer-events: stroke`: no padrão, o círculo inteiro
— miolo incluído — seria alvo, e a última fatia desenhada roubaria o hover de todas as
outras. Cada fatia é um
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

**Meus ativos.** Não é uma tabela só: é uma **lista de classes que abrem**.

A linha da classe traz o que se consolida — quantos ativos, valor total, variação do
dia, rentabilidade e "% na carteira". A tabela de dentro traz o que só o ativo tem —
quantidade, preço médio, preço atual, variação, rentabilidade, saldo, % carteira, %
ideal e "comprar?".

A separação não é estética. Quantidade, preço médio e cotação **não existem** para um
conjunto de ativos de unidades diferentes; enquanto classe e posição dividiam as
mesmas colunas, três células da linha da classe eram um traço.

**Variação e rentabilidade são medidas diferentes.** Uma compara com o fechamento de
ontem, a outra com o preço médio de aquisição. Uma posição pode cair no dia e seguir
no lucro. A variação da classe é ponderada por valor, não média simples: uma posição
de R$ 62 mil não pode pesar o mesmo que uma de R$ 12 mil.

**A linha inteira é o botão**, não só o chevron — alvo maior, sem mira. O custo é não
poder pôr controle nenhum dentro dela, daí a conta do rebalanceamento aparecer só na
tabela de dentro, onde as células são células. E como o nome acessível de um botão é
a colagem do que ele contém, a linha carrega `aria-label` próprio: a mesma informação
como frase, com os rótulos que a tela mostra acima de cada número.

### Ícones de classe

Os ícones das classes são **desenhados no produto**, em `components/ui/AssetIcon.tsx`
— o `lucide-react` cobre o resto da interface, mas não tem glifo para "FII" nem para
"Tesouro Direto", e montar essas ideias colando dois ícones prontos sai pior do que
desenhar. Seguem a métrica do lucide (grade de 24, traço de 1,6, pontas
arredondadas) para conviverem lado a lado sem parecerem de dois conjuntos, e usam
`currentColor` para receber a cor da classe.

Cada um em uma ideia: candles para ações, globo para ETFs internacionais, torre com
janelas para FIIs, símbolo de porcentagem para renda fixa, losango para cripto,
certificado com selo para BDRs, linha de preço subindo para stocks, duas torres para
REITs, camadas empilhadas para fundos, frontão com colunas para Tesouro Direto,
asterisco para outros.

**Sem moldura e em cinza.** Nada de contêiner arredondado nem cor de classe: a cor já
está na bolinha da legenda, na fatia do donut e na barra de participação, e um quarto
lugar transformava cada linha da lista num bloco colorido competindo com os números.
Pelo mesmo motivo nenhum desenho é fechado numa borda — renda fixa e stocks foram
redesenhados justamente porque a versão anterior vinha dentro de um quadrado
arredondado, que lido a 20px parecia moldura, não ícone.

Aparecem em três lugares: na linha da classe, na configuração de distribuição e —
como avatar — nas linhas de ativo cuja classe não tem marca própria.

**Logo só onde existe marca.** Empresa tem logo; cota de fundo imobiliário, título
público e criptomoeda não têm, e um emoji genérico repetido linha após linha diz
menos que o ícone da classe. Ações, stocks e BDRs mantêm o avatar — emoji até os
logos existirem como asset, com forma e tamanho já finais.

### Abertura do grupo

Anima por `grid-template-rows`, de `0fr` a `1fr` — a única forma de transicionar até
a altura do conteúdo sem medi-la em JavaScript. Exige o filho com `overflow-hidden`,
senão a tabela vaza durante a transição.

A tabela fica **montada mesmo fechada**, porque desmontar mataria a animação de
saída. Por isso vai `inert` enquanto o grupo está fechado: sem ele sobrariam paradas
de Tab dentro de algo que ninguém vê.

### % na carteira

Participação e meta viraram **uma coluna só**: `◔ 30% / 20%`. Duas colunas separadas
obrigavam o olho a atravessar a linha para comparar dois números que só existem um em
função do outro. Juntos, a comparação é imediata. A meta vai em
`--color-text-muted` — o número da esquerda é o fato, o da direita é a referência.

Dentro do grupo, cada posição recebe a meta da classe **dividida por igual entre as
posições** — sete ações com meta de 30% dão 4,29% cada. É convenção: o produto não
sabe qual ação deveria pesar mais, e qualquer outra divisão inventaria uma preferência
que ninguém declarou.

Classe sem meta fica com traço, não com "0%" — zero afirmaria uma decisão que ninguém
tomou.

### Comprar? e a conta do rebalanceamento

A coluna "comprar?" responde sim quando a posição está abaixo da meta e não quando
está em cima ou acima. A palavra carrega a informação; a cor e o ícone só repetem.

Passar o ponteiro — ou o foco — sobre o "% ideal" abre a conta: **quanto aportar**, ou
**quanto vender**, para a posição atingir a meta. Aportar nesta posição muda o total
junto, então não basta a diferença entre o valor atual e a fatia-alvo de hoje. Com `v`
de valor, `T` de total e `m` de meta em fração:

```
(v + x) / (T + x) = m   =>   x = (m·T − v) / (1 − m)
```

Vender é a mesma equação com o sinal trocado. Tudo em centavos inteiros — `Math.round`
uma vez, no fim. Há teste que confere a invariante: aplicado o valor devolvido, a
participação bate na meta com folga de um centavo.

Meta de 100% devolve nulo: seria preciso zerar todo o resto, o que é decisão sobre as
outras classes, não sobre esta.

O balão vai num **portal para o `body`**. A tabela vive dentro de um contêiner com
`overflow-x: auto`, e `overflow` num eixo impede `visible` no outro — qualquer balão
posicionado dentro dela seria cortado. A posição é calculada no instante em que o
ponteiro ou o foco chega.

## Lançamentos

Registrar compra e venda é o que alimenta a carteira: quantidade e preço médio de
cada posição saem do conjunto de todos os lançamentos, não de um campo editável.

**O formulário não aplica o resultado à mão.** Ele envia o lançamento e invalida a
carteira; a origem recalcula. Reproduzir a conta no cliente manteria duas verdades,
e a que aparece na tela seria a errada no primeiro caso de borda.

Abre por dois caminhos:

- **"Adicionar lançamento"** no card de patrimônio — em branco, escolhendo classe e
  ativo;
- **menu de opções (`•••`) de um ativo** — já configurado para aquele ativo.

O preset chega por `key`, não por efeito. Reaplicá-lo com `setState` dentro de
`useEffect` dispara renders em cascata — e o lint do compilador do React recusa;
remontar da chave devolve o formulário zerado e já configurado, sem efeito nenhum.

**Conta do lançamento.** Compra soma quantidade e custo, taxas incluídas, e o preço
médio é o quociente dos dois. Venda reduz a quantidade e retira do custo a fatia
proporcional, que é o que preserva o preço médio — vender não muda quanto custou o
que sobrou. Posição zerada sai da carteira: manter linha de quantidade zero
distorceria a participação de todas as outras. Tudo em centavos inteiros.

**Um lançamento pode criar uma classe.** Comprar Tesouro Selic 2031 faz "Tesouro
Direto" aparecer na lista com uma posição. Por isso o mapa de rótulos do mock cobre
as onze classes, e não só as cinco da carteira inicial.

**O campo de preço aceita o que o brasileiro digita.** `parseAmount` resolve a
ambiguidade do ponto: com vírgula presente, todo ponto é milhar; sem vírgula, só é
milhar se o texto tiver a forma de agrupamento. `"1.500"` é mil e quinhentos,
`"1.5"` é um e meio. Devolve `null` para o que não é número, em vez de `NaN` — quem
chama precisa distinguir campo vazio de zero.

**Onde o estado mora.** Os lançamentos são estado do *servidor de mentira*: nenhum
componente lê deles, só através de `mockWallet()`. Ficam no `localStorage` porque a
fase 1 roda inteira no navegador e um lançamento que some ao recarregar não deixa
ninguém conferir o resultado. Na fase 2 isto vira tabela.

`transport.ts` ganhou um segundo ponto de troca: `send(path, body)` ao lado de
`request(path)`. Separados pelo mesmo motivo que `POST` não é `GET` — um muda estado.

## Menu de opções do ativo

Seis itens, na ordem do desenho: adicionar lançamento, ver lançamentos, ver
fundamentos, minhas observações, editar colunas e excluir, este último separado e em
`--color-down`.

**Só o primeiro faz algo hoje.** Os outros cinco são os lugares onde as telas
seguintes entram — visíveis e inertes, o mesmo tratamento que "Adicionar widget" já
recebe no produto. Excluir inerte é deliberado: meio implementado, seria pior.

Vai num portal para o `body`, como a tooltip de rebalanceamento e pela mesma razão.
Padrão de menu completo: abre com o foco no primeiro item, setas andam, Esc fecha e
devolve o foco ao gatilho, clique fora fecha. Sem isso o menu vira armadilha de
teclado no meio de uma tabela de onze colunas.

## Distribuição da carteira

Rota `/carteira/distribuicao`, uma coisa só na tela: é página de decisão, não de
leitura. Card com o donut das metas à esquerda e a lista editável à direita, limitado
a 960px — esticado até 1440, cada linha viraria um campo de 1.100px para um número de
dois dígitos.

Cada linha tem a cor da classe, o rótulo, os botões de menos e mais (passo de 1 p.p.),
o campo do número e o botão de remover. O campo é `inputMode="numeric"`, não
`type="number"`: o campo de número traz setas próprias, que brigam com os dois botões
ao lado, e aceita expoente e sinal, que aqui não existem.

**Grava direto no store persistido, sem botão de salvar.** Cada toque já é a decisão,
e um "salvar" só criaria um estado intermediário em que a carteira mostra uma meta que
o usuário acha que mudou.

**O total não é forçado a 100%.** Somar 97% ou 105% é estado legítimo no meio da
edição; a tela diz o que falta, mas não sequestra o foco nem reescreve o número de
ninguém. O verde no total aparece só em 100% — e nunca sozinho: o número está do lado
e a frase abaixo diz quanto falta.

Para acrescentar classe, um `<select>` nativo. Um menu próprio exigiria gerenciar
foco, Esc e clique fora para chegar ao que o select já faz, inclusive no leitor de
tela do celular.

O catálogo tem onze classes: as cinco da carteira mais BDRs, Stocks, REITs, Fundos de
Investimentos, Tesouro Direto e Outros. Cada uma tem token de cor próprio — ver
`01-design-tokens.md`.

**A meta chega pelo store, as posições pela carteira.** `mergeClassRows`, em
`lib/target-allocation.ts`, é onde as duas origens viram uma linha só de tabela — e é
puro, sem React nem `localStorage`, para a regra ser testável sozinha. É também o que
faz aparecer a linha de uma classe que tem meta e nenhuma posição: sem ela, a meta
ficaria invisível justamente para quem ainda não a cumpriu.

## Dados

`useWallet()` sobre `/wallet`, mesma camada de sempre — nenhum componente toca no
mock.

**A aritmética do mock acontece em centavos inteiros**, com um único arredondamento,
no produto `quantidade × preço`. Multiplicar reais em ponto flutuante e arredondar
depois é exatamente o defeito que a regra 9 existe para impedir: num extrato de oito
linhas a soma das partes deixa de bater com o total exibido.

A **distribuição-alvo** mora na API (`investor_plans.targets`), mas os componentes
continuam lendo e escrevendo o store `target-allocation-store`. `PlanSync`, no
layout das rotas logadas, adota a meta gravada ao entrar e grava cada mudança com
uma espera curta. O `localStorage` ficou como cache e como origem da migração de
quem já tinha meta salva no navegador. Nenhum componente mudou.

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

# ASTRASCHOOL V3

Plataforma de estudo de engenharia de software com a **LIA** — uma IA que diagnostica o
nível do aluno, projeta o curso inteiro, escreve cada aula por completo, corrige os
exercícios e acompanha o progresso.

> Oferecimento — **Equipe Zeros / GMTT** · Fundador: **GiddyZero15 / AstraZero15**

`React 19` · `TypeScript` · `Vite` · `Express` · `tRPC` · `Drizzle` — **32.973 linhas** e
**863 testes** em 71 arquivos.

![A planilha das finanças, com fórmulas recalculando e o gráfico da seleção](docs/tela-planilha.png)

<sup>A coluna de valores está marcada; o gráfico embaixo veio dela. Os nomes das barras
saíram da coluna **Descrição** — a planilha pulou a coluna "Tipo", que dizia "Fixo" em toda
linha. A coluna **No ano** é fórmula: `=D2*12`.</sup>

---

## O que há de engenharia aqui

Quase tudo neste projeto poderia ter sido uma biblioteca de prateleira. As partes abaixo
não foram, e cada uma tem um motivo.

### Um motor de planilha escrito do zero

`client/src/lib/planilha.ts` — 910 linhas, sem dependência nenhuma.

Tokenizador e **parser recursivo descendente** com precedência de operadores, avaliando
fórmulas de verdade:

```
=A1+B2*2          contas com precedência e parênteses
=SOMA(A1:A10)     10 funções sobre intervalo ou lista solta
=PRECO("PETR4")   a cotação real do mercado, viva, dentro da célula
```

O que o motor resolve, e por que cada um importa:

- **Referência circular.** `=A1+A1` na própria A1 é recursão infinita — a aba congela e o
  usuário não faz ideia do porquê. Uma pilha de visitação detecta o ciclo e devolve
  `#CICLO`. Existe teste garantindo que o navegador não trava.
- **Precedência.** Sem ela, `=2+3*4` daria 20. E ninguém desconfiaria olhando: o resultado
  errado parece um resultado.
- **Erro que contamina.** Uma célula com erro usada por outra devolve erro, não zero. Zero
  silencioso aqui viraria "sua carteira vale R$ 0".
- **Intervalo invertido.** `A10:A1` é aceito como `A1:A10`. Recusar seria pedantismo.

A separação motor/tela é deliberada: é no motor que mora o que **erra em silêncio**, e é
por isso que a maior parte dos testes aponta para lá.

### A IA opera a planilha

O aluno escreve *"organize minhas dívidas por prazo"* e a LIA devolve células — fórmulas
inclusive. Três defeitos reais apareceram nesse caminho e viraram código:

| Defeito observado | Correção |
|---|---|
| O modelo gratuito devolvia JSON com chave duplicada ou prosa em volta | Reparo de JSON antes do `parse`, e o `parse` **dentro** da retentativa — a falha é intermitente |
| O modelo escrevia `=SOMA(F:F)` numa célula da própria coluna F | `corrigirCiclos` encurta o intervalo automaticamente, em vez de confiar no prompt |
| Nem todo modelo `:free` honra `json_schema` | O app troca para um que honra, sem o usuário saber que houve troca |

O último é o mais instrutivo: o pedido estava certo e o modelo estava errado. Descobrir
isso exigiu chamar a API de verdade e ler a resposta crua.

### Módulos inteiros, com falha isolada

`client/src/lib/courseBuilder.ts` — a LIA projeta o curso completo e **depois** redige cada
aula, salvando conforme termina. O aluno lê a aula 1 enquanto o resto ainda está sendo
escrito, e **uma aula que falha não derruba o curso** — ela fica marcada e pode ser refeita
sozinha. Gerar tudo numa chamada só seria mais simples de escrever e perderia o módulo
inteiro no primeiro timeout.

### A ponte Atlas → LIA

O Atlas disseca um sistema (arquitetura, camadas, decisões, métricas) mas não escreve aula.
A LIA escreve aula, mas partindo de uma frase solta. `atlasBridge.ts` gera um código que
carrega o módulo do Atlas **inteiro** para dentro do pedido da LIA.

O código é autossuficiente de propósito. Guardar só um identificador seria bem menor — e
colar o código na máquina de outra pessoa não acharia módulo nenhum.

### Cotação de mercado real

`server/marketProxy.ts` busca no servidor, porque o navegador esbarra em CORS, e mantém
cache de 30 s para não estourar o limite das APIs públicas. CoinGecko para cripto,
Yahoo para ações — a brapi passou a exigir token.

Detalhe que só aparece testando contra a API real: papel brasileiro precisa do sufixo
`.SA`, papel estrangeiro **não pode** tê-lo. `AAPL` responde 200; `AAPL.SA` responde 404.

![Cotações reais de ações da B3 e de criptomoedas, com variação e minigráfico de 90 dias](docs/tela-mercado.png)

<sup>Preços buscados na hora da captura. O minigráfico à direita é o histórico de 90 dias de
cada ativo.</sup>

### Código executando dentro do navegador

| Linguagem | Como roda |
|---|---|
| JavaScript | Worker isolado, limite de 10 s |
| TypeScript | O compilador oficial remove os tipos e o resultado roda no Worker — igual ao `tsx` |
| Python | Python real via Pyodide (≈10 MB na primeira execução) |
| SQL | SQLite em WebAssembly, banco novo a cada execução |

As outras 12 linguagens (Verse entre elas) abrem editor, exemplo e análise da LIA, e dizem como rodar fora.
Elas não executam aqui — isso exigiria compilador instalado, e a plataforma foi feita para
funcionar em computador sem nada instalado.

### Os testes cobrem o que falha calado

**863 testes.** Não testam se o botão renderiza; testam ciclo de referência,
precedência de operador, divisão por zero, JSON quebrado de modelo gratuito, escala de
gráfico e endereço de célula fora da grade.

---

## Como abrir

Dois cliques em **`ABRIR-ASTRASCHOOL.bat`**. O navegador abre sozinho.

**Num computador novo, sem nada instalado, o atalho se vira sozinho.** Se não encontrar o
Node.js, ele baixa uma cópia portátil (≈36 MB) para a pasta `runtime/` do próprio projeto e
usa só ela. Depois baixa as dependências. Da segunda abertura em diante abre direto.

O que ele **não** faz: não roda instalador, não pede senha de administrador, não altera o
PATH do Windows e não mexe em nada fora desta pasta. Apagar a pasta remove tudo junto.

> A pasta `runtime/` fica com cerca de 137 MB. O atalho **não apaga arquivo nenhum**, por
> decisão de segurança — ele vai para o computador de outras pessoas. Para recuperar o
> espaço, apague `runtime/node.zip` à mão; o aplicativo continua funcionando.

Só é preciso **Windows 10 ou 11** (que já trazem `curl` e `tar`) e **internet na primeira
abertura**.

A aplicação usa a porta **3020**; se estiver ocupada, sobe na próxima livre, anuncia em
`.astraschool-port` e o atalho abre esse endereço.

## Áreas

| Área | O que faz |
|---|---|
| **Meu perfil** | Diagnóstico de 14 competências, radar, XP, sequência de dias e estatísticas |
| **Meus módulos** | A LIA projeta o curso inteiro e escreve cada aula por completo |
| **Agenda** | Grade semanal de estudo e controle financeiro com vencimentos e planilha |
| **ALB5 · Mercado** | Cotações de cripto e da B3 em tempo real, carteira e indicadores medidos |
| **Construir módulo** | Atlas: intenção → especificação estruturada → código para a LIA |
| **Caderno** | Anotações + leitor que transforma qualquer link em material de estudo |
| **Laboratório** | Editor com 16 linguagens; JS, TS, Python e SQL executam no navegador |

## Configuração

As chaves da IA ficam **apenas no servidor** — o navegador nunca as recebe. Copie
`.env.example` para `.env.local` e preencha:

```
OPENROUTER_API_KEY=
OPENROUTER_API_KEY_2=
```

A segunda entra automaticamente quando a primeira é recusada. Dentro do app, em
**Motor da LIA**, escolhe-se o modelo — sem digitar chave nenhuma. No **Automático** (o
padrão), cada tarefa vai para o motor que se saiu melhor nela, e quando um motor cai ou
congestiona outro assume sozinho. O catálogo fica em `shared/liaMotores.ts`.

> **Limite diário.** Os modelos `:free` do OpenRouter têm cota de **50 requisições por dia
> por conta** — não por chave. Duas chaves da mesma conta dividem a mesma cota, então a
> segunda protege contra chave revogada, não contra o limite. Criar um módulo gasta 2 ou
> mais requisições.

## Desenvolvimento

```bash
pnpm install
pnpm dev      # servidor de desenvolvimento
pnpm check    # checagem de tipos
pnpm test     # testes
pnpm build    # build de produção
```

## Stack

React 19 + Vite + Express + tRPC + Drizzle (banco opcional). Os dados de estudo ficam no
navegador; nada sai da máquina além das chamadas à IA e às cotações de mercado.

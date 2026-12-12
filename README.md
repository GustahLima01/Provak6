# Provak6 — Testes de performance de produtos

O projeto testa o cadastro autenticado e quatro rotas de leitura na E-commerce Performance Lab API. O cadastro verifica HTTP `201` e as leituras verificam HTTP `200`. Rode os modelos em execuções separadas para medir o efeito de cada perfil sobre a mesma operação.

## Como executar

Instale o k6 e inicie a API em `C:\projetos\PGATS\ecommerce_performance_lab_api`. Consulte o contrato no [Swagger local](http://localhost:3000/api-docs/).

```powershell
Set-Location 'C:\projetos\PGATS\ecommerce_performance_lab_api'
npm install
npm start
```

Com a API em execução, abra outro terminal e rode o k6:

```powershell
Set-Location 'C:\projetos\PGATS\Provak6'

# Modelo fechado, com pico de 5 usuários virtuais
k6 run -e LOAD_MODEL=closed tests/products.test.js

# Modelo aberto, com pico de 10 tentativas de cadastro por segundo
k6 run -e LOAD_MODEL=open tests/products.test.js
```

Cada execução usa 10s de subida, 20s no pico e 10s de descida por padrão. O cenário cria produtos na memória da API. Reinicie a API do laboratório entre execuções quando precisar partir da mesma massa inicial. Os `categoryId` em `data/products.json` devem existir na instância de destino.

### Configuração por ambiente

| Variável | Padrão | Uso |
| --- | --- | --- |
| `BASE_URL` | `http://localhost:3000` | Endereço da API |
| `API_EMAIL` e `API_PASSWORD` | Credenciais de demonstração da API | Login em `setup()` |
| `LOAD_MODEL` | `closed` | Selecione `closed` ou `open` |
| `TARGET_VUS` | `5` | Quantidade de VUs no pico do modelo fechado |
| `THINK_TIME` | `1` | Pausa de 1s após cada requisição no modelo fechado. Informe o valor em segundos, como `THINK_TIME=1`. |
| `TARGET_RATE` | `10` | Iterações iniciadas por segundo no pico do modelo aberto |
| `PREALLOCATED_VUS` | Valor de `TARGET_RATE` | VUs reservados para sustentar a taxa do modelo aberto |
| `RAMP_UP`, `HOLD_DURATION`, `RAMP_DOWN` | `10s`, `20s`, `10s` | Durações dos três estágios |

As variáveis podem ser passadas com `-e` ou definidas no ambiente do shell. Exemplo de execução curta:

```powershell
k6 run -e LOAD_MODEL=open -e TARGET_RATE=3 -e RAMP_UP=2s -e HOLD_DURATION=4s -e RAMP_DOWN=2s tests/products.test.js
```

## Conceito aplicados

| Conceito | Implementação |
| --- | --- |
| Ramp-up e ramp-down | [src/config.js](src/config.js) monta os `stages` de ambos os modelos. A carga sobe de zero até o pico, permanece no pico e desce a zero. |
| Think time | [products.test.js](tests/products.test.js) chama `sleep(config.thinkTime)` depois do cadastro no modelo fechado. No modelo aberto, o executor controla o intervalo entre as chegadas. |
| Checks | [src/postProducts.js](src/postProducts.js) confere se o cadastro retorna HTTP `201`.|
| Thresholds | [src/config.js](src/config.js) exige duração média de até 400 ms e taxa de erros da aplicação de até 1% para o cadastro. O teste também exige pelo menos um cadastro válido, 99% ou mais de respostas com HTTP `201` e, no modelo aberto, zero iterações descartadas. O k6 sinaliza violações com código de saída diferente de zero. |
| Dados dinâmicos e únicos | [src/data.js](src/data.js) acrescenta ao nome da massa um identificador aleatório de 128 bits por execução, o nome do cenário e o índice da iteração no cenário. O índice distingue iterações de VUs concorrentes. |
| Reaproveitamento de dados | [src/auth.js](src/auth.js) extrai o campo `token` de `POST /auth/login`. [src/postProducts.js](src/postProducts.js) reaproveita o JWT no cabeçalho `Authorization: Bearer` dos cadastros. |
| Variáveis de ambiente | [src/config.js](src/config.js) lê `__ENV` para configurar a URL, as credenciais e os parâmetros de carga. |
| SharedArray e massa externa | [src/data.js](src/data.js) carrega [data/products.json](data/products.json) via `open()` dentro de `SharedArray`, na inicialização. Cada iteração seleciona uma linha pelo índice, ciclando pela massa inteira. |
| Setup | [products.test.js](tests/products.test.js) faz login uma vez e prepara o identificador da execução em `setup()`. Os VUs recebem os dois valores antes da carga. |
| Métricas customizadas | [src/postProducts.js](src/postProducts.js) registra a duração em `post_products_duration` (`Trend` em milissegundos), `products_created` (`Counter` de respostas HTTP `201`), `products_create_success` (`Rate` de respostas HTTP `201`) e `products_application_errors` (`Rate` de respostas HTTP 5xx sobre as respostas 201 e 5xx). Respostas 4xx e falhas de conexão aparecem nas verificações de cadastro. |
| Modelo fechado | [src/config.js](src/config.js) usa `ramping-vus` para variar a quantidade de VUs. Cada VU inicia uma iteração após terminar a anterior e cumprir a pausa. |
| Modelo aberto | [src/config.js](src/config.js) usa `ramping-arrival-rate` com `timeUnit: '1s'`. Como cada iteração envia um POST, a taxa de chegada representa tentativas de cadastro por segundo enquanto houver VUs disponíveis. |
| Modularização | [products.test.js](tests/products.test.js) orquestra o fluxo. Os módulos em `src/` concentram configuração, autenticação, dados e operação de cadastro. |

O threshold de duração usa `post_products_duration`, alimentada apenas pelos cadastros executados durante a carga. A métrica `products_application_errors` também é calculada apenas nessa rota. Use esses dois resultados para avaliar o SLO. O resumo agregado de métricas HTTP do k6 inclui o login.

## Validação do SLO

Foram medidos os 25 pares de método e rota do Swagger em uma instância isolada da API local. A carga de referência teve cerca de 7 requisições/s, com 6 amostras por operação. A carga elevada teve cerca de 91 requisições/s no total, com 75 requisições/s de fundo em `GET /status` e três VUs executando fluxos válidos. Cada operação teve 21 amostras na carga elevada. Os pedidos foram enviados com carrinho preenchido e estoque disponível.

O SLO exige duração média de até 400 ms e até 1% de erros da aplicação por operação. A taxa considera respostas 5xx sobre as respostas bem-sucedidas esperadas e as 5xx. Nenhuma das duas medições registrou respostas 4xx ou falhas de conexão.

| Endpoint | Média sob carga elevada | Erros da aplicação | SLO violado |
| --- | ---: | ---: | --- |
| `GET /products` | 2.177,17 ms | 0% (0/21) | Duração média |
| `GET /search/products` | 1.461,33 ms | 0% (0/21) | Duração média |
| `GET /orders` | 61,13 ms | 66,67% (14/21) | Taxa de erros |
| `POST /orders` | 62,72 ms | 95,24% (20/21) | Taxa de erros |

As 25 operações ficaram dentro dos limites na carga de referência. As demais 21 ficaram dentro dos limites sob carga elevada. As rotas de pedidos têm falhas 503 simuladas pela API quando a carga aumenta. As porcentagens observadas variam entre execuções.

Em execuções separadas do teste deste projeto, `POST /products` ficou dentro do SLO nos dois modelos. O fechado, com pico de 5 VUs, teve média de 4,60 ms e 0 erros em 42 cadastros. O aberto, com pico configurado de 75 iterações/s, teve média de 3,04 ms e 0 erros em 599 cadastros. Os dois usaram 2s de subida, 6s no pico e 2s de descida.

## Testes de leitura de produtos

[products-read.test.js](tests/products-read.test.js) alterna as operações `GET /products`, `GET /products/{id}`, `GET /products/{id}/stock` e `GET /search/products`. Cada iteração envia uma leitura. No modelo aberto, `TARGET_RATE` é a taxa total de chegada, distribuída entre as quatro rotas.

Com a API em execução, rode na pasta do projeto:

```powershell
k6 run -e LOAD_MODEL=closed tests/products-read.test.js
k6 run -e LOAD_MODEL=open -e TARGET_RATE=75 -e RAMP_UP=2s -e HOLD_DURATION=12s -e RAMP_DOWN=2s tests/products-read.test.js
```

| Conceito | Onde aparece na suíte de leitura |
| --- | --- |
| Ramp-up e ramp-down | [src/config.js](src/config.js) define os `stages` de subida, pico e descida para os dois modelos. |
| Think time | [products-read.test.js](tests/products-read.test.js) aplica `sleep(config.thinkTime)` após cada leitura no modelo fechado. O executor agenda as chegadas no modelo aberto. |
| Checks | [src/getProducts.js](src/getProducts.js) verifica se cada leitura retorna HTTP `200`. A validação do corpo fica com a automação funcional. |
| Thresholds | [src/getProducts.js](src/getProducts.js) exige média de até 400 ms e até 1% de erros da aplicação em cada rota. Também exige pelo menos uma leitura por rota e 99% de respostas com HTTP `200`. No modelo aberto, [src/config.js](src/config.js) exige zero iterações descartadas. |
| Dados dinâmicos e únicos | [src/data.js](src/data.js) acrescenta um identificador aleatório de 128 bits por execução e o índice da massa ao nome de cada produto criado. |
| Reaproveitamento de dados | [src/auth.js](src/auth.js) fornece o JWT para cadastrar e remover a massa em [src/fixtures.js](src/fixtures.js). As leituras reutilizam o ID retornado por `POST /products` e o nome do produto cadastrado. |
| Variáveis de ambiente | [src/config.js](src/config.js) lê `__ENV` e compartilha as configurações de URL, credenciais, modelo, carga e estágios listadas acima. |
| SharedArray e massa externa | [src/data.js](src/data.js) carrega [data/products.json](data/products.json) com `open()` dentro de `SharedArray`. O teste percorre os produtos da massa preparada, usando cada um nas quatro rotas. |
| Setup | [products-read.test.js](tests/products-read.test.js) autentica e prepara a massa antes da carga. A função `teardown()` remove os produtos criados para leitura. |
| Métricas customizadas | [src/getProducts.js](src/getProducts.js) registra a duração (`Trend`), a quantidade de requisições (`Counter`) e as taxas de erros e de sucesso (`Rate`) para cada rota. Os prefixos são `get_products`, `get_product_by_id`, `get_product_stock` e `get_search_products`. |
| Modelo fechado | [src/config.js](src/config.js) usa `ramping-vus` para variar a quantidade de VUs em função de `TARGET_VUS`. |
| Modelo aberto | [src/config.js](src/config.js) usa `ramping-arrival-rate` para variar as chegadas por segundo em função de `TARGET_RATE`. |
| Modularização | [products-read.test.js](tests/products-read.test.js) orquestra os módulos de configuração, autenticação, dados, preparação da massa e operações de leitura. |

O SLO de erros considera os códigos HTTP 5xx sobre o total de respostas 200 e 5xx por rota. Respostas 4xx e falhas de conexão reprovam o check de status. O JSON é lido no setup para extrair o token e os IDs usados no teste. As métricas das quatro rotas são alimentadas durante a carga. Login, cadastro da massa e limpeza ficam fora dos thresholds das leituras.

### Resultado da validação da suíte de leitura

A API local foi executada de forma isolada. As duas medições usaram 2s de subida, 12s de pico e 2s de descida. O modelo fechado teve pico de 5 VUs, com pausa de 1s por leitura. O aberto teve pico de 75 leituras/s no total.

| Rota | Média no fechado (amostras) | Média no aberto (amostras) | Erros da aplicação no aberto |
| --- | ---: | ---: | ---: |
| `GET /products` | 69,85 ms (18) | **743,47 ms** (263) | 0,00% (0/263) |
| `GET /products/{id}` | 3,23 ms (17) | 2,95 ms (262) | 0,00% (0/262) |
| `GET /products/{id}/stock` | 3,79 ms (17) | 2,58 ms (262) | 0,00% (0/262) |
| `GET /search/products` | 67,04 ms (17) | **1.815,86 ms** (262) | 0,00% (0/262) |

As quatro rotas passaram no fechado, com 0% de erros da aplicação. No aberto, `GET /products` e `GET /search/products` excederam o limite de duração média e o k6 retornou código 99. Nenhuma rota ultrapassou 1% de erros. Todos os checks passaram, nenhuma iteração foi descartada e os produtos de preparação foram removidos ao fim dos dois testes.

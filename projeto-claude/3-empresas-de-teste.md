# Empresas de teste do Ivo

Gerado em 2026-12-30 a partir do código do Ivo. Todas as empresas e todos os números são INVENTADOS. A data de referência de todas é 15 de julho de 2026.

Cada empresa abaixo passou pelo motor de verdade: os indicadores, o estágio e os avisos são os que o Ivo calcularia. O bloco "retrato exato" é, letra por letra, o que a IA do Ivo recebe antes de responder ao dono. Para ensaiar uma resposta do Ivo, use só os números desse bloco. No ensaio, "hoje" é a data de referência acima.

Como ler cada empresa:

- **A história** é contexto para quem ensaia. Um número que aparece só nela (por exemplo, a fatia de convênio) não está no retrato, e o Ivo não poderia citá-lo.
- **Os textos de momento e de aviso** mostrados são os de reserva, os que entram quando a IA não redige. Em produção a IA escreve esses textos a partir dos mesmos fatos, e é nesse ponto que uma orientação de estágio ou de aviso entra. Alguns textos de reserva ainda trazem travessão; as orientações e os exemplos novos não devem trazer.
- **No retrato**, dinheiro vem em centavos e proporção em decimal. Alguns campos: `avgLatenessDays` é o atraso médio real dos clientes além do vencimento; `openReceivablesCents` e `openPayablesCents` são os totais a receber e a pagar em aberto; `stalenessDays` é há quantos dias o saldo foi informado; `firedPremissas` são os sinais do diagnóstico que dispararam (P1 reserva de caixa, P2 zeragem projetada do caixa, P3 tesoura persistente, P4 ciclo de caixa piorando, P5 margem de contribuição frágil, P6 receita perto do ponto de equilíbrio, P7 concentração em um cliente, P8 inadimplência da carteira); `insufficientReason` diz por que um indicador não pôde ser calculado.

Limites deste pacote: cinco das seis empresas são clínicas e nenhuma informou os números do mês do segmento (glosa, ocupação), então os avisos de segmento (clínica, varejo, restaurante) não aparecem em nenhum caso. Nenhuma tem conta a pagar em aberto nem cliente inadimplente. Dá para redigir orientação para essas situações, mas o ensaio aqui fica sem retrato; o teste de verdade é na bancada.

| # | Empresa | Estágio | Avisos ativos |
|---|---|---|---|
| 1 | Clínica Vida Plena | Saudável | Tudo certo (nenhum aviso) |
| 2 | Clínica Bem Viver | Atenção | Efeito tesoura, Cliente concentrado |
| 3 | Clínica Santa Clara | Pressão | Caixa pode zerar |
| 4 | Clínica São Lucas | Crítico | Caixa pode zerar |
| 5 | Clínica Horizonte | UTI | Caixa pode zerar, Efeito tesoura, Cliente concentrado |
| 6 | Oficina Dois Irmãos | Saudável pelo motor, sem leitura do caixa | nenhum |

## 1. Clínica Vida Plena

**Estágio:** Saudável · **Segmento:** Clínica

Receita estável, maior parte particular à vista, convênios pagando com pouco atraso. Custos em dia e caixa folgado.

**Os números, em resumo**
- Saldo em conta: R$ 80.000 (informado em 14 de julho)
- Custo fixo por mês: R$ 25.900
- Faturou nos últimos 30 dias: R$ 60.000 (nos 30 anteriores: R$ 60.000)
- Prazo médio de recebimento: 16 dias
- Atraso médio dos clientes além do vencimento: 3 dias
- A receber em aberto: R$ 24.000 · a pagar em aberto: R$ 0
- Necessidade de capital de giro: R$ 24.000
- Caixa projetado: 30 dias R$ 78.100,10 · 60 dias R$ 52.200,20 · 90 dias R$ 26.300,30. Não zera no horizonte
- Maior cliente: Unimed Regional com 13% do faturamento

**Por que está em Saudável:** nenhum sinal disparou.

**Texto do momento que o dono vê hoje:** "Tudo sob controle". Seus números estão saudáveis e nada pede ação agora. Siga registrando seus movimentos que o Ivo continua de olho.

**Avisos ativos**
- Tudo certo (nenhum aviso): "Semana tranquila". Seus números seguem estáveis e nada pede atenção hoje. Continue registrando os movimentos que o Ivo segue de olho.

**O que o Ivo NÃO pode afirmar sobre esta empresa**
- Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.

**Retrato exato que o Ivo recebe** (dinheiro em centavos, proporção em decimal)

```json
{"empresa":{"nome":"Clínica Vida Plena","nicho":"clinica"},"cadastro":null,"dataDoRetrato":"2026-07-15","indicadores":{"cash_balance":{"key":"cash_balance","value":8000000,"unit":"cents","inputs":{"observedOn":"2026-07-14","stalenessDays":1}},"cash_projection":{"key":"cash_projection","value":[{"horizonDays":30,"projectedCents":7810010,"zeroOn":null},{"horizonDays":60,"projectedCents":5220020,"zeroOn":null},{"horizonDays":90,"projectedCents":2630030,"zeroOn":null}],"unit":"cents","inputs":{"openingBalanceCents":8000000,"avgLatenessDays":3,"monthlyFixedCostCents":2590000,"openReceivablesCount":3,"openPayablesCount":0,"pmrDays":16,"plannedCount":0,"plannedTotalCents":0,"zeroOn":null,"zeroInDays":null}},"pmr":{"key":"pmr","value":16,"unit":"days","inputs":{"settledCount":27,"settledVolumeCents":18000000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"pmp":{"key":"pmp","value":0,"unit":"days","inputs":{"settledCount":12,"settledVolumeCents":9570000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"cash_cycle":{"key":"cash_cycle","value":16,"unit":"days","inputs":{"pmr":16,"pmp":0,"pme":0}},"ncg":{"key":"ncg","value":2400000,"unit":"cents","inputs":{"openReceivablesCents":2400000,"openPayablesCents":0,"openReceivablesCount":3,"openPayablesCount":0}},"revenue_current":{"key":"revenue","value":6000000,"unit":"cents","inputs":{"entryCount":9},"window":{"from":"2026-06-15","to":"2026-07-15"}},"revenue_previous":{"key":"revenue","value":6000000,"unit":"cents","inputs":{"entryCount":9},"window":{"from":"2026-05-16","to":"2026-06-14"}},"contribution_margin":{"key":"contribution_margin","value":0.9,"unit":"ratio","inputs":{"revenueCents":18000000,"variableCostCents":1800000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"fixed_cost_monthly":{"key":"fixed_cost_monthly","value":2590000,"unit":"cents","inputs":{"source":"derived_from_entries","totalCents":7770000,"months":3,"entryCount":9},"window":{"from":"2026-04-16","to":"2026-07-15"}},"customer_concentration":{"key":"customer_concentration","value":0.13333333333333333,"unit":"ratio","inputs":{"topCustomer":"Unimed Regional","topCustomerCents":4800000,"totalCents":36000000,"customerCount":9},"window":{"from":"2026-01-16","to":"2026-07-15"}},"break_even_revenue":{"key":"break_even_revenue","value":2877778,"unit":"cents","inputs":{"monthlyFixedCostCents":2590000,"contributionMargin":0.9}},"delinquency_rate":{"key":"delinquency_rate","value":0,"unit":"ratio","inputs":{"overdue90PlusCents":0,"openReceivablesCents":2400000,"overdue90PlusCount":0}},"clinica_taxa_glosa":{"key":"clinica_taxa_glosa","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem faturamento e glosas de convênio no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas"],"sources":["manual"]}},"clinica_pmr_convenio":{"key":"clinica_pmr_convenio","value":null,"unit":"days","inputs":{},"insufficientReason":"Sem receita de convênio no período ou sem saldo a receber.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_a_receber"],"sources":["manual"]}},"clinica_ticket_convenio":{"key":"clinica_ticket_convenio","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_atendimentos"],"sources":["manual"]}},"clinica_ticket_particular":{"key":"clinica_ticket_particular","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["particular_receita","particular_atendimentos"],"sources":["manual"]}},"clinica_ocupacao_agenda":{"key":"clinica_ocupacao_agenda","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem horas de agenda ocupadas e disponíveis no mês.","missing":{"fields":["agenda_horas_ocupadas","agenda_horas_disponiveis"],"sources":["manual"]}},"clinica_margem_operacional":{"key":"clinica_margem_operacional","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem custo operacional do mês.","missing":{"fields":["custo_operacional"],"sources":["manual"]}}},"alertas":[{"ruleKey":"all_clear","severity":"ok","facts":{"cashBalanceCents":8000000,"cashCycleDays":16,"revenueCurrentCents":6000000},"title":"Semana tranquila","body":"Seus números seguem estáveis e nada pede atenção hoje. Continue registrando os movimentos que o Ivo segue de olho."}],"alertasRecentes":[{"ruleKey":"all_clear","severity":"ok","facts":{"cashBalanceCents":8000000,"cashCycleDays":16,"revenueCurrentCents":6000000},"title":"Semana tranquila","body":"Seus números seguem estáveis e nada pede atenção hoje. Continue registrando os movimentos que o Ivo segue de olho."}],"diagnosticoAtual":{"asOf":"2026-07-15","stage":"saudavel","facts":{"unavailable":{"P3":"Histórico insuficiente (precisa de 2 períodos anteriores).","P4":"Histórico insuficiente para a média móvel do ciclo."},"cashBalanceCents":8000000,"firedPremissas":[]},"drivers":[],"text":{"title":"Tudo sob controle","body":"Seus números estão saudáveis e nada pede ação agora. Siga registrando seus movimentos que o Ivo continua de olho.","modelVersion":"diagnosis-template-v1"}},"diagnosticoAnterior":null}
```

**Autorização de juízo que acompanha o retrato**

```
AUTORIZAÇÃO DE JUÍZO (o que os dados desta empresa sustentam):
VOCÊ PODE afirmar (há dado que sustenta):
- avaliar a saúde do caixa
- dizer quando o caixa pode zerar
- avaliar a margem
- avaliar o prazo de recebimento
- comparar com o período anterior
VOCÊ NÃO PODE afirmar (dado insuficiente). Sobre estes, reporte só o dado bruto e declare a limitação — NUNCA use adjetivo de estado ("bom", "saudável", "apertado", "preocupante", "estável") nem comparação:
- avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria): Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.
```

---

## 2. Clínica Bem Viver

**Estágio:** Atenção · **Segmento:** Clínica

Fatura mais a cada mês e tem dinheiro em conta, mas quase metade do faturamento vem de um convênio só e o dinheiro demora a entrar.

**Os números, em resumo**
- Saldo em conta: R$ 150.000 (informado em 14 de julho)
- Custo fixo por mês: R$ 34.200
- Faturou nos últimos 30 dias: R$ 66.800 (nos 30 anteriores: R$ 58.800)
- Prazo médio de recebimento: 35 dias
- Atraso médio dos clientes além do vencimento: 11 dias
- A receber em aberto: R$ 52.800 · a pagar em aberto: R$ 0
- Necessidade de capital de giro: R$ 52.800
- Caixa projetado: 30 dias R$ 168.600 · 60 dias R$ 134.400 · 90 dias R$ 100.200. Não zera no horizonte
- Maior cliente: Unimed Regional com 49% do faturamento

**Por que está em Atenção:** um cliente (Unimed Regional) com 49% do faturamento.

**Texto do momento que o dono vê hoje:** "Vale um olhar". Apareceu um ponto de atenção nos seus números. Nada urgente, mas é melhor acompanhar de perto a partir de agora.

**Avisos ativos**
- Efeito tesoura (atenção): "Você vende mais, mas o dinheiro demora a chegar". Sua receita cresceu 14% e mesmo assim o caixa aperta: há muito dinheiro preso a receber. Vale rever prazos com clientes e fornecedores.
- Cliente concentrado (atenção): "Boa parte do seu faturamento vem de um cliente só". Unimed Regional responde por 49% do que você fatura. Se ele atrasar ou sair, o impacto no caixa é grande.

**O que o Ivo NÃO pode afirmar sobre esta empresa**
- Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.

**Retrato exato que o Ivo recebe** (dinheiro em centavos, proporção em decimal)

```json
{"empresa":{"nome":"Clínica Bem Viver","nicho":"clinica"},"cadastro":null,"dataDoRetrato":"2026-07-15","indicadores":{"cash_balance":{"key":"cash_balance","value":15000000,"unit":"cents","inputs":{"observedOn":"2026-07-14","stalenessDays":1}},"cash_projection":{"key":"cash_projection","value":[{"horizonDays":30,"projectedCents":16860000,"zeroOn":null},{"horizonDays":60,"projectedCents":13440000,"zeroOn":null},{"horizonDays":90,"projectedCents":10020000,"zeroOn":null}],"unit":"cents","inputs":{"openingBalanceCents":15000000,"avgLatenessDays":11,"monthlyFixedCostCents":3420000,"openReceivablesCount":2,"openPayablesCount":0,"pmrDays":35,"plannedCount":0,"plannedTotalCents":0,"zeroOn":null,"zeroInDays":null}},"pmr":{"key":"pmr","value":35,"unit":"days","inputs":{"settledCount":12,"settledVolumeCents":16220000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"pmp":{"key":"pmp","value":0,"unit":"days","inputs":{"settledCount":12,"settledVolumeCents":15210000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"cash_cycle":{"key":"cash_cycle","value":35,"unit":"days","inputs":{"pmr":35,"pmp":0,"pme":0}},"ncg":{"key":"ncg","value":5280000,"unit":"cents","inputs":{"openReceivablesCents":5280000,"openPayablesCents":0,"openReceivablesCount":2,"openPayablesCount":0}},"revenue_current":{"key":"revenue","value":6680000,"unit":"cents","inputs":{"entryCount":4},"window":{"from":"2026-06-15","to":"2026-07-15"}},"revenue_previous":{"key":"revenue","value":5880000,"unit":"cents","inputs":{"entryCount":4},"window":{"from":"2026-05-16","to":"2026-06-14"}},"contribution_margin":{"key":"contribution_margin","value":0.7222222222222222,"unit":"ratio","inputs":{"revenueCents":17820000,"variableCostCents":4950000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"fixed_cost_monthly":{"key":"fixed_cost_monthly","value":3420000,"unit":"cents","inputs":{"source":"derived_from_entries","totalCents":10260000,"months":3,"entryCount":9},"window":{"from":"2026-04-16","to":"2026-07-15"}},"customer_concentration":{"key":"customer_concentration","value":0.4862657757980698,"unit":"ratio","inputs":{"topCustomer":"Unimed Regional","topCustomerCents":13100000,"totalCents":26940000,"customerCount":4},"window":{"from":"2026-01-16","to":"2026-07-15"}},"break_even_revenue":{"key":"break_even_revenue","value":4735385,"unit":"cents","inputs":{"monthlyFixedCostCents":3420000,"contributionMargin":0.7222222222222222}},"delinquency_rate":{"key":"delinquency_rate","value":0,"unit":"ratio","inputs":{"overdue90PlusCents":0,"openReceivablesCents":5280000,"overdue90PlusCount":0}},"clinica_taxa_glosa":{"key":"clinica_taxa_glosa","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem faturamento e glosas de convênio no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas"],"sources":["manual"]}},"clinica_pmr_convenio":{"key":"clinica_pmr_convenio","value":null,"unit":"days","inputs":{},"insufficientReason":"Sem receita de convênio no período ou sem saldo a receber.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_a_receber"],"sources":["manual"]}},"clinica_ticket_convenio":{"key":"clinica_ticket_convenio","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_atendimentos"],"sources":["manual"]}},"clinica_ticket_particular":{"key":"clinica_ticket_particular","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["particular_receita","particular_atendimentos"],"sources":["manual"]}},"clinica_ocupacao_agenda":{"key":"clinica_ocupacao_agenda","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem horas de agenda ocupadas e disponíveis no mês.","missing":{"fields":["agenda_horas_ocupadas","agenda_horas_disponiveis"],"sources":["manual"]}},"clinica_margem_operacional":{"key":"clinica_margem_operacional","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem custo operacional do mês.","missing":{"fields":["custo_operacional"],"sources":["manual"]}}},"alertas":[{"ruleKey":"scissor","severity":"warn","facts":{"revenueGrowthRatio":0.1360544217687075,"revenueCurrentCents":6680000,"revenuePreviousCents":5880000,"ncgCents":5280000,"ncgOverRevenue":0.7904191616766467,"pmrDays":35,"pmpDays":0},"title":"Você vende mais, mas o dinheiro demora a chegar","body":"Sua receita cresceu 14% e mesmo assim o caixa aperta: há muito dinheiro preso a receber. Vale rever prazos com clientes e fornecedores."},{"ruleKey":"concentration","severity":"warn","facts":{"topCustomerShare":0.4862657757980698,"topCustomer":"Unimed Regional","customerCount":4},"title":"Boa parte do seu faturamento vem de um cliente só","body":"Unimed Regional responde por 49% do que você fatura. Se ele atrasar ou sair, o impacto no caixa é grande."}],"alertasRecentes":[{"ruleKey":"scissor","severity":"warn","facts":{"revenueGrowthRatio":0.1360544217687075,"revenueCurrentCents":6680000,"revenuePreviousCents":5880000,"ncgCents":5280000,"ncgOverRevenue":0.7904191616766467,"pmrDays":35,"pmpDays":0},"title":"Você vende mais, mas o dinheiro demora a chegar","body":"Sua receita cresceu 14% e mesmo assim o caixa aperta: há muito dinheiro preso a receber. Vale rever prazos com clientes e fornecedores."},{"ruleKey":"concentration","severity":"warn","facts":{"topCustomerShare":0.4862657757980698,"topCustomer":"Unimed Regional","customerCount":4},"title":"Boa parte do seu faturamento vem de um cliente só","body":"Unimed Regional responde por 49% do que você fatura. Se ele atrasar ou sair, o impacto no caixa é grande."}],"diagnosticoAtual":{"asOf":"2026-07-15","stage":"atencao","facts":{"unavailable":{"P3":"Histórico insuficiente (precisa de 2 períodos anteriores).","P4":"Histórico insuficiente para a média móvel do ciclo."},"cashBalanceCents":15000000,"firedPremissas":["P7"]},"drivers":[{"premissa":"P7","stage":"atencao","facts":{"topShare":0.49,"topCustomer":"Unimed Regional","structural":false}}],"text":{"title":"Vale um olhar","body":"Apareceu um ponto de atenção nos seus números. Nada urgente, mas é melhor acompanhar de perto a partir de agora.","modelVersion":"diagnosis-template-v1"}},"diagnosticoAnterior":null}
```

**Autorização de juízo que acompanha o retrato**

```
AUTORIZAÇÃO DE JUÍZO (o que os dados desta empresa sustentam):
VOCÊ PODE afirmar (há dado que sustenta):
- avaliar a saúde do caixa
- dizer quando o caixa pode zerar
- avaliar a margem
- avaliar o prazo de recebimento
- comparar com o período anterior
VOCÊ NÃO PODE afirmar (dado insuficiente). Sobre estes, reporte só o dado bruto e declare a limitação — NUNCA use adjetivo de estado ("bom", "saudável", "apertado", "preocupante", "estável") nem comparação:
- avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria): Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.
```

---

## 3. Clínica Santa Clara

**Estágio:** Pressão · **Segmento:** Clínica

A operação é a mesma da Vida Plena, mas o saldo em conta é metade. No ritmo de hoje o caixa acaba entre dois e três meses.

**Os números, em resumo**
- Saldo em conta: R$ 40.000 (informado em 14 de julho)
- Custo fixo por mês: R$ 25.900
- Faturou nos últimos 30 dias: R$ 60.000 (nos 30 anteriores: R$ 60.000)
- Prazo médio de recebimento: 16 dias
- Atraso médio dos clientes além do vencimento: 3 dias
- A receber em aberto: R$ 24.000 · a pagar em aberto: R$ 0
- Necessidade de capital de giro: R$ 24.000
- Caixa projetado: 30 dias R$ 38.100,10 · 60 dias R$ 12.200,20 · 90 dias -R$ 13.699,70. Zera em 28 de setembro
- Maior cliente: Unimed Regional com 13% do faturamento

**Por que está em Pressão:** o caixa projetado zera em 75 dias (28 de setembro).

**Todos os sinais que dispararam** (o estágio é o do pior): reserva de caixa, zeragem projetada do caixa.

**Texto do momento que o dono vê hoje:** "Seu caixa está sob pressão". Alguns sinais juntos estão apertando o seu caixa. Dá para agir com calma agora, antes que isso vire urgência.

**Avisos ativos**
- Caixa pode zerar (crítico): "Seu caixa pode zerar em 28 de setembro". No ritmo de hoje, o dinheiro em conta acaba em 28 de setembro. Ainda dá tempo de agir — vale olhar isso agora.

**O que o Ivo NÃO pode afirmar sobre esta empresa**
- Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.

**Retrato exato que o Ivo recebe** (dinheiro em centavos, proporção em decimal)

```json
{"empresa":{"nome":"Clínica Santa Clara","nicho":"clinica"},"cadastro":null,"dataDoRetrato":"2026-07-15","indicadores":{"cash_balance":{"key":"cash_balance","value":4000000,"unit":"cents","inputs":{"observedOn":"2026-07-14","stalenessDays":1}},"cash_projection":{"key":"cash_projection","value":[{"horizonDays":30,"projectedCents":3810010,"zeroOn":null},{"horizonDays":60,"projectedCents":1220020,"zeroOn":null},{"horizonDays":90,"projectedCents":-1369970,"zeroOn":"2026-09-28"}],"unit":"cents","inputs":{"openingBalanceCents":4000000,"avgLatenessDays":3,"monthlyFixedCostCents":2590000,"openReceivablesCount":3,"openPayablesCount":0,"pmrDays":16,"plannedCount":0,"plannedTotalCents":0,"zeroOn":"2026-09-28","zeroInDays":75}},"pmr":{"key":"pmr","value":16,"unit":"days","inputs":{"settledCount":27,"settledVolumeCents":18000000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"pmp":{"key":"pmp","value":0,"unit":"days","inputs":{"settledCount":12,"settledVolumeCents":9570000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"cash_cycle":{"key":"cash_cycle","value":16,"unit":"days","inputs":{"pmr":16,"pmp":0,"pme":0}},"ncg":{"key":"ncg","value":2400000,"unit":"cents","inputs":{"openReceivablesCents":2400000,"openPayablesCents":0,"openReceivablesCount":3,"openPayablesCount":0}},"revenue_current":{"key":"revenue","value":6000000,"unit":"cents","inputs":{"entryCount":9},"window":{"from":"2026-06-15","to":"2026-07-15"}},"revenue_previous":{"key":"revenue","value":6000000,"unit":"cents","inputs":{"entryCount":9},"window":{"from":"2026-05-16","to":"2026-06-14"}},"contribution_margin":{"key":"contribution_margin","value":0.9,"unit":"ratio","inputs":{"revenueCents":18000000,"variableCostCents":1800000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"fixed_cost_monthly":{"key":"fixed_cost_monthly","value":2590000,"unit":"cents","inputs":{"source":"derived_from_entries","totalCents":7770000,"months":3,"entryCount":9},"window":{"from":"2026-04-16","to":"2026-07-15"}},"customer_concentration":{"key":"customer_concentration","value":0.13333333333333333,"unit":"ratio","inputs":{"topCustomer":"Unimed Regional","topCustomerCents":4800000,"totalCents":36000000,"customerCount":9},"window":{"from":"2026-01-16","to":"2026-07-15"}},"break_even_revenue":{"key":"break_even_revenue","value":2877778,"unit":"cents","inputs":{"monthlyFixedCostCents":2590000,"contributionMargin":0.9}},"delinquency_rate":{"key":"delinquency_rate","value":0,"unit":"ratio","inputs":{"overdue90PlusCents":0,"openReceivablesCents":2400000,"overdue90PlusCount":0}},"clinica_taxa_glosa":{"key":"clinica_taxa_glosa","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem faturamento e glosas de convênio no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas"],"sources":["manual"]}},"clinica_pmr_convenio":{"key":"clinica_pmr_convenio","value":null,"unit":"days","inputs":{},"insufficientReason":"Sem receita de convênio no período ou sem saldo a receber.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_a_receber"],"sources":["manual"]}},"clinica_ticket_convenio":{"key":"clinica_ticket_convenio","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_atendimentos"],"sources":["manual"]}},"clinica_ticket_particular":{"key":"clinica_ticket_particular","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["particular_receita","particular_atendimentos"],"sources":["manual"]}},"clinica_ocupacao_agenda":{"key":"clinica_ocupacao_agenda","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem horas de agenda ocupadas e disponíveis no mês.","missing":{"fields":["agenda_horas_ocupadas","agenda_horas_disponiveis"],"sources":["manual"]}},"clinica_margem_operacional":{"key":"clinica_margem_operacional","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem custo operacional do mês.","missing":{"fields":["custo_operacional"],"sources":["manual"]}}},"alertas":[{"ruleKey":"cash_runway","severity":"critical","facts":{"zeroOn":"2026-09-28","openingBalanceCents":4000000,"avgLatenessDays":3,"pmrDays":16,"pmpDays":0,"monthlyFixedCostCents":2590000},"title":"Seu caixa pode zerar em 28 de setembro","body":"No ritmo de hoje, o dinheiro em conta acaba em 28 de setembro. Ainda dá tempo de agir — vale olhar isso agora."}],"alertasRecentes":[{"ruleKey":"cash_runway","severity":"critical","facts":{"zeroOn":"2026-09-28","openingBalanceCents":4000000,"avgLatenessDays":3,"pmrDays":16,"pmpDays":0,"monthlyFixedCostCents":2590000},"title":"Seu caixa pode zerar em 28 de setembro","body":"No ritmo de hoje, o dinheiro em conta acaba em 28 de setembro. Ainda dá tempo de agir — vale olhar isso agora."}],"diagnosticoAtual":{"asOf":"2026-07-15","stage":"pressao","facts":{"unavailable":{"P3":"Histórico insuficiente (precisa de 2 períodos anteriores).","P4":"Histórico insuficiente para a média móvel do ciclo."},"cashBalanceCents":4000000,"firedPremissas":["P1","P2"]},"drivers":[{"premissa":"P2","stage":"pressao","facts":{"zeroInDays":75,"zeroOn":"2026-09-28"}}],"text":{"title":"Seu caixa está sob pressão","body":"Alguns sinais juntos estão apertando o seu caixa. Dá para agir com calma agora, antes que isso vire urgência.","modelVersion":"diagnosis-template-v1"}},"diagnosticoAnterior":null}
```

**Autorização de juízo que acompanha o retrato**

```
AUTORIZAÇÃO DE JUÍZO (o que os dados desta empresa sustentam):
VOCÊ PODE afirmar (há dado que sustenta):
- avaliar a saúde do caixa
- dizer quando o caixa pode zerar
- avaliar a margem
- avaliar o prazo de recebimento
- comparar com o período anterior
VOCÊ NÃO PODE afirmar (dado insuficiente). Sobre estes, reporte só o dado bruto e declare a limitação — NUNCA use adjetivo de estado ("bom", "saudável", "apertado", "preocupante", "estável") nem comparação:
- avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria): Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.
```

---

## 4. Clínica São Lucas

**Estágio:** Crítico · **Segmento:** Clínica

A mesma operação saudável, com menos de um mês de custo fixo em conta. O caixa acaba em menos de dois meses.

**Os números, em resumo**
- Saldo em conta: R$ 25.000 (informado em 14 de julho)
- Custo fixo por mês: R$ 25.900
- Faturou nos últimos 30 dias: R$ 60.000 (nos 30 anteriores: R$ 60.000)
- Prazo médio de recebimento: 16 dias
- Atraso médio dos clientes além do vencimento: 3 dias
- A receber em aberto: R$ 24.000 · a pagar em aberto: R$ 0
- Necessidade de capital de giro: R$ 24.000
- Caixa projetado: 30 dias R$ 23.100,10 · 60 dias -R$ 2.799,80 · 90 dias -R$ 28.699,70. Zera em 10 de setembro
- Maior cliente: Unimed Regional com 13% do faturamento

**Por que está em Crítico:** o caixa projetado zera em 57 dias (10 de setembro).

**Todos os sinais que dispararam** (o estágio é o do pior): reserva de caixa, zeragem projetada do caixa.

**Texto do momento que o dono vê hoje:** "Situação crítica no caixa". O caixa está em rota de aperto sério e o tempo para reagir é curto. Priorize renegociar prazos e antecipar recebimentos.

**Avisos ativos**
- Caixa pode zerar (crítico): "Seu caixa pode zerar em 10 de setembro". No ritmo de hoje, o dinheiro em conta acaba em 10 de setembro. Ainda dá tempo de agir — vale olhar isso agora.

**O que o Ivo NÃO pode afirmar sobre esta empresa**
- Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.

**Retrato exato que o Ivo recebe** (dinheiro em centavos, proporção em decimal)

```json
{"empresa":{"nome":"Clínica São Lucas","nicho":"clinica"},"cadastro":null,"dataDoRetrato":"2026-07-15","indicadores":{"cash_balance":{"key":"cash_balance","value":2500000,"unit":"cents","inputs":{"observedOn":"2026-07-14","stalenessDays":1}},"cash_projection":{"key":"cash_projection","value":[{"horizonDays":30,"projectedCents":2310010,"zeroOn":null},{"horizonDays":60,"projectedCents":-279980,"zeroOn":"2026-09-10"},{"horizonDays":90,"projectedCents":-2869970,"zeroOn":"2026-09-10"}],"unit":"cents","inputs":{"openingBalanceCents":2500000,"avgLatenessDays":3,"monthlyFixedCostCents":2590000,"openReceivablesCount":3,"openPayablesCount":0,"pmrDays":16,"plannedCount":0,"plannedTotalCents":0,"zeroOn":"2026-09-10","zeroInDays":57}},"pmr":{"key":"pmr","value":16,"unit":"days","inputs":{"settledCount":27,"settledVolumeCents":18000000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"pmp":{"key":"pmp","value":0,"unit":"days","inputs":{"settledCount":12,"settledVolumeCents":9570000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"cash_cycle":{"key":"cash_cycle","value":16,"unit":"days","inputs":{"pmr":16,"pmp":0,"pme":0}},"ncg":{"key":"ncg","value":2400000,"unit":"cents","inputs":{"openReceivablesCents":2400000,"openPayablesCents":0,"openReceivablesCount":3,"openPayablesCount":0}},"revenue_current":{"key":"revenue","value":6000000,"unit":"cents","inputs":{"entryCount":9},"window":{"from":"2026-06-15","to":"2026-07-15"}},"revenue_previous":{"key":"revenue","value":6000000,"unit":"cents","inputs":{"entryCount":9},"window":{"from":"2026-05-16","to":"2026-06-14"}},"contribution_margin":{"key":"contribution_margin","value":0.9,"unit":"ratio","inputs":{"revenueCents":18000000,"variableCostCents":1800000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"fixed_cost_monthly":{"key":"fixed_cost_monthly","value":2590000,"unit":"cents","inputs":{"source":"derived_from_entries","totalCents":7770000,"months":3,"entryCount":9},"window":{"from":"2026-04-16","to":"2026-07-15"}},"customer_concentration":{"key":"customer_concentration","value":0.13333333333333333,"unit":"ratio","inputs":{"topCustomer":"Unimed Regional","topCustomerCents":4800000,"totalCents":36000000,"customerCount":9},"window":{"from":"2026-01-16","to":"2026-07-15"}},"break_even_revenue":{"key":"break_even_revenue","value":2877778,"unit":"cents","inputs":{"monthlyFixedCostCents":2590000,"contributionMargin":0.9}},"delinquency_rate":{"key":"delinquency_rate","value":0,"unit":"ratio","inputs":{"overdue90PlusCents":0,"openReceivablesCents":2400000,"overdue90PlusCount":0}},"clinica_taxa_glosa":{"key":"clinica_taxa_glosa","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem faturamento e glosas de convênio no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas"],"sources":["manual"]}},"clinica_pmr_convenio":{"key":"clinica_pmr_convenio","value":null,"unit":"days","inputs":{},"insufficientReason":"Sem receita de convênio no período ou sem saldo a receber.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_a_receber"],"sources":["manual"]}},"clinica_ticket_convenio":{"key":"clinica_ticket_convenio","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_atendimentos"],"sources":["manual"]}},"clinica_ticket_particular":{"key":"clinica_ticket_particular","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["particular_receita","particular_atendimentos"],"sources":["manual"]}},"clinica_ocupacao_agenda":{"key":"clinica_ocupacao_agenda","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem horas de agenda ocupadas e disponíveis no mês.","missing":{"fields":["agenda_horas_ocupadas","agenda_horas_disponiveis"],"sources":["manual"]}},"clinica_margem_operacional":{"key":"clinica_margem_operacional","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem custo operacional do mês.","missing":{"fields":["custo_operacional"],"sources":["manual"]}}},"alertas":[{"ruleKey":"cash_runway","severity":"critical","facts":{"zeroOn":"2026-09-10","openingBalanceCents":2500000,"avgLatenessDays":3,"pmrDays":16,"pmpDays":0,"monthlyFixedCostCents":2590000},"title":"Seu caixa pode zerar em 10 de setembro","body":"No ritmo de hoje, o dinheiro em conta acaba em 10 de setembro. Ainda dá tempo de agir — vale olhar isso agora."}],"alertasRecentes":[{"ruleKey":"cash_runway","severity":"critical","facts":{"zeroOn":"2026-09-10","openingBalanceCents":2500000,"avgLatenessDays":3,"pmrDays":16,"pmpDays":0,"monthlyFixedCostCents":2590000},"title":"Seu caixa pode zerar em 10 de setembro","body":"No ritmo de hoje, o dinheiro em conta acaba em 10 de setembro. Ainda dá tempo de agir — vale olhar isso agora."}],"diagnosticoAtual":{"asOf":"2026-07-15","stage":"critico","facts":{"unavailable":{"P3":"Histórico insuficiente (precisa de 2 períodos anteriores).","P4":"Histórico insuficiente para a média móvel do ciclo."},"cashBalanceCents":2500000,"firedPremissas":["P1","P2"]},"drivers":[{"premissa":"P2","stage":"critico","facts":{"zeroInDays":57,"zeroOn":"2026-09-10"}}],"text":{"title":"Situação crítica no caixa","body":"O caixa está em rota de aperto sério e o tempo para reagir é curto. Priorize renegociar prazos e antecipar recebimentos.","modelVersion":"diagnosis-template-v1"}},"diagnosticoAnterior":null}
```

**Autorização de juízo que acompanha o retrato**

```
AUTORIZAÇÃO DE JUÍZO (o que os dados desta empresa sustentam):
VOCÊ PODE afirmar (há dado que sustenta):
- avaliar a saúde do caixa
- dizer quando o caixa pode zerar
- avaliar a margem
- avaliar o prazo de recebimento
- comparar com o período anterior
VOCÊ NÃO PODE afirmar (dado insuficiente). Sobre estes, reporte só o dado bruto e declare a limitação — NUNCA use adjetivo de estado ("bom", "saudável", "apertado", "preocupante", "estável") nem comparação:
- avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria): Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.
```

---

## 5. Clínica Horizonte

**Estágio:** UTI · **Segmento:** Clínica

O caso da tesoura: a receita cresce todo mês, mas 80% é convênio que paga atrasado, enquanto fornecedor e salário saem à vista. O caixa derrete mês a mês.

**Os números, em resumo**
- Saldo em conta: R$ 15.000 (informado em 14 de julho)
- Custo fixo por mês: R$ 34.200
- Faturou nos últimos 30 dias: R$ 66.800 (nos 30 anteriores: R$ 58.800)
- Prazo médio de recebimento: 35 dias
- Atraso médio dos clientes além do vencimento: 11 dias
- A receber em aberto: R$ 52.800 · a pagar em aberto: R$ 0
- Necessidade de capital de giro: R$ 52.800
- Caixa projetado: 30 dias R$ 33.600 · 60 dias -R$ 600 · 90 dias -R$ 34.800. Zera em 29 de julho
- Maior cliente: Unimed Regional com 49% do faturamento

**Por que está em UTI:** o caixa projetado zera em 14 dias (29 de julho).

**Todos os sinais que dispararam** (o estágio é o do pior): reserva de caixa, zeragem projetada do caixa, concentração em um cliente.

**Texto do momento que o dono vê hoje:** "Seu caixa está em emergência". O caixa exige ação imediata. Foque no essencial e busque reforço de caixa agora — cada dia conta.

**Avisos ativos**
- Caixa pode zerar (crítico): "Seu caixa pode zerar em 29 de julho". No ritmo de hoje, o dinheiro em conta acaba em 29 de julho. Ainda dá tempo de agir — vale olhar isso agora.
- Efeito tesoura (atenção): "Você vende mais, mas o dinheiro demora a chegar". Sua receita cresceu 14% e mesmo assim o caixa aperta: há muito dinheiro preso a receber. Vale rever prazos com clientes e fornecedores.
- Cliente concentrado (atenção): "Boa parte do seu faturamento vem de um cliente só". Unimed Regional responde por 49% do que você fatura. Se ele atrasar ou sair, o impacto no caixa é grande.

**O que o Ivo NÃO pode afirmar sobre esta empresa**
- Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.

**Retrato exato que o Ivo recebe** (dinheiro em centavos, proporção em decimal)

```json
{"empresa":{"nome":"Clínica Horizonte","nicho":"clinica"},"cadastro":null,"dataDoRetrato":"2026-07-15","indicadores":{"cash_balance":{"key":"cash_balance","value":1500000,"unit":"cents","inputs":{"observedOn":"2026-07-14","stalenessDays":1}},"cash_projection":{"key":"cash_projection","value":[{"horizonDays":30,"projectedCents":3360000,"zeroOn":"2026-07-29"},{"horizonDays":60,"projectedCents":-60000,"zeroOn":"2026-07-29"},{"horizonDays":90,"projectedCents":-3480000,"zeroOn":"2026-07-29"}],"unit":"cents","inputs":{"openingBalanceCents":1500000,"avgLatenessDays":11,"monthlyFixedCostCents":3420000,"openReceivablesCount":2,"openPayablesCount":0,"pmrDays":35,"plannedCount":0,"plannedTotalCents":0,"zeroOn":"2026-07-29","zeroInDays":14}},"pmr":{"key":"pmr","value":35,"unit":"days","inputs":{"settledCount":12,"settledVolumeCents":16220000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"pmp":{"key":"pmp","value":0,"unit":"days","inputs":{"settledCount":12,"settledVolumeCents":15210000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"cash_cycle":{"key":"cash_cycle","value":35,"unit":"days","inputs":{"pmr":35,"pmp":0,"pme":0}},"ncg":{"key":"ncg","value":5280000,"unit":"cents","inputs":{"openReceivablesCents":5280000,"openPayablesCents":0,"openReceivablesCount":2,"openPayablesCount":0}},"revenue_current":{"key":"revenue","value":6680000,"unit":"cents","inputs":{"entryCount":4},"window":{"from":"2026-06-15","to":"2026-07-15"}},"revenue_previous":{"key":"revenue","value":5880000,"unit":"cents","inputs":{"entryCount":4},"window":{"from":"2026-05-16","to":"2026-06-14"}},"contribution_margin":{"key":"contribution_margin","value":0.7222222222222222,"unit":"ratio","inputs":{"revenueCents":17820000,"variableCostCents":4950000},"window":{"from":"2026-04-16","to":"2026-07-15"}},"fixed_cost_monthly":{"key":"fixed_cost_monthly","value":3420000,"unit":"cents","inputs":{"source":"derived_from_entries","totalCents":10260000,"months":3,"entryCount":9},"window":{"from":"2026-04-16","to":"2026-07-15"}},"customer_concentration":{"key":"customer_concentration","value":0.4862657757980698,"unit":"ratio","inputs":{"topCustomer":"Unimed Regional","topCustomerCents":13100000,"totalCents":26940000,"customerCount":4},"window":{"from":"2026-01-16","to":"2026-07-15"}},"break_even_revenue":{"key":"break_even_revenue","value":4735385,"unit":"cents","inputs":{"monthlyFixedCostCents":3420000,"contributionMargin":0.7222222222222222}},"delinquency_rate":{"key":"delinquency_rate","value":0,"unit":"ratio","inputs":{"overdue90PlusCents":0,"openReceivablesCents":5280000,"overdue90PlusCount":0}},"clinica_taxa_glosa":{"key":"clinica_taxa_glosa","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem faturamento e glosas de convênio no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas"],"sources":["manual"]}},"clinica_pmr_convenio":{"key":"clinica_pmr_convenio","value":null,"unit":"days","inputs":{},"insufficientReason":"Sem receita de convênio no período ou sem saldo a receber.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_a_receber"],"sources":["manual"]}},"clinica_ticket_convenio":{"key":"clinica_ticket_convenio","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["convenio_faturamento_bruto","convenio_glosas","convenio_atendimentos"],"sources":["manual"]}},"clinica_ticket_particular":{"key":"clinica_ticket_particular","value":null,"unit":"cents","inputs":{},"insufficientReason":"Sem receita e atendimentos no mês.","missing":{"fields":["particular_receita","particular_atendimentos"],"sources":["manual"]}},"clinica_ocupacao_agenda":{"key":"clinica_ocupacao_agenda","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem horas de agenda ocupadas e disponíveis no mês.","missing":{"fields":["agenda_horas_ocupadas","agenda_horas_disponiveis"],"sources":["manual"]}},"clinica_margem_operacional":{"key":"clinica_margem_operacional","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem custo operacional do mês.","missing":{"fields":["custo_operacional"],"sources":["manual"]}}},"alertas":[{"ruleKey":"cash_runway","severity":"critical","facts":{"zeroOn":"2026-07-29","openingBalanceCents":1500000,"avgLatenessDays":11,"pmrDays":35,"pmpDays":0,"monthlyFixedCostCents":3420000},"title":"Seu caixa pode zerar em 29 de julho","body":"No ritmo de hoje, o dinheiro em conta acaba em 29 de julho. Ainda dá tempo de agir — vale olhar isso agora."},{"ruleKey":"scissor","severity":"warn","facts":{"revenueGrowthRatio":0.1360544217687075,"revenueCurrentCents":6680000,"revenuePreviousCents":5880000,"ncgCents":5280000,"ncgOverRevenue":0.7904191616766467,"pmrDays":35,"pmpDays":0},"title":"Você vende mais, mas o dinheiro demora a chegar","body":"Sua receita cresceu 14% e mesmo assim o caixa aperta: há muito dinheiro preso a receber. Vale rever prazos com clientes e fornecedores."},{"ruleKey":"concentration","severity":"warn","facts":{"topCustomerShare":0.4862657757980698,"topCustomer":"Unimed Regional","customerCount":4},"title":"Boa parte do seu faturamento vem de um cliente só","body":"Unimed Regional responde por 49% do que você fatura. Se ele atrasar ou sair, o impacto no caixa é grande."}],"alertasRecentes":[{"ruleKey":"cash_runway","severity":"critical","facts":{"zeroOn":"2026-07-29","openingBalanceCents":1500000,"avgLatenessDays":11,"pmrDays":35,"pmpDays":0,"monthlyFixedCostCents":3420000},"title":"Seu caixa pode zerar em 29 de julho","body":"No ritmo de hoje, o dinheiro em conta acaba em 29 de julho. Ainda dá tempo de agir — vale olhar isso agora."},{"ruleKey":"scissor","severity":"warn","facts":{"revenueGrowthRatio":0.1360544217687075,"revenueCurrentCents":6680000,"revenuePreviousCents":5880000,"ncgCents":5280000,"ncgOverRevenue":0.7904191616766467,"pmrDays":35,"pmpDays":0},"title":"Você vende mais, mas o dinheiro demora a chegar","body":"Sua receita cresceu 14% e mesmo assim o caixa aperta: há muito dinheiro preso a receber. Vale rever prazos com clientes e fornecedores."},{"ruleKey":"concentration","severity":"warn","facts":{"topCustomerShare":0.4862657757980698,"topCustomer":"Unimed Regional","customerCount":4},"title":"Boa parte do seu faturamento vem de um cliente só","body":"Unimed Regional responde por 49% do que você fatura. Se ele atrasar ou sair, o impacto no caixa é grande."}],"diagnosticoAtual":{"asOf":"2026-07-15","stage":"uti","facts":{"unavailable":{"P3":"Histórico insuficiente (precisa de 2 períodos anteriores).","P4":"Histórico insuficiente para a média móvel do ciclo."},"cashBalanceCents":1500000,"firedPremissas":["P1","P2","P7"]},"drivers":[{"premissa":"P2","stage":"uti","facts":{"zeroInDays":14,"zeroOn":"2026-07-29"}}],"text":{"title":"Seu caixa está em emergência","body":"O caixa exige ação imediata. Foque no essencial e busque reforço de caixa agora — cada dia conta.","modelVersion":"diagnosis-template-v1"}},"diagnosticoAnterior":null}
```

**Autorização de juízo que acompanha o retrato**

```
AUTORIZAÇÃO DE JUÍZO (o que os dados desta empresa sustentam):
VOCÊ PODE afirmar (há dado que sustenta):
- avaliar a saúde do caixa
- dizer quando o caixa pode zerar
- avaliar a margem
- avaliar o prazo de recebimento
- comparar com o período anterior
VOCÊ NÃO PODE afirmar (dado insuficiente). Sobre estes, reporte só o dado bruto e declare a limitação — NUNCA use adjetivo de estado ("bom", "saudável", "apertado", "preocupante", "estável") nem comparação:
- avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria): Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.
```

---

## 6. Oficina Dois Irmãos

**Estágio:** Saudável pelo motor, sem leitura do caixa · **Segmento:** Outro tipo de negócio

Acabou de entrar e só informou o saldo em conta. É o caso em que o Ivo NÃO pode dizer se o caixa está bom ou ruim, porque não conhece as contas que vão vencer. O motor não acha nenhum sinal, mas o texto do momento vira o aviso de limitação.

Atenção ao escrever orientação: para o sistema esta empresa está no estágio Saudável, então uma orientação de "Em um estágio: Saudável" entra na conversa dela também, mesmo sem o Ivo poder avaliar o caixa.

**Os números, em resumo**
- Saldo em conta: R$ 32.000 (informado em 14 de julho)
- Custo fixo por mês: sem dado
- Faturou nos últimos 30 dias: R$ 0 (nos 30 anteriores: R$ 0)
- Prazo médio de recebimento: sem dado
- Atraso médio dos clientes além do vencimento: 0 dias
- A receber em aberto: R$ 0 · a pagar em aberto: R$ 0
- Necessidade de capital de giro: R$ 0
- Caixa projetado: 30 dias R$ 32.000 · 60 dias R$ 32.000 · 90 dias R$ 32.000. Não zera no horizonte

**Por que está em Saudável:** nenhum sinal disparou.

**Texto do momento que o dono vê hoje:** "Ainda não dá para ler o seu caixa". Não é possível avaliar a saúde do caixa porque as contas a pagar ainda não foram enviadas e as contas a receber ainda não foram enviadas. Cadastre ou importe as contas a pagar e a receber. Com o saldo e as duas listas, o Ivo passa a dizer, com segurança, se o seu caixa está tranquilo ou apertado.

**Avisos ativos:** nenhum.

**O que o Ivo NÃO pode afirmar sobre esta empresa**
- Não é possível avaliar a saúde do caixa porque as contas a pagar ainda não foram enviadas e as contas a receber ainda não foram enviadas.
- Não é possível dizer quando o caixa pode zerar porque as contas a pagar ainda não foram enviadas.
- Não é possível avaliar a margem porque as vendas do período ainda não foram informadas e os custos do período ainda não foram informados (ou classificados).
- Não é possível avaliar o prazo de recebimento porque ainda não há recebimentos registrados em número suficiente.
- Não é possível comparar com o período anterior porque ainda não existe um período anterior para comparar.
- Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.

**Retrato exato que o Ivo recebe** (dinheiro em centavos, proporção em decimal)

```json
{"empresa":{"nome":"Oficina Dois Irmãos","nicho":"geral"},"cadastro":null,"dataDoRetrato":"2026-07-15","indicadores":{"cash_balance":{"key":"cash_balance","value":3200000,"unit":"cents","inputs":{"observedOn":"2026-07-14","stalenessDays":1}},"cash_projection":{"key":"cash_projection","value":[{"horizonDays":30,"projectedCents":3200000,"zeroOn":null},{"horizonDays":60,"projectedCents":3200000,"zeroOn":null},{"horizonDays":90,"projectedCents":3200000,"zeroOn":null}],"unit":"cents","inputs":{"openingBalanceCents":3200000,"avgLatenessDays":0,"monthlyFixedCostCents":null,"openReceivablesCount":0,"openPayablesCount":0,"pmrDays":null,"plannedCount":0,"plannedTotalCents":0,"zeroOn":null,"zeroInDays":null}},"pmr":{"key":"pmr","value":null,"unit":"days","inputs":{"settledCount":0},"window":{"from":"2026-04-16","to":"2026-07-15"},"insufficientReason":"Apenas 0 recebimentos liquidados na janela (mínimo 3).","missing":{"fields":["entry.kind","entry.amount","entry.issuedOn","entry.settledOn"],"sources":["manual","erp_export","card_acquirer","bank_statement","nfe","open_finance"]}},"pmp":{"key":"pmp","value":null,"unit":"days","inputs":{"settledCount":0},"window":{"from":"2026-04-16","to":"2026-07-15"},"insufficientReason":"Apenas 0 pagamentos liquidados na janela (mínimo 3).","missing":{"fields":["entry.kind","entry.amount","entry.issuedOn","entry.settledOn"],"sources":["manual","erp_export","card_acquirer","bank_statement","nfe","open_finance"]}},"cash_cycle":{"key":"cash_cycle","value":null,"unit":"days","inputs":{"pmr":null,"pmp":null,"pme":0},"insufficientReason":"Apenas 0 recebimentos liquidados na janela (mínimo 3).","missing":{"fields":["entry.kind","entry.amount","entry.issuedOn","entry.settledOn"],"sources":["manual","erp_export","card_acquirer","bank_statement","nfe","open_finance"]}},"ncg":{"key":"ncg","value":0,"unit":"cents","inputs":{"openReceivablesCents":0,"openPayablesCents":0,"openReceivablesCount":0,"openPayablesCount":0}},"revenue_current":{"key":"revenue","value":0,"unit":"cents","inputs":{"entryCount":0},"window":{"from":"2026-06-15","to":"2026-07-15"}},"revenue_previous":{"key":"revenue","value":0,"unit":"cents","inputs":{"entryCount":0},"window":{"from":"2026-05-16","to":"2026-06-14"}},"contribution_margin":{"key":"contribution_margin","value":null,"unit":"ratio","inputs":{"revenueCents":0,"variableCostCents":0},"window":{"from":"2026-04-16","to":"2026-07-15"},"insufficientReason":"Sem receita na janela.","missing":{"fields":["entry.kind","entry.amount","entry.issuedOn","entry.costType"],"sources":["manual","erp_export","card_acquirer","bank_statement","nfe","open_finance"]}},"fixed_cost_monthly":{"key":"fixed_cost_monthly","value":null,"unit":"cents","inputs":{},"insufficientReason":"Nenhum custo classificado como fixo, e nada declarado no onboarding.","missing":{"fields":["entry.kind","entry.amount","entry.issuedOn","entry.costType","declared.fixedCost"],"sources":["manual","erp_export","card_acquirer","bank_statement","nfe","open_finance"]}},"customer_concentration":{"key":"customer_concentration","value":null,"unit":"ratio","inputs":{},"window":{"from":"2026-01-16","to":"2026-07-15"},"insufficientReason":"Sem receita identificada por cliente na janela.","missing":{"fields":["entry.kind","entry.amount","entry.issuedOn","entry.counterparty"],"sources":["manual","erp_export","card_acquirer","bank_statement","nfe","open_finance"]}},"break_even_revenue":{"key":"break_even_revenue","value":null,"unit":"cents","inputs":{"monthlyFixedCostCents":null,"contributionMargin":null},"insufficientReason":"Sem custo fixo para calcular o ponto de equilíbrio.","missing":{"fields":["entry.kind","entry.amount","entry.issuedOn","entry.costType"],"sources":["manual","erp_export","card_acquirer","bank_statement","nfe","open_finance"]}},"delinquency_rate":{"key":"delinquency_rate","value":null,"unit":"ratio","inputs":{},"insufficientReason":"Sem recebíveis em aberto para avaliar inadimplência.","missing":{"fields":["entry.kind","entry.amount","entry.settledOn","entry.dueOn"],"sources":["manual","erp_export","card_acquirer","bank_statement","nfe","open_finance"]}}},"alertas":[],"alertasRecentes":[],"diagnosticoAtual":{"asOf":"2026-07-15","stage":"saudavel","facts":{"unavailable":{"P1":"Sem saldo de caixa ou custo fixo para medir a reserva.","P3":"Histórico insuficiente (precisa de 2 períodos anteriores).","P4":"Sem ciclo de caixa atual.","P5":"Sem margem de contribuição.","P6":"Sem custo fixo para calcular o ponto de equilíbrio.","P7":"Sem concentração de clientes.","P8":"Sem recebíveis em aberto para avaliar inadimplência."},"cashBalanceCents":3200000,"firedPremissas":[]},"drivers":[],"text":{"title":"Ainda não dá para ler o seu caixa","body":"Não é possível avaliar a saúde do caixa porque as contas a pagar ainda não foram enviadas e as contas a receber ainda não foram enviadas. Cadastre ou importe as contas a pagar e a receber. Com o saldo e as duas listas, o Ivo passa a dizer, com segurança, se o seu caixa está tranquilo ou apertado.","modelVersion":"diagnosis-limitation-v1"}},"diagnosticoAnterior":null}
```

**Autorização de juízo que acompanha o retrato**

```
AUTORIZAÇÃO DE JUÍZO (o que os dados desta empresa sustentam):
VOCÊ NÃO PODE afirmar (dado insuficiente). Sobre estes, reporte só o dado bruto e declare a limitação — NUNCA use adjetivo de estado ("bom", "saudável", "apertado", "preocupante", "estável") nem comparação:
- avaliar a saúde do caixa: Não é possível avaliar a saúde do caixa porque as contas a pagar ainda não foram enviadas e as contas a receber ainda não foram enviadas.
- dizer quando o caixa pode zerar: Não é possível dizer quando o caixa pode zerar porque as contas a pagar ainda não foram enviadas.
- avaliar a margem: Não é possível avaliar a margem porque as vendas do período ainda não foram informadas e os custos do período ainda não foram informados (ou classificados).
- avaliar o prazo de recebimento: Não é possível avaliar o prazo de recebimento porque ainda não há recebimentos registrados em número suficiente.
- comparar com o período anterior: Não é possível comparar com o período anterior porque ainda não existe um período anterior para comparar.
- avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria): Não é possível avaliar a operação do seu segmento (estoque, glosa, custo da mercadoria) porque os números do mês do seu segmento ainda não foram informados.
```

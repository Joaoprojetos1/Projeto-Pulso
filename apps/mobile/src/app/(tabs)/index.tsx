/**
 * Início: o recado do Ivo para o dono.
 * O app não calcula NADA: busca o JSON do servidor e desenha.
 */

import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConectarWhatsApp } from '@/components/conectar-whatsapp';
import { CountUpMoney } from '@/components/count-up-money';
import { LinhaTempoCaixa } from '@/components/linha-tempo-caixa';
import { Visto, Volta } from '@/components/marcas';
import { Rosto } from '@/components/rosto';
import { WeeklyCard } from '@/components/weekly-card';
import { numeroDoAlerta } from '@/lib/acoes';
import type { AlertJson, CashProjectionPoint } from '@/lib/api';
import { brl, brlInteiro, dataBR, dias, pct } from '@/lib/format';
import { toqueLeve } from '@/lib/haptic';
import { ESPACO_MENU } from '@/components/menu-flutuante';
import { usePulso } from '@/lib/pulso-context';
import { colors, fonts, severityColor, space, type Severity } from '@/theme';

interface Tend {
  seta: string;
  pct: number;
  bom: boolean;
}

const STAGE_LABEL: Record<string, string> = {
  saudavel: 'Saudável',
  atencao: 'Atenção',
  pressao: 'Pressão',
  critico: 'Crítico',
  uti: 'UTI',
};
const STAGE_SEV: Record<string, Severity> = {
  saudavel: 'ok',
  atencao: 'warn',
  pressao: 'warn',
  critico: 'critical',
  uti: 'critical',
};

const CHAMADA: Record<Severity, string> = { ok: 'Boa notícia', warn: 'Olha isto', critical: 'Precisa de você agora' };

/** Tendência atual × anterior. `menorEhMelhor` inverte o julgamento (ex.: ciclo). */
function tendencia(
  atual: number | null | undefined,
  anterior: number | null | undefined,
  menorEhMelhor: boolean,
): Tend | null {
  if (atual == null || anterior == null || anterior === 0) return null;
  const dif = atual - anterior;
  if (dif === 0) return { seta: '→', pct: 0, bom: true };
  const variacao = Math.round((Math.abs(dif) / Math.abs(anterior)) * 100);
  const subiu = dif > 0;
  return { seta: subiu ? '↑' : '↓', pct: variacao, bom: menorEhMelhor ? !subiu : subiu };
}

/** Formata o valor de um indicador de segmento conforme a unidade que vem pronta. */
function valorSegmento(value: number | null, unit: string | null): string {
  if (value == null) return '-';
  switch (unit) {
    case 'ratio':
      return pct(value);
    case 'cents':
      return brl(value);
    case 'days':
      return dias(value);
    case 'times':
      return `${(Math.round(value * 10) / 10).toString().replace('.', ',')}x`;
    case 'count':
      return String(Math.round(value));
    default:
      return String(value);
  }
}

/** Estado de expansão do card "Primeiros passos": persiste na sessão (não no disco). */
let primeirosPassosAbertoSessao = false;

export default function Dashboard() {
  const { dashboard, fonte, carregando, carregar, mostrandoCache, logado, erro } = usePulso();
  // qual linha está aberta mostrando "de onde vem esse número" (null = nenhuma)
  const [aberta, setAberta] = useState<string | null>(null);

  if (!dashboard) {
    // enquanto busca sem dados ainda, mostra o "esqueleto" (não uma tela vazia)
    if (carregando) return <SkeletonDashboard />;
    // saindo da conta: não pisca a tela de configuração; o AuthGate já redireciona
    if (!logado && fonte !== 'demo') return <SafeAreaView style={styles.safe} edges={['top']} />;
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.vazio}>
          <Rosto size={112} humor={erro ? 'atento' : 'calmo'} />
          {erro ? (
            <>
              <Text style={styles.recado}>Não consegui carregar seus números</Text>
              <Text style={styles.corpo}>Verifique sua conexão e tente de novo.</Text>
              <Pressable
                style={({ pressed }) => [styles.tentar, pressed && styles.pressionado]}
                onPress={carregar}
              >
                <Text style={styles.tentarTexto}>Tentar de novo</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.recado}>Prazer, eu sou o Ivo.</Text>
              <Text style={styles.corpo}>
                Me mostre os números do seu negócio e eu começo a cuidar do caixa com você.
              </Text>
              <PrimeirosPassos passos={montarPassos(null)} />
              <ConectarWhatsApp />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  const ind = dashboard.snapshot.indicators;
  const projecao = (ind.cash_projection?.value ?? null) as CashProjectionPoint[] | null;
  const p30 = projecao?.find((p) => p.horizonDays === 30) ?? null;
  const saldoHoje = (ind.cash_balance?.value ?? null) as number | null;
  const zeroOn = projecao?.find((p) => p.zeroOn)?.zeroOn ?? null;

  // data-base do saldo: quando foi observado e há quantos dias. Vem PRONTO do core.
  const saldoInputs = (ind.cash_balance?.inputs ?? {}) as Record<string, unknown>;
  const saldoObservadoEm = typeof saldoInputs.observedOn === 'string' ? saldoInputs.observedOn : null;
  // idade dos números contra HOJE, contada pelo servidor. Vencido = não descreve mais o negócio
  const idade = dashboard.snapshot.freshness ?? null;
  const vencido = idade?.level === 'vencido';

  // quantas contas previstas o servidor considerou, e os dias de fôlego: prontos do core
  const projInputs = (ind.cash_projection?.inputs ?? {}) as Record<string, number | string | null>;
  const plannedCount = typeof projInputs.plannedCount === 'number' ? projInputs.plannedCount : 0;
  const plannedTotal = typeof projInputs.plannedTotalCents === 'number' ? projInputs.plannedTotalCents : 0;
  const zeroInDays = idade ? idade.zeroInDays : typeof projInputs.zeroInDays === 'number' ? projInputs.zeroInDays : null;

  // primeiros passos: só para conta de verdade e enquanto faltar algo
  const passos = montarPassos(ind);
  const mostrarPassos = fonte === 'servidor' && passos.some((p) => !p.feito);

  const ciclo = (ind.cash_cycle?.value ?? null) as number | null;
  const margem = (ind.contribution_margin?.value ?? null) as number | null;
  const receita = (ind.revenue_current?.value ?? null) as number | null;
  const receitaAnterior = (ind.revenue_previous?.value ?? null) as number | null;
  const temDetalhe = dashboard.projectionBreakdown != null || (projecao?.length ?? 0) > 0;
  const saudavel = !zeroOn;

  // tendência (atual × anterior): vem pronta do servidor; o app só desenha a seta
  const comp = dashboard.comparativos;

  // as linhas do caderno: o VALOR vem pronto do servidor; a explicação só encaixa o número
  const linhas: Array<{
    id: string;
    rotulo: string;
    valor: string | null;
    tend?: Tend | null;
    explica: string;
  }> = [
    {
      id: 'saldo',
      rotulo: idade && idade.level !== 'recente' ? `Tinha em ${dataBR(idade.dataOn)}` : 'Tem hoje',
      valor: saldoHoje !== null ? brl(saldoHoje) : null,
      explica:
        saldoHoje === null
          ? 'Ainda sem saldo informado. A projeção fica mais firme quando o extrato entrar.'
          : saldoObservadoEm
            ? `É o saldo informado em ${dataBR(saldoObservadoEm)}. A estimativa de 30 dias parte dele.`
            : 'É o saldo que você informou. A estimativa de 30 dias parte dele.',
    },
    {
      id: 'receita',
      rotulo: 'Faturou no mês',
      valor: receita !== null ? brl(receita) : null,
      tend: tendencia(comp?.revenue_current.atual, comp?.revenue_current.anterior, false),
      explica:
        receita === null
          ? 'Quanto seu negócio faturou no mês.'
          : receitaAnterior !== null
            ? `Foi quanto seu negócio faturou no mês. No mês passado foram ${brl(receitaAnterior)}.`
            : 'Foi quanto seu negócio faturou no mês.',
    },
    {
      id: 'margem',
      rotulo: 'Sobra de cada R$ 100',
      valor: margem !== null ? `R$ ${Math.round(margem * 100)}` : null,
      tend: tendencia(comp?.contribution_margin.atual, comp?.contribution_margin.anterior, false),
      explica:
        margem !== null
          ? `Sua margem é de ${pct(margem)}: o que fica depois dos custos que variam com a venda. É o que ajuda a pagar as contas fixas.`
          : 'A margem mostra quanto sobra de cada venda depois dos custos variáveis.',
    },
    {
      id: 'ciclo',
      rotulo: 'Dinheiro preso',
      valor: ciclo !== null ? dias(ciclo) : null,
      tend: tendencia(comp?.cash_cycle.atual, comp?.cash_cycle.anterior, true),
      explica:
        ciclo !== null
          ? `Você leva em média ${dias(ciclo)} entre atender e o dinheiro cair na conta. Quanto menor, mais folga no caixa.`
          : 'Assim que houver movimento, mostro aqui quantos dias o dinheiro fica preso entre atender e receber.',
    },
  ];

  // diagnóstico do momento (o servidor manda pronto; o app só desenha)
  const diag = dashboard.diagnosis ?? null;
  const sev = diag ? (STAGE_SEV[diag.stage] ?? 'ok') : 'ok';
  const direcao = diag?.transitions.direction ?? null;
  const recado = diag?.text?.title ?? (saudavel ? 'Seu caixa está sem risco à vista' : 'Seu caixa precisa de atenção');
  const heroi = p30 ? brlInteiro(p30.projectedCents) : '-';

  const alertas = (
    <View style={styles.alertas}>
      {dashboard.alerts.map((a, i) => (
        <Aviso
          key={`${a.ruleKey}-${i}`}
          alerta={a}
          novo={fonte !== 'demo' && !a.openedAt}
          onPress={() => {
            toqueLeve();
            router.push(`/alerta/${i}`);
          }}
        />
      ))}
    </View>
  );
  // risco de verdade vem antes dos números do mês; o resto vem depois
  const urgente = !vencido && dashboard.alerts.some((a) => a.severity === 'critical');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={carregando} onRefresh={carregar} tintColor={colors.texto} />}
      >
        <View style={styles.topo}>
          <View style={styles.avatar}>
            <Rosto size={29} humor={vencido || dashboard.alerts.length > 0 ? 'atento' : 'calmo'} />
          </View>
          <Text style={styles.empresa} numberOfLines={1}>
            {dashboard.company.name}
          </Text>
          <Text style={styles.data}>{dataBR(dashboard.snapshot.asOf)}</Text>
        </View>

        {fonte === 'demo' && <Text style={styles.nota}>Demonstração, com dados fictícios.</Text>}
        {mostrandoCache && (
          <Text style={styles.nota}>
            Sem conexão. Este é o último dado, de {dataBR(dashboard.snapshot.asOf)}.
          </Text>
        )}

        {mostrarPassos && <PrimeirosPassos passos={passos} />}

        {/* ===== o recado e o número ===== */}
        {vencido ? (
          <>
            <Text style={styles.recado} accessibilityRole="header">
              Faz tempo que não vejo seus números.
            </Text>
            <Text style={[styles.corpo, { marginTop: 10 }]}>
              Os últimos são de {dataBR(idade.dataOn)}, há {dias(idade.ageDays)}. Envie um extrato novo e eu
              refaço a conta do seu caixa.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.tentar, pressed && styles.pressionado]}
              onPress={() => router.push('/enviar' as Href)}
            >
              <Text style={styles.tentarTexto}>Enviar extrato</Text>
            </Pressable>
          </>
        ) : (
          <>
            {diag && (sev !== 'ok' || direcao === 'melhorou' || direcao === 'piorou') && (
              <Text style={styles.momento}>
                <Text style={{ color: severityColor[sev], fontFamily: fonts.corpoForte }}>
                  {STAGE_LABEL[diag.stage] ?? diag.stage}
                </Text>
                {direcao === 'melhorou' ? ', melhor que na última vez' : direcao === 'piorou' ? ', pior que na última vez' : ''}
              </Text>
            )}
            <Text style={styles.recado} accessibilityRole="header">
              {recado.replace(/\.$/, '')}.
            </Text>

            {p30 ? (
              <CountUpMoney
                cents={p30.projectedCents}
                style={[styles.heroi, heroi.length > 12 && styles.heroiLongo]}
                inteiro
              />
            ) : (
              <Text style={styles.heroi}>-</Text>
            )}
            <Text style={styles.apoio}>estimativa para daqui a 30 dias</Text>

            <LinhaTempoCaixa
              zeroInDays={zeroInDays}
              zeroOn={zeroOn}
              saudavel={saudavel}
              cor={severityColor[sev]}
            />
          </>
        )}

        {idade?.level === 'antigo' && (
          <Text style={styles.saldoVelho}>
            Esse saldo é de {idade.ageDays} dias atrás. Envie um extrato novo para a projeção acompanhar.
          </Text>
        )}

        {urgente && alertas}

        {/* ===== os números do mês, conferidos ===== */}
        <View style={styles.linhas}>
          {linhas.map((l) => (
            <Pressable
              key={l.id}
              onPress={() => setAberta((atual) => (atual === l.id ? null : l.id))}
              accessibilityRole="button"
              accessibilityState={{ expanded: aberta === l.id }}
              accessibilityHint="Mostra de onde vem esse número"
              style={({ pressed }) => [styles.linha, pressed && styles.pressionado]}
            >
              <View style={styles.linhaTopo}>
                <View style={styles.linhaMarca}>{l.valor !== null && <Visto />}</View>
                <Text style={styles.linhaRotulo}>{l.rotulo}</Text>
                <Text style={[styles.linhaValor, l.valor === null && styles.linhaVazia]}>{l.valor ?? '-'}</Text>
              </View>
              {aberta === l.id && (
                <Animated.View entering={FadeIn.duration(180)} style={styles.linhaExplica}>
                  <Text style={styles.linhaExplicaTexto}>{l.explica}</Text>
                  {l.tend && (
                    <Text style={[styles.linhaTend, { color: l.tend.bom ? colors.vivo : colors.alerta }]}>
                      {l.tend.pct === 0 ? 'Igual ao mês passado' : `${l.tend.seta} ${l.tend.pct}% em relação ao mês passado`}
                    </Text>
                  )}
                </Animated.View>
              )}
            </Pressable>
          ))}
        </View>
        {plannedCount > 0 && !vencido && (
          <Text style={styles.nota}>
            A estimativa considera {plannedCount}{' '}
            {plannedCount === 1 ? 'conta prevista sua' : 'contas previstas suas'}, {brl(plannedTotal)} no total.
          </Text>
        )}

        {!urgente && !vencido && dashboard.alerts.length > 0 && alertas}

        <Pressable
          onPress={() => router.push('/(tabs)/chat')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.fala, pressed && styles.pressionado]}
        >
          <Text style={styles.falaTexto}>Pergunte ao Ivo</Text>
          <Text style={styles.seta}>›</Text>
        </Pressable>
        <ConectarWhatsApp />

        {/* ===== os indicadores do ramo ===== */}
        {(dashboard.segmentIndicators?.length ?? 0) > 0 && (
          <View style={styles.segmento}>
            <Text style={styles.secao}>{dashboard.segment ? dashboard.segment.label : 'Seu segmento'}</Text>
            {dashboard.segmentIndicators!.every((s) => !s.available && !s.declaredUnavailable) ? (
              <Atalho
                texto="Informar os números do seu segmento"
                onPress={() => router.push('/numeros-do-mes' as Href)}
              />
            ) : (
              dashboard.segmentIndicators!.map((s) => (
                <View key={s.key} style={styles.linha}>
                  <View style={styles.linhaTopo}>
                    <Text style={styles.linhaRotulo}>{s.label}</Text>
                    <Text style={[styles.linhaValor, !s.available && styles.linhaVazia]}>
                      {valorSegmento(s.value, s.unit)}
                    </Text>
                  </View>
                  {/* quando o dono declarou não ter o dado, a linha diz o MOTIVO */}
                  <Text style={styles.segHint}>{s.declaredUnavailable && s.reason ? s.reason : s.hint}</Text>
                  {/* comparativo de mercado: só quando há referência validada */}
                  {s.available && s.market ? (
                    <Text style={[styles.segHint, { color: s.market.favorable ? colors.vivo : colors.alerta }]}>
                      Mercado: cerca de {valorSegmento(s.market.typicalValue, s.unit)}. Você está{' '}
                      {s.market.position === 'na_media' ? 'na média' : s.market.position}.
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </View>
        )}

        {dashboard.weeklySummary && !vencido && <WeeklyCard summary={dashboard.weeklySummary} />}

        <View style={styles.atalhos}>
          {temDetalhe && !vencido && (
            <Atalho texto="De onde vem a estimativa" onPress={() => router.push('/projecao' as Href)} />
          )}
          {fonte !== 'demo' && (
            <>
              <Atalho texto="Testar uma decisão" onPress={() => router.push('/simular' as Href)} />
              <Atalho texto="Avisos anteriores" onPress={() => router.push('/historico' as Href)} />
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Aviso({ alerta, novo, onPress }: { alerta: AlertJson; novo: boolean; onPress: () => void }) {
  const cor = severityColor[alerta.severity as Severity];
  const numero = numeroDoAlerta(alerta);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.aviso, pressed && styles.pressionado]}>
      <Text style={[styles.avisoChamada, { color: cor }]}>
        {CHAMADA[alerta.severity as Severity]}
        {novo ? ', aviso novo' : ''}
      </Text>
      <View style={styles.avisoLinha}>
        <Text style={styles.avisoTitulo}>{alerta.textTitle ?? alerta.ruleKey}</Text>
        {numero && (
          <View style={styles.avisoNumero}>
            <Volta cor={cor}>
              <Text style={styles.avisoValor}>{numero.agora}</Text>
            </Volta>
          </View>
        )}
      </View>
      <Text style={styles.avisoVer}>
        Ver o que fazer <Text style={styles.seta}>›</Text>
      </Text>
    </Pressable>
  );
}

function Atalho({ texto, onPress }: { texto: string; onPress: () => void }): ReactNode {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.atalho, pressed && styles.pressionado]}>
      <Text style={styles.atalhoTexto}>{texto}</Text>
      <Text style={styles.seta}>›</Text>
    </Pressable>
  );
}

interface Passo {
  chave: string;
  label: string;
  feito: boolean;
  rota: Href;
}

/** O que falta o dono fazer para o motor girar. Vazio quando tudo pronto. */
function montarPassos(ind: Record<string, { value?: unknown } | undefined> | null): Passo[] {
  const caixaInformado = (ind?.cash_balance?.value ?? null) !== null;
  return [
    {
      chave: 'caixa',
      label: 'Alimente o Ivo com seus dados (extrato, maquininha, DRE ou à mão)',
      feito: caixaInformado,
      rota: '/alimentar' as Href,
    },
  ];
}

/**
 * Primeiros passos, RECOLHÍVEL. Nasce fechado para o número do caixa dominar a
 * tela; expande no toque e o estado persiste na sessão. Com um passo só, já
 * mostra o passo direto.
 */
function PrimeirosPassos({ passos }: { passos: Passo[] }) {
  const [aberto, setAberto] = useState(primeirosPassosAbertoSessao || passos.length === 1);
  const feitos = passos.filter((p) => p.feito).length;

  function alternar() {
    const novo = !aberto;
    setAberto(novo);
    primeirosPassosAbertoSessao = novo; // persiste enquanto o app estiver aberto
  }

  return (
    <View style={styles.passos}>
      <Pressable onPress={alternar} style={({ pressed }) => [styles.passosCab, pressed && styles.pressionado]}>
        <Text style={styles.passosTitulo}>Primeiro passo</Text>
        <Text style={styles.nota}>
          {feitos} de {passos.length}
        </Text>
      </Pressable>
      {aberto &&
        passos.map((p) => (
          <Pressable
            key={p.chave}
            disabled={p.feito}
            onPress={() => router.push(p.rota)}
            style={({ pressed }) => [styles.passoItem, pressed && !p.feito && styles.pressionado]}
          >
            <View style={[styles.caixinha, p.feito && styles.caixinhaFeita]}>{p.feito && <Visto />}</View>
            <Text style={[styles.passoLabel, p.feito && styles.passoLabelFeito]}>{p.label}</Text>
            {!p.feito && <Text style={styles.seta}>›</Text>}
          </Pressable>
        ))}
    </View>
  );
}

/** Formas com brilho passando, enquanto os dados não chegam. */
function SkeletonDashboard() {
  const brilho = useSharedValue(0.4);
  useEffect(() => {
    brilho.value = withRepeat(withTiming(1, { duration: 850, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [brilho]);
  const estilo = useAnimatedStyle(() => ({ opacity: brilho.value }));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.scroll}>
        <View style={styles.topo}>
          <View style={styles.avatar}>
            <Rosto size={29} pensando />
          </View>
          <Text style={styles.data}>Conferindo seus números…</Text>
        </View>
        <Animated.View style={[styles.sk, { width: '78%', height: 30, marginTop: 18 }, estilo]} />
        <Animated.View style={[styles.sk, { width: '62%', height: 48, marginTop: 20 }, estilo]} />
        {[0, 1, 2, 3].map((i) => (
          <Animated.View key={i} style={[styles.sk, { height: 24, marginTop: 26 }, estilo]} />
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.fundo },
  scroll: { paddingHorizontal: 22, paddingBottom: ESPACO_MENU, width: '100%', maxWidth: 620, alignSelf: 'center' },
  pressionado: { opacity: 0.75 },
  corpo: { fontFamily: fonts.corpo, fontSize: 16, lineHeight: 24, color: colors.apoio },
  apoio: { fontFamily: fonts.corpo, fontSize: 15, lineHeight: 22, color: colors.apoio },
  nota: { fontFamily: fonts.corpo, fontSize: 14, lineHeight: 20, color: colors.apoio },
  seta: { fontFamily: fonts.corpoMedio, fontSize: 18, color: colors.apoio },

  topo: { flexDirection: 'row', alignItems: 'center', gap: 11, height: 60 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.superficieAlta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empresa: { flex: 1, fontFamily: fonts.corpoForte, fontSize: 15, color: colors.texto },
  data: { fontFamily: fonts.corpoMedio, fontSize: 14, color: colors.apoio },

  momento: { fontFamily: fonts.corpo, fontSize: 15, lineHeight: 22, color: colors.apoio, marginTop: 14 },
  recado: { fontFamily: fonts.display, fontSize: 30, lineHeight: 37, letterSpacing: -0.4, color: colors.texto, marginTop: 6 },
  heroi: {
    fontFamily: fonts.displayBlack,
    fontSize: 50,
    lineHeight: 60,
    letterSpacing: -1.4,
    color: colors.texto,
    marginTop: 16,
    fontVariant: ['lining-nums', 'tabular-nums'],
  },
  heroiLongo: { fontSize: 38, lineHeight: 48, letterSpacing: -0.9 },
  saldoVelho: { fontFamily: fonts.corpo, fontSize: 14, lineHeight: 20, color: colors.alerta, marginTop: space.item },

  linhas: { marginTop: space.group },
  linha: { borderBottomWidth: 1, borderBottomColor: colors.linha, paddingVertical: 11 },
  linhaTopo: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 26 },
  linhaMarca: { width: 17 },
  linhaRotulo: { flex: 1, fontFamily: fonts.corpo, fontSize: 16, lineHeight: 23, color: colors.texto },
  linhaValor: { fontFamily: fonts.display, fontSize: 18, lineHeight: 26, color: colors.texto, fontVariant: ['lining-nums', 'tabular-nums'] },
  linhaVazia: { color: colors.apoio },
  linhaExplica: { paddingLeft: 29, paddingTop: 4, gap: 4 },
  linhaExplicaTexto: { fontFamily: fonts.corpo, fontSize: 14.5, lineHeight: 21, color: colors.apoio },
  linhaTend: { fontFamily: fonts.corpoMedio, fontSize: 14, lineHeight: 20 },

  alertas: { gap: space.item, marginTop: 20 },
  aviso: { backgroundColor: colors.superficie, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 16, gap: 6 },
  avisoChamada: { fontFamily: fonts.corpoForte, fontSize: 14, lineHeight: 20 },
  avisoLinha: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  avisoTitulo: { flex: 1, fontFamily: fonts.corpoForte, fontSize: 17, lineHeight: 23, color: colors.texto },
  avisoNumero: { marginRight: 14 },
  avisoValor: { fontFamily: fonts.display, fontSize: 22, lineHeight: 30, color: colors.texto, fontVariant: ['lining-nums', 'tabular-nums'] },
  avisoVer: { fontFamily: fonts.corpoForte, fontSize: 15.5, lineHeight: 24, color: colors.texto, marginTop: 6 },

  segmento: { marginTop: space.section },
  secao: { fontFamily: fonts.display, fontSize: 20, lineHeight: 27, color: colors.texto },
  segHint: { fontFamily: fonts.corpo, fontSize: 14, lineHeight: 20, color: colors.apoio },

  atalhos: { marginTop: space.section },
  atalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    borderBottomWidth: 1,
    borderBottomColor: colors.linha,
  },
  atalhoTexto: { fontFamily: fonts.corpoMedio, fontSize: 16, color: colors.texto },

  fala: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.superficieAlta,
    paddingHorizontal: 20,
    marginTop: 20,
  },
  falaTexto: { fontFamily: fonts.corpo, fontSize: 16, color: colors.apoio },

  // ---- primeiros passos ----
  passos: { alignSelf: 'stretch', backgroundColor: colors.superficie, borderRadius: 18, padding: 18, gap: 10, marginTop: space.item },
  passosCab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  passosTitulo: { fontFamily: fonts.corpoForte, fontSize: 17, color: colors.texto },
  passoItem: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44 },
  caixinha: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.8, borderColor: colors.apoio, alignItems: 'center', justifyContent: 'center' },
  caixinhaFeita: { borderColor: colors.vivo },
  passoLabel: { flex: 1, fontFamily: fonts.corpo, fontSize: 16, lineHeight: 22, color: colors.texto },
  passoLabelFeito: { color: colors.apoio },

  vazio: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingTop: 40, paddingBottom: ESPACO_MENU, gap: 10, width: '100%', maxWidth: 520, alignSelf: 'center' },
  tentar: { backgroundColor: colors.acao, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: space.group },
  tentarTexto: { fontFamily: fonts.displayMedio, fontSize: 16, color: colors.sobreAcao },

  sk: { backgroundColor: colors.superficieAlta, borderRadius: 8 },
});
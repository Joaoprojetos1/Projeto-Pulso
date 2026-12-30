/**
 * O aviso aberto. A alma do produto está aqui: TODO aviso mostra "de onde vem
 * esse número" (os facts abertos, como vieram do servidor) e o que fazer.
 */

import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Riscado, Visto, Volta } from '@/components/marcas';
import { acoesParaAlerta, numeroDoAlerta } from '@/lib/acoes';
import { markAlertActed, markAlertOpened } from '@/lib/api';
import { rotuloFact, valorFact } from '@/lib/format';
import { toqueSucesso } from '@/lib/haptic';
import { usePulso } from '@/lib/pulso-context';
import { colors, fonts, severityColor, space, type Severity } from '@/theme';

const CHAMADA: Record<Severity, string> = { ok: 'Boa notícia', warn: 'Olha isto', critical: 'Precisa de você agora' };

export default function DetalheAlerta() {
  const { index } = useLocalSearchParams<{ index: string }>();
  const { dashboard, token, fonte } = usePulso();
  const [feitos, setFeitos] = useState<number[]>([]);

  const alerta = dashboard?.alerts[Number(index)] ?? null;
  const alertaId = alerta?.id ?? null;
  const demo = fonte === 'demo';
  const chave = !demo && alertaId ? `ivo.passos.${alertaId}` : null;

  // abrir o aviso pelo painel marca VISTO (métrica do piloto). Demo não envia.
  useEffect(() => {
    if (!demo && token && alertaId) void markAlertOpened(token, alertaId);
  }, [demo, token, alertaId]);

  // as caixinhas marcadas ficam no aparelho, por aviso
  useEffect(() => {
    if (!chave) return;
    let ativo = true;
    AsyncStorage.getItem(chave)
      .then((v) => {
        if (ativo && v) setFeitos(JSON.parse(v) as number[]);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [chave]);

  if (!alerta) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.vazio}>Aviso não encontrado.</Text>
      </SafeAreaView>
    );
  }

  const cor = severityColor[alerta.severity as Severity];
  const numero = numeroDoAlerta(alerta);

  /** Marca ou desmarca o passo. O primeiro marcado avisa o servidor que o dono agiu. */
  function marcar(i: number) {
    const marcou = !feitos.includes(i);
    const novo = marcou ? [...feitos, i] : feitos.filter((x) => x !== i);
    setFeitos(novo);
    if (chave) void AsyncStorage.setItem(chave, JSON.stringify(novo)).catch(() => {});
    if (!marcou) return;
    toqueSucesso();
    if (!demo && token && alertaId && !alerta?.actedAt && feitos.length === 0) void markAlertActed(token, alertaId);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable style={styles.fechar} onPress={() => router.back()} hitSlop={12} accessibilityLabel="Fechar aviso">
          <Ionicons name="close" size={24} color={colors.apoio} />
        </Pressable>

        <Text style={[styles.chamada, { color: cor }]}>{CHAMADA[alerta.severity as Severity]}</Text>
        <Text style={styles.titulo} accessibilityRole="header">{alerta.textTitle ?? alerta.ruleKey}</Text>

        {numero && (
          <View style={styles.numeros}>
            {numero.antes && (
              <View accessibilityLabel={`Antes: ${numero.antes}`}>
                <Riscado>
                  <Text style={styles.antes}>{numero.antes}</Text>
                </Riscado>
              </View>
            )}
            <View style={styles.agoraCaixa}>
              <Volta cor={cor}>
                <Text style={[styles.agora, numero.agora.length > 9 && styles.agoraLongo]}>{numero.agora}</Text>
              </Volta>
            </View>
          </View>
        )}

        {alerta.textBody ? <Text style={styles.corpo}>{alerta.textBody}</Text> : null}

        <Text style={styles.secao}>O que fazer</Text>
        {acoesParaAlerta(alerta).map((passo, i) => {
          const feito = feitos.includes(i);
          return (
            <Pressable
              key={i}
              onPress={() => marcar(i)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: feito }}
              style={({ pressed }) => [styles.passo, pressed && styles.pressionado]}
            >
              <View style={[styles.caixinha, feito && styles.caixinhaFeita]}>{feito && <Visto />}</View>
              <Text style={[styles.passoTexto, feito && styles.passoFeito]}>{passo}</Text>
            </Pressable>
          );
        })}
        <Text style={styles.nota}>Toque para marcar o que você já fez.</Text>

        <Text style={styles.secao}>De onde vem esse número</Text>
        {Object.entries(alerta.facts).map(([k, valor]) => (
          <View key={k} style={styles.linha}>
            <Text style={styles.linhaChave}>{rotuloFact(k)}</Text>
            <Text style={styles.linhaValor}>{valorFact(k, valor)}</Text>
          </View>
        ))}
        <Text style={styles.nota}>São os números exatos que o Ivo usou. A IA não calcula nem estima nada aqui.</Text>
      </ScrollView>

      <Pressable
        style={({ pressed }) => [styles.cta, pressed && styles.pressionado]}
        onPress={() => {
          router.back();
          router.push('/(tabs)/chat');
        }}
      >
        <Text style={styles.ctaTexto}>Falar com o Ivo sobre isso</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.fundo },
  scroll: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: space.section, width: '100%', maxWidth: 620, alignSelf: 'center' },
  vazio: { fontFamily: fonts.corpo, fontSize: 16, color: colors.apoio, textAlign: 'center', marginTop: 60 },
  fechar: { alignSelf: 'flex-end' },
  pressionado: { opacity: 0.8 },

  chamada: { fontFamily: fonts.corpoForte, fontSize: 15, lineHeight: 22 },
  titulo: { fontFamily: fonts.display, fontSize: 30, lineHeight: 37, letterSpacing: -0.4, color: colors.texto, marginTop: 4 },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 22, marginTop: 26, marginBottom: 8 },
  antes: { fontFamily: fonts.display, fontSize: 24, lineHeight: 32, color: colors.apoio, fontVariant: ['lining-nums', 'tabular-nums'] },
  agoraCaixa: { marginHorizontal: 22 },
  agora: { fontFamily: fonts.displayBlack, fontSize: 46, lineHeight: 58, letterSpacing: -1.2, color: colors.texto, fontVariant: ['lining-nums', 'tabular-nums'] },
  agoraLongo: { fontSize: 34, lineHeight: 44, letterSpacing: -0.7 },
  corpo: { fontFamily: fonts.corpo, fontSize: 16, lineHeight: 24, color: colors.texto, marginTop: 18 },

  secao: { fontFamily: fonts.corpoForte, fontSize: 17, lineHeight: 24, color: colors.texto, marginTop: 30, marginBottom: 4 },
  passo: { flexDirection: 'row', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.linha },
  caixinha: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.8, borderColor: colors.apoio, alignItems: 'center', justifyContent: 'center' },
  caixinhaFeita: { borderColor: colors.vivo },
  passoTexto: { flex: 1, fontFamily: fonts.corpo, fontSize: 16, lineHeight: 23, color: colors.texto },
  passoFeito: { color: colors.apoio },
  nota: { fontFamily: fonts.corpo, fontSize: 14, lineHeight: 20, color: colors.apoio, marginTop: 12 },

  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderBottomWidth: 1, borderBottomColor: colors.linha },
  linhaChave: { flex: 1, fontFamily: fonts.corpo, fontSize: 16, color: colors.texto },
  linhaValor: { fontFamily: fonts.display, fontSize: 17, color: colors.texto, fontVariant: ['lining-nums', 'tabular-nums'] },

  cta: {
    marginHorizontal: 22,
    marginVertical: 12,
    backgroundColor: colors.acao,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  ctaTexto: { fontFamily: fonts.displayMedio, fontSize: 16, color: colors.sobreAcao },
});
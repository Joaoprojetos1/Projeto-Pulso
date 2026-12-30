/**
 * Avisos no WhatsApp (item 2.11) — o OPT-IN do dono.
 *
 * O transporte já existe no servidor (canal Meta + o mesmo cérebro do chat do
 * app). O que faltava era o dono poder dizer "pode falar comigo neste número".
 *
 * HONESTIDADE: a tela só oferece o campo quando o SERVIDOR diz que o canal está
 * de pé (`available`). Enquanto o número oficial não estiver configurado, ela
 * explica que ainda não dá — em vez de ligar o dono a lugar nenhum. No dia em que
 * as credenciais entrarem no servidor, esta tela abre sozinha, sem app novo.
 *
 * UM TOQUE: o dono não digita nada. O servidor devolve a conversa pronta, com um
 * código da conta; o botão abre o WhatsApp, ele envia, e o número é o de quem
 * mandou. A tela só espera o servidor confirmar.
 */

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchMyWhatsApp, linkMyWhatsApp, unlinkMyWhatsApp, type WhatsAppStatusJson } from '@/lib/api';
import { usePulso } from '@/lib/pulso-context';
import { colors, fonts } from '@/theme';

/** Mostra o número que veio do servidor (55 + DDD + número) em formato de gente. */
function exibir(phone: string): string {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(phone);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : `+${phone}`;
}

export default function WhatsApp() {
  const { token } = usePulso();
  const [estado, setEstado] = useState<WhatsAppStatusJson | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let vivo = true;
    fetchMyWhatsApp(token)
      .then((s) => {
        if (!vivo) return;
        setEstado(s);
      })
      .catch(() => {})
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [token]);

  // com um código aberto, pergunta ao servidor até ele chegar (ou vencer)
  const esperando = Boolean(token && estado?.available && estado.pending && !estado.linked);
  useEffect(() => {
    if (!esperando || !token) return;
    const t = setInterval(() => {
      fetchMyWhatsApp(token).then(setEstado).catch(() => {});
    }, 4000);
    return () => clearInterval(t);
  }, [esperando, token]);

  // sem mensagem pronta (primeira vez ou vencida), já pede uma: assim o botão
  // abre o WhatsApp na hora do toque, que é quando o navegador permite
  const precisaPedir = Boolean(token && estado?.available && !estado.linked && !estado.pending && !erro);
  useEffect(() => {
    if (!precisaPedir || !token) return;
    let vivo = true;
    linkMyWhatsApp(token)
      .then((pending) => { if (vivo) setEstado((e) => (e ? { ...e, pending } : e)); })
      .catch(() => { if (vivo) setErro('Não consegui preparar a mensagem agora.'); });
    return () => { vivo = false; };
  }, [precisaPedir, token]);

  async function desligar() {
    if (!token || salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      await unlinkMyWhatsApp(token);
      const s = await fetchMyWhatsApp(token);
      setEstado(s);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui desligar agora.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.topo}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Voltar">
            <Ionicons name="chevron-back" size={24} color={colors.texto} />
          </Pressable>
          <Text style={styles.tituloTopo}>Ivo no WhatsApp</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {carregando ? (
            <ActivityIndicator color={colors.vivo} style={{ marginTop: 30 }} />
          ) : !estado?.available ? (
            <View style={styles.cartao}>
              <Ionicons name="time-outline" size={22} color={colors.apoio} />
              <Text style={styles.cartaoTitulo}>Ainda não está no ar</Text>
              <Text style={styles.cartaoTexto}>
                O número oficial do Ivo no WhatsApp está em preparação. Assim que estiver pronto, esta
                tela abre para você ligar o seu número. Até lá, seus alertas continuam aqui no
                aplicativo.
              </Text>
            </View>
          ) : estado.linked ? (
            <View style={styles.cartao}>
              <Ionicons name="checkmark-circle" size={22} color={colors.vivo} />
              <Text style={styles.cartaoTitulo}>Conectado em {exibir(estado.phone ?? '')}</Text>
              <Text style={styles.cartaoTexto}>
                Pergunte ao Ivo pelo WhatsApp, com os mesmos números do aplicativo. O extrato do banco
                também pode ir por lá: ele lê, mostra o que entendeu e só guarda com o seu sim.
              </Text>
              <Pressable onPress={desligar} disabled={salvando} style={styles.desligar} hitSlop={8}>
                <Text style={styles.desligarTexto}>
                  {salvando ? 'Desconectando…' : 'Desconectar este número'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={styles.intro}>
                Toque no botão e envie a mensagem que já vem escrita. Pronto: o Ivo passa a responder no seu
                WhatsApp, com os mesmos números do aplicativo.
              </Text>
              {erro ? (
                <>
                  <Text style={styles.erro}>{erro}</Text>
                  <Pressable style={({ pressed }) => [styles.botao, pressed && styles.pressionado]} onPress={() => setErro(null)}>
                    <Text style={styles.botaoTexto}>Tentar de novo</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  style={({ pressed }) => [styles.botao, !estado.pending?.url && styles.botaoOff, pressed && styles.pressionado]}
                  disabled={!estado.pending?.url}
                  onPress={() => { if (estado.pending?.url) void Linking.openURL(estado.pending.url); }}
                >
                  {estado.pending ? (
                    <Text style={styles.botaoTexto}>Conectar WhatsApp</Text>
                  ) : (
                    <ActivityIndicator color={colors.sobreAcao} />
                  )}
                </Pressable>
              )}
              {estado.pending ? (
                <View style={styles.manual}>
                  <Text style={styles.nota}>
                    {estado.pending.number
                      ? `Não abriu? Mande esta mensagem para ${exibir(estado.pending.number)}:`
                      : 'Mande esta mensagem para o número do Ivo:'}
                  </Text>
                  <Text selectable style={styles.mensagem}>{estado.pending.message}</Text>
                </View>
              ) : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.fundo },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  tituloTopo: { fontFamily: fonts.displayMedio, fontSize: 16, color: colors.texto },
  scroll: { paddingHorizontal: 20, paddingBottom: 40 },
  intro: { fontFamily: fonts.corpo, fontSize: 14.5, lineHeight: 21, color: colors.texto, marginBottom: 22 },
  erro: { fontFamily: fonts.corpo, fontSize: 13, color: colors.critico, marginTop: 8 },
  botao: {
    marginTop: 8,
    backgroundColor: colors.acao,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  botaoOff: { opacity: 0.5 },
  pressionado: { opacity: 0.85 },
  botaoTexto: { fontFamily: fonts.corpoMedio, fontSize: 15, color: colors.sobreAcao },
  manual: { marginTop: 18, gap: 6 },
  mensagem: { fontFamily: fonts.corpoMedio, fontSize: 14.5, lineHeight: 21, color: colors.texto },
  nota: { fontFamily: fonts.corpo, fontSize: 13, color: colors.apoio, lineHeight: 18 },
  cartao: {
    backgroundColor: colors.superficie,
    borderWidth: 1,
    borderColor: colors.linha,
    borderRadius: 14,
    padding: 18,
    gap: 8,
  },
  cartaoTitulo: { fontFamily: fonts.displayMedio, fontSize: 15.5, color: colors.texto },
  cartaoTexto: { fontFamily: fonts.corpo, fontSize: 14, lineHeight: 20, color: colors.apoio },
  desligar: { marginTop: 10 },
  desligarTexto: { fontFamily: fonts.corpoMedio, fontSize: 13.5, color: colors.critico },
});

/**
 * Conversa. Com o servidor no ar, as respostas vêm da IA do Ivo —
 * que só usa números já calculados e passa pelo fiscal contra número
 * inventado. Em modo demonstração, o app avisa com todas as letras.
 */

import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MarkdownLite } from '@/components/markdown-lite';
import { useAlturaMenu, useTeclado } from '@/components/menu-flutuante';
import { Rosto } from '@/components/rosto';
import { QuotaError, sendMyChat, type ChatTurnJson } from '@/lib/api';
import { responderDeterministico } from '@/lib/perguntas';
import { usePulso } from '@/lib/pulso-context';
import { colors, fonts, space } from '@/theme';

interface Mensagem {
  id: string;
  de: 'voce' | 'pulso';
  texto: string;
  /** true quando o envio falhou: a bolha vira "tocar para reenviar". */
  falhou?: boolean;
}

// sugestões de partida — perguntas que o Ivo sabe responder bem
const SUGESTOES = ['Quando meu caixa zera?', 'Quem me deve?', 'Dá pra pagar as contas do mês?'];

/** Enquanto a resposta vem, é o Ivo mexendo a sobrancelha. */
function Pensando() {
  return (
    <Animated.View entering={FadeInDown.duration(180)} style={styles.pensando} accessibilityLabel="O Ivo está pensando">
      <Rosto size={40} pensando />
      <Text style={styles.pensandoTexto}>Conferindo…</Text>
    </Animated.View>
  );
}

/**
 * A primeira frase da resposta sai na letra do Ivo; o resto, na de leitura.
 * Sem frase curta no começo (lista, negrito, frase longa), vai tudo igual.
 */
function RespostaIvo({ texto }: { texto: string }) {
  const m = /^([^\n*]{8,110}?[.!?])(?:\s+|$)([\s\S]*)$/.exec(texto.trim());
  if (!m) return <MarkdownLite texto={texto} style={styles.ivoTexto} />;
  return (
    <View style={styles.ivo}>
      <Text style={styles.ivoAbre}>{m[1]}</Text>
      {m[2] ? <MarkdownLite texto={m[2]} style={styles.ivoTexto} /> : null}
    </View>
  );
}
const RESPOSTA_DEMO =
  'Na demonstração eu respondo as perguntas de caixa com os números do exemplo. ' +
  'Tente: "Quando meu caixa zera?", "Quem me deve?" ou "Dá pra pagar as contas do mês?". ' +
  'Com sua conta ligada, eu converso sobre os seus próprios números.';

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** 'YYYY-MM-DD' → '1º de agosto' (a cota renova sempre no dia 1º). */
function dataPorExtenso(iso: string): string {
  const [, mes, dia] = iso.split('-').map(Number);
  const nome = MESES[(mes ?? 1) - 1] ?? '';
  return `${dia ?? 1}º de ${nome}`;
}

/** Aviso de cota estourada, em linguagem de dono e sem tom punitivo. */
function mensagemDeCota(e: QuotaError): string {
  const quando = e.resetsOn ? dataPorExtenso(e.resetsOn) : 'no início do próximo mês';
  return (
    `Você usou as ${e.quota} perguntas deste mês. Elas renovam em ${quando}. ` +
    'Seus alertas e o painel continuam funcionando normalmente.'
  );
}

export default function Chat() {
  const { dashboard, token } = usePulso();
  const alturaMenu = useAlturaMenu();
  const teclado = useTeclado();
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    {
      id: 'boas-vindas',
      de: 'pulso',
      texto: dashboard
        ? `Olá! Eu sou o Ivo, o conselheiro do seu negócio. Acompanho os números de ${dashboard.company.name}. Pergunte qualquer coisa.`
        : 'Olá! Eu sou o Ivo, o conselheiro do seu negócio. Pergunte qualquer coisa sobre seus números.',
    },
  ]);
  const lista = useRef<FlatList<Mensagem>>(null);

  function rolar() {
    setTimeout(() => lista.current?.scrollToEnd({ animated: true }), 60);
  }

  /** Envia o histórico ao servidor. Em falha, marca a última pergunta como
   *  "não enviada" (reenvio inline) em vez de uma bolha de erro. */
  async function despachar(historico: Mensagem[]) {
    if (!token) return;
    setPensando(true);
    rolar();
    try {
      const turns: ChatTurnJson[] = historico
        .filter((m) => m.id !== 'boas-vindas' && !m.falhou)
        .map((m) => ({ role: m.de === 'voce' ? 'user' : 'assistant', content: m.texto }));
      const resposta = await sendMyChat(token, turns);
      setMensagens([...historico, { id: `p-${Date.now()}`, de: 'pulso', texto: resposta }]);
    } catch (e) {
      if (e instanceof QuotaError) {
        setMensagens([...historico, { id: `p-${Date.now()}`, de: 'pulso', texto: mensagemDeCota(e) }]);
      } else {
        // sem bolha de erro nem alert(): a própria pergunta vira "tocar para reenviar"
        setMensagens(
          historico.map((m, i) =>
            i === historico.length - 1 && m.de === 'voce' ? { ...m, falhou: true } : m,
          ),
        );
      }
    } finally {
      setPensando(false);
      rolar();
    }
  }

  async function enviar(valorDireto?: string) {
    const limpo = (valorDireto ?? texto).trim();
    if (!limpo || pensando) return;
    setTexto('');

    const minhas: Mensagem[] = [...mensagens, { id: `v-${Date.now()}`, de: 'voce', texto: limpo }];
    setMensagens(minhas);
    rolar();

    // modo demonstração (sem login): responde as perguntas determinísticas com os
    // números prontos do exemplo; se não for uma delas, orienta. Nunca finge IA.
    if (!token) {
      const det = dashboard ? responderDeterministico(dashboard, limpo) : null;
      setMensagens([...minhas, { id: `p-${Date.now()}`, de: 'pulso', texto: det ?? RESPOSTA_DEMO }]);
      rolar();
      return;
    }

    await despachar(minhas);
  }

  /** Toca na pergunta não enviada para reenviar, sem redigitar. */
  function reenviar(m: Mensagem) {
    if (pensando) return;
    const historico = mensagens.map((x) => (x.id === m.id ? { ...x, falhou: false } : x));
    setMensagens(historico);
    void despachar(historico);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={[styles.wrap, { paddingBottom: teclado ? 0 : alturaMenu }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.topo}>
          <View style={styles.avatar}>
            <Rosto size={29} humor="calmo" pensando={pensando} />
          </View>
          <Text style={styles.titulo} accessibilityRole="header">Ivo IA</Text>
          {dashboard && (
            <Text style={styles.empresa} numberOfLines={1}>{dashboard.company.name}</Text>
          )}
        </View>
        <FlatList
          ref={lista}
          data={mensagens}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.lista}
          renderItem={({ item }) => (
            <Animated.View entering={FadeInDown.duration(220)} style={styles.msgWrap}>
              {item.de === 'voce' ? (
                <View style={[styles.eu, item.falhou && styles.msgFalhou]}>
                  <Text style={styles.euTexto}>{item.texto}</Text>
                </View>
              ) : (
                <RespostaIvo texto={item.texto} />
              )}
              {item.falhou && (
                <Pressable onPress={() => reenviar(item)} hitSlop={6}>
                  <Text style={styles.reenviar}>Não enviada. Toque para reenviar.</Text>
                </Pressable>
              )}
            </Animated.View>
          )}
          ListFooterComponent={pensando ? <Pensando /> : null}
        />

        {/* sugestões de partida — só enquanto a conversa mal começou */}
        {mensagens.length <= 1 && !pensando && (
          <View style={styles.sugestoes}>
            {SUGESTOES.map((s) => (
              <Pressable
                key={s}
                style={({ pressed }) => [styles.sugestao, pressed && styles.pressionado]}
                onPress={() => enviar(s)}
              >
                <Text style={styles.sugestaoTexto}>{s}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={styles.entrada}>
          <TextInput
            style={styles.campo}
            value={texto}
            onChangeText={setTexto}
            placeholder="Pergunte ao Ivo"
            placeholderTextColor={colors.apoio}
            onSubmitEditing={() => enviar()}
            returnKeyType="send"
          />
          <Pressable
            style={({ pressed }) => [styles.enviar, pressed && styles.pressionado]}
            onPress={() => enviar()}
            accessibilityLabel="Enviar pergunta"
          >
            <Ionicons name="arrow-up" size={20} color={colors.sobreAcao} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.fundo },
  wrap: { flex: 1, width: '100%', maxWidth: 620, alignSelf: 'center' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 11, height: 60, paddingHorizontal: 22 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.superficieAlta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: { fontFamily: fonts.corpoForte, fontSize: 15, color: colors.texto },
  empresa: { flex: 1, textAlign: 'right', fontFamily: fonts.corpoMedio, fontSize: 14, color: colors.apoio },

  lista: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: space.group, gap: 20 },
  msgWrap: { width: '100%' },
  eu: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
    backgroundColor: colors.superficieAlta,
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  euTexto: { fontFamily: fonts.corpo, fontSize: 16, lineHeight: 23, color: colors.texto },
  msgFalhou: { opacity: 0.6 },
  reenviar: { alignSelf: 'flex-end', fontFamily: fonts.corpoMedio, fontSize: 14, color: colors.criticoTexto, marginTop: 6 },

  // o Ivo fala direto na página, sem balão
  ivo: { gap: 10 },
  ivoAbre: { fontFamily: fonts.display, fontSize: 20, lineHeight: 28, color: colors.texto },
  ivoTexto: { fontFamily: fonts.corpo, fontSize: 16, lineHeight: 24, color: colors.texto },
  pensando: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pensandoTexto: { fontFamily: fonts.corpo, fontSize: 15, color: colors.apoio },

  sugestoes: { flexDirection: 'row', flexWrap: 'wrap', gap: space.tight, paddingHorizontal: 22, paddingBottom: space.item },
  sugestao: { borderWidth: 1, borderColor: colors.linha, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  sugestaoTexto: { fontFamily: fonts.corpoMedio, fontSize: 14.5, color: colors.texto },

  entrada: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 22,
    marginBottom: 12,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.superficieAlta,
    paddingLeft: 20,
    paddingRight: 6,
  },
  campo: { flex: 1, height: 52, fontFamily: fonts.corpo, fontSize: 16, color: colors.texto },
  enviar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.vivo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressionado: { opacity: 0.8 },
});
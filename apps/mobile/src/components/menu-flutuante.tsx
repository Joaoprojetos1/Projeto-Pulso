/**
 * O menu do app: uma cápsula flutuante, só com ícones. Uma área de interesse por
 * ícone, sem assunto repetido, na ordem que o dono já conhece do Instagram:
 *
 *   Início (o que importa hoje) · Relatórios (o que passou) · Ivo (a conversa, no
 *   centro) · Dados (o que ele entrega) · Conta (ele mesmo, com a foto do negócio)
 *
 * Os ícones não têm nome escrito; o nome vai na acessibilidade, e toda tela abre
 * com o título dela.
 */

import { Ionicons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { Image, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Rosto } from '@/components/rosto';
import { fetchMyAvatar } from '@/lib/api';
import { iniciais } from '@/lib/format';
import { toqueLeve } from '@/lib/haptic';
import { usePulso } from '@/lib/pulso-context';
import { colors, fonts } from '@/theme';

type PropsMenu = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ALTURA = 60;
const FOLGA = 6; // entre a cápsula e o item ligado

/** Folga no fim das rolagens para o último item não ficar embaixo do menu. */
export const ESPACO_MENU = 112;

/** Quanto o menu ocupa a partir da borda de baixo da tela. */
export function useAlturaMenu(): number {
  const { bottom } = useSafeAreaInsets();
  return ALTURA + Math.max(bottom - 6, 14);
}

/** true enquanto o teclado do celular está aberto (o menu sai do caminho). */
export function useTeclado(): boolean {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const abre = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setAberto(true));
    const fecha = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setAberto(false));
    return () => {
      abre.remove();
      fecha.remove();
    };
  }, []);
  return aberto;
}

const ICONE: Record<string, [ligado: keyof typeof Ionicons.glyphMap, solto: keyof typeof Ionicons.glyphMap]> = {
  index: ['home', 'home-outline'],
  relatorios: ['bar-chart', 'bar-chart-outline'],
  dados: ['folder-open', 'folder-open-outline'],
};

export function MenuFlutuante({ state, descriptors, navigation }: PropsMenu) {
  const { dashboard, token } = usePulso();
  const alturaMenu = useAlturaMenu();
  const teclado = useTeclado();
  const [largura, setLargura] = useState(0);
  const [foto, setFoto] = useState<string | null>(null);

  // abas com href null (Contas, Operação) existem como tela, mas não entram no menu
  const abas = state.routes.filter((r) => {
    const estilo = StyleSheet.flatten(descriptors[r.key]?.options.tabBarItemStyle);
    return estilo?.display !== 'none';
  });
  const rotaAtual = state.routes[state.index];
  const atual = abas.findIndex((r) => r.key === rotaAtual?.key);
  const naConta = rotaAtual?.name === 'conta';

  // a foto do negócio; ao sair da Conta busca de novo, porque pode ter mudado lá
  useEffect(() => {
    if (!token) {
      setFoto(null);
      return;
    }
    if (naConta) return;
    let vivo = true;
    fetchMyAvatar(token)
      .then((uri) => {
        if (vivo) setFoto(uri);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [token, naConta]);

  // o item ligado desliza de uma área para a outra
  const passo = largura > 0 ? (largura - FOLGA * 2) / abas.length : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    if (atual >= 0) x.value = withTiming(atual * passo, { duration: 220 });
  }, [atual, passo, x]);
  const deslize = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  if (teclado) return null;

  return (
    <View style={[styles.fora, { height: alturaMenu + 34 }]}>
      {/* o conteúdo se apaga antes de passar por baixo do menu */}
      <View style={styles.sombra}>
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="some" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.fundo} stopOpacity={0} />
              <Stop offset="0.6" stopColor={colors.fundo} stopOpacity={0.94} />
              <Stop offset="1" stopColor={colors.fundo} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#some)" />
        </Svg>
      </View>

      <View
        style={[styles.capsula, { marginBottom: alturaMenu - ALTURA }]}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
        accessibilityRole="tablist"
      >
        {passo > 0 && atual >= 0 && <Animated.View style={[styles.ligado, { width: passo }, deslize]} />}
        {abas.map((rota, i) => {
          const ligada = i === atual;
          const cor = ligada ? colors.texto : colors.apoio;
          const nome = descriptors[rota.key]?.options.title ?? rota.name;
          return (
            <Pressable
              key={rota.key}
              accessibilityRole="tab"
              accessibilityLabel={nome}
              accessibilityState={{ selected: ligada }}
              onPress={() => {
                const evento = navigation.emit({ type: 'tabPress', target: rota.key, canPreventDefault: true });
                if (ligada || evento.defaultPrevented) return;
                toqueLeve();
                navigation.navigate(rota.name, rota.params);
              }}
              style={({ pressed }) => [styles.item, pressed && styles.pressionado]}
            >
              {rota.name === 'chat' ? (
                <Rosto size={36} cor={cor} humor={ligada ? 'atento' : 'calmo'} />
              ) : rota.name === 'conta' ? (
                <View style={[styles.foto, { borderColor: ligada ? colors.texto : 'transparent' }]}>
                  {foto ? (
                    <Image source={{ uri: foto }} style={styles.fotoImagem} />
                  ) : (
                    <Text style={[styles.fotoLetras, { color: cor }]}>{iniciais(dashboard?.company.name ?? '')}</Text>
                  )}
                </View>
              ) : (
                <Ionicons name={(ICONE[rota.name] ?? ICONE.index!)[ligada ? 0 : 1]} size={25} color={cor} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fora: { position: 'absolute', left: 0, right: 0, bottom: 0, justifyContent: 'flex-end', alignItems: 'center', pointerEvents: 'box-none' },
  sombra: { ...StyleSheet.absoluteFillObject, pointerEvents: 'none' },
  capsula: {
    flexDirection: 'row',
    width: '88%',
    maxWidth: 400,
    height: ALTURA,
    borderRadius: ALTURA / 2,
    padding: FOLGA,
    backgroundColor: colors.superficieAlta,
    boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
  },
  ligado: {
    position: 'absolute',
    left: FOLGA,
    top: FOLGA,
    height: ALTURA - FOLGA * 2,
    borderRadius: (ALTURA - FOLGA * 2) / 2,
    backgroundColor: colors.ligado,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pressionado: { opacity: 0.6 },
  foto: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fundo, overflow: 'hidden' },
  fotoImagem: { width: '100%', height: '100%', borderRadius: 14 },
  fotoLetras: { fontFamily: fonts.corpoForte, fontSize: 13 },
});
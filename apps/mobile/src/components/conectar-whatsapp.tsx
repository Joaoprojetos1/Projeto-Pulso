/**
 * Convite para conectar o WhatsApp. Só aparece quando o servidor diz que o canal
 * está no ar e que esta conta ainda não conectou; depois disso, some sozinho.
 */

import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fetchMyWhatsApp } from '@/lib/api';
import { usePulso } from '@/lib/pulso-context';
import { colors, fonts } from '@/theme';

export function ConectarWhatsApp() {
  const { token, fonte } = usePulso();
  const [mostrar, setMostrar] = useState(false);

  // ao voltar para a tela, confere de novo: o dono pode ter acabado de conectar
  useFocusEffect(
    useCallback(() => {
      if (!token || fonte === 'demo') return setMostrar(false);
      let vivo = true;
      fetchMyWhatsApp(token)
        .then((s) => { if (vivo) setMostrar(s.available && !s.linked); })
        .catch(() => {});
      return () => { vivo = false; };
    }, [token, fonte]),
  );

  if (!mostrar) return null;
  return (
    <Pressable
      onPress={() => router.push('/whatsapp' as Href)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.cartao, pressed && styles.pressionado]}
    >
      <Ionicons name="logo-whatsapp" size={24} color={colors.texto} />
      <View style={styles.textos}>
        <Text style={styles.titulo}>Conectar WhatsApp</Text>
        <Text style={styles.sub}>Pergunte e mande o extrato por lá</Text>
      </View>
      <Text style={styles.seta}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cartao: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.superficie,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 15,
    marginTop: 14,
  },
  pressionado: { opacity: 0.75 },
  textos: { flex: 1, gap: 1 },
  titulo: { fontFamily: fonts.corpoForte, fontSize: 16.5, lineHeight: 23, color: colors.texto },
  sub: { fontFamily: fonts.corpo, fontSize: 14, lineHeight: 20, color: colors.apoio },
  seta: { fontFamily: fonts.corpoMedio, fontSize: 18, color: colors.apoio },
});

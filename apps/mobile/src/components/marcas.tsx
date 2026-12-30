/**
 * As marcas de caneta do Ivo sobre os números: o visto (conferido), a volta
 * ("olha isto") e o risco (o valor que já passou). Só desenho; quem decide o que
 * merece marca é o servidor.
 */

import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';

export function Visto({ size = 17, cor = colors.vivo }: { size?: number; cor?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M3 12.5 9 19.5 21.5 3" fill="none" stroke={cor} strokeWidth={3.4} />
    </Svg>
  );
}

const VOLTA =
  'M66 3.5C38-1 5 4 2.500 19 0 34 34 39 60 37.200 86 35.400 99 27 97.500 17 96 7.500 74 1.500 44 4.800';

/** Mede o conteúdo e desenha a marca por cima, na largura certa do número. */
function Marcado({ children, desenho }: { children: ReactNode; desenho: (w: number, h: number) => ReactNode }) {
  const [t, setT] = useState({ w: 0, h: 0 });
  return (
    <View
      style={styles.marcado}
      onLayout={(e) => setT({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {children}
      {t.w > 0 && desenho(t.w, t.h)}
    </View>
  );
}

export function Volta({ children, cor = colors.alerta }: { children: ReactNode; cor?: string }) {
  return (
    <Marcado
      desenho={(w, h) => {
        const fx = Math.max(14, h * 0.42);
        const fy = h * 0.14;
        const lw = w + fx * 2;
        const lh = h + fy * 2;
        return (
          <View style={[styles.marca, { left: -fx, top: -fy }]}>
            <Svg width={lw} height={lh} viewBox={`0 0 ${lw} ${lh}`}>
              {/* estica a volta até o número sem engordar o traço */}
              <Path d={escalar(VOLTA, lw / 100, lh / 40)} fill="none" stroke={cor} strokeWidth={2.4} strokeLinecap="round" />
            </Svg>
          </View>
        );
      }}
    >
      {children}
    </Marcado>
  );
}

export function Riscado({ children }: { children: ReactNode }) {
  return (
    <Marcado
      desenho={(w, h) => (
        <View style={[styles.marca, { left: -5, top: 0 }]}>
          <Svg width={w + 10} height={h}>
            <Path d={`M2 ${h * 0.66} L${w + 8} ${h * 0.36}`} stroke={colors.texto} strokeWidth={2.4} strokeLinecap="round" />
          </Svg>
        </View>
      )}
    >
      {children}
    </Marcado>
  );
}

/** Multiplica as coordenadas (só comandos absolutos M e C, pares x y). */
function escalar(d: string, sx: number, sy: number): string {
  let i = 0;
  return d.replace(/-?\d+(?:\.\d+)?/g, (n) => ` ${(Number(n) * (i++ % 2 === 0 ? sx : sy)).toFixed(2)}`);
}

const styles = StyleSheet.create({
  marcado: { alignSelf: 'flex-start' },
  marca: { position: 'absolute', pointerEvents: 'none' },
});
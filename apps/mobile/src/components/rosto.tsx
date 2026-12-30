/**
 * O rosto do Ivo: óculos (o O da logo), sobrancelhas e meio sorriso. Desenho
 * canônico em packages/tokens/brand/ivo-rosto.svg (não redesenhar em outro lugar).
 *
 * SEM IDADE, de propósito: "seu Ivo" é "o Ivo que é seu", não um senhor. Por isso
 * não tem bigode nem ruga, e o nome dele na tela é Ivo.
 *
 * A sobrancelha é a expressão: calma quando está tudo bem, erguida quando há algo
 * para o dono olhar. `pensando` alterna as duas enquanto a resposta vem.
 */

import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors } from '@/theme';

interface Props {
  size?: number;
  cor?: string;
  humor?: 'calmo' | 'atento';
  pensando?: boolean;
}

export function Rosto({ size = 32, cor = colors.texto, humor = 'atento', pensando = false }: Props) {
  const semMovimento = useReducedMotion();
  const [ergue, setErgue] = useState(false);

  useEffect(() => {
    if (!pensando || semMovimento) return;
    const t = setInterval(() => setErgue((v) => !v), 520);
    return () => clearInterval(t);
  }, [pensando, semMovimento]);

  const erguida = pensando && !semMovimento ? ergue : humor === 'atento';

  return (
    <Svg width={size} height={size} viewBox="10 10 80 80" accessibilityLabel="Ivo">
      <G fill="none" stroke={cor} strokeWidth={6.4}>
        <Circle cx={29.5} cy={51} r={14.5} />
        <Circle cx={70.5} cy={51} r={14.5} />
        <Path d="M44 49q6-4.5 12 0" />
        <Path d="M15 30.5q12-8 26-3" />
        <Path d={erguida ? 'M58 21q13-12 28-3' : 'M59 27.5q14-5 26 3'} />
        <Path d="M37 79q14 10 27-2" />
      </G>
    </Svg>
  );
}
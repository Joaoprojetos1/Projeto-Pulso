import { Redirect, router, Tabs, type Href } from 'expo-router';
import { useEffect } from 'react';

import { MenuFlutuante } from '@/components/menu-flutuante';
import { usePulso } from '@/lib/pulso-context';
import { colors } from '@/theme';

export default function TabsLayout() {
  const { ehAdmin, assinatura, fonte, logado, cadastroCompleto, onboardingPasso } = usePulso();

  // O reset de navegação por logout vive no AuthGate (raiz). Aqui fica só o gate
  // da assinatura: quem está logado e PENDENTE não usa as abas. Fail-open: só
  // bloqueia com 'pendente' explícito (erro, carregando, ativa e demonstração
  // passam, para nunca trancar quem já é ativo).
  //
  // PARA ONDE ele vai: quem parou no MEIO da esteira volta para o onboarding e
  // retoma de onde estava (senão pularia o diagnóstico e a demonstração e cairia
  // direto no preço, que é o contrário do combinado). Quem já percorreu tudo cai
  // na tela de planos.
  useEffect(() => {
    // operador (admin) passa sempre, como no gate do cadastro abaixo: ele não é
    // cliente, e trancá-lo na tela de planos o tiraria da área de operação.
    if (logado && fonte === 'servidor' && !ehAdmin && assinatura?.status === 'pendente') {
      const noMeioDaEsteira = onboardingPasso != null && onboardingPasso < 8;
      router.replace((noMeioDaEsteira ? '/onboarding' : '/assinar') as Href);
    }
  }, [logado, fonte, ehAdmin, assinatura?.status, onboardingPasso]);

  // TRANCA DO ONBOARDING OBRIGATÓRIO (Bloco 1): sem o cadastro da empresa (CNPJ +
  // segmento) o dono não usa as abas — vai para o onboarding. Ponto único de
  // controle: pega quem se cadastrou e pulou, e quem já pulou em sessões antigas.
  // Fail-open: só bloqueia com FALSE explícito (null = ainda carregando; admin e
  // demonstração passam sempre, para não prender operador nem a demo).
  if (logado && fonte === 'servidor' && !ehAdmin && cadastroCompleto === false) {
    return <Redirect href={'/onboarding' as Href} />;
  }

  return (
    <Tabs
      tabBar={(props) => <MenuFlutuante {...props} />}
      screenOptions={{
        headerShown: false,
        // troca de aba com um leve fade em vez de corte seco
        animation: 'fade',
        sceneStyle: { backgroundColor: colors.fundo },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
        }}
      />
      <Tabs.Screen
        name="relatorios"
        options={{
          title: 'Relatórios',
        }}
      />
      {/* Contas (cadastro manual a pagar/receber): removida da barra por decisão
          de produto — o dono não digita; os dados a pagar/receber virão prontos do
          sistema da clínica. href null só ESCONDE a aba: a tela e o motor de
          previstas seguem intactos (a projeção ainda os considera se existirem), é
          só religar a aba quando a fonte automática entrar. */}
      <Tabs.Screen
        name="contas"
        options={{
          title: 'Contas',
          href: null,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Ivo IA',
        }}
      />
      <Tabs.Screen
        name="dados"
        options={{
          title: 'Dados',
        }}
      />
      <Tabs.Screen
        name="conta"
        options={{
          title: 'Conta',
        }}
      />
      {/* Operação (só admin): entra pela Conta, para o menu ficar com as cinco
          áreas do dono. A tela também se protege ao abrir. */}
      <Tabs.Screen name="operacao" options={{ title: 'Operação', href: null }} />
    </Tabs>
  );
}

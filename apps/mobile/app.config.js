/**
 * A configuração vive no app.json. Aqui só entra o que muda por AMBIENTE: a cópia
 * publicada no navegador mora em seuivo.com.br/app, então precisa de endereço
 * base. Sem PULSO_WEB_BASE (celular, desenvolvimento), nada muda.
 */
module.exports = ({ config }) => {
  const baseUrl = process.env.PULSO_WEB_BASE;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl } };
};

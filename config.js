// nuvem já preenchida para os jogadores não precisarem configurar nada
const PADRAO = { nuvem: "momucov4", auto: true, tamanho: 1, corte: "top" };
export function ler() {
  let salvo = {};
  try { salvo = JSON.parse(localStorage.getItem("token-auto")) ?? {}; } catch {}
  return { ...PADRAO, ...salvo, nuvem: salvo.nuvem?.trim() || PADRAO.nuvem };
}
export const salvar = (c) => localStorage.setItem("token-auto", JSON.stringify(c));

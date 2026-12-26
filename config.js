const PADRAO = { nuvem: "", auto: true, tamanho: 1, corte: "top" };
export function ler() {
  try { return { ...PADRAO, ...JSON.parse(localStorage.getItem("token-auto")) }; }
  catch { return { ...PADRAO }; }
}
export const salvar = (c) => localStorage.setItem("token-auto", JSON.stringify(c));

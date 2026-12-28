const PADRAO = { auto: true, centro: false, nuvem: "momucov4" };
export function ler() {
  try { return { ...PADRAO, ...JSON.parse(localStorage.getItem("mapa-grid")) }; } catch { return { ...PADRAO }; }
}
export const salvar = (c) => localStorage.setItem("mapa-grid", JSON.stringify(c));

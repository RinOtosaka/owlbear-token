import OBR from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { detectarImagem } from "./grade.js";
import { ler } from "./config.js";

export const CHAVE = "mapa-grid/original";
export const CENTRO = "mapa-grid/centro";

// medidas no nome do arquivo, ex.: "Taverna 30x20"
export function doNome(item) {
  const m = item.name?.match(/(?<!\d)(\d{1,3})\s*[x×]\s*(\d{1,3})(?!\d)/i);
  if (!m) return null;
  const col = +m[1], lin = +m[2];
  const erro = Math.abs(col / lin / (item.image.width / item.image.height) - 1);
  return col && lin && erro < 0.05 ? { col, lin } : null; // descarta "1920x1080" e afins
}

export async function medir(item, soLinhas) {
  const nome = soLinhas ? null : doNome(item);
  if (nome) return { dpi: item.image.width / nome.col, lin: nome.lin, faseX: 0, faseY: 0 };
  const r = await detectarImagem(item.image.url, item.image.width, ler().nuvem);
  if (!r) return null;
  let { periodo: dpi, faseX, faseY } = r;
  const n = item.image.width / dpi;
  if (Math.abs(n - Math.round(n)) < 0.15) dpi = item.image.width / Math.round(n);
  // fase quase em uma borda conta como zero
  const zera = (f) => (Math.min(f, dpi - f) < dpi * 0.04 ? 0 : f);
  return { dpi, faseX: zera(faseX), faseY: zera(faseY) };
}

export async function aplicar(id, { dpi, lin, faseX = 0, faseY = 0, centro }) {
  const [item] = await OBR.scene.items.getItems([id]);
  if (!item) return;
  const cena = await OBR.scene.grid.getDpi();
  const escalaY = lin ? (lin * dpi) / item.image.height : 1;
  // onde fica, na cena, o primeiro cruzamento de linhas do desenho
  const ponto = {
    x: item.position.x + (faseX - item.grid.offset.x) * (cena / item.grid.dpi) * item.scale.x,
    y: item.position.y + (faseY - item.grid.offset.y) * (cena / item.grid.dpi) * item.scale.y,
  };
  const usarCentro = centro ?? item.metadata[CENTRO] ?? ler().centro;
  const { width, height } = item.image;
  let alvo, offset = { x: faseX, y: faseY };
  if (usarCentro) {
    // centraliza na área de quadrados inteiros: a sobra fica igual dos dois lados
    const eixo = (chave, tam, escala) => {
      const atual = item.position[chave] + (tam / 2 - item.grid.offset[chave]) * (cena / item.grid.dpi) * item.scale[chave];
      const n = Math.max(1, Math.ceil((tam * (chave === "y" ? escalaY : 1)) / dpi - 0.05));
      return (Math.round(atual / cena - n / 2) + n / 2) * cena;
    };
    alvo = { x: eixo("x", width, item.scale.x), y: eixo("y", height, item.scale.y) };
    offset = { x: width / 2, y: height / 2 };
  } else {
    alvo = await OBR.scene.grid.snapPosition(ponto, 1, true, false);
  }
  await OBR.scene.items.updateItems([id], (ds) => ds.forEach((d) => {
    d.metadata[CHAVE] ??= { grid: { dpi: d.grid.dpi, offset: { ...d.grid.offset } }, scale: { ...d.scale }, position: { ...d.position }, rotation: d.rotation };
    // o tamanho vai na escala (como ao redimensionar à mão); o dpi da imagem fica o original
    const base = d.metadata[CHAVE].grid.dpi;
    const k = base / dpi;
    d.grid = { dpi: base, offset };
    d.metadata[CENTRO] = usarCentro;
    d.scale = { x: k, y: k * escalaY };
    d.rotation = 0;
    d.position = alvo;
  }));
}

export async function ajustarAuto(item, soLinhas) {
  try {
    const m = await medir(item, soLinhas);
    if (!m) return OBR.notification.show(`Não achei o grid de "${item.name}". Clique com o botão direito > Informar quadrados.`, "WARNING");
    await aplicar(item.id, soLinhas ? { ...m, centro: false } : m);
    const col = +(item.image.width / m.dpi).toFixed(1);
    const lin = +(m.lin ?? item.image.height / m.dpi).toFixed(1);
    await OBR.notification.show(`${item.name}: ${col} x ${lin} quadrados`, "SUCCESS");
  } catch {
    await OBR.notification.show(`Não consegui ajustar "${item.name}".`, "ERROR");
  }
}

// muda o alinhamento sem mudar o tamanho
export async function alinhar(item, centro) {
  const dpi = item.grid.dpi / item.scale.x;
  const lin = (item.image.height * item.scale.y) / item.grid.dpi;
  // ao voltar para o topo, o canto da imagem é que vai para o grid
  await aplicar(item.id, { dpi, lin, centro });
}

// um quadrado a mais ou a menos na largura, mantendo a proporção
export async function redimensionar(item, passo) {
  const col = (item.image.width / item.grid.dpi) * item.scale.x;
  const novo = Math.max(1, passo > 0 ? Math.floor(col + 0.01) + 1 : Math.ceil(col - 0.01) - 1);
  const dpi = item.image.width / novo;
  const lin = ((item.image.height * item.scale.y) / item.grid.dpi) * (novo / col);
  const centro = item.metadata[CENTRO] ?? false;
  const { x, y } = item.grid.offset;
  await aplicar(item.id, { dpi, lin, centro, faseX: x, faseY: y });
}

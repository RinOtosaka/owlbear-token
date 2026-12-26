import { ler } from "./config.js";

export const CHAVE = "token-auto/original";
export const MOLDURA = 256;
// o retrato ocupa a imagem inteira, igual à prévia; a moldura cobre a borda
export const RETRATO = 256;

// recorte escolhido à mão; se sair da imagem, acrescenta margem transparente antes
function manual({ x, y, w, h, L, A }) {
  const escala = `c_scale,w_${RETRATO},h_${RETRATO}`;
  if (x >= 0 && y >= 0 && x + w <= 1.0001 && y + h <= 1.0001) {
    return `c_crop,x_${x.toFixed(4)},y_${y.toFixed(4)},w_${w.toFixed(4)},h_${h.toFixed(4)}/${escala}`;
  }
  const s = Math.round(w * L), m = s;
  return `c_lpad,w_${L + 2 * m},h_${A + 2 * m},b_transparent/` +
    `c_crop,x_${Math.round(x * L) + m},y_${Math.round(y * A) + m},w_${s},h_${s}/${escala}`;
}

// transforma o rascunho de um item em token; foco = {x,y,w,h} em frações da imagem original
export function aplicar(d, foco) {
  const c = ler();
  const jaEra = Boolean(d.metadata[CHAVE]);
  if (!jaEra) {
    d.metadata[CHAVE] = { image: { ...d.image }, grid: { dpi: d.grid.dpi, offset: { ...d.grid.offset } }, scale: { ...d.scale }, layer: d.layer };
  }
  const original = d.metadata[CHAVE].image.url;
  if (foco) d.metadata[CHAVE].foco = foco;

  const gravidade = { top: "north", center: "center", attention: "auto" }[c.corte];
  const recorte = foco
    ? manual(foco)
    : `c_fill,g_${gravidade},w_${RETRATO},h_${RETRATO}`;
  const moldura = btoa(new URL("./moldura2.png", import.meta.url).href).replace(/\+/g, "-").replace(/\//g, "_");
  const url = `https://res.cloudinary.com/${encodeURIComponent(c.nuvem)}/image/fetch/` +
    `${recorte}/r_max/` +
    `l_fetch:${moldura}/fl_layer_apply/f_png/${encodeURIComponent(original)}`;

  d.image = { url, mime: "image/png", width: MOLDURA, height: MOLDURA };
  if (!jaEra) {
    d.grid = { dpi: MOLDURA / c.tamanho, offset: { x: MOLDURA / 2, y: MOLDURA / 2 } };
    d.scale = { x: 1, y: 1 };
    d.layer = "CHARACTER";
  }
}

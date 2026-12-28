import { ler } from "./config.js";

export const CHAVE = "token-auto/original";
export const MOLDURA = 256;
export const RETRATO = 224;

// transforma o rascunho de um item em token; foco = {x,y,w,h} em frações da imagem original
export function aplicar(d, foco) {
  const c = ler();
  const jaEra = Boolean(d.metadata[CHAVE]);
  if (!jaEra) {
    d.metadata[CHAVE] = { image: { ...d.image }, grid: { dpi: d.grid.dpi, offset: { ...d.grid.offset } }, scale: { ...d.scale }, layer: d.layer };
  }
  const original = d.metadata[CHAVE].image.url;
  // GIF precisa continuar GIF: em PNG sobraria só o primeiro quadro
  const gif = d.metadata[CHAVE].image.mime === "image/gif" || /\.gif($|[?#])/i.test(original);
  const formato = gif ? "gif" : "png";
  if (foco) d.metadata[CHAVE].foco = foco;

  const gravidade = { top: "north", center: "center", attention: "auto" }[c.corte];
  const recorte = foco
    ? `c_crop,x_${foco.x.toFixed(4)},y_${foco.y.toFixed(4)},w_${foco.w.toFixed(4)},h_${foco.h.toFixed(4)}/c_scale,w_${RETRATO},h_${RETRATO}`
    : `c_fill,g_${gravidade},w_${RETRATO},h_${RETRATO}`;
  const moldura = btoa(new URL("./moldura2.png", import.meta.url).href).replace(/\+/g, "-").replace(/\//g, "_");
  const url = `https://res.cloudinary.com/${encodeURIComponent(c.nuvem)}/image/fetch/` +
    `${recorte}/r_max/c_pad,w_${MOLDURA},h_${MOLDURA},b_transparent/` +
    `l_fetch:${moldura}/fl_layer_apply/f_${formato}/${encodeURIComponent(original)}`;

  d.image = { url, mime: `image/${formato}`, width: MOLDURA, height: MOLDURA };
  if (!jaEra) {
    d.grid = { dpi: MOLDURA / c.tamanho, offset: { x: MOLDURA / 2, y: MOLDURA / 2 } };
    d.scale = { x: 1, y: 1 };
    d.layer = "CHARACTER";
  }
}

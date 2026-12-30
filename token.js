import { ler } from "./config.js";

export const CHAVE = "token-auto/original";
export const MOLDURA = 256;
export const RETRATO = 224;
// teto do token gerado; GIF fica menor porque o Cloudinary limita o tamanho das animações
const MAXIMO = 1024;
const MAXIMO_GIF = 512;

// lado do token a partir dos pixels que o recorte tem na imagem de origem
export function ladoDoToken(nativo, gif) {
  const teto = gif ? MAXIMO_GIF : MAXIMO;
  return Math.min(Math.max(Math.round(nativo * MOLDURA / RETRATO) || MOLDURA, MOLDURA), teto);
}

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

  // usa os pixels que a imagem tem no recorte, sem passar do teto nem ficar abaixo do padrão antigo
  const { width, height } = d.metadata[CHAVE].image;
  const area = d.metadata[CHAVE].foco;
  const nativo = area ? area.w * width : Math.min(width, height);
  const lado = ladoDoToken(nativo, gif);
  const retrato = Math.round(lado * RETRATO / MOLDURA);

  const gravidade = { top: "north", center: "center", attention: "auto" }[c.corte];
  const recorte = foco
    ? `c_crop,x_${foco.x.toFixed(4)},y_${foco.y.toFixed(4)},w_${foco.w.toFixed(4)},h_${foco.h.toFixed(4)}/c_scale,w_${retrato},h_${retrato}`
    : `c_fill,g_${gravidade},w_${retrato},h_${retrato}`;
  const moldura = btoa(new URL("./moldura2.png", import.meta.url).href).replace(/\+/g, "-").replace(/\//g, "_");
  const url = `https://res.cloudinary.com/${encodeURIComponent(c.nuvem)}/image/fetch/` +
    `${recorte}/r_max/c_pad,w_${lado},h_${lado},b_transparent/` +
    `l_fetch:${moldura}/c_scale,w_${lado}/fl_layer_apply/f_${formato}/${encodeURIComponent(original)}`;

  // reajuste de um token já criado: o grid acompanha o novo tamanho para ele não mudar na mesa
  if (jaEra) {
    const k = lado / d.image.width;
    d.grid = { dpi: d.grid.dpi * k, offset: { x: d.grid.offset.x * k, y: d.grid.offset.y * k } };
  }
  d.image = { url, mime: `image/${formato}`, width: lado, height: lado };
  if (!jaEra) {
    d.grid = { dpi: lado / c.tamanho, offset: { x: lado / 2, y: lado / 2 } };
    d.scale = { x: 1, y: 1 };
    d.layer = "CHARACTER";
  }
}

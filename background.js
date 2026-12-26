import OBR, { isImage } from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { ler } from "./config.js";

const CHAVE = "token-auto/original";
const ANEL = "token-auto/anel";
const MOLDURA = 256;
const RETRATO = 224;

async function criarTokens(itens) {
  if (!itens.length) return;
  const c = ler();
  if (!c.nuvem) {
    await OBR.notification.show("Token Automático: preencha o Cloud name no painel da extensão.", "WARNING");
    return;
  }
  const moldura = btoa(new URL("./moldura2.png", import.meta.url).href).replace(/\+/g, "-").replace(/\//g, "_");
  const foco = { top: "north", center: "center", attention: "auto" }[c.corte];
  await OBR.scene.items.updateItems(itens.map((i) => i.id), (drafts) => {
    for (const d of drafts) {
      d.metadata[CHAVE] = { image: { ...d.image }, grid: { dpi: d.grid.dpi, offset: { ...d.grid.offset } }, scale: { ...d.scale }, layer: d.layer };
      // uma imagem só: retrato recortado com a moldura já desenhada por cima
      const url = `https://res.cloudinary.com/${encodeURIComponent(c.nuvem.trim())}/image/fetch/` +
        `c_fill,g_${foco},w_${RETRATO},h_${RETRATO}/r_max/c_pad,w_${MOLDURA},h_${MOLDURA},b_transparent/` +
        `l_fetch:${moldura}/fl_layer_apply/f_png/${encodeURIComponent(d.image.url)}`;
      d.image = { url, mime: "image/png", width: MOLDURA, height: MOLDURA };
      d.grid = { dpi: MOLDURA / c.tamanho, offset: { x: MOLDURA / 2, y: MOLDURA / 2 } };
      d.scale = { x: 1, y: 1 };
      d.layer = "CHARACTER";
    }
  });
}

async function desfazer(itens) {
  const ids = itens.map((i) => i.id);
  const aneis = await OBR.scene.items.getItems((i) => i.metadata[ANEL] && ids.includes(i.attachedTo));
  await OBR.scene.items.deleteItems(aneis.map((a) => a.id));
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const d of drafts) {
      Object.assign(d, d.metadata[CHAVE]);
      delete d.metadata[CHAVE];
    }
  });
}

OBR.onReady(() => {
  const icone = new URL("./icon.svg", import.meta.url).href;
  const imagem = { key: "type", value: "IMAGE" };
  OBR.contextMenu.create({
    id: "token-auto/criar",
    icons: [{ icon: icone, label: "Transformar em token", filter: { every: [imagem, { key: ["metadata", CHAVE], value: undefined }] } }],
    onClick: (ctx) => criarTokens(ctx.items),
  });
  OBR.contextMenu.create({
    id: "token-auto/desfazer",
    icons: [{ icon: icone, label: "Voltar à imagem original", filter: { every: [imagem, { key: ["metadata", CHAVE], value: undefined, operator: "!=" }] } }],
    onClick: (ctx) => desfazer(ctx.items),
  });

  let parar;
  async function observar(pronta) {
    parar?.();
    parar = undefined;
    if (!pronta) return;
    const atuais = await OBR.scene.items.getItems();
    const vistos = new Set(atuais.map((i) => i.id));
    parar = OBR.scene.items.onChange(async (itens) => {
      const novos = itens.filter((i) => !vistos.has(i.id));
      novos.forEach((i) => vistos.add(i.id));
      if (!ler().auto) return;
      // só quem inseriu processa, para não duplicar entre jogadores
      await criarTokens(novos.filter((i) =>
        isImage(i) && i.layer === "CHARACTER" && i.createdUserId === OBR.player.id && !i.metadata[CHAVE]));
    });
  }
  OBR.scene.onReadyChange(observar);
  OBR.scene.isReady().then(observar);
});

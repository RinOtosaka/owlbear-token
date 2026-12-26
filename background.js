import OBR, { buildImage, isImage } from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { ler } from "./config.js";

const CHAVE = "token-auto/original";
const ANEL = "token-auto/anel";
const LADO = 280;
// medidas de moldura.png, em pixels
const MOLDURA = 256;
const FURO = 214;
const CENTRO = { x: 127, y: 126 };

async function criarTokens(itens) {
  if (!itens.length) return;
  const c = ler();
  await OBR.scene.items.updateItems(itens.map((i) => i.id), (drafts) => {
    for (const d of drafts) {
      d.metadata[CHAVE] = { image: { ...d.image }, grid: { dpi: d.grid.dpi, offset: { ...d.grid.offset } }, scale: { ...d.scale }, layer: d.layer };
      const url = "https://wsrv.nl/?url=" + encodeURIComponent(d.image.url) +
        `&w=${LADO}&h=${LADO}&fit=cover&a=${c.corte}&mask=circle&output=png`;
      d.image = { url, mime: "image/png", width: LADO, height: LADO };
      d.grid = { dpi: (LADO * MOLDURA) / ((FURO + 4) * c.tamanho), offset: { x: LADO / 2, y: LADO / 2 } };
      d.scale = { x: 1, y: 1 };
      d.layer = "CHARACTER";
    }
  });

  const atuais = await OBR.scene.items.getItems(itens.map((i) => i.id));
  const url = new URL("./moldura.png", import.meta.url).href;
  await OBR.scene.items.addItems(atuais.map((i) =>
    buildImage(
      { url, mime: "image/png", width: MOLDURA, height: MOLDURA },
      { dpi: MOLDURA / c.tamanho, offset: CENTRO }
    )
      .position(i.position).rotation(i.rotation)
      .attachedTo(i.id).layer("CHARACTER").locked(true).disableHit(true)
      .zIndex(i.zIndex + 0.5).disableAutoZIndex(true)
      .visible(i.visible)
      .metadata({ [ANEL]: true })
      .build()
  ));
}

// mantém cada moldura logo acima da sua imagem, na mesma camada
async function alinhar(itens, todos) {
  const porId = new Map(itens.map((i) => [i.id, i]));
  const soltas = itens.filter((a) => {
    const dono = porId.get(a.attachedTo);
    return a.metadata[ANEL] && dono && (todos || dono.lastModifiedUserId === OBR.player.id) &&
      (a.layer !== dono.layer || a.zIndex !== dono.zIndex + 0.5);
  });
  if (!soltas.length) return;
  await OBR.scene.items.updateItems(soltas.map((a) => a.id), (drafts) => {
    for (const d of drafts) {
      const dono = porId.get(d.attachedTo);
      d.layer = dono.layer;
      d.zIndex = dono.zIndex + 0.5;
      d.disableAutoZIndex = true;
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
    await alinhar(atuais, true);
    parar = OBR.scene.items.onChange(async (itens) => {
      const novos = itens.filter((i) => !vistos.has(i.id));
      novos.forEach((i) => vistos.add(i.id));
      await alinhar(itens, false);
      if (!ler().auto) return;
      // só quem inseriu processa, para não duplicar entre jogadores
      await criarTokens(novos.filter((i) =>
        isImage(i) && i.layer === "CHARACTER" && i.createdUserId === OBR.player.id && !i.metadata[CHAVE]));
    });
  }
  OBR.scene.onReadyChange(observar);
  OBR.scene.isReady().then(observar);
});

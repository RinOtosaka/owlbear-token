import OBR, { isImage } from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { ler } from "./config.js";
import { aplicar, CHAVE } from "./token.js";

const ANEL = "token-auto/anel";

async function criarTokens(itens) {
  if (!itens.length) return;
  try {
    await OBR.scene.items.updateItems(itens.map((i) => i.id), (ds) => ds.forEach((d) => aplicar(d)));
  } catch {
    await OBR.notification.show("Sem permissão para alterar este token.", "ERROR");
  }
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
  const icone = new URL("./token.svg", import.meta.url).href;
  const imagem = { key: "type", value: "IMAGE" };
  const foraDoMapa = { key: "layer", value: "MAP", operator: "!=" };
  OBR.contextMenu.create({
    id: "token-auto/criar",
    icons: [{ icon: icone, label: "Transformar em token", filter: { every: [imagem, foraDoMapa, { key: ["metadata", CHAVE], value: undefined }] } }],
    onClick: (ctx) => criarTokens(ctx.items),
  });
  OBR.contextMenu.create({
    id: "token-auto/desfazer",
    icons: [{ icon: icone, label: "Voltar à imagem original", filter: { every: [imagem, { key: ["metadata", CHAVE], value: undefined, operator: "!=" }] } }],
    onClick: (ctx) => desfazer(ctx.items),
  });

  OBR.contextMenu.create({
    id: "token-auto/ajustar",
    icons: [{ icon: icone, label: "Ajustar enquadramento", filter: { every: [imagem, foraDoMapa], max: 1 } }],
    onClick: (ctx) => OBR.modal.open({
      id: "token-auto/ajustar",
      url: new URL("./ajustar.html?id=" + encodeURIComponent(ctx.items[0].id), import.meta.url).href,
      width: 320,
      height: 440,
    }),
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

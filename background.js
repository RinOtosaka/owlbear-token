import OBR, { isImage } from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { ler } from "./config.js";
import { aplicar, CHAVE } from "./token.js";

const ANEL = "token-auto/anel";

// confere no próprio arquivo se é GIF: o tipo informado pelo item nem sempre está certo
async function quaisSaoGif(urls) {
  const gifs = new Set();
  await Promise.all(urls.map(async (url) => {
    try {
      const inicio = (await (await fetch(url)).blob()).slice(0, 3);
      if ((await inicio.text()) === "GIF") gifs.add(url);
    } catch {} // sem acesso ao arquivo: vale o tipo informado
  }));
  return gifs;
}

// o que cada token era antes da última mudança, para perceber o "substituir imagem"
const tokens = new Map();
function lembrar(i) {
  const original = i.metadata[CHAVE]?.image.url;
  if (original) tokens.set(i.id, { original, url: i.image.url, grid: i.grid, scale: i.scale });
  else tokens.delete(i.id);
}

// devolve os tokens que receberam outra imagem (feita por este jogador)
function substituidos(itens) {
  const trocados = [];
  for (const i of itens) {
    const antes = tokens.get(i.id);
    // imagem diferente da do token e da original: não é ajuste nem "voltar à original"
    const trocou = antes && isImage(i) && i.image.url !== antes.url && i.image.url !== antes.original
      && !i.image.url.startsWith("https://res.cloudinary.com/");
    if (trocou && i.lastModifiedUserId === OBR.player.id) trocados.push({ id: i.id, antes });
    if (isImage(i)) lembrar(i);
  }
  return trocados;
}

async function refazer(trocados) {
  if (!trocados.length) return;
  const antes = new Map(trocados.map((t) => [t.id, t.antes]));
  try {
    const novas = (await OBR.scene.items.getItems([...antes.keys()])).map((i) => i.image.url);
    const gifs = await quaisSaoGif(novas);
    await OBR.scene.items.updateItems([...antes.keys()], (ds) => ds.forEach((d) => {
      if (gifs.has(d.image.url)) d.image.mime = "image/gif";
      delete d.metadata[CHAVE]; // a imagem nova passa a ser a original
      aplicar(d);
      // mantém o tamanho que o token tinha no mapa
      d.grid = antes.get(d.id).grid;
      d.scale = antes.get(d.id).scale;
    }));
  } catch {
    await OBR.notification.show("Sem permissão para alterar este token.", "ERROR");
  }
}

async function criarTokens(itens) {
  if (!itens.length) return;
  try {
    const gifs = await quaisSaoGif(itens.map((i) => i.image.url));
    await OBR.scene.items.updateItems(itens.map((i) => i.id), (ds) => ds.forEach((d) => {
      if (gifs.has(d.image.url)) d.image.mime = "image/gif";
      aplicar(d);
    }));
  } catch {
    await OBR.notification.show("Sem permissão para alterar este token.", "ERROR");
  }
}

// tira o token (com o que está preso nele) e põe de volta, para o Owlbear carregar o GIF do zero
async function reproduzir(itens) {
  let todos = [], tirou = false;
  try {
    todos = await OBR.scene.items.getItemAttachments(itens.map((i) => i.id));
    await OBR.scene.items.deleteItems(todos.map((i) => i.id));
    tirou = true;
    await new Promise((r) => setTimeout(r, 200));
    await OBR.scene.items.addItems(todos);
  } catch (erro) {
    console.error(erro);
    await OBR.notification.show(tirou ? "O token não voltou. Desfaça com Ctrl+Z." : "Sem permissão para alterar este token.", "ERROR");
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

  OBR.contextMenu.create({
    id: "token-auto/reproduzir",
    icons: [{ icon: icone, label: "Reproduzir GIF", filter: { every: [imagem, { key: ["image", "mime"], value: "image/gif" }] } }],
    onClick: (ctx) => reproduzir(ctx.items),
  });

  OBR.contextMenu.create({
    id: "token-auto/ajustar",
    icons: [{ icon: icone, label: "Ajustar enquadramento", filter: { every: [imagem], max: 1 } }],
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
    tokens.clear();
    atuais.filter(isImage).forEach(lembrar);
    parar = OBR.scene.items.onChange(async (itens) => {
      const novos = itens.filter((i) => !vistos.has(i.id));
      novos.forEach((i) => vistos.add(i.id));
      await refazer(substituidos(itens));
      if (!ler().auto) return;
      // só quem inseriu processa, para não duplicar entre jogadores
      await criarTokens(novos.filter((i) =>
        isImage(i) && i.layer === "CHARACTER" && i.createdUserId === OBR.player.id && !i.metadata[CHAVE]));
    });
  }
  OBR.scene.onReadyChange(observar);
  OBR.scene.isReady().then(observar);
});

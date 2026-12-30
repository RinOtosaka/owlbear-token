import OBR, { applyState, needsApply, reframe, snapshot, wasReplaced } from "./shared.js?v=12";
import { conferirGif } from "./gif.js";

const seen = new Map(); // última imagem de cada token
let isGM = false;

// Diagnóstico temporário: registra no console cada mudança de imagem ou tamanho
const logged = new Map();
function log(item) {
  const { url, width, height } = item.image;
  const line = JSON.stringify({
    nome: item.name, img: url.slice(-25), width, height,
    dpi: item.grid.dpi, offset: item.grid.offset, scale: item.scale,
    moldura: "token-auto/original" in item.metadata,
  });
  if (logged.get(item.id) !== line) console.log("[hp-image]", line);
  logged.set(item.id, line);
}

// O Owl Trackers não redesenha quando só o tamanho da imagem muda. Depois da troca,
// um deslocamento invisível no offset faz ele recalcular posição e tamanho das barras.
async function redesenharBarras(ids) {
  await new Promise((pronto) => setTimeout(pronto, 600)); // espera o desenho anterior terminar
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const { grid } of drafts) grid.offset.x += 0.01;
  });
}

async function sync(items) {
  const images = items.filter((i) => i.type === "IMAGE");
  images.forEach(log);
  // sem await: conferir o GIF não atrasa as outras trocas
  images.filter((i) => i.lastModifiedUserId === OBR.player.id)
    .forEach((i) => conferirGif(OBR, i).catch(console.error));
  // Replace Image: só quem trocou processa
  const replaced = new Map(images
    .filter((i) => i.lastModifiedUserId === OBR.player.id && wasReplaced(i, seen.get(i.id)))
    .map((i) => [i.id, seen.get(i.id)]));
  for (const i of images) seen.set(i.id, snapshot(i));
  if (replaced.size) {
    await OBR.scene.items.updateItems([...replaced.keys()], (drafts) => {
      for (const item of drafts) reframe(item, replaced.get(item.id));
    });
    redesenharBarras([...replaced.keys()]); // sem await: não atrasa a troca pela vida
  }

  // Troca pela vida: o mestre cuida de tudo. Sem mestre na sala, cada jogador
  // cuida só dos tokens que ele mesmo alterou (evita dois navegadores trocando juntos)
  let pending = images.filter(needsApply);
  if (!isGM) {
    const others = await OBR.party.getPlayers();
    if (others.some((p) => p.role === "GM")) return;
    pending = pending.filter((i) => i.lastModifiedUserId === OBR.player.id);
  }
  const ids = pending.map((i) => i.id);
  if (ids.length === 0) return;

  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const item of drafts) applyState(item);
  });
}

OBR.onReady(async () => {
  isGM = (await OBR.player.getRole()) === "GM";
  OBR.scene.items.onChange(sync);
  const start = async (ready) => {
    if (ready) await sync(await OBR.scene.items.getItems());
  };
  OBR.scene.onReadyChange(start);
  await start(await OBR.scene.isReady());
});

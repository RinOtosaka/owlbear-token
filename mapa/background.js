import OBR, { isImage } from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { ler } from "./config.js";
import { ajustarAuto, alinhar, redimensionar, CHAVE, CENTRO } from "./mapa.js";

OBR.onReady(() => {
  const icone = new URL("./icon.svg", import.meta.url).href;
  const mapa = [{ key: "type", value: "IMAGE" }, { key: "layer", value: "MAP" }];
  const menu = (id, label, onClick, filtro = {}) =>
    OBR.contextMenu.create({ id: "mapa-grid/" + id, icons: [{ icon: icone, label, filter: { every: mapa, ...filtro } }], onClick });

  menu("auto", "Ajustar ao grid", async (ctx) => { for (const i of ctx.items) await ajustarAuto(i); });
  menu("linhas", "Alinhar pelo grid desenhado", async (ctx) => { for (const i of ctx.items) await ajustarAuto(i, true); });
  menu("manual", "Informar quadrados", (ctx) => OBR.modal.open({
    id: "mapa-grid/manual",
    url: new URL("./ajustar.html?id=" + encodeURIComponent(ctx.items[0].id), import.meta.url).href,
    width: 300, height: 240,
  }), { max: 1 });
  menu("paredes", "Paredes (Smoke & Spectre)", (ctx) => OBR.modal.open({
    id: "mapa-grid/paredes",
    url: new URL("./paredes.html?v=4&id=" + encodeURIComponent(ctx.items[0].id), import.meta.url).href,
    fullScreen: true,
  }), { max: 1, roles: ["GM"] });
  const cada = (fn) => async (ctx) => { for (const i of ctx.items) await fn(i); };
  menu("centro", "Centralizar no grid", cada((i) => alinhar(i, true)));
  menu("topo", "Alinhar pelo topo", cada((i) => alinhar(i, false)),
    { every: [...mapa, { key: ["metadata", CENTRO], value: true }] });
  menu("mais", "Aumentar 1 quadrado", cada((i) => redimensionar(i, 1)));
  menu("menos", "Diminuir 1 quadrado", cada((i) => redimensionar(i, -1)));
  menu("desfazer", "Desfazer ajuste", (ctx) => OBR.scene.items.updateItems(ctx.items.map((i) => i.id), (ds) => ds.forEach((d) => {
    Object.assign(d, d.metadata[CHAVE]);
    delete d.metadata[CHAVE];
    delete d.metadata[CENTRO];
  })), { every: [...mapa, { key: ["metadata", CHAVE], value: undefined, operator: "!=" }] });

  let parar;
  async function observar(pronta) {
    parar?.();
    parar = undefined;
    if (!pronta) return;
    const vistos = new Set((await OBR.scene.items.getItems()).map((i) => i.id));
    parar = OBR.scene.items.onChange(async (itens) => {
      const novos = itens.filter((i) => !vistos.has(i.id));
      novos.forEach((i) => vistos.add(i.id));
      if (!ler().auto) return;
      for (const i of novos) {
        if (isImage(i) && i.layer === "MAP" && i.createdUserId === OBR.player.id && !i.metadata[CHAVE]) await ajustarAuto(i);
      }
    });
  }
  OBR.scene.onReadyChange(observar);
  OBR.scene.isReady().then(observar);
});

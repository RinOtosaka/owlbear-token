// O Cloudinary gera o GIF só no primeiro pedido e pode falhar (grande demais ou demorado).
// Quem fez a troca confere se a imagem abre; se não abrir, troca por uma versão menor.
// A URL nova faz todos os jogadores carregarem de novo.
const MENORES = [384, 256];
const conferidas = new Set();

const abre = (url) => new Promise((pronto) => {
  const img = new Image();
  const fim = (ok) => { clearTimeout(limite); img.onload = img.onerror = null; pronto(ok); };
  const limite = setTimeout(() => fim(false), 30000);
  img.onload = () => fim(true);
  img.onerror = () => fim(false);
  img.src = url;
});

export const reduzir = (url, lado) => {
  const retrato = lado * 7 / 8;
  return url
    .replace(/(c_fill,g_[a-z]+|c_scale),w_\d+,h_\d+\/r_max/, `$1,w_${retrato},h_${retrato}/r_max`)
    .replace(/c_pad,w_\d+,h_\d+/, `c_pad,w_${lado},h_${lado}`)
    .replace(/c_scale,w_\d+\/fl_layer_apply/, `c_scale,w_${lado}/fl_layer_apply`);
};

export async function conferirGif(OBR, item) {
  const { url, width } = item.image;
  if (!url.includes("/image/fetch/") || !url.includes("/f_gif/") || conferidas.has(url)) return;
  conferidas.add(url);
  if (await abre(url)) return;
  const lado = MENORES.find((n) => n < width);
  if (!lado) {
    await OBR.notification.show(`Não consegui gerar o GIF de "${item.name}". Tente um arquivo menor.`, "ERROR");
    return;
  }
  await OBR.scene.items.updateItems([item.id], (drafts) => {
    for (const d of drafts) {
      if (d.image.url !== url) continue; // já trocou de imagem enquanto carregava
      const k = lado / d.image.width;
      d.image = { ...d.image, url: reduzir(url, lado), width: lado, height: lado };
      d.grid = { dpi: d.grid.dpi * k, offset: { x: lado / 2, y: lado / 2 } };
    }
  });
}

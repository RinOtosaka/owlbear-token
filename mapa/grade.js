// Descobre o tamanho do quadrado desenhado no mapa, procurando linhas que se repetem.

// lum: brilho de cada pixel. Retorna {periodo, faseX, faseY} em pixels, ou null.
export function detectar(lum, w, h) {
  const px = new Float64Array(w), py = new Float64Array(h);
  for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) {
    const v = lum[y * w + x];
    px[x] += Math.min(Math.abs(v - lum[y * w + x - 1]), 40); // limite: paredes não dominam
    py[y] += Math.min(Math.abs(v - lum[(y - 1) * w + x]), 40);
  }
  for (const p of [px, py]) {
    const media = p.reduce((a, b) => a + b, 0) / p.length;
    for (let i = 0; i < p.length; i++) p[i] = i ? p[i] - media : 0;
  }
  const onda = (p, T) => {
    let re = 0, im = 0;
    for (let i = 0; i < p.length; i++) {
      const a = (2 * Math.PI * i) / T;
      re += p[i] * Math.cos(a); im += p[i] * Math.sin(a);
    }
    const norma = p.reduce((s, v) => s + Math.abs(v), 0) || 1;
    return { f: Math.hypot(re, im) / norma, fase: (((Math.atan2(im, re) / (2 * Math.PI)) * T) + T) % T };
  };
  const max = Math.min(400, Math.min(w, h) / 4);
  const lista = [];
  for (let T = 20; T <= max; T += (T * T) / (8 * Math.max(w, h))) {
    lista.push({ T, f: onda(px, T).f + onda(py, T).f });
  }
  if (!lista.length) return null;
  const topo = Math.max(...lista.map((c) => c.f));
  const mediana = lista.map((c) => c.f).sort((a, b) => a - b)[lista.length >> 1];
  if (topo < 0.15 || topo < mediana * 5) return null; // sem grade clara
  // metades e terços do quadrado também pontuam: fica com o MAIOR período forte
  let i = lista.findLastIndex((c) => c.f >= topo * 0.55);
  while (lista[i - 1]?.f > lista[i].f) i--; // sobe até o pico
  while (lista[i + 1]?.f > lista[i].f) i++;
  let melhor = lista[i];
  const passo = (melhor.T * melhor.T) / (8 * Math.max(w, h));
  for (let T = melhor.T - passo; T <= melhor.T + passo; T += passo / 20) { // refino
    const f = onda(px, T).f + onda(py, T).f;
    if (f > melhor.f) melhor = { T, f };
  }
  return { periodo: melhor.T, faseX: onda(px, melhor.T).fase, faseY: onda(py, melhor.T).fase };
}

export async function abrir(url) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  return img;
}

// largura = largura que o Owlbear registrou para a imagem
export async function detectarImagem(url, largura, nuvem) {
  let img;
  try { img = await abrir(url); }
  catch { img = await abrir(`https://res.cloudinary.com/${nuvem}/image/fetch/f_auto/${encodeURIComponent(url)}`); }
  const k = Math.min(1, 4096 / Math.max(img.width, img.height));
  const w = Math.round(img.width * k), h = Math.round(img.height * k);
  const tela = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) lum[i] = 0.3 * d[i * 4] + 0.6 * d[i * 4 + 1] + 0.1 * d[i * 4 + 2];
  const r = detectar(lum, w, h);
  if (!r) return null;
  const e = largura / w;
  return { periodo: r.periodo * e, faseX: r.faseX * e, faseY: r.faseY * e };
}

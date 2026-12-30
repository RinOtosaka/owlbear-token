// Detecção e edição de paredes. Segmento = [x1, y1, x2, y2, tipo]  (0 manual, 1 detectado, 2 porta, 3 clicado)

// marca os pixels parecidos com alguma das cores; sem cores, os pixels escuros
export function mascara(rgba, w, h, cores, tol) {
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    if (rgba[i * 4 + 3] < 128) continue;
    m[i] = cores.length
      ? +cores.some((c) => Math.hypot(r - c[0], g - c[1], b - c[2]) <= tol)
      : +(0.3 * r + 0.6 * g + 0.1 * b <= tol);
  }
  return m;
}

// erosão (todos) ou dilatação (algum) numa janela de raio r
function janela(m, w, h, r, todos) {
  const s = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    s[(y + 1) * (w + 1) + x + 1] = m[y * w + x] + s[y * (w + 1) + x + 1] + s[(y + 1) * (w + 1) + x] - s[y * (w + 1) + x];
  const o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = Math.max(0, x - r), b = Math.min(w, x + r + 1), c = Math.max(0, y - r), d = Math.min(h, y + r + 1);
    const n = s[d * (w + 1) + b] - s[c * (w + 1) + b] - s[d * (w + 1) + a] + s[c * (w + 1) + a];
    o[y * w + x] = +(todos ? n === (b - a) * (d - c) : n > 0);
  }
  return o;
}

// tira traços finos (linhas do grid, textos)
export const afinar = (m, w, h, r) => (r ? janela(janela(m, w, h, r, true), w, h, r, false) : m);

// fecha falhas da textura
export const fechar = (m, w, h, r) => (r ? janela(janela(m, w, h, r, false), w, h, r, true) : m);

// suaviza a textura antes de comparar cores
export function borrar(rgba, w, h, r = 1) {
  const o = new Uint8ClampedArray(rgba.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let R = 0, G = 0, B = 0, n = 0;
    for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++)
      for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) {
        const p = (j * w + i) * 4;
        R += rgba[p]; G += rgba[p + 1]; B += rgba[p + 2]; n++;
      }
    o.set([R / n, G / n, B / n, rgba[(y * w + x) * 4 + 3]], (y * w + x) * 4);
  }
  return o;
}

// cores em volta do ponto clicado
export function amostras(rgba, w, h, x, y, r = 4) {
  const cores = [];
  for (let j = -r; j <= r; j += r) for (let i = -r; i <= r; i += r) {
    const p = (Math.min(h - 1, Math.max(0, y + j)) * w + Math.min(w - 1, Math.max(0, x + i))) * 4;
    const c = [rgba[p], rgba[p + 1], rgba[p + 2]];
    // só o que se parece com o ponto clicado (ignora o chão ao lado de paredes finas)
    const q = (y * w + x) * 4;
    if (Math.hypot(c[0] - rgba[q], c[1] - rgba[q + 1], c[2] - rgba[q + 2]) < 45) cores.push(c);
  }
  return cores;
}

// só a mancha ligada ao ponto clicado
export function regiao(m, w, x, y) {
  const o = new Uint8Array(m.length), pilha = [y * w + x];
  while (pilha.length) {
    const p = pilha.pop();
    if (p < 0 || p >= m.length || !m[p] || o[p]) continue;
    o[p] = 1;
    if (p % w) pilha.push(p - 1);
    if (p % w < w - 1) pilha.push(p + 1);
    pilha.push(p - w, p + w);
  }
  return o;
}

// objetos são manchas pequenas, ou compactas (mesa, pedra, poço); paredes são compridas ou vazadas
export function semObjetos(m, w, h, min) {
  const o = m.slice(), visto = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) {
    if (!o[i] || visto[i]) continue;
    const pilha = [i], grupo = [];
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    visto[i] = 1;
    while (pilha.length) {
      const p = pilha.pop(), x = p % w, y = (p - x) / w;
      grupo.push(p);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      // inclui diagonais, para paredes curvas finas não se partirem
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, q = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && m[q] && !visto[q]) { visto[q] = 1; pilha.push(q); }
      }
    }
    const lado = Math.max(x1 - x0, y1 - y0) + 1;
    const cheio = grupo.length / ((x1 - x0 + 1) * (y1 - y0 + 1));
    if (lado < min || (cheio > 0.55 && lado < min * 2)) for (const p of grupo) o[p] = 0;
  }
  return o;
}

export function simplificar(p, eps) {
  if (p.length < 3) return p;
  const [ax, ay] = p[0], [bx, by] = p[p.length - 1], dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy);
  let longe = 0, onde = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = n ? Math.abs(dy * (p[i][0] - ax) - dx * (p[i][1] - ay)) / n : Math.hypot(p[i][0] - ax, p[i][1] - ay);
    if (d > longe) { longe = d; onde = i; }
  }
  if (longe <= eps) return [p[0], p[p.length - 1]];
  return [...simplificar(p.slice(0, onde + 1), eps).slice(0, -1), ...simplificar(p.slice(onde), eps)];
}

// contorno das áreas marcadas (a borda da imagem não vira parede)
export function contornos(m, w, h, eps = 1.5) {
  const saidas = new Map(), W = w + 1;
  const aresta = (a, b) => (saidas.get(a) ?? saidas.set(a, []).get(a)).push(b);
  const cheio = (x, y) => x < 0 || y < 0 || x >= w || y >= h || m[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y * w + x]) continue;
    const a = y * W + x, b = a + 1, c = b + W, d = a + W;
    if (!cheio(x, y - 1)) aresta(a, b);
    if (!cheio(x + 1, y)) aresta(b, c);
    if (!cheio(x, y + 1)) aresta(c, d);
    if (!cheio(x - 1, y)) aresta(d, a);
  }
  const entradas = new Set([...saidas.values()].flat()), segs = [];
  // primeiro os caminhos abertos, depois os ciclos
  const inicios = [...saidas.keys()].sort((a, b) => entradas.has(a) - entradas.has(b));
  for (const inicio of inicios) {
    while (saidas.get(inicio)?.length) {
      const caminho = [inicio];
      for (let p = inicio; saidas.get(p)?.length; ) caminho.push((p = saidas.get(p).pop()));
      const pts = caminho.map((p) => [p % W, Math.floor(p / W)]);
      // ciclo: divide ao meio para o simplificador ter duas pontas diferentes
      const meio = pts.length >> 1;
      const s = [...simplificar(pts.slice(0, meio + 1), eps).slice(0, -1), ...simplificar(pts.slice(meio), eps)];
      for (let i = 1; i < s.length; i++) segs.push([...s[i - 1], ...s[i], 1]);
    }
  }
  return segs;
}

// remove o que estiver dentro do retângulo, cortando os segmentos que atravessam
export function cortar(segs, x0, y0, x1, y1) {
  return segs.flatMap(([ax, ay, bx, by, tipo]) => {
    const dx = bx - ax, dy = by - ay;
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
      if (p === 0) { if (q < 0) return [[ax, ay, bx, by, tipo]]; continue; }
      if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p);
    }
    if (t0 >= t1) return [[ax, ay, bx, by, tipo]];
    const em = (t) => [ax + dx * t, ay + dy * t];
    const sobra = [];
    if (t0 > 0.001) sobra.push([ax, ay, ...em(t0), tipo]);
    if (t1 < 0.999) sobra.push([...em(t1), bx, by, tipo]);
    return sobra;
  });
}

// junta segmentos seguidos numa linha só (menos itens na cena); portas ficam separadas
export function juntar(segs) {
  const linhas = [];
  for (const [ax, ay, bx, by, tipo] of segs) {
    const u = linhas[linhas.length - 1], fim = u?.pts[u.pts.length - 1];
    const porta = tipo === 2;
    if (u && !porta && !u.porta && u.pts.length < 100 && Math.hypot(fim[0] - ax, fim[1] - ay) < 0.01) u.pts.push([bx, by]);
    else linhas.push({ porta, pts: [[ax, ay], [bx, by]] });
  }
  return linhas;
}

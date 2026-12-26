// Movimento da página cinema, sem bibliotecas. Liga pelos atributos do HTML e devolve a função que desliga tudo.
export function startCinema(raiz) {
  const fim = new AbortController(), vigias = [];
  let vivoGeral = true;
  raiz.classList.add("js");
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const todos = (sel, base = raiz) => [...base.querySelectorAll(sel)];
  const lim = (n) => Math.min(1, Math.max(0, n));
  const largo = matchMedia("(min-width: 900px)");
  const naTela = (el, cb, margem = "0px") => { const v = new IntersectionObserver((itens) => itens.forEach((i) => cb(i.isIntersecting, el)), { rootMargin: margem }); v.observe(el); vigias.push(v); };

  // Enfeites que se mexem sozinhos só gastam bateria enquanto aparecem.
  todos(".malha, .papeis").forEach((el) => naTela(el, (sim) => el.classList.toggle("vista", sim)));

  // Cena por etapas: data-cena="etapa:ms,etapa:ms" data-final="etapa"; os filhos com data-em="etapa etapa" ligam e desligam.
  todos("[data-cena]").forEach((cena) => {
    const etapas = cena.dataset.cena.split(",").map((p) => { const [nome, ms] = p.trim().split(":"); return { nome, ms: Number(ms) || 1000 }; });
    const partes = todos("[data-em]", cena);
    let i = -1, relogio = 0, vista = false;
    const mostrar = (nome) => {
      cena.dataset.etapa = nome;
      partes.forEach((p) => p.classList.toggle("ligado", p.dataset.em.split(" ").includes(nome)));
      cena.dispatchEvent(new CustomEvent("etapa", { bubbles: true, detail: nome }));
    };
    const andar = () => { if (!vivoGeral) return; i = (i + 1) % etapas.length; mostrar(etapas[i].nome); relogio = setTimeout(andar, etapas[i].ms); };
    if (calmo) return mostrar(cena.dataset.final || etapas.at(-1).nome);
    mostrar(etapas[0].nome);
    naTela(cena, (dentro) => { if (dentro === vista) return; vista = dentro; clearTimeout(relogio); if (dentro) { i = -1; andar(); } });
  });

  todos(".acende").forEach((el) => naTela(el, (dentro) => dentro && el.classList.add("visto"), "0px 0px -18% 0px"));

  // Passos: as telas de cada passo vão para o aparelho fixo.
  const passos = todos(".passos").map((bloco) => {
    const itens = todos(".passo", bloco), palco = bloco.querySelector(".passos__palco");
    const molde = bloco.querySelector(".aparelho");
    if (!palco || !molde) return null;
    const fixo = molde.cloneNode(true), vidro = fixo.querySelector(".vidro");
    vidro.replaceChildren(...itens.map((p, n) => { const img = p.querySelector(".aparelho img").cloneNode(); img.dataset.em = n; img.alt = ""; return img; }));
    fixo.setAttribute("aria-hidden", "true"); palco.replaceChildren(fixo);
    return { bloco, itens, telas: [...vidro.children], ativo: -1 };
  }).filter(Boolean);

  const frases = calmo ? [] : todos(".frase").map((bloco) => ({ bloco, palavras: todos(".pal", bloco) }));

  const trilhos = calmo ? [] : todos(".trilho").map((bloco) => ({ bloco, fila: bloco.querySelector(".trilho__fila"), sobra: 0 }));
  const entradas = calmo ? [] : todos("[data-entra]"), inclinados = calmo ? [] : todos(".inclina, [data-avanca]");
  const medir = () => {
    trilhos.forEach((t) => {
      t.bloco.classList.toggle("preso", largo.matches);
      t.sobra = largo.matches ? Math.max(0, t.fila.scrollWidth - innerWidth) : 0;
      t.bloco.style.setProperty("--altura", `${innerHeight + t.sobra}px`);
      if (largo.matches && t.sobra < 40) t.bloco.classList.remove("preso");
    });
    pintar();
  };

  let pedido = 0;
  function pintar() {
    pedido = 0; if (!vivoGeral) return; const alt = innerHeight;
    entradas.forEach((el) => {
      if (el.classList.contains("chegou")) return;
      const r = el.getBoundingClientRect(); if (r.top > alt * 1.2) return;
      const p = lim((alt * .97 - (r.top - 46 * (1 - (Number(el.style.getPropertyValue("--p")) || 0)))) / (alt * .24));
      el.style.setProperty("--p", p.toFixed(3)); if (p === 1) el.classList.add("chegou");
    });
    inclinados.forEach((el) => { const r = el.getBoundingClientRect(); el.style.setProperty("--p", lim((alt - r.top) / (alt * .8)).toFixed(3)); });
    frases.forEach(({ bloco, palavras }) => {
      const r = bloco.getBoundingClientRect(); if (r.bottom < 0 || r.top > alt) return;
      const p = lim((alt * .35 - r.top) / (r.height - alt * .95)) * (palavras.length + 2);
      palavras.forEach((w, n) => { const q = lim((p - n) / 2); w.style.setProperty("--p", q.toFixed(3)); w.classList.toggle("chegou", q === 1); });
    });
    passos.forEach((s) => {
      const r = s.bloco.getBoundingClientRect(); s.bloco.style.setProperty("--p", lim((alt * .5 - r.top) / r.height).toFixed(4));
      let perto = 0, menor = Infinity;
      s.itens.forEach((p, n) => { const q = p.getBoundingClientRect(), d = Math.abs(q.top + q.height / 2 - alt / 2); if (d < menor) { menor = d; perto = n; } });
      if (perto === s.ativo) return; s.ativo = perto;
      s.itens.forEach((p, n) => p.classList.toggle("ativo", n === perto)); s.telas.forEach((t, n) => t.classList.toggle("ligado", n === perto));
    });
    trilhos.forEach((t) => { if (t.sobra) t.fila.style.setProperty("--x", `${-lim(-t.bloco.getBoundingClientRect().top / t.sobra) * t.sobra}px`); });
  }
  const pedir = () => { if (!pedido) pedido = requestAnimationFrame(pintar); };
  addEventListener("scroll", pedir, { passive: true, signal: fim.signal });
  let larguraAntes = innerWidth; // no celular a barra do navegador muda a altura: isso não deve remedir a página
  addEventListener("resize", () => { if (innerWidth !== larguraAntes || largo.matches) { larguraAntes = innerWidth; medir(); } }, { signal: fim.signal });
  addEventListener("load", medir, { signal: fim.signal }); document.fonts?.ready.then(medir); medir();

  if (matchMedia("(hover: hover)").matches) todos(".cartao").forEach((c) => c.addEventListener("pointermove", (e) => { const r = c.getBoundingClientRect(); c.style.setProperty("--mx", `${e.clientX - r.left}px`); c.style.setProperty("--my", `${e.clientY - r.top}px`); }, { signal: fim.signal }));

  // Campo de luz: grade de "horários" que respira em volta do alvo. Cada etapa em data-onda solta uma onda a partir dele.
  todos("canvas[data-campo]").forEach((tela) => {
    const alvo = raiz.querySelector(tela.dataset.campo), ctx = tela.getContext("2d"); if (!alvo) return;
    const cor = getComputedStyle(tela).getPropertyValue("--cor").trim(), luz = getComputedStyle(tela).getPropertyValue("--cor-luz").trim();
    let L, A, cx, cy, vivo = false, ultimo = 0, ondas = [];
    const PX = 38, PY = 20, sorte = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const ajustar = () => { const d = Math.min(devicePixelRatio || 1, 1.5), r = tela.getBoundingClientRect(), q = alvo.getBoundingClientRect(); L = r.width; A = r.height; tela.width = L * d; tela.height = A * d; ctx.setTransform(d, 0, 0, d, 0, 0); cx = q.left - r.left + q.width / 2; cy = q.top - r.top + q.height / 2; };
    const desenhar = (agora) => {
      ctx.clearRect(0, 0, L, A); ondas = ondas.filter((o) => agora - o < 2600);
      for (let x = 0, a = 0; x < L; x += PX, a++) for (let y = 0, b = 0; y < A; y += PY, b++) {
        const d = Math.hypot(x - cx, (y - cy) * 1.15), n = sorte(a, b);
        let f = Math.max(0, 1 - d / Math.max(520, L * .5)) * (.16 + .34 * (.5 + .5 * Math.sin(agora / 1400 + n * 6.3 - d / 130))) * (n > .3 ? 1 : .25);
        for (const o of ondas) { const t = (agora - o) / 2600, q = Math.abs(d - t * 1150); if (q < 90) f += (1 - q / 90) * (1 - t) * .75; }
        ctx.globalAlpha = Math.min(.9, .035 + f); ctx.fillStyle = f < .03 ? "#fff" : f > .5 ? luz : cor;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, 26, 9, 4) : ctx.rect(x, y, 26, 9); ctx.fill();
      }
    };
    const ciclo = (agora) => { if (!vivo || !vivoGeral) return; if (agora - ultimo > 40) { ultimo = agora; desenhar(agora); } requestAnimationFrame(ciclo); };
    ajustar(); desenhar(900); const medida = new ResizeObserver(() => { ajustar(); if (!vivo) desenhar(900); }); medida.observe(tela); vigias.push(medida);
    if (calmo) return;
    naTela(tela, (dentro) => { if (dentro && !vivo) { vivo = true; requestAnimationFrame(ciclo); } else if (!dentro) vivo = false; });
    const quais = (tela.dataset.onda || "").split(" "); alvo.addEventListener("etapa", (e) => { if (quais.includes(e.detail)) ondas.push(performance.now()); }, { signal: fim.signal });
  });

  return () => { vivoGeral = false; fim.abort(); vigias.forEach((v) => v.disconnect()); };
}

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = async (path) => (await readFile(new URL(`../src/${path}`, import.meta.url), "utf8")).replaceAll("\r\n", "\n");

test("no celular os cadastros começam fechados e no computador ficam abertos", async () => {
  const component = await source("components/app-shell/mobile-collapse.js");
  assert.match(component, /open \? "md:contents" : "hidden md:contents"/);
  assert.match(component, /aria-expanded=\{open\}/);
  for (const page of ["agenda", "clientes", "procedimentos", "profissionais", "produtos"]) {
    assert.match(await source(`app/dashboard/${page}/page.js`), /<MobileReveal key=[\s\S]+?<\/MobileReveal>/, page);
  }
  assert.match(await source("app/dashboard/agenda/page.js"), /defaultOpen=\{Boolean\(selectedClient \|\| selectedOpportunity/);
});

test("cartões e filtros mostram só o resumo até o toque", async () => {
  assert.match(await source("app/globals.css"), /@media \(max-width: 767px\) \{\n\s+\[data-mobile-open="false"\] \.mobile-more \{\n\s+display: none !important/);
  for (const page of ["agenda", "clientes", "bi"]) {
    const content = await source(`app/dashboard/${page}/page.js`);
    assert.match(content, /<MobileCardSummary label=/, page);
    assert.match(content, /className="mobile-more/, page);
  }
});

test("a etapa do CRM muda pelo cartão do celular, e perda pede o motivo", async () => {
  const board = await source("components/crm/crm-board.js");
  assert.match(board, /onMove\(item, event\.target\.value\)/);
  assert.match(board, /stage\.tipo === "lost"\) \{\n\s+setMovedTo\(""\);\n\s+setSelectedId\(item\.id\)/);
});

test("a cor da clínica é escolhida na tela e mantém o nome do campo", async () => {
  const field = await source("app/dashboard/configuracoes/color-field.js");
  assert.match(field, /type="color"/);
  assert.match(field, /name=\{name\}/);
  const page = await source("app/dashboard/configuracoes/page.js");
  for (const name of ["primary_color", "accent_color"]) assert.match(page, new RegExp(`<ColorField [^>]*name="${name}"`));
});

test("no site, o dedo usa a rolagem nativa do aparelho", async () => {
  const hook = await source("app/c/[slug]/use-auto-carousel.js");
  assert.match(hook, /onPointerDown\(event\) \{\n\s+if \(event\.pointerType !== "mouse"/);
  const css = await source("app/globals.css");
  assert.doesNotMatch(css, /touch-action: pan-y/);
  assert.doesNotMatch(css, /public-services-marquee/);
  for (const file of ["services-section", "store-cart"]) {
    const content = await source(`app/c/[slug]/${file}.js`);
    assert.match(content, /useAutoCarousel\(\{/, file);
    assert.doesNotMatch(content, /setPointerCapture/, file);
  }
});

test("a loja completa mostra duas colunas no celular", async () => {
  assert.match(await source("app/c/[slug]/store-cart.js"), /grid grid-cols-2 items-stretch gap-3/);
});

test("a equipe do site fica em duas colunas, com o último sozinho no centro", async () => {
  const page = await source("app/c/[slug]/page.js");
  assert.match(page, /mt-8 grid grid-cols-2 gap-3/);
  assert.match(page, /max-sm:last:odd:col-span-2 .*max-sm:last:odd:justify-self-center/);
});

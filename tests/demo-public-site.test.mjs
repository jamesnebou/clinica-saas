import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { buildDemoDataset } from "../src/lib/demo/dataset.mjs";
import { DEMO_PROCEDURE_IMAGES, DEMO_PRODUCT_IMAGES, DEMO_PROFESSIONAL_IMAGES, DEMO_SITE_CONTENT } from "../src/lib/demo/site-content.mjs";
import { normalizePublicCartItems } from "../src/lib/store/public-cart.mjs";

const clinicId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";

test("Demo publica FAQ, dois videos e fotos proprias de desktop e mobile", async () => {
  assert.equal(DEMO_SITE_CONTENT.faq_ativo, true);
  assert.ok(DEMO_SITE_CONTENT.faq_items.length >= 5);
  assert.ok(DEMO_SITE_CONTENT.faq_items.every(({ pergunta, resposta }) => pergunta && resposta));
  assert.equal(DEMO_SITE_CONTENT.campanha_ativa, true);
  assert.equal(DEMO_SITE_CONTENT.video_ativo, true);
  assert.notEqual(DEMO_SITE_CONTENT.hero_image_url, DEMO_SITE_CONTENT.hero_mobile_image_url);

  const media = [
    ...Object.values(DEMO_SITE_CONTENT).filter((value) => typeof value === "string" && value.startsWith("/demo/") && /\.(webp|mp4)$/.test(value)),
    ...Object.values(DEMO_PROCEDURE_IMAGES),
    ...Object.values(DEMO_PRODUCT_IMAGES),
    ...Object.values(DEMO_PROFESSIONAL_IMAGES),
  ];
  for (const url of new Set(media)) {
    const file = new URL(`../public${url}`, import.meta.url);
    assert.ok((await stat(file)).size > 1000, url);
    if (url.endsWith(".mp4")) {
      const header = (await readFile(file)).subarray(4, 8).toString("ascii");
      assert.equal(header, "ftyp", url);
    }
  }
});

test("todos os itens e personagens publicos da Demo possuem foto ficticia", () => {
  const { tables } = buildDemoDataset({ clinicId, userId, now: new Date("2026-08-29T12:00:00.000Z") });
  assert.equal(tables.procedimentos.length, Object.keys(DEMO_PROCEDURE_IMAGES).length);
  assert.equal(tables.produtos_clinica.length, Object.keys(DEMO_PRODUCT_IMAGES).length);
  assert.equal(tables.profissionais.length, Object.keys(DEMO_PROFESSIONAL_IMAGES).length);
  assert.ok(tables.procedimentos.every((item) => item.imagem_url?.startsWith("/demo/procedure-")));
  assert.ok(tables.produtos_clinica.every((item) => item.imagem_url?.startsWith("/demo/product-")));
  assert.ok(tables.profissionais.every((item) => DEMO_PROFESSIONAL_IMAGES[item.nome]?.startsWith("/demo/professional-")));
});

test("carrinho so tem itens disponiveis da loja atual", () => {
  const products = new Map([
    ["available", { id: "available", nome: "Produto", preco: 20, estoque_disponivel: 2 }],
    ["sold-out", { id: "sold-out", nome: "Esgotado", preco: 30, estoque_disponivel: 0 }],
  ]);
  assert.deepEqual(normalizePublicCartItems([], products), []);
  assert.deepEqual(normalizePublicCartItems([{ id: "other-clinic", quantidade: 1 }], products), []);
  assert.deepEqual(normalizePublicCartItems([{ id: "sold-out", quantidade: 1 }], products), []);
  assert.deepEqual(normalizePublicCartItems([{ id: "available", quantidade: 0 }], products), []);
  assert.deepEqual(normalizePublicCartItems([{ id: "available", quantidade: 5 }], products), [
    { id: "available", nome: "Produto", preco: 20, estoque_disponivel: 2, quantidade: 2 },
  ]);
});

test("persistencia do carrinho usa os itens normalizados", async () => {
  const route = await readFile(new URL("../src/app/api/public/store/cart/route.js", import.meta.url), "utf8");
  const post = route.slice(route.indexOf("export async function POST"));
  assert.match(post, /const items = normalizePublicCartItems\(rawItems, products\)/);
  assert.match(post, /\bitens: items,/);
  assert.doesNotMatch(post, /^\s+itens,\s*$/m);
});

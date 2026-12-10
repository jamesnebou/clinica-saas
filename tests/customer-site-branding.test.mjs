import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("clinic footer serves the NexaWi credit logo on custom domains", async () => {
  const [page, proxy] = await Promise.all([
    readFile(new URL("../src/app/c/[slug]/page.js", import.meta.url), "utf8"),
    readFile(new URL("../src/proxy.js", import.meta.url), "utf8"),
  ]);

  assert.match(page, /Feito pela[\s\S]*<Image src="\/nexawi-clinicas\.png"[^>]*unoptimized/);
  assert.ok(proxy.indexOf('pathname === "/nexawi-clinicas.png"') < proxy.indexOf("const slug = await findSlugByDomain(host)"));
});

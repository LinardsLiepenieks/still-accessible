import { test } from "node:test";
import assert from "node:assert/strict";
import { createAuditTool } from "./tool.ts";

const BAD = `<!doctype html><html lang="en"><head><title>t</title></head><body><main><h1>Hi</h1><img src="https://placehold.co/40x40"><button></button></main></body></html>`;
const GOOD = `<!doctype html><html lang="en"><head><title>t</title></head><body><main><h1>Hi</h1><p>Plain text.</p></main></body></html>`;

test("the audit tool lists axe's WCAG 2.2 A/AA violations by criterion, rule and element", async () => {
  const tool = createAuditTool();
  try {
    const bad = await tool.run({ html: BAD });
    assert.equal(bad.isError, false);
    assert.ok(bad.violations! >= 2, bad.text);
    assert.match(bad.text, /^axe-core found \d+ WCAG 2\.2 A\/AA violations:/);
    assert.match(bad.text, /1\.1\.1 image-alt/);
    assert.match(bad.text, /4\.1\.2 button-name/);

    const good = await tool.run({ html: GOOD });
    assert.deepEqual([good.violations, good.text], [0, "axe-core found no WCAG 2.2 A/AA violations."]);

    const missing = await tool.run({});
    assert.equal(missing.isError, true);
  } finally {
    await tool.close();
  }
});

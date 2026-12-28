import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1350, height: 850 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("http://127.0.0.1:4000/");
  await click("Edit layout");
  const card = page.locator("article").first();
  await card.focus();
  await card.press("ArrowRight");
  await card.press("Shift+ArrowDown");
  const coords = () => card.evaluate((e) => [e.style.left, e.style.top]);
  assert.deepEqual(await coords(), ["28px", "25px"]);
  await page.getByLabel("Stage preset").selectOption("2");
  await page.getByLabel("Operator token").fill("do-not-store-this-value");
  await page.locator("textarea").fill("do-not-store-this-input");
  await click("Clone Factory flow");
  const pending = page.waitForEvent("download");
  await click("Export");
  const file = await (await pending).path();
  const raw = await readFile(file, "utf8");
  assert.equal(JSON.parse(raw).cards.length, 9);
  assert.equal(raw.includes("do-not-store"), false);
  await page.reload();
  await click("Edit layout");
  assert.deepEqual(await coords(), ["28px", "25px"]);
  assert.equal(await page.locator("article").count(), 9);
  assert.equal(await page.getByLabel("Stage preset").inputValue(), "2");
  assert.equal(
    await page.evaluate(() =>
      JSON.stringify(localStorage).includes("do-not-store"),
    ),
    false,
  );
  await click("Remove clone 8");
  await click("Reset");
  assert.equal(await page.locator("article").count(), 8);
  const upload = (txt) =>
    page
      .locator("input[type=file]")
      .setInputFiles({
        name: "workspace.json",
        mimeType: "application/json",
        buffer: Buffer.from(txt),
      });
  await upload(raw);
  await page.getByText("Layout restored").waitFor();
  assert.deepEqual(await coords(), ["28px", "25px"]);
  for (const corrupt of [
    raw.slice(0, -1),
    JSON.stringify({ ...JSON.parse(raw), token: "no" }),
    "x".repeat(1048577),
  ]) {
    await upload(corrupt);
    await page.getByText(/Invalid layout/).waitFor();
    assert.equal(await page.locator("article").count(), 9);
    assert.deepEqual(await coords(), ["28px", "25px"]);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS keyboard motion, clone removal, theme, page reload, import/export, private-field exclusion, invalid layout retention",
  );
} finally {
  await browser.close();
}

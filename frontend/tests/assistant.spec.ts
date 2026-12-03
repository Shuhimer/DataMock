import { test, expect } from "@playwright/test";

test("assistant settings and MCP connection information", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "AI Assistant", exact: true }).click();
  await page.getByText("Connect an MCP client", { exact: true }).click();
  await expect(page.locator("dialog pre")).toContainText(
    new URL(page.url()).origin + "/api/mcp",
  );
  await expect(page.locator("dialog pre")).toContainText(
    'bearer_token_env_var = "DATAMOCK_MCP_TOKEN"',
  );
});

test("live model proposal, approval, export and undo", async ({ page }) => {
  test.skip(
    !process.env.DATAMOCK_LIVE_MODEL_TEST,
    "Requires a configured tool-calling model",
  );
  test.setTimeout(120000);
  await page.goto("/");
  await expect(page.getByText("Schema validated")).toBeVisible();
  await page
    .locator("input[type=file]")
    .setInputFiles("../harness/fixtures/order.json");
  await expect(page.locator(".hero h2")).toHaveText("Order fixture");
  const open = () =>
    page.getByRole("button", { name: "AI Assistant", exact: true }).click();
  await open();
  await page
    .getByLabel("Describe your dataset")
    .fill(
      "Set the dataset to 240 rows. Keep all other fields unchanged. Propose the change now.",
    );
  await page.getByRole("button", { name: "Request proposal" }).click();
  const apply = page.getByRole("button", { name: "Apply proposal" });
  await expect(apply).toBeVisible({ timeout: 65000 });
  await expect(page.locator("dialog")).toContainText("240");
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("datamock")!).rows,
    ),
  ).toBe(120);
  await apply.click();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("datamock")!).rows,
    ),
  ).toBe(240);
  await page
    .getByRole("button", { name: "Generate & Export", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Generate file", exact: true })
    .click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download file" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  await open();
  await page.getByRole("button", { name: "Undo last proposal" }).click();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("datamock")!).rows,
    ),
  ).toBe(120);
});

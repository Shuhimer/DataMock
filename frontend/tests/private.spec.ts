import { test, expect } from "@playwright/test";

test("private workspace selection, save, reload and account isolation", async ({
  page,
  context,
}) => {
  const url =
    "http://127.0.0.1:" + (Number(process.env.DATAMOCK_TEST_PORT || 8000) + 1);
  const signIn = (value: string) =>
    context.addCookies([{ name: "fixture_user", value, url }]);
  await signIn("alice");
  await page.goto(url);
  const open = page.getByRole("button", { name: "Private workspace" });
  await open.click();
  await page.getByLabel("Department filter").selectOption("qa");
  await page.getByLabel("Search users").fill("Peer");
  await page.getByLabel("Selected user").selectOption("alice-peer");
  await page.getByRole("button", { name: "Save workspace" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await open.click();
  await expect(page.getByLabel("Selected user")).toHaveValue("alice-peer");
  await page.screenshot({ path: "../.artifacts/private-workspace.png" });
  await signIn("bob");
  await page.reload();
  await open.click();
  await expect(page.getByLabel("Selected user")).toHaveValue("");
  await expect(page.getByText("Bob", { exact: true })).toBeVisible();
});

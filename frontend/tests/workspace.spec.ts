import { test, expect } from "@playwright/test";
test("template, schema edits, preview, export and import", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.getByText("Schema validated")).toBeVisible();
  await page.screenshot({ path: "../.artifacts/designer.png", fullPage: true });
  await page
    .getByRole("button", { name: "Manufacturing", exact: true })
    .click();
  await page.getByRole("button", { name: /Process Measurement/ }).click();
  await page.getByRole("button", { name: "Edit settings" }).click();
  await page.getByLabel("Row count").fill("125");
  await page.getByRole("button", { name: "Apply changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Add column" }).click();
  await page.getByLabel("Column name").fill("test_field");
  await page.getByLabel("Generator", { exact: true }).selectOption("Constant");
  await page.getByLabel("value", { exact: true }).fill("sample");
  await page.getByRole("button", { name: "Apply changes" }).click();
  await expect(
    page.getByRole("button", { name: "test_field", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Actions test_field" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save schema" }).click();
  const f = info.outputPath("schema.json");
  await (await saving).saveAs(f);
  await page.locator("input[type=file]").setInputFiles(f);
  await page.getByRole("button", { name: "Data Preview", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sample statistics" }),
  ).toBeVisible();
  await expect(page.locator(".sample tbody td").first()).toBeVisible();
  await page.screenshot({ path: "../.artifacts/preview.png" });
  await page
    .getByRole("button", { name: "Generate & Export", exact: true })
    .click();
  await page.getByRole("button", { name: "Generate file" }).click();
  const download = page.getByRole("link", { name: "Download file" });
  await expect(download).toBeVisible();
  const getting = page.waitForEvent("download");
  await download.click();
  expect((await getting).suggestedFilename()).toBe("process_measurement.csv");
  await page.getByLabel("Language", { exact: true }).selectOption("ko");
  await expect(
    page.getByRole("heading", { name: "생성 및 내보내기" }),
  ).toBeVisible();
  await page.getByLabel("테마", { exact: true }).selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
test("new dataset, settings and cancellation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New dataset" }).click();
  await page.getByLabel("Dataset name").fill("Load test");
  await page.getByLabel("Row count").fill("1000000");
  await page.getByRole("button", { name: "Apply changes" }).click();
  await page
    .getByRole("button", { name: "Generate & Export", exact: true })
    .click();
  await page.getByRole("button", { name: "Generate file" }).click();
  await page.getByRole("button", { name: "Cancel generation" }).click();
  await expect(page.locator(".job b")).toContainText("Cancelled");
});
test("mobile navigation and layout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("Schema validated")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "../.artifacts/mobile.png", fullPage: true });
  await page.getByLabel("Open navigation").click();
  await page.getByRole("button", { name: "Data Preview", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sample statistics" }),
  ).toBeVisible();
});
test("keyboard column settings, preview filters and chart selection", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Schema validated")).toBeVisible();
  await page.getByRole("button", { name: "salary", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const filter = page.getByLabel("Filter employee_id", { exact: true });
  await filter.fill("EMP-00007");
  await expect(page.locator(".sample tbody td").first()).toHaveText(
    "EMP-00007",
  );
  await filter.fill("nonexistent");
  await expect(page.getByText("No matching rows")).toBeVisible();
  await filter.fill("");
  await page.getByRole("button", { name: "employee_id", exact: true }).click();
  await page.getByLabel("Chart", { exact: true }).selectOption("Box plot");
  await expect(
    page.getByRole("img", { name: "Box plot · salary" }),
  ).toBeVisible();
  await page.getByLabel("Chart", { exact: true }).selectOption("Time series");
  await page.getByLabel("Statistics column").selectOption("department");
  await page.getByText("Category frequency", { exact: true }).click();
  await expect(page.locator("details table tr").first()).toBeVisible();
  await page.getByLabel("Language", { exact: true }).selectOption("ko");
  await page.getByLabel("테마", { exact: true }).selectOption("dark");
  await page.screenshot({ path: "../.artifacts/dark-ko.png", fullPage: true });
});

for (const [locale, lang, guide, section] of [
  ["en-US", "en", "User guide", "Export files"],
  ["ko-KR", "ko", "사용 가이드", "파일 출력"],
  ["ja-JP", "ja", "ユーザーガイド", "ファイル出力"],
  ["fr-FR", "en", "User guide", "Export files"],
]) {
  test.describe(locale, () => {
    test.use({ locale });
    test("opens the localized offline guide and remembers an override", async ({
      page,
    }) => {
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await page.getByRole("button", { name: guide, exact: true }).click();
      await expect(page.getByRole("heading", { name: section })).toBeVisible();
      await page.keyboard.press("Escape");
      const language = page.locator(".topbar select").first();
      await language.selectOption(lang === "ja" ? "ko" : "ja");
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute(
        "lang",
        lang === "ja" ? "ko" : "ja",
      );
      await expect(
        page.getByRole("button", {
          name: lang === "ja" ? "사용 가이드" : "ユーザーガイド",
          exact: true,
        }),
      ).toBeVisible();
    });
  });
}

test("filtered statistics and mobile editor fit", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Data Preview", exact: true }).click();
  await page.getByLabel("Filter employee_id").fill("EMP-00007");
  await page.getByLabel("Statistics scope").selectOption("filtered");
  await expect(page.getByText("Statistics and charts use the filtered sample rows.")).toBeVisible();
  await expect(page.locator(".metrics").getByText("count 1", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByLabel("Open navigation").click();
  await page.getByRole("button", { name: "Schema Designer", exact: true }).click();
  await page.getByRole("button", { name: "salary", exact: true }).click();
  const fits = await page.locator("dialog .formGrid").evaluate(el => el.scrollWidth <= el.clientWidth);
  expect(fits).toBeTruthy();
  await page.getByLabel("Outlier percentage (0–100)").fill("5");
  await page.getByRole("button", { name: "Apply changes" }).click();
  await expect(page.locator("dialog")).toHaveCount(0);
});

test("distribution preview handles changing rules and all-null samples", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "salary", exact: true }).click();
  await expect(page.getByRole("img", { name: "Histogram of generated sample" })).toBeVisible();
  await page.getByLabel("Generator", { exact: true }).selectOption("Uniform");
  await expect(page.getByRole("img", { name: "Histogram of generated sample" })).toBeVisible();
  await page.getByLabel("Null percentage (0–100)").fill("100");
  await expect(page.getByText("No numeric values in sample.")).toBeVisible();
});

for (const locale of [
  { lang: "en", percent: "Outlier percentage (0–100)", preview: "Distribution preview", scope: "Statistics scope" },
  { lang: "ko", percent: "이상치 비율 (0–100%)", preview: "분포 미리보기", scope: "통계 기준" },
  { lang: "ja", percent: "外れ値の割合 (0–100%)", preview: "分布プレビュー", scope: "統計の対象" },
]) {
  test("distribution and statistics controls in " + locale.lang, async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Language", { exact: true }).selectOption(locale.lang);
    await page.getByRole("button", { name: "salary", exact: true }).click();
    await expect(page.getByLabel(locale.percent)).toBeVisible();
    await expect(page.getByText(locale.preview, { exact: false })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: locale.lang === "en" ? "Preview" : locale.lang === "ko" ? "미리보기" : "プレビュー", exact: true }).click();
    await expect(page.getByLabel(locale.scope, { exact: true })).toBeVisible();
  });
}

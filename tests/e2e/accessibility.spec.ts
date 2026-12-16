import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";

async function scan(page: Page, info: TestInfo, state: string) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const violations = result.violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    targets: nodes.map((node) => node.target),
  }));
  await info.attach(`axe-${state}`, {
    body: JSON.stringify({ url: result.url, state, violations }, null, 2),
    contentType: "application/json",
  });
  expect(
    violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
    `axe violations in ${state}`,
  ).toEqual([]);
}

test(
  "course catalog has no serious or critical axe violations",
  { tag: "@accessibility" },
  async ({ page }, info) => {
    await page.goto("/courses");
    await expect(
      page.getByRole("heading", { name: "Курси", exact: true }),
    ).toBeVisible();
    await scan(page, info, "catalog");
  },
);

test(
  "sign-in and its invalid credentials state have no serious or critical axe violations",
  { tag: "@accessibility" },
  async ({ page }, info) => {
    await page.goto("/sign-in");
    await expect(
      page.getByRole("heading", { name: "Увійти до навчання" }),
    ).toBeVisible();
    await scan(page, info, "sign-in");

    await page.getByLabel("Email", { exact: true }).fill("nobody@dojo.test");
    await page.getByLabel("Пароль", { exact: true }).fill("Password123!");
    await page.getByRole("button", { name: "Увійти", exact: true }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(
      "Неправильний email або пароль",
    );
    await scan(page, info, "sign-in-invalid");
  },
);

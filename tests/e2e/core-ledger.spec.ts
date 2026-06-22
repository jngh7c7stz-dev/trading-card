import { expect, test } from "@playwright/test";
import { fillTrade } from "./fixtures";

test("creates, trades, reviews, and archives a card without losing history", async ({
  page,
}) => {
  await page.goto("/cards/new");

  await page.locator('input[name="symbol"]').fill("AAPL");
  await page.locator('input[name="securityName"]').fill("Apple Inc.");
  await page.locator('select[name="market"]').selectOption("US");
  await page.locator('input[name="exchangeTimezone"]').fill("America/New_York");
  await page.locator('input[name="currency"]').fill("USD");
  await page.locator('select[name="tradeType"]').selectOption("FUNDAMENTAL");
  await page.locator('input[name="openedTradeDate"]').fill("2026-06-12");
  await page
    .locator('textarea[name="coreThesis"]')
    .fill("Services growth can exceed expectations.");
  await page
    .locator('textarea[name="pricedIn"]')
    .fill("Market expects iPhone demand normalization.");
  await page
    .locator('textarea[name="potentialSurprise"]')
    .fill("Services margin expansion remains underappreciated.");
  await page.locator('button[type="submit"]').click();

  const successText = await page.locator(".form-success").textContent();
  const cardId = successText?.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  )?.[0];
  expect(cardId).toBeTruthy();

  await page.goto(`/cards/${cardId}/edit`);
  await fillTrade(page, {
    side: "BUY",
    quantity: "1",
    price: "10",
    occurredAtUtc: "2026-06-17T14:30:00.000Z",
  });
  await page.locator('form:has(input[name="accountId"]) button[type="submit"]').click();
  await expect(page.locator(".form-success")).toContainText(cardId ? /./ : "");

  await fillTrade(page, {
    side: "SELL",
    quantity: "1",
    price: "12",
    occurredAtUtc: "2026-06-18T14:30:00.000Z",
  });
  await page.locator('form:has(input[name="accountId"]) button[type="submit"]').click();
  await expect(page.locator(".form-success")).toContainText(/./);

  await page.goto(`/cards/${cardId}`);

  await expect(page.getByText("AAPL Apple Inc.")).toBeVisible();
  await expect(page.getByText("2026-06-18")).toBeVisible();
  await expect(page.getByText("Trading card created")).toBeVisible();
  await expect(
    page.getByText("Archived after full exit on 2026-06-18"),
  ).toBeVisible();
  await expect(page.getByText("SELL 1 @ 12")).toBeVisible();
});

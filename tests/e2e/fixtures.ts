import type { Page } from "@playwright/test";

export async function fillTrade(
  page: Page,
  input: {
    side: "BUY" | "SELL";
    quantity: string;
    price: string;
    occurredAtUtc: string;
  },
) {
  await page.locator('input[name="accountId"]').fill("ibkr");
  await page.locator('input[name="accountName"]').fill("IBKR");
  await page.locator('input[name="broker"]').fill("IBKR");
  await page.locator('input[name="accountBaseCurrency"]').fill("USD");
  await page.locator('select[name="side"]').selectOption(input.side);
  await page.locator('input[name="quantity"]').fill(input.quantity);
  await page.locator('input[name="price"]').fill(input.price);
  await page.locator('input[name="fee"]').fill("0");
  await page.locator('input[name="currency"]').fill("USD");
  await page.locator('input[name="occurredAtUtc"]').fill(input.occurredAtUtc);
  await page.locator('input[name="brokerTimestamp"]').fill("2026-06-17 10:30:00");
  await page.locator('input[name="brokerTimezone"]').fill("America/New_York");
}

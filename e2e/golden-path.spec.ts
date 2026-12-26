import { test, expect } from "@playwright/test";

const OWNER = { email: "owner@demo.rentos", password: "demo-owner-123" };
const TENANT = { phone: "+919876543210", pin: "1234" };

async function ownerLogin(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/app");
}

test.describe("owner golden path", () => {
  test("login → dashboard shows live metrics", async ({ page }) => {
    await ownerLogin(page);
    await expect(page.getByText("Welcome, Ravi")).toBeVisible();
    await expect(page.getByText("This Month's Collection")).toBeVisible();
    await expect(page.getByText("Occupancy Rate")).toBeVisible();
    // occupancy card shows a percentage
    await expect(page.getByText(/%/).first()).toBeVisible();
  });

  test("rooms grid shows floors and bed statuses", async ({ page }) => {
    await ownerLogin(page);
    await page.goto("/app/rooms");
    await expect(page.getByText("Ground Floor")).toBeVisible();
    await expect(page.getByText("Room 101")).toBeVisible();
    await expect(page.getByText("Occupancy").first()).toBeVisible();
  });

  test("tenant detail shows passbook with ledger entries", async ({ page }) => {
    await ownerLogin(page);
    await page.goto("/app/tenants");
    await expect(page.getByRole("heading", { name: "Tenants" })).toBeVisible();
    // open the first tenant row
    await page.locator("a[href^='/app/tenants/']").first().click();
    await page.waitForURL(/\/app\/tenants\/[0-9a-f-]+/);
    await expect(page.getByRole("tab", { name: "Passbook" })).toBeVisible();
    // passbook shows at least one charge (Rent / Deposit)
    await expect(page.getByText(/Rent|Security deposit/).first()).toBeVisible();
  });

  test("dues page lists defaulters and a Post rent action", async ({ page }) => {
    await ownerLogin(page);
    await page.goto("/app/dues");
    await expect(page.getByText("Total pending dues")).toBeVisible();
    await expect(page.getByRole("button", { name: /Post rent/ })).toBeVisible();
  });

  test("reports download a dues CSV", async ({ page }) => {
    await ownerLogin(page);
    await page.goto("/app/reports");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("a[href^='/api/reports/dues']").first().click(),
    ]);
    expect(download.suggestedFilename()).toContain("dues");
  });
});

test.describe("tenant portal", () => {
  test("phone + PIN login shows dues and pay", async ({ page }) => {
    await page.goto("/t/login");
    await page.getByLabel("Phone").fill(TENANT.phone);
    await page.getByLabel("PIN").fill(TENANT.pin);
    await page.getByRole("button", { name: "Log in" }).click();
    await page.waitForURL("**/t");
    await expect(page.getByText(/Hi,/)).toBeVisible();
    // has a payments link
    await expect(page.getByRole("link", { name: /Payments/ })).toBeVisible();
  });
});

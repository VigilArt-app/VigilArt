import { test, expect, type BrowserContext, type Page } from "@playwright/test";

const profile = {
  id: "00000000-0000-4000-8000-000000000001", email: "artist@example.com",
  firstName: null, lastName: null, avatar: null, subscriptionTier: "FREE",
  autoRunReports: false, notificationsEnabled: false,
  createdAt: "2026-09-09T00:00:00.000Z", updatedAt: "2026-09-09T00:00:00.000Z",
};

const artwork = {
  id: "artwork-1", userId: profile.id, title: "peach1", originalFilename: "peach1.png",
  storageKey: null, lastScanAt: null, createdAt: "2026-09-09T00:00:00.000Z",
};

const matchingPages = ["https://example.com/a", "https://example.org/b", "https://example.net/c"].map((url, i) => ({
  id: `match-${i}`, url, artworkId: artwork.id, websiteName: "example", category: "OTHER",
  firstDetectedAt: new Date().toISOString(),
}));

// The backend answers like a never-scanned account until the scan job completes.
const mockBackend = async (page: Page, artworks: (typeof artwork)[] = [artwork], runningPolls = 0) => {
  let scanned = false;
  let polls = 0;
  const launches: string[] = [];
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 404, json: { message: "Not found" } }));
  await page.route("**/auth/me", (route) => route.fulfill({ json: { success: true, data: profile } }));
  await page.route("**/artworks/user/*?*", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const start = Number(params.get("cursor") ?? 0);
    const end = start + Number(params.get("limit"));
    return route.fulfill({ json: { success: true, data: {
      items: artworks.slice(start, end).map((item) => ({ ...item, lastScanAt: scanned ? new Date().toISOString() : null })),
      nextCursor: end < artworks.length ? String(end) : null,
    } } });
  });
  await page.route("**/reports/user/*", (route) => route.fulfill({ json: {
    success: true, data: scanned ? [{ id: "report-1", userId: profile.id, detectionDate: new Date().toISOString() }] : [],
  } }));
  await page.route("**/reports/details/report-1", (route) => route.fulfill({ json: {
    success: true, data: { id: "report-1", userId: profile.id, detectionDate: new Date().toISOString(), matchingPages },
  } }));
  await page.route("**/reports/user/*/statistics?*", (route) => route.fulfill({ json: {
    success: true, data: {
      totalMatches: scanned ? matchingPages.length : 0,
      categoryDistribution: scanned ? [{ category: "OTHER", count: matchingPages.length }] : [],
      timeline: scanned ? [{ reportId: "report-1", date: new Date().toISOString(), totalMatches: matchingPages.length }] : [],
    },
  } }));
  await page.route("**/reports/user/*/scan-quota", (route) => route.fulfill({ json: {
    success: true, data: { remaining: scanned ? 1 : 2, limit: 2, nextAvailableAt: null },
  } }));
  await page.route("**/reports/user/*/scan", (route) => {
    launches.push(route.request().method());
    return route.fulfill({ json: { success: true, data: { jobId: "job-1" } } });
  });
  await page.route("**/reports/user/*/scan/*", (route) => {
    if (polls++ < runningPolls) return route.fulfill({ json: { success: true, data: {
      jobId: "job-1", state: "active", progress: { processed: 0, total: 1 }, reportId: null, error: null,
    } } });
    scanned = true;
    return route.fulfill({ json: { success: true, data: {
      jobId: "job-1", state: "completed", progress: { processed: 1, total: 1 }, reportId: "report-1", error: null,
    } } });
  });
  return launches;
};

test("dashboard shows the new report and statistics after a scan, without a reload", async ({ context, page, baseURL }) => {
  await context.addCookies([
    { name: "language", value: "en", url: baseURL! },
    { name: "auth_token", value: "browser-test-only", url: baseURL!, httpOnly: true },
  ]);
  await mockBackend(page);
  await page.goto("/dashboard");

  const totalMatches = page.getByText("total matches", { exact: true }).locator("..");
  await expect(totalMatches).toHaveText(/^0\s*total matches$/, { timeout: 20_000 });
  await expect(page.getByText("No scans found")).toBeVisible();
  await expect(page.getByText("No reports yet")).toBeVisible();
  await expect(page.getByText("2 scans left out of 2")).toBeVisible();

  await page.getByRole("button", { name: "Start a scan" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("3 copies found")).toBeVisible();
  await expect(dialog.getByRole("link", { name: /View page/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "View results" }).click();
  await expect(dialog.getByRole("link", { name: /View page/ })).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await expect(page.getByText("1 scan left out of 2")).toBeVisible();
  await expect(totalMatches).toHaveText(/^3\s*total matches$/);
  await expect(page.getByText("No scans found")).toBeHidden();
  await expect(page.getByText("No reports yet")).toBeHidden();
  await expect(page.getByRole("button", { name: /^peach1 3 / })).toBeVisible();
});

test("a scan can start from an artwork never scanned, and its results stay open", async ({ context, page, baseURL }) => {
  await context.addCookies([
    { name: "language", value: "en", url: baseURL! },
    { name: "auth_token", value: "browser-test-only", url: baseURL!, httpOnly: true },
  ]);
  await mockBackend(page);
  await page.goto("/artwork-gallery");
  await page.getByText("peach1.png").first().click({ timeout: 20_000 });

  const scan = page.getByRole("button", { name: "Start a scan" });
  await expect(scan).toHaveAccessibleDescription("The scan covers all your artworks, not only this one.");
  await scan.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("3 copies found")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  // The artwork is now scanned: the panel shows its matches instead of the button.
  await expect(scan).toHaveCount(0);
  await expect(page.getByText("Selected artwork")).toBeVisible();
});

const openGallery = async (context: BrowserContext, page: Page, baseURL: string) => {
  await context.addCookies([
    { name: "language", value: "en", url: baseURL },
    { name: "auth_token", value: "browser-test-only", url: baseURL, httpOnly: true },
  ]);
  await page.goto("/artwork-gallery");
};

test("closing the dialog keeps following the scan, and never offers to pay for a second one", async ({ context, page, baseURL }) => {
  const launches = await mockBackend(page, [artwork], 3);
  await openGallery(context, page, baseURL!);
  await page.getByText("peach1.png").first().click({ timeout: 20_000 });
  await page.getByRole("button", { name: "Start a scan" }).click();
  await expect(page.getByText("Scanning artwork 0 of 1")).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "View the scan in progress" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^(View the scan in progress|Start a scan)$/ })).toHaveCount(0, { timeout: 15_000 });
  expect(launches).toHaveLength(1);
});

test("a scan started from the second page of the gallery updates that artwork", async ({ context, page, baseURL }) => {
  const many = Array.from({ length: 25 }, (_, i) => ({ ...artwork, id: `artwork-${i + 1}`, originalFilename: `peach${i + 1}.png` }));
  await mockBackend(page, many);
  await openGallery(context, page, baseURL!);
  await page.getByRole("button", { name: "Load more" }).click({ timeout: 20_000 });
  await page.getByText("peach25.png").first().click();
  await page.getByRole("button", { name: "Start a scan" }).click();
  await expect(page.getByText("3 copies found")).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Start a scan" })).toHaveCount(0);
  await expect(page.getByText("peach25.png").first()).toBeVisible();
});

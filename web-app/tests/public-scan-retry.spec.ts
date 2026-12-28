import { test, expect, type Page } from "@playwright/test";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const copy = {
  en: { scan: "Scan my artwork", retry: "Try again", failed: /do not know whether copies exist/, retrying: /Trying again automatically/, nothing: "Nothing found this time." },
  fr: { scan: "Scanner mon œuvre", retry: "Réessayer", failed: /nous ne savons pas si des copies existent/, retrying: /Nouvel essai automatique/, nothing: "Rien trouvé cette fois." },
};

// `states` is what each successive status poll answers, the last one repeating.
const mockScan = async (page: Page, scans: string[][]) => {
  const uploads: string[] = [];
  let polls = 0;
  await page.route("**/turnstile/**", (route) => route.fulfill({
    contentType: "text/javascript",
    body: "window.turnstile={render:(_,o)=>{setTimeout(()=>o.callback('token'),0);return 'w'},reset(){},remove(){}};",
  }));
  await page.route("**/public-scan/allowance", (route) => route.fulfill({ json: { data: { remaining: 5, paused: false, resumesOn: null } } }));
  await page.route("**/public-scan", (route) => {
    uploads.push(route.request().postDataBuffer()?.toString("latin1").match(/filename="([^"]+)"/)?.[1] ?? "");
    polls = 0;
    return route.fulfill({ status: 201, json: { data: { scanId: "00000000-0000-4000-8000-000000000009" } } });
  });
  await page.route("**/public-scan/00000000-*", (route) => {
    const states = scans[uploads.length - 1];
    const state = states[Math.min(polls++, states.length - 1)];
    if (state === "offline") return route.abort();
    return route.fulfill({ json: { data: {
      scanId: "00000000-0000-4000-8000-000000000009", state,
      result: state === "done" ? { totalMatches: 0, matches: [], categories: [] } : null,
      error: state === "failed" ? "Scan failed" : null,
    } } });
  });
  return uploads;
};

for (const language of ["en", "fr"] as const) {
  test(`a failed free scan never reads as "no copies" and retries with the same image (${language})`, async ({ context, page, baseURL }) => {
    const text = copy[language];
    await context.addCookies([{ name: "language", value: language, url: baseURL! }]);
    const uploads = await mockScan(page, [["running", "pending", "offline", "running", "failed"], ["done"]]);
    await page.goto("/", { waitUntil: "networkidle" });

    await page.locator("#public-scan-file").setInputFiles({ name: "artwork.png", mimeType: "image/png", buffer: png });
    await page.getByRole("button", { name: text.scan }).click();
    await expect(page.getByText(text.retrying)).toBeVisible({ timeout: 10_000 });

    await expect(page.getByRole("alert").filter({ hasText: text.failed })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(text.nothing)).toHaveCount(0);
    await expect(page.getByRole("img", { name: "artwork.png" })).toBeVisible();

    await page.getByRole("button", { name: text.retry }).click();
    await expect(page.getByText(text.nothing)).toBeVisible({ timeout: 10_000 });
    expect(uploads).toHaveLength(2);
    expect(uploads[1]).toBe(uploads[0]);
  });
}

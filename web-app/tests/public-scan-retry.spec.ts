import { test, expect, type Page } from "@playwright/test";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const copy = {
  en: { scan: "Scan my artwork", retry: "Try again", failed: /do not know whether copies exist/, retrying: /Trying again automatically/, nothing: "Nothing found this time." },
  fr: { scan: "Scanner mon œuvre", retry: "Réessayer", failed: /nous ne savons pas si des copies existent/, retrying: /Nouvel essai automatique/, nothing: "Rien trouvé cette fois." },
};

// `states` is what each successive status poll answers, the last one repeating.
const mockScan = async (page: Page, scans: string[][]) => {
  const uploads: string[] = [];
  const tokens: (string | undefined)[] = [];
  let polls = 0;
  await page.route("**/turnstile/**", (route) => route.fulfill({
    contentType: "text/javascript",
    body: "window.minted=0;window.turnstile={render:(_,o)=>{const n=++window.minted;setTimeout(()=>o.callback('token-'+n),n>1?800:0);return 'w'},reset(){},remove(){}};",
  }));
  await page.route("**/public-scan/allowance", (route) => route.fulfill({ json: { data: { remaining: 5, paused: false, resumesOn: null } } }));
  await page.route("**/public-scan", (route) => {
    tokens.push(route.request().headers()["x-turnstile-token"]);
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
  return { uploads, tokens };
};

for (const language of ["en", "fr"] as const) {
  test(`a failed free scan never reads as "no copies" and retries with the same image (${language})`, async ({ context, page, baseURL }) => {
    const text = copy[language];
    await context.addCookies([{ name: "language", value: language, url: baseURL! }]);
    const { uploads, tokens } = await mockScan(page, [["running", "pending", "offline", "running", "failed"], ["done"]]);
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
    // A bot-check token works once: the retry must wait for its own.
    if (tokens[0]) expect(tokens[1]).not.toBe(tokens[0]);
  });
}

test("a failed scan does not offer a retry that would be refused", async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "language", value: "en", url: baseURL! }]);
  let remaining = 1;
  await mockScan(page, [["failed"]]);
  await page.route("**/public-scan/allowance", (route) =>
    route.fulfill({ json: { data: { remaining: remaining--, paused: false, resumesOn: null } } }));
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator("#public-scan-file").setInputFiles({ name: "artwork.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: copy.en.scan }).click();

  await expect(page.getByRole("alert").filter({ hasText: copy.en.failed })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: copy.en.retry })).toHaveCount(0);
  await expect(page.getByRole("button", { name: copy.en.scan })).toBeDisabled();
});

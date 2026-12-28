import { test, expect, type Page } from "@playwright/test";

const userId = "00000000-0000-4000-8000-000000000001";
const user = {
  id: userId, email: "artist@example.com", firstName: null, lastName: null, avatar: null, subscriptionTier: "FREE",
  autoRunReports: false, notificationsEnabled: false,
  createdAt: "2026-09-09T00:00:00.000Z", updatedAt: "2026-09-09T00:00:00.000Z",
};
const dmcaProfile = {
  id: "profile-1", userId, fullName: "Jane Artist", street: "12 rue des Arts", aptSuite: null,
  city: "Paris", postalCode: "75011", country: "France", email: "jane@example.com",
  phone: "+33 6 12 34 56 78", signature: "Jane Artist",
};
const platform = {
  slug: "etsy", displayName: "Etsy", domain: "https://www.etsy.com/", email: "legal@etsy.com",
  dmcaUrl: "https://www.etsy.com/legal/ip/report", formSchema: [],
};
const notice = {
  id: "n1", userId, dmcaPlatformSlug: "etsy", artworkId: null, status: "DRAFT", payload: {},
  createdAt: "2026-11-12T10:00:00.000Z", updatedAt: "2026-11-12T10:00:00.000Z",
};
const other = {
  slug: "other", displayName: "Other / Custom", domain: "", email: "", dmcaUrl: "",
  formSchema: [{ kind: "group", key: "platform_information", title: "Platform", items: [
    { kind: "field", key: "platform_name", type: "text", title: "Platform name", required: true },
    { kind: "field", key: "dmca_contact", type: "text", title: "DMCA contact", required: true },
  ] }],
};
const draft = (id: string, minutes: number) => ({ ...notice, id, updatedAt: `2026-11-12T10:${minutes}:00.000Z` });
const body = "To the DMCA agent of Etsy. I am the owner of the original work.";

const copy = {
  en: {
    save: "Save and continue", prepare: "Prepare my request and continue", show: "Show my request",
    form: "Open the Etsy form", sent: "Mark as sent", again: "New request",
    order: ["1. Review the request", "2. Send it yourself", "3. Mark as sent"],
    attach: /attach the PDF/, nothingSent: "VigilArt sends nothing on your behalf.", phone: "+1 (555) 123-4567",
  },
  fr: {
    save: "Enregistrer et continuer", prepare: "Préparer ma demande et continuer", show: "Afficher ma demande",
    form: "Ouvrir le formulaire de Etsy", sent: "Marquer comme envoyée", again: "Nouvelle demande",
    order: ["1. Relire la demande", "2. L’envoyer vous-même", "3. Marquer comme envoyée"],
    attach: /joignez le PDF/, nothingSent: "VigilArt n’envoie rien à votre place.", phone: "+1 (555) 123-4567",
  },
} as const;

const open = async (page: Page, language: "en" | "fr", options: { profileStatus?: number; generateFails?: number; notices?: object[]; prepareDelay?: number } = {}) => {
  const url = test.info().project.use.baseURL!;
  await page.context().addCookies([
    { name: "language", value: language, url },
    { name: "auth_token", value: "browser-test-only", url, httpOnly: true },
  ]);
  const writes: string[] = [];
  let created: typeof notice = notice;
  let failures = options.generateFails ?? 0;
  const ok = (data: unknown) => ({ json: { success: true, data } });
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, "");
    const method = request.method();
    if (method !== "GET" && path.startsWith("/dmca")) writes.push(`${method} ${path}`);
    if (path === "/auth/me") return route.fulfill(ok(user));
    if (path === "/dmca/platform") return route.fulfill(ok([platform, other]));
    if (path.startsWith("/dmca/profile/")) {
      if (method === "GET" || !options.profileStatus) return route.fulfill(ok(dmcaProfile));
      return route.fulfill({ status: options.profileStatus, json: { message: "Profile refused" } });
    }
    if (path.startsWith("/dmca/notice/user/")) return route.fulfill(ok(options.notices ?? []));
    if (path.endsWith("/generate")) {
      if (failures-- > 0) return route.fulfill({ status: 503, json: { message: "Generation unavailable" } });
      return route.fulfill(ok({
        email: { to: created.dmcaPlatformSlug === "other" ? "[insert company DMCA email]" : "legal@etsy.com", subject: "DMCA Takedown Notice", body },
        pdf: { url: "https://example.com/notice-1.pdf" },
      }));
    }
    if (path === "/dmca/notice/n1/status/SUBMITTED") return route.fulfill(ok({ ...notice, status: "SUBMITTED" }));
    if (path === "/dmca/notice" && method === "POST") {
      const { dmcaPlatformSlug, payload } = request.postDataJSON();
      created = { ...notice, dmcaPlatformSlug, payload };
      return new Promise((resolve) => setTimeout(resolve, options.prepareDelay ?? 0)).then(() => route.fulfill(ok(created)));
    }
    if (/^\/dmca\/notice\/[^/]+$/.test(path)) return route.fulfill(ok(draft(path.split("/").pop()!, 30)));
    return route.fulfill({ status: 404, json: { message: "Not found" } });
  });
  await page.goto("/dmca");
  await expect(page.getByRole("button", { name: copy[language].save })).toBeVisible({ timeout: 20_000 });
  return writes;
};

// The filled buttons of the current step: the artist must see a single next action.
const mainActions = (page: Page) =>
  page.locator("main a.bg-primary, main button.bg-primary").filter({ visible: true });

for (const language of ["en", "fr"] as const) {
  const text = copy[language];

  test(`the takedown has one main action per step, up to "sent" (${language})`, async ({ page }) => {
    const writes = await open(page, language);
    await expect(mainActions(page)).toHaveText([text.save]);
    await page.getByRole("button", { name: text.save }).click();

    await expect(mainActions(page)).toHaveText([text.prepare]);
    // The saved profile did not change: nothing to write again.
    expect(writes).toEqual([]);
    await page.getByRole("button", { name: text.prepare }).click();

    // One click prepared the request, opened step 3 and shows the text to review.
    await expect(page.getByText(body)).toBeVisible();
    await expect(page.locator("ol h3")).toHaveText([...text.order]);
    await expect(page.getByText(text.nothingSent)).toBeVisible();
    await expect(page.getByText(text.attach)).toBeVisible();
    await expect(mainActions(page)).toHaveText([text.form]);
    expect(writes).toEqual(["POST /dmca/notice", "POST /dmca/notice/n1/generate"]);

    await page.getByRole("button", { name: text.sent }).click();
    await page.getByRole("dialog").getByRole("button").first().waitFor();
    expect(writes).toHaveLength(2);
    await page.getByRole("dialog").locator("button.bg-primary").click();
    await expect(page.getByRole("button", { name: text.sent })).toHaveCount(0);
    await expect(mainActions(page)).toHaveText([text.again]);
  });
}

test("a request that cannot be displayed can be asked for again", async ({ page }) => {
  await open(page, "en", { generateFails: 1 });
  await page.getByRole("button", { name: copy.en.save }).click();
  await page.getByRole("button", { name: copy.en.prepare }).click();
  await expect(page.getByText("Generation unavailable")).toBeVisible();
  await expect(mainActions(page)).toHaveText([copy.en.show]);
  await page.getByRole("button", { name: copy.en.show }).click();
  await expect(page.getByText(body)).toBeVisible();
});

test("a profile that cannot be saved keeps the artist on step 1, with a way forward", async ({ page }) => {
  await open(page, "en", { profileStatus: 500 });
  await page.getByPlaceholder(copy.en.phone).fill("+33 6 00 00 00 00");
  await page.getByRole("button", { name: copy.en.save }).click();
  await expect(page.getByText("Profile refused")).toBeVisible();
  await expect(page.getByRole("button", { name: copy.en.save })).toBeVisible();
  await page.getByRole("button", { name: "Continue without saving" }).click();
  await expect(page.getByRole("button", { name: copy.en.prepare })).toBeVisible();
});

for (const [contact, action, href] of [
  ["copyright@superart.example", "Open my email app", /^mailto:copyright%40superart\.example\?/],
  ["https://superart.example/dmca", "Open the SuperArt form", /^https:\/\/superart\.example\/dmca$/],
] as const) {
  test(`a site outside the list is reached through the contact typed: ${contact}`, async ({ page }) => {
    await open(page, "en");
    await page.getByRole("button", { name: copy.en.save }).click();
    await page.locator("select").first().selectOption("other");
    await page.locator("#dmca-platform_information-platform_name").fill("SuperArt");
    await page.locator("#dmca-platform_information-dmca_contact").fill(contact);
    await page.getByRole("button", { name: copy.en.prepare }).click();
    await expect(page.getByText(body)).toBeVisible();
    await expect(mainActions(page)).toHaveText([action]);
    await expect(page.getByRole("link", { name: action })).toHaveAttribute("href", href);
    await expect(page.getByText("[insert company DMCA email]")).toHaveCount(0);
  });
}

test("the platform cannot change while its request is being prepared", async ({ page }) => {
  await open(page, "en", { prepareDelay: 1_500 });
  await page.getByRole("button", { name: copy.en.save }).click();
  await page.getByRole("button", { name: copy.en.prepare }).click();
  await expect(page.locator("select").first()).toBeDisabled();
  await expect(page.getByRole("button", { name: /Back/ })).toBeDisabled();
  await expect(page.getByRole("link", { name: copy.en.form })).toBeVisible();
});

test("going back on an older draft updates that draft, not the latest one", async ({ page }) => {
  const writes = await open(page, "en", { notices: [draft("older", 10), draft("latest", 20)] });
  await page.getByRole("button", { name: "Load", exact: true }).last().click();
  await page.getByRole("button", { name: /Back/ }).click();
  await page.getByRole("button", { name: copy.en.prepare }).click();
  await expect(page.getByText(body)).toBeVisible();
  expect(writes.filter((write) => !write.endsWith("/generate"))).toEqual([expect.stringMatching(/\/dmca\/notice\/older$/)]);
});

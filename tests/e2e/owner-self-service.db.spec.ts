/**
 * Owner self-service: a business's own login posts (template or own words, now or later),
 * approves a team post and replies to a review, with no approval step. Sample Google.
 * Real Supabase; tagged throwaway data, deleted afterwards. Local only.
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env.local");
} catch {
  // skipped below
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const tag = `e2eown-${Date.now().toString(36)}`;
const ownerEmail = `${tag}-owner@example.com`;

let service: SupabaseClient;
let ownerId = "";
let clientId = "";
let reviewId = "";

test.describe.configure({ mode: "serial" });
test.skip(!url || !secretKey || !!process.env.CI, "Needs .env.local; runs locally only");

test.beforeAll(async () => {
  service = createClient(url!, secretKey!, { auth: { persistSession: false } });
  const { data: u, error } = await service.auth.admin.createUser({
    email: ownerEmail,
    email_confirm: true,
    app_metadata: { role: "client" },
    user_metadata: { full_name: `${tag} owner` },
  });
  if (error) throw error;
  ownerId = u.user.id;

  const { data: client, error: cErr } = await service
    .from("clients")
    .insert({ business_name: `${tag} Battery House`, industry: "battery" })
    .select("id")
    .single();
  if (cErr) throw cErr;
  clientId = client.id;
  await service.from("client_users").insert({ client_id: clientId, user_id: ownerId });

  const accountName = `accounts/sample-owner-${tag}`;
  const { data: conn, error: connErr } = await service
    .from("gbp_connections")
    .insert({
      provider: "mock",
      mode: "owner_oauth",
      client_id: clientId,
      google_account_name: accountName,
      google_account_label: "sample",
    })
    .select("id")
    .single();
  if (connErr) throw connErr;
  const { MockGbpProvider } = await import("../../src/lib/gbp/mock/provider");
  const [profile] = await new MockGbpProvider().listLocations({ accountName, refreshToken: null });
  const { data: loc, error: locErr } = await service
    .from("locations")
    .insert({
      client_id: clientId,
      connection_id: conn.id,
      gbp_account_name: accountName,
      gbp_location_name: profile.name,
      title: profile.title,
      snapshot: {},
    })
    .select("id")
    .single();
  if (locErr) throw locErr;
  const { data: review, error: rErr } = await service
    .from("reviews")
    .insert({
      location_id: loc.id,
      client_id: clientId,
      gbp_review_name: `${profile.name}/reviews/${tag}`,
      reviewer: "Asha Verma",
      star_rating: 5,
      comment: `${tag} Quick service and a genuine battery.`,
      reviewed_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (rErr) throw rErr;
  reviewId = review.id;
});

test.afterAll(async () => {
  if (!service) return;
  if (clientId) {
    await service.from("locations").delete().eq("client_id", clientId);
    await service.from("gbp_connections").delete().eq("client_id", clientId);
    await service.from("clients").delete().eq("id", clientId);
  }
  if (ownerId) await service.auth.admin.deleteUser(ownerId);
});

async function signIn(page: Page) {
  const { data, error } = await service.auth.admin.generateLink({
    type: "magiclink",
    email: ownerEmail,
  });
  if (error) throw error;
  await page.context().clearCookies();
  await page.goto(`/auth/callback?token_hash=${data.properties.hashed_token}`);
  await expect(page).toHaveURL(/\/home$/);
}

const latestPost = async () =>
  (
    await service
      .from("posts")
      .select("id, status, body, cta_type, scheduled_for, ai_model")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(1)
      .single()
  ).data!;

test("owner publishes a template post right away, no approval", async ({ page }) => {
  await signIn(page);
  await page.goto("/home/grow/posts");
  await page.getByRole("link", { name: "New post", exact: true }).click();
  await expect(page.getByRole("heading", { name: "New post" })).toBeVisible();

  await page.getByLabel("Template").selectOption("battery-offer");
  await page.getByLabel("Area").fill("Sitapura, Jaipur");
  await page.getByLabel("Product").fill("Exide Inva Tubular 150Ah");
  await page.getByLabel("Offer", { exact: true }).fill("₹1,500 off");
  await page.getByLabel("Offer valid till").fill("31 December");
  await expect(page.getByText("Exide Inva Tubular 150Ah: ₹1,500 off.")).toBeVisible();

  await page.getByRole("button", { name: "Publish on Google" }).click();
  await expect(page).toHaveURL(/\/home\/grow\/posts\?posted=1$/);
  await expect(page.getByText("Your post is saved.")).toBeVisible();

  const post = await latestPost();
  expect(post.ai_model).toBe("template:battery-offer");
  expect(post.cta_type).toBe("CALL");
  expect(post.body).toContain("Exide Inva Tubular 150Ah");
  // Published straight after the response (sample Google).
  await expect.poll(async () => (await latestPost()).status, { timeout: 20_000 }).toBe("published");
  const { data: a } = await service
    .from("approvals")
    .select("channel, sent_by")
    .eq("subject_id", post.id)
    .single();
  expect(a).toEqual({ channel: "owner", sent_by: ownerId });
});

test("owner schedules a post in their own words", async ({ page }) => {
  await signIn(page);
  await page.goto("/home/grow/posts/new");
  await page.getByRole("button", { name: "Write my own" }).click();
  await page.getByLabel("Post text").fill(`${tag} Shop open all day on Sunday. Visit us!`);
  await page.getByLabel("At a time I choose (India time)").check();
  const later = new Date(Date.now() + 26 * 3_600_000);
  const ist = new Date(later.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16);
  await page.getByLabel("Date and time").fill(ist);
  await page.getByRole("button", { name: "Schedule post" }).click();
  await expect(page).toHaveURL(/\?posted=1$/);

  const post = await latestPost();
  expect(post.status).toBe("scheduled");
  expect(post.ai_model).toBe("owner");
  expect(Math.abs(Date.parse(post.scheduled_for!) - later.getTime())).toBeLessThan(60_000);
});

test("owner's post text with a phone number can't be published", async ({ page }) => {
  await signIn(page);
  await page.goto("/home/grow/posts/new");
  await page.getByRole("button", { name: "Write my own" }).click();
  await page.getByLabel("Post text").fill("Call 98290 12345 for offers");
  await expect(page.getByText("Remove the phone number.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish on Google" })).toBeDisabled();
});

test("owner replies to a review with a ready thank-you", async ({ page }) => {
  await signIn(page);
  await page.goto("/home/reviews");
  const item = page.getByRole("listitem").filter({ hasText: `${tag} Quick service` });
  await item.getByRole("button", { name: "Reply", exact: true }).click();
  await item.getByRole("button", { name: "Post reply on Google" }).click();
  await expect(item.getByText("Reply posted on Google.")).toBeVisible();
  const { data } = await service
    .from("reviews")
    .select("reply_comment, replied_by")
    .eq("id", reviewId)
    .single();
  expect(data!.replied_by).toBe("owner");
  expect(data!.reply_comment).toContain("Asha");
});

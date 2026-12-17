import { test } from "node:test";
import assert from "node:assert/strict";
import { uploadCollectionBanner } from "./collectionBannerUpload";

function fixture(user: any = { id: "account-id", is_anonymous: false }, uploadError: any = null) {
  const calls: any[] = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: user ? { user } : null }, error: null }) },
    storage: { from: (bucket: string) => ({
      upload: async (path: string, file: File, options: any) => { calls.push({ bucket, path, file, options }); return { error: uploadError }; },
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://example.test/${path}` } }),
    }) },
  };
  return { client, calls };
}
const file = new File(["banner"], "banner.png", { type: "image/png" });

test("banner uploads directly to the account storage folder without a wallet", async () => {
  const { client, calls } = fixture();
  const url = await uploadCollectionBanner(client, "collection-id", file);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].bucket, "collection-images");
  assert.match(calls[0].path, /^account-id\/collections\/collection-id\/banner-.+\.png$/);
  assert.equal(calls[0].file, file);
  assert.equal(calls[0].options.upsert, false);
  assert.equal(url, `https://example.test/${calls[0].path}`);
});
test("signed-out and guest accounts cannot upload banners", async () => {
  for (const user of [null, { id: "guest", is_anonymous: true }]) {
    const { client, calls } = fixture(user);
    await assert.rejects(uploadCollectionBanner(client, "collection-id", file), /Sign in/);
    assert.equal(calls.length, 0);
  }
});
test("failed upload throws rather than reporting a saved banner", async () => {
  const { client } = fixture(undefined, new Error("upload denied"));
  await assert.rejects(uploadCollectionBanner(client, "collection-id", file), /changes have not been saved/);
});
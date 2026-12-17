type BannerStorageClient = {
  auth: { getSession(): Promise<any> };
  storage: { from(bucket: string): any };
};

/** Page decoration only: upload under the signed-in account's storage folder. */
export async function uploadCollectionBanner(client: BannerStorageClient, collectionId: string, file: File): Promise<string> {
  const { data, error: sessionError } = await client.auth.getSession();
  if (sessionError || !data.session || data.session.user.is_anonymous) {
    throw new Error("Sign in to your account before uploading a collection banner.");
  }
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "img";
  const path = `${data.session.user.id}/collections/${collectionId}/banner-${crypto.randomUUID()}.${extension}`;
  const bucket = client.storage.from("collection-images");
  const { error } = await bucket.upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error("Banner upload failed. Your changes have not been saved. Please try again.");
  return bucket.getPublicUrl(path).data.publicUrl;
}
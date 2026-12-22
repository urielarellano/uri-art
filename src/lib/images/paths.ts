/** Top-level folders for images uploaded from the admin. */
export type ImageFolder = "art" | "post-thumbs" | "home" | "series-covers" | "site" | "email";

/**
 * True if `path` looks exactly like what uploadImageSet() makes in `folder`,
 * e.g. "art/<24 hex chars>/large.webp", or uploadLinkPreview() ("site/<id>/preview.jpg").
 * Server actions check paths with this
 * before saving them, so nothing else in the bucket can be referenced or deleted.
 */
export function isUploadedImagePath(path: unknown, folder: ImageFolder): path is string {
  return typeof path === "string" && new RegExp(`^${folder}/[a-f0-9]{24}/((large|thumb)\\.(webp|jpg)|preview\\.jpg)$`).test(path);
}

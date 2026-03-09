import crypto from "node:crypto";

export function generateIdFromUrl(url: string): string {
  const arweaveIdMatch = url.match(/\/([a-zA-Z0-9-_]{43})/);
  if (arweaveIdMatch) {
    return arweaveIdMatch[1];
  }
  return crypto.createHash("sha256").update(url).digest("hex");
}

export function generateIdFromManyUrls(urls: string[]): string {
  const individualIds: string[] = [];
  for (const url of urls) {
    const arweaveIdMatch = url.match(/\/([a-zA-Z0-9-_]{43})/);
    if (arweaveIdMatch) {
      individualIds.push(arweaveIdMatch[1]);
    }
    individualIds.push(crypto.createHash("sha256").update(url).digest("hex"));
  }
  const finalId = crypto
    .createHash("sha256")
    .update(individualIds.join(""))
    .digest("hex");
  return finalId;
}

import { checkIfArweaveIdHasBeenUpdated } from "./checkArweaveId";

/**
 * Check if content has been updated based on the content identifier type.
 * For Arweave transaction IDs, checks the Arweave network for updates.
 * For IPFS hashes, returns false since IPFS content is immutable.
 *
 * @param contentId - Either an Arweave transaction ID or IPFS hash
 * @param lastModified - Last modification date to compare against
 * @returns Promise<boolean> - true if content needs update, false otherwise
 */
export const checkIfContentHasBeenUpdated = async (
  contentId: string | undefined,
  lastModified?: Date,
): Promise<boolean> => {
  if (!contentId) {
    return false;
  }

  // If it's an IPFS hash (content-addressed), it's immutable
  // IPFS hashes typically start with "Qm" or "ba" or other multihash prefixes
  if (isIpfsHash(contentId)) {
    return false;
  }

  // If it's an Arweave transaction ID, check for updates
  if (isArweaveTransactionId(contentId)) {
    // Remove prefixes for the Arweave API call
    const cleanId = contentId.replace(/^(ipfs:\/\/|ar:\/\/)/, "");
    return checkIfArweaveIdHasBeenUpdated(cleanId, lastModified);
  }

  // For unknown format, assume it needs checking (conservative approach)
  console.warn(`Unknown content identifier format: ${contentId}`);
  return false;
};

/**
 * Check if a string is likely an IPFS hash
 */
export const isIpfsHash = (id: string): boolean => {
  // Remove common prefixes
  const cleanId = id.replace(/^(ipfs:\/\/|ar:\/\/)/, "");

  // IPFS CIDv0 hashes start with "Qm" and are 46 characters long
  if (cleanId.startsWith("Qm") && cleanId.length === 46) {
    return true;
  }

  // IPFS CIDv1 hashes typically start with "ba" or "b" followed by base32
  if (cleanId.match(/^b[a-z2-7]{58,}/)) {
    return true;
  }

  return false;
};

/**
 * Check if a string is likely an Arweave transaction ID
 */
export const isArweaveTransactionId = (id: string): boolean => {
  // Remove common prefixes
  const cleanId = id.replace(/^(ipfs:\/\/|ar:\/\/)/, "");

  // First check if it's an IPFS hash to avoid false positives
  if (isIpfsHash(id)) {
    return false;
  }

  // Arweave transaction IDs are typically 43-44 characters long and use base64url encoding
  // They contain only alphanumeric characters, hyphens, and underscores
  // Must not start with "Qm" (IPFS CIDv0) or "b" followed by base32 (IPFS CIDv1)
  return (
    /^[a-zA-Z0-9_-]{43,44}$/.test(cleanId) &&
    !cleanId.startsWith("Qm") &&
    !cleanId.match(/^b[a-z2-7]/)
  );
};

import { describe, expect, it } from "bun:test";
import {
  checkIfContentHasBeenUpdated,
  isArweaveTransactionId,
  isIpfsHash,
} from "../src/utils/contentUpdateCheck";

describe("contentUpdateCheck", () => {
  describe("isArweaveTransactionId", () => {
    it("should identify valid Arweave transaction IDs with ar:// prefix", () => {
      const validArweaveIds = [
        "ar://TAZRWeW50kOdcmoqTe-yAisUGevVqnLD0RYkBdbSWlU",
        "ar://uMZkc7tYrDUr1HcQ3XSeqwC24qJdc0TN1gp_iH6CiN8",
        "ar://g-e2_ZAASulKP1LxMpjk0QxtSWE11bwGgUKIcXd7oMs",
      ];

      for (const id of validArweaveIds) {
        expect(isArweaveTransactionId(id)).toBe(true);
      }
    });

    it("should identify valid Arweave transaction IDs without prefix", () => {
      const validArweaveIds = [
        "39w__U8MCAm0K77XWLRhVluX2kZ23_fPX7Xo-gJKKmw",
        "L_HxxAodKBSAs5x2LzXl6XjJo10W_eTGTufMNuSDCco",
        "DsAT0n83q4llj-0t8c1FNTi2e1jkQsIIirhWecz9ikc",
      ];

      for (const id of validArweaveIds) {
        expect(isArweaveTransactionId(id)).toBe(true);
      }
    });

    it("should reject invalid Arweave transaction IDs", () => {
      const invalidArweaveIds = [
        "too-short",
        "this-id-is-way-too-long-to-be-a-valid-arweave-transaction-id-and-should-fail",
        "invalid@characters#here",
        "spaces are not allowed",
        "",
        `Qm${"a".repeat(44)}`, // IPFS-like hash
      ];

      for (const id of invalidArweaveIds) {
        expect(isArweaveTransactionId(id)).toBe(false);
      }
    });
  });

  describe("isIpfsHash", () => {
    it("should identify valid IPFS CIDv0 hashes", () => {
      const validIpfsHashes = [
        "QmPPiWwA7io6G7bmPbEncX7mdMjQQ54gDuqWScJW9WnHr7",
        "QmbukNmMQfSEkQNvvmMEeJwqAZhChw247vuWRvEBXuBv6E",
        "ipfs://QmfHgwVM1s6JfzxUu3icjsaJzipmGkshECUhtx9jaAoR2A",
      ];

      for (const hash of validIpfsHashes) {
        expect(isIpfsHash(hash)).toBe(true);
      }
    });

    it("should identify valid IPFS CIDv1 hashes", () => {
      const validIpfsHashes = [
        "bafybeienmbhgvn6e3o64bp5hrvbyq4e6mz6lhvno34l7gs6dn4zsrco4qa",
        "bafybeiboz7ey6mntaa6q76wphs7rv7iyunmlmx3hgbh7h76cw2onfumpce",
        "ipfs://bafybeicrxib6cjylxkjzhww4a37car2mxpcom7ascfe4aojc4lzwz4y6wq",
      ];

      for (const hash of validIpfsHashes) {
        expect(isIpfsHash(hash)).toBe(true);
      }
    });

    it("should reject invalid IPFS hashes", () => {
      const invalidIpfsHashes = [
        "B8aAbNq7HzJThWmyaeuzv3VPXyqTcnogmK3VNjafHf9V", // Arweave ID
        `Qm${"x".repeat(20)}`, // Too short for CIDv0
        `ba${"x".repeat(10)}`, // Too short for CIDv1
        "invalid-hash",
        "",
        "not-a-hash-at-all",
      ];

      for (const hash of invalidIpfsHashes) {
        expect(isIpfsHash(hash)).toBe(false);
      }
    });
  });

  describe("checkIfContentHasBeenUpdated", () => {
    it("should return false for undefined content ID", async () => {
      const result = await checkIfContentHasBeenUpdated(undefined);
      expect(result).toBe(false);
    });

    it("should return false for empty content ID", async () => {
      const result = await checkIfContentHasBeenUpdated("");
      expect(result).toBe(false);
    });

    it("should return false for IPFS hashes (immutable content)", async () => {
      const ipfsHashes = [
        "QmPPiWwA7io6G7bmPbEncX7mdMjQQ54gDuqWScJW9WnHr7",
        "ipfs://QmfHgwVM1s6JfzxUu3icjsaJzipmGkshECUhtx9jaAoR2A",
        "bafybeihwevvzheayqnl2tjp4vrogynmw2j3am7s4hcmqntwo7a5qzsgfxy",
      ];

      for (const hash of ipfsHashes) {
        const result = await checkIfContentHasBeenUpdated(hash);
        expect(result).toBe(false);
      }
    });

    it("should return false for unknown content format", async () => {
      const unknownFormats = [
        "unknown-format-123",
        "not-ipfs-or-arweave",
        "123456789",
      ];

      for (const format of unknownFormats) {
        const result = await checkIfContentHasBeenUpdated(format);
        expect(result).toBe(false);
      }
    });
  });

  describe("edge cases", () => {
    it("should handle prefixed and non-prefixed IDs consistently", () => {
      const baseArweaveId = "B8aAbNq7HzJThWmyaeuzv3VPXyqTcnogmK3VNjafHf9V";
      const prefixedArweaveId = `ar://${baseArweaveId}`;

      expect(isArweaveTransactionId(baseArweaveId)).toBe(true);
      expect(isArweaveTransactionId(prefixedArweaveId)).toBe(true);

      const baseIpfsHash = "QmfHgwVM1s6JfzxUu3icjsaJzipmGkshECUhtx9jaAoR2A";
      const prefixedIpfsHash = `ipfs://${baseIpfsHash}`;

      expect(isIpfsHash(baseIpfsHash)).toBe(true);
      expect(isIpfsHash(prefixedIpfsHash)).toBe(true);
    });

    it("should not misidentify one format as another", () => {
      const arweaveId = "DU6u_F3pK62mHHC6CTMN0iTXyBQwJocRcruQUg0J4TE";
      const ipfsHash = "QmYsYonR4jfP1thwKNiaX5wKMYsPujgF8GGdzLQyVH6KFG";

      // Arweave ID should not be identified as IPFS
      expect(isIpfsHash(arweaveId)).toBe(false);
      expect(isArweaveTransactionId(arweaveId)).toBe(true);

      // IPFS hash should not be identified as Arweave
      expect(isArweaveTransactionId(ipfsHash)).toBe(false);
      expect(isIpfsHash(ipfsHash)).toBe(true);
    });

    it("should handle mixed case inputs", () => {
      const mixedCaseArweave = "b8aAbNq7HzJThWmyaeuzv3VPXyqTcnogmK3VNjafHf9V";
      const mixedCaseIpfs = "qmYjtig7VJQ6XsnUjqqJvj7QaMcCAwtrgNdahSiFofrE7o";

      // Current implementation is case-sensitive
      expect(isArweaveTransactionId(mixedCaseArweave)).toBe(true);
      // IPFS CIDv0 hashes starting with "qm" (lowercase) should be rejected
      expect(isIpfsHash(mixedCaseIpfs)).toBe(false);
    });
  });
});

import { IrysQuery } from "../config/irys";
import { ARWEAVE_BACKEND_WALLET_PUBLIC_ADDRESS } from "../constants/arweave";

export const checkIfArweaveIdHasBeenUpdated = async (
  txOriginId: string,
  lastUpdated?: Date,
) => {
  try {
    const fromAddress = ARWEAVE_BACKEND_WALLET_PUBLIC_ADDRESS;
    const results = await IrysQuery.search("irys:transactions")
      .tags([{ name: "Root-TX", values: [txOriginId] }])
      .from([fromAddress])
      .sort("DESC");

    if (results.length === 0) {
      return false;
    }

    // check most recent update and compare to lastUpdated
    const mostRecentUpdate = results[0];
    const updatedDate = new Date(mostRecentUpdate.timestamp);
    if (lastUpdated && updatedDate <= lastUpdated) {
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error checking if Arweave ID has been updated", error);
    return false;
  }
};

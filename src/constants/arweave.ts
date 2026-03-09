export const ARWEAVE_BACKEND_WALLET_PUBLIC_ADDRESS = process.env
  .ARWEAVE_BACKEND_WALLET_PUBLIC_ADDRESS
  ? process.env.ARWEAVE_BACKEND_WALLET_PUBLIC_ADDRESS
  : "0xcc48cADf236B6327EEE55edbB37aAdE35fE885D2";

export const ARWEAVE_GATEWAY = "https://gateway.irys.xyz/";

// NOTE: mutable gateway is currently broken.
// NOTE: mutable references aren't necessary for audio/image assets
export const ARWEAVE_GATEWAY_MUTABLE = "https://gateway.irys.xyz/mutable/";

interface User {
  id: string;
  name: string;
  handle: string;
  email: string;
  description: string;
  picture_uri: string;
  isArtist: boolean;
  isCurator: boolean;
  isEmailVerified: boolean;
  accepts_system_emails: boolean;
  isAdmin: boolean;
  ensName: string | null;
  ensAvatar: string | null;
}

interface HasuraClaims {
  "x-hasura-user-id": string;
  "x-hasura-default-role": string;
  "x-hasura-allowed-roles": string[];
}

interface DecodedJwt {
  user: User;
  userId: string;
  "https://hasura.io/jwt/claims": HasuraClaims;
  ia?: number;
}

export const base64UrlDecode = (str: string) => {
  // convert b64url to b64
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  // add padding if missing
  while (base64.length % 4) {
    base64 += "=";
  }

  const raw = atob(base64);
  const rawLength = raw.length;
  const array = new Uint8Array(new ArrayBuffer(rawLength));

  for (let i = 0; i < rawLength; i++) {
    array[i] = raw.charCodeAt(i);
  }

  const decoder = new TextDecoder("utf-8");
  return decoder.decode(array);
};

export const extractUserFromJwt = (jwt: string): User => {
  const parts = jwt.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid JWT");
  }

  const decodedPayload = base64UrlDecode(parts[1]);
  const payload = JSON.parse(decodedPayload) as DecodedJwt;

  return payload.user;
};

import type { Context } from "elysia";
import { extractUserFromJwt } from "./jwt";

type Headers = Context["headers"];
type Set = Context["set"];

export interface AuthParams {
  headers: Headers;
  set: Set;
  user?: { id: string };
  artistCheck?: boolean;
  adminOnly?: boolean;
  secret?: {
    name: string;
    key: string;
  };
}

const ADMIN_KEY = process.env.ADMIN_KEY;

export const authenticate = (authParams: AuthParams) => {
  if (!authParams.headers.authorization) {
    authParams.set.status = 401;
    return {
      error: "Unauthorized, missing bearer token",
    };
  }

  const token = authParams.headers.authorization.split(" ")[1];

  if (token === ADMIN_KEY && authParams.adminOnly) {
    // no op
    return;
  }

  if (authParams.secret) {
    const { key, name } = authParams.secret;
    if (authParams.headers["x-secret-key"] !== key) {
      authParams.set.status = 401;
      return {
        error: `Unauthorized, missing or incorrect secret key for ${name}`,
      };
    }
  }

  if (token !== ADMIN_KEY) {
    if (authParams.adminOnly) {
      authParams.set.status = 401;
      return {
        error: "Unauthorized, missing or incorrect admin key",
      };
    }

    // validate token
    const extractedUser = extractUserFromJwt(token);
    if (!extractedUser || !extractedUser.id) {
      authParams.set.status = 401;
      return {
        error: "Unauthorized, invalid token",
      };
    }

    if (authParams.artistCheck && !extractedUser.isArtist) {
      authParams.set.status = 401;
      return {
        error: "Unauthorized, user is not an artist",
      };
    }

    if (authParams.user) {
      authParams.user.id = extractedUser.id;
    }
  } else {
    authParams.set.status = 401;
    return {
      error: "Unauthorized, invalid token",
    };
  }
};

import type Elysia from "elysia";

export const health = (app: Elysia) =>
  app
    .get(
      "/health",
      () => {
        return "ok";
      },
      {
        detail: {
          summary: "Healthcheck endpoint",
          description: "get server health",
        },
      },
    )
    .get(
      "/api/v2/health",
      () => {
        return "ok";
      },
      {
        detail: {
          summary: "Healthcheck endpoint",
          description: "get server health",
        },
      },
    );

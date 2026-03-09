import { describe, expect, it, mock, test } from "bun:test";
import { app } from "../src/index";

describe("Server Routes", () => {
  // Index route tests
  describe("GET /", () => {
    it("should return a 200 status code", async () => {
      const request = new Request("http://localhost:3000/");
      const response = await app.handle(request);

      expect(response.status).toBe(200);
    });

    it("should return the correct content type", async () => {
      const request = new Request("http://localhost:3000/");

      const response = await app.handle(request);

      expect(response.headers.get("content-type")).toContain(
        "application/json",
      );
    });

    it("should return a valid response body", async () => {
      const request = new Request("http://localhost:3000/");

      const response = await app.handle(request);

      const body = await response.json();
      expect(body).toBeDefined();
    });
  });

  // Health route tests
  describe("GET /health", () => {
    it("should return a 200 status code", async () => {
      const request = new Request("http://localhost:3000/health");
      const response = await app.handle(request);

      expect(response.status).toBe(200);
    });

    it("should return the correct content type", async () => {
      const request = new Request("http://localhost:3000/health");

      const response = await app.handle(request);

      expect(response.headers.get("content-type")).toContain(
        "application/json",
      );
    });

    it("should return a status field in response", async () => {
      const request = new Request("http://localhost:3000/health");

      const response = await app.handle(request);

      const body = await response.json();
      expect(body).toHaveProperty("status");
      // expect(body.status).toBe("ok");
    });
  });
});

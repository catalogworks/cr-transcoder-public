import type Elysia from "elysia";
import { t } from "elysia";
import { authenticate } from "../utils/auth";
import { getFilesInTmpPath, removeFileFromTmpPath } from "../utils/fileUtils";

export const files = (app: Elysia) =>
  app.guard(
    {
      beforeHandle({ headers, set }) {
        return authenticate({
          headers: headers,
          set: set,
          adminOnly: true,
        });
      },
    },
    (app) =>
      app
        .get(
          "/files",
          async ({ set, request }) => {
            try {
              const files = await getFilesInTmpPath();
              return files;
            } catch (error) {
              console.error(error);
              set.status = 500;
              return {
                error: "failed to get files",
              };
            }
          },
          {
            detail: {
              summary: "view files in /tmp/ directory",
              description: "get server files",
            },
          },
        )
        .post(
          "/removeFile",
          async ({ body, set, request }) => {
            try {
              const { fileName } = body;
              const result = await removeFileFromTmpPath(fileName);
              set.status = 200;
              return {
                removed: true,
              };
            } catch (error) {
              console.error(error);
              set.status = 500;
              return {
                error: "failed to remove file",
              };
            }
          },
          {
            body: t.Object({
              fileName: t.String(),
            }),
          },
        ),
  );

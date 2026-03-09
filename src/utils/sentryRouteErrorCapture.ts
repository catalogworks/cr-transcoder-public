import * as Sentry from "@sentry/bun";
import { Elysia } from "elysia";

/**
 * Configuration options for the Sentry error capture middleware
 */
interface SentryRouteErrorCaptureConfig {
  /**
   * Optional flag to capture body validation errors
   */
  captureValidationErrors?: boolean;
  /**
   * Optional flag to capture body parse errors
   */
  captureParseErrors?: boolean;
  /**
   * Optional flag to include request details in the Sentry error report
   */
  includeRequestDetails?: boolean;
  /**
   * Optional flag to include request bodies in the Sentry error report
   */
  includeBodies?: boolean;

  /**
   * Optional custom error handler function
   */
  customErrorHandler?: (
    code:
      | number
      | "UNKNOWN"
      | "VALIDATION"
      | "NOT_FOUND"
      | "PARSE"
      | "INTERNAL_SERVER_ERROR"
      | "INVALID_COOKIE_SIGNATURE"
      | "INVALID_FILE_TYPE",
    error: unknown,
    set: unknown,
  ) => unknown;
}

/**
 * Sentry error handler middleware plugin for Elysia
 * @param options Options for configuring the error capture
 * @returns Elysia error handler middleware plugin
 */
export const sentryRouteErrorCapture = (
  options: SentryRouteErrorCaptureConfig = {},
) => {
  return new Elysia({
    name: "Service.sentryRouteErrorCapture",
  }).onError(
    { as: "global" },
    ({ code, error, set, path, request, body, query, headers }) => {
      if (options.customErrorHandler) {
        return options.customErrorHandler(code, error, set);
      }

      if (
        (code === "VALIDATION" && options.captureValidationErrors !== false) ||
        (code === "PARSE" && options.captureParseErrors !== false) ||
        (code !== "VALIDATION" && code !== "PARSE")
      ) {
        Sentry.withScope((scope) => {
          scope.setTag("errorCode", code);
          scope.setExtras({
            code: code,
            path: path,
            cause:
              code === "VALIDATION" || code === "PARSE"
                ? error.cause
                : "unknown",
            errorDetails: error,
          });

          if (options.includeRequestDetails) {
            if (options.includeBodies) {
              try {
                scope.setExtra("requestBody", body);
              } catch (e) {
                scope.setExtra("requestBody", "[error parsing body]");
                scope.setExtra("bodySanitizationError", e);
              }
            }
            scope.setExtras({
              requestQuery: query,
              requestHeaders: headers,
              requestMethod: request.method,
              requestUrl: request.url,
            });
          }

          scope.setLevel("error");
          Sentry.captureException(error);
        });
      }
    },
  );
};

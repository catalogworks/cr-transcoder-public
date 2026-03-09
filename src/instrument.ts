import * as Sentry from "@sentry/bun";

// Call before importing any other modules
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 1.0, // 100% of transactions
  environment: process.env.NODE_ENV,
  integrations: [Sentry.bunServerIntegration()],
});

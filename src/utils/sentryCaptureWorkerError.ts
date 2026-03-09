import * as Sentry from "@sentry/bun";

interface SentryCaptureWorkerErrorInput {
  workerName: string;
  error: Error | unknown;
  jobId: string;
  additionalData?: Record<string, unknown>;
}

export const sentryCaptureWorkerError = (
  input: SentryCaptureWorkerErrorInput,
) => {
  Sentry.withScope((scope) => {
    scope.setTag("workerName", input.workerName);
    scope.setTag("jobId", input.jobId);

    if (input.additionalData) {
      scope.setExtras(input.additionalData);
    }

    scope.setLevel("error");
    Sentry.captureException(input.error);
  });
};

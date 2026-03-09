export interface FetchWithRetryOptions {
  maxRetries?: number;
  initialDelay?: number;
  maxDelay?: number;
  timeout?: number;
}

export async function fetchWithRetry(
  url: string,
  options: RequestInit & FetchWithRetryOptions = {},
): Promise<Response> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 10000,
    timeout = 30000,
    ...fetchOptions
  } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...fetchOptions,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP error, status: ${response.status}`);
      }

      clearTimeout(timeoutId);
      return response;
    } catch (error) {
      const isLastAttempt = attempt === maxRetries - 1;
      if (isLastAttempt) {
        clearTimeout(timeoutId);
        throw new Error(
          `Failed to fetch ${url} after ${maxRetries} attempts: ${error}`,
        );
      }

      const delay = Math.min(initialDelay * 2 ** attempt, maxDelay);

      console.warn(
        `Failed to fetch ${url}, retrying in ${delay}ms (${attempt + 1}/${maxRetries})`,
      );

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  // should not be reached
  throw new Error(
    "fetchWithRetry: unexpected end of retry loop - this should not happen",
  );
}

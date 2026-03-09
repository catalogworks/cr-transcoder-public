import { createPinoLogger } from "@bogeychan/elysia-logger";

const defaultPinoTransport = {
  target: "pino-pretty",
  options: {
    colorize: true,
  },
} as const;

const transports = [defaultPinoTransport];

export const pinoLogger = createPinoLogger({
  level: "debug",
  timestamp: true,
  transport: {
    targets: transports,
  },
});

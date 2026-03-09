import { pinoLogger } from "../config/logging";

const faces = {
    happy: "ヽ(•‿•)ノ",
    sad: "〈╥﹏╥〉",
    suprised: "ヽ(⊙_⊙ )ﾉ",
    yeah: "(◐︿◑)",
    shocked: "(´•_•`)",
    embarassed: "⚆︿⚆",
    hello: "╰( ▪‿▪)╮",
    look: "【⚆ _ ⚆】",
    zoinks: "(ó︹ò ｡)",
    yipee: "ⅽ(-‿◦)ↄ",
    observe: "(ʘ‿ʘ)",
    uwu: "(｡◕‿◕｡)",
} as const;

const colors = {
    red: "31",
    green: "32",
    yellow: "33",
    blue: "34",
    magenta: "35",
    cyan: "36",
    white: "37",
    "bright-red": "91",
    "bright-green": "92",
    "bright-yellow": "93",
    "bright-blue": "94",
    "bright-magenta": "95",
    "bright-cyan": "96",
    "bright-white": "97",
    gray: "90",
} as const;

type PrefixColorType = keyof typeof colors;

type ScopeType =
    | `[${string}]`
    | `[${string}:${string}]`
    | `[${string}:${string}:${string}]`;

type FaceType = keyof typeof faces;

type LogLevel =
    | "debug"
    | "info"
    | "warn"
    | "error"
    | "fatal"
    | "trace"
    | "silent";

export type ClogFunction = (
    scope: ScopeType,
    prefixColor: PrefixColorType,
    face: FaceType,
    level: LogLevel,
    ...messages: unknown[]
) => void;
export type ScopedClogFunction = (
    prefixColor: PrefixColorType,
    face: FaceType,
    level: LogLevel,
    ...messages: unknown[]
) => void;

export const logPrefixColor = (color: PrefixColorType): string => {
    return `\x1b[${colors[color]}m%s\x1b[0m`;
};

export const logFace = (face: FaceType): string => {
    return faces[face];
};

const formatPinoMessage = (
    scope: ScopeType,
    color: PrefixColorType,
    face: FaceType,
    message: string,
): string => {
    const colorCode = `\x1b[${colors[color]}m`;
    const resetColor = "\x1b[0m";
    return `${colorCode}${scope} ${faces[face]} - ${message}${resetColor}`;
};

export const customPinoLog = (
    level: LogLevel,
    scope: ScopeType,
    color: PrefixColorType,
    face: FaceType,
    message: string,
    ...additionalMessages: unknown[]
) => {
    const additionalData =
        additionalMessages.length > 0 ? { ...additionalMessages } : {};

    const formattedMessage = formatPinoMessage(scope, color, face, message);
    pinoLogger[level]({
        msg: formattedMessage,
        ...additionalData,
    });
};

/**
 * Logs a message to the console with a scope, prefix color, and face
 * @param scope - The scope of the log
 * @param prefixColor - The color of the prefix
 * @param face - The face to use
 * @param messages - The messages to log
 * @returns {void}
 */
export const clog = (
    scope: ScopeType,
    prefixColor: PrefixColorType,
    face: FaceType,
    level: LogLevel,
    ...messages: unknown[]
) => {
    if (process.env.NODE_ENV === "production") {
        customPinoLog(
            level,
            scope,
            prefixColor,
            face,
            messages[0] as string,
            ...messages.slice(1),
        );
    } else {
        console.log(
            logPrefixColor(prefixColor),
            `${scope} ${logFace(face)} `,
            logPrefixColor(prefixColor),
            ...messages,
        );
    }
};

export const createScopedClog = (scope: ScopeType) => {
    return (
        prefixColor: PrefixColorType,
        face: FaceType,
        level: LogLevel,
        ...messages: unknown[]
    ) => {
        clog(scope, prefixColor, face, level, ...messages);
    };
};
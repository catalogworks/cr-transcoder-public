export const extractYearFromTimestamp = (timestamp: string): string => {
  try {
    const date = new Date(timestamp);
    return date.getFullYear().toString();
  } catch (error) {
    throw new Error(`Invalid timestamp format: ${timestamp}`);
  }
};

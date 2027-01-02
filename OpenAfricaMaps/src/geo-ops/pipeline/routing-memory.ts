/** Peak of `osrm-extract` for Mali, 174 MB: 13 times the file by car, 17 by motorcycle. */
const MEMORY_PER_BYTE = 17;
const GB = 1024 ** 3;

/** What to say when the routes of a file may need more memory than there is. */
export function memoryWarning(
  extractBytes: number,
  availableBytes: number = process.availableMemory(),
): string | null {
  const needed = extractBytes * MEMORY_PER_BYTE;
  if (needed <= availableBytes) return null;
  return (
    `These routes need about ${(needed / GB).toFixed(1)} GB of memory, and ` +
    `${(availableBytes / GB).toFixed(1)} GB are free: the system may stop the ` +
    'calculation. Disable some countries, or add memory.'
  );
}

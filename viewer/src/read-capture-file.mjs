/**
 * Blob.text() silently replaces malformed UTF-8, potentially changing captured
 * evidence. Match the CLI, and keep I/O errors distinct from decoding failures.
 * @param {File} file
 * @param {number} [limit] Bytes for a folder preview. A clipped multibyte
 * character at the end is buffered and discarded, never replaced.
 * @returns {Promise<string>}
 */
export async function readCaptureFile(file, limit = file.size) {
  const partial = limit < file.size;
  const bytes = await (partial ? file.slice(0, limit) : file).arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: partial });
  } catch {
    throw new Error(`${file.name} is not valid UTF-8. Choose a UTF-8 NDJSON capture.`);
  }
}

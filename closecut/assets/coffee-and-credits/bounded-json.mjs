export class PayloadTooLarge extends Error {}

export async function readBoundedJson(message, maxBytes) {
  const length = message.headers.get("Content-Length");
  if (length && /^\d+$/.test(length) && Number(length) > maxBytes) {
    void message.body?.cancel().catch(() => {});
    throw new PayloadTooLarge();
  }
  if (!message.body) throw new SyntaxError("Missing body");
  const reader = message.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new PayloadTooLarge();
      }
      bytes.set(value, offset);
      offset += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset)));
}

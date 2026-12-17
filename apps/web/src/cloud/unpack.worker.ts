import { unzipSync } from 'fflate';

self.onmessage = (event: MessageEvent<Uint8Array>) => {
  try {
    const files = unzipSync(event.data);
    self.postMessage({ files }, { transfer: [...new Set(Object.values(files).map(file => file.buffer))] });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};

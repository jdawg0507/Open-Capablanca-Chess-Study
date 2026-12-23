/// <reference lib="webworker" />

// Bridge Vite module worker to the single-threaded Stockfish 19 WASM build served from /public/stockfish/
let engineWorker: Worker | null = null;
const pending: string[] = [];

function init() {
  try {
    engineWorker = new Worker('/stockfish/stockfish-19-lite-single.js');
    engineWorker.onmessage = (event: MessageEvent) => {
      self.postMessage(event.data);
    };
    engineWorker.onerror = (err) => {
      self.postMessage(`__ENGINE_ERROR__:${err.message || 'Stockfish worker failed to load'}`);
    };
    while (pending.length > 0) {
      const cmd = pending.shift();
      if (cmd) engineWorker.postMessage(cmd);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to initialize Stockfish worker';
    self.postMessage(`__ENGINE_ERROR__:${message}`);
  }
}

self.onmessage = (event: MessageEvent<string>) => {
  const cmd = event.data;
  if (!engineWorker) {
    pending.push(cmd);
    return;
  }
  engineWorker.postMessage(cmd);
};

init();

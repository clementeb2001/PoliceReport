'use strict';
// Keep weights warm between requests. Clear the model context after each passage.
let warm;
self.document = { baseURI: self.location.href };
self.onmessage = async ({ data: { system, text } }) => {
  let stage = 'cache';
  try {
    if (!warm) {
      const cache = await caches.open('pr-qwen-05-q4-1');
      async function read(name) {
        const response = await cache.match(new URL('./_local/' + name, self.location.href).href);
        if (!response) throw Error();
        if (name === 'weights') {
          const chunks = [];
          for (let i = 0; i < 30; i++)
            chunks.push(await (await cache.match(new URL('./_local/weights-' + i, self.location.href).href)).blob());
          return new Blob(chunks);
        }
        return response.blob();
      }
      const [runtime, binary, weights] = await Promise.all(['runtime', 'wasm', 'weights'].map(read));
      // Revalidate executable assets even if another page shares the cache origin.
      async function verify(blob, expected) {
        const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        if (Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('') !== expected)
          throw Error();
      }
      await verify(runtime, '29e4320f49c2d7a5b55233146d80f32a0b92443d8594fa88f06efa72f18238fa');
      await verify(binary, '529c780d43cb57cb9ac7ef4c42e16463afb0b2dec4ecaae9a6df8179c435fd71');
      await verify(weights, '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db');
      stage = 'runtime';
      const runtimeUrl = URL.createObjectURL(runtime);
      const { Wllama } = await import(runtimeUrl);
      const quiet = () => {};
      const engine = new Wllama(
        { 'single-thread/wllama.wasm': URL.createObjectURL(binary) },
        { logger: { log: quiet, warn: quiet, error: quiet, debug: quiet }, suppressNativeLog: true }
      );
      stage = 'load';
      await engine.loadModel([weights], { n_ctx: 2048, n_threads: 1, n_batch: 128 });
      warm = engine;
    }
    const engine = warm;
    stage = 'inference';
    if (text.includes('<|')) throw Error();
    const prompt =
      '<|im_start|>system\n' + system + '<|im_end|>\n<|im_start|>user\n' + text + '<|im_end|>\n<|im_start|>assistant\n';
    const count = (await engine.tokenize(prompt, true)).length;
    if (count > 1260) {
      postMessage({ error: 'length' });
      return;
    }
    const limit = Math.min(740, Math.max(120, Math.ceil(text.length * 0.8)));
    let generated = 0;
    const result = await engine.createCompletion(prompt, {
      nPredict: limit,
      sampling: { temp: 0, top_k: 1 },
      onNewToken() {
        generated++;
        if (generated % 12 === 0) postMessage({ generated });
      }
    });
    if (generated === limit || !result.trim() || result.includes('<|')) throw Error();
    postMessage({ result });
  } catch {
    postMessage({ error: stage });
  } finally {
    // Kein Text eines Abschnitts darf in den nächsten Auftrag gelangen, auch nicht nach einem Fehler.
    await warm?.kvClear().catch(() => {});
  }
};

// =========================================
// DREVIK — WORKER DA TINTA
// =========================================
import { sampleAllShapes } from './ink-sampler.js?v=20';

self.addEventListener('message', async ({ data }) => {
    try {
        const { shapes, dust, rand } = await sampleAllShapes(data.baseUrl, data.count);
        const buffers = shapes.flatMap(shape => [shape.positions.buffer, shape.colors?.buffer].filter(Boolean)).concat(dust.buffer, rand.buffer);
        self.postMessage({ shapes, dust, rand }, buffers);
    } catch (error) {
        self.postMessage({ error: String(error) });
    }
});

// =========================================
// DREVIK — JORNADA DE TINTA (WebGL)
// Um único campo de partículas que assume a forma de cada estampa.
// Desenha direto na placa de vídeo, sem biblioteca, e só quando algo muda.
// =========================================
import { checkCard, createWatch, linked, strength, weaken } from './forca.js?v=1';

const VERTEX = /* glsl */ `
    // Posições chegam compactadas em 16 bits, entre -1 e 1.
    // Só as duas formas da passagem atual vão para a placa, e não as seis
    attribute vec4 aFrom;
    attribute vec4 aTo;
    attribute vec4 aGold;
    attribute vec4 aRand;

    // Quanto da passagem já andou, de 0 a 1
    uniform float uLocal;
    uniform float uTime;
    // Caixa de cada forma na tela: centro x, centro y, tamanho e profundidade
    uniform vec4 uBoxFrom;
    uniform vec4 uBoxTo;
    uniform float uSize;
    // Grão proporcional ao tamanho de cada forma: a estampa grande continua cheia de tinta
    uniform vec2 uGrain;
    uniform float uGoldMix;
    uniform float uOpacity;
    uniform vec3 uInk;
    uniform vec2 uPointer;
    uniform float uPointerForce;
    // Inclinação do campo e lente da câmera
    uniform vec2 uTilt;
    uniform vec2 uLens;

    varying vec3 vColor;
    varying float vAlpha;

    vec3 fit(vec4 p, vec4 box) {
        return vec3(p.xy * box.z + box.xy, p.z * box.w);
    }

    void main() {
        // Cada grão parte em um instante diferente: a forma se desfaz em vez de deslizar
        float start = aRand.x * 0.45;
        float t = smoothstep(start, start + 0.55, uLocal);
        vec3 pos = mix(fit(aFrom, uBoxFrom), fit(aTo, uBoxTo), t);

        // Na passagem o grão vira poeira e faz um arco
        float travel = sin(t * 3.14159);
        pos.xy += vec2(
            sin(aRand.y * 40.0 + pos.y * 2.0 + uTime * 0.4),
            cos(aRand.z * 40.0 + pos.x * 2.0 - uTime * 0.3)
        ) * travel * (0.25 + aRand.w * 0.55);
        pos.z += travel * (aRand.y - 0.5) * 1.6;

        // O ponteiro afasta os grãos, como um dedo passando em tinta fresca
        vec2 away = pos.xy - uPointer;
        float push = (1.0 - smoothstep(0.0, 0.42, length(away))) * uPointerForce;
        pos.xy += normalize(away + 0.0001) * push * (0.16 + aRand.w * 0.14);
        pos.z += push * 0.3 * aRand.y;

        // Gira em y e depois em x; a câmera fica a 6 unidades
        vec2 s = sin(uTilt);
        vec2 c = cos(uTilt);
        pos = vec3(c.y * pos.x + s.y * pos.z, pos.y, c.y * pos.z - s.y * pos.x);
        pos = vec3(pos.x, c.x * pos.y - s.x * pos.z, s.x * pos.y + c.x * pos.z);
        float depth = 6.0 - pos.z;

        gl_Position = vec4(pos.xy * uLens, 0.0, depth);
        gl_PointSize = uSize * mix(uGrain.x, uGrain.y, t) * (0.9 + aRand.w * 0.25) * (6.0 / depth);

        // Só os grãos coloridos da porta guardam cor própria; os outros usam a tinta da fase
        vColor = mix(uInk, pow(aGold.rgb, vec3(0.4545)), uGoldMix * step(0.001, length(aGold.rgb)));
        vAlpha = uOpacity * (0.9 + aRand.y * 0.1);
    }
`;

const FRAGMENT = /* glsl */ `
    precision mediump float;
    varying vec3 vColor;
    varying float vAlpha;

    void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.4, 0.5, d)) * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
    }
`;

const CAMERA_DISTANCE = 6;
const FOCAL = 1 / Math.tan((35 * Math.PI) / 360);
const WORLD_HEIGHT = (2 * CAMERA_DISTANCE) / FOCAL;

// Amostragem fora da thread principal; sem suporte a Worker, roda aqui mesmo
const sampleShapes = (count) => {
    const baseUrl = new URL('../', import.meta.url).href;
    return new Promise((resolve, reject) => {
        const fallback = async () => {
            const { sampleAllShapes } = await import('./ink-sampler.js?v=20');
            resolve(await sampleAllShapes(baseUrl, count));
        };
        try {
            const worker = new Worker(new URL('./ink-worker.js?v=20', import.meta.url), { type: 'module' });
            worker.addEventListener('message', ({ data }) => {
                worker.terminate();
                if (data.shapes) resolve(data);
                else fallback().catch(reject);
            });
            worker.addEventListener('error', () => {
                worker.terminate();
                fallback().catch(reject);
            });
            worker.postMessage({ baseUrl, count });
        } catch {
            fallback().catch(reject);
        }
    });
};

const startProgram = (gl) => {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, source]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    return program;
};

export const createInkJourney = async (canvas, { count, slots = [] }) => {
    // Sem WebGL nem vale baixar as estampas
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('sem WebGL');

    checkCard(gl);
    // A placa monta o programa enquanto as estampas são lidas fora da página
    const first = startProgram(gl);
    const [{ shapes, dust, rand }] = await Promise.all([sampleShapes(count), linked(gl, first)]);
    // 0 é o DK, 1 a 4 as estampas, 5 a poeira
    const fields = [...shapes.map(shape => shape.positions), dust];
    const gold = shapes[1].colors;

    const uniforms = {
        uProgress: { value: 0 },
        uGoldMix: { value: 0 },
        uOpacity: { value: 1 },
        uInk: { value: [1, 1, 1] }
    };
    const order = new Float32Array(6).fill(5);
    slots.forEach(({ shape }, step) => { order[step] = shape; });
    const boxes = new Float32Array(15).fill(0);
    const grains = new Float32Array(6).fill(1);
    const pointer = { x: 99, y: 99, toX: 99, toY: 99, energy: 0, force: 0 };
    const tilt = { x: 0, y: 0, toX: 0, toY: 0 };

    let locations = {};
    let buffers = [];
    let places = [];
    let bound = -1;
    let size = 2;
    let aspect = 1;
    let still = 1;
    let visibleCount = count;
    let sizeBoost = 1;
    let maxDpr = strength() === 1 ? 1.5 : 2;
    let active = true;
    const covers = new Set();
    let dirty = true;
    const drawn = new Float32Array(12).fill(NaN);
    const current = new Float32Array(12);

    const fill = (data) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        return buffer;
    };
    const point = (place, buffer, type) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.vertexAttribPointer(place, 4, type, true, 0, 0);
    };

    // Também roda de novo quando o celular devolve a placa de vídeo depois de trocar de aplicativo
    const setup = (program = startProgram(gl)) => {
        if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
            throw new Error(gl.getProgramInfoLog(program) || 'shader');
        }
        gl.useProgram(program);
        buffers = fields.map(fill);
        places = ['aFrom', 'aTo', 'aGold', 'aRand'].map(name => gl.getAttribLocation(program, name));
        places.forEach(place => gl.enableVertexAttribArray(place));
        point(places[2], fill(gold), gl.UNSIGNED_BYTE);
        point(places[3], fill(rand), gl.UNSIGNED_SHORT);
        bound = -1;
        locations = {};
        ['uLocal', 'uTime', 'uBoxFrom', 'uBoxTo', 'uSize', 'uGrain', 'uGoldMix', 'uOpacity', 'uInk', 'uPointer', 'uPointerForce', 'uTilt', 'uLens']
            .forEach(name => { locations[name] = gl.getUniformLocation(program, name); });
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.clearColor(0, 0, 0, 0);
        gl.viewport(0, 0, canvas.width, canvas.height);
        dirty = true;
    };

    const resize = () => {
        const width = window.innerWidth;
        const height = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        const w = Math.round(width * dpr);
        const h = Math.round(height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            gl.viewport(0, 0, w, h);
        }
        aspect = width / height;

        const unitsPerPx = WORLD_HEIGHT / height;
        // Menos partículas pedem grãos maiores para cobrir a mesma área
        const few = count <= 90000;
        const density = Math.sqrt(count / (few ? 90000 : 260000));
        // Cada caixa é medida em relação à seção que a contém, que ocupa a tela quando a forma aparece
        slots.forEach(({ slot, frame, aspect: side, shape: i }) => {
            const r = slot.getBoundingClientRect();
            const f = frame.getBoundingClientRect();
            if (!r.width || !r.height) return;
            // O DK é normalizado pela largura da imagem; as estampas, pela altura da área
            const measure = side === 'width' ? r.width : r.height;
            boxes[i * 3] = (r.left - f.left + r.width / 2 - width / 2) * unitsPerPx;
            boxes[i * 3 + 1] = (height / 2 - (r.top - f.top + r.height / 2)) * unitsPerPx;
            boxes[i * 3 + 2] = measure * unitsPerPx;
            const reference = (side === 'width' ? (few ? 330 : 690) : (few ? 400 : 590)) * density;
            grains[i] = Math.min(Math.max(measure / reference, 0.85), 3.4);
        });
        size = (width < 768 ? 1.05 : 1.15) * dpr * sizeBoost;
        dirty = true;
    };

    setup(first);
    resize();

    window.addEventListener('pointermove', (event) => {
        const x = event.clientX / window.innerWidth - 0.5;
        const y = event.clientY / window.innerHeight - 0.5;
        pointer.toX = x * WORLD_HEIGHT * aspect;
        pointer.toY = -y * WORLD_HEIGHT;
        pointer.energy = 1;
        tilt.toY = x * 0.22;
        tilt.toX = y * 0.12;
    }, { passive: true });
    window.addEventListener('resize', resize);
    // Fontes carregando, rotação ou texto mudando de tamanho também mexem nas caixas
    if ('ResizeObserver' in window) {
        const observer = new ResizeObserver(resize);
        slots.forEach(({ slot }) => observer.observe(slot));
    }

    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => setup());

    // Aparelho sofrendo: primeiro menos resolução, depois menos grãos, em vez de travar
    const watch = createWatch(() => {
        if (maxDpr > 1.5 && window.devicePixelRatio > 1.5) maxDpr = 1.5;
        else if (visibleCount > count * 0.45) {
            visibleCount = Math.floor(visibleCount * 0.72);
            sizeBoost *= 1.12;
        } else if (maxDpr > 1 && window.devicePixelRatio > 1) maxDpr = 1;
        else return;
        weaken();
        resize();
    });

    // Troca o par de formas da passagem
    const box = new Float32Array(4);
    const bind = (step) => {
        [step, step + 1].forEach((at, i) => {
            const kind = order[Math.min(at, 5)];
            if (bound !== step) point(places[i], buffers[kind], gl.SHORT);
            // A poeira não tem caixa: cobre a tela toda
            if (kind === 5) box.set([0, 0, 4, 4]);
            else box.set([boxes[kind * 3], boxes[kind * 3 + 1], boxes[kind * 3 + 2], 1]);
            gl.uniform4fv(i ? locations.uBoxTo : locations.uBoxFrom, box);
        });
        gl.uniform2f(locations.uGrain, grains[order[Math.min(step, 5)]], grains[order[Math.min(step + 1, 5)]]);
        bound = step;
    };

    return {
        uniforms,
        setActive: (value) => {
            active = value;
            canvas.style.visibility = value ? 'visible' : 'hidden';
        },
        // A foto cobre a tela inteira: não há o que desenhar atrás dela
        setCovered: (index, value) => {
            if (value) covers.add(index); else covers.delete(index);
        },
        // Perto da troca pela foto o campo endireita, para os grãos caírem em cima da estampa
        setStill: (value) => {
            still = value;
        },
        tick: (seconds, delta) => {
            if (!active || covers.size || gl.isContextLost()) return;

            pointer.x += (pointer.toX - pointer.x) * 0.14;
            pointer.y += (pointer.toY - pointer.y) * 0.14;
            pointer.energy *= Math.pow(0.05, delta);
            pointer.force += (pointer.energy * still - pointer.force) * 0.1;
            if (pointer.force < 0.002) pointer.force = 0;
            tilt.x += (tilt.toX * still - tilt.x) * 0.05;
            tilt.y += (tilt.toY * still - tilt.y) * 0.05;

            // Nada mudou desde o último quadro: a imagem na tela continua valendo
            const progress = uniforms.uProgress.value;
            const ink = uniforms.uInk.value;
            const travelling = progress % 1 > 0.0005 && progress % 1 < 0.9995;
            current.set([
                progress, uniforms.uGoldMix.value, uniforms.uOpacity.value, ink[0], ink[1], ink[2],
                pointer.force, pointer.force ? pointer.x : 0, pointer.force ? pointer.y : 0,
                Math.round(tilt.x * 5000), Math.round(tilt.y * 5000), travelling ? seconds : 0
            ]);
            if (!dirty && current.every((value, i) => value === drawn[i])) {
                watch.reset();
                return;
            }
            drawn.set(current);
            dirty = false;
            watch.frame(delta);

            bind(Math.floor(progress));
            gl.uniform1f(locations.uLocal, progress - Math.floor(progress));
            gl.uniform1f(locations.uTime, seconds);
            gl.uniform1f(locations.uSize, size);
            gl.uniform1f(locations.uGoldMix, uniforms.uGoldMix.value);
            gl.uniform1f(locations.uOpacity, uniforms.uOpacity.value);
            gl.uniform3fv(locations.uInk, ink);
            gl.uniform2f(locations.uPointer, pointer.x, pointer.y);
            gl.uniform1f(locations.uPointerForce, pointer.force);
            gl.uniform2f(locations.uTilt, tilt.x, tilt.y);
            gl.uniform2f(locations.uLens, FOCAL / aspect, FOCAL);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.drawArrays(gl.POINTS, 0, visibleCount);
        }
    };
};

// =========================================
// DREVIK — JORNADA DE TINTA (WebGL)
// Um único campo de partículas que assume a forma de cada estampa.
// Desenha direto na placa de vídeo, sem biblioteca, e só quando algo muda.
// =========================================
const VERTEX = /* glsl */ `
    // Posições chegam compactadas em 16 bits, entre -1 e 1
    attribute vec4 aDk;
    attribute vec4 aDoor;
    attribute vec4 aPath;
    attribute vec4 aMirror;
    attribute vec4 aRuins;
    attribute vec4 aDust;
    attribute vec4 aGold;
    attribute vec4 aRand;

    uniform float uProgress;
    // Qual forma aparece em cada passo: o painel pode mudar a ordem das fases ou esconder uma
    uniform float uOrder[6];
    uniform float uTime;
    // Caixa de cada forma na tela (centro x, centro y, tamanho): 0 é o DK, 1 a 4 as estampas
    uniform vec3 uBox[5];
    uniform float uSize;
    // Grão proporcional ao tamanho de cada forma: a estampa grande continua cheia de tinta
    uniform float uGrain[6];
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

    vec3 fit(vec4 p, vec3 box) {
        return vec3(p.xy * box.z + box.xy, p.z);
    }

    // Cada forma ocupa a caixa que o CSS reservou para ela; a poeira cobre a tela toda
    vec3 shape(int i) {
        if (i <= 0) return fit(aDk, uBox[0]);
        if (i == 1) return fit(aDoor, uBox[1]);
        if (i == 2) return fit(aPath, uBox[2]);
        if (i == 3) return fit(aMirror, uBox[3]);
        if (i == 4) return fit(aRuins, uBox[4]);
        return aDust.xyz * 4.0;
    }

    float grain(int i) {
        if (i <= 0) return uGrain[0];
        if (i == 1) return uGrain[1];
        if (i == 2) return uGrain[2];
        if (i == 3) return uGrain[3];
        if (i == 4) return uGrain[4];
        return uGrain[5];
    }

    int kind(int i) {
        return int(uOrder[i > 5 ? 5 : i] + 0.5);
    }

    void main() {
        int from = int(floor(uProgress));
        float local = uProgress - float(from);

        // Cada grão parte em um instante diferente: a forma se desfaz em vez de deslizar
        float start = aRand.x * 0.45;
        float t = smoothstep(start, start + 0.55, local);
        vec3 pos = mix(shape(kind(from)), shape(kind(from + 1)), t);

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
        gl_PointSize = uSize * mix(grain(kind(from)), grain(kind(from + 1)), t) * (0.9 + aRand.w * 0.25) * (6.0 / depth);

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
            const { sampleAllShapes } = await import('./ink-sampler.js?v=19');
            resolve(await sampleAllShapes(baseUrl, count));
        };
        try {
            const worker = new Worker(new URL('./ink-worker.js?v=19', import.meta.url), { type: 'module' });
            worker.addEventListener('message', ({ data }) => {
                worker.terminate();
                if (data.shapes) resolve(data.shapes);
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

const buildProgram = (gl) => {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, source]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getProgramInfoLog(program) || 'shader');
    }
    return program;
};

export const createInkJourney = async (canvas, { count, slots = [] }) => {
    // Sem WebGL nem vale baixar as estampas
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('sem WebGL');

    const [dk, door, path, mirror, ruins] = await sampleShapes(count);
    const dust = new Int16Array(count * 4);
    const rand = new Uint16Array(count * 4);
    for (let i = 0; i < count * 4; i += 4) {
        dust[i] = (Math.random() - 0.5) * 2 * 32767;
        dust[i + 1] = (Math.random() - 0.5) * 1.6 * 32767;
        dust[i + 2] = ((Math.random() - 0.5) * 0.75 - 0.125) * 32767;
        for (let k = 0; k < 4; k++) rand[i + k] = Math.random() * 65535;
    }
    const attributes = {
        aDk: dk.positions,
        aDoor: door.positions,
        aPath: path.positions,
        aMirror: mirror.positions,
        aRuins: ruins.positions,
        aDust: dust,
        aGold: door.colors,
        aRand: rand
    };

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
    let size = 2;
    let aspect = 1;
    let still = 1;
    let visibleCount = count;
    let sizeBoost = 1;
    let maxDpr = 2;
    let slowFrames = 0;
    let sampledFrames = 0;
    let active = true;
    const covers = new Set();
    let dirty = true;
    const drawn = new Float32Array(12).fill(NaN);
    const current = new Float32Array(12);

    // Também roda de novo quando o celular devolve a placa de vídeo depois de trocar de aplicativo
    const setup = () => {
        const program = buildProgram(gl);
        gl.useProgram(program);
        Object.entries(attributes).forEach(([name, data]) => {
            const location = gl.getAttribLocation(program, name);
            const type = data instanceof Int16Array ? gl.SHORT : data instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_BYTE;
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
            gl.enableVertexAttribArray(location);
            gl.vertexAttribPointer(location, 4, type, true, 0, 0);
        });
        locations = {};
        ['uProgress', 'uOrder', 'uTime', 'uBox', 'uSize', 'uGrain', 'uGoldMix', 'uOpacity', 'uInk', 'uPointer', 'uPointerForce', 'uTilt', 'uLens']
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

    setup();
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
    canvas.addEventListener('webglcontextrestored', setup);

    // Aparelho sofrendo: primeiro menos resolução, depois menos grãos, em vez de travar
    const adapt = (delta) => {
        sampledFrames++;
        if (delta > 0.03) slowFrames++;
        if (sampledFrames < 60) return;
        if (slowFrames > 30) {
            if (maxDpr > 1.5 && window.devicePixelRatio > 1.5) {
                maxDpr = 1.5;
            } else if (visibleCount > count * 0.3) {
                visibleCount = Math.floor(visibleCount * 0.72);
                sizeBoost *= 1.12;
            }
            resize();
        }
        sampledFrames = 0;
        slowFrames = 0;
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
                sampledFrames = 0;
                slowFrames = 0;
                return;
            }
            drawn.set(current);
            dirty = false;
            adapt(delta);

            gl.uniform1f(locations.uProgress, progress);
            gl.uniform1f(locations.uTime, seconds);
            gl.uniform1fv(locations.uOrder, order);
            gl.uniform3fv(locations.uBox, boxes);
            gl.uniform1f(locations.uSize, size);
            gl.uniform1fv(locations.uGrain, grains);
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

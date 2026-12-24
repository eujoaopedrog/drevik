// =========================================
// DREVIK — O TECIDO DO MANIFESTO
// We don't fold: a seção é uma malha preta que chega amassada, com a frase
// estampada, e se estica com a rolagem. O mouse ou o dedo puxa o tecido, as
// letras vão junto e tudo volta ao lugar.
// WebGL 2 puro. Se algo falhar, a frase normal da página continua lá.
// =========================================

import { checkCard, createWatch, linked, strength, weaken } from './forca.js?v=1';

const QUAD = `#version 300 es
in vec2 aCorner;
void main() { gl_Position = vec4(aCorner, 0.0, 1.0); }`;

// O relevo vem de um tecido fino simulado (equação de placas de Föppl–von Kármán).
// img/tecido.webp traz dois panos, amassado e com caimento, e de cada um a
// inclinação em x, em y e a sombra. Aqui ele é ampliado uma vez só, sem degraus.
const RELIEF = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform float uSize;
layout(location = 0) out vec4 crumple;
layout(location = 1) out vec4 drape;

vec4 weights(float t) {
    float a = 1.0 - t;
    return vec4(a * a * a, 4.0 - 6.0 * t * t + 3.0 * t * t * t, 4.0 - 6.0 * a * a + 3.0 * a * a * a, t * t * t) / 6.0;
}
float smoothed(vec2 p, ivec2 panel) {
    ivec2 i = ivec2(floor(p));
    vec4 wx = weights(fract(p.x)), wy = weights(fract(p.y));
    float sum = 0.0;
    for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++)
        sum += wx[x] * wy[y] * texelFetch(uAtlas, ((i + ivec2(x, y) - 1 + 256) % 256) + panel * 256, 0).r;
    return sum;
}
vec4 relief(vec2 p, int row) {
    return vec4(smoothed(p, ivec2(2, row)), smoothed(p, ivec2(0, row)), smoothed(p, ivec2(1, row)), 1.0);
}
void main() {
    vec2 p = gl_FragCoord.xy / uSize * 256.0;
    crumple = relief(p, 0);
    drape = relief(p, 1);
}`;

const CLOTH = `#version 300 es
precision highp float;
uniform sampler2D uCrumple;
uniform sampler2D uDrape;
uniform sampler2D uPull;
uniform sampler2D uPrint;
uniform sampler2D uNoise;   // sorteio pronto: a placa lê em vez de calcular
uniform bool uPulled;       // alguém mexeu no pano, ou ele ainda balança
uniform vec2 uCanvas;     // tamanho em pixels de verdade
uniform vec2 uBox;        // tamanho em pixels de CSS
uniform float uFrom;     // onde a tela começa dentro do tecido
uniform vec2 uCells;
uniform float uUnit;
uniform float uRange;
uniform float uHem;       // sobra acima da seção, onde fica a barra do tecido
uniform float uOpen;      // 0 amassado, 1 esticado
uniform float uTime;
uniform vec4 uText;      // área dos parágrafos: ali o fio claro some
uniform vec3 uLamp;       // posição do cursor e força da luz
out vec4 color;

const vec3 CLOTH_COLOR = vec3(0.066, 0.065, 0.062);
const vec3 INK = vec3(0.925, 0.910, 0.875);
const vec3 GOLD = vec3(0.910, 0.694, 0.290);

vec4 relief(sampler2D map, vec2 at) {
    vec4 r = texture(map, at);
    r.yz = (r.yz - 0.5) * 3.6;
    return r;
}
float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return textureLod(uNoise, (i + f + 0.5) / 256.0, 0.0).r;
}

// Malha de perto; de longe sobra só a fibra, sem desenho repetido
float knit(vec2 px, float sharp) {
    vec2 g = px / vec2(3.4, 2.7);
    float side = abs(fract(g.x) - 0.5) * 2.0;
    float loop = 0.5 + 0.5 * sin((g.y + side * 0.6) * 6.2832);
    float fiber = noise(px * vec2(0.9, 0.34)) * 0.5 + noise(px * vec2(0.22, 0.75) + 40.0) * 0.5;
    return mix(fiber, loop * (1.0 - side * 0.5), 0.34 * sharp);
}

void main() {
    vec2 px = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) * (uBox.x / uCanvas.x);
    px.y += uFrom;
    if (px.y < 0.0 || px.y > uBox.y) { color = vec4(0.0); return; }
    vec2 p = px / uUnit;
    vec2 uv = px / uBox;

    // Quanto o tecido foi puxado aqui, e onde ele se juntou
    vec2 cell = 1.0 / uCells;
    vec4 pull = vec4(0.0);
    float squeezeX = 0.0, squeezeY = 0.0;
    if (uPulled) {
        pull = textureLod(uPull, uv, 0.0);
        squeezeX = textureLod(uPull, uv + vec2(cell.x, 0.0), 0.0).z - textureLod(uPull, uv - vec2(cell.x, 0.0), 0.0).z;
        squeezeY = textureLod(uPull, uv + vec2(0.0, cell.y), 0.0).z - textureLod(uPull, uv - vec2(0.0, cell.y), 0.0).z;
    }
    float strain = pull.w;
    vec2 q = p - pull.xy;

    // A frente que estica passa em diagonal, de cima para baixo
    vec2 reach = uBox / uUnit;
    vec4 soft = relief(uDrape, q / uRange + 0.13);
    vec4 hard = relief(uCrumple, q / uRange + 0.31);
    float s = clamp((q.x * 0.34 + q.y) / (reach.x * 0.34 + reach.y), 0.0, 1.0) + soft.y * 0.05;
    float folded = 1.0 - smoothstep(0.0, 0.62, uOpen * 1.72 - s);

    // O caimento respira devagar, como pano pendurado
    vec2 drift = vec2(sin(uTime * 0.21), cos(uTime * 0.17)) * 0.022;
    vec4 air = relief(uDrape, (q.yx * vec2(0.8, -0.8) + drift) / uRange + 0.57);
    float pinch = min(strain * 3.4, 0.6);
    float crush = mix(0.13, 0.95, folded) + pinch;
    float fall = mix(0.42, 0.30, folded);
    vec2 slope = hard.yz * crush + soft.yz * fall
        + vec2(-air.z, air.y) * 0.13 * (0.8 + 0.2 * sin(uTime * 0.4))
        + vec2(squeezeX, squeezeY) * uCells / reach * 0.045;
    float shadow = mix(1.0, hard.x, min(crush * 1.15, 1.0)) * mix(1.0, soft.x, 0.45);

    // As letras acompanham a dobra
    vec2 shift = slope * mix(0.006, 0.024, folded) + slope * min(strain, 0.25) * 0.04;
    vec2 printUv = ((q - shift) * uUnit) / uBox;
    vec2 clothPx = (q - shift * 0.8) * uUnit;

    // Barra do tecido, com a costura dupla
    float edge = q.y * uUnit - uHem * (0.42 + 0.14 * sin(q.x * 3.1 + 0.6) + 0.10 * sin(q.x * 7.3 + 2.0)) - clamp(slope.y, -1.0, 1.0) * min(5.0, uHem * 0.12);
    float inside = smoothstep(-0.7, 0.7, edge);
    if (inside <= 0.0) { color = vec4(0.0); return; }

    vec3 normal = normalize(vec3(-slope, 1.0));
    vec3 key = normalize(vec3(-0.60, -0.56, 0.62));
    float sharp = smoothstep(1.3, 2.0, uCanvas.x / uBox.x);
    float thread = knit(clothPx, sharp);
    vec3 base = CLOTH_COLOR * (0.80 + 0.40 * thread);
    // Poucos fios claros na malha, e quase nenhum atrás do texto
    vec2 off = max(uText.xy - px, px - uText.zw);
    float calm = smoothstep(0.0, 70.0, max(off.x, off.y));
    float fleck = hash(floor(clothPx * 0.8));
    base += calm * vec3(0.13, 0.127, 0.12) * step(0.9988, fleck);

    // Bordado: a linha atravessa a letra em pontos longos, um ao lado do outro
    vec2 along = vec2(0.93, -0.37), across = vec2(0.37, 0.93);
    // Letra menor, linha mais fina
    float gauge = clamp(uUnit * 0.0038, 1.7, 3.1);
    float row = dot(clothPx, across) / gauge;
    float strand = floor(row);
    vec2 perPx = 1.0 / uBox;
    // Nenhum ponto termina exatamente na borda
    vec2 needle = printUv + along * (hash(vec2(strand, 3.0)) - 0.5) * gauge * 0.48 * perPx;
    vec4 art = texture(uPrint, needle);
    float title = art.r, stitch = texture(uPrint, printUv).g;
    float printed = max(title, stitch);

    // Quanto a linha estufa: cheia no meio da letra, caindo na borda
    float swell = mix(2.0, clamp(uUnit * 0.0052, 1.6, 5.5), step(stitch, title));
    vec2 rise = vec2(0.0);
    if (printed > 0.0) for (int i = 0; i < 8; i++) {
        float turn = float(i) * 0.7854;
        vec2 to = vec2(cos(turn), sin(turn));
        vec4 near = textureLod(uPrint, printUv + to * swell * perPx, 0.0);
        rise += to * max(near.r, near.g);
    }
    rise *= 0.25;

    float roundness = fract(row) * 2.0 - 1.0;
    float hold = abs(fract(dot(clothPx, along) / (gauge * 9.7) + hash(vec2(strand, 9.0))) - 0.5) * 2.0;
    float dent = smoothstep(0.90, 1.0, hold);
    vec3 yarn = INK * (0.90 + 0.13 * hash(vec2(strand, 5.0))) * (1.0 - 0.30 * roundness * roundness) * (1.0 - 0.26 * dent);
    base = mix(base, yarn, title);
    float floss = 0.80 + 0.20 * sin((clothPx.x * 0.9 + clothPx.y * 0.55) * 2.4);
    base = mix(base, GOLD * floss, stitch);
    normal = normalize(vec3(-slope - (rise * 0.62 + across * roundness * 0.20 * title) * printed, 1.0));

    // O bordado é mais alto que a malha e faz sombra nela
    vec4 above = texture(uPrint, printUv + key.xy * gauge * 1.6 * perPx);
    base *= 1.0 - 0.55 * max(above.r, above.g) * (1.0 - printed);

    float seamY = edge - 9.0;
    float dash = smoothstep(0.62, 0.52, abs(fract(clothPx.x / 11.0) - 0.5) * 2.0);
    float seam = dash * (smoothstep(1.3, 0.4, abs(seamY)) + smoothstep(1.3, 0.4, abs(seamY - 7.0)));
    base = mix(base, GOLD * 0.72, seam);
    base *= 1.0 - 0.35 * smoothstep(3.5, 0.0, abs(edge - 21.0));

    // A mesma luz para malha, tinta e linha: é isso que junta tudo num pano só
    float facing = max(dot(normal, key), 0.0) / key.z;
    float direct = pow(facing, 1.7) * shadow;
    // O preto precisa de mais luz que a tinta para a dobra aparecer
    float onCloth = 0.34 * mix(0.5, 1.0, shadow) + 0.92 * pow(facing, 2.5) * shadow;
    float fill = mix(0.56, 0.30, folded);
    float onPrint = fill * mix(0.7, 1.0, shadow) + (1.02 - fill) * min(direct, 1.25);
    vec3 result = base * mix(onCloth, onPrint, printed);
    // Pelo do algodão: a luz de lado contorna a dobra
    float graze = pow(1.0 - normal.z, 1.2);
    result += vec3(0.34, 0.332, 0.312) * graze * direct * (0.75 + 0.5 * thread) * (1.0 - printed);

    // O cursor carrega uma luz dourada que raspa no relevo
    vec2 away = px - uLamp.xy;
    float far = length(away) / uUnit;
    vec3 lampDir = normalize(vec3(-away / uUnit, 0.13));
    float lamp = uLamp.z * exp(-far * far * 11.0);
    result += GOLD * lamp * (max(dot(normal, lampDir) - lampDir.z * 0.9, 0.0) * 0.42 + 0.006) * (0.4 + 0.6 * thread) * (1.0 - printed * 0.55);

    result += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
    color = vec4(clamp(result, 0.0, 1.0) * inside, inside);
}`;

const startProgram = (gl, source) => {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, source]].forEach(([type, code]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    });
    gl.bindAttribLocation(program, 0, 'aCorner');
    gl.linkProgram(program);
    return program;
};

const finishProgram = (gl, program) => {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getAttachedShaders(program).map(shader => gl.getShaderInfoLog(shader)).join('\n') || 'tecido');
    }
    const at = {};
    for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
        const { name } = gl.getActiveUniform(program, i);
        at[name] = gl.getUniformLocation(program, name);
    }
    return { program, at };
};

const makeTexture = (gl, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return texture;
};

// =========================================
// O PANO: uma rede de molas que é puxada e volta
// =========================================
const createNet = () => {
    let cols = 0, rows = 0;
    let x, y, vx, vy, data;
    let awake = false;

    return {
        get cols() { return cols; },
        get rows() { return rows; },
        get data() { return data; },
        get awake() { return awake; },
        resize(width, height) {
            cols = width >= height ? 72 : 40;
            rows = Math.max(12, Math.min(96, Math.round(cols * height / width)));
            [x, y, vx, vy] = Array.from({ length: 4 }, () => new Float32Array(cols * rows));
            data = new Float32Array(cols * rows * 4);
            awake = false;
        },
        // Agarra o tecido em volta de um ponto (0 a 1) e arrasta
        drag(px, py, dx, dy, radius, ratio) {
            const reach = radius * 2.2;
            for (let r = Math.max(0, Math.floor((py - reach * ratio) * rows)); r < Math.min(rows, (py + reach * ratio) * rows); r++) {
                for (let c = Math.max(0, Math.floor((px - reach) * cols)); c < Math.min(cols, (px + reach) * cols); c++) {
                    const ox = ((c + 0.5) / cols - px) / radius;
                    const oy = ((r + 0.5) / rows - py) / (radius * ratio);
                    const grip = Math.exp(-(ox * ox + oy * oy) * 1.4);
                    const i = r * cols + c;
                    // Quanto mais esticado, mais ele resiste
                    const hold = grip / (1 + (x[i] * x[i] + y[i] * y[i]) * 130);
                    x[i] += dx * hold;
                    y[i] += dy * hold;
                }
            }
            awake = true;
        },
        // Balanço que a rolagem dá no pano
        shake(force) {
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const i = r * cols + c;
                    vy[i] += force * (0.55 + 0.45 * Math.sin(c * 0.33 + r * 0.21));
                    vx[i] += force * 0.35 * Math.sin(r * 0.42 + c * 0.17);
                }
            }
            awake = true;
        },
        step(dt) {
            if (!awake) return false;
            const keep = Math.exp(-4.2 * dt);
            let energy = 0;
            for (let r = 0; r < rows; r++) {
                const up = r ? -cols : 0, down = r < rows - 1 ? cols : 0;
                for (let c = 0; c < cols; c++) {
                    const i = r * cols + c;
                    const left = c ? -1 : 0, right = c < cols - 1 ? 1 : 0;
                    vx[i] = (vx[i] + ((x[i + left] + x[i + right] + x[i + up] + x[i + down] - 4 * x[i]) * 330 - x[i] * 62) * dt) * keep;
                    vy[i] = (vy[i] + ((y[i + left] + y[i + right] + y[i + up] + y[i + down] - 4 * y[i]) * 330 - y[i] * 62) * dt) * keep;
                }
            }
            for (let i = 0; i < x.length; i++) {
                x[i] += vx[i] * dt;
                y[i] += vy[i] * dt;
                energy = Math.max(energy, Math.abs(x[i]), Math.abs(y[i]), Math.abs(vx[i]) * 0.1, Math.abs(vy[i]) * 0.1);
            }
            awake = energy > 0.00025;
            return true;
        },
        // Deslocamento, relevo (onde juntou pano) e tensão, prontos para a textura
        pack(unitX, unitY) {
            for (let r = 0; r < rows; r++) {
                const up = r ? -cols : 0, down = r < rows - 1 ? cols : 0;
                for (let c = 0; c < cols; c++) {
                    const i = r * cols + c;
                    const left = c ? -1 : 0, right = c < cols - 1 ? 1 : 0;
                    const xx = (x[i + right] - x[i + left]) * unitX, yy = (y[i + down] - y[i + up]) * unitY;
                    const xy = (x[i + down] - x[i + up]) * unitY, yx = (y[i + right] - y[i + left]) * unitX;
                    const k = i * 4;
                    data[k] = x[i];
                    data[k + 1] = y[i];
                    data[k + 2] = -(xx + yy);
                    data[k + 3] = Math.sqrt(xx * xx + yy * yy + xy * xy + yx * yx) * 0.25;
                }
            }
            return data;
        }
    };
};

// =========================================
// A ESTAMPA: a frase da página, redesenhada no lugar exato
// =========================================
const drawPrint = (paper, section, title, sign, hem, scale) => {
    const width = section.clientWidth;
    const height = section.offsetHeight + hem;
    const ratio = Math.min(scale, 4096 / width, 4096 / height);
    paper.width = Math.round(width * ratio);
    paper.height = Math.round(height * ratio);
    const pen = paper.getContext('2d', { alpha: false });
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, paper.width, paper.height);
    pen.scale(ratio, ratio);
    pen.textBaseline = 'alphabetic';

    const place = (element, color, stretch) => {
        const style = getComputedStyle(element);
        // A largura vai dentro da fonte: o iPhone não tem pen.fontStretch
        pen.font = `${style.fontWeight} ${stretch} ${style.fontSize} ${style.fontFamily}`;
        if ('fontStretch' in pen) pen.fontStretch = stretch;
        const spacing = parseFloat(style.letterSpacing) || 0;
        pen.fillStyle = pen.strokeStyle = color;
        const words = style.textTransform === 'uppercase' ? element.textContent.toLocaleUpperCase('pt-BR') : element.textContent;
        const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = pen.measureText(words);
        // offset* ignora a inclinação que a rolagem dá no título
        let left = 0, top = hem;
        for (let node = element; node && node !== section; node = node.offsetParent) {
            left += node.offsetLeft;
            top += node.offsetTop;
        }
        const baseline = top + (element.offsetHeight - ascent - descent) / 2 + ascent;
        const stroke = parseFloat(style.webkitTextStrokeWidth);
        const write = (part, x) => {
            pen.fillText(part, x, baseline);
            if (!stroke) return;
            pen.lineWidth = stroke;
            pen.strokeText(part, x, baseline);
        };
        // Se a letra sair mais estreita que a da página, estica até a mesma largura
        const range = document.createRange();
        range.selectNodeContents(element);
        const drawn = pen.measureText(words).width + spacing * words.length;
        const fit = range.getBoundingClientRect().width / drawn || 1;
        pen.save();
        pen.translate(left, 0);
        if (Math.abs(fit - 1) > 0.04) pen.scale(fit, 1);
        if (spacing) {
            // Letra por letra, porque o espaçamento também falta em alguns celulares
            [...words].forEach((letter, i) => {
                const before = pen.measureText(words.slice(0, i + 1)).width - pen.measureText(letter).width;
                write(letter, before + spacing * i);
            });
        } else write(words, 0);
        pen.restore();
    };
    title.querySelectorAll('span').forEach(line => place(line, '#f00', title.dataset.stretch || 'semi-expanded'));
    place(sign, '#0f0', 'normal');
};

// Devolve a vez ao navegador entre uma etapa e outra, para a página não travar
const breathe = () => new Promise(resolve => setTimeout(resolve));

// O que um tecido aprendeu sobre o aparelho vale para o próximo da página
let learned = 1;

// last: a seção é a última da página e pode ser mais baixa que a tela
export const createCloth = async (section, {
    still = false, velocity = () => 0, room = () => 72, last: closing = false,
    title = section.querySelector('.manifesto-title'),
    sign = section.querySelector('.manifesto-sign'),
    text = section.querySelector('.manifesto-text')
} = {}) => {
    const canvas = document.createElement('canvas');
    canvas.className = 'cloth-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('sem WebGL 2');
    // Nem todo celular grava em textura de alta precisão: nele o relevo usa a comum
    const precise = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');

    checkCard(gl);
    if (strength() === 1) learned = Math.min(learned, 0.8);
    // A placa monta os programas enquanto o relevo e as letras chegam
    const parts = [startProgram(gl, RELIEF), startProgram(gl, CLOTH)];

    const titleStyle = getComputedStyle(title), signStyle = getComputedStyle(sign);
    const atlas = new Image();
    atlas.src = new URL('../img/tecido.webp?v=1', import.meta.url);
    await Promise.all([
        atlas.decode(),
        document.fonts.load(`${titleStyle.fontWeight} 80px ${titleStyle.fontFamily}`, title.textContent),
        document.fonts.load(`${signStyle.fontWeight} 80px ${signStyle.fontFamily}`, sign.textContent),
        ...parts.map(program => linked(gl, program))
    ]);

    await breathe();
    const [relief, cloth] = parts.map(program => finishProgram(gl, program));
    await breathe();
    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // ----- Relevo, uma vez só
    const RANGE = 1.55;
    const BAKED = strength() === 1 ? 512 : 1024;
    const [crumple, drape] = [makeTexture(gl, gl.LINEAR, gl.REPEAT), makeTexture(gl, gl.LINEAR, gl.REPEAT)];
    const source = makeTexture(gl, gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    [crumple, drape].forEach((texture, i) => {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, precise ? gl.RGBA16F : gl.RGBA8, BAKED, BAKED);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('textura');
    gl.viewport(0, 0, BAKED, BAKED);
    gl.useProgram(relief.program);
    gl.bindTexture(gl.TEXTURE_2D, source);
    gl.uniform1i(relief.at.uAtlas, 0);
    gl.uniform1f(relief.at.uSize, BAKED);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    gl.deleteTexture(source);
    await breathe();

    const pullTexture = makeTexture(gl);
    const printTexture = makeTexture(gl);
    const noiseTexture = makeTexture(gl, gl.LINEAR, gl.REPEAT);
    const lots = new Uint8Array(256 * 256).map(() => Math.random() * 256);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, lots);
    const paper = document.createElement('canvas');
    const net = createNet();
    const { at } = cloth;

    // No computador o canvas fica preso à tela, do tamanho da janela, e o tecido passa
    // por ele: uma folha comprida rolando com a página aparecia cortada em alguns PCs.
    // No toque a página rola sem esperar o desenho, então lá ele acompanha a seção.
    const pinned = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    let width = 0, height = 0, unit = 1, hem = 0;
    // Aparelho lento: desenha menor numa folha à parte e amplia
    let quality = learned;
    const smaller = { frame: gl.createFramebuffer(), buffer: gl.createRenderbuffer(), width: 0, height: 0 };
    const setQuality = () => {
        smaller.width = Math.round(canvas.width * quality);
        smaller.height = Math.round(canvas.height * quality);
        if (quality < 1) {
            gl.bindRenderbuffer(gl.RENDERBUFFER, smaller.buffer);
            gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, smaller.width, smaller.height);
            gl.bindFramebuffer(gl.FRAMEBUFFER, smaller.frame);
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, smaller.buffer);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        gl.viewport(0, 0, smaller.width, smaller.height);
        gl.uniform2f(at.uCanvas, smaller.width, smaller.height);
    };
    let open = still ? 1 : 0;
    let moving = false;
    // Longe da tela, o primeiro desenho é só uma tirinha: a placa se prepara agora, e não quando o tecido aparece
    let warm = false;
    const lamp = { x: 0, y: 0, force: 0, on: false };

    const uploadPull = () => {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, pullTexture);
        const data = net.pack((net.cols * unit) / (2 * width), (net.rows * unit) / (2 * height));
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, net.cols, net.rows, 0, gl.RGBA, gl.FLOAT, data);
    };

    const resize = () => {
        width = section.clientWidth;
        // A barra sobe só no espaço livre: nunca passa por cima do último link da cena
        hem = Math.round(Math.max(8, Math.min(72, window.innerHeight * 0.08, room() - 3)));
        height = section.offsetHeight + hem;
        const shown = pinned ? window.innerHeight : height;
        canvas.style.position = pinned ? 'fixed' : 'absolute';
        canvas.style.top = pinned ? '0' : `${-hem}px`;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${shown}px`;
        unit = Math.max(width * 0.6, 420, height / 2.7);
        const limit = Math.sqrt(3.2e6 / (width * shown));
        const scale = Math.min(window.devicePixelRatio || 1, 2, Math.max(limit, 0.75));
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(shown * scale);
        drawPrint(paper, section, title, sign, hem, Math.max(scale, 1));
        net.resize(width, height);

        gl.useProgram(cloth.program);
        [crumple, drape].forEach((texture, i) => {
            gl.activeTexture(gl.TEXTURE0 + i);
            gl.bindTexture(gl.TEXTURE_2D, texture);
        });
        uploadPull();
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, printTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, noiseTexture);
        ['uCrumple', 'uDrape', 'uPull', 'uPrint', 'uNoise'].forEach((name, i) => gl.uniform1i(at[name], i));
        setQuality();
        gl.uniform2f(at.uBox, width, height);
        gl.uniform2f(at.uCells, net.cols, net.rows);
        gl.uniform1f(at.uUnit, unit);
        gl.uniform1f(at.uRange, RANGE);
        gl.uniform1f(at.uHem, hem);
        const area = text.getBoundingClientRect(), base = section.getBoundingClientRect();
        const x = area.left - base.left, y = area.top - base.top + hem;
        gl.uniform4f(at.uText, x, y, x + area.width, y + area.height);
    };

    // Só a faixa que aparece na tela é desenhada. No toque ela leva uma folga, porque
    // a página rola sem esperar o desenho
    const clip = (top, scale, tall) => {
        const start = pinned ? top - hem : 0;
        const spare = pinned ? 2 : window.innerHeight * 0.4;
        const from = Math.max(0, pinned ? start - spare : hem - top - spare);
        const to = pinned ? Math.min(window.innerHeight, start + height + spare) : Math.min(height, hem - top + window.innerHeight + spare);
        const y = Math.floor(tall - to * scale), rows = Math.ceil((to - from) * scale) + 1;
        gl.scissor(0, Math.max(0, y), canvas.width, Math.max(0, rows));
    };

    const draw = (seconds, top = section.getBoundingClientRect().top) => {
        gl.uniform1f(at.uFrom, pinned ? hem - top : 0);
        gl.uniform1i(at.uPulled, net.awake || moving ? 1 : 0);
        gl.uniform1f(at.uOpen, open);
        gl.uniform1f(at.uTime, still ? 0 : seconds);
        gl.uniform3f(at.uLamp, lamp.x, lamp.y, lamp.force);
        gl.bindFramebuffer(gl.FRAMEBUFFER, quality < 1 ? smaller.frame : null);
        gl.enable(gl.SCISSOR_TEST);
        clip(top, smaller.width / width, smaller.height);
        if (!warm && (top > window.innerHeight || top + height < 0)) gl.scissor(0, 0, 32, 32);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (quality === 1) return;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smaller.frame);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        clip(top, canvas.width / width, canvas.height);
        gl.blitFramebuffer(0, 0, smaller.width, smaller.height, 0, 0, canvas.width, canvas.height, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    };

    // ----- Quadro a quadro, só enquanto a seção aparece
    let running = false;
    let last = 0;
    let rest = 0;
    let skipped = 0;
    let turn = false;
    const before = { top: NaN, open: NaN };
    // Aparelho que não acompanha recebe menos pixels
    const watch = createWatch(() => {
        if (quality <= 0.5) return;
        quality = learned = Math.max(0.5, quality * 0.8);
        weaken();
        setQuality();
    });

    const tick = (now) => {
        if (!running) return;
        requestAnimationFrame(tick);
        // Com a sacola aberta o fundo fica desfocado: parado, ele não custa nada
        if (document.querySelector('dialog[open]')) { last = now; return; }
        const delta = Math.min((now - last) / 1000 || 0.016, 0.05);
        last = now;

        const top = section.getBoundingClientRect().top;
        const view = window.innerHeight;
        const from = view * (closing ? 0.95 : 0.72);
        const to = closing ? Math.max(view * 0.02, view - section.offsetHeight + 4) : view * 0.02;
        const goal = Math.min(Math.max((from - top) / Math.max(from - to, 1), 0), 1);
        open += ((still ? 1 : goal) - open) * (1 - Math.exp(-delta * 3.6));
        if (!still && Math.abs(goal - open) < 0.0005) open = goal;
        lamp.force += ((lamp.on ? 1 : 0) - lamp.force) * (1 - Math.exp(-delta * 5));

        const push = velocity();
        if (!still && Math.abs(push) > 0.6) net.shake(Math.max(-1, Math.min(1, push / 40)) * -0.07);
        rest = Math.min(rest + delta, 0.05);
        let moved = false;
        while (rest >= 1 / 120) {
            moved = net.step(1 / 120) || moved;
            rest -= 1 / 120;
        }
        if (moved) uploadPull();
        moving = moved;
        // Pano parado só respira, e bem devagar: um quadro sim, um não já basta
        const quiet = !moved && top === before.top && open === before.open && lamp.force < 0.002;
        skipped = quiet ? skipped + 1 : 0;
        before.top = top;
        before.open = open;
        watch.frame(delta);
        if (quiet && skipped % (strength() === 1 ? 3 : 2)) return;
        // No toque a página rola por conta própria: o pano pode vir a cada dois quadros
        if (!quiet && !pinned && strength() === 1 && (turn = !turn)) return;
        draw(now / 1000, top);
    };

    // ----- Mouse e dedo
    let grip = null;
    const point = (event) => {
        const box = section.getBoundingClientRect();
        return { x: event.clientX - box.left, y: event.clientY - box.top + hem };
    };
    const move = (event) => {
        const now = point(event);
        lamp.x = now.x;
        lamp.y = now.y;
        if (!lamp.on) grip = null;
        lamp.on = event.pointerType === 'mouse';
        if (grip) {
            const strength = (event.buttons || event.pointerType !== 'mouse' ? 0.95 : 0.42) / unit;
            const limit = unit * 0.12;
            const dx = Math.max(-limit, Math.min(limit, now.x - grip.x)), dy = Math.max(-limit, Math.min(limit, now.y - grip.y));
            net.drag(now.x / width, now.y / height, dx * strength, dy * strength, Math.max(0.13 * unit, 70) / width, width / height);
        }
        grip = now;
    };
    const release = () => { lamp.on = false; grip = null; };

    resize();
    await breathe();
    const measured = title.querySelector('span');
    if (!measured) throw new Error('sem frase');
    section.prepend(canvas);
    draw(0);
    warm = true;
    if (gl.getError() !== gl.NO_ERROR) {
        canvas.remove();
        throw new Error('desenho');
    }
    // Escondido até chegar perto: uma folha transparente por cima da tela também custa
    canvas.style.visibility = 'hidden';
    section.classList.add('has-cloth');
    section.dispatchEvent(new Event('cloth'));

    if (!still) {
        section.addEventListener('pointermove', move, { passive: true });
        section.addEventListener('pointerleave', release);
        section.addEventListener('pointercancel', release);
        section.addEventListener('pointerup', (event) => { if (event.pointerType !== 'mouse') release(); });
        // No toque a página rola e o navegador cancela o ponteiro: o dedo continua puxando por aqui
        let finger = null;
        section.addEventListener('touchmove', ({ touches: [touch] }) => {
            const now = point(touch);
            if (finger) net.drag(now.x / width, now.y / height, (now.x - finger.x) * 0.9 / unit, (now.y - finger.y) * 0.9 / unit, Math.max(0.13 * unit, 70) / width, width / height);
            finger = now;
        }, { passive: true });
        ['touchend', 'touchcancel'].forEach(type => section.addEventListener(type, () => { finger = null; }, { passive: true }));
    }

    new IntersectionObserver(([entry]) => {
        const seen = entry.isIntersecting;
        if (seen === running) return;
        running = seen;
        canvas.style.visibility = seen ? 'visible' : 'hidden';
        if (seen) {
            last = performance.now();
            watch.reset();
            requestAnimationFrame(tick);
        }
    }, { rootMargin: pinned ? '10% 0px' : '40% 0px' }).observe(section);

    let timer = 0;
    const measure = () => {
        clearTimeout(timer);
        timer = setTimeout(() => { resize(); draw(performance.now() / 1000); }, 120);
    };
    new ResizeObserver(() => {
        if (section.clientWidth !== width || section.offsetHeight + hem !== height) measure();
    }).observe(section);
    if (pinned) window.addEventListener('resize', measure);

    // A placa de vídeo pode ser retirada da aba: volta a frase normal
    canvas.addEventListener('webglcontextlost', () => {
        running = false;
        section.classList.remove('has-cloth');
        section.dispatchEvent(new Event('cloth'));
        canvas.remove();
    });

    return { canvas, get open() { return open; }, get awake() { return net.awake; } };
};

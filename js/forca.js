// =========================================
// DREVIK — FORÇA DO APARELHO
// 3 desenha tudo, 2 economiza, 1 é computador ou celular fraco.
// O visual é o mesmo nos três: muda quantos pixels e quantos quadros são desenhados.
// Começa por um palpite e desce se o aparelho mostrar que não acompanha.
// =========================================
const KEY = 'drevik_forca';

const guess = () => {
    const cores = navigator.hardwareConcurrency || 8;
    // Safari e Firefox não contam a memória: neles vale só o palpite dos núcleos
    const memory = navigator.deviceMemory;
    if (!memory) return cores <= 2 ? 1 : 3;
    if (memory <= 2 || cores <= 2) return 1;
    return memory <= 4 || cores <= 4 ? 2 : 3;
};

let level = guess();
try {
    level = Math.min(level, Number(sessionStorage.getItem(KEY)) || 3);
} catch { /* sem storage, vale o palpite */ }

const apply = () => document.documentElement.classList.toggle('leve', level === 1);
apply();

export const strength = () => level;

// Placa de vídeo imitada pelo processador: comum em computador antigo ou sem driver
export const checkCard = (gl) => {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name)) weaken(1);
};

// Vale até a aba fechar: a próxima página já começa no ponto certo
export const weaken = (to = level - 1) => {
    if (to >= level || to < 1) return;
    level = to;
    apply();
    try { sessionStorage.setItem(KEY, String(level)); } catch { /* sem storage */ }
};

// Conta quadros atrasados e chama `less` quando passam da metade
export const createWatch = (less) => {
    const SAMPLE = 24;
    let seen = -8, late = 0;
    return {
        // Os primeiros quadros são de preparo e não contam
        reset() { seen = -8; late = 0; },
        frame(delta) {
            if (++seen <= 0) return;
            if (delta > 0.024) late++;
            if (seen < SAMPLE) return;
            if (late > SAMPLE / 2) less();
            seen = late = 0;
        }
    };
};

// A placa monta o programa em paralelo quando sabe; esperar assim não trava a página
export const linked = async (gl, program) => {
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    if (!parallel) return;
    for (let i = 0; i < 300 && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR); i++) {
        await new Promise(resolve => setTimeout(resolve, 10));
    }
};

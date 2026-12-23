// =========================================
// DREVIK — A ETIQUETA DA CONTA
// Quatro campos, quatro lados: o nome digitado aparece na etiqueta e cada
// campo certo costura um lado dela no tecido. Com a conta aberta, a linha dourada
// mostra os pontos. É só visual, e nada sai da página.
// Usa isPhone, de script.js.
// =========================================
const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 600;
const HEIGHT = 400;
const INSET = 15;
const STITCH = 13;
const GAP = 7;

const SIDES = {
    top: { field: 'name', from: [INSET, INSET], to: [WIDTH - INSET, INSET] },
    right: { field: 'email', from: [WIDTH - INSET, INSET], to: [WIDTH - INSET, HEIGHT - INSET] },
    bottom: { field: 'phone', from: [WIDTH - INSET, HEIGHT - INSET], to: [INSET, HEIGHT - INSET] },
    left: { field: 'password', from: [INSET, HEIGHT - INSET], to: [INSET, INSET] }
};

const CHECKS = {
    name: (value) => value.trim().length >= 3,
    email: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()),
    phone: (value) => isPhone(value),
    password: (value) => value.length >= 8
};

const line = (parent, name, [x1, y1, x2, y2]) => {
    const item = document.createElementNS(SVG, 'line');
    item.setAttribute('class', name);
    Object.entries({ x1, y1, x2, y2 }).forEach(([key, value]) => item.setAttribute(key, value.toFixed(1)));
    parent.append(item);
    return item;
};

// Nenhum ponto sai igual ao outro, mas a costura é a mesma em toda visita
const wobble = (n) => { const s = Math.sin(n * 91.7) * 4375.85; return (s - Math.floor(s) - 0.5) * 1.7; };

const drawSide = (svg, { from, to }) => {
    const group = document.createElementNS(SVG, 'g');
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dy);
    const count = Math.floor((length - GAP) / (STITCH + GAP));
    const step = length / count;
    const [ux, uy] = [dx / length, dy / length];
    for (let i = 0; i < count; i++) {
        const stitch = document.createElementNS(SVG, 'g');
        stitch.setAttribute('class', 'stitch');
        stitch.style.setProperty('--turn', i / count);
        group.append(stitch);
        const start = i * step + GAP / 2;
        const end = start + step - GAP;
        const [a, b] = [wobble(i + from[0] + 1), wobble(i + from[1] + 40)];
        const at = [from[0] + ux * start - uy * a, from[1] + uy * start + ux * a, from[0] + ux * end - uy * b, from[1] + uy * end + ux * b];
        line(stitch, 'hole', [at[0], at[1], at[0], at[1] + 0.1]);
        line(stitch, 'hole', [at[2], at[3], at[2], at[3] + 0.1]);
        [['shade', 1.8], ['thread', 0], ['shine', -0.9]].forEach(([name, down]) => {
            line(stitch, name, [at[0] + down * 0.6, at[1] + down, at[2] + down * 0.6, at[3] + down]);
        });
    }
    svg.append(group);
    return group;
};

export const createTag = (stage, form) => {
    const lead = stage.querySelector('.tag-lead');
    const name = stage.querySelector('.tag-name');
    const label = stage.querySelector('.tag');
    const svg = stage.querySelector('.tag-seam');
    const sides = Object.fromEntries(Object.entries(SIDES).map(([key, side]) => [key, drawSide(svg, side)]));
    const stitches = [...svg.querySelectorAll('.stitch')];
    let step = 'entrar';

    const write = (small, words, waiting = false) => {
        lead.textContent = small;
        name.replaceChildren(...words.map(word => {
            const row = document.createElement('span');
            row.textContent = word;
            return row;
        }));
        name.classList.toggle('is-waiting', waiting);
        fit();
    };

    // O nome ocupa a largura da etiqueta, seja curto ou comprido
    const fit = () => {
        if (!label.clientWidth) return;
        name.style.fontSize = '10cqw';
        const widest = Math.max(...[...name.children].map(row => row.offsetWidth)) / label.clientWidth;
        name.style.fontSize = `${Math.min(name.children.length > 1 ? 13 : 17, 10 * 0.8 / widest).toFixed(2)}cqw`;
    };

    const shortName = (value) => {
        const words = value.trim().split(/\s+/).filter(Boolean);
        return words.length > 2 ? [words[0], words.at(-1)] : words;
    };

    const update = () => {
        if (step === 'conta') return;
        const signing = step === 'cadastrar' || step === 'confirmar';
        const words = shortName(form.elements.name.value);
        if (!signing) write('Parte de', ['quem', 'você é']);
        else if (words.length) write('Feita para', words);
        else write('Feita para', step === 'confirmar' ? ['você'] : ['seu nome'], step === 'cadastrar');

        let sewn = 0;
        Object.entries(SIDES).forEach(([key, { field }]) => {
            const done = step !== 'cadastrar' || CHECKS[field](form.elements[field].value);
            sides[key].classList.toggle('is-sewn', done);
            form.elements[field].classList.toggle('is-sewn', done);
            sewn += done;
        });
        stage.style.setProperty('--loose', 1 - sewn / 4);
    };

    form?.addEventListener('input', update);
    form?.addEventListener('change', update);
    form?.addEventListener('reset', () => setTimeout(update));
    new ResizeObserver(fit).observe(label);
    document.fonts?.ready.then(fit);

    return {
        show: (next) => {
            step = next;
            update();
            // A página abre pronta: a costura só se mexe depois da primeira ação
            requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('is-live')));
        },
        // Conta aberta: costura preta em volta, e a dourada avança com os pontos
        member: (fullName, progress) => {
            step = 'conta';
            const words = shortName(fullName);
            write('Feita para', words.length ? words : ['você']);
            Object.values(sides).forEach(side => side.classList.remove('is-sewn'));
            stage.classList.add('is-member');
            stage.style.setProperty('--loose', 0);
            stitches.forEach((stitch, i) => stitch.classList.toggle('is-gold', i < Math.round(progress * stitches.length)));
        },
        // Cadastro por completar: cada dado costura um lado
        sides: (fullName, done) => {
            step = 'conta';
            const words = shortName(fullName);
            write('Feita para', words.length ? words : ['você']);
            stage.classList.remove('is-member');
            Object.values(sides).forEach((side, i) => side.classList.toggle('is-sewn', done[i]));
            stage.style.setProperty('--loose', 1 - done.filter(Boolean).length / 4);
            requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('is-live')));
        }
    };
};

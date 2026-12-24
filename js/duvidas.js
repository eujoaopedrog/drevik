// =========================================
// DREVIK — MEDIDAS, FRETE E TROCAS
// Cada página de dúvida resolve uma coisa. Usa o que script.js e products.js já têm.
// =========================================
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const plural = (n, one, many) => `${String(n).replace('.', ',')} ${n === 1 ? one : many}`;

// =========================================
// MEDIDAS: a camiseta desenhada em centímetros
// =========================================
const NECK = 9.5;
const SHOULDER_DROP = 5;

const teePoints = ({ largura, altura, manga }) => {
    const half = largura / 2;
    const shoulder = [half * 0.97, SHOULDER_DROP];
    const angle = 0.88;
    const tip = [shoulder[0] + manga * Math.cos(angle), shoulder[1] + manga * Math.sin(angle)];
    const cuff = [tip[0] - 18 * Math.sin(angle), tip[1] + 18 * Math.cos(angle)];
    return { half, bottom: altura, shoulder, tip, cuff, armpit: [half, 29] };
};

const teePath = (measures) => {
    const { half, bottom, shoulder, tip, cuff, armpit } = teePoints(measures);
    const right = [shoulder, tip, cuff, armpit, [half, bottom]];
    const left = right.map(([x, y]) => [-x, y]).reverse();
    const line = (points) => points.map(([x, y]) => `L${x.toFixed(2)} ${y.toFixed(2)}`).join('');
    return `M${-NECK} 0Q0 11 ${NECK} 0${line(right)}${line(left)}Z`;
};

const setupFit = (root) => {
    const tee = root.querySelector('#fit-tee');
    const sizesBox = root.querySelector('#fit-sizes');
    const widthInput = root.querySelector('#mine-width');
    const heightInput = root.querySelector('#mine-height');
    const answer = root.querySelector('#fit-answer');
    const models = [...root.querySelectorAll('[name="model"]')];

    tee.innerHTML = `
        <svg class="fit-svg" viewBox="-60 -3 120 91" role="img">
            <path class="fit-body"></path>
            <path class="fit-neck" d="M${-NECK} 0Q0 -2.4 ${NECK} 0Q0 11 ${-NECK} 0Z"></path>
            <path class="fit-seam"></path>
            <text class="fit-size" text-anchor="middle" y="48"></text>
            <path class="fit-line"></path>
            <path class="fit-line is-out"></path>
            <text class="fit-number" data-number="largura" text-anchor="middle"></text>
            <text class="fit-number" data-number="altura"></text>
            <text class="fit-number is-out" data-number="manga"></text>
            <path class="fit-yours-back"></path>
            <path class="fit-yours"></path>
        </svg>`;
    const part = (selector) => tee.querySelector(selector);
    const number = (key) => part(`[data-number="${key}"]`);

    let model = SIZE_GUIDE[location.hash.slice(1)] ? location.hash.slice(1) : 'oversized';
    let size = '';
    let shown = null;
    let frame = 0;

    const guide = () => SIZE_GUIDE[model];
    const pieces = () => PRODUCTS.filter(product => product.category === model);
    const sizes = () => Object.keys(guide().sizes).filter(name => pieces().some(product => product.sizes.includes(name)));

    const readNumber = (input) => Number(input.value.replace(',', '.').trim()) || 0;
    const mine = () => {
        const largura = readNumber(widthInput);
        const altura = readNumber(heightInput);
        return largura >= 35 && largura <= 95 && altura >= 45 && altura <= 105 ? { largura, altura } : null;
    };

    const draw = (measures) => {
        shown = measures;
        const { half, bottom, shoulder, tip, armpit } = teePoints(measures);
        const cuffIn = (x) => `M${x * (tip[0] - 1.7)} ${tip[1] - 2.0}l${x * -18 * Math.sin(0.88)} ${18 * Math.cos(0.88)}`;
        part('.fit-body').setAttribute('d', teePath(measures));
        part('.fit-seam').setAttribute('d', `M${-half} ${bottom - 2.4}H${half}M${shoulder} L${armpit}M${-shoulder[0]} ${shoulder[1]}L${-armpit[0]} ${armpit[1]}${cuffIn(1)}${cuffIn(-1)}M${-NECK - 1.8} 0.7Q0 15 ${NECK + 1.8} 0.7`);

        // Na oversized a largura é medida perto da barra; na regular, logo abaixo das mangas
        const y = model === 'oversized' ? bottom - 9 : 33;
        const x = half - 5;
        const tick = 1.4;
        part('.fit-line').setAttribute('d', `M${-half + 1} ${y}H${half - 1}M${-half + 1} ${y - tick}v${tick * 2}M${half - 1} ${y - tick}v${tick * 2}M${x} 4V${bottom - 0.6}M${x - tick} 4h${tick * 2}M${x - tick} ${bottom - 0.6}h${tick * 2}`);
        // A manga é medida por fora, ao lado do ombro
        const [ox, oy] = [2.4 * Math.sin(0.88), -2.4 * Math.cos(0.88)];
        part('.fit-line.is-out').setAttribute('d', `M${shoulder[0] + ox} ${shoulder[1] + oy}L${tip[0] + ox} ${tip[1] + oy}`);
        const place = (key, px, py) => { number(key).setAttribute('x', px); number(key).setAttribute('y', py); };
        place('largura', 0, y - 2);
        place('altura', x - 14.5, bottom - 22);
        place('manga', (shoulder[0] + tip[0]) / 2 + ox + 1.6, (shoulder[1] + tip[1]) / 2 + oy - 0.6);

        const yours = mine();
        const outline = yours ? teePath({ ...yours, manga: guide().sizes[size].manga }) : '';
        part('.fit-yours').setAttribute('d', outline);
        part('.fit-yours-back').setAttribute('d', outline);
    };

    // A camiseta cresce ou encolhe até o tamanho escolhido
    const morph = (to) => {
        cancelAnimationFrame(frame);
        if (!shown || still) { draw(to); return; }
        const from = shown;
        let start = 0;
        const step = (now) => {
            start ||= now;
            const t = Math.min((now - start) / 420, 1);
            const eased = 1 - (1 - t) ** 3;
            draw(Object.fromEntries(Object.keys(to).map(key => [key, from[key] + (to[key] - from[key]) * eased])));
            if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
    };

    const compare = (value, words) => {
        const gap = Math.round(value * 10) / 10;
        return gap === 0 ? '' : `${String(Math.abs(gap)).replace('.', ',')} cm mais ${gap > 0 ? words[0] : words[1]}`;
    };

    const closest = (yours) => sizes()
        .map(name => ({ name, gap: Math.abs(guide().sizes[name].largura - yours.largura) + Math.abs(guide().sizes[name].altura - yours.altura) * 0.5 }))
        .sort((a, b) => a.gap - b.gap)[0].name;

    const reply = () => {
        const yours = mine();
        if (!yours) {
            const width = readNumber(widthInput);
            const height = readNumber(heightInput);
            answer.textContent = width > 95 ? 'Meça só a frente da camiseta, de um lado ao outro.'
                : widthInput.value.trim().length > 1 && heightInput.value.trim().length > 1 && (width < 35 || height < 45 || height > 105)
                    ? 'Confira os números: as medidas são em centímetros.' : '';
            return;
        }
        const list = sizes();
        const best = closest(yours);
        const ours = guide().sizes[size];
        const first = guide().sizes[list[0]];
        const last = guide().sizes[list.at(-1)];
        const off = yours.largura > last.largura + 3 ? `A sua é maior que o ${list.at(-1)}, nosso maior tamanho nesta modelagem.`
            : yours.largura < first.largura - 3 ? `A sua é menor que o ${list[0]}, nosso menor tamanho nesta modelagem.`
                : `O mais parecido é o ${best}.`;
        const gaps = [compare(ours.largura - yours.largura, ['largo', 'estreito']), compare(ours.altura - yours.altura, ['comprido', 'curto'])].filter(Boolean);
        answer.innerHTML = `<strong>${off}</strong>${gaps.length ? `O ${size} é ${gaps.join(' e ')} que a sua.` : `O ${size} tem as mesmas medidas da sua.`}`;
    };

    const pickSize = (name) => {
        size = name;
        sizesBox.querySelectorAll('button').forEach(button => {
            button.classList.toggle('active', button.dataset.size === name);
            button.setAttribute('aria-pressed', String(button.dataset.size === name));
        });
        const measures = guide().sizes[name];
        part('.fit-size').textContent = name;
        SIZE_MEASURES.forEach(([key]) => { number(key).textContent = `${measures[key]} cm`; });
        part('svg').setAttribute('aria-label', `Camiseta ${model} no tamanho ${name}: ${measures.largura} cm de largura, ${measures.altura} cm de altura e manga de ${measures.manga} cm.`);
        markGuideSize(document.querySelector('#fit-table'), name);
        morph(measures);
        reply();
    };

    const pickModel = (name) => {
        model = name;
        models.forEach(input => { input.checked = input.value === name; });
        const list = sizes();
        sizesBox.style.gridTemplateColumns = `repeat(${list.length}, minmax(0, 1fr))`;
        sizesBox.innerHTML = list.map(item => `<button type="button" class="size-btn" data-size="${item}">${item}</button>`).join('');
        root.querySelector('#fit-how').textContent = name === 'oversized'
            ? 'A largura vai de um lado ao outro, perto da barra. A altura vai do ombro até a barra.'
            : 'A largura vai de um lado ao outro, logo abaixo das mangas. A altura vai do ombro até a barra.';
        document.querySelector('#fit-table').innerHTML = sizeTableHTML({ name: `modelagem ${name}`, category: name, sizes: list, sizesOutOfStock: [] });
        document.querySelector('#fit-pieces').innerHTML = `Nesta modelagem: ${pieces().map(({ id, name: piece }) => `<a href="product.html?id=${id}">${piece}</a>`).join(' e ')}.`;
        const yours = mine();
        pickSize(yours ? closest(yours) : list.includes(size) ? size : 'M');
    };

    models.forEach(input => input.addEventListener('change', () => pickModel(input.value)));
    sizesBox.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (button) pickSize(button.dataset.size);
    });
    [widthInput, heightInput].forEach(input => input.addEventListener('input', () => {
        const yours = mine();
        pickSize(yours ? closest(yours) : size);
    }));
    root.querySelector('#fit-mine').addEventListener('submit', (event) => {
        event.preventDefault();
        document.activeElement.blur();
    });
    pickModel(model);
};

// =========================================
// FRETE: calcula sem precisar encher a sacola
// =========================================
const setupShipping = (form) => {
    const input = form.querySelector('#ship-cep');
    const place = form.querySelector('#ship-place');
    const result = form.querySelector('#ship-result');
    // Uma peça que está à venda agora serve de exemplo para o cálculo
    const sample = PRODUCTS.filter(product => !product.isSoldOut)
        .map(({ id, price, sizes, sizesOutOfStock }) => ({ id, price, size: sizes.find(size => !sizesOutOfStock.includes(size)) }))
        .filter(({ size }) => size).sort((a, b) => a.price - b.price)[0];
    let request = 0;
    const pieces = () => Number(form.querySelector('[name="pieces"]:checked').value);
    const cep = () => input.value.replace(/\D/g, '');

    const calculate = async () => {
        const id = ++request;
        if (cep().length !== 8 || !sample) { result.innerHTML = ''; return; }
        result.innerHTML = '<p>Calculando o frete...</p>';
        let options = [];
        let error = 'Não foi possível calcular o frete. Confira a internet.';
        try {
            const response = await fetch('/api/frete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cep: cep(), items: [{ id: sample.id, size: sample.size, quantity: pieces() }] })
            });
            const data = await response.json().catch(() => ({}));
            if (response.ok) options = data.options || [];
            error = data.error || 'Não foi possível calcular o frete.';
        } catch { /* sem internet: fica a mensagem acima */ }
        if (id !== request) return;
        if (!options.length) {
            result.innerHTML = `<p class="ship-tip">${escapeHTML(error)} <button type="button" data-again>Tentar de novo</button></p>`;
            return;
        }
        const free = options.some(option => !option.price);
        result.innerHTML = options.map(({ name, price, days }) => `
            <p class="ship-way"><span>${escapeHTML(name)}${days === null ? '' : `<small>${daysText(days)}</small>`}</span><strong>${price ? formatPrice(price) : 'Grátis'}</strong></p>`).join('')
            + (!free && sample.price * 2 >= FREE_SHIPPING_MIN ? '<p class="ship-tip">Levando duas peças, a entrega mais barata sai de graça.</p>' : '');
    };

    // O CEP digitado aqui já fica na sacola, que também busca o endereço
    const bagPlace = document.querySelector('#cep-result');
    const showPlace = () => { place.textContent = cep().length === 8 ? bagPlace.textContent : ''; };
    new MutationObserver(showPlace).observe(bagPlace, { childList: true, characterData: true, subtree: true });

    input.addEventListener('input', () => {
        input.value = formatCep(input.value);
        cepInput.value = input.value;
        cepInput.dispatchEvent(new Event('input'));
        showPlace();
        calculate();
    });
    form.addEventListener('change', (event) => { if (event.target.name === 'pieces') calculate(); });
    form.addEventListener('click', (event) => { if (event.target.closest('[data-again]')) calculate(); });
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        input.blur();
    });
    if (cepInput.value) {
        input.value = cepInput.value;
        showPlace();
        calculate();
    }
};

// =========================================
// TROCAS: os prazos contados do dia em que a peça chegou
// =========================================
const setupReturns = (thread) => {
    const input = document.querySelector('#arrived');
    const spots = [...thread.querySelectorAll('[data-day]')];
    const original = spots.map(spot => spot.textContent);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const written = (date) => date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
    input.max = iso(today);

    const update = () => {
        const [year, month, day] = input.value.split('-').map(Number);
        const arrived = new Date(year, month - 1, day);
        const passed = Math.round((today - arrived) / 864e5);
        const valid = year > 2000 && passed >= 0;
        spots.forEach((spot, i) => {
            if (!valid) { spot.textContent = original[i]; return; }
            const days = Number(spot.dataset.day);
            const limit = new Date(year, month - 1, day + days);
            const left = days - passed;
            spot.textContent = !days ? written(arrived)
                : left < 0 ? `${original[i]}. O prazo terminou em ${written(limit)}.`
                    : `${original[i]}. Vai até ${written(limit)}${left === 0 ? ', que é hoje' : `, ${left === 1 ? 'falta' : 'faltam'} ${plural(left, 'dia', 'dias')}`}.`;
        });
        // A costura anda de marca em marca até hoje
        const box = thread.getBoundingClientRect();
        const upright = getComputedStyle(thread).gridTemplateColumns.split(' ').length === 1;
        const marks = [...thread.children].map(item => {
            const { left, top } = item.getBoundingClientRect();
            return upright ? (top - box.top) / box.height * 100 : (left - box.left) / box.width * 100;
        });
        const sewn = !valid ? 0
            : passed <= 7 ? marks[0] + (marks[1] - marks[0]) * passed / 7
                : passed <= 90 ? marks[1] + (marks[2] - marks[1]) * (passed - 7) / 83 : 100;
        thread.style.setProperty('--sewn', sewn);
    };
    input.addEventListener('input', update);
    window.addEventListener('resize', update);
    update();
};

const fit = document.querySelector('#fit');
if (fit) setupFit(fit);
const ship = document.querySelector('#ship');
if (ship) setupShipping(ship);
const thread = document.querySelector('#thread');
if (thread) setupReturns(thread);

// =========================================
// VISOR: a foto sai da página, ocupa a tela e deixa chegar perto da estampa
// =========================================
// Dedo: arrasta para trocar, puxa para fechar, pinça ou dois toques para o zoom.
// Mouse: clique chega perto, roda aproxima, arrastar passeia. Teclado: setas, + e -, Esc.
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const soften = (value, low, high) => value < low ? low + (value - low) * 0.3 : value > high ? high + (value - high) * 0.3 : value;
const GAP = 24;
const MAX_ZOOM = 4;

// photos: { src, big, small, alt, label, estampa: [x, y, tamanho], shape } | paint(i): cor da parede
// pageImage(i): leva a página até a foto i e devolve a imagem dela
export const createViewer = ({ panel, photos, paint, pageImage, open: show }) => {
    const $ = (selector) => panel.querySelector(selector);
    const track = $('.visor-track');
    const wall = $('.visor-wall');
    const bar = $('.visor-bar');
    const name = $('.visor-name');
    const zoomButton = $('.visor-zoom');
    const steps = $('.visor-steps');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    track.innerHTML = photos.map(photo => `<img class="visor-photo ${photo.shape}" src="${photo.src}" alt="${photo.alt}" draggable="false">`).join('');
    const images = [...track.children];
    steps.insertAdjacentHTML('afterbegin', photos.map((photo, i) => `<button type="button" data-step="${i}" aria-label="Foto ${i + 1} de ${photos.length}: ${photo.label}"><img src="${photo.small}" alt="" width="160" height="200" draggable="false"></button>`).join(''));
    const buttons = [...steps.querySelectorAll('[data-step]')];

    // A versão grande só baixa para a foto aberta, e entra quando já está pronta
    const sharpen = async (i) => {
        const photo = photos[i];
        if (photo.sharp || navigator.connection?.saveData) return;
        photo.sharp = true;
        const big = new Image();
        big.src = photo.big;
        try {
            await big.decode();
            images[i].src = photo.big;
        } catch {
            photo.sharp = false;
        }
    };

    let vw = 0, vh = 0, w = 0, h = 0, barHeight = 0;
    let index = 0;          // foto escolhida
    let owner = 0;          // foto que está com o zoom
    let at = 0;             // posição na fila; com casas decimais durante o arrasto
    let cam = { s: 1, x: 0, y: 0 };
    let veil = 1;
    let laid = 1;           // tamanho em que a foto foi desenhada, para o zoom ficar nítido
    let frame = 0;
    let closing = false;
    let fromHistory = false;
    let opener = null;

    const measure = () => {
        vw = panel.clientWidth;
        vh = panel.clientHeight;
        w = Math.min(vw, vh * 0.8);
        h = w * 1.25;
        barHeight = bar.offsetHeight;
        panel.classList.toggle('has-room', vh - h > 40);
    };
    // Centro da foto inteira. A que tem a cabeça cortada encosta no alto da tela.
    const homeY = (i) => {
        const spare = vh - h;
        if (spare < 40) return vh - h / 2;
        return h / 2 + (photos[i].shape === 'is-cropped' ? 0 : Math.max(0, (spare - barHeight) / 2));
    };
    const limits = (s, i = owner) => {
        const x = Math.max(0, (w * s - vw) / 2);
        const low = vh - h * s / 2 - homeY(i);
        const high = h * s / 2 - homeY(i);
        return { x, low: Math.min(low, 0), high: Math.max(high, 0) };
    };
    const fence = ({ s, x, y }, i = owner) => {
        if (s <= 1.01) return { s: 1, x: 0, y: 0 };
        const edge = limits(s, i);
        return { s, x: clamp(x, -edge.x, edge.x), y: clamp(y, edge.low, edge.high) };
    };
    const zoomAt = (from, s, px, py) => {
        const cx = px - vw / 2, cy = py - homeY(owner);
        return { s, x: cx - (cx - from.x) * s / from.s, y: cy - (cy - from.y) * s / from.s };
    };
    const closeScale = (i) => clamp(0.78 * Math.min(vw, vh) / (Math.max(photos[i].estampa[2], 0.26) * w), 1.7, 2.8);
    const onPrint = (i) => {
        const s = closeScale(i);
        const [fx, fy] = photos[i].estampa;
        return fence({ s, x: -(fx - 0.5) * w * s, y: vh / 2 - homeY(i) - (fy - 0.5) * h * s }, i);
    };

    const render = () => {
        images.forEach((image, i) => {
            const far = Math.abs(i - at) >= 1.2 && i !== owner;
            image.style.visibility = far ? 'hidden' : '';
            if (far) return;
            const mine = i === owner;
            const size = mine ? laid : 1;
            const { s, x, y } = mine ? cam : { s: 1, x: 0, y: 0 };
            image.style.width = `${w * size}px`;
            image.style.height = `${h * size}px`;
            image.style.transform = `translate(${vw / 2 + (i - at) * (vw + GAP) + x - w * size / 2}px, ${homeY(i) + y - h * size / 2}px) scale(${s / size})`;
        });
        steps.style.setProperty('--at', at);
        wall.style.opacity = veil;
    };
    const settle = () => {
        laid = cam.s;
        const near = cam.s > 1.05;
        panel.classList.toggle('is-near', near);
        zoomButton.textContent = near ? 'Ver inteira' : 'Chegar perto';
        render();
    };

    const stop = () => { cancelAnimationFrame(frame); frame = 0; };
    const glide = (to, time = 420, done) => {
        stop();
        const from = { at, veil, ...cam };
        const goal = { ...from, ...to };
        const start = performance.now();
        const length = calm.matches ? 0 : time;
        panel.classList.toggle('is-near', goal.s > 1.05 && !closing);
        const step = (now) => {
            const p = length ? clamp((now - start) / length, 0, 1) : 1;
            const e = 1 - Math.pow(1 - p, 4);
            const mix = (key) => from[key] + (goal[key] - from[key]) * e;
            at = mix('at');
            veil = mix('veil');
            cam = { s: mix('s'), x: mix('x'), y: mix('y') };
            if (p < 1) { render(); frame = requestAnimationFrame(step); return; }
            frame = 0;
            if (closing) render(); else settle();
            done?.();
        };
        step(start);
    };

    const choose = (i) => {
        index = i;
        name.textContent = photos[i].label;
        images.forEach((image, k) => image.setAttribute('aria-hidden', String(k !== i)));
        buttons.forEach((button, k) => button.setAttribute('aria-current', String(k === i)));
        $('.visor-prev').disabled = i === 0;
        $('.visor-next').disabled = i === photos.length - 1;
        paint(i);
        sharpen(i);
    };
    const go = (i) => {
        const next = clamp(i, 0, photos.length - 1);
        if (next !== index) choose(next);
        glide({ at: next, s: 1, x: 0, y: 0, veil: 1 }, 460, () => { owner = next; });
    };
    const toggle = (px, py) => {
        if (at !== index) return;
        owner = index;
        if (cam.s > 1.05) glide({ s: 1, x: 0, y: 0 });
        else glide(px === undefined ? onPrint(index) : fence(zoomAt(cam, closeScale(index), px, py)), 520);
    };

    // Onde a foto está na página, medido como se fosse uma posição do visor
    const pageSpot = (i) => {
        const box = pageImage(i).getBoundingClientRect();
        return { s: box.width / w, x: box.left + box.width / 2 - vw / 2, y: box.top + box.height / 2 - homeY(i) };
    };

    const open = (i, point) => {
        opener = pageImage(i).closest('.gallery-stage');
        show(panel);
        measure();
        choose(i);
        owner = at = i;
        closing = fromHistory = false;
        cam = pageSpot(i);
        laid = 1;
        veil = 0;
        opener.style.opacity = 0;
        // No celular, o gesto de voltar fecha a foto em vez de sair da página
        history.pushState({ visor: true }, '');
        // O mouse já chega perto do ponto clicado
        const whole = { s: 1, x: 0, y: 0 };
        glide({ ...(point ? fence(zoomAt(whole, closeScale(i), point.x, point.y)) : whole), veil: 1 }, 560);
    };
    const close = () => {
        if (closing || !panel.open) return;
        closing = true;
        owner = index;
        at = index;
        panel.classList.remove('is-near');
        panel.classList.add('is-closing');
        glide({ ...pageSpot(index), veil: 0 }, 380, () => panel.close());
    };
    panel.addEventListener('close', () => {
        stop();
        panel.classList.remove('is-near', 'is-closing');
        if (opener) opener.style.opacity = '';
        opener = null;
        pointers.clear();
        if (!fromHistory && history.state?.visor) history.back();
    });
    panel.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
    window.addEventListener('popstate', () => {
        if (!panel.open) return;
        fromHistory = true;
        close();
    });
    window.addEventListener('resize', () => {
        if (!panel.open || closing) return;
        stop();
        measure();
        owner = at = index;
        cam = { s: 1, x: 0, y: 0 };
        veil = 1;
        settle();
    });

    // === Gestos ===
    const pointers = new Map();
    let mode = '';
    let start = null;
    let speed = { x: 0, y: 0, time: 0 };
    let lastTap = { time: 0, x: 0, y: 0 };

    const pair = () => {
        const [a, b] = [...pointers.values()];
        return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const grab = (time) => {
        const points = [...pointers.values()];
        start = { ...points[0], at, cam: { ...cam }, pair: points.length > 1 ? pair() : null };
        speed = { x: 0, y: 0, time };
    };

    track.addEventListener('pointerdown', (event) => {
        if (closing || event.button || pointers.size > 1) return;
        stop();
        track.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (Number.isInteger(at)) owner = at;
        if (pointers.size === 2) {
            if (mode === 'swipe') { at = index; cam = { s: 1, x: 0, y: 0 }; owner = index; }
            veil = 1;
            mode = 'pinch';
        } else mode = Number.isInteger(at) ? '' : 'swipe';
        grab(event.timeStamp);
    });

    track.addEventListener('pointermove', (event) => {
        const point = pointers.get(event.pointerId);
        if (!point) return;
        const now = event.timeStamp;
        const lapse = Math.max(now - speed.time, 1);
        speed = {
            x: speed.x * 0.6 + (event.clientX - point.x) / lapse * 0.4,
            y: speed.y * 0.6 + (event.clientY - point.y) / lapse * 0.4,
            time: now
        };
        point.x = event.clientX;
        point.y = event.clientY;

        if (mode === 'pinch' && start.pair) {
            const now2 = pair();
            const s = soften(start.cam.s * now2.d / start.pair.d, 1, MAX_ZOOM);
            const next = zoomAt(start.cam, s, start.pair.x, start.pair.y);
            cam = { s, x: next.x + now2.x - start.pair.x, y: next.y + now2.y - start.pair.y };
            render();
            return;
        }
        const dx = point.x - start.x, dy = point.y - start.y;
        if (!mode) {
            if (Math.hypot(dx, dy) < 8) return;
            mode = cam.s > 1.05 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'pull';
            panel.classList.add('is-held');
        }
        if (mode === 'pan') {
            const edge = limits(cam.s);
            cam.x = soften(start.cam.x + dx, -edge.x, edge.x);
            cam.y = soften(start.cam.y + dy, edge.low, edge.high);
        } else if (mode === 'swipe') {
            at = soften(start.at - dx / (vw + GAP), 0, photos.length - 1);
        } else if (mode === 'pull') {
            const pulled = Math.min(Math.abs(dy) / vh, 1);
            cam = { s: 1 - pulled * 0.35, x: dx * 0.6, y: dy };
            veil = 1 - Math.min(pulled * 1.8, 0.85);
        }
        render();
    });

    const release = (event) => {
        const point = pointers.get(event.pointerId);
        if (!point) return;
        pointers.delete(event.pointerId);
        if (pointers.size) { mode = 'pan'; grab(event.timeStamp); return; }
        panel.classList.remove('is-held');
        if (event.timeStamp - speed.time > 90) speed.x = speed.y = 0;
        const done = mode;
        mode = '';
        const dx = point.x - start.x, dy = point.y - start.y;

        if (done === 'swipe') {
            const moved = at - Math.round(start.at);
            const turn = Math.abs(speed.x) > 0.35 ? -Math.sign(speed.x) : Math.abs(moved) > 0.25 ? Math.sign(moved) : 0;
            go(Math.round(start.at) + turn);
        } else if (done === 'pull') {
            if (Math.abs(dy) > 110 || Math.abs(speed.y) > 0.6) close();
            else glide({ s: 1, x: 0, y: 0, veil: 1 });
        } else if (done === 'pan') {
            // Passou da borda com vontade: vai para a foto do lado
            const over = Math.abs(start.cam.x + dx) - limits(cam.s).x;
            const next = index - Math.sign(dx);
            if (over > 110 && Math.abs(dx) > Math.abs(dy) * 1.5 && photos[next]) { go(next); return; }
            glide(fence({ s: Math.min(cam.s, MAX_ZOOM), x: cam.x + speed.x * 220, y: cam.y + speed.y * 220 }));
        } else if (event.type === 'pointercancel') {
            glide(fence(cam));
        } else if (event.pointerType === 'mouse') {
            toggle(point.x, point.y);
        } else {
            // Hora do toque, não a de chegada do aviso: em celular lento os dois diferem
            const now = event.timeStamp;
            const twice = now - lastTap.time < 320 && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < 36;
            lastTap = { time: twice ? 0 : now, x: point.x, y: point.y };
            if (twice) toggle(point.x, point.y);
            else if (!Number.isInteger(at)) go(index);
            else glide(fence(cam), 200);
        }
    };
    track.addEventListener('pointerup', release);
    track.addEventListener('pointercancel', release);

    let wheelEnd = 0;
    track.addEventListener('wheel', (event) => {
        event.preventDefault();
        if (closing || !Number.isInteger(at)) return;
        stop();
        owner = index;
        const amount = event.deltaMode ? event.deltaY * 32 : event.deltaY;
        const s = clamp(cam.s * Math.exp(-amount * (event.ctrlKey ? 0.01 : 0.0022)), 1, MAX_ZOOM);
        cam = fence(zoomAt(cam, s, event.clientX, event.clientY));
        veil = 1;
        render();
        clearTimeout(wheelEnd);
        wheelEnd = setTimeout(() => { if (!frame && !closing && panel.open) settle(); }, 140);
    }, { passive: false });
    // Safari: a pinça é nossa, não da página
    panel.addEventListener('gesturestart', (event) => event.preventDefault());

    panel.addEventListener('keydown', (event) => {
        const act = {
            ArrowLeft: () => go(index - 1), ArrowRight: () => go(index + 1),
            '+': () => cam.s < 1.05 && toggle(), '=': () => cam.s < 1.05 && toggle(), '-': () => cam.s > 1.05 && toggle()
        }[event.key];
        if (!act || closing) return;
        event.preventDefault();
        act();
    });
    steps.addEventListener('click', (event) => {
        const button = event.target.closest('[data-step]');
        if (button) go(Number(button.dataset.step));
    });
    $('.visor-prev').addEventListener('click', () => go(index - 1));
    $('.visor-next').addEventListener('click', () => go(index + 1));
    $('.visor-close').addEventListener('click', close);
    zoomButton.addEventListener('click', () => toggle());

    return { open };
};

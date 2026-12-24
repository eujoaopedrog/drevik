// =========================================
// DREVIK — EXPERIÊNCIA DA PÁGINA INICIAL (camada progressiva)
// script.js cuida da loja e funciona sozinho. Este módulo só acrescenta
// movimento: se uma biblioteca não carregar, a compra continua intacta.
// =========================================
import { strength } from './forca.js?v=1';
import { lenis, reducedMotion } from './scroll.js?v=26';

const { gsap, ScrollTrigger } = window;
const root = document.documentElement;
const isDesktop = window.matchMedia('(min-width: 769px)').matches;

// Chegou por um link com âncora: os blocos presos mudam a altura da página,
// então a posição certa só existe depois de medir tudo
let userScrolled = false;
['wheel', 'touchstart', 'keydown'].forEach(type => {
    window.addEventListener(type, () => {
        userScrolled = true;
    }, { once: true, passive: true });
});

const settleHash = () => {
    if (!window.location.hash || userScrolled) return;
    const target = document.getElementById(window.location.hash.slice(1));
    if (!target) return;
    ScrollTrigger.refresh();
    lenis?.resize();
    // Respeita a folga para o título não parar embaixo do cabeçalho fixo
    const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    const top = target.getBoundingClientRect().top + window.scrollY - margin;
    window.scrollTo({ top, behavior: 'instant' });
    lenis?.scrollTo(top, { immediate: true, force: true });
};

// =========================================
// HOME: A CÂMERA RECUA
// A foto começa ampliada, com a estampa dela exatamente em cima da estampa
// de grãos. O fundo já é da cor do tecido, então a troca não aparece.
// =========================================
const startCamera = (chapter, index, journey) => {
    const { print } = window.DREVIK_PRINTS[index];
    const pin = chapter.querySelector('.chapter-pin');
    const slot = chapter.querySelector('.art-slot');
    const scene = chapter.querySelector('.scene');
    const photo = chapter.querySelector('.scene-photo');
    const info = chapter.querySelector('.scene-info');
    const verb = chapter.querySelector('.scene-verb');
    const ease = gsap.parseEase('power2.inOut');
    const between = gsap.utils.clamp(0, 1);
    const camera = { p: 0 };
    let from = null;
    let opened = false;
    let trigger = null;

    // Cena aberta e presa na tela: os grãos atrás dela não precisam ser desenhados
    const syncCover = () => {
        if (trigger) journey.setCovered(index, opened && trigger.isActive);
    };

    const measure = () => {
        const box = pin.getBoundingClientRect();
        const art = slot.getBoundingClientRect();
        // offset* ignora o transform que a própria câmera aplica
        const px = photo.offsetLeft + print.cx * photo.offsetWidth;
        const py = photo.offsetTop + print.cy * photo.offsetHeight;
        const x = art.left - box.left + art.width / 2;
        const y = art.top - box.top + art.height / 2;
        from = {
            px, py,
            dx: x - px,
            dy: y - py,
            scale: (art.height * print.art) / (print.h * photo.offsetHeight),
            radius: art.height * 0.62,
            full: Math.hypot(box.width, box.height) * 1.9
        };
    };

    const draw = () => {
        if (!from) return;
        const p = camera.p;
        const show = between((p - 0.14) / 0.12);
        const pull = ease(between((p - 0.24) / 0.46));
        const text = between((p - 0.62) / 0.12);
        const rest = 1 - pull;
        opened = pull >= 1;
        syncCover();

        // Escala em progressão geométrica: a câmera recua em velocidade constante
        const scale = Math.pow(from.scale, rest);
        photo.style.transform = `translate(${from.dx * rest}px, ${from.dy * rest}px) rotate(${-print.rot * rest}deg) scale(${scale})`;
        scene.style.opacity = show;
        scene.style.visibility = show > 0 ? 'visible' : 'hidden';
        // A luz abre a partir da estampa
        const radius = from.radius * Math.pow(from.full / from.radius, pull);
        const mask = pull >= 1 ? 'none'
            : `radial-gradient(circle at ${from.px + from.dx * rest}px ${from.py + from.dy * rest}px, #000 ${radius * 0.55}px, transparent ${radius}px)`;
        scene.style.webkitMaskImage = mask;
        scene.style.maskImage = mask;
        info.style.opacity = text;
        info.style.pointerEvents = text > 0.6 ? 'auto' : 'none';
        verb.style.transform = `translateY(${(1 - text) * 0.25}em)`;
    };

    trigger = ScrollTrigger.create({
        trigger: chapter,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.35,
        animation: gsap.to(camera, { p: 1, ease: 'none', onUpdate: draw }),
        onRefresh: () => { measure(); draw(); },
        onUpdate: (self) => journey.setStill(between(1 - self.progress * 8)),
        onToggle: syncCover
    });
    // Só a fase em cena ocupa memória de vídeo
    ScrollTrigger.create({
        trigger: chapter,
        start: 'top bottom',
        end: 'bottom top',
        toggleClass: 'is-live'
    });
    ScrollTrigger.create({
        trigger: chapter,
        start: 'top bottom',
        end: 'top top',
        onEnter: () => journey.setStill(1),
        onLeaveBack: () => journey.setStill(index === 0 ? 1 : 0)
    });
    measure();
    draw();

    // Quem navega pelo teclado chega nos botões com a cena já aberta
    info.addEventListener('focusin', () => {
        if (trigger.progress > 0.74) return;
        const y = trigger.start + (trigger.end - trigger.start) * 0.85;
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
        else window.scrollTo(0, y);
    });
};

// =========================================
// HOME: A JORNADA
// =========================================
const startJourney = async () => {
    const canvas = document.querySelector('#ink-canvas');
    const chapters = gsap.utils.toArray('.chapter');
    if (!canvas || !chapters.length || reducedMotion) return;

    // Quem pediu economia de dados, ou está em rede lenta, fica com as estampas em imagem
    const connection = navigator.connection;
    if (connection && (connection.saveData || /(^|-)2g|3g/.test(connection.effectiveType || ''))) return;

    // Celular deitado tem tela larga, mas continua sendo celular: conta pelo aparelho, não pela janela
    const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    const count = isDesktop && !phone ? [90000, 140000, 260000][strength() - 1] : [45000, 70000, 90000][strength() - 1];

    let journey;
    try {
        // O DK se encaixa na caixa da entrada; cada estampa, na caixa do seu capítulo
        const slots = [
            { slot: document.querySelector('#hero-slot'), frame: document.querySelector('.hero'), aspect: 'width', shape: 0 },
            ...chapters.map(chapter => ({
                slot: chapter.querySelector('.art-slot'),
                frame: chapter.querySelector('.chapter-pin'),
                aspect: 'height',
                shape: Number(chapter.dataset.shape)
            }))
        ].filter(item => item.slot && item.frame);
        const { createInkJourney } = await import('./ink-journey.js?v=22');
        journey = await createInkJourney(canvas, { count, slots });
    } catch {
        // Sem WebGL: cada capítulo mantém a estampa como imagem
        return;
    }

    // Já está lendo as fases: trocar a altura da página agora faria o conteúdo pular
    if (userScrolled && window.scrollY > window.innerHeight * 0.6) {
        journey.setActive(false);
        return;
    }

    root.classList.add('gl-on');
    const { uniforms } = journey;

    // 0 é o tecido preto, 1 é o off white
    const setTone = (tone) => {
        const colors = ['#0b0b0a', '#ece8df'];
        const bg = colors[tone];
        const fg = colors[1 - tone];
        root.style.setProperty('--bg', bg);
        root.style.setProperty('--fg', fg);
        uniforms.uInk.value = [1, 3, 5].map(i => parseInt(fg.slice(i, i + 2), 16) / 255);
    };
    setTone(0);

    gsap.ticker.add((time, delta) => journey.tick(time, delta / 1000));

    // Com a página pronta e o navegador livre, as fotos das cenas carregam antes de a câmera chegar nelas
    const whenIdle = window.requestIdleCallback || ((run) => setTimeout(run, 600));
    whenIdle(() => {
        document.querySelectorAll('.scene-photo').forEach(photo => { photo.loading = 'eager'; });
    }, { timeout: 3000 });

    chapters.forEach((chapter, index) => {
        const tone = chapter.dataset.tone === 'light' ? 1 : 0;
        const before = index === 0 ? 0 : (chapters[index - 1].dataset.tone === 'light' ? 1 : 0);

        // O tecido troca de cor enquanto a cena anterior ainda cobre a tela inteira
        ScrollTrigger.create({
            trigger: chapter,
            start: 'top bottom',
            onEnter: () => setTone(tone),
            onLeaveBack: () => setTone(before)
        });

        // Os grãos saem da estampa anterior e formam a próxima
        gsap.timeline({ scrollTrigger: { trigger: chapter, start: 'top 95%', end: 'top 4%', scrub: 0.5 } })
            .to(uniforms.uProgress, { value: index + 1, ease: 'none', duration: 1 }, 0)
            .to(uniforms.uGoldMix, { value: chapter.dataset.shape === '1' ? 1 : 0, ease: 'none', duration: 0.5 }, 0.3);

        startCamera(chapter, index, journey);
    });

    // Depois da última fase a tinta vira poeira atrás do manifesto
    gsap.timeline({ scrollTrigger: { trigger: '#manifesto', start: 'top 95%', end: 'top 10%', scrub: 0.5,
        onEnter: () => setTone(0),
        onLeaveBack: () => setTone(chapters.at(-1).dataset.tone === 'light' ? 1 : 0) } })
        .to(uniforms.uProgress, { value: chapters.length + 1, ease: 'none', duration: 1 }, 0)
        .to(uniforms.uOpacity, { value: 0.45, ease: 'none', duration: 1 }, 0);

    // Coberta pelo tecido, ou depois do manifesto, a poeira para de ser desenhada
    const manifesto = document.querySelector('#manifesto');
    let covered = false, passed = false;
    const syncDust = () => journey.setActive(!passed && !(covered && manifesto.classList.contains('has-cloth')));
    ScrollTrigger.create({
        trigger: manifesto,
        start: 'top top',
        onEnter: () => { covered = true; syncDust(); },
        onLeaveBack: () => { covered = false; syncDust(); }
    });
    ScrollTrigger.create({
        trigger: '#como-comprar',
        start: 'top top',
        onEnter: () => { passed = true; syncDust(); },
        onLeaveBack: () => { passed = false; syncDust(); }
    });
    manifesto.addEventListener('cloth', syncDust);

    gsap.to('.hero-copy', {
        autoAlpha: 0,
        ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: '45% top', scrub: 0.3 }
    });

    ScrollTrigger.refresh();
    settleHash();
};

// =========================================
// HOME: O TECIDO DO MANIFESTO
// =========================================
// Espaço entre o link mais baixo da cena anterior e o fim dela, sem contar as animações
const freeSpace = () => {
    const pin = [...document.querySelectorAll('.chapter-pin')].at(-1);
    if (!pin) return 72;
    const bottom = Math.max(0, ...[...pin.querySelectorAll('.scene-info a, .scene-info button')].map(link => {
        let end = link.offsetHeight;
        for (let node = link; node && node !== pin; node = node.offsetParent) end += node.offsetTop;
        return end;
    }));
    return pin.offsetHeight - bottom;
};

// O tecido fica pronto antes de alguém chegar nele: baixa e monta sozinho
// assim que a página termina de abrir, sem disputar com ela
const startCloth = (journey) => {
    const section = document.querySelector('#manifesto');
    if (!section || window.matchMedia('(forced-colors: active)').matches) return;
    let started = false;
    const prepare = async () => {
        if (started) return;
        started = true;
        near.disconnect();
        try {
            const { createCloth } = await import('./cloth.js?v=8');
            await createCloth(section, { still: reducedMotion, velocity: () => lenis?.velocity || 0, room: freeSpace });
        } catch {
            // Sem WebGL 2 a frase continua em texto, sobre a poeira
        }
    };
    const near = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) prepare(); }, { rootMargin: '250% 0px' });
    near.observe(section);
    // Quem pediu economia de dados só baixa o tecido se chegar perto
    if (navigator.connection?.saveData) return;
    const loaded = new Promise(resolve => {
        if (document.readyState === 'complete') resolve();
        else window.addEventListener('load', resolve, { once: true });
    });
    const whenIdle = window.requestIdleCallback || ((run) => setTimeout(run, 200));
    Promise.all([journey, loaded]).then(() => whenIdle(prepare, { timeout: 800 }));
};

// =========================================
// HOME: PROGRESSO DO PERCURSO
// =========================================
const startJourneyNav = () => {
    const nav = document.querySelector('#journey-nav');
    const chapters = gsap.utils.toArray('.chapter');
    if (!nav || !chapters.length) return;
    const links = nav.querySelectorAll('[data-step]');

    ScrollTrigger.create({
        trigger: '#colecao',
        start: 'top 40%',
        end: 'bottom 70%',
        toggleClass: { targets: nav, className: 'is-visible' }
    });

    chapters.forEach((chapter, index) => {
        ScrollTrigger.create({
            trigger: chapter,
            start: 'top 50%',
            end: 'bottom 50%',
            onUpdate: (self) => {
                links[index].querySelector('.journey-bar span').style.transform = `scaleX(${self.progress})`;
                // A cena está saindo por cima: o nome da fase bateria no título dela
                nav.classList.toggle('is-leaving', self.scroll() > self.end - window.innerHeight * 0.5);
            },
            onToggle: (self) => {
                if (!self.isActive) return;
                links.forEach((link, i) => {
                    if (i === index) link.setAttribute('aria-current', 'step');
                    else link.removeAttribute('aria-current');
                });
            }
        });
    });
};

// =========================================
// INÍCIO
// =========================================
if (gsap && ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.ticker.lagSmoothing(0);
    lenis?.on('scroll', ScrollTrigger.update);
    startJourneyNav();
    startCloth(startJourney());
    const settle = () => {
        ScrollTrigger.refresh();
        settleHash();
    };
    if (document.readyState === 'complete') settle();
    else window.addEventListener('load', settle);
}

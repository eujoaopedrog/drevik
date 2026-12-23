// =========================================
// DREVIK — ROLAGEM E MOVIMENTO LEVE (todas as páginas)
// Rolagem suave no mouse, títulos que inclinam com a velocidade e entrada da
// grade. No toque o navegador já rola bem sozinho, então nada disso é baixado.
// =========================================
export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasMouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export let lenis = null;
const panelScrolls = new Map();

if (!reducedMotion && hasMouse) {
    try {
        const { default: Lenis } = await import('https://cdn.jsdelivr.net/npm/lenis@1.3.4/dist/lenis.mjs');
        const feel = { lerp: 0.11, wheelMultiplier: 1 };
        lenis = new Lenis(feel);
        // Sacola e painéis deslizam igual à página. O conteúdo deles muda toda hora,
        // então a altura é lida na hora, sem ficar guardada.
        document.querySelectorAll('.panel-body, .panel-search').forEach(wrapper => {
            panelScrolls.set(wrapper.closest('dialog'), new Lenis({
                ...feel, wrapper, content: wrapper, autoResize: false, __experimental__naiveDimensions: true
            }));
        });
    } catch {
        // Sem a biblioteca a página rola do jeito padrão
    }
}

if (lenis) {
    // Títulos gigantes inclinam na velocidade da rolagem e voltam devagar
    const titles = document.querySelectorAll('.manifesto-title, .shop-title, .help-title');
    titles.forEach(title => { title.style.transformOrigin = 'left center'; });
    let skew = 0;
    let last = 0;
    const frame = (time) => {
        lenis.raf(time);
        panelScrolls.forEach((scroll, dialog) => { if (dialog.open) scroll.raf(time); });
        const delta = Math.min((time - last) / 1000, 0.1);
        last = time;
        const target = Math.min(Math.max(lenis.velocity * -0.19, -7), 7);
        const next = Math.abs(target) > Math.abs(skew) ? target : skew * Math.pow(0.02, delta);
        const settled = Math.abs(next) < 0.02 ? 0 : next;
        if (settled !== skew) {
            skew = settled;
            titles.forEach(title => { title.style.transform = skew ? `skewX(${skew.toFixed(2)}deg)` : ''; });
        }
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);

    // Painéis abertos seguram a rolagem da página, e a roda do mouse fica com eles
    document.querySelectorAll('dialog').forEach(dialog => {
        dialog.setAttribute('data-lenis-prevent', '');
        new MutationObserver(() => {
            if (dialog.open) panelScrolls.get(dialog)?.resize();
            // Ao trocar de painel, um fecha e outro abre: só solta se não sobrar nenhum
            if (document.querySelector('dialog[open]')) lenis.stop(); else lenis.start();
        }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    });
}

document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href*="#"]');
    if (!link) return;
    const url = new URL(link.href);
    if (url.pathname !== window.location.pathname || !url.hash) return;
    const target = document.getElementById(url.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    link.closest('dialog')?.close();
    if (lenis) lenis.scrollTo(target, { duration: 1.4 });
    else target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
});

// O script.js redesenha a grade ao filtrar: os cards novos entram em sequência
const grid = document.querySelector('#shop-grid');
if (grid && !reducedMotion) {
    new MutationObserver(() => {
        grid.querySelectorAll('.product-card').forEach((card, i) => {
            card.animate(
                [{ transform: 'translateY(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
                { duration: 650, delay: i * 50, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }
            );
        });
    }).observe(grid, { childList: true });
}

// =========================================
// RODAPÉ: o nome da marca bordado no tecido
// =========================================
const footer = document.querySelector('.site-footer');
if (footer && !window.matchMedia('(forced-colors: active)').matches) {
    // Só baixa e prepara quando a pessoa está chegando perto do fim
    const near = new IntersectionObserver(async ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        try {
            const { createCloth } = await import('./cloth.js?v=6');
            await createCloth(footer, {
                still: reducedMotion, last: true, velocity: () => lenis?.velocity || 0, room: () => 34,
                title: footer.querySelector('.footer-wordmark'), sign: footer.querySelector('.footer-sign'), text: footer.querySelector('.footer-columns')
            });
        } catch {
            // Sem WebGL 2 o rodapé continua em texto, sobre preto
        }
    }, { rootMargin: '80% 0px' });
    near.observe(footer);
}

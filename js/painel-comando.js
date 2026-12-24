// =========================================
// DREVIK — PAINEL: BUSCAR OU FAZER (Ctrl K)
// Um campo só para achar pedido, cliente e peça, trocar de área ou começar uma tarefa.
// =========================================
import { $, money, safe } from './painel-base.js?v=23';

const plain = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VIEWS = { today: 'Hoje', orders: 'Pedidos', labels: 'Etiquetas', products: 'Peças', stock: 'Estoque', coupons: 'Cupons', reviews: 'Avaliações', customers: 'Clientes', summary: 'Relatórios', rules: 'Automações', shop: 'Dados da loja', shipping: 'Envio' };

export const setupCommand = (ctx) => {
    const dialog = $('#command');
    const input = $('#command-text');
    const list = $('#command-list');
    let results = [];
    let picked = 0;

    const all = () => {
        const press = (view, selector) => () => { ctx.showView(view); $(selector)?.click(); };
        const people = new Map();
        ctx.getOrders().forEach(order => people.set(order.customer.phone, order.customer));
        return [
            { name: 'Nova peça', kind: 'Fazer', run: press('products', '[data-new-product]') },
            { name: 'Novo cupom', kind: 'Fazer', run: press('coupons', '[data-new-coupon]') },
            { name: 'Lançar entrada de estoque', kind: 'Fazer', run: press('stock', '[data-mode="add"]') },
            { name: 'Pedidos para enviar', kind: 'Fazer', run: () => ctx.showTab('enviar') },
            { name: 'Rodar automações agora', kind: 'Fazer', run: press('rules', '[data-run]') },
            ...Object.entries(VIEWS).map(([view, name]) => ({ name, kind: 'Abrir', run: () => ctx.showView(view) })),
            ...ctx.getStore().products.map(product => ({ name: product.name, kind: 'Peça', note: money(product.price), run: press('products', `[data-edit="${product.id}"]`) })),
            ...ctx.getOrders().map(order => ({ name: `${order.code}, ${order.customer.name}`, kind: 'Pedido', note: money(order.total), run: () => ctx.showOrders({ text: order.code }) })),
            ...[...people.values()].map(({ name, phone }) => ({ name, more: phone, kind: 'Cliente', run: () => ctx.showOrders({ text: phone }) }))
        ];
    };
    const mark = () => {
        [...list.children].forEach((item, i) => item.setAttribute('aria-selected', i === picked));
        list.children[picked]?.scrollIntoView({ block: 'nearest' });
        input.setAttribute('aria-activedescendant', list.children[picked]?.id || '');
    };
    const search = () => {
        const words = plain(input.value).split(/\s+/).filter(Boolean);
        results = all().filter(({ name, more, kind }) => words.every(word => plain(`${name} ${more || ''} ${kind}`).includes(word))).slice(0, 9);
        picked = 0;
        list.innerHTML = results.map(({ name, kind, note }, i) => `<li role="option" id="command-${i}" data-i="${i}"><span>${safe(name)}</span><small>${note || kind}</small></li>`).join('')
            || '<li class="soft">Nada com esse nome.</li>';
        mark();
    };
    const run = (i) => {
        const chosen = results[i];
        if (!chosen) return;
        dialog.close();
        chosen.run();
    };
    const open = () => {
        if (!ctx.getStore() || document.querySelector('dialog[open]')) return;
        document.body.classList.remove('side-open');
        input.value = '';
        search();
        dialog.showModal();
        input.focus();
    };

    $('#open-command').addEventListener('click', open);
    document.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            open();
        }
    });
    input.addEventListener('input', search);
    input.addEventListener('keydown', (event) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (step && results.length) {
            event.preventDefault();
            picked = (picked + step + results.length) % results.length;
            mark();
        }
        if (event.key === 'Enter') {
            event.preventDefault();
            run(picked);
        }
    });
    list.addEventListener('click', (event) => run(event.target.closest('[data-i]')?.dataset.i));
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
};

// =========================================
// DREVIK — PAINEL: ESTOQUE
// Tamanho vazio não é contado. O que está em pedido ainda não pago aparece como reservado.
// =========================================
import { $, DAY, downloadSheet, isPaid, plural, safe, thumb } from './painel-base.js?v=23';

const COVER_DAYS = 30;
let ctx;
let mode = 'set';

// Peças vendidas por tamanho nos últimos 30 dias
const soldLately = () => {
    const sold = new Map();
    ctx.getOrders().filter(order => isPaid(order) && order.createdAt >= Date.now() - 30 * DAY).flatMap(order => order.items)
        .forEach(item => sold.set(`${item.id}|${item.size}`, (sold.get(`${item.id}|${item.size}`) || 0) + item.quantity));
    return sold;
};

export const stockAlerts = () => {
    const { products, shop } = ctx.getStore();
    return products.filter(({ active }) => active).flatMap(product => product.sizes.filter(size => product.stock[size])
        .map(size => ({ product, size, left: product.stock[size].quantity - product.stock[size].held })))
        .filter(({ left }) => left <= shop.lowStock).sort((a, b) => a.left - b.left);
};

// Quanto comprar para o próximo mês, pelo ritmo de venda e por quem está na lista de aviso
const restock = () => {
    const sold = soldLately();
    const { products, waiting } = ctx.getStore();
    return products.filter(({ active }) => active).flatMap(product => product.sizes.map(size => {
        const pace = (sold.get(`${product.id}|${size}`) || 0) / 30;
        const people = waiting.find(row => row.product_id === product.id && row.size === size)?.count || 0;
        const counted = product.stock[size];
        const left = counted ? counted.quantity - counted.held : null;
        const need = left === null ? 0 : Math.max(0, Math.ceil(pace * COVER_DAYS) + people - left);
        return { product, size, left, people, need, sold: Math.round(pace * 30), days: left !== null && pace ? Math.floor(Math.max(0, left) / pace) : null };
    })).filter(({ need, people }) => need || people).sort((a, b) => b.need - a.need);
};

const cellHTML = (product, size, sold, low) => {
    if (!product.sizes.includes(size)) return '<td class="none"></td>';
    const counted = product.stock[size];
    const left = counted ? counted.quantity - counted.held : null;
    const pace = (sold.get(`${product.id}|${size}`) || 0) / 30;
    const state = left === null ? 'free' : left <= 0 ? 'out' : left <= low ? 'low' : 'ok';
    const note = left === null ? 'sem contagem' : left < 0 ? `faltam ${-left}` : left === 0 ? 'esgotado'
        : counted.held ? `${plural(counted.held, 'reservada', 'reservadas')}` : pace ? `dura ${plural(Math.floor(left / pace), 'dia', 'dias')}` : 'parado';
    return `<td class="${state}"><input inputmode="numeric" maxlength="6" autocomplete="off" data-id="${product.id}" data-size="${size}" data-now="${counted ? counted.quantity : ''}"
        value="${mode === 'set' && counted ? counted.quantity : ''}" placeholder="${mode === 'set' ? 'livre' : `${counted ? counted.quantity : 0} +`}" aria-label="${safe(product.name)}, tamanho ${size}: ${note}"><small>${note}</small></td>`;
};

export const renderStock = () => {
    const { products, sizes, moves, shop } = ctx.getStore();
    const used = sizes.filter(size => products.some(product => product.sizes.includes(size)));
    const sold = soldLately();
    const buy = restock();
    const names = new Map(products.map(({ id, name }) => [id, name]));
    const total = products.reduce((all, product) => all + Object.values(product.stock).reduce((part, { quantity }) => part + quantity, 0), 0);
    const worth = products.reduce((all, product) => all + Object.values(product.stock).reduce((part, { quantity }) => part + Math.max(0, quantity), 0) * (product.cost || 0), 0);
    $('#panel-stock-view').innerHTML = `
        <form class="card" id="stock-form">
            <header>
                <h2>${plural(total, 'peça guardada', 'peças guardadas')}${worth ? `, ${worth.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} em custo` : ''}</h2>
                <div class="switch" role="group" aria-label="Como lançar">
                    <button type="button" data-mode="set" aria-pressed="${mode === 'set'}">Contar</button>
                    <button type="button" data-mode="add" aria-pressed="${mode === 'add'}">Somar entrada</button>
                </div>
            </header>
            <p class="soft">${mode === 'set' ? 'Escreva quantas peças existem de cada tamanho. Vazio é venda livre, sem contagem.' : 'Escreva só o que chegou. Use um número negativo para tirar uma peça com defeito.'}</p>
            <div class="grid-scroll"><table class="stock">
                <thead><tr><th scope="col">Peça</th>${used.map(size => `<th scope="col">${size}</th>`).join('')}</tr></thead>
                <tbody>${products.map(product => `<tr><th scope="row"><span class="stock-name">${thumb(product) ? `<img src="${safe(thumb(product))}" alt="" loading="lazy" width="40" height="50">` : ''}<span>${safe(product.name)}${product.active ? '' : '<small>oculta</small>'}</span></span></th>${used.map(size => cellHTML(product, size, sold, shop.lowStock)).join('')}</tr>`).join('')}</tbody>
            </table></div>
            <div class="save-bar" hidden><p></p><button type="button" class="btn" data-undo>Desfazer</button><button type="submit" class="btn btn-primary">Salvar estoque</button></div>
        </form>
        <section class="card">
            <header><h2>O que repor</h2>${buy.length ? '<button type="button" class="link" data-buy-sheet>Baixar lista</button>' : ''}</header>
            ${buy.length ? `<div class="grid-scroll"><table class="plain"><thead><tr><th scope="col">Peça</th><th scope="col">Sobrou</th><th scope="col">Vendeu em 30 dias</th><th scope="col">Esperando aviso</th><th scope="col">Comprar</th></tr></thead>
                <tbody>${buy.map(({ product, size, left, people, need, sold: count }) => `<tr><th scope="row">${safe(product.name)}, ${size}</th><td>${left ?? 'sem contagem'}</td><td>${count}</td><td>${people}</td><td><b>${need || ''}</b></td></tr>`).join('')}</tbody></table></div>
                <p class="soft">A conta cobre ${COVER_DAYS} dias no ritmo atual, mais quem pediu para ser avisado.</p>` : '<p class="soft">Nada para repor pelo ritmo de venda atual. A lista precisa da contagem do estoque.</p>'}
        </section>
        <section class="card">
            <header><h2>Entradas e saídas</h2></header>
            ${moves.length ? `<div class="grid-scroll short"><table class="plain"><thead><tr><th scope="col">Quando</th><th scope="col">Peça</th><th scope="col">Mudança</th><th scope="col">Motivo</th></tr></thead>
                <tbody>${moves.map(({ at, product_id: id, size, change, reason, code }) => `<tr><td>${new Date(at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td><th scope="row">${safe(names.get(id) || id)}, ${safe(size)}</th><td>${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change)}</td><td>${safe(reason)}${code ? ` ${safe(code)}` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="soft">Cada venda, entrada e contagem fica registrada aqui.</p>'}
        </section>`;
};

const changesOf = (form) => [...form.querySelectorAll('input[data-id]')].flatMap(input => {
    const { id, size, now } = input.dataset;
    const text = input.value.trim().replace('−', '-');
    if (mode === 'set') {
        if (text === now) return [];
        return [{ id, size, set: text === '' ? null : Number(text) }];
    }
    return text === '' || Number(text) === 0 ? [] : [{ id, size, add: Number(text) }];
});

export const setupStock = (shared) => {
    ctx = shared;
    const view = $('#panel-stock-view');
    view.addEventListener('input', (event) => {
        const form = event.target.closest('#stock-form');
        if (!form) return;
        const count = changesOf(form).length;
        form.toggleAttribute('data-dirty', count > 0);
        form.querySelector('.save-bar').hidden = !count;
        form.querySelector('.save-bar p').textContent = `${plural(count, 'tamanho mudou', 'tamanhos mudaram')}`;
    });
    // As setas andam pela tabela, como em uma planilha
    view.addEventListener('keydown', (event) => {
        const input = event.target.closest('input[data-id]');
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!input || !step) return;
        event.preventDefault();
        const column = [...view.querySelectorAll(`input[data-size="${input.dataset.size}"]`)];
        const next = column[column.indexOf(input) + step];
        next?.focus();
        next?.select();
    });
    view.addEventListener('click', (event) => {
        const { target } = event;
        if (target.closest('[data-undo]')) renderStock();
        if (target.closest('[data-mode]')) {
            mode = target.closest('[data-mode]').dataset.mode;
            renderStock();
            view.querySelector(`[data-mode="${mode}"]`).focus();
        }
        if (target.closest('[data-buy-sheet]')) {
            downloadSheet('reposicao', [['Peça', 'Tamanho', 'Sobrou', 'Vendeu em 30 dias', 'Esperando aviso', 'Comprar'],
                ...restock().map(({ product, size, left, sold, people, need }) => [product.name, size, left ?? '', sold, people, need])]);
        }
    });
    view.addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.target;
        const changes = changesOf(form);
        if (changes.some(({ set, add }) => (set !== null && set !== undefined && !(Number.isInteger(set) && set >= 0)) || (add !== undefined && !Number.isInteger(add)))) {
            ctx.say('Use só números inteiros no estoque.');
            return;
        }
        const button = form.querySelector('[type="submit"]');
        button.disabled = true;
        try {
            for (let i = 0; i < changes.length; i += 40) await ctx.manage({ action: 'stock', changes: changes.slice(i, i + 40) });
            form.removeAttribute('data-dirty');
            mode = 'set';
            await ctx.load();
            ctx.say('Estoque salvo.');
        } catch (error) {
            ctx.say(error.message);
            button.disabled = false;
        }
    });
};

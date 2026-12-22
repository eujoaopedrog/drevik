// =========================================
// DREVIK — PAINEL: RESUMO DE VENDAS
// Só entram pedidos pagos. Devolvidos e sem pagamento ficam de fora.
// =========================================
import { DAY, cityOf, dayStart, money, plural, safe } from './painel-base.js';

export const PERIODS = { 7: '7 dias', 30: '30 dias', 90: '90 dias', 0: 'Desde o início' };
const MAX_RANK = 8;

const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);
const piecesOf = (order) => sum(order.items, item => item.quantity);

// Soma os pedidos por uma chave e devolve do maior para o menor
const rankBy = (entries) => {
    const groups = new Map();
    entries.forEach(({ key, name, amount, revenue, search }) => {
        const group = groups.get(key) || { name, search, amount: 0, revenue: 0 };
        group.amount += amount;
        group.revenue += revenue;
        groups.set(key, group);
    });
    return [...groups.values()].sort((a, b) => b.amount - a.amount || b.revenue - a.revenue);
};

const rankings = (paid) => {
    const lines = paid.flatMap(order => order.items);
    const line = (key, name, item, search) => ({ key, name, search, amount: item.quantity, revenue: item.quantity * item.price });
    const catalog = globalThis.DREVIK_CATALOG.products
        .map(({ id, name }) => ({ key: id, name, search: name, amount: 0, revenue: 0 }));
    return {
        // As peças do catálogo entram com zero: a que não vende também é informação
        products: rankBy([...lines.map(item => line(item.id, item.name, item, item.name)), ...catalog]),
        sizes: rankBy(lines.map(item => line(item.size, `Tamanho ${item.size}`, item))),
        // O telefone identifica a pessoa, mesmo que ela escreva o nome de outro jeito
        customers: rankBy(paid.map(order => ({
            key: order.customer.phone, name: order.customer.name, search: order.customer.phone, amount: 1, revenue: order.total
        }))).sort((a, b) => b.revenue - a.revenue),
        cities: rankBy(paid.map(order => {
            const city = cityOf(order.customer);
            return { key: city, name: city, search: city, amount: 1, revenue: order.total };
        }))
    };
};

const rankHTML = (title, note, list, value, detail, measure) => {
    const top = Math.max(1, ...list.map(measure));
    return `
        <section class="summary-block">
            <header><h2>${title}</h2><p class="summary-soft">${note}</p></header>
            ${list.length ? `<ol class="rank">${list.slice(0, MAX_RANK).map(item => `
                <li><button type="button" data-search="${safe(item.search ?? '')}" data-size="${item.search ? '' : safe(item.name.replace('Tamanho ', ''))}" aria-label="Ver pedidos: ${safe(item.name)}">
                    <span class="rank-name">${safe(item.name)}</span>
                    <span class="rank-value">${value(item)}</span>
                    <span class="rank-bar" style="--size: ${(measure(item) / top * 100).toFixed(1)}%"></span>
                    <span class="rank-note">${detail(item)}</span>
                </button></li>`).join('')}</ol>` : '<p class="summary-soft">Nenhuma venda neste período.</p>'}
        </section>`;
};

// Colunas por dia, por semana ou por mês, conforme o tamanho do período
const salesOverTime = (paid, days) => {
    const today = dayStart(Date.now());
    const short = (time) => new Date(time).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const buckets = [];
    const first = Math.min(today, ...paid.map(order => dayStart(order.createdAt)));
    const span = days || Math.round((today - first) / DAY) + 1;
    if (span > 120) {
        const start = new Date(first);
        for (let month = new Date(start.getFullYear(), start.getMonth(), 1); month <= today; month = new Date(month.getFullYear(), month.getMonth() + 1, 1)) {
            const label = month.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
            buckets.push({ start: month.getTime(), label, full: month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) });
        }
    } else {
        const step = span > 31 ? 7 : 1;
        const day = new Date(today);
        for (let back = Math.ceil(span / step) - 1; back >= 0; back--) {
            const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() - back * step - (step - 1)).getTime();
            buckets.push({ start, label: short(start), full: step === 1 ? new Date(start).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) : `Semana de ${short(start)}` });
        }
    }
    buckets.forEach((bucket, i) => {
        const orders = paid.filter(order => order.createdAt >= bucket.start && (i === buckets.length - 1 || order.createdAt < buckets[i + 1].start));
        bucket.count = orders.length;
        bucket.revenue = sum(orders, order => order.total);
    });
    return { buckets, unit: span > 120 ? 'mês' : span > 31 ? 'semana' : 'dia' };
};

// Topo do eixo em número redondo: 1, 2, 4, 5 ou 10 vezes uma potência de dez
const roundTop = (value) => {
    const base = 10 ** Math.floor(Math.log10(Math.max(value, 10)));
    return [1, 2, 4, 5, 10].map(step => step * base).find(step => step >= value);
};
const axis = (value) => `R$ ${value.toLocaleString('pt-BR')}`;

const chartHTML = ({ buckets, unit }) => {
    const top = roundTop(Math.max(...buckets.map(bucket => bucket.revenue)));
    const middle = buckets[Math.floor((buckets.length - 1) / 2)];
    const dates = buckets.length > 2 ? [buckets[0], middle, buckets.at(-1)] : buckets;
    return `
        <section class="summary-block summary-wide">
            <header><h2>Vendas por ${unit}</h2></header>
            <div class="sales-chart">
                <div class="sales-axis" aria-hidden="true"><span>${axis(top)}</span><span>${axis(top / 2)}</span><span>0</span></div>
                <div class="sales-plot">${buckets.map((bucket, i) => `
                    <button type="button" class="sales-bar" data-bar="${i}" aria-label="${bucket.full}: ${money(bucket.revenue)}, ${plural(bucket.count, 'pedido', 'pedidos')}">
                        ${bucket.revenue ? `<span style="--size: ${(bucket.revenue / top * 100).toFixed(1)}%"></span>` : ''}
                    </button>`).join('')}
                </div>
                <div class="sales-dates" aria-hidden="true">${dates.map(({ label }) => `<span>${label}</span>`).join('')}</div>
            </div>
            <details class="summary-table">
                <summary>Ver em tabela</summary>
                <table>
                    <thead><tr><th scope="col">Período</th><th scope="col">Pedidos</th><th scope="col">Vendas</th></tr></thead>
                    <tbody>${buckets.filter(bucket => bucket.count).reverse().map(bucket =>
                        `<tr><th scope="row">${bucket.full}</th><td>${bucket.count}</td><td>${money(bucket.revenue)}</td></tr>`).join('')
                        || '<tr><td colspan="3">Nenhuma venda neste período.</td></tr>'}</tbody>
                </table>
            </details>
        </section>`;
};

const compare = (now, before, days) => {
    if (!days || !before) return '';
    const change = Math.round((now / before - 1) * 100);
    return `<p class="summary-soft">${change === 0 ? 'Igual aos' : `${change > 0 ? '+' : '−'}${Math.abs(change)}% em relação aos`} ${days} dias anteriores</p>`;
};

export const renderSummary = (container, orders, days) => {
    const start = days ? dayStart(Date.now()) - (days - 1) * DAY : 0;
    const allPaid = orders.filter(order => order.payment === 'pago');
    const paid = allPaid.filter(order => order.createdAt >= start);
    const before = allPaid.filter(order => order.createdAt < start && order.createdAt >= start - days * DAY);
    const waiting = orders.filter(order => order.payment === 'aguardando' && order.createdAt >= start);
    const revenue = sum(paid, order => order.total);
    const { products, sizes, customers, cities } = rankings(paid);
    const chart = salesOverTime(paid, days);

    const byOrders = (item) => plural(item.amount, 'pedido', 'pedidos');
    const inMoney = (item) => money(item.revenue);
    container.innerHTML = `
        <dl class="summary-figures">
            <div><dt>Vendas, com frete</dt><dd>${money(revenue)}</dd>${compare(revenue, sum(before, order => order.total), days)}</div>
            <div><dt>Pedidos pagos</dt><dd>${paid.length}</dd></div>
            <div><dt>Peças vendidas</dt><dd>${sum(paid, piecesOf)}</dd></div>
            <div><dt>Valor médio por pedido</dt><dd>${money(paid.length ? revenue / paid.length : 0)}</dd></div>
            <div><dt>Esperando pagamento</dt><dd>${waiting.length}</dd></div>
        </dl>
        ${chartHTML(chart)}
        ${rankHTML('Peças que mais saem', 'por unidades', products, item => item.amount, inMoney, item => item.amount)}
        ${rankHTML('Clientes que mais compram', 'por valor', customers, inMoney, byOrders, item => item.revenue)}
        ${rankHTML('Cidades que mais pedem', 'por pedidos pagos', cities, item => item.amount, inMoney, item => item.amount)}
        ${rankHTML('Tamanhos que mais saem', 'por unidades', sizes, item => item.amount, inMoney, item => item.amount)}
        <p class="summary-soft summary-wide">Valores antes das taxas do Mercado Pago. Pedidos devolvidos não entram na conta.</p>`;

    const plot = container.querySelector('.sales-plot');
    const box = container.querySelector('.sales-chart');
    const hide = () => box.querySelector('.sales-tip')?.remove();
    const show = (event) => {
        const bar = event.target.closest('[data-bar]');
        hide();
        if (!bar) return;
        const { full, count, revenue: value } = chart.buckets[bar.dataset.bar];
        const tip = document.createElement('div');
        tip.className = 'sales-tip';
        tip.innerHTML = `<strong>${money(value)}</strong>${full}, ${plural(count, 'pedido', 'pedidos')}`;
        box.append(tip);
        const center = bar.getBoundingClientRect().left - box.getBoundingClientRect().left + bar.offsetWidth / 2;
        tip.style.left = `${Math.max(0, Math.min(box.offsetWidth - tip.offsetWidth, center - tip.offsetWidth / 2))}px`;
    };
    plot.addEventListener('pointerover', show);
    plot.addEventListener('focusin', show);
    plot.addEventListener('pointerleave', hide);
    plot.addEventListener('focusout', hide);
};

// =========================================
// DREVIK — PAINEL: HOJE
// O que entrou, o que precisa de ação, como vai o mês e onde os clientes param.
// =========================================
import { $, DAY, dayStart, isPaid, money, plural, safe, sum } from './painel-base.js?v=23';
import { stockAlerts } from './painel-estoque.js?v=23';

let ctx;
const today = () => dayStart(Date.now());
const monthStart = (back = 0) => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth() - back, 1).getTime(); };

// =========================================
// O QUE PRECISA DE VOCÊ
// =========================================
const tasks = () => {
    const orders = ctx.getOrders();
    const { reviews, shop, products, email, returnable } = ctx.getStore();
    const shipping = ctx.getShipping();
    const list = [];
    const add = (text, detail, button, action, urgent = false) => list.push({ text, detail, button, action, urgent });
    const toSend = orders.filter(order => isPaid(order) && order.stage === 'preparando');
    const late = toSend.filter(order => order.createdAt < Date.now() - 3 * DAY);
    if (toSend.length) {
        add(plural(toSend.length, 'pedido para enviar', 'pedidos para enviar'), late.length ? `${plural(late.length, 'está pago', 'estão pagos')} há mais de 3 dias` : `${money(sum(toSend, order => order.total))} já pagos`, 'Ver pedidos', 'tab:enviar', late.length > 0);
    }
    const alerts = stockAlerts();
    const over = alerts.filter(({ left }) => left < 0);
    const out = alerts.filter(({ left }) => left === 0);
    const low = alerts.filter(({ left }) => left > 0);
    const names = (items) => items.slice(0, 3).map(({ product, size }) => `${product.name} ${size}`).join(', ') + (items.length > 3 ? ` e mais ${items.length - 3}` : '');
    if (over.length) add('Vendido além do estoque', names(over), 'Resolver', 'view:stock', true);
    if (out.length) add(plural(out.length, 'tamanho esgotado', 'tamanhos esgotados'), names(out), 'Repor', 'view:stock');
    if (low.length) add(plural(low.length, 'tamanho no fim', 'tamanhos no fim'), names(low), 'Ver estoque', 'view:stock');
    const fresh = reviews.filter(({ status }) => status === 'nova').length;
    if (fresh) add(plural(fresh, 'avaliação para aprovar', 'avaliações para aprovar'), 'Só aparece na loja depois de aprovada', 'Ler', 'view:reviews');
    if (returnable.length) add(plural(returnable.length, 'devolução para conferir', 'devoluções para conferir'), 'As peças ainda não voltaram ao estoque', 'Ver devolvidos', 'tab:devolvidos');

    // O que falta configurar vai por último: é uma vez só
    if (!products.some(({ stock }) => Object.keys(stock).length)) add('Conte o estoque', 'Sem a contagem, a loja vende sem saber quanto sobrou', 'Contar', 'view:stock');
    if (!shop.ownerEmail && email) add('Diga onde quer receber os avisos', 'Venda nova, estoque no fim e o resumo da semana, por e-mail', 'Preencher', 'view:shop');
    if (!shop.document) add('Falta o CNPJ ou CPF no site', 'A lei pede esse dado visível em toda loja online', 'Preencher', 'view:shop');
    if (shipping.active && !shipping.ready) add('Falta o remetente', 'Com ele, a loja calcula o frete real e o prazo', 'Preencher', 'view:shipping');
    const withoutCost = products.filter(({ cost, active }) => active && !cost).length;
    if (withoutCost) add('Informe quanto cada peça custa', `${plural(withoutCost, 'peça está', 'peças estão')} sem custo, e o lucro sai errado`, 'Preencher', 'view:products');
    return list;
};

// =========================================
// LUCRO: total recebido menos peças, taxa e etiqueta
// =========================================
export const profitOf = (orders, { products, shop, labelCosts }) => {
    const cost = new Map(products.map(product => [product.id, product.cost || 0]));
    const received = sum(orders, order => order.total);
    const pieces = sum(orders, order => sum(order.items, item => (cost.get(item.id) || 0) * item.quantity));
    const fees = received * (shop.feePercent || 0) / 100;
    // Sem etiqueta comprada, o frete cobrado é a melhor estimativa do que vai custar
    const labels = sum(orders, order => labelCosts[order.code] ?? order.delivery?.cost ?? order.shipping ?? 0);
    return { received, pieces, fees, labels, profit: received - pieces - fees - labels, incomplete: orders.some(order => order.items.some(item => !cost.get(item.id))) };
};

// =========================================
// MÊS: vendas somadas dia a dia, contra o mês anterior
// =========================================
const daily = (orders, start) => {
    const first = new Date(start);
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const values = Array(days).fill(0);
    orders.forEach(order => {
        const time = new Date(order.createdAt);
        if (time.getFullYear() === first.getFullYear() && time.getMonth() === first.getMonth()) values[time.getDate() - 1] += order.total;
    });
    let total = 0;
    return values.map(value => (total += value));
};

const monthHTML = (paid, goal) => {
    const day = new Date().getDate();
    const now = daily(paid, monthStart()).slice(0, day);
    const before = daily(paid, monthStart(1));
    const days = Math.max(daily(paid, monthStart()).length, before.length);
    const top = Math.max(now.at(-1), before.at(-1), goal, 1) * 1.08;
    const W = 600;
    const H = 190;
    const x = (i) => i / (days - 1) * W;
    const y = (value) => H - value / top * H;
    const path = (values) => values.map((value, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`).join('');
    const pace = now.at(-1) / day * daily(paid, monthStart()).length;
    const name = (back) => new Date(monthStart(back)).toLocaleDateString('pt-BR', { month: 'long' });
    return `
        <section class="card month">
            <header><h2>${name(0).replace(/^./, c => c.toUpperCase())}</h2><p>${goal ? `${Math.round(now.at(-1) / goal * 100)}% da meta de ${money(goal)}` : '<button type="button" class="link" data-go="view:shop">Definir uma meta</button>'}</p></header>
            <p class="big">${money(now.at(-1))}</p>
            <p class="soft">${day >= 3 && now.at(-1) ? `Neste ritmo, o mês fecha em ${money(pace)}.` : 'O ritmo do mês aparece a partir do terceiro dia.'}</p>
            <div class="lines" data-lines data-now="${now.join()}" data-before="${before.join()}" data-days="${days}">
                <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Vendas somadas em ${name(0)}: ${money(now.at(-1))}. Em ${name(1)}: ${money(before.at(-1))}.">
                    <path class="line-base" d="M0 ${H}H${W}"/>
                    ${goal ? `<path class="line-goal" d="M0 ${y(goal)}H${W}"/>` : ''}
                    <path class="line-before" d="${path(before)}"/>
                    <path class="line-now" d="${path(now)}"/>
                </svg>
                <i class="line-dot" style="left:${x(day - 1) / W * 100}%;top:${y(now.at(-1)) / H * 100}%"></i>
            </div>
            <ul class="keys"><li class="key-now">${name(0)}</li><li class="key-before">${name(1)}, ${money(before.at(-1))}</li>${goal ? '<li class="key-goal">meta</li>' : ''}</ul>
        </section>`;
};

const setupLines = (box) => {
    if (!box) return;
    const [now, before] = [box.dataset.now, box.dataset.before].map(list => list.split(',').map(Number));
    const days = Number(box.dataset.days);
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.hidden = true;
    const rule = document.createElement('i');
    rule.className = 'line-rule';
    rule.hidden = true;
    box.append(rule, tip);
    box.addEventListener('pointermove', (event) => {
        const area = box.getBoundingClientRect();
        const i = Math.max(0, Math.min(days - 1, Math.round((event.clientX - area.left) / area.width * (days - 1))));
        tip.innerHTML = `<b>Até o dia ${i + 1}</b>${now[i] === undefined ? '' : `<br>Este mês ${money(now[i])}`}${before[i] === undefined ? '' : `<br>Mês passado ${money(before[i])}`}`;
        tip.hidden = false;
        rule.hidden = false;
        const left = i / (days - 1) * area.width;
        rule.style.left = `${left}px`;
        tip.style.left = `${Math.max(0, Math.min(area.width - tip.offsetWidth, left - tip.offsetWidth / 2))}px`;
    });
    box.addEventListener('pointerleave', () => { tip.hidden = true; rule.hidden = true; });
};

// =========================================
// CAMINHO DA COMPRA
// =========================================
const funnelHTML = (paid, traffic) => {
    const since = new Date(Date.now() - 29 * DAY).toLocaleDateString('sv-SE');
    const total = (event) => sum(traffic.filter(row => row.event === event && row.day >= since), row => row.count);
    const steps = [['Entraram na loja', total('visita')], ['Abriram uma peça', total('peca')], ['Puseram na sacola', total('sacola')], ['Foram para o pagamento', total('pagamento')],
        ['Pagaram', paid.filter(order => order.createdAt >= today() - 29 * DAY).length]];
    const visits = steps[0][1];
    if (visits < 5) return '<section class="card"><header><h2>Caminho da compra</h2></header><p class="soft">As visitas começam a ser contadas agora. Quando houver movimento, aqui aparece onde as pessoas desistem.</p></section>';
    const top = Math.max(...steps.map(([, count]) => count));
    // A maior queda entre uma etapa e a próxima é onde vale mexer
    const drops = steps.slice(1).map(([, count], i) => (steps[i][1] ? 1 - count / steps[i][1] : 0));
    const worst = drops.indexOf(Math.max(...drops));
    const TIPS = ['Poucas pessoas abrem as peças. Vale rever a ordem das peças e as fotos.', 'Muita gente olha e não põe na sacola. Vale rever fotos, preço, tecido e tamanhos esgotados.', 'A sacola fica parada. Um cupom ou o frete grátis podem ajudar.', 'Muita gente chega ao pagamento e não termina. O frete costuma ser o motivo.'];
    return `
        <section class="card">
            <header><h2>Caminho da compra</h2><p>últimos 30 dias</p></header>
            <ol class="funnel">${steps.map(([label, count], i) => `<li><span>${label}</span><b>${count.toLocaleString('pt-BR')}</b><i style="--size:${(count / top * 100).toFixed(1)}%"></i><small>${i ? `${visits ? (count / visits * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : 0}% das visitas` : 'uma por pessoa, a cada visita'}</small></li>`).join('')}</ol>
            <p class="advice">${TIPS[worst]}</p>
        </section>`;
};

const profitHTML = (paid, store) => {
    const month = paid.filter(order => order.createdAt >= monthStart());
    const { received, pieces, fees, labels, profit, incomplete } = profitOf(month, store);
    const row = (label, value) => `<div><dt>${label}</dt><dd>${value ? `− ${money(value)}` : money(0)}</dd></div>`;
    return `
        <section class="card">
            <header><h2>Lucro do mês</h2><p>${plural(month.length, 'pedido pago', 'pedidos pagos')}</p></header>
            <p class="big">${money(profit)}</p>
            <dl class="bill"><div><dt>Recebido, com frete</dt><dd>${money(received)}</dd></div>${row('Custo das peças', pieces)}${row('Taxa do pagamento', fees)}${row('Etiquetas de envio', labels)}</dl>
            ${incomplete && month.length ? '<p class="advice">Uma peça vendida está sem custo, então o lucro real é menor. <button type="button" class="link" data-go="view:products">Informar custo</button></p>' : ''}
        </section>`;
};

const lastHTML = (orders) => `
    <section class="card">
        <header><h2>Últimos pedidos</h2><button type="button" class="link" data-go="tab:todos">Ver todos</button></header>
        ${orders.length ? `<ul class="last">${orders.slice(0, 6).map(order => `<li><button type="button" data-order="${order.code}">
            <span>${safe(order.customer.name)}</span><b>${money(order.total)}</b>
            <small>${order.items.map(item => `${safe(item.name)} ${safe(item.size)}`).join(', ')}</small>
            <small class="${isPaid(order) ? 'good' : ''}">${{ pago: 'Pago', aguardando: 'Esperando pagamento', recusado: 'Não aprovado', devolvido: 'Devolvido' }[order.payment]}</small></button></li>`).join('')}</ul>` : '<p class="soft">O primeiro pedido aparece aqui.</p>'}
    </section>`;

export const renderToday = () => {
    const store = ctx.getStore();
    const orders = [...ctx.getOrders()].sort((a, b) => b.createdAt - a.createdAt);
    const paid = orders.filter(isPaid);
    const start = today();
    const now = paid.filter(order => order.createdAt >= start);
    const yesterday = paid.filter(order => order.createdAt >= start - DAY && order.createdAt < start);
    const revenue = sum(now, order => order.total);
    const past = sum(yesterday, order => order.total);
    const day = new Date().toLocaleDateString('sv-SE');
    const visits = sum(store.traffic.filter(row => row.day === day && row.event === 'visita'), row => row.count);
    const waiting = orders.filter(order => order.payment === 'aguardando' && order.createdAt >= start - 7 * DAY);
    const list = tasks();
    $('#panel-today-view').innerHTML = `
        <div class="brief">
            <p class="brief-line">${now.length ? `Hoje entraram <b>${money(revenue)}</b> em ${plural(now.length, 'pedido', 'pedidos')}.` : 'Nenhuma venda hoje, até agora.'}</p>
            <p class="soft">${[`Ontem foram ${money(past)}`, plural(visits, 'visita hoje', 'visitas hoje'), waiting.length ? `${money(sum(waiting, order => order.total))} esperando pagamento` : ''].filter(Boolean).join('. ')}.</p>
        </div>
        <section class="card todo">
            <header><h2>Precisa de você</h2><p>${list.length ? plural(list.length, 'assunto', 'assuntos') : ''}</p></header>
            ${list.length ? `<ul>${list.map(({ text, detail, button, action, urgent }) => `<li${urgent ? ' class="urgent"' : ''}><div><b>${text}</b><span>${safe(detail)}</span></div><button type="button" class="filter-btn" data-go="${action}">${button}</button></li>`).join('')}</ul>` : '<p class="soft">Tudo em dia. As automações cuidam do resto.</p>'}
        </section>
        ${monthHTML(paid, store.shop.monthGoal || 0)}
        ${profitHTML(paid, store)}
        ${funnelHTML(paid, store.traffic)}
        ${lastHTML(orders)}`;
    setupLines($('[data-lines]'));
};

export const setupToday = (shared) => {
    ctx = shared;
    $('#panel-today-view').addEventListener('click', (event) => {
        const order = event.target.closest('[data-order]');
        if (order) ctx.showOrders({ text: order.dataset.order });
        const go = event.target.closest('[data-go]')?.dataset.go;
        if (!go) return;
        const [kind, key] = go.split(':');
        if (kind === 'tab') ctx.showTab(key);
        else ctx.showView(key);
    });
};

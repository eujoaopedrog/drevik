// =========================================
// DREVIK — PAINEL: CUPONS, AVALIAÇÕES, CLIENTES, AUTOMAÇÕES E DADOS DA LOJA
// =========================================
import { $, DAY, cityOf, decimal, downloadSheet, fromInputTime, isPaid, money, plural, readNumber, safe, shortDate, sum, toInputTime } from './painel-base.js?v=23';

let ctx;
const customerSearch = { text: '', group: 'todos' };

// =========================================
// CUPONS
// =========================================
const amountText = ({ kind, amount }) => (kind === 'percent' ? `${amount}% de desconto` : kind === 'value' ? `${money(amount)} de desconto` : 'Frete grátis');
const couponState = ({ active, from, until, max, paid }) => {
    if (!active) return ['Pausado', 'off'];
    if (until && until <= Date.now()) return ['Venceu', 'off'];
    if (max && paid >= max) return ['Todo usado', 'off'];
    if (from && from > Date.now()) return [`Começa em ${shortDate(from)}`, 'wait'];
    return ['Valendo', 'on'];
};
const renderCoupons = () => {
    const { coupons } = ctx.getStore();
    $('#panel-coupons-view').innerHTML = `
        <div class="view-bar"><p class="soft">O cliente digita o código na hora de pagar.</p><button type="button" class="btn btn-primary" data-new-coupon>Novo cupom</button></div>
        ${coupons.length ? `<ul class="coupons">${coupons.map(coupon => {
            const [state, tone] = couponState(coupon);
            const rules = [coupon.min ? `a partir de ${money(coupon.min)}` : '', coupon.max ? `${plural(coupon.max, 'uso', 'usos')} no total` : '', coupon.once ? 'um por pessoa' : '', coupon.until ? `até ${shortDate(coupon.until)}` : ''].filter(Boolean).join(', ');
            return `<li data-coupon="${safe(coupon.code)}"><h2>${safe(coupon.code)}</h2><p>${amountText(coupon)}</p><p class="soft">${rules || 'sem limites'}${coupon.note ? `<br>${safe(coupon.note)}` : ''}</p>
                <p><span class="state state-${tone}">${state}</span></p><p>${coupon.paid ? `${plural(coupon.paid, 'venda', 'vendas')}, ${money(coupon.revenue)}` : 'Nenhuma venda ainda'}</p>
                <div class="piece-actions"><button type="button" class="filter-btn" data-coupon-link>Copiar link</button><button type="button" class="filter-btn" data-coupon-edit>Editar</button><button type="button" class="filter-btn" data-coupon-toggle>${coupon.active ? 'Pausar' : 'Ligar'}</button><button type="button" class="filter-btn" data-coupon-drop>Excluir</button></div></li>`;
        }).join('')}</ul>` : '<p class="empty">Nenhum cupom criado. Um bom começo: 10% na primeira compra, um por pessoa.</p>'}`;
};
const openCoupon = (coupon = { kind: 'percent', amount: 10, once: true, active: true }) => {
    const sheet = $('#sheet');
    sheet.innerHTML = `<form id="coupon-form" novalidate>
        <header><h2 id="sheet-title">${coupon.code ? safe(coupon.code) : 'Novo cupom'}</h2><button type="button" class="filter-btn" data-close>Fechar</button></header>
        <div class="sheet-body"><div class="fields">
            <label>Código<input name="code" maxlength="24" autocapitalize="characters" autocomplete="off" value="${safe(coupon.code || '')}" ${coupon.code ? 'readonly' : ''} placeholder="FASE10"></label>
            <label>Tipo<select name="kind"><option value="percent">Porcentagem</option><option value="value" ${coupon.kind === 'value' ? 'selected' : ''}>Valor em reais</option><option value="frete" ${coupon.kind === 'frete' ? 'selected' : ''}>Frete grátis</option></select></label>
            <label data-amount>Desconto<input name="amount" inputmode="decimal" value="${coupon.amount || ''}"></label>
            <label>Valor mínimo em peças<input name="min" inputmode="decimal" value="${coupon.min || ''}" placeholder="sem mínimo"></label>
            <label>Limite de usos<input name="max" inputmode="numeric" value="${coupon.max || ''}" placeholder="sem limite"></label>
            <label>Começa<input type="datetime-local" name="from" value="${toInputTime(coupon.from)}"></label>
            <label>Acaba<input type="datetime-local" name="until" value="${toInputTime(coupon.until)}"></label>
            <label>Anotação<input name="note" maxlength="80" value="${safe(coupon.note || '')}" placeholder="Para quem é"></label>
        </div><label class="check"><input type="checkbox" name="once" ${coupon.once ? 'checked' : ''}> <span>Uma vez por pessoa, pelo CPF</span></label></div>
        <footer><p id="coupon-error" role="alert"></p><button type="submit" class="btn btn-primary">Salvar cupom</button></footer></form>`;
    sheet.querySelector('form').dataset.active = coupon.active ? '1' : '';
    const kind = sheet.querySelector('[name="kind"]');
    const toggle = () => { sheet.querySelector('[data-amount]').hidden = kind.value === 'frete'; };
    kind.addEventListener('change', toggle);
    toggle();
    sheet.showModal();
};

// =========================================
// AVALIAÇÕES
// =========================================
const FITS = { pequeno: 'Ficou pequena', certo: 'Vestiu certo', grande: 'Ficou grande' };
const renderReviews = () => {
    const { reviews, products } = ctx.getStore();
    const names = new Map(products.map(({ id, name }) => [id, name]));
    const good = reviews.filter(({ status }) => status !== 'escondida');
    $('#panel-reviews-view').innerHTML = reviews.length ? `
        <p class="soft">Nota média ${good.length ? (sum(good, ({ rating }) => rating) / good.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '0'}, em ${plural(good.length, 'avaliação', 'avaliações')}. Esconda só ofensa ou dado pessoal: crítica respondida também vende.</p>
        <ul class="reviews">${reviews.map(({ id, rating, fit, body, name, size, photo, reply, status, at, product, code }) => `
            <li data-review="${safe(id)}" data-status="${status}">
                ${photo ? `<img src="foto/avaliacao/${safe(photo)}.webp" alt="Foto enviada por ${safe(name)}" loading="lazy">` : ''}
                <div><header><h2>${rating} de 5</h2><p>${safe(names.get(product) || product)}, ${safe(size)}</p><p class="state state-${{ nova: 'wait', publicada: 'on', escondida: 'off' }[status]}">${{ nova: 'Esperando você', publicada: 'Na loja', escondida: 'Escondida' }[status]}</p></header>
                <p>${safe(body) || 'Sem comentário.'}</p><p class="soft">${safe(name)}, ${shortDate(at)}. ${FITS[fit] || ''}. Pedido <button type="button" class="link" data-order="${safe(code)}">${safe(code)}</button></p>
                <label>Sua resposta<textarea rows="2" maxlength="400">${safe(reply || '')}</textarea></label>
                <div class="piece-actions">${status === 'publicada' ? '<button type="button" class="filter-btn" data-review-set="publicada">Salvar resposta</button><button type="button" class="filter-btn" data-review-set="escondida">Esconder</button>' : '<button type="button" class="btn btn-primary" data-review-set="publicada">Publicar</button>'}${status === 'nova' ? '<button type="button" class="filter-btn" data-review-set="escondida">Esconder</button>' : ''}<button type="button" class="filter-btn" data-review-drop>Excluir</button></div></div>
            </li>`).join('')}</ul>` : '<p class="empty">Nenhuma avaliação ainda. Quem recebe o pedido ganha um e-mail pedindo a opinião, e ela chega aqui.</p>';
};

// =========================================
// CLIENTES
// =========================================
const people = () => {
    const groups = new Map();
    ctx.getOrders().filter(isPaid).forEach(order => {
        const key = order.customer.phone;
        const person = groups.get(key) || { phone: key, orders: [] };
        person.orders.push(order);
        groups.set(key, person);
    });
    const { notes } = ctx.getStore();
    return [...groups.values()].map(({ phone, orders }) => {
        orders.sort((a, b) => b.createdAt - a.createdAt);
        const sizes = new Map();
        orders.flatMap(order => order.items).forEach(({ size, quantity }) => sizes.set(size, (sizes.get(size) || 0) + quantity));
        const { name, email } = orders[0].customer;
        return { phone, name, email, city: cityOf(orders[0].customer), count: orders.length, total: sum(orders, order => order.total), last: orders[0].createdAt, first: orders.at(-1).createdAt, size: [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || '', note: notes[phone] || '' };
    }).sort((a, b) => b.total - a.total);
};
const GROUPS = {
    todos: ['Todos', () => true], voltaram: ['Compraram de novo', ({ count }) => count > 1], novos: ['Novos no mês', ({ first }) => first > Date.now() - 30 * DAY],
    sumidos: ['Sumidos há 60 dias', ({ last }) => last < Date.now() - 60 * DAY], anotados: ['Com anotação', ({ note }) => note]
};
const plain = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const visiblePeople = () => {
    const words = plain(customerSearch.text).split(/\s+/).filter(Boolean);
    return people().filter(GROUPS[customerSearch.group][1]).filter(person => words.every(word => plain(Object.values(person).join(' ')).includes(word)));
};
const listPeople = () => {
    const all = people();
    const list = visiblePeople();
    $('#people-groups').innerHTML = Object.entries(GROUPS).map(([key, [label, test]]) => `<button type="button" class="filter-btn${key === customerSearch.group ? ' active' : ''}" aria-pressed="${key === customerSearch.group}" data-group="${key}">${label} (${all.filter(test).length})</button>`).join('');
    $('#people').innerHTML = list.length ? list.slice(0, 200).map(({ phone, name, email, city, count, total, last, size, note }) => `<li data-phone="${safe(phone)}">
        <div><h2>${safe(name)}</h2><p class="soft">${safe(city)}${email ? `<br>${safe(email)}` : ''}</p></div>
        <dl><div><dt>Gastou</dt><dd>${money(total)}</dd></div><div><dt>Pedidos</dt><dd>${count}</dd></div><div><dt>Última compra</dt><dd>${shortDate(last)}</dd></div><div><dt>Veste</dt><dd>${safe(size)}</dd></div></dl>
        <form><label>Anotação<input name="note" maxlength="300" value="${safe(note)}" placeholder="Só você vê"></label><button type="submit" class="filter-btn">Salvar</button></form>
        <div class="piece-actions"><button type="button" class="filter-btn" data-person>Ver pedidos</button><a class="filter-btn" href="https://wa.me/55${safe(phone)}" target="_blank" rel="noopener">WhatsApp</a></div></li>`).join('') : '<li class="empty">Ninguém neste grupo.</li>';
};
const renderCustomers = () => {
    $('#panel-customers-view').innerHTML = `<div class="view-bar"><label>Buscar<input type="search" id="people-text" autocomplete="off" placeholder="Nome, telefone, cidade ou anotação" value="${safe(customerSearch.text)}"></label><button type="button" class="btn" data-people-sheet>Baixar planilha</button></div>
        <div class="panel-tabs" id="people-groups"></div><ul class="people" id="people"></ul>`;
    listPeople();
};

// =========================================
// AUTOMAÇÕES
// =========================================
const RULES = [
    ['Para o cliente', [
        ['pago', 'Pagamento confirmado', 'Manda o resumo do pedido assim que o pagamento entra.'],
        ['enviado', 'Pedido a caminho', 'Manda o código de rastreio quando você marca como enviado.'],
        ['lembrete', 'Pedido sem pagar', 'Lembra uma vez, com o link para terminar a compra.', 'horas depois'],
        ['avaliacao', 'Pedir avaliação', 'Pergunta como a peça vestiu depois da entrega.', 'dias depois'],
        ['volta', 'Voltou ao estoque', 'Avisa quem deixou o e-mail em um tamanho esgotado.']
    ]],
    ['Para você', [
        ['dono_pedido', 'Venda nova', 'Um e-mail a cada pedido pago.'],
        ['dono_estoque', 'Estoque no fim', 'Um aviso quando um tamanho chega no limite.'],
        ['dono_semana', 'Resumo da semana', 'Toda segunda, com as vendas e o que falta enviar.']
    ]],
    ['Na loja', [
        ['cancelar', 'Cancelar cobrança de peça esgotada', 'Quem não pagou perde o link quando a última peça sai.'],
        ['publicar', 'Publicar avaliações sozinho', 'Sem passar por você. Desligado, cada uma espera sua leitura.']
    ]]
];
const renderRules = () => {
    const { rules, mails, email, shop } = ctx.getStore();
    $('#panel-rules-view').innerHTML = `
        <div class="view-bar"><p class="soft">${email ? 'Rodam sozinhas, conforme a loja recebe visitas e pagamentos.' : 'Falta a chave de e-mail na Cloudflare. Sem ela, nenhum aviso sai.'}</p><button type="button" class="btn" data-run>Rodar agora</button></div>
        ${RULES.map(([title, list]) => `<section class="card"><header><h2>${title}</h2>${title === 'Para você' ? `<p>${shop.ownerEmail ? safe(shop.ownerEmail) : '<button type="button" class="link" data-go-shop>Falta dizer o seu e-mail</button>'}</p>` : ''}</header><ul class="rules">${list.map(([id, name, detail, unit]) => `
            <li data-rule="${id}"><label class="toggle"><input type="checkbox" role="switch" ${rules[id].on ? 'checked' : ''}><i></i><span><b>${name}</b><small>${detail}</small></span></label>
                ${unit ? `<label class="rule-value"><input type="number" min="0" value="${rules[id].value}" aria-label="${name}, ${unit}"> ${unit}</label>` : '<span></span>'}
                <small>${mails[id] ? `${plural(mails[id].count, 'envio', 'envios')} em 30 dias` : ''}</small></li>`).join('')}</ul></section>`).join('')}
        <section class="card"><header><h2>Sempre ligado</h2></header><p class="soft">O estoque baixa quando o pagamento entra. Promoções e lançamentos começam e acabam na data marcada. A peça esgota sozinha na loja, e o rastreio da etiqueta muda a etapa do pedido.</p></section>`;
};

// =========================================
// DADOS DA LOJA
// =========================================
const renderShop = () => {
    const { shop, zones } = ctx.getStore();
    const input = (name, label, note = '', extra = '') => `<label>${label}<input name="${name}" value="${safe(shop[name] ?? '')}" ${extra}>${note ? `<small>${note}</small>` : ''}</label>`;
    const price = (name, label, note = '') => `<label>${label}<input name="${name}" inputmode="decimal" value="${String(shop[name] ?? 0).replace('.', ',')}">${note ? `<small>${note}</small>` : ''}</label>`;
    $('#panel-shop-view').innerHTML = `<form id="shop-form" novalidate>
        <section class="card"><header><h2>Quem vende</h2></header><p class="soft">Aparece no rodapé da loja, assim que você preencher.</p><div class="fields">
            ${input('company', 'Razão social ou nome')}${input('document', 'CNPJ ou CPF', '', 'inputmode="numeric" maxlength="20"')}${input('address', 'Endereço ou cidade')}${input('instagram', 'Instagram')}</div></section>
        <section class="card"><header><h2>Aviso no topo da loja</h2></header><div class="fields">${input('notice', 'Texto', 'Vazio, o aviso não aparece.', 'maxlength="120" placeholder="Drop novo na sexta, às 19h"')}${input('noticeLink', 'Leva para', 'Opcional. Uma página da loja, como shop.html.')}</div></section>
        <section class="card"><header><h2>Venda</h2></header><div class="fields">
            ${price('freeShippingMin', 'Frete grátis a partir de', 'Para desligar, use um valor bem alto.')}${price('maxInstallments', 'Parcelas sem juros', 'Precisa estar liberado também na conta que recebe.')}
            ${price('pointsPerReal', 'Pontos por real')}${price('pointsBlock', 'Pontos para um desconto')}${price('blockValue', 'Valor desse desconto', 'Zero desliga o desconto.')}
            <label>Desconto máximo no pedido, em %<input name="maxShare" inputmode="numeric" value="${Math.round(shop.maxShare * 100)}"></label></div></section>
        <section class="card"><header><h2>Frete por região</h2></header><p class="soft">Vale enquanto o cálculo automático não estiver ligado, ou se ele falhar.</p><div class="fields">${zones.map(({ name }) => `<label>${safe(name.replace(/^./, c => c.toUpperCase()))}<input name="zone" data-zone="${safe(name)}" inputmode="decimal" value="${String(shop.zonePrices[name]).replace('.', ',')}"></label>`).join('')}</div></section>
        <section class="card"><header><h2>Gestão</h2></header><div class="fields">
            ${input('ownerEmail', 'E-mail que recebe os avisos', '', 'type="email" autocomplete="off"')}${price('monthGoal', 'Meta de vendas do mês')}${price('feePercent', 'Taxa do pagamento, em %', 'Entra na conta do lucro.')}${price('lowStock', 'Avisar estoque quando sobrar')}</div>
            <label class="check"><input type="checkbox" name="showLeft" ${shop.showLeft ? 'checked' : ''}> <span>Mostrar "últimas unidades" na loja, com o número real</span></label></section>
        <div class="save-bar" hidden><p>Mudanças não salvas</p><button type="button" class="btn" data-undo>Desfazer</button><button type="submit" class="btn btn-primary">Salvar loja</button></div></form>`;
};

export const renderStore = () => {
    renderCoupons();
    renderReviews();
    renderCustomers();
    renderRules();
    renderShop();
};

export const setupStore = (shared) => {
    ctx = shared;
    const act = async (body, done) => {
        try {
            const result = await ctx.manage(body);
            await ctx.load();
            ctx.say(typeof done === 'function' ? done(result) : done);
            return true;
        } catch (error) {
            ctx.say(error.message);
            return false;
        }
    };

    $('#panel-coupons-view').addEventListener('click', async ({ target }) => {
        if (target.closest('[data-new-coupon]')) openCoupon();
        const code = target.closest('[data-coupon]')?.dataset.coupon;
        const coupon = ctx.getStore().coupons.find(item => item.code === code);
        if (!coupon) return;
        if (target.closest('[data-coupon-edit]')) openCoupon(coupon);
        // Quem abre a loja por este link já chega com o cupom aplicado
        if (target.closest('[data-coupon-link]')) navigator.clipboard.writeText(`${window.location.origin}/shop.html?cupom=${code}`).then(() => ctx.say('Link copiado. Quem entrar por ele já chega com o cupom.'), () => ctx.say('Não deu para copiar.'));
        if (target.closest('[data-coupon-toggle]')) act({ action: 'coupon', coupon: { ...coupon, active: !coupon.active } }, coupon.active ? `${code} pausado.` : `${code} valendo.`);
        if (target.closest('[data-coupon-drop]') && await ctx.confirmAction({ title: `Excluir o cupom ${code}?`, text: 'Quem tentar usar vai ver que ele não existe. Os pedidos feitos com ele não mudam.', yes: 'Excluir', no: 'Manter' })) act({ action: 'removeCoupon', code }, `${code} excluído.`);
    });
    $('#sheet').addEventListener('submit', async (event) => {
        if (event.target.id !== 'coupon-form') return;
        event.preventDefault();
        const form = event.target;
        const data = Object.fromEntries(new FormData(form));
        const button = form.querySelector('[type="submit"]');
        button.disabled = true;
        try {
            await ctx.manage({ action: 'coupon', coupon: { code: data.code, kind: data.kind, amount: readNumber(data.amount), min: readNumber(data.min), max: readNumber(data.max), once: form.elements.once.checked, from: fromInputTime(data.from), until: fromInputTime(data.until), note: data.note, active: form.dataset.active === '1' } });
            $('#sheet').close();
            await ctx.load();
            ctx.say('Cupom salvo.');
        } catch (error) {
            $('#coupon-error').textContent = error.message;
            button.disabled = false;
        }
    });

    $('#panel-reviews-view').addEventListener('click', async ({ target }) => {
        if (target.closest('[data-order]')) ctx.showOrders({ text: target.closest('[data-order]').dataset.order });
        const item = target.closest('[data-review]');
        const set = target.closest('[data-review-set]')?.dataset.reviewSet;
        const id = item?.dataset.review;
        if (set) act({ action: 'review', id, status: set, reply: item.querySelector('textarea').value }, set === 'publicada' ? 'Avaliação na loja.' : 'Avaliação escondida.');
        if (target.closest('[data-review-drop]') && await ctx.confirmAction({ title: 'Excluir esta avaliação?', text: 'O texto e a foto são apagados. Não dá para desfazer.', yes: 'Excluir', no: 'Manter' })) act({ action: 'removeReview', id }, 'Avaliação excluída.');
    });

    const customers = $('#panel-customers-view');
    customers.addEventListener('input', ({ target }) => { if (target.id === 'people-text') { customerSearch.text = target.value; listPeople(); } });
    customers.addEventListener('click', ({ target }) => {
        const group = target.closest('[data-group]')?.dataset.group;
        if (group) { customerSearch.group = group; listPeople(); customers.querySelector(`[data-group="${group}"]`).focus(); }
        if (target.closest('[data-person]')) ctx.showOrders({ text: target.closest('[data-phone]').dataset.phone });
        if (target.closest('[data-people-sheet]')) downloadSheet('clientes', [['Nome', 'Telefone', 'E-mail', 'Cidade', 'Pedidos', 'Gastou', 'Última compra', 'Veste', 'Anotação'], ...visiblePeople().map(({ name, phone, email, city, count, total, last, size, note }) => [name, phone, email, city, count, decimal(total), shortDate(last), size, note])]);
    });
    customers.addEventListener('submit', (event) => {
        event.preventDefault();
        act({ action: 'note', phone: event.target.closest('[data-phone]').dataset.phone, note: event.target.elements.note.value }, 'Anotação salva.');
    });

    const rules = $('#panel-rules-view');
    rules.addEventListener('change', async ({ target }) => {
        const row = target.closest('[data-rule]');
        if (!row) return;
        const on = row.querySelector('[role="switch"]').checked;
        const value = row.querySelector('[type="number"]');
        const saved = await act({ action: 'rule', id: row.dataset.rule, on, ...(value ? { value: Number(value.value) } : {}) }, on ? 'Automação ligada.' : 'Automação desligada.');
        if (!saved) renderRules();
    });
    rules.addEventListener('click', ({ target }) => {
        if (target.closest('[data-go-shop]')) ctx.showView('shop');
        if (target.closest('[data-run]')) act({ action: 'run' }, ({ sent }) => (sent ? `${plural(sent, 'e-mail enviado', 'e-mails enviados')}.` : 'Tudo conferido. Nada para enviar agora.'));
    });

    const shop = $('#panel-shop-view');
    shop.addEventListener('input', () => { shop.querySelector('form').dataset.dirty = ''; shop.querySelector('.save-bar').hidden = false; });
    shop.addEventListener('click', ({ target }) => { if (target.closest('[data-undo]')) renderShop(); });
    shop.addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.target;
        const data = Object.fromEntries(new FormData(form));
        const numbers = Object.fromEntries(['freeShippingMin', 'maxInstallments', 'pointsPerReal', 'pointsBlock', 'blockValue', 'monthGoal', 'feePercent', 'lowStock'].map(name => [name, readNumber(data[name])]));
        const zonePrices = Object.fromEntries([...form.querySelectorAll('[data-zone]')].map(input => [input.dataset.zone, readNumber(input.value)]));
        form.removeAttribute('data-dirty');
        const saved = await act({ action: 'shop', shop: { ...data, ...numbers, maxShare: readNumber(data.maxShare) / 100, zonePrices, showLeft: form.elements.showLeft.checked } }, 'Dados da loja salvos.');
        if (!saved) form.dataset.dirty = '';
    });
};

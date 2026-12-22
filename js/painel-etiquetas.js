// =========================================
// DREVIK — PAINEL: ETIQUETAS E DADOS DE ENVIO
// =========================================
import { cityOf, money, plural, safe } from './painel-base.js';

const $ = (selector) => document.querySelector(selector);
const PRINT_AT_ONCE = 40;
// Sempre por namedItem: o campo "length" se confunde com a quantidade de campos do formulário
const SHIPPING_FIELDS = ['name', 'document', 'phone', 'email', 'cep', 'street', 'number', 'complement', 'district', 'city', 'uf', 'weight', 'height', 'width', 'length', 'prepDays'];

const isWaiting = (order) => order.payment === 'pago' && order.stage === 'preparando';
const isReady = (order) => isWaiting(order) && order.label?.status === 'pronta';
const PENDING = {
    carrinho: 'A compra não terminou. Confira o saldo no Melhor Envio e tente de novo.',
    paga: 'Etiqueta paga, mas ainda não gerada. Clique de novo para terminar, sem pagar outra vez.',
    cancelada: 'A etiqueta anterior foi cancelada.',
    vencida: 'A etiqueta anterior venceu sem ser usada.'
};

let services = {};

const who = (order) => `
    <div>
        <h3>${order.code}</h3>
        <p>${safe(order.customer.name)}, ${safe(cityOf(order.customer))}</p>
        <p>${order.items.map(item => `${item.quantity}x ${safe(item.name)} ${safe(item.size)}`).join(', ')}</p>
    </div>`;

const buyRow = (order) => {
    const chosen = services[order.delivery?.id] ? order.delivery.id : '';
    const started = order.label && ['carrinho', 'paga'].includes(order.label.status);
    const cost = chosen && order.delivery.cost ? `, ${money(order.delivery.cost)}` : '';
    return `
    <form class="label-row" data-buy="${order.code}">
        ${who(order)}
        <div>
            ${order.label ? `<p>${PENDING[order.label.status] || ''}</p>` : ''}
            ${started ? '' : `<div class="label-fields">
                <label>Forma de envio
                    <select name="service" required>
                        ${chosen ? '' : '<option value="">Escolha</option>'}
                        ${Object.entries(services).map(([id, { name }]) => `<option value="${id}" ${id === chosen ? 'selected' : ''}>${safe(name)}${id === chosen ? cost : ''}</option>`).join('')}
                    </select>
                </label>
                <label>Chave da nota fiscal, se tiver
                    <input name="invoice" inputmode="numeric" maxlength="54" autocomplete="off" placeholder="44 números">
                </label>
            </div>`}
        </div>
        <button type="submit" class="btn btn-primary">${started ? 'Terminar compra' : 'Comprar etiqueta'}</button>
    </form>`;
};

const readyRow = (order) => `
    <div class="label-row" data-code="${order.code}">
        ${who(order)}
        <p>${order.delivery ? safe(order.delivery.name) : ''}${order.label.cost ? `<br>Custou ${money(order.label.cost)}` : ''}${order.tracking ? `<br>Rastreio ${safe(order.tracking)}` : ''}</p>
        <div class="panel-actions">
            <button type="button" class="filter-btn" data-print="${order.code}">Imprimir</button>
            <button type="button" class="filter-btn" data-unlabel="${order.code}">Cancelar etiqueta</button>
        </div>
    </div>`;

const group = (title, list, row, action, empty) => `
    <section class="label-group">
        <header><h2>${title} (${list.length})</h2>${list.length > 1 ? action : ''}</header>
        ${list.length ? list.map(row).join('') : `<p>${empty}</p>`}
    </section>`;

export const renderLabels = (orders, shipping) => {
    services = shipping.services;
    const ready = orders.filter(isReady);
    const missing = orders.filter(order => isWaiting(order) && !isReady(order));
    $('#labels-warning').textContent = !shipping.active
        ? 'Falta cadastrar a chave do Melhor Envio na Cloudflare. Até lá, a loja cobra o frete fixo por região.'
        : !shipping.ready ? 'Falta preencher o remetente em Envio. Sem ele, não dá para calcular o frete nem comprar etiqueta.' : '';
    $('#labels').hidden = !shipping.active || !shipping.ready;
    $('#labels').innerHTML = group('Prontas para imprimir', ready, readyRow,
        `<button type="button" class="btn btn-primary" data-print-all>Imprimir ${ready.length > PRINT_AT_ONCE ? `as ${PRINT_AT_ONCE} primeiras` : 'todas'}</button>`,
        'As etiquetas compradas aparecem aqui.')
        + group('Falta comprar', missing, buyRow, '<button type="button" class="btn" data-buy-all>Comprar todas</button>', 'Nenhum pedido esperando etiqueta.');
};

export const renderShipping = ({ active, ready, settings, services: all }) => {
    const form = $('#shipping-form');
    SHIPPING_FIELDS.forEach(key => { form.elements.namedItem(key).value = settings[key]; });
    $('#shipping-services').innerHTML = Object.entries(all).map(([id, { name, invoice }]) =>
        `<label><input type="checkbox" name="services" value="${id}" ${settings.services.includes(id) ? 'checked' : ''}> ${safe(name)}${invoice ? ', só com nota fiscal' : ''}</label>`).join('');
    $('#shipping-status').textContent = !active ? 'Falta cadastrar a chave do Melhor Envio na Cloudflare.'
        : ready ? 'O frete é calculado na hora, com estes dados.' : 'Preencha os dados para a loja calcular o frete e comprar etiquetas.';
};

export const setupLabels = ({ request, load, confirmAction, say, getOrders }) => {
    const send = (body) => request({ method: 'POST', body: JSON.stringify(body) });
    const costOf = (order, service) => (service === order.delivery?.id ? order.delivery.cost || 0 : null);

    const buy = async (forms) => {
        const list = forms.map(form => ({
            order: getOrders().find(order => order.code === form.dataset.buy),
            service: form.elements.service?.value || '',
            invoice: form.elements.invoice?.value || ''
        }));
        const costs = list.map(({ order, service }) => costOf(order, service));
        const known = costs.every(cost => cost !== null);
        const total = costs.reduce((sum, cost) => sum + (cost || 0), 0);
        const count = plural(list.length, 'etiqueta', 'etiquetas');
        if (!await confirmAction({
            title: list.length === 1 ? `Comprar a etiqueta de ${list[0].order.code}?` : `Comprar ${count}?`,
            text: `${known ? `O custo previsto é ${money(total)}. ` : ''}O valor sai do saldo da sua carteira no Melhor Envio.`,
            yes: 'Comprar',
            no: 'Voltar'
        })) return;
        const problems = [];
        document.querySelectorAll('#labels button').forEach(button => { button.disabled = true; });
        for (const [i, { order, service, invoice }] of list.entries()) {
            say(`Comprando etiqueta ${i + 1} de ${list.length}...`);
            try {
                await send({ label: order.code, service, invoice });
            } catch (error) {
                problems.push(`${order.code}: ${error.message}`);
            }
        }
        await load();
        const done = list.length - problems.length;
        say([done ? `${plural(done, 'etiqueta comprada', 'etiquetas compradas')}.` : '', ...problems].filter(Boolean).join(' '));
    };

    const print = async (codes) => {
        // A aba abre no clique: depois da espera, o navegador bloquearia
        const page = window.open('about:blank');
        say('Preparando a impressão...');
        try {
            const { url } = await send({ print: codes });
            if (page) {
                page.opener = null;
                page.location.replace(url);
                say('As etiquetas abriram em outra aba. Se pedir login, entre na sua conta do Melhor Envio.');
            } else {
                say('O navegador bloqueou a aba. Libere pop-ups para este site e clique de novo.');
            }
        } catch (error) {
            page?.close();
            say(error.message);
        }
    };

    $('#labels').addEventListener('submit', (event) => {
        event.preventDefault();
        buy([event.target]);
    });
    $('#labels').addEventListener('click', async (event) => {
        const { target } = event;
        if (target.closest('[data-print]')) print([target.closest('[data-print]').dataset.print]);
        if (target.closest('[data-print-all]')) print(getOrders().filter(isReady).slice(0, PRINT_AT_ONCE).map(order => order.code));
        if (target.closest('[data-buy-all]')) {
            const forms = [...document.querySelectorAll('[data-buy]')];
            const invalid = forms.find(form => !form.checkValidity());
            if (invalid) invalid.reportValidity();
            else buy(forms);
        }
        const code = target.closest('[data-unlabel]')?.dataset.unlabel;
        if (!code || !await confirmAction({
            title: `Cancelar a etiqueta de ${code}?`,
            text: 'Só funciona antes de postar. O Melhor Envio devolve o valor para a sua carteira.',
            yes: 'Cancelar etiqueta',
            no: 'Voltar'
        })) return;
        try {
            await send({ unlabel: code });
            await load();
            say(`Etiqueta de ${code} cancelada.`);
        } catch (error) {
            say(error.message);
        }
    });

    $('#shipping-form').addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.target;
        const button = form.querySelector('[type="submit"]');
        const settings = Object.fromEntries(SHIPPING_FIELDS.map(key => [key, form.elements.namedItem(key).value]));
        settings.services = [...form.querySelectorAll('[name="services"]:checked')].map(input => input.value);
        button.disabled = true;
        try {
            await send({ settings });
            await load();
            say('Dados de envio salvos.');
        } catch (error) {
            say(error.message);
        } finally {
            button.disabled = false;
            window.scrollTo(0, 0);
        }
    });
};

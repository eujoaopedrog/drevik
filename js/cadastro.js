// =========================================
// DREVIK — COMPLETE SEU CADASTRO
// Uma pergunta por vez: celular, endereço e tamanho. Criar a conta já costura
// o primeiro lado da etiqueta, e cada resposta salva costura mais um.
// O CPF é opcional: a loja só precisa dele na compra, e lá ele é pedido.
// Também mostra o lembrete nas outras páginas da loja.
// Usa as funções de script.js (formatCep, checkField, saveUsualSizes, cadastroNote).
// =========================================
import { createTag } from './etiqueta.js?v=3';

const FITS = [...new Set(PRODUCTS.map(({ category }) => category))];
const LATER = 3 * 24 * 60 * 60 * 1000;

const hasName = (user) => (user.name || '').trim().length >= 3;
const nameField = (user) => `
    <label class="pay-field"><span>Nome completo</span>
        <input class="cep-input" name="name" autocomplete="name" maxlength="80" minlength="3" value="${escapeHTML(user.name || '')}" required></label>`;

// Na ordem em que a etiqueta é costurada. O opcional não entra no convite nem conta como falta.
export const ITEMS = [
    {
        id: 'contato', label: 'o celular', title: 'Seu celular', action: 'perfil',
        why: 'Vai junto com o pedido, caso a transportadora precise falar com você. Também serve para entrar na conta.',
        done: (user) => Boolean(user.phone) && hasName(user),
        fields: (user, editing) => `
            ${editing || !hasName(user) ? nameField(user) : ''}
            <div class="pay-field">
                <label for="cadastro-phone">Celular com DDD</label>
                <input class="cep-input" id="cadastro-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="(00) 00000-0000" value="${escapeHTML(formatPhone(user.phone || ''))}" aria-describedby="cadastro-phone-hint" required>
                <p class="form-hint" id="cadastro-phone-hint" data-hint="" role="status"></p>
            </div>`,
        values: (user, form) => ({ name: user.name, ...form, cpf: '' }),
        apply: (user, { name, phone }) => { user.name = name.trim(); user.phone = phone.replace(/\D/g, ''); }
    },
    {
        id: 'entrega', label: 'o endereço', title: 'Onde entregar', action: 'endereco',
        why: 'Na próxima compra, o endereço já vem preenchido.',
        done: (user) => Boolean(user.place?.street),
        fields: ({ cep, place = {} }) => {
            const input = (name, extra) => `<input class="cep-input" name="${name}" value="${escapeHTML(place?.[name] || '')}" ${extra}>`;
            return `
            <label class="pay-field"><span>CEP</span>
                <input class="cep-input" name="cep" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000" value="${escapeHTML(formatCep(cep || ''))}" required></label>
            <p class="form-hint" data-cep-hint role="status"></p>
            <label class="pay-field"><span>Rua</span>${input('street', 'autocomplete="address-line1" maxlength="80" required')}</label>
            <div class="pay-pair">
                <label class="pay-field"><span>Número</span>${input('number', 'autocomplete="off" maxlength="10" placeholder="Ou S/N" required')}</label>
                <label class="pay-field"><span>Complemento</span>${input('complement', 'autocomplete="address-line2" maxlength="40" placeholder="Opcional"')}</label>
            </div>
            <label class="pay-field"><span>Bairro</span>${input('district', 'autocomplete="address-level3" maxlength="50" required')}</label>
            <div class="pay-pair pay-city">
                <label class="pay-field"><span>Cidade</span>${input('city', 'autocomplete="address-level2" maxlength="50" required')}</label>
                <label class="pay-field"><span>Estado</span>${input('uf', 'autocomplete="address-level1" autocapitalize="characters" maxlength="2" placeholder="PR" required')}</label>
            </div>`;
        },
        values: (user, form) => form,
        apply: (user, { cep, ...place }) => { user.cep = cep.replace(/\D/g, ''); user.place = { ...place, uf: place.uf.toUpperCase() }; }
    },
    {
        id: 'tamanho', label: 'o tamanho', title: 'Seu tamanho', action: 'tamanhos',
        why: 'Ele fica marcado nas peças da loja.',
        done: (user) => FITS.some(fit => user.sizes?.[fit]),
        fields: (user) => FITS.map(fit => {
            const products = PRODUCTS.filter(({ category }) => category === fit);
            const sizes = [...new Set(products.flatMap(product => product.sizes))];
            return `
                <fieldset class="home-fit" data-fit="${fit}">
                    <legend>${fit[0].toUpperCase() + fit.slice(1)} <span>${products.map(({ name }) => name.replace(' Tee', '')).join(' e ')}</span></legend>
                    <div class="fit-options">${sizes.map(size => `<label><input type="radio" name="${fit}" value="${size}" ${user.sizes?.[fit] === size ? 'checked' : ''}><span>${size}</span></label>`).join('')}</div>
                    <p class="form-hint" role="status"></p>
                </fieldset>`;
        }).join(''),
        values: (user, form) => form,
        apply: (user, form) => { user.sizes = { ...form }; saveUsualSizes(user.sizes); }
    },
    {
        id: 'cpf', optional: true, label: 'o CPF', title: 'Seu CPF', action: 'perfil',
        why: 'Serve para entrar na conta sem lembrar o e-mail. Mostramos só os dois últimos números.',
        done: (user) => Boolean(user.cpfEnd),
        fields: (user) => `
            ${hasName(user) ? '' : nameField(user)}
            <div class="pay-field">
                <label for="cadastro-cpf">CPF</label>
                <input class="cep-input" id="cadastro-cpf" name="cpf" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="${user.cpfEnd ? `Cadastrado, termina em ${escapeHTML(user.cpfEnd)}` : '000.000.000-00'}" aria-describedby="cadastro-cpf-hint" required>
                <p class="form-hint" id="cadastro-cpf-hint" data-hint="" role="status"></p>
            </div>`,
        values: (user, form) => ({ name: user.name, phone: user.phone, ...form }),
        apply: (user, { name, cpf }) => { user.name = name.trim(); user.cpfEnd = cpf.replace(/\D/g, '').slice(-2); }
    }
];

export const missingOf = (user) => ITEMS.filter(item => !item.optional && !item.done(user));
export const sewnSides = (user) => [true, ...ITEMS.filter(item => !item.optional).map(item => item.done(user))];

const listText = (items) => {
    const names = items.map(({ label }) => label);
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : names[0];
};
export const missingText = (items) => `${items.length > 1 ? 'Faltam' : 'Falta'} ${listText(items)}.`;

// =========================================
// O POP-UP
// =========================================
let panel = null;
let tag = null;
let session = null;

const build = () => {
    document.body.insertAdjacentHTML('beforeend', `
        <dialog class="panel panel-cadastro" id="cadastro-panel" aria-labelledby="cadastro-title" data-lenis-prevent>
            <div class="guest-tag" aria-hidden="true">
                <div class="tag">
                    <span class="logo-mark"></span>
                    <span class="script tag-lead"></span>
                    <span class="display tag-name"></span>
                    <span class="tag-foot"><span>Phase One</span><span>We Don’t Fold</span></span>
                    <svg class="tag-seam" viewBox="0 0 600 400"></svg>
                </div>
            </div>
            <form class="cadastro-form order-form" id="cadastro-form"></form>
        </dialog>`);
    panel = $('#cadastro-panel');
    tag = createTag(panel.querySelector('.guest-tag'));
    const form = $('#cadastro-form');

    panel.addEventListener('click', ({ target }) => {
        if (target === panel || target.closest('[data-close]')) panel.close();
        else if (target.closest('[data-skip]')) next();
    });
    panel.addEventListener('close', () => {
        // Fechou sem terminar: o convite só volta daqui a alguns dias
        if (!session.editing && missingOf(session.user).length) cadastroNote.later(LATER);
        session.onClose?.();
    });
    form.addEventListener('submit', save);
    form.addEventListener('input', ({ target }) => {
        form.querySelector('.pay-error').textContent = '';
        if (target.name === 'cep') findPlace(target);
        if (target.type === 'radio') showMeasures();
    });
};

const showMeasures = () => $('#cadastro-form').querySelectorAll('[data-fit]').forEach(group => {
    const size = group.querySelector(':checked')?.value;
    const measure = SIZE_GUIDE[group.dataset.fit]?.sizes[size];
    group.querySelector('.form-hint').textContent = measure ? `${measure.largura} cm de largura, ${measure.altura} cm de altura, manga de ${measure.manga} cm.` : '';
});

let asked = 0;
const findPlace = async (field) => {
    const { elements } = field.form;
    const hint = field.form.querySelector('[data-cep-hint]');
    const id = ++asked;
    field.value = formatCep(field.value);
    hint.textContent = '';
    if (field.value.length !== 9) return;
    hint.textContent = 'Buscando endereço...';
    try {
        const data = await (await fetch(`https://viacep.com.br/ws/${field.value.replace(/\D/g, '')}/json/`)).json();
        if (id !== asked || !field.isConnected) return;
        hint.textContent = data.erro ? 'CEP não encontrado. Confira os números.' : '';
        if (data.erro) return;
        [elements.street.value, elements.district.value, elements.city.value, elements.uf.value] = [data.logradouro || '', data.bairro || '', data.localidade || '', data.uf || ''];
        (elements.street.value ? elements.number : elements.street).focus();
    } catch {
        if (id === asked) hint.textContent = 'Não foi possível buscar o endereço. Preencha os campos abaixo.';
    }
};

const sew = () => tag.sides(session.user.name || '', sewnSides(session.user));

const showStep = () => {
    const { user, steps, at, editing } = session;
    const item = steps[at];
    $('#cadastro-form').innerHTML = `
        <div class="cadastro-top">
            <p>${editing ? 'Seu cadastro' : `Complete seu cadastro, ${at + 1} de ${steps.length}`}</p>
            <button type="button" class="panel-close" data-close>${editing ? 'Fechar' : 'Depois'}</button>
        </div>
        <h2 class="display cadastro-title" id="cadastro-title" tabindex="-1">${item.title}</h2>
        <p>${item.why}</p>
        ${item.fields(user, editing)}
        <p class="pay-error" role="alert"></p>
        <button type="submit" class="btn btn-primary btn-block">${editing || at === steps.length - 1 ? 'Salvar' : 'Salvar e continuar'}</button>
        ${!editing && steps.length > 1 && at < steps.length - 1 ? '<button type="button" class="link-btn" data-skip>Pular esta parte</button>' : ''}`;
    const { phone } = $('#cadastro-form').elements;
    if (phone?.value) checkField(phone);
    if (item.id === 'tamanho') showMeasures();
    panel.scrollTop = 0;
    $('#cadastro-title').focus({ preventScroll: true });
};

const showEnd = () => {
    $('#cadastro-form').innerHTML = `
        <div class="cadastro-top"><p>Tudo certo</p><button type="button" class="panel-close" data-close>Fechar</button></div>
        <h2 class="display cadastro-title" id="cadastro-title" tabindex="-1">Cadastro completo</h2>
        <p>Os quatro lados estão costurados. Na próxima compra, a entrega já vem preenchida.</p>
        <a class="btn btn-primary btn-block" href="shop.html">Ver a coleção</a>`;
    $('#cadastro-title').focus({ preventScroll: true });
};

const next = () => {
    session.at += 1;
    if (session.at < session.steps.length) showStep();
    else if (!session.editing && !missingOf(session.user).length) showEnd();
    else panel.close();
};

const save = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const error = form.querySelector('.pay-error');
    if (!error) return;
    const button = form.querySelector('[type="submit"]');
    const { user, steps, at } = session;
    const item = steps[at];
    const values = item.values(user, Object.fromEntries(new FormData(form)));
    if (item.id === 'tamanho' && !FITS.some(fit => values[fit])) {
        error.textContent = 'Escolha pelo menos um tamanho.';
        return;
    }
    button.disabled = true;
    try {
        const response = await fetch('/api/conta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: item.action, ...values })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Não foi possível salvar. Tente de novo em alguns minutos.');
        item.apply(user, values);
        if (!missingOf(user).length) cadastroNote.clear();
        sew();
        session.onSaved?.(user);
        if (session.editing) showToast('Dados salvos.');
        next();
    } catch (problem) {
        error.textContent = problem instanceof TypeError ? 'Confira a internet e tente de novo.' : problem.message;
        button.disabled = false;
    }
};

// only: abre um item só, para editar. Sem ele, passa por tudo o que falta.
export const openCadastro = (user, { only, onSaved, onClose } = {}) => {
    const steps = only ? ITEMS.filter(({ id }) => id === only) : missingOf(user);
    if (!steps.length) return;
    if (!panel) build();
    if (panel.open) return;
    session = { user, steps, at: 0, editing: Boolean(only), onSaved, onClose };
    openPanel(panel);
    sew();
    showStep();
};

// =========================================
// LEMBRETE NAS OUTRAS PÁGINAS
// =========================================
export const remind = async () => {
    const { user } = await loadAccount();
    const missing = user ? missingOf(user) : [];
    if (!missing.length) {
        cadastroNote.clear();
        return;
    }
    if (document.querySelector('dialog[open]')) return;
    document.body.insertAdjacentHTML('beforeend', `
        <aside class="cadastro-card" id="cadastro-card" aria-labelledby="cadastro-card-title">
            <h2 class="display" id="cadastro-card-title">Complete seu cadastro</h2>
            <p>${missingText(missing)} Leva um minuto.</p>
            <div>
                <button type="button" class="btn" data-go>Completar</button>
                <button type="button" class="link-btn" data-later>Depois</button>
            </div>
        </aside>`);
    const card = $('#cadastro-card');
    card.querySelector('[data-later]').addEventListener('click', () => {
        cadastroNote.later(LATER);
        card.remove();
    });
    card.querySelector('[data-go]').addEventListener('click', () => {
        card.remove();
        openCadastro(user);
    });
};

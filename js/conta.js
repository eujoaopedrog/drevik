// =========================================
// DREVIK — MINHA CONTA
// Usa as funções de script.js (loadAccount, orderHTML, showToast).
// =========================================
import { createTag } from './etiqueta.js?v=2';

const guest = $('#account-guest');
const home = $('#account-home');
const notice = $('#account-notice');
const title = $('#account-title');

const page = $('#account-page');

const send = async (action, values = {}) => {
    const response = await fetch('/api/conta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...values })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'Não foi possível falar com a loja. Tente de novo em alguns minutos.'), { data });
    return data;
};
const problemText = (problem) => (problem instanceof TypeError ? 'Confira a internet e tente de novo.' : problem.message);

const formValues = (form) => Object.fromEntries(new FormData(form));

// Envia um formulário, mostra o erro nele e devolve o botão ao normal
const bindForm = (form, action, done, handled = () => false) => {
    const error = form.querySelector('.pay-error');
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = form.querySelector('[type="submit"]');
        error.textContent = '';
        button.disabled = true;
        const values = formValues(form);
        try {
            await send(action, values);
            await done(form);
        } catch (problem) {
            if (!handled(problem, values)) error.textContent = problemText(problem);
        } finally {
            button.disabled = false;
        }
    });
};

// =========================================
// ENTRAR, CRIAR CONTA E RECUPERAR SENHA
// =========================================
const TITLES = {
    entrar: 'Entrar',
    cadastrar: 'Criar conta',
    confirmar: 'Confirme seu e-mail',
    senha: 'Recuperar a senha',
    enviado: 'Veja seu e-mail'
};
let step = 'entrar';
let googleReady = false;
const tag = createTag($('#guest-tag'), $('#signup-form'));

const showStep = (name, { focus = true } = {}) => {
    step = name;
    guest.querySelectorAll('[data-when]').forEach(part => {
        part.hidden = !part.dataset.when.split(' ').includes(name) || (part.id === 'google-box' && !googleReady);
    });
    // Etapa 1 é o formulário, etapa 2 é confirmar o e-mail
    const current = name === 'confirmar' ? 1 : 0;
    guest.querySelectorAll('.guest-steps li').forEach((item, index) => {
        item.classList.toggle('is-done', index <= current);
        if (index === current) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
    });
    tag.show(name);
    // O sinal invisível impede a quebra de linha no meio de "e-mail"
    title.textContent = TITLES[name].replace('e-mail', 'e-\u2060mail');
    notice.textContent = '';
    if (!focus) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    title.focus({ preventScroll: true });
};
guest.addEventListener('click', (event) => {
    const next = event.target.closest('[data-show]');
    if (next) showStep(next.dataset.show);

    const reveal = event.target.closest('[data-reveal]');
    if (reveal) {
        const input = reveal.parentElement.querySelector('input');
        const visible = input.type === 'password';
        input.type = visible ? 'text' : 'password';
        reveal.textContent = visible ? 'Ocultar' : 'Mostrar';
        reveal.setAttribute('aria-pressed', String(visible));
    }
});

// ----- Criar conta: ajuda enquanto a pessoa digita
const signup = $('#signup-form');
const emailField = $('#signup-email');
const emailFix = $('#email-fix');
const passwordHint = $('#signup-password-hint');

// Um e-mail digitado errado nunca recebe o link de confirmação
const TYPOS = {
    'gmail.com': ['gmail.com.br', 'gmail.con', 'gmail.co', 'gmail.cm', 'gmial.com', 'gmai.com', 'gmal.com', 'gamil.com', 'gnail.com', 'gmaill.com', 'gmil.com'],
    'hotmail.com': ['hotmail.con', 'hotmail.co', 'hotmai.com', 'hotmal.com', 'hotmial.com', 'hormail.com', 'hotamil.com', 'hotmil.com'],
    'outlook.com': ['outlook.con', 'outlook.co', 'outlok.com', 'outloo.com', 'otlook.com'],
    'yahoo.com.br': ['yaho.com.br', 'yahoo.com.b', 'yahooo.com.br'],
    'icloud.com': ['icloud.con', 'iclod.com', 'icloud.co', 'iclould.com']
};
const suggestEmail = () => {
    const [user, domain = ''] = emailField.value.trim().split('@');
    const right = Object.keys(TYPOS).find(name => TYPOS[name].includes(domain.toLowerCase()));
    emailFix.hidden = !right;
    emailFix.textContent = '';
    if (!right) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'link-btn';
    button.textContent = `Você quis dizer ${user}@${right}?`;
    button.addEventListener('click', () => {
        emailField.value = `${user}@${right}`;
        suggestEmail();
        emailField.focus();
    });
    emailFix.append(button);
};
emailField.addEventListener('change', suggestEmail);

signup.addEventListener('input', ({ target }) => {
    if (target.name === 'password') {
        const enough = target.value.length >= 8;
        passwordHint.classList.toggle('is-ok', enough);
        passwordHint.textContent = enough ? '✓ Tamanho certo.' : 'Use 8 caracteres ou mais.';
    }
});

// ----- Confirmar o e-mail
const verifyStatus = $('#verify-status');
const verifyCheck = $('#verify-check');
const verifyResend = $('#verify-resend');
const verifyOpen = $('#verify-open');
const RESEND_WAIT = 60;
const MAILBOXES = [
    [/^(gmail|googlemail)\.com$/, 'Abrir o Gmail', 'https://mail.google.com/'],
    [/^(hotmail|outlook|live|msn)\.com(\.br)?$/, 'Abrir o Outlook', 'https://outlook.live.com/mail/'],
    [/^(yahoo|ymail)\.com(\.br)?$/, 'Abrir o Yahoo', 'https://mail.yahoo.com/'],
    [/^(icloud|me|mac)\.com$/, 'Abrir o iCloud', 'https://www.icloud.com/mail']
];

// Fica só na memória desta página, para entrar assim que o e-mail for confirmado
let pending = null;
let resendTimer = 0;
let checking = false;
let autoChecks = 0;
let lastCheck = 0;

const startResendWait = () => {
    clearInterval(resendTimer);
    const end = Date.now() + RESEND_WAIT * 1000;
    const tick = () => {
        const left = Math.ceil((end - Date.now()) / 1000);
        verifyResend.disabled = left > 0;
        verifyResend.textContent = left > 0 ? `Enviar de novo em ${left}s` : 'Enviar de novo';
        if (left <= 0) clearInterval(resendTimer);
    };
    tick();
    resendTimer = setInterval(tick, 1000);
};

const showVerify = (login, password, message = '') => {
    pending = { login, password };
    autoChecks = 0;
    lastCheck = Date.now();
    $('#verify-email').textContent = login;
    const mailbox = MAILBOXES.find(([domain]) => domain.test(login.split('@').pop().toLowerCase()));
    verifyOpen.hidden = !mailbox;
    if (mailbox) [, verifyOpen.textContent, verifyOpen.href] = mailbox;
    verifyCheck.classList.toggle('btn-primary', !mailbox);
    startResendWait();
    showStep('confirmar');
    verifyStatus.textContent = message;
};

const channel = 'BroadcastChannel' in window ? new BroadcastChannel('drevik-conta') : null;

// check: só confere, sem enviar outro e-mail. quiet: conferência automática, sem mostrar aviso.
const tryPending = async ({ check = true, quiet = false } = {}) => {
    if (!pending || checking) return;
    checking = true;
    lastCheck = Date.now();
    verifyCheck.disabled = true;
    if (!quiet) verifyStatus.textContent = check ? 'Conferindo…' : 'Enviando…';
    try {
        await send('entrar', { ...pending, check });
        pending = null;
        clearInterval(resendTimer);
        signup.reset();
        $('#login-form').reset();
        channel?.postMessage('entrou');
        await refresh();
        showToast('E-mail confirmado. Sua conta está pronta.');
    } catch (problem) {
        const { confirm, sent } = problem.data || {};
        if (!check && sent) startResendWait();
        if (quiet) return;
        if (!confirm) verifyStatus.textContent = problemText(problem);
        else if (check) verifyStatus.textContent = 'Ainda não recebemos a confirmação. Clique no link do e-mail e tente de novo.';
        else verifyStatus.textContent = sent ? 'Enviamos um novo link. Use o mais recente.' : 'Não foi possível enviar agora. Espere alguns minutos e tente de novo.';
    } finally {
        checking = false;
        verifyCheck.disabled = false;
    }
};
verifyCheck.addEventListener('click', () => tryPending());
verifyResend.addEventListener('click', () => tryPending({ check: false }));

// Quem confirma e volta para esta aba entra sozinho
document.addEventListener('visibilitychange', () => {
    if (document.hidden || step !== 'confirmar' || autoChecks >= 4 || Date.now() - lastCheck < 5000) return;
    autoChecks += 1;
    tryPending({ quiet: true });
});
// A aba aberta pelo link avisa a aba do cadastro, que entra e avisa de volta
channel?.addEventListener('message', ({ data }) => {
    if (data === 'confirmou') tryPending({ quiet: true });
    if (data === 'entrou') refresh();
});

bindForm($('#login-form'), 'entrar', async () => {
    $('#login-form').reset();
    await refresh();
}, (problem, { login, password }) => {
    if (!problem.data?.confirm) return false;
    showVerify(login.trim(), password, problem.data.sent ? 'Falta confirmar seu e-mail. Enviamos o link de novo agora.' : 'Falta confirmar seu e-mail. Use o último link que enviamos.');
    return true;
});
bindForm(signup, 'cadastrar', (form) => {
    const { email, password } = formValues(form);
    showVerify(email.trim(), password);
});
bindForm($('#reset-form'), 'senha', (form) => {
    form.reset();
    showStep('enviado');
});

const showGoogle = (clientId) => {
    if (!clientId || $('#google-script')) return;
    const script = document.createElement('script');
    script.id = 'google-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.addEventListener('load', () => {
        window.google.accounts.id.initialize({
            client_id: clientId,
            callback: async ({ credential }) => {
                try {
                    await send('google', { credential });
                    await refresh();
                } catch (problem) {
                    notice.textContent = problem.message;
                }
            }
        });
        window.google.accounts.id.renderButton($('#google-button'), {
            theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', locale: 'pt-BR', width: Math.min(400, Math.floor(guest.getBoundingClientRect().width))
        });
    });
    script.addEventListener('error', () => {
        googleReady = false;
        $('#google-box').hidden = true;
    });
    document.head.appendChild(script);
};

// =========================================
// CONTA ABERTA
// =========================================
const { pointsBlock, blockValue } = STORE.loyalty;
const shortDate = (time) => new Date(time).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ de /g, ' ').replace('.', '');
const productOf = (item) => findProduct(item.id) || PRODUCTS.find(({ name }) => name === item.name);
let user = null;

const renderPoints = () => {
    const { points, orders } = user;
    const missing = pointsBlock - (points % pointsBlock);
    $('#points-total').textContent = points.toLocaleString('pt-BR');
    $('#points-block').textContent = pointsBlock;
    $('#points-text').textContent = points >= pointsBlock
        ? `Valem até ${formatPrice(Math.floor(points / pointsBlock) * blockValue)} de desconto na próxima compra. Mais ${missing} e o desconto aumenta ${formatPrice(blockValue)}.`
        : `Faltam ${missing} pontos para ${formatPrice(blockValue)} de desconto.`;
    // O valor nunca se separa do "R$" na quebra de linha
    $('#points-text').textContent = $('#points-text').textContent.replace(/R\$\s/g, 'R$\u00a0');
    tag.member(user.name || '', (points % pointsBlock) / pointsBlock);
    $('#tag-since').textContent = `Desde ${new Date(user.since).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`;

    const log = orders.flatMap(({ code, createdAt, points: earned, pointsUsed }) => [
        ...(earned ? [[code, createdAt, `+${earned}`]] : []),
        ...(pointsUsed ? [[code, createdAt, `−${pointsUsed}`]] : [])
    ]);
    $('#points-log').hidden = !log.length;
    $('#points-list').innerHTML = log.map(([code, date, value]) => `<li><span>${shortDate(date)}, pedido ${escapeHTML(code)}</span><strong>${value}</strong></li>`).join('');
};

// ----- Pedidos: o que ainda está em andamento fica aberto, o resto recolhido
const isActive = ({ payment, stage, payUrl }) => payment === 'pago' ? stage !== 'entregue' : payment === 'aguardando' && Boolean(payUrl);

const myOrderHTML = (order) => {
    const pieces = order.items.map(productOf).filter(Boolean);
    const body = `
        <div class="my-order">
            <div class="my-order-photos">
                ${[...new Set(pieces)].map(product => `<a href="product.html?id=${product.id}"><img src="${smallPhoto(product.images[product.printSide].src)}" alt="${product.name}" loading="lazy"></a>`).join('')}
            </div>
            ${orderHTML({ ...order, points: 0 })}
            <div class="my-order-actions">
                ${order.payment === 'pago' ? `<button type="button" class="link-btn" data-again="${escapeHTML(order.code)}">Comprar de novo</button>` : ''}
                <a class="link-btn" href="${escapeHTML(whatsappUrl(`Olá, DREVIK! Preciso de ajuda com o pedido ${order.code}.`))}" target="_blank" rel="noopener">Ajuda com este pedido</a>
            </div>
        </div>`;
    if (isActive(order)) return body;
    const end = order.payment === 'pago' ? 'Entregue' : ORDER_PROBLEMS[order.payment];
    return `<details class="home-more my-order-old"><summary><span>${escapeHTML(order.code)}, ${shortDate(order.createdAt)}</span><span>${end}</span></summary>${body}</details>`;
};

const renderOrders = () => {
    $('#home-orders').hidden = !user.orders.length;
    $('#account-orders').innerHTML = [...user.orders].sort((a, b) => isActive(b) - isActive(a)).map(myOrderHTML).join('');
};

$('#account-orders').addEventListener('click', ({ target }) => {
    const again = target.closest('[data-again]');
    if (!again) return;
    const { items } = user.orders.find(({ code }) => code === again.dataset.again);
    const lines = items.map(item => ({ product: productOf(item), size: item.size, quantity: item.quantity }));
    const ready = lines.filter(line => line.product && isLineAvailable(line));
    ready.forEach(({ product, size, quantity }) => addToCart(product, product.colors[0].name, size, quantity));
    if (ready.length < lines.length) showToast(ready.length ? 'Uma das peças está esgotada nesse tamanho.' : 'Esgotado nesse tamanho no momento.');
    if (ready.length) openCart();
});

// ----- Fases: cada camiseta da coleção é uma etapa, e a comprada ganha cor
const renderPhases = () => {
    const owned = new Map();
    user.orders.filter(({ payment }) => payment === 'pago').forEach(({ items }) => items.forEach(item => {
        const product = productOf(item);
        if (product && !owned.has(product.id)) owned.set(product.id, item.size);
    }));
    $('#phases-text').textContent = owned.size === PRODUCTS.length ? 'As quatro são suas. Percurso completo.'
        : owned.size ? `${owned.size} de ${PRODUCTS.length}. As que faltam estão no escuro.`
            : 'Cada camiseta é uma etapa, e acende quando for sua. Escolha por onde começar.';
    $('#phases').innerHTML = PRODUCTS.map(product => {
        const mine = owned.get(product.id);
        const usual = usualSize(product);
        const action = mine ? `<a class="phase-buy" href="product.html?id=${product.id}">Ver a peça</a>`
            : product.isSoldOut ? '<span class="phase-buy">Esgotada</span>'
                : usual ? `<button type="button" class="phase-buy" data-pick="${product.id}" data-pick-size="${usual}">Pôr ${usual} na sacola</button>`
                    : `<button type="button" class="phase-buy" data-quick="${product.id}">Escolher tamanho</button>`;
        return `
            <article class="phase${mine ? ' is-mine' : ''}">
                <a class="phase-photo" href="product.html?id=${product.id}" tabindex="-1" aria-hidden="true"><img ${photoSet(product.images[product.printSide].src)} alt="" loading="lazy" decoding="async"></a>
                <h3 class="display">${product.step}</h3>
                <p>${product.name}<br>${mine ? `É sua, tamanho ${escapeHTML(mine)}` : formatPrice(product.price)}</p>
                ${action}
            </article>`;
    }).join('');
};
$('#phases').addEventListener('click', ({ target }) => {
    const quick = target.closest('[data-quick]');
    if (quick) openQuickBuy(quick.dataset.quick);
});

// ----- Tamanho de sempre, por modelagem
const FITS = [...new Set(PRODUCTS.map(({ category }) => category))];
const renderSizes = () => {
    $('#home-sizes').innerHTML = FITS.map(fit => {
        const products = PRODUCTS.filter(({ category }) => category === fit);
        const sizes = [...new Set(products.flatMap(product => product.sizes))];
        const measure = SIZE_GUIDE[fit]?.sizes[user.sizes[fit]];
        return `
            <div class="home-fit" role="group" aria-labelledby="fit-${fit}">
                <h3 id="fit-${fit}">${fit[0].toUpperCase() + fit.slice(1)}<span>${products.map(({ name }) => name.replace(' Tee', '')).join(' e ')}</span></h3>
                <div class="size-options">${sizes.map(size => `<button type="button" class="size-btn${user.sizes[fit] === size ? ' active' : ''}" data-fit="${fit}" data-fit-size="${size}" aria-pressed="${user.sizes[fit] === size}">${size}</button>`).join('')}</div>
                <p class="form-hint" role="status">${measure ? `${measure.largura} cm de largura, ${measure.altura} cm de altura, manga de ${measure.manga} cm.` : ''}</p>
            </div>`;
    }).join('');
};
$('#home-sizes').addEventListener('click', async ({ target }) => {
    const button = target.closest('[data-fit]');
    if (!button) return;
    const { fit, fitSize } = button.dataset;
    const before = user.sizes;
    const sizes = { ...before, [fit]: before[fit] === fitSize ? undefined : fitSize };
    // Muda na hora; se o servidor recusar, volta como estava
    const show = (value) => {
        user.sizes = value;
        saveUsualSizes(value);
        renderSizes();
        renderPhases();
    };
    show(sizes);
    $(`[data-fit="${fit}"][data-fit-size="${fitSize}"]`).focus({ preventScroll: true });
    try {
        await send('tamanhos', sizes);
    } catch (problem) {
        show(before);
        showToast(problemText(problem));
    }
});

// ----- Endereço
const addressForm = $('#address-form');
const renderAddress = () => {
    const { place, cep } = user;
    const known = Boolean(place?.street);
    $('#address-text').innerHTML = known
        ? [[place.street, place.number, place.complement].filter(Boolean).join(', '), `${place.district}, ${place.city}/${place.uf}`, `CEP ${formatCep(cep || '')}`].map(escapeHTML).join('<br>')
        : 'Salve o endereço uma vez e ele já vem preenchido na hora de comprar.';
    $('#address-summary').textContent = known ? 'Editar endereço' : 'Adicionar endereço';
    ['street', 'number', 'complement', 'district', 'city', 'uf'].forEach(key => { addressForm.elements[key].value = place?.[key] || ''; });
    addressForm.elements.cep.value = formatCep(cep || '');
};
let cepAsked = 0;
addressForm.elements.cep.addEventListener('input', async ({ target }) => {
    target.value = formatCep(target.value);
    const hint = $('#address-hint');
    const id = ++cepAsked;
    hint.textContent = '';
    if (target.value.length !== 9) return;
    hint.textContent = 'Buscando endereço...';
    try {
        const data = await (await fetch(`https://viacep.com.br/ws/${target.value.replace(/\D/g, '')}/json/`)).json();
        if (id !== cepAsked) return;
        hint.textContent = data.erro ? 'CEP não encontrado. Confira os números.' : '';
        if (data.erro) return;
        const { street, district, city, uf, number } = addressForm.elements;
        [street.value, district.value, city.value, uf.value] = [data.logradouro || '', data.bairro || '', data.localidade || '', data.uf || ''];
        (street.value ? number : street).focus();
    } catch {
        if (id === cepAsked) hint.textContent = 'Não foi possível buscar o endereço. Preencha os campos abaixo.';
    }
});

// ----- Dados
const renderData = () => {
    const rows = [['Nome', user.name], ['E-mail', user.email], ['Celular', formatPhone(user.phone || '')], ['CPF', user.cpfEnd ? `Termina em ${user.cpfEnd}` : '']];
    $('#home-data').innerHTML = rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value ? escapeHTML(value) : 'Não informado'}</dd></div>`).join('');
    const profile = $('#profile-form').elements;
    profile.name.value = user.name || '';
    profile.phone.value = formatPhone(user.phone || '');
    profile.cpf.value = '';
    profile.cpf.placeholder = user.cpfEnd ? `Cadastrado, termina em ${user.cpfEnd}` : '000.000.000-00';
    checkField(profile.phone);
    checkField(profile.cpf);
};

$('#change-password').addEventListener('click', async ({ target }) => {
    target.disabled = true;
    try {
        await send('senha', { login: user.email });
        target.textContent = 'Link enviado. Veja seu e-mail';
    } catch (problem) {
        target.disabled = false;
        showToast(problemText(problem));
    }
});

// ----- Sacola parada: o botão acompanha o contador do topo
const homeCart = $('#home-cart');
const renderCartButton = () => {
    const pieces = getCartLines().reduce((sum, { quantity }) => sum + quantity, 0);
    homeCart.hidden = !pieces;
    homeCart.textContent = `Continuar compra, ${pieceCount(pieces)}`;
};
homeCart.addEventListener('click', openCart);
new MutationObserver(renderCartButton).observe($('#cart-count'), { childList: true, characterData: true, subtree: true });

const render = (data) => {
    user = data;
    title.textContent = user.name ? `Olá, ${user.name.split(' ')[0]}` : 'Minha conta';
    notice.textContent = '';
    saveUsualSizes(user.sizes);
    renderPoints();
    renderOrders();
    renderPhases();
    renderSizes();
    renderAddress();
    renderData();
    renderCartButton();
};

const refresh = async () => {
    const account = await loadAccount(true);
    const isGuest = account.active && !account.user;
    page.removeAttribute('aria-busy');
    page.classList.toggle('is-guest', isGuest);
    page.classList.toggle('is-home', Boolean(account.user));
    guest.hidden = !isGuest;
    $('#guest-tag').hidden = !isGuest && !account.user;
    $('#account-hero').hidden = !account.user;
    home.hidden = !account.user;
    if (account.user) {
        render(account.user);
        return;
    }
    if (account.active) {
        googleReady = Boolean(account.google);
        showStep(step, { focus: false });
        showGoogle(account.google);
        return;
    }
    title.textContent = 'Minha conta';
    notice.textContent = 'As contas estão fora do ar no momento. Você ainda pode acompanhar suas compras em Meus pedidos.';
};

bindForm($('#profile-form'), 'perfil', async () => {
    await refresh();
    $('#profile-edit').open = false;
    showToast('Dados salvos.');
});
bindForm(addressForm, 'endereco', async () => {
    await refresh();
    $('#address-edit').open = false;
    showToast('Endereço salvo.');
});
bindForm($('#claim-form'), 'pedido', async (form) => {
    form.reset();
    await refresh();
    $('#claim-edit').open = false;
    showToast('Pedido adicionado à sua conta.');
});

const leave = async (everywhere) => {
    try {
        await send('sair', { everywhere });
        // Em aparelho dividido, os dados de entrega não ficam para a próxima pessoa
        localStorage.removeItem(CUSTOMER_STORAGE_KEY);
        localStorage.removeItem(ORDERS_KEY);
        saveUsualSizes({});
        window.location.reload();
    } catch (problem) {
        showToast(problem.message);
    }
};
$('#account-leave').addEventListener('click', () => leave(false));
$('#account-leave-all').addEventListener('click', () => leave(true));

// Chegada pelos links dos e-mails (?de=confirmar, ?de=senha) ou direto no cadastro (#criar)
const from = new URLSearchParams(window.location.search).get('de');
if (window.location.hash === '#criar') step = 'cadastrar';
if (window.location.hash === '#senha') step = 'senha';
if (from || window.location.hash) window.history.replaceState(null, '', window.location.pathname);
if (from === 'confirmar') channel?.postMessage('confirmou');
refresh().then(() => {
    if (guest.hidden || !from) return;
    if (from === 'confirmar') notice.textContent = 'Confirmou o e-mail? Agora é só entrar com ele e a sua senha.';
    if (from === 'senha') notice.textContent = 'Criou a senha nova? Agora é só entrar com ela.';
});

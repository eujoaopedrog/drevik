// =========================================
// DREVIK — MINHA CONTA
// Usa as funções de script.js (loadAccount, orderHTML, showToast).
// =========================================
import { createTag } from './etiqueta.js?v=1';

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
const render = (user) => {
    title.textContent = user.name ? `Olá, ${user.name.split(' ')[0]}` : 'Minha conta';
    notice.textContent = '';

    const { pointsBlock, blockValue } = STORE.loyalty;
    const missing = pointsBlock - (user.points % pointsBlock);
    $('#points-total').textContent = user.points.toLocaleString('pt-BR');
    $('#points-text').textContent = user.points >= pointsBlock
        ? `Valem até ${formatPrice(Math.floor(user.points / pointsBlock) * blockValue)} de desconto. Use na hora de pagar.`
        : `Faltam ${missing} pontos para ${formatPrice(blockValue)} de desconto.`;
    $('#points-bar').style.width = `${user.points >= pointsBlock ? 100 : (user.points / pointsBlock) * 100}%`;

    $('#account-orders').innerHTML = user.orders.length
        ? user.orders.map(orderHTML).join('')
        : '<p>Nenhum pedido por aqui ainda. <a href="shop.html">Ver a coleção</a></p>';

    const profile = $('#profile-form').elements;
    profile.name.value = user.name || '';
    profile.phone.value = formatPhone(user.phone || '');
    profile.cpf.value = '';
    profile.cpf.placeholder = user.cpfEnd ? `Cadastrado, termina em ${user.cpfEnd}` : '000.000.000-00';
    checkField(profile.phone);
    checkField(profile.cpf);
    $('#profile-email').textContent = user.email;
};

const refresh = async () => {
    const account = await loadAccount(true);
    const isGuest = account.active && !account.user;
    page.removeAttribute('aria-busy');
    page.classList.toggle('is-guest', isGuest);
    guest.hidden = !isGuest;
    $('#guest-tag').hidden = !isGuest;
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
    showToast('Dados salvos.');
});
bindForm($('#claim-form'), 'pedido', async (form) => {
    form.reset();
    await refresh();
    showToast('Pedido adicionado à sua conta.');
});

const leave = async (everywhere) => {
    try {
        await send('sair', { everywhere });
        // Em aparelho dividido, os dados de entrega não ficam para a próxima pessoa
        localStorage.removeItem(CUSTOMER_STORAGE_KEY);
        localStorage.removeItem(ORDERS_KEY);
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

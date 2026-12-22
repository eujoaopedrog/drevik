// =========================================
// DREVIK — MINHA CONTA
// Usa as funções de script.js (loadAccount, orderHTML, showToast).
// =========================================
const guest = $('#account-guest');
const home = $('#account-home');
const notice = $('#account-notice');
const title = $('#account-title');

const send = async (action, values = {}) => {
    const response = await fetch('/api/conta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...values })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Não foi possível falar com a loja. Tente de novo em alguns minutos.');
    return data;
};

const formValues = (form) => Object.fromEntries(new FormData(form));

// Envia um formulário, mostra o erro nele e devolve o botão ao normal
const bindForm = (form, action, done) => {
    const error = form.querySelector('.pay-error');
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = form.querySelector('[type="submit"]');
        error.textContent = '';
        button.disabled = true;
        try {
            await send(action, formValues(form));
            await done(form);
        } catch (problem) {
            error.textContent = problem instanceof TypeError ? 'Confira a internet e tente de novo.' : problem.message;
        } finally {
            button.disabled = false;
        }
    });
};

// =========================================
// ENTRAR, CRIAR CONTA E RECUPERAR SENHA
// =========================================
const showForm = (name) => {
    guest.querySelectorAll('[data-form]').forEach(form => { form.hidden = form.dataset.form !== name; });
    guest.querySelectorAll('[data-show]').forEach(button => {
        if (button.getAttribute('aria-pressed') !== null) button.setAttribute('aria-pressed', String(button.dataset.show === name));
    });
    notice.textContent = '';
};
guest.addEventListener('click', (event) => {
    const button = event.target.closest('[data-show]');
    if (button) showForm(button.dataset.show);
});

bindForm($('#login-form'), 'entrar', () => refresh());
bindForm($('#signup-form'), 'cadastrar', (form) => {
    form.reset();
    showForm('entrar');
    notice.textContent = 'Confira seu e-mail: enviamos um link para confirmar a conta. Depois, entre com o e-mail e a senha. Já tinha conta? Entre ou recupere a senha.';
    notice.scrollIntoView({ block: 'center' });
});
bindForm($('#reset-form'), 'senha', (form) => {
    form.reset();
    showForm('entrar');
    notice.textContent = 'Se houver uma conta com esses dados, o link para criar outra senha chega no e-mail dela.';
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
            theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', locale: 'pt-BR', width: 300
        });
        $('#google-box').hidden = false;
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
    profile.phone.value = user.phone || '';
    profile.cpf.value = '';
    profile.cpf.placeholder = user.cpfEnd ? `Cadastrado, termina em ${user.cpfEnd}` : '000.000.000-00';
    $('#profile-email').textContent = user.email;
};

const refresh = async () => {
    const account = await loadAccount(true);
    $('#account-page').removeAttribute('aria-busy');
    guest.hidden = !account.active || Boolean(account.user);
    home.hidden = !account.user;
    if (account.user) {
        render(account.user);
        return;
    }
    title.textContent = 'Minha conta';
    notice.textContent = account.active ? '' : 'As contas estão fora do ar no momento. Você ainda pode acompanhar suas compras em Meus pedidos.';
    showGoogle(account.google);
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

refresh();

// =========================================
// DREVIK — LINKS QUE CHEGAM POR E-MAIL
// #c=...                             confirmação enviada pela loja
// ?mode=verifyEmail&oobCode=...      confirmação enviada pelo Firebase
// #senha=...                         senha nova, enviada pela loja
// ?mode=resetPassword&oobCode=...    senha nova, enviada pelo Firebase
// =========================================
const title = $('#link-title');
const lead = $('#link-lead');
const error = $('#link-error');
const confirmButton = $('#link-confirm');
const passwordForm = $('#password-form');
const next = $('#link-next');

const query = new URLSearchParams(window.location.search);
const hash = new URLSearchParams(window.location.hash.slice(1));
const token = hash.get('c');
const code = hash.get('senha') || query.get('oobCode');
const mode = token ? 'verifyEmail' : hash.has('senha') ? 'resetPassword' : query.get('mode');

const channel = 'BroadcastChannel' in window ? new BroadcastChannel('drevik-conta') : null;

const send = async (action, values) => {
    let response;
    try {
        response = await fetch('/api/conta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, ...values })
        });
    } catch {
        throw new Error('Confira a internet e tente de novo.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'Não foi possível falar com a loja. Tente de novo em alguns minutos.'), { old: response.status === 410 });
    return data;
};

const show = (heading, message) => {
    // O sinal invisível impede a quebra de linha no meio de "e-mail"
    title.textContent = heading.replace(/e-mail/i, word => `${word[0]}-\u2060mail`);
    lead.textContent = message;
    error.textContent = '';
    document.title = `${heading} | DREVIK`;
};

const finish = (heading, message, { label, href }) => {
    show(heading, message);
    // Depois de usado, o código sai do endereço e do histórico
    window.history.replaceState(null, '', window.location.pathname);
    confirmButton.hidden = true;
    passwordForm.hidden = true;
    next.textContent = label;
    next.href = href;
    $('#link-actions').hidden = false;
    title.focus({ preventScroll: true });
};

const showOldLink = () => {
    $('#link-steps').hidden = true;
    if (mode === 'resetPassword') {
        finish('Este link não vale mais', 'Ele já foi usado ou venceu. Peça outro e use sempre o e-mail mais recente.', { label: 'Pedir outro link', href: 'conta.html#senha' });
    } else {
        finish('Este link não vale mais', 'Se você já confirmou o e-mail, é só entrar. Se ainda não confirmou, entre com seu e-mail e senha para receber outro link.', { label: 'Entrar na conta', href: 'conta.html' });
    }
};

const run = async (button, task) => {
    button.disabled = true;
    error.textContent = '';
    try {
        await task();
    } catch (problem) {
        if (problem.old) showOldLink();
        else error.textContent = problem.message;
    } finally {
        button.disabled = false;
    }
};

// O clique é da pessoa: alguns e-mails abrem os links sozinhos para procurar vírus
confirmButton.addEventListener('click', () => run(confirmButton, async () => {
    await send('confirmar', token ? { token } : { code });
    const steps = $('#link-steps').children;
    steps[1].removeAttribute('aria-current');
    steps[2].classList.add('is-done');
    steps[2].setAttribute('aria-current', 'step');
    finish('E-mail confirmado', 'Sua conta está ativa. Entre com seu e-mail e senha para acompanhar seus pedidos e juntar pontos.', { label: 'Entrar na conta', href: 'conta.html?de=confirmar' });
    channel?.postMessage('confirmou');
}));

// A aba do cadastro, se ainda estiver aberta, entra na conta e avisa
channel?.addEventListener('message', ({ data }) => {
    if (data !== 'entrou' || $('#link-actions').hidden) return;
    lead.textContent = 'Sua conta está ativa e você já entrou.';
    next.textContent = 'Abrir minha conta';
    next.href = 'conta.html';
});

// Só avisa que está diferente quando a senha repetida já não tem como ficar igual
const checkRepeat = () => {
    const { password, repeat } = passwordForm;
    const same = repeat.value !== '' && repeat.value === password.value;
    const wrong = !password.value.startsWith(repeat.value);
    const hint = $('#repeat-password-hint');
    hint.classList.toggle('is-ok', same);
    hint.textContent = same ? '✓ As senhas são iguais.' : wrong ? 'As senhas estão diferentes.' : 'Digite a mesma senha de novo.';
    if (same) {
        repeat.removeAttribute('aria-invalid');
        error.textContent = '';
    }
    return same;
};
passwordForm.repeat.addEventListener('input', checkRepeat);
passwordForm.password.addEventListener('input', ({ target }) => {
    checkRepeat();
    const enough = target.value.length >= 8;
    $('#new-password-hint').classList.toggle('is-ok', enough);
    $('#new-password-hint').textContent = enough ? '✓ Tamanho certo.' : 'Use 8 caracteres ou mais.';
});
$('#new-password-reveal').addEventListener('click', ({ currentTarget }) => {
    const visible = passwordForm.password.type === 'password';
    passwordForm.password.type = visible ? 'text' : 'password';
    passwordForm.repeat.type = passwordForm.password.type;
    currentTarget.textContent = visible ? 'Ocultar' : 'Mostrar';
    currentTarget.setAttribute('aria-pressed', String(visible));
});
passwordForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!checkRepeat()) {
        error.textContent = 'As senhas estão diferentes. Digite a mesma nos dois campos.';
        passwordForm.repeat.setAttribute('aria-invalid', 'true');
        passwordForm.repeat.focus();
        return;
    }
    run(passwordForm.querySelector('[type="submit"]'), async () => {
        const { open } = await send('novaSenha', { code, password: passwordForm.password.value });
        passwordForm.reset();
        if (open) finish('Senha alterada', 'Você já entrou. Por segurança, saímos da sua conta nos outros aparelhos.', { label: 'Abrir minha conta', href: 'conta.html' });
        else finish('Senha alterada', 'Agora é só entrar com a senha nova.', { label: 'Entrar na conta', href: 'conta.html' });
    });
});

const start = async () => {
    if (mode === 'verifyEmail' && (token || code)) {
        show('Confirme seu e-mail', 'Falta só um clique para ativar sua conta na DREVIK.');
        $('#link-steps').hidden = false;
        confirmButton.hidden = false;
        return;
    }
    if (mode !== 'resetPassword' || !code) return showOldLink();
    try {
        const { email } = await send('codigo', { code });
        show('Crie outra senha', `Para a conta ${email}.`);
        $('#link-email').value = email;
        passwordForm.hidden = false;
    } catch (problem) {
        if (problem.old) return showOldLink();
        show('Não deu para abrir', 'Volte ao e-mail e clique no link de novo.');
        error.textContent = problem.message;
    }
};
start();
// Outro link aberto nesta mesma aba só muda o final do endereço
window.addEventListener('hashchange', () => window.location.reload());

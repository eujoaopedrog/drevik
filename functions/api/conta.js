// =========================================
// DREVIK — CONTA DO CLIENTE (Cloudflare Pages Function)
// GET  /api/conta             dados, pontos e pedidos de quem está conectado
// POST /api/conta { action }  entrar, google, cadastrar, confirmar, senha, codigo, novaSenha, perfil, endereco, tamanhos, pedido, sair
// =========================================
import { DAY, EMAIL, TOO_MANY, clientAddress, digits, hasAccounts, hashFor, isPhone, json, openDb, overLimit, phoneOf, randomToken, refuse, seal, text, unseal } from '../_lib/base.js';
import { currentCustomer, emailFor, endCookie, endSession, firebase, isCpf, saveCustomerData, saveIdentity, startSession } from '../_lib/contas.js';
import { confirmEmail, hasEmail, passwordEmail, sendEmail } from '../_lib/email.js';
import { hasServiceAccount, passwordCode } from '../_lib/google.js';
import { syncShipments } from '../_lib/envio.js';
import { CODE_PATTERN, pointsOf, publicOrder, syncOpenOrders } from '../_lib/pedidos.js';
import '../_lib/sacola.js';

const { products, findShipping } = globalThis.DREVIK_CATALOG;
// Tamanhos que a loja vende em cada modelagem
const SIZES = products.reduce((all, { category, sizes }) => ({ ...all, [category]: [...new Set([...(all[category] || []), ...sizes])] }), {});

const WRONG_LOGIN = 'Não encontramos uma conta com esses dados. Confira e tente de novo.';

export const onRequestGet = async ({ request, env }) => {
    if (!hasAccounts(env)) return json({ active: false, user: null });
    const google = env.GOOGLE_CLIENT_ID || null;
    const db = await openDb(env);
    const customer = await currentCustomer(env, db, request);
    if (!customer) return json({ active: true, google, user: null });

    const list = () => db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').bind(customer.id).all();
    let { results } = await list();
    if (await syncOpenOrders(env, db, results, 4)) ({ results } = await list());
    if (await syncShipments(env, db, results)) ({ results } = await list());
    const points = await pointsOf(db, customer.id);
    const { created_at: since } = await db.prepare('SELECT created_at FROM customers WHERE id = ?').bind(customer.id).first();
    const { name, email, phone, cpfEnd, cep, address, place, sizes } = customer;
    return json({
        active: true,
        google,
        user: {
            name, email, phone, cpfEnd, cep, address, place, sizes: sizes || {}, since, points,
            orders: await Promise.all(results.map(async row => ({ ...await publicOrder(env, row), pointsUsed: row.payment === 'pago' ? row.points_used : 0 })))
        }
    });
};

const LINK_TIME = 3 * DAY;
const OLD_LINK = 'Este link já foi usado ou venceu.';
const isCode = (code) => typeof code === 'string' && /^[\w-]{10,300}$/.test(code);

// E-mail do Firebase com um botão para voltar à loja depois do link
const sendLink = async (env, origin, from, request) => {
    const { data, reason } = await firebase(env, 'sendOobCode', { ...request, continueUrl: `${origin}/conta.html?de=${from}` });
    if (data) return true;
    // Sem o domínio liberado no Firebase, o e-mail vai sem o botão de volta
    if (!/DOMAIN|CONTINUE/.test(reason)) return false;
    return Boolean((await firebase(env, 'sendOobCode', request)).data);
};

// E-mail de confirmação da loja. Se ele não sair, vai o do Firebase.
const sendConfirmation = async (env, db, origin, { id, email, name, idToken }) => {
    if (hasEmail(env)) {
        const token = randomToken();
        const hash = await hashFor(env, 'confirmar', token);
        const now = Date.now();
        await db.prepare('DELETE FROM confirmations WHERE created_at < ?').bind(now - 7 * DAY).run();
        await db.prepare('INSERT INTO confirmations (id, user_id, created_at) VALUES (?, ?, ?)').bind(hash, id, now).run();
        // Depois do "#", o código não vai para registros de servidor nem para outros sites
        if (await sendEmail(env, email, confirmEmail({ name, link: `${origin}/confirmar#c=${token}` }))) return true;
        await db.prepare('DELETE FROM confirmations WHERE id = ?').bind(hash).run();
    }
    return sendLink(env, origin, 'confirmar', { requestType: 'VERIFY_EMAIL', idToken });
};

// E-mail de senha da loja. Se ele não sair, vai o do Firebase.
const sendPassword = async (env, origin, email) => {
    if (hasEmail(env) && hasServiceAccount(env)) {
        try {
            const { code } = await passwordCode(env, email);
            if (!code) return;
            if (await sendEmail(env, email, passwordEmail({ link: `${origin}/confirmar#senha=${code}` }))) return;
        } catch (error) {
            console.error('E-mail de senha da loja não saiu:', error.message);
        }
    }
    await sendLink(env, origin, 'senha', { requestType: 'PASSWORD_RESET', email });
};

const passwordProblem = (password, personal = []) => {
    if (password.length < 8 || password.length > 128) return 'A senha precisa ter 8 caracteres ou mais.';
    if (personal.includes(password.toLowerCase()) || /^(.)\1+$|^12345678|^senha123/i.test(password)) return 'Essa senha é fácil de adivinhar. Escolha outra.';
    return '';
};

const readSignup = async (env, db, id) => {
    const signup = await db.prepare('SELECT * FROM signups WHERE id = ?').bind(id).first();
    return signup ? unseal(env, id, signup.data) : { name: '', phone: '' };
};
const isCustomer = (db, id) => db.prepare('SELECT id FROM customers WHERE id = ?').bind(id).first();

// Só depois de provar que o e-mail é da pessoa o cadastro vira conta
const openAccount = async (env, db, account) => {
    if (!await isCustomer(db, account.localId)) {
        await createCustomer(env, db, account.localId, { ...await readSignup(env, db, account.localId), email: account.email });
    }
    return startSession(env, db, account.localId);
};

const actions = {
    // O mesmo aviso para qualquer erro: não revela se um e-mail, CPF ou telefone tem conta
    async entrar({ env, db, body, ip, origin }) {
        const login = text(body.login, 120);
        const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
        if (!login || !password) return refuse('Preencha seu acesso e a senha.');
        if (await overLimit(env, db, 'entrar', `${login.toLowerCase()}|${ip}`, 10, 15)) return refuse(TOO_MANY, 429);

        // Sem conta, o Firebase é consultado mesmo assim, para a resposta levar o mesmo tempo
        const email = await emailFor(env, db, login) || `sem-conta-${ip.length}@drevik.invalid`;
        const { data, reason } = await firebase(env, 'signInWithPassword', { email, password, returnSecureToken: true });
        if (reason === 'TOO_MANY_ATTEMPTS_TRY_LATER') return refuse(TOO_MANY, 429);
        if (!data) return refuse(WRONG_LOGIN, 401);

        const { data: lookup } = await firebase(env, 'lookup', { idToken: data.idToken });
        const account = lookup?.users?.[0];
        if (!account || account.disabled) return refuse(WRONG_LOGIN, 401);
        const confirmed = account.emailVerified
            || await isCustomer(db, account.localId)
            || await db.prepare('SELECT id FROM confirmations WHERE user_id = ? AND used_at IS NOT NULL').bind(account.localId).first();
        if (!confirmed) {
            // "check" só confere se o link já foi usado, sem mandar outro e-mail
            const sent = body.check !== true
                && !await overLimit(env, db, 'confirmar', account.localId, 5, 60)
                && await sendConfirmation(env, db, origin, {
                    id: account.localId, email: account.email, name: (await readSignup(env, db, account.localId)).name, idToken: data.idToken
                });
            return json({ error: 'Falta confirmar seu e-mail. Confira também o spam.', confirm: true, sent }, 403);
        }
        return json({ ok: true }, 200, { 'Set-Cookie': await openAccount(env, db, account) });
    },

    async google({ env, db, body, origin }) {
        if (!env.GOOGLE_CLIENT_ID) return refuse('A entrada com o Google está fora do ar.', 503);
        const credential = typeof body.credential === 'string' ? body.credential : '';
        if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(credential)) return refuse('Não foi possível entrar com o Google.', 401);
        // O Firebase confere a assinatura do Google e se o acesso foi feito para esta loja
        const { data } = await firebase(env, 'signInWithIdp', {
            postBody: `id_token=${encodeURIComponent(credential)}&providerId=google.com`,
            requestUri: origin,
            returnSecureToken: true
        });
        if (!data?.localId || !data.email || !data.emailVerified || data.needConfirmation) return refuse('Não foi possível entrar com o Google.', 401);

        const known = await isCustomer(db, data.localId);
        // Cadastro por senha que ninguém confirmou é descartado: pode ter sido feito por outra pessoa
        if (!known) await createCustomer(env, db, data.localId, { name: text(data.displayName, 80), email: data.email, phone: '' });
        return json({ ok: true }, 200, { 'Set-Cookie': await startSession(env, db, data.localId) });
    },

    async cadastrar({ env, db, body, ip, origin, later }) {
        const name = text(body.name, 80);
        const email = text(body.email, 120).toLowerCase();
        const phone = phoneOf(body.phone);
        const cpf = digits(body.cpf);
        const password = typeof body.password === 'string' ? body.password : '';
        if (name.length < 3) return refuse('Escreva seu nome completo.');
        if (!EMAIL.test(email)) return refuse('Confira o e-mail.');
        if (!isPhone(phone)) return refuse('Confira o telefone com DDD.');
        if (cpf && !isCpf(cpf)) return refuse('Confira o CPF.');
        const problem = passwordProblem(password, [name.toLowerCase(), email, phone, cpf]);
        if (problem) return refuse(problem);
        if (await overLimit(env, db, 'cadastrar', ip, 6, 60)) return refuse(TOO_MANY, 429);

        const { data, reason } = await firebase(env, 'signUp', { email, password, returnSecureToken: true });
        if (data) {
            const now = Date.now();
            // O CPF não é guardado: só um resumo para o login e os dois últimos números
            const profile = { name, phone, ...(cpf ? { cpfHash: await hashFor(env, 'cpf', cpf), cpfEnd: cpf.slice(-2) } : {}) };
            await db.prepare('DELETE FROM signups WHERE created_at < ?').bind(now - 7 * DAY).run();
            await db.prepare('INSERT OR REPLACE INTO signups (id, created_at, data) VALUES (?, ?, ?)')
                .bind(data.localId, now, await seal(env, data.localId, profile)).run();
            later(sendConfirmation(env, db, origin, { id: data.localId, email, name, idToken: data.idToken }));
        } else if (reason === 'WEAK_PASSWORD' || reason === 'PASSWORD_DOES_NOT_MEET_REQUIREMENTS') {
            return refuse('Escolha uma senha mais forte.');
        } else if (reason !== 'EMAIL_EXISTS') {
            return refuse('Não foi possível criar a conta agora. Tente de novo em alguns minutos.', 502);
        }
        // E-mail já cadastrado recebe a mesma resposta, para não revelar quem é cliente
        return json({ ok: true });
    },

    // Botão da página confirmar.html: "token" é do e-mail da loja, "code" é do e-mail do Firebase
    async confirmar({ env, db, body }) {
        if (/^[0-9a-f]{64}$/.test(body.token)) {
            const now = Date.now();
            const { meta } = await db.prepare('UPDATE confirmations SET used_at = COALESCE(used_at, ?) WHERE id = ? AND created_at > ?')
                .bind(now, await hashFor(env, 'confirmar', body.token), now - LINK_TIME).run();
            return meta.changes ? json({ ok: true }) : refuse(OLD_LINK, 410);
        }
        if (!isCode(body.code)) return refuse(OLD_LINK, 410);
        const { data } = await firebase(env, 'update', { oobCode: body.code });
        return data ? json({ ok: true }) : refuse(OLD_LINK, 410);
    },

    // Confere o link de senha sem gastar e mostra de qual conta ele é
    async codigo({ env, body }) {
        if (!isCode(body.code)) return refuse(OLD_LINK, 410);
        const { data } = await firebase(env, 'resetPassword', { oobCode: body.code });
        return data?.requestType === 'PASSWORD_RESET' ? json({ ok: true, email: data.email }) : refuse(OLD_LINK, 410);
    },

    async novaSenha({ env, db, body }) {
        if (!isCode(body.code)) return refuse(OLD_LINK, 410);
        const password = typeof body.password === 'string' ? body.password : '';
        const problem = passwordProblem(password);
        if (problem) return refuse(problem);
        const { data, reason } = await firebase(env, 'resetPassword', { oobCode: body.code, newPassword: password });
        if (reason === 'WEAK_PASSWORD' || reason === 'PASSWORD_DOES_NOT_MEET_REQUIREMENTS') return refuse('Escolha uma senha mais forte.');
        if (!data?.email) return refuse(OLD_LINK, 410);

        const { data: login } = await firebase(env, 'signInWithPassword', { email: data.email, password, returnSecureToken: true });
        if (!login) return json({ ok: true, open: false });
        // Quem trocou a senha pode ter perdido a conta: todos os outros aparelhos saem
        await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(login.localId).run();
        return json({ ok: true, open: true }, 200, { 'Set-Cookie': await openAccount(env, db, { localId: login.localId, email: data.email }) });
    },

    async senha({ env, db, body, ip, origin, later }) {
        const login = text(body.login, 120);
        if (!login) return refuse('Escreva seu e-mail, CPF ou telefone.');
        if (await overLimit(env, db, 'senha', ip, 5, 60) || await overLimit(env, db, 'senha', login.toLowerCase(), 3, 60)) return refuse(TOO_MANY, 429);
        const email = await emailFor(env, db, login);
        if (email && EMAIL.test(email)) later(sendPassword(env, origin, email));
        return json({ ok: true });
    },

    async perfil({ env, db, body, customer }) {
        const name = text(body.name, 80);
        const phone = phoneOf(body.phone);
        const cpf = digits(body.cpf);
        if (name.length < 3) return refuse('Escreva seu nome completo.');
        if (phone && !isPhone(phone)) return refuse('Confira o telefone com DDD.');
        if (cpf && !isCpf(cpf)) return refuse('Confira o CPF.');
        const cpfHash = cpf ? await hashFor(env, 'cpf', cpf) : null;
        if (!await saveIdentity(env, db, customer.id, { phone, cpfHash })) {
            return refuse('Não foi possível usar esse telefone ou CPF. Fale com o suporte.', 409);
        }
        await saveCustomerData(env, db, { ...customer, name, phone, ...(cpf ? { cpfEnd: cpf.slice(-2) } : {}) });
        return json({ ok: true });
    },

    // Endereço que já vem preenchido na próxima compra
    async endereco({ env, db, body, customer }) {
        const cep = digits(body.cep);
        const place = {
            street: text(body.street, 80),
            number: text(body.number, 10),
            complement: text(body.complement, 40),
            district: text(body.district, 50),
            city: text(body.city, 50),
            uf: text(body.uf, 2).toUpperCase()
        };
        if (!findShipping(cep)) return refuse('Confira o CEP: não encontramos essa região.');
        if (place.street.length < 3 || !place.number || place.district.length < 2 || place.city.length < 2 || !/^[A-Z]{2}$/.test(place.uf)) {
            return refuse('Confira o endereço: rua, número, bairro, cidade e estado.');
        }
        const address = [place.street, place.number, place.complement].filter(Boolean).join(', ');
        await saveCustomerData(env, db, { ...customer, cep, place, address });
        return json({ ok: true });
    },

    // Tamanho de sempre em cada modelagem. Vazio apaga.
    async tamanhos({ env, db, body, customer }) {
        const sizes = {};
        for (const [category, options] of Object.entries(SIZES)) {
            if (options.includes(body[category])) sizes[category] = body[category];
        }
        await saveCustomerData(env, db, { ...customer, sizes });
        return json({ ok: true });
    },

    // Compra feita sem entrar na conta passa a valer no histórico e nos pontos
    async pedido({ env, db, body, customer }) {
        const code = text(body.code, 12).toUpperCase();
        const phone = phoneOf(body.phone);
        if (await overLimit(env, db, 'pedido', customer.id, 15, 60)) return refuse(TOO_MANY, 429);
        const { meta } = CODE_PATTERN.test(code) && phone
            ? await db.prepare('UPDATE orders SET user_id = ? WHERE code = ? AND phone_hash = ? AND user_id IS NULL')
                .bind(customer.id, code, await hashFor(env, 'telefone', phone)).run()
            : { meta: { changes: 0 } };
        return meta.changes ? json({ ok: true }) : refuse('Não encontramos esse pedido, ou ele já está em uma conta.', 404);
    },

    async sair({ env, db, body, request }) {
        await endSession(env, db, request, body.everywhere === true);
        return json({ ok: true }, 200, { 'Set-Cookie': endCookie });
    }
};

const createCustomer = async (env, db, id, { cpfHash, ...data }) => {
    await db.prepare('INSERT INTO customers (id, created_at, data) VALUES (?, ?, ?)').bind(id, Date.now(), await seal(env, id, data)).run();
    // Telefone ou CPF que já é de outra conta não serve para entrar nesta
    if ((data.phone || cpfHash) && !await saveIdentity(env, db, id, { phone: data.phone, cpfHash })) {
        const { cpfEnd, ...rest } = data;
        await saveCustomerData(env, db, { id, ...rest, phone: '' });
    }
    await db.prepare('DELETE FROM signups WHERE id = ?').bind(id).run();
    await db.prepare('DELETE FROM confirmations WHERE user_id = ?').bind(id).run();
};

export const onRequestPost = async (context) => {
    const { request, env, data } = context;
    if (!hasAccounts(env)) return refuse('As contas estão fora do ar no momento.', 503);
    const { body } = data;
    if (!Object.hasOwn(actions, body.action)) return refuse('Pedido inválido.');

    const db = await openDb(env);
    const ip = clientAddress(request);
    const needsCustomer = ['perfil', 'endereco', 'tamanhos', 'pedido'].includes(body.action);
    if (body.action !== 'sair' && await overLimit(env, db, 'conta', ip, 40, 15)) return refuse(TOO_MANY, 429);
    const customer = needsCustomer ? await currentCustomer(env, db, request) : null;
    if (needsCustomer && !customer) return refuse('Entre na sua conta de novo.', 401);
    // O e-mail sai depois da resposta: o tempo de espera não revela se a conta existe
    const later = (work) => context.waitUntil(work.catch(error => console.error('E-mail não saiu:', error.message)));
    return actions[body.action]({ env, db, body, ip, customer, request, later, origin: new URL(request.url).origin });
};

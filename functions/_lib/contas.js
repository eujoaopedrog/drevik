// =========================================
// DREVIK — CONTAS E SESSÕES
// As senhas ficam no Firebase, do Google, e nunca passam pelo nosso banco.
// O navegador guarda só um código sorteado, em um cookie que nenhum script lê.
// =========================================
import { DAY, hasAccounts, hashFor, seal, unseal } from './base.js';

const COOKIE = '__Host-drevik';
const SESSION_TIME = 30 * DAY;

const cookie = (value, seconds) => `${COOKIE}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
export const endCookie = cookie('', 0);

const readCookie = (request) => (request.headers.get('Cookie') || '')
    .split(';').map(part => part.trim()).find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || '';

// Só o resumo do código vai para o banco: uma cópia do banco não serve para entrar na conta de ninguém
export const startSession = async (env, db, userId) => {
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map(n => n.toString(16).padStart(2, '0')).join('');
    const now = Date.now();
    await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
    await db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
        .bind(await hashFor(env, 'sessao', token), userId, now + SESSION_TIME).run();
    return cookie(token, SESSION_TIME / 1000);
};

export const endSession = async (env, db, request, everywhere) => {
    const id = await hashFor(env, 'sessao', readCookie(request));
    if (everywhere) await db.prepare('DELETE FROM sessions WHERE user_id = (SELECT user_id FROM sessions WHERE id = ?)').bind(id).run();
    else await db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
};

export const readCustomer = async (env, row) => ({ id: row.id, ...await unseal(env, row.id, row.data) });

export const currentCustomer = async (env, db, request) => {
    const token = readCookie(request);
    if (!hasAccounts(env) || !/^[0-9a-f]{64}$/.test(token)) return null;
    const row = await db.prepare('SELECT customers.* FROM sessions JOIN customers ON customers.id = sessions.user_id WHERE sessions.id = ? AND sessions.expires_at > ?')
        .bind(await hashFor(env, 'sessao', token), Date.now()).first();
    return row ? readCustomer(env, row) : null;
};

// Dados soltos do cliente (nome, endereço), sem mexer em telefone e CPF
export const saveCustomerData = async (env, db, { id, ...data }) =>
    db.prepare('UPDATE customers SET data = ? WHERE id = ?').bind(await seal(env, id, data), id).run();

// Telefone e CPF são únicos. Devolve false se já forem de outra conta.
export const saveIdentity = async (env, db, id, { phone, cpfHash }) => {
    try {
        await db.prepare('UPDATE customers SET phone_hash = ?, cpf_hash = COALESCE(?, cpf_hash) WHERE id = ?')
            .bind(phone ? await hashFor(env, 'telefone', phone) : null, cpfHash || null, id).run();
        return true;
    } catch (error) {
        if (/UNIQUE/i.test(error.message)) return false;
        throw error;
    }
};

export const isCpf = (cpf) => {
    if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
    return [9, 10].every(size => {
        const sum = [...cpf.slice(0, size)].reduce((total, n, i) => total + Number(n) * (size + 1 - i), 0);
        return (sum * 10) % 11 % 10 === Number(cpf[size]);
    });
};

// E-mail da conta a partir de e-mail, CPF ou telefone
export const emailFor = async (env, db, login) => {
    if (login.includes('@')) return login.toLowerCase();
    const number = login.replace(/\D/g, '');
    const columns = isCpf(number) ? [['cpf_hash', 'cpf'], ['phone_hash', 'telefone']] : [['phone_hash', 'telefone']];
    for (const [column, kind] of columns) {
        const row = await db.prepare(`SELECT * FROM customers WHERE ${column} = ?`).bind(await hashFor(env, kind, number)).first();
        if (row) return (await readCustomer(env, row)).email;
    }
    return null;
};

// =========================================
// FIREBASE AUTHENTICATION
// =========================================
export const firebase = async (env, method, body) => {
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env.FIREBASE_API_KEY, 'X-Firebase-Locale': 'pt-BR' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000)
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) return { data };
    const reason = String(data.error?.message || '').split(/[ :]/)[0];
    if (response.status >= 500 || !reason) throw new Error(`Firebase respondeu ${response.status}`);
    return { reason };
};

// =========================================
// DREVIK — BASE DO SERVIDOR (banco, criptografia e limites)
//
// O que precisa existir no projeto da Cloudflare Pages, em Settings:
//   Bindings > D1 database:  DB                banco de dados
//   Variables and Secrets (todos como "Secret"):
//     MP_ACCESS_TOKEN    chave de produção do Mercado Pago
//     PAINEL_SENHA       senha do painel, com 14 caracteres ou mais
//     DADOS_CHAVE        chave que cifra os dados dos clientes, com 32 caracteres ou mais.
//                        Se ela mudar ou se perder, os dados antigos não abrem mais.
//     FIREBASE_API_KEY   login por e-mail (sem ela, a loja vende, mas sem contas)
//     GOOGLE_CLIENT_ID   botão "Entrar com o Google" (opcional)
//     RESEND_API_KEY     e-mails com a cara da loja (sem ela, o Firebase manda o padrão dele)
//     GOOGLE_CONTA_SERVICO  arquivo JSON da conta de serviço, para o e-mail de senha com a cara da loja (opcional)
//     MELHOR_ENVIO_TOKEN frete calculado e etiquetas (sem ela, vale o frete fixo por região)
//     MELHOR_ENVIO_EMAIL e-mail de contato que o Melhor Envio exige em cada consulta
// =========================================
export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers }
});
export const refuse = (message, status = 400) => json({ error: message }, status);

const long = (value, size) => typeof value === 'string' && value.length >= size;
export const hasDatabase = (env) => Boolean(env.DB && long(env.DADOS_CHAVE, 32));
export const canSell = (env) => Boolean(hasDatabase(env) && env.MP_ACCESS_TOKEN && long(env.PAINEL_SENHA, 14));
export const hasAccounts = (env) => Boolean(hasDatabase(env) && env.FIREBASE_API_KEY);

export const text = (value, max) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
export const digits = (value) => text(value, 60).replace(/\D/g, '');

// Telefone do Brasil, sem o +55: DDD que existe, mais celular (9 na frente) ou fixo (2 a 5)
export const phoneOf = (value) => {
    const number = digits(value);
    return number.length > 11 && number.startsWith('55') ? number.slice(2) : number;
};
export const isPhone = (phone) => /^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])(9\d{8}|[2-5]\d{7})$/.test(phone);

export const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;

export const DAY = 24 * 60 * 60 * 1000;

// =========================================
// BANCO: as tabelas são criadas sozinhas no primeiro uso
// Colunas "data" ficam cifradas; "_hash" serve só para busca e não volta ao valor original
// =========================================
export const SCHEMA = [
    `CREATE TABLE IF NOT EXISTS orders (
        code TEXT PRIMARY KEY,
        user_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payment TEXT NOT NULL,
        mp_id TEXT UNIQUE,
        payment_id TEXT,
        stage TEXT,
        tracking TEXT,
        eta TEXT,
        pay_url TEXT,
        phone_hash TEXT NOT NULL,
        total INTEGER NOT NULL,
        points_earned INTEGER NOT NULL DEFAULT 0,
        points_used INTEGER NOT NULL DEFAULT 0,
        data TEXT NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS orders_by_user ON orders (user_id, created_at)',
    'CREATE INDEX IF NOT EXISTS orders_by_date ON orders (created_at)',
    `CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        phone_hash TEXT UNIQUE,
        cpf_hash TEXT UNIQUE,
        data TEXT NOT NULL
    )`,
    'CREATE TABLE IF NOT EXISTS signups (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS confirmations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER)',
    'CREATE INDEX IF NOT EXISTS confirmations_by_user ON confirmations (user_id)',
    'CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions (user_id)',
    `CREATE TABLE IF NOT EXISTS shipments (
        code TEXT PRIMARY KEY,
        me_id TEXT UNIQUE,
        status TEXT NOT NULL,
        cost INTEGER,
        busy_until INTEGER NOT NULL DEFAULT 0,
        checked_at INTEGER NOT NULL DEFAULT 0
    )`,
    'CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS quotes (id TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL)'
];

const prepared = new WeakSet();
export const openDb = async (env) => {
    if (!prepared.has(env.DB)) {
        for (const statement of SCHEMA) await env.DB.prepare(statement).run();
        prepared.add(env.DB);
    }
    return env.DB;
};

// Código sorteado, impossível de adivinhar
export const randomToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map(n => n.toString(16).padStart(2, '0')).join('');

// =========================================
// CRIPTOGRAFIA
// =========================================
const encoder = new TextEncoder();
const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (value) => Uint8Array.from(atob(value), c => c.charCodeAt(0));

const keyCache = new Map();
const loadKeys = (env) => {
    const secret = env.DADOS_CHAVE;
    if (!keyCache.has(secret)) {
        keyCache.set(secret, (async () => {
            const base = await crypto.subtle.importKey('raw', encoder.encode(secret), 'HKDF', false, ['deriveKey']);
            const derive = (info, algorithm, usages) => crypto.subtle.deriveKey(
                { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('drevik'), info: encoder.encode(info) },
                base, algorithm, false, usages
            );
            return {
                seal: await derive('dados', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']),
                hash: await derive('busca', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign'])
            };
        })());
    }
    return keyCache.get(secret);
};

// "owner" amarra o dado à linha dele: copiado para outra linha, não abre
export const seal = async (env, owner, value) => {
    const { seal: key } = await loadKeys(env);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: encoder.encode(owner) }, key, encoder.encode(JSON.stringify(value))
    );
    return `${toBase64(iv)}.${toBase64(new Uint8Array(sealed))}`;
};

export const unseal = async (env, owner, value) => {
    const { seal: key } = await loadKeys(env);
    const [iv, sealed] = value.split('.').map(fromBase64);
    const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(owner) }, key, sealed);
    return JSON.parse(new TextDecoder().decode(open));
};

export const hashFor = async (env, kind, value) => {
    const { hash: key } = await loadKeys(env);
    return toBase64(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${kind}:${value}`))));
};

// Compara sem que o tempo de resposta dê pistas
export const sameSecret = async (a, b) => {
    const [x, y] = await Promise.all([a, b].map(async v => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(v)))));
    return x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) === 0;
};

// =========================================
// LIMITE DE TENTATIVAS
// =========================================
export const clientAddress = (request) => {
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    // Em IPv6 uma pessoa controla milhões de endereços: conta a rede inteira
    return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
};

export const isBlocked = async (env, db, name, who, max) => {
    const id = await hashFor(env, `limite:${name}`, who);
    const row = await db.prepare('SELECT count, reset_at FROM limits WHERE id = ?').bind(id).first();
    return Boolean(row && row.reset_at > Date.now() && row.count >= max);
};

export const countHit = async (env, db, name, who, minutes) => {
    const id = await hashFor(env, `limite:${name}`, who);
    const now = Date.now();
    const row = await db.prepare(`INSERT INTO limits (id, count, reset_at) VALUES (?1, 1, ?2)
        ON CONFLICT (id) DO UPDATE SET
            count = CASE WHEN reset_at <= ?3 THEN 1 ELSE count + 1 END,
            reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END
        RETURNING count`).bind(id, now + minutes * 60000, now).first();
    if (Math.random() < 0.02) await db.prepare('DELETE FROM limits WHERE reset_at <= ?').bind(now).run();
    return row.count;
};

// Quem já passou do limite só gera uma leitura, para um ataque não gastar a cota de gravação
export const overLimit = async (env, db, name, who, max, minutes) =>
    await isBlocked(env, db, name, who, max) || await countHit(env, db, name, who, minutes) > max;

export const TOO_MANY = 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';

// =========================================
// DREVIK — CONTA DE SERVIÇO DO GOOGLE
// Pede ao Firebase o link de senha nova, para a loja mandar no próprio e-mail.
// GOOGLE_CONTA_SERVICO guarda o arquivo JSON inteiro da chave.
// =========================================
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/identitytoolkit';

const base64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encodeJson = (value) => base64Url(new TextEncoder().encode(JSON.stringify(value)));

export const hasServiceAccount = (env) => Boolean(env.GOOGLE_CONTA_SERVICO);

const readAccount = (env) => {
    const account = JSON.parse(env.GOOGLE_CONTA_SERVICO);
    if (!account.client_email || !account.private_key || !/^[a-z0-9-]+$/.test(account.project_id)) throw new Error('conta de serviço incompleta');
    return account;
};

const signToken = async ({ client_email: email, private_key: pem }) => {
    const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\\n|\s/g, '')), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const now = Math.floor(Date.now() / 1000);
    const content = `${encodeJson({ alg: 'RS256', typ: 'JWT' })}.${encodeJson({ iss: email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(content));
    return `${content}.${base64Url(new Uint8Array(signature))}`;
};

// O acesso vale 1 hora. Fica na memória para não assinar a cada pedido.
let access = null;
const accessToken = async (account) => {
    if (access?.email === account.client_email && access.until > Date.now()) return access.token;
    const response = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: await signToken(account) }).toString(),
        signal: AbortSignal.timeout(8000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.access_token) throw new Error(`Google recusou a conta de serviço: ${response.status}`);
    access = { email: account.client_email, token: data.access_token, until: Date.now() + 50 * 60000 };
    return access.token;
};

// Motivo da recusa para o registro, sem e-mail nem endereço
const reasonOf = (data) => String(data.error?.message || 'sem motivo').replace(/\S*(@|:\/\/)\S*/g, '…').slice(0, 200);

// { code } com o código do link, {} se não houver conta com esse e-mail, ou erro se a chave não funcionar
export const passwordCode = async (env, email) => {
    const account = readAccount(env);
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${account.project_id}/accounts:sendOobCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken(account)}` },
        body: JSON.stringify({ requestType: 'PASSWORD_RESET', email, returnOobLink: true }),
        signal: AbortSignal.timeout(8000)
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
        const code = data.oobCode || (data.oobLink && new URL(data.oobLink).searchParams.get('oobCode'));
        return code ? { code } : {};
    }
    if (/^EMAIL_NOT_FOUND/.test(data.error?.message)) return {};
    if (response.status === 401) access = null;
    throw new Error(`Firebase não gerou o link: ${response.status} ${reasonOf(data)}`);
};

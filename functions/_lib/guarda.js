// =========================================
// DREVIK — PORTA DO PAINEL
// Errar a senha oito vezes bloqueia o endereço por 30 minutos, mesmo com a senha certa depois
// =========================================
import { TOO_MANY, clientAddress, countHit, isBlocked, refuse, sameSecret } from './base.js';

const MAX_WRONG = 8;
export const NOT_READY = 'Falta configurar o banco ou uma das chaves na Cloudflare.';

export const guard = async (request, env, db) => {
    const ip = clientAddress(request);
    if (await isBlocked(env, db, 'painel', ip, MAX_WRONG)) return refuse(TOO_MANY, 429);
    let password = '';
    try {
        password = decodeURIComponent((request.headers.get('Authorization') || '').replace(/^Bearer /, ''));
    } catch { /* senha ilegível conta como errada */ }
    if (await sameSecret(password, env.PAINEL_SENHA)) return null;
    await countHit(env, db, 'painel', ip, 30);
    return refuse('Senha incorreta.', 401);
};

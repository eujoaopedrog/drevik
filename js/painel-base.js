// =========================================
// DREVIK — PAINEL: FUNÇÕES COMUNS
// =========================================
export const DAY = 24 * 60 * 60 * 1000;
export const money = (value) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
export const dayStart = (time) => new Date(time).setHours(0, 0, 0, 0);
// Nome, endereço e observação são escritos pelo cliente: nunca entram na página como HTML
export const safe = (value) => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// O endereço do CEP termina em "Cidade/UF". Sem ele, vale a região do frete.
export const cityOf = ({ city, cep }) => {
    const last = String(city || '').split(',').at(-1).trim();
    if (/^[^/]{2,}\/[A-Z]{2}$/.test(last)) return last;
    const zone = globalThis.DREVIK_CATALOG.findShipping(cep)?.name;
    return zone ? `Sem cidade (${zone})` : 'Cidade não informada';
};

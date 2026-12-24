// =========================================
// DREVIK — PAINEL: FUNÇÕES COMUNS
// =========================================
export const DAY = 24 * 60 * 60 * 1000;
export const money = (value) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
export const dayStart = (time) => new Date(time).setHours(0, 0, 0, 0);
export const $ = (selector) => document.querySelector(selector);
export const shortDate = (time) => new Date(time).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
export const isPaid = (order) => order.payment === 'pago';
export const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);
// Foto pequena de uma peça, seja da pasta img/ ou enviada pelo painel
export const thumb = (product) => {
    const photo = product?.images?.[product.printSide] || product?.images?.frente || product?.images?.costas;
    return photo ? photo.src.replace('/colecao/', '/colecao/560/') : '';
};

// O apóstrofo impede que um nome começado em "=" vire fórmula no Excel
const cell = (value) => {
    const text = String(value ?? '');
    return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};
export const downloadSheet = (name, rows) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\ufeff${rows.map(row => row.map(cell).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    link.download = `${name}-drevik-${new Date().toLocaleDateString('sv-SE')}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
export const decimal = (value) => value.toFixed(2).replace('.', ',');
// "1.234,50", "1234.5" e "1234,5" viram o mesmo número
export const readNumber = (value) => {
    const text = String(value ?? '').replace(/[^\d.,-]/g, '');
    return text ? Number(text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text) : 0;
};
// Datas dos formulários, no horário de quem está usando o painel
export const toInputTime = (time) => (time ? new Date(time - new Date(time).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
export const fromInputTime = (value) => (value ? new Date(value).getTime() : null);

// Nome, endereço e observação são escritos pelo cliente: nunca entram na página como HTML
export const safe = (value) => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// O endereço do CEP termina em "Cidade/UF". Sem ele, vale a região do frete.
export const cityOf = ({ city, cep }) => {
    const last = String(city || '').split(',').at(-1).trim();
    if (/^[^/]{2,}\/[A-Z]{2}$/.test(last)) return last;
    const zone = globalThis.DREVIK_CATALOG.findShipping(cep)?.name;
    return zone ? `Sem cidade (${zone})` : 'Cidade não informada';
};

// =========================================
// DREVIK — E-MAILS DA LOJA (Resend)
// Sem RESEND_API_KEY, o Firebase continua enviando o e-mail padrão dele.
// =========================================
import { text } from './base.js';

const SITE = 'https://drevik.com.br';
const SENDER = 'DREVIK <conta@drevik.com.br>';
const REPLY_TO = 'contato@drevik.com';

export const hasEmail = (env) => Boolean(env.RESEND_API_KEY);

const escapeHtml = (value) => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// O nome vem de quem preenche o cadastro. Só entra se for mesmo um nome,
// para ninguém usar a loja para mandar recado ou link a outra pessoa.
export const firstName = (name) => {
    const first = text(name, 80).split(' ')[0];
    return /^\p{L}[\p{L}'’-]{1,19}$/u.test(first) ? first : '';
};

// Programas de e-mail só entendem tabelas e estilo dentro de cada elemento
export const emailHtml = ({ preview, title, lead, rows, button, link, note }) => {
    const font = 'font-family:Archivo,\'Helvetica Neue\',Helvetica,Arial,sans-serif;';
    const href = escapeHtml(link);
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0b0b0a;">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0b0b0a" style="background-color:#0b0b0a;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 0 28px;"><a href="${SITE}/"><img src="${SITE}/img/email/logo.png" width="68" height="38" alt="DREVIK" style="display:block;border:0;color:#ece8df;${font}font-size:20px;"></a></td></tr>
<tr><td style="padding:0 0 18px;${font}font-size:38px;line-height:38px;font-weight:700;letter-spacing:-1.5px;text-transform:uppercase;color:#ece8df;">${escapeHtml(title)}</td></tr>
<tr><td style="padding:0 0 28px;${font}font-size:17px;line-height:27px;color:#ece8df;">${escapeHtml(lead)}</td></tr>
<tr><td style="padding:0 0 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#e8b14a" style="background-color:#e8b14a;"><a href="${href}" style="display:block;padding:18px 24px;${font}font-size:17px;line-height:22px;font-weight:700;color:#0b0b0a;text-decoration:none;">${escapeHtml(button)}</a></td></tr></table></td></tr>
${rows ? `<tr><td style="padding:0 0 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map(([name, value]) => `<tr><td style="padding:10px 12px 10px 0;border-top:1px dashed #6b5527;${font}font-size:15px;line-height:22px;color:#ece8df;">${escapeHtml(name)}</td><td align="right" style="padding:10px 0;border-top:1px dashed #6b5527;${font}font-size:15px;line-height:22px;color:#ece8df;white-space:nowrap;">${escapeHtml(value)}</td></tr>`).join('')}</table></td></tr>` : `<tr><td style="padding:0 0 28px;"><a href="${SITE}/shop.html"><img src="${SITE}/img/email/the-process.jpg" width="560" alt="Camiseta The Process, da DREVIK" style="display:block;width:100%;max-width:560px;height:auto;border:0;"></a></td></tr>`}
<tr><td style="padding:0 0 20px;${font}font-size:15px;line-height:24px;color:#bdb9b1;">${escapeHtml(note)}</td></tr>
<tr><td style="padding:0 0 24px;${font}font-size:13px;line-height:20px;color:#bdb9b1;word-break:break-all;">O botão não abriu? Copie este endereço no navegador:<br><a href="${href}" style="color:#e8b14a;">${href}</a></td></tr>
<tr><td style="padding:20px 0 0;border-top:1px solid #35342f;${font}font-size:13px;line-height:20px;color:#bdb9b1;">DREVIK, <a href="${SITE}/" style="color:#bdb9b1;">drevik.com.br</a></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
};

// Avisos de pedido, estoque e avaliação: o mesmo conteúdo em HTML e em texto
export const emailMessage = ({ subject, ...content }) => ({
    subject,
    html: emailHtml({ preview: content.lead, ...content }),
    text: [content.title, content.lead, ...(content.rows ? [content.rows.map(row => row.join(': ')).join('\n')] : []), content.link, content.note, 'DREVIK, drevik.com.br'].join('\n\n')
});

export const confirmEmail = ({ name, link }) => {
    const first = firstName(name);
    const content = {
        preview: 'Falta um clique para ativar sua conta na DREVIK.',
        title: 'Confirme seu e-mail',
        lead: `${first ? `Oi, ${first}. ` : ''}Falta só um clique para ativar sua conta na DREVIK, acompanhar seus pedidos e juntar pontos.`,
        button: 'Confirmar meu e-mail',
        link,
        note: 'O link vale por 3 dias. Não criou uma conta na DREVIK? É só ignorar este e-mail.'
    };
    return {
        subject: 'Confirme seu e-mail na DREVIK',
        html: emailHtml(content),
        text: `${content.title}\n\n${content.lead}\n\n${link}\n\n${content.note}\n\nDREVIK, drevik.com.br`
    };
};

export const passwordEmail = ({ link }) => {
    const content = {
        preview: 'Crie outra senha para a sua conta na DREVIK.',
        title: 'Crie outra senha',
        lead: 'Recebemos um pedido para trocar a senha da sua conta na DREVIK. Clique no botão para criar outra.',
        button: 'Criar outra senha',
        link,
        note: 'O link vale por 1 hora. Não foi você? É só ignorar este e-mail: sua senha continua a mesma.'
    };
    return {
        subject: 'Crie outra senha para a sua conta na DREVIK',
        html: emailHtml(content),
        text: `${content.title}\n\n${content.lead}\n\n${link}\n\n${content.note}\n\nDREVIK, drevik.com.br`
    };
};

// Devolve false se o envio falhar, para quem chamou usar o e-mail do Firebase
export const sendEmail = async (env, to, message) => {
    try {
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: SENDER, to: [to], reply_to: REPLY_TO, ...message }),
            signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) console.error('Resend respondeu', response.status);
        return response.ok;
    } catch (error) {
        console.error('Resend não respondeu', error.name);
        return false;
    }
};

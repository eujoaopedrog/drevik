// =========================================
// DREVIK — AVALIAR A COMPRA
// A chave vem depois do # no link do e-mail ou de Meus pedidos: ela não vai para o servidor
// na abertura da página, só quando a pessoa consulta e envia.
// Usa as funções de script.js ($, escapeHTML, findProduct, smallPhoto).
// =========================================
(() => {
    const key = window.location.hash.slice(1);
    const page = $('#review-page');
    const notice = $('#review-notice');
    const box = $('#review-forms');

    const send = async (url, body, type) => {
        const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': type }, body });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Não deu para enviar agora. Tente de novo em alguns minutos.');
        return data;
    };
    const post = (body) => send('/api/avaliacao', JSON.stringify({ key, ...body }), 'application/json');

    // A foto é reduzida aqui: sobe rápido e perde o local e os dados do aparelho
    const sendPhoto = async (file) => {
        const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('Não deu para abrir esta foto. Use JPG, PNG ou WebP.'); });
        const scale = Math.min(1, 1000 / Math.max(picture.width, picture.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(picture.width * scale);
        canvas.height = Math.round(picture.height * scale);
        canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
        const id = [...crypto.getRandomValues(new Uint8Array(12))].map(value => value.toString(16).padStart(2, '0')).join('');
        for (const quality of [0.82, 0.6, 0.4]) {
            const data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
            if (data.length > 480 * 1024) continue;
            await send(`/api/foto?id=${id}&tamanho=avaliacao&chave=${encodeURIComponent(key)}`, data, 'text/plain');
            return id;
        }
        throw new Error('A foto ficou grande demais. Tente outra.');
    };

    const choices = (name, legend, options) => `<fieldset><legend>${legend}</legend><div class="review-choice">${options.map(([value, label]) =>
        `<label><input type="radio" name="${name}" value="${value}" required><span>${label}</span></label>`).join('')}</div></fieldset>`;
    const formHTML = ({ id, name, size, done }) => {
        const product = findProduct(id);
        const photo = product ? `<img src="${smallPhoto(product.images[product.printSide].src)}" alt="">` : '';
        const head = `<header>${photo}<div><h2>${escapeHTML(name)}</h2><p>Tamanho ${escapeHTML(size)}</p></div></header>`;
        return done ? `<section class="review-form">${head}<p>Você já avaliou esta peça. Obrigado.</p></section>` : `
            <form class="review-form" data-id="${escapeHTML(id)}" novalidate>${head}
                ${choices('rating', 'Sua nota, de 1 a 5', [1, 2, 3, 4, 5].map(value => [value, value]))}
                ${choices('fit', 'Como vestiu', [['pequeno', 'Ficou pequena'], ['certo', 'Vestiu certo'], ['grande', 'Ficou grande']])}
                <label class="pay-field"><span>Conte mais, se quiser</span><textarea name="body" rows="4" maxlength="600" placeholder="Tecido, caimento, sua altura"></textarea></label>
                <label class="pay-field"><span>Uma foto usando, se quiser. Ela aparece na página da peça.</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
                <p class="pay-error" role="alert"></p>
                <button type="submit" class="btn btn-primary">Enviar avaliação</button>
            </form>`;
    };

    box.addEventListener('input', ({ target }) => { target.closest('form').querySelector('.pay-error').textContent = ''; });
    box.addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.target;
        const { rating, fit, body } = Object.fromEntries(new FormData(form));
        const error = form.querySelector('.pay-error');
        const button = form.querySelector('[type="submit"]');
        error.textContent = !rating ? 'Escolha uma nota de 1 a 5.' : !fit ? 'Diga como a peça vestiu.' : '';
        if (error.textContent) return;
        button.disabled = true;
        button.textContent = 'Enviando...';
        try {
            const [file] = form.elements.photo.files;
            await post({ id: form.dataset.id, rating: Number(rating), fit, body, ...(file ? { photo: await sendPhoto(file) } : {}) });
            const thanks = document.createElement('section');
            thanks.className = 'review-form';
            thanks.tabIndex = -1;
            thanks.innerHTML = `${form.querySelector('header').outerHTML}<p>Recebemos. Obrigado por contar.</p>`;
            form.replaceWith(thanks);
            thanks.focus();
        } catch (problem) {
            error.textContent = problem instanceof TypeError ? 'Confira a internet e tente de novo.' : problem.message;
            button.disabled = false;
            button.textContent = 'Enviar avaliação';
        }
    });

    (async () => {
        try {
            if (!key) throw new Error('Abra esta página pelo link do e-mail ou por Meus pedidos.');
            const { name, items } = await post({});
            notice.textContent = `${name ? `${name}, sua` : 'Sua'} opinião ajuda quem está escolhendo o tamanho.`;
            box.innerHTML = items.map(formHTML).join('');
        } catch (error) {
            notice.innerHTML = `${escapeHTML(error instanceof TypeError ? 'Confira a internet e tente de novo.' : error.message)} <a href="pedidos.html">Ver meus pedidos</a>`;
        }
        page.removeAttribute('aria-busy');
    })();
})();

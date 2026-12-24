// =========================================
// DREVIK — PAINEL: PEÇAS
// Criar, editar, ordenar, ocultar e excluir. As fotos são preparadas aqui no navegador,
// nos mesmos tamanhos das fotos da loja, e só depois sobem.
// =========================================
import { $, fromInputTime, money, readNumber, safe, thumb, toInputTime } from './painel-base.js?v=23';

const SLOTS = { frente: 'Frente, no modelo', costas: 'Costas, no modelo', frenteFlat: 'Frente, só a peça', costasFlat: 'Costas, só a peça' };
const VARIANTS = [['colecao', 1000, 0.86], ['colecao-560', 560, 0.84], ['galeria-160', 160, 0.8], ['galeria-1200', 1200, 0.86], ['galeria-2000', 2000, 0.84]];
const MAX_LETTERS = 1250 * 1024;
const PARAGRAPH = '\n\n';
let ctx;
let draft = null;

const statusOf = (product) => {
    if (!product.active) return ['Oculta', 'off'];
    if (product.launchAt > Date.now()) return [`Entra na loja em ${new Date(product.launchAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`, 'wait'];
    if (product.isSoldOut) return ['Esgotada', 'out'];
    return ['Na loja', 'on'];
};

export const renderProducts = () => {
    const { products } = ctx.getStore();
    $('#panel-products-view').innerHTML = `
        <div class="view-bar"><p class="soft">A ordem daqui é a ordem da loja.</p><button type="button" class="btn btn-primary" data-new-product>Nova peça</button></div>
        <ul class="pieces">${products.map((product, i) => {
            const [status, tone] = statusOf(product);
            const counted = Object.values(product.stock);
            const left = counted.reduce((total, { quantity, held }) => total + Math.max(0, quantity - held), 0);
            const margin = product.cost ? Math.round((1 - product.cost / product.price) * 100) : null;
            return `<li data-id="${product.id}">
                <div class="piece-move"><button type="button" data-move="-1" aria-label="Subir ${safe(product.name)}" ${i ? '' : 'disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 10l5-5 5 5"/></svg></button><button type="button" data-move="1" aria-label="Descer ${safe(product.name)}" ${i < products.length - 1 ? '' : 'disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg></button></div>
                <button type="button" class="piece-photo" data-edit="${product.id}" aria-label="Editar ${safe(product.name)}">${thumb(product) ? `<img src="${safe(thumb(product))}" alt="" loading="lazy">` : '<span>Sem foto</span>'}</button>
                <div class="piece-main"><h2>${safe(product.name)}</h2><p class="state state-${tone}">${status}</p></div>
                <dl>
                    <div><dt>Preço</dt><dd>${money(product.price)}${product.oldPrice ? ` <s>${money(product.oldPrice)}</s>` : ''}</dd></div>
                    <div><dt>Margem</dt><dd>${margin === null ? 'sem custo' : `${margin}%`}</dd></div>
                    <div><dt>Estoque</dt><dd>${counted.length ? left : 'livre'}</dd></div>
                    <div><dt>Nota</dt><dd>${product.reviews ? `${String(product.reviews.average).replace('.', ',')} (${product.reviews.count})` : 'sem notas'}</dd></div>
                </dl>
                <div class="piece-actions">
                    <button type="button" class="filter-btn" data-edit="${product.id}">Editar</button>
                    <button type="button" class="filter-btn" data-show="${product.active ? 0 : 1}">${product.active ? 'Ocultar' : 'Mostrar'}</button>
                    <button type="button" class="filter-btn" data-copy>Duplicar</button>
                    <button type="button" class="filter-btn" data-drop>Excluir</button>
                </div>
            </li>`;
        }).join('')}</ul>`;
};

// =========================================
// FOTO: recorte 4 por 5, cor da parede e os cinco tamanhos
// =========================================
const loadPicture = async (file) => {
    try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        throw new Error('Não deu para abrir esta foto. Use JPG, PNG ou WebP.');
    }
};

const draw = (picture, width) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.round(width * 1.25);
    const scale = Math.max(canvas.width / picture.width, canvas.height / picture.height);
    const pen = canvas.getContext('2d');
    // PNG recortado, sem fundo, fica sobre branco
    pen.fillStyle = '#ffffff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, (canvas.width - picture.width * scale) / 2, (canvas.height - picture.height * scale) / 2, picture.width * scale, picture.height * scale);
    return canvas;
};

// Topo, meio e pé de cada borda: a página da peça continua a mesma parede da foto
const wallOf = (picture) => {
    const canvas = draw(picture, 160);
    const pen = canvas.getContext('2d');
    return [0, 156].flatMap(x => [0, 96, 190].map(y => {
        const { data } = pen.getImageData(x, y, 4, 10);
        const mean = [0, 1, 2].map(c => Math.round(data.filter((_, i) => i % 4 === c).reduce((a, b) => a + b, 0) / (data.length / 4)));
        return `#${mean.map(value => value.toString(16).padStart(2, '0')).join('')}`;
    }));
};

const encode = async (canvas, quality) => {
    for (let level = quality; level > 0.3; level -= 0.12) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', level))
            .then(result => (result?.type === 'image/webp' ? result : new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', level))));
        const text = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = () => reject(new Error('Não deu para preparar esta foto.'));
            reader.readAsDataURL(blob);
        });
        if (text.length < MAX_LETTERS) return text;
    }
    throw new Error('A foto ficou grande demais. Tente outra.');
};

const upload = async (picture, onStep) => {
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map(value => value.toString(16).padStart(2, '0')).join('');
    for (const [i, [variant, width, quality]] of VARIANTS.entries()) {
        onStep(i / VARIANTS.length);
        const response = await fetch(`/api/foto?id=${id}&tamanho=${variant}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${encodeURIComponent(ctx.getPassword())}`, 'Content-Type': 'text/plain' },
            body: await encode(draw(picture, width), quality)
        });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'A foto não subiu. Tente de novo.');
    }
    return `foto/colecao/${id}.webp`;
};

// =========================================
// FICHA DA PEÇA
// =========================================
const field = (label, input, note = '') => `<label>${label}${input}${note ? `<small>${note}</small>` : ''}</label>`;
const slotHTML = (slot) => {
    const photo = draft.images[slot];
    const src = photo && (photo.preview || photo.src.replace('/colecao/', '/colecao/560/'));
    return `<div class="slot" data-slot="${slot}">
        <div class="slot-frame">${photo ? `<img src="${safe(src)}" alt=""><i style="left:${photo.estampa[0] * 100}%;top:${photo.estampa[1] * 100}%"></i>` : ''}<p></p></div>
        <label class="slot-pick"><input type="file" accept="image/jpeg,image/png,image/webp" data-file="${slot}"><span>${photo ? 'Trocar foto' : 'Escolher foto'}</span></label>
        <small>${SLOTS[slot]}${['frente', 'costas'].includes(slot) ? '' : ', opcional'}</small>
    </div>`;
};
const colorHTML = ({ name = '', hex = '#111111' } = {}) => `<div class="color-row"><input type="color" name="colorHex" value="${hex}" aria-label="Cor"><input name="colorName" maxlength="30" placeholder="Preto" value="${safe(name)}" aria-label="Nome da cor"><button type="button" class="filter-btn" data-color-drop>Tirar</button></div>`;
const check = (name, label, on) => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> <span>${label}</span></label>`;

const openEditor = (product) => {
    const { sizes } = ctx.getStore();
    draft = structuredClone(product || { name: '', basePrice: 0, category: 'oversized', printSide: 'costas', colors: [{ name: 'Preto', hex: '#111111' }], sizes: ['P', 'M', 'G', 'GG'], images: {}, active: true, home: true, isNew: true });
    draft.images ||= {};
    const sheet = $('#sheet');
    const value = (name) => safe(draft[name] ?? '');
    sheet.innerHTML = `<form id="product-form" novalidate>
        <header><h2 id="sheet-title">${draft.id ? value('name') : 'Nova peça'}</h2><button type="button" class="filter-btn" data-close>Fechar</button></header>
        <div class="sheet-body">
            <fieldset><legend>Fotos</legend>
                <p class="soft">A loja recorta em 4 por 5. Toque no centro da estampa: é para lá que o zoom da loja vai.</p>
                <div class="slots">${Object.keys(SLOTS).map(slotHTML).join('')}</div>
            </fieldset>
            <fieldset><legend>Peça</legend>
                <div class="fields">
                    ${field('Nome', `<input name="name" maxlength="60" required value="${value('name')}">`)}
                    ${field('Frase curta', `<input name="tagline" maxlength="80" value="${value('tagline')}">`)}
                    ${field('Modelagem', `<select name="category"><option value="oversized">Oversized</option><option value="regular" ${draft.category === 'regular' ? 'selected' : ''}>Regular</option></select>`)}
                    ${field('Lado da estampa principal', `<select name="printSide"><option value="costas">Costas</option><option value="frente" ${draft.printSide === 'frente' ? 'selected' : ''}>Frente</option></select>`)}
                </div>
                <div class="chips" role="group" aria-label="Tamanhos à venda">${sizes.map(size => `<label><input type="checkbox" name="sizes" value="${size}" ${draft.sizes.includes(size) ? 'checked' : ''}><span>${size}</span></label>`).join('')}</div>
                <div class="colors">${draft.colors.map(colorHTML).join('')}</div>
                <button type="button" class="link" data-color-add>Mais uma cor</button>
            </fieldset>
            <fieldset><legend>Preço</legend>
                <div class="fields">
                    ${field('Preço', `<input name="price" inputmode="decimal" required value="${draft.basePrice ? String(draft.basePrice.toFixed(2)).replace('.', ',') : ''}">`)}
                    ${field('Preço antigo, riscado', `<input name="oldPrice" inputmode="decimal" value="${draft.baseOldPrice ? String(draft.baseOldPrice.toFixed(2)).replace('.', ',') : ''}">`, 'Só use um preço que já foi cobrado.')}
                    ${field('Custo da peça', `<input name="cost" inputmode="decimal" value="${draft.cost ? String(draft.cost.toFixed(2)).replace('.', ',') : ''}">`, 'Só você vê.')}
                </div>
                <p class="advice" id="margin"></p>
                <details ${draft.promo ? 'open' : ''}><summary>Promoção com data para começar e acabar</summary><div class="fields">
                    ${field('Preço na promoção', `<input name="promoPrice" inputmode="decimal" value="${draft.promo ? String(draft.promo.price.toFixed(2)).replace('.', ',') : ''}">`)}
                    ${field('Começa', `<input type="datetime-local" name="promoFrom" value="${toInputTime(draft.promo?.from)}">`)}
                    ${field('Acaba', `<input type="datetime-local" name="promoUntil" value="${toInputTime(draft.promo?.until)}">`)}
                </div></details>
            </fieldset>
            <fieldset><legend>Texto da página</legend>
                <div class="fields">
                    ${field('Etapa da coleção', `<input name="step" maxlength="24" placeholder="Começar" value="${value('step')}">`)}
                    ${field('Modelo da foto', `<input name="model" maxlength="120" placeholder="1,80 m, veste G" value="${value('model')}">`)}
                </div>
                ${field('Resumo', `<textarea name="story" rows="2" maxlength="240">${value('story')}</textarea>`)}
                ${field('Descrição', `<textarea name="description" rows="8" maxlength="6000">${safe((draft.description || []).join(PARAGRAPH))}</textarea>`, 'Uma linha em branco separa os parágrafos.')}
                <div class="fields">
                    ${field('Detalhes', `<textarea name="details" rows="4">${safe((draft.details || []).join('\n'))}</textarea>`, 'Um por linha.')}
                    ${field('Tecido e cuidados', `<textarea name="fabric" rows="4" placeholder="Composição, gramatura e como lavar">${safe((draft.fabric || []).join('\n'))}</textarea>`, 'Um por linha.')}
                </div>
            </fieldset>
            <fieldset><legend>Na loja</legend>
                ${check('active', 'Mostrar na loja', draft.active)}
                ${check('home', 'Mostrar na página inicial', draft.home)}
                ${check('isNew', 'Marcar como novidade', draft.isNew)}
                ${check('isSoldOut', 'Marcar como esgotada, mesmo com estoque', draft.baseSoldOut)}
                <div class="fields">${field('Lançar em uma data', `<input type="datetime-local" name="launchAt" value="${toInputTime(draft.launchAt)}">`, 'Até lá, ninguém vê a peça.')}</div>
            </fieldset>
        </div>
        <footer><p id="product-error" role="alert"></p><button type="submit" class="btn btn-primary">${draft.id ? 'Salvar peça' : 'Criar peça'}</button></footer>
    </form>`;
    sheet.showModal();
    sheet.querySelector('.sheet-body').scrollTop = 0;
    showMargin();
};

const showMargin = () => {
    const form = $('#product-form');
    const [price, cost] = [form.elements.price.value, form.elements.cost.value].map(readNumber);
    const fee = ctx.getStore().shop.feePercent || 0;
    const left = price - cost - price * fee / 100;
    $('#margin').textContent = price && cost ? `Sobram ${money(left)} por peça, ${Math.round(left / price * 100)}% do preço${fee ? `, já sem a taxa de ${String(fee).replace('.', ',')}%` : ''}.` : 'Com o custo preenchido, o lucro de cada peça aparece aqui.';
};

const pickPhoto = async (input) => {
    const slot = input.dataset.file;
    const [file] = input.files;
    const box = input.closest('.slot');
    if (!file) return;
    const say = box.querySelector('.slot-frame p');
    $('#sheet').dataset.busy = Number($('#sheet').dataset.busy || 0) + 1;
    const owner = draft;
    try {
        say.textContent = 'Preparando...';
        const picture = await loadPicture(file);
        if (picture.width < 800) throw new Error('Esta foto é pequena. Use uma com 1200 pixels de largura ou mais.');
        const src = await upload(picture, part => { say.textContent = `Enviando ${Math.round(part * 100)}%`; });
        // A ficha pode ter sido fechada durante o envio
        if (owner !== draft) return;
        draft.images[slot] = { src, preview: draw(picture, 320).toDataURL('image/jpeg', 0.8), fundo: wallOf(picture), estampa: draft.images[slot]?.estampa || [0.5, slot.startsWith('costas') ? 0.45 : 0.4, 0.33] };
        box.outerHTML = slotHTML(slot);
    } catch (error) {
        say.textContent = error.message;
    } finally {
        $('#sheet').dataset.busy = Number($('#sheet').dataset.busy) - 1;
    }
};

const lines = (value, by = '\n') => value.split(by).map(line => line.trim()).filter(Boolean);
const readForm = (form) => {
    const data = Object.fromEntries(new FormData(form));
    const promoPrice = readNumber(data.promoPrice);
    return {
        id: draft.id, ink: draft.ink, name: data.name, tagline: data.tagline, category: data.category, printSide: data.printSide, step: data.step, model: data.model, story: data.story,
        price: readNumber(data.price), oldPrice: readNumber(data.oldPrice) || null, cost: readNumber(data.cost),
        promo: promoPrice ? { price: promoPrice, from: fromInputTime(data.promoFrom), until: fromInputTime(data.promoUntil) } : null,
        description: lines(data.description, /\n\s*\n/), details: lines(data.details), fabric: lines(data.fabric),
        sizes: new FormData(form).getAll('sizes'),
        colors: [...form.querySelectorAll('.color-row')].map(row => ({ hex: row.querySelector('[type="color"]').value, name: row.querySelector('[name="colorName"]').value })),
        images: Object.fromEntries(Object.entries(draft.images).map(([slot, { src, alt, fundo, estampa }]) => [slot, { src, alt, fundo, estampa }])),
        launchAt: fromInputTime(data.launchAt),
        ...Object.fromEntries(['active', 'home', 'isNew', 'isSoldOut'].map(name => [name, form.elements[name].checked]))
    };
};

export const setupProducts = (shared) => {
    ctx = shared;
    const act = async (body, done) => {
        try {
            await ctx.manage(body);
            await ctx.load();
            ctx.say(done);
        } catch (error) {
            ctx.say(error.message);
        }
    };
    $('#panel-products-view').addEventListener('click', async (event) => {
        const { target } = event;
        const { products } = ctx.getStore();
        if (target.closest('[data-new-product]')) { openEditor(); return; }
        const id = target.closest('[data-id]')?.dataset.id;
        const product = products.find(item => item.id === id);
        if (!product) return;
        if (target.closest('[data-edit]')) openEditor(product);
        const show = target.closest('[data-show]');
        if (show) act({ action: 'show', id, active: show.dataset.show === '1' }, show.dataset.show === '1' ? `${product.name} está na loja.` : `${product.name} saiu da loja.`);
        const move = target.closest('[data-move]');
        if (move) {
            const ids = products.map(item => item.id);
            const from = ids.indexOf(id);
            ids.splice(from + Number(move.dataset.move), 0, ids.splice(from, 1)[0]);
            act({ action: 'order', ids }, 'Ordem salva.');
        }
        if (target.closest('[data-copy]')) {
            const { id: _, slug, ink, stock, seed, ...rest } = product;
            openEditor({ ...rest, name: `${product.name} 2`, active: false });
        }
        if (target.closest('[data-drop]') && await ctx.confirmAction({
            title: `Excluir ${product.name}?`,
            text: 'Ela sai da loja com o estoque e a lista de aviso. Os pedidos já feitos continuam guardados. Se quiser só tirar por um tempo, use Ocultar.',
            yes: 'Excluir', no: 'Manter'
        })) act({ action: 'remove', id }, `${product.name} foi excluída.`);
    });

    const sheet = $('#sheet');
    const close = async () => {
        if (sheet.querySelector('[data-dirty]') && !await ctx.confirmAction({ title: 'Sair sem salvar?', text: 'O que você mudou nesta ficha será perdido.', yes: 'Sair', no: 'Continuar editando' })) return;
        draft = null;
        sheet.close();
    };
    sheet.addEventListener('cancel', (event) => { if (event.target === sheet) { event.preventDefault(); close(); } });
    sheet.addEventListener('input', (event) => {
        const form = event.target.closest('form');
        form.dataset.dirty = '';
        form.querySelector('[role="alert"]').textContent = '';
        if (form.id === 'product-form') showMargin();
    });
    sheet.addEventListener('change', (event) => { if (event.target.dataset.file) pickPhoto(event.target); });
    // Arrastar a foto para o quadro também vale
    sheet.addEventListener('dragover', (event) => { if (event.target.closest('.slot')) event.preventDefault(); });
    sheet.addEventListener('drop', (event) => {
        const slot = event.target.closest('.slot');
        if (!slot || !event.dataTransfer.files.length) return;
        event.preventDefault();
        const input = slot.querySelector('[type="file"]');
        input.files = event.dataTransfer.files;
        sheet.querySelector('form').dataset.dirty = '';
        pickPhoto(input);
    });
    sheet.addEventListener('click', (event) => {
        const { target } = event;
        if (target.closest('[data-close]')) close();
        if (target.closest('[data-color-add]')) sheet.querySelector('.colors').insertAdjacentHTML('beforeend', colorHTML());
        if (target.closest('[data-color-drop]')) target.closest('.color-row').remove();
        const frame = target.closest('.slot-frame');
        const photo = frame && draft?.images[frame.closest('.slot').dataset.slot];
        if (photo) {
            const area = frame.getBoundingClientRect();
            photo.estampa = [(event.clientX - area.left) / area.width, (event.clientY - area.top) / area.height, photo.estampa[2]].map(value => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000);
            Object.assign(frame.querySelector('i').style, { left: `${photo.estampa[0] * 100}%`, top: `${photo.estampa[1] * 100}%` });
            sheet.querySelector('form').dataset.dirty = '';
        }
    });
    sheet.addEventListener('submit', async (event) => {
        if (event.target.id !== 'product-form') return;
        event.preventDefault();
        const form = event.target;
        const error = $('#product-error');
        if (Number(sheet.dataset.busy)) { error.textContent = 'Espere as fotos terminarem de subir.'; return; }
        const button = form.querySelector('[type="submit"]');
        button.disabled = true;
        error.textContent = '';
        try {
            const product = readForm(form);
            await ctx.manage({ action: 'product', product });
            draft = null;
            sheet.close();
            await ctx.load();
            ctx.say(product.active ? `${product.name} salva. A loja já mostra a mudança.` : `${product.name} salva, ainda oculta.`);
        } catch (problem) {
            error.textContent = problem.message;
            button.disabled = false;
        }
    });
};

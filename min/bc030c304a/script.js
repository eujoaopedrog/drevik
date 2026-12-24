const WHATSAPP_NUMBER="554199463742",FREE_SHIPPING_MIN=STORE.freeShippingMin,MAX_INSTALLMENTS=STORE.maxInstallments,formatPrice=e=>`R$ ${e.toFixed(2).replace(".",",")}`,$=e=>document.querySelector(e),$$=e=>document.querySelectorAll(e),whatsappUrl=e=>`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(e)}`,escapeHTML=e=>String(e??"").replace(/[&<>"']/g,t=>`&#${t.charCodeAt(0)};`),findProduct=e=>PRODUCTS.find(t=>t.id===e),colors0IsDark=e=>{const[t,a,o]=e.colors[0].hex.match(/\w\w/g).map(n=>parseInt(n,16));return t*.3+a*.59+o*.11<110},SHOP=window.DREVIK_SHOP||{},wholePrice=e=>`R$ ${e%1?e.toFixed(2).replace(".",","):e}`;$$('[data-loja="frete"]').forEach(e=>{e.textContent=wholePrice(FREE_SHIPPING_MIN)}),$$('[data-loja="parcelas"]').forEach(e=>{e.textContent=`${MAX_INSTALLMENTS}x`}),$$('[data-loja="instagram"]').forEach(e=>{SHOP.instagram?e.href=SHOP.instagram:window.DREVIK_SHOP&&e.remove()});const seller=[SHOP.company,SHOP.document&&`${SHOP.document.replace(/\D/g,"").length===14?"CNPJ":"CPF"} ${SHOP.document}`,SHOP.address].filter(Boolean).join(", ");if(seller&&$$(".footer-legal").forEach(e=>{const t=document.createElement("p");t.className="footer-legal footer-seller",t.textContent=seller,e.before(t)}),SHOP.notice&&$("#header")){const e=document.createElement(SHOP.noticeLink?"a":"p");e.className="shop-notice",e.textContent=SHOP.notice,SHOP.noticeLink&&(e.href=SHOP.noticeLink),$("#header").prepend(e),document.documentElement.classList.add("has-notice")}const countVisit=(e,t)=>{try{const a=`drevik_v_${e}_${t||""}`;if(sessionStorage.getItem(a)||sessionStorage.getItem("drevik_painel"))return;sessionStorage.setItem(a,"1"),fetch("/api/visita",{method:"POST",keepalive:!0,headers:{"Content-Type":"application/json"},body:JSON.stringify({event:e,...t?{item:t}:{}})}).catch(()=>{})}catch{}};countVisit("visita");const HEART_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>',STORAGE_KEYS={cart:"drevik_cart",wishlist:"drevik_wishlist"},readList=e=>{try{const t=JSON.parse(localStorage.getItem(e)||"[]");return Array.isArray(t)?t:[]}catch{return[]}},writeList=(e,t)=>{try{localStorage.setItem(e,JSON.stringify(t))}catch{}updateBadges()},getCart=()=>readList(STORAGE_KEYS.cart),setCart=e=>writeList(STORAGE_KEYS.cart,e),getWishlist=()=>readList(STORAGE_KEYS.wishlist),setWishlist=e=>writeList(STORAGE_KEYS.wishlist,e),getCartLines=()=>getCart().map((e,t)=>({...e,index:t,product:findProduct(e.id)})).filter(e=>e.product),getCartTotal=e=>e.reduce((t,a)=>t+a.product.price*a.quantity,0);document.body.insertAdjacentHTML("beforeend",`
    <dialog class="panel panel-search" id="search-panel" aria-label="Buscar peças">
        <div class="panel-header">
            <label class="panel-title" for="search-input">Buscar</label>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <input type="search" class="search-input" id="search-input" placeholder="Nome ou estampa" autocomplete="off">
        <div class="search-results" id="search-results" aria-live="polite"></div>
    </dialog>

    <dialog class="panel panel-drawer cart-panel" id="cart-panel" aria-labelledby="cart-title">
        <div class="panel-header">
            <h2 class="panel-title" id="cart-title">Sacola <span class="cart-heading-count" id="cart-heading-count"></span></h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="cart-progress" id="cart-progress">
            <p class="shipping-note" id="shipping-note"></p>
            <div class="shipping-bar" aria-hidden="true"><span id="shipping-bar-fill"></span></div>
        </div>
        <div class="panel-body cart-body">
            <div class="cart-items" id="cart-items"></div>
            <div class="cart-extras" id="cart-extras">
                <div class="cart-section">
                    <div class="cart-section-head">
                        <label class="selector-label" for="cep-input">CEP de entrega</label>
                        <a class="cart-help" data-keep-open href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noopener">Não sei meu CEP</a>
                    </div>
                    <input type="text" class="cep-input" id="cep-input" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000">
                    <p class="cep-result" id="cep-result" aria-live="polite"></p>
                    <fieldset class="delivery-options" id="cart-delivery" hidden></fieldset>
                </div>
                <div class="cart-section">
                    <div class="cart-section-head">
                        <label class="selector-label" for="cart-note">Observação</label>
                        <span class="cart-help" id="cart-note-count">opcional</span>
                    </div>
                    <textarea class="cart-note" id="cart-note" rows="2" maxlength="240" placeholder="Presente, melhor horário para entrega, dúvida de tamanho..."></textarea>
                </div>
                <div class="cart-suggest" id="cart-suggest"></div>
            </div>
        </div>
        <div class="cart-footer" id="cart-footer">
            <dl class="cart-summary">
                <div><dt>Subtotal <span id="cart-summary-count"></span></dt><dd id="cart-subtotal">R$ 0,00</dd></div>
                <div class="cart-saving" id="cart-saving-row" hidden><dt>Economia</dt><dd id="cart-saving"></dd></div>
                <div><dt>Frete</dt><dd id="cart-shipping"></dd></div>
                <div class="cart-total"><dt>Total</dt><dd><strong id="cart-total">R$ 0,00</strong><span id="cart-installments"></span></dd></div>
            </dl>
            <button type="button" class="btn btn-primary btn-block cart-checkout" id="cart-pay">Finalizar compra</button>
            <p class="cart-offline" id="cart-offline" hidden>O pagamento está fora do ar no momento. <a data-keep-open data-wa="Olá, DREVIK! Não consegui pagar pelo site." target="_blank" rel="noopener">Falar com o suporte</a></p>
            <ul class="cart-trust">
                <li>Sem cadastro</li>
                <li>Até ${MAX_INSTALLMENTS}x sem juros</li>
                <li><a href="trocas.html">Trocas e devoluções</a></li>
            </ul>
        </div>
    </dialog>

    <dialog class="panel panel-drawer pay-panel" id="pay-panel" aria-labelledby="pay-title">
        <div class="panel-header">
            <h2 class="panel-title" id="pay-title">Entrega</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <form class="pay-form" id="pay-form" novalidate>
            <div class="panel-body pay-fields">
                <label class="pay-field"><span>Nome completo</span>
                    <input class="cep-input" name="name" autocomplete="name" maxlength="80" required data-error="Escreva seu nome completo."></label>
                <label class="pay-field"><span>CPF</span>
                    <input class="cep-input" name="cpf" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00" required data-error="Confira o CPF: a transportadora exige na etiqueta."></label>
                <label class="pay-field"><span>E-mail</span>
                    <input class="cep-input" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required data-error="Confira o e-mail."></label>
                <label class="pay-field"><span>WhatsApp com DDD</span>
                    <input class="cep-input" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="(00) 00000-0000" required data-error="Confira o WhatsApp: DDD e o número com 9 na frente."></label>
                <label class="pay-field"><span>CEP</span>
                    <input class="cep-input" name="cep" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000" required data-error="Confira o CEP: são 8 números."></label>
                <fieldset class="delivery-options" id="pay-delivery" hidden></fieldset>
                <label class="pay-field"><span>Rua</span>
                    <input class="cep-input" name="street" autocomplete="address-line1" maxlength="80" required data-error="Escreva o nome da rua."></label>
                <div class="pay-pair">
                <label class="pay-field"><span>Número</span>
                    <input class="cep-input" name="number" autocomplete="off" maxlength="10" placeholder="Ou S/N" required data-error="Escreva o número, ou S/N."></label>
                <label class="pay-field"><span>Complemento</span>
                    <input class="cep-input" name="complement" autocomplete="address-line2" maxlength="40" placeholder="Opcional"></label>
                </div>
                <label class="pay-field"><span>Bairro</span>
                    <input class="cep-input" name="district" autocomplete="address-level3" maxlength="50" required data-error="Escreva o bairro."></label>
                <div class="pay-pair pay-city">
                <label class="pay-field"><span>Cidade</span>
                    <input class="cep-input" name="city" autocomplete="address-level2" maxlength="50" required data-error="Escreva a cidade."></label>
                <label class="pay-field"><span>Estado</span>
                    <input class="cep-input" name="uf" autocomplete="address-level1" maxlength="2" placeholder="PR" required data-error="Escreva a sigla do estado, como PR."></label>
                </div>
            </div>
            <div class="cart-footer">
                <dl class="cart-summary">
                    <div class="pay-coupon">
                        <dt><label for="pay-coupon">Cupom</label></dt>
                        <dd><input class="cep-input" id="pay-coupon" maxlength="24" autocomplete="off" autocapitalize="characters" placeholder="Se tiver"><button type="button" id="coupon-apply">Aplicar</button></dd>
                    </div>
                    <p class="coupon-result" id="coupon-result" role="status"></p>
                    <div id="pay-points-row" hidden>
                        <dt><label class="pay-points"><input type="checkbox" id="pay-points"> <span id="pay-points-label"></span></label></dt>
                        <dd id="pay-points-value"></dd>
                    </div>
                    <div><dt>Frete</dt><dd id="pay-shipping"></dd></div>
                    <div class="cart-total"><dt>Total</dt><dd><strong id="pay-total"></strong></dd></div>
                </dl>
                <p class="pay-error" id="pay-error" role="alert"></p>
                <button type="submit" class="btn btn-primary btn-block cart-checkout" id="pay-submit">Pagar com Pix ou cartão</button>
                <p class="pay-note">O pagamento abre em uma página segura. <button type="button" id="pay-back">Voltar à sacola</button></p>
            </div>
        </form>
    </dialog>

    <dialog class="panel panel-drawer" id="saved-panel" aria-labelledby="saved-title">
        <div class="panel-header">
            <h2 class="panel-title" id="saved-title">Salvas</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="panel-body" id="saved-items"></div>
    </dialog>

    <dialog class="panel panel-drawer" id="quick-panel" aria-labelledby="quick-title">
        <div class="panel-header">
            <h2 class="panel-title" id="quick-title">Compra rápida</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="panel-body" id="quick-body"></div>
    </dialog>

    <dialog class="panel panel-drawer" id="size-panel" aria-labelledby="size-title">
        <div class="panel-header">
            <h2 class="panel-title" id="size-title">Guia de medidas</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="panel-body" id="size-body"></div>
    </dialog>

    <dialog class="panel panel-photo" id="photo-panel" aria-label="Foto ampliada">
        <div class="visor-wall" aria-hidden="true"></div>
        <div class="visor-track"></div>
        <button type="button" class="visor-arrow visor-prev" aria-label="Foto anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8"/></svg></button>
        <button type="button" class="visor-arrow visor-next" aria-label="Próxima foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg></button>
        <button type="button" class="visor-close" aria-label="Fechar foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4 20 20M20 4 4 20"/></svg></button>
        <div class="visor-bar">
            <p class="sr-only visor-name" aria-live="polite"></p>
            <div class="visor-steps"><span class="visor-frame" aria-hidden="true"></span></div>
            <button type="button" class="visor-zoom">Chegar perto</button>
        </div>
    </dialog>

    <dialog class="panel panel-menu" id="menu-panel" aria-label="Menu">
        <div class="panel-header">
            <a class="logo" href="index.html" aria-label="DREVIK, página inicial"><span class="logo-mark" aria-hidden="true"></span></a>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <nav class="menu-nav" aria-label="Menu">
            <div class="menu-main">
                <a href="index.html">Início</a>
                <a href="shop.html">Coleção</a>
                <a href="index.html#manifesto">Manifesto</a>
                <a href="index.html#como-comprar">Como comprar</a>
            </div>
            <div class="menu-more">
                <div>
                    <a href="conta.html">Minha conta</a>
                    <a href="pedidos.html">Meus pedidos</a>
                    <button type="button" id="menu-saved">Peças salvas</button>
                </div>
                <div>
                    <button type="button" id="menu-search">Buscar</button>
                    <a href="ajuda.html">Dúvidas</a>
                    <a href="https://wa.me/554199463742" data-wa="Olá, DREVIK! Tenho uma dúvida." target="_blank" rel="noopener">Suporte</a>
                </div>
            </div>
        </nav>
    </dialog>

    <div class="toast-container" id="toast-container" role="status"></div>
`);const openPanel=e=>{!e||e.open||($$("dialog[open]").forEach(t=>t.close()),e.showModal(),e.tabIndex=-1,e.focus())};$$("dialog.panel").forEach(e=>{e.addEventListener("click",t=>{(t.target===e||t.target.closest("[data-close]"))&&e.close();const a=t.target.closest("a[href]");a&&!a.hasAttribute("data-keep-open")&&!a.classList.contains("is-disabled")&&e.close()})});const showToast=e=>{const t=$("#toast-container");if(!t)return;const a=document.createElement("div");a.className="toast",a.textContent=e,t.appendChild(a),setTimeout(()=>a.remove(),3e3)},updateBadges=()=>{const e=getCartLines().reduce((n,s)=>n+s.quantity,0),t=getWishlist().length,a=$("#cart-count"),o=$("#saved-count");a&&(a.textContent=e,a.classList.toggle("active",e>0)),o&&(o.textContent=t,o.classList.toggle("active",t>0))},applyWhatsappLinks=(e=document)=>{e.querySelectorAll("[data-wa]").forEach(t=>{t.href=whatsappUrl(t.dataset.wa)})},sideLabel=e=>e==="frente"?"Ver frente":"Ver costas",smallPhoto=e=>e.replace("/colecao/","/colecao/560/"),CARD_SIZES="(max-width: 768px) 68vw, (max-width: 1024px) 50vw, 34vw",photoSet=e=>`src="${smallPhoto(e)}" srcset="${smallPhoto(e)} 560w, ${e} 1000w" sizes="${CARD_SIZES}"`,viraHTML=(e,t={})=>{const a=e.printSide,o=a==="costas"?"frente":"costas",n=e.images[a],s=e.images[o],i=t.eager?'fetchpriority="high"':'loading="lazy" decoding="async"';return`
        <div class="vira" data-vira data-other="${o}" data-print="${a}">
            <img class="vira-face" style="view-transition-name: tee-${e.slug}" ${photoSet(n.src)} alt="${n.alt}" ${i}>
            <img class="vira-face vira-face-back" ${photoSet(s.src)} alt="" loading="lazy" decoding="async">
            <a class="vira-hit" href="product.html?id=${e.id}" tabindex="-1" aria-hidden="true"></a>
            <button type="button" class="vira-btn" aria-label="${sideLabel(o)} da ${e.name}">${sideLabel(o)}</button>
        </div>
    `},setViraTurned=(e,t)=>{e.classList.toggle("is-turned",t);const a=t?e.dataset.print:e.dataset.other,o=e.querySelector(".vira-btn");o&&(o.textContent=sideLabel(a),o.setAttribute("aria-label",o.getAttribute("aria-label").replace(/^Ver \w+/,sideLabel(a))))};document.addEventListener("click",e=>{const t=e.target.closest(".vira-btn");if(!t)return;const a=t.closest("[data-vira]");setViraTurned(a,!a.classList.contains("is-turned"))}),document.addEventListener("pointerover",e=>{if(e.pointerType!=="mouse")return;const t=e.target.closest?.("[data-vira]");t&&!t.contains(e.relatedTarget)&&setViraTurned(t,!0)}),document.addEventListener("pointerout",e=>{if(e.pointerType!=="mouse")return;const t=e.target.closest?.("[data-vira]");t&&!t.contains(e.relatedTarget)&&setViraTurned(t,!1)});const SIZES_STORAGE_KEY="drevik_sizes",usualSize=e=>{try{const t=JSON.parse(localStorage.getItem(SIZES_STORAGE_KEY))?.[e.category];return e.sizes.includes(t)&&!e.sizesOutOfStock.includes(t)?t:null}catch{return null}},saveUsualSizes=e=>{try{Object.values(e||{}).some(Boolean)?localStorage.setItem(SIZES_STORAGE_KEY,JSON.stringify(e)):localStorage.removeItem(SIZES_STORAGE_KEY)}catch{}},CADASTRO_KEY="drevik_cadastro",cadastroNote={read(){try{return JSON.parse(localStorage.getItem(CADASTRO_KEY))}catch{return null}},write(e){try{localStorage.setItem(CADASTRO_KEY,JSON.stringify({from:e}))}catch{}},mark(){this.read()||this.write(0)},later(e){this.write(Date.now()+e)},due(){const e=this.read();return!!e&&Date.now()>=e.from},clear(){try{localStorage.removeItem(CADASTRO_KEY)}catch{}}},sizePickHTML=e=>e.isSoldOut?"":`
    <div class="size-pick" role="group" aria-label="Tamanhos da ${e.name}">
        <p>Toque no seu tamanho para pôr na sacola</p>
        <div>
            ${e.sizes.map(t=>{const a=e.sizesOutOfStock.includes(t);return`<button type="button" data-pick="${e.id}" data-pick-size="${t}" ${t===usualSize(e)?'class="is-usual"':""} ${a?"disabled":""}
                    aria-label="${a?`${t}, esgotado`:`Pôr ${e.name} tamanho ${t} na sacola`}">${t}</button>`}).join("")}
        </div>
    </div>
`;document.addEventListener("click",e=>{const t=e.target.closest("[data-pick]");if(!t)return;const a=findProduct(t.dataset.pick);a&&(addToCart(a,a.colors[0].name,t.dataset.pickSize),openCart())});const productCardHTML=(e,t)=>{const a=getWishlist().includes(e.id);return`
        <article class="product-card">
            ${viraHTML(e,t)}
            <button type="button" class="save-btn ${a?"active":""}" data-save="${e.id}"
                    aria-pressed="${a}" aria-label="Salvar ${e.name}">${HEART_ICON}</button>
            ${e.isSoldOut?'<span class="card-badge">Esgotado</span>':""}
            <div class="card-info">
                <h3><a href="product.html?id=${e.id}">${e.name}</a></h3>
                <p class="card-price">
                    ${e.oldPrice?`<s>${formatPrice(e.oldPrice)}</s>`:""}
                    ${formatPrice(e.price)}
                </p>
                ${sizePickHTML(e)}
            </div>
        </article>
    `},toggleSaved=e=>{const t=getWishlist(),a=t.indexOf(e),o=a<0;return o?t.push(e):t.splice(a,1),setWishlist(t),o},syncSaveButtons=(e,t)=>{$$(`[data-save="${e}"]`).forEach(a=>{a.classList.toggle("active",t),a.setAttribute("aria-pressed",String(t))})};document.addEventListener("click",e=>{const t=e.target.closest("[data-save]");if(!t)return;const a=toggleSaved(t.dataset.save);syncSaveButtons(t.dataset.save,a),showToast(a?"Peça salva":"Peça removida das salvas")});const renderSaved=()=>{const e=$("#saved-items");if(!e)return;const t=getWishlist().map(findProduct).filter(Boolean);t.length===0?e.innerHTML=`
            <div class="panel-empty">
                <p>Nenhuma peça salva. Toque no coração de uma peça para guardar aqui.</p>
                <a class="btn" href="shop.html">Ver a coleção</a>
            </div>
        `:e.innerHTML=t.map(a=>`
            <div class="line-item">
                <a class="line-item-img" href="product.html?id=${a.id}" tabindex="-1" aria-hidden="true">
                    <img src="${smallPhoto(a.images[a.printSide].src)}" alt="">
                </a>
                <div class="line-item-info">
                    <h3><a href="product.html?id=${a.id}">${a.name}</a></h3>
                    <span class="line-item-price">${formatPrice(a.price)}</span>
                    <button type="button" class="line-item-remove" data-saved-remove="${a.id}">Remover</button>
                </div>
            </div>
        `).join(""),e.querySelectorAll("a[href]").forEach(a=>{a.addEventListener("click",()=>$("#saved-panel").close())})},savedPanel=$("#saved-panel");savedPanel&&savedPanel.addEventListener("click",e=>{const t=e.target.closest("[data-saved-remove]");t&&(toggleSaved(t.dataset.savedRemove),syncSaveButtons(t.dataset.savedRemove,!1),renderSaved())});const openSaved=()=>{renderSaved(),openPanel(savedPanel)},savedToggle=$("#saved-toggle");savedToggle&&savedToggle.addEventListener("click",openSaved);const cartPanel=$("#cart-panel"),cartItemsEl=$("#cart-items"),cartFooter=$("#cart-footer"),MAX_QUANTITY=10,lineKey=e=>`${e.id}|${e.color}|${e.size}`,pieceCount=e=>`${e} ${e===1?"peça":"peças"}`,isLineAvailable=({product:e,size:t})=>!e.isSoldOut&&e.sizes.includes(t)&&!(e.sizesOutOfStock||[]).includes(t);let account=null;const loadAccount=async(e=!1)=>{if(account&&!e)return account;try{const t=await fetch("/api/conta");account=t.ok?await t.json():{active:!1,user:null}}catch{account={active:!1,user:null}}return account},COUPON_KEY="drevik_cupom";let coupon=null;const couponOff=e=>{const t=Math.round(e*100);return coupon?.kind==="percent"?Math.floor(t*coupon.amount/100)/100:coupon?.kind==="value"?Math.min(coupon.amount*100,Math.floor(t*.9))/100:0};try{const e=new URLSearchParams(window.location.search).get("cupom");/^[a-z0-9]{3,24}$/i.test(e||"")&&sessionStorage.setItem(COUPON_KEY,e.toUpperCase())}catch{}const summarizeCart=e=>{const t=e.filter(isLineAvailable),a=getCartTotal(t),o=t.reduce((d,{product:v,quantity:S})=>d+(v.oldPrice?(v.oldPrice-v.price)*S:0),0),n=t.reduce((d,v)=>d+v.quantity,0),s=chosenOption(),i=s&&coupon?.kind==="frete"?0:s?.price??null,l=couponOff(a),u=findDiscount(account?.user?.points||0,a-l),p=$("#pay-points").checked?u.value:0;return{available:t,subtotal:a,saving:o,pieces:n,shipping:i,points:u,discount:p,total:a-l-p+(i??0)}},CEP_STORAGE_KEY="drevik_cep",NOTE_STORAGE_KEY="drevik_note";let delivery=null,cepLookupId=0;const saveDelivery=()=>{try{delivery?localStorage.setItem(CEP_STORAGE_KEY,JSON.stringify(delivery)):localStorage.removeItem(CEP_STORAGE_KEY)}catch{}},lookupCep=async e=>{const t=++cepLookupId,a=$("#cep-result"),o=`${e.slice(0,5)}-${e.slice(5)}`;a.textContent="Buscando endereço...",a.classList.remove("is-error");try{const n=await fetch(`https://viacep.com.br/ws/${e}/json/`);if(!n.ok)throw new Error("Falha na busca do CEP");const s=await n.json();if(t!==cepLookupId)return;if(s.erro)delivery=null,a.textContent="CEP não encontrado. Confira os números.",a.classList.add("is-error");else{const i=`${s.localidade}/${s.uf}`;delivery={cep:o,address:[s.logradouro,s.bairro,i].filter(Boolean).join(", "),place:{street:s.logradouro||"",district:s.bairro||"",city:s.localidade||"",uf:s.uf||""}},a.textContent=delivery.address}}catch{if(t!==cepLookupId)return;delivery={cep:o,address:""},a.textContent="Não foi possível buscar o endereço, mas o CEP vale para o frete."}saveDelivery()},cepInput=$("#cep-input");try{const e=JSON.parse(localStorage.getItem(CEP_STORAGE_KEY));e&&e.cep&&(delivery=e,cepInput.value=e.cep,$("#cep-result").textContent=e.address)}catch{}cepInput.addEventListener("input",()=>{const e=cepInput.value.replace(/\D/g,"").slice(0,8);if(cepInput.value=e.length>5?`${e.slice(0,5)}-${e.slice(5)}`:e,renderTotals(),e.length===8){lookupCep(e);return}cepLookupId++,delivery=null,$("#cep-result").textContent="",saveDelivery()});const noteInput=$("#cart-note"),noteCount=$("#cart-note-count"),updateNoteCount=()=>{const e=noteInput.value.length;noteCount.textContent=e?`${e}/${noteInput.maxLength}`:"opcional"};try{noteInput.value=localStorage.getItem(NOTE_STORAGE_KEY)||""}catch{}updateNoteCount(),noteInput.addEventListener("input",()=>{try{localStorage.setItem(NOTE_STORAGE_KEY,noteInput.value)}catch{}updateNoteCount()});const NO_QUOTE={key:"",state:"empty",options:[],error:""};let quote=NO_QUOTE,quoteTimer=0,chosenDelivery="";const chosenOption=()=>quote.options.find(e=>e.id===chosenDelivery)||quote.options[0]||null,daysText=e=>e===null?"":e===1?"até 1 dia útil":`até ${e} dias úteis`,fetchQuote=async(e,t,a)=>{let o;try{const n=await fetch("/api/frete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({cep:t,items:a})}),s=await n.json().catch(()=>({}));o=n.ok&&s.options?.length?{key:e,state:"ready",options:s.options,error:""}:{key:e,state:"error",options:[],error:s.error||"Não foi possível calcular o frete."}}catch{o={key:e,state:"error",options:[],error:"Não foi possível calcular o frete. Confira a internet."}}quote.key===e&&(quote=o,renderTotals())},refreshQuote=e=>{const t=cepInput.value.replace(/\D/g,""),a=e.filter(isLineAvailable).map(({id:n,size:s,quantity:i})=>({id:n,size:s,quantity:i}));if(t.length!==8||!a.length){clearTimeout(quoteTimer),quote=NO_QUOTE;return}const o=`${t}|${a.map(n=>`${n.id}-${n.size}-${n.quantity}`).sort().join("|")}`;quote.key!==o&&(quote={key:o,state:"loading",options:[],error:""},clearTimeout(quoteTimer),quoteTimer=setTimeout(fetchQuote,350,o,t,a))},renderDelivery=e=>{const{state:t,options:a,error:o,key:n}=quote;e.hidden=t==="empty";const s=`${n}|${t}`;e.dataset.version!==s&&(e.dataset.version=s,e.innerHTML=t==="loading"?'<p role="status">Calculando o frete...</p>':t==="error"?`<p role="alert">${escapeHTML(o)} <button type="button" data-requote>Tentar de novo</button></p>`:`<legend>Forma de entrega</legend>${a.map(i=>`
                    <label class="delivery-option">
                        <input type="radio" name="${e.id}" value="${escapeHTML(i.id)}">
                        <span>${escapeHTML(i.name)}<small>${daysText(i.days)}</small></span>
                        <strong>${i.price?formatPrice(i.price):"Grátis"}</strong>
                    </label>`).join("")}`),e.querySelectorAll("input").forEach(i=>{i.checked=i.value===chosenOption()?.id})};["#cart-delivery","#pay-delivery"].forEach(e=>{$(e).addEventListener("change",t=>{t.stopPropagation(),chosenDelivery=t.target.value,renderTotals()}),$(e).addEventListener("click",t=>{t.target.closest("[data-requote]")&&(quote=NO_QUOTE,renderTotals())})});const shippingLabel=e=>e!==null?e?formatPrice(e):"Grátis":{empty:"Informe o CEP",loading:"Calculando..."}[quote.state]||"Não calculado",renderTotals=()=>{refreshQuote(getCartLines()),renderDelivery($("#cart-delivery")),renderDelivery($("#pay-delivery"));const{subtotal:e,shipping:t,points:a,discount:o,total:n}=summarizeCart(getCartLines()),s=shippingLabel(t);$("#cart-shipping").textContent=s,$("#cart-shipping").classList.toggle("is-free",t===0),$("#pay-shipping").textContent=s,$("#cart-total").textContent=formatPrice(n),$("#pay-total").textContent=formatPrice(n),$("#pay-points-row").hidden=!a.value,$("#pay-points-label").textContent=`Usar ${a.points} pontos`,$("#pay-points-value").textContent=`${o?"− ":""}${formatPrice(a.value)}`,$("#cart-installments").textContent=e>0?`${t===null?"+ frete, ":""}até ${MAX_INSTALLMENTS}x de ${formatPrice(n/MAX_INSTALLMENTS)} sem juros`:""};let paymentOffline=!1,paymentCheck=null;const checkOnlinePayment=()=>(paymentCheck??=fetch("/api/pagamento").then(e=>e.ok?e.json():null).then(e=>{paymentOffline=e?.active!==!0}).catch(()=>{paymentOffline=!0,paymentCheck=null}).then(()=>{cartPanel.open&&renderCart()}),paymentCheck);let removed=null,highlightKey=null;const clearRemoved=()=>{removed&&clearTimeout(removed.timer),removed=null},lineItemHTML=e=>{const{index:t,product:a,color:o,size:n,quantity:s}=e,i=isLineAvailable(e),l=`product.html?id=${a.id}`,u=a.sizes.filter(d=>d===n||!(a.sizesOutOfStock||[]).includes(d)),p=a.price*s;return`
        <li class="line-item${i?"":" is-unavailable"}${lineKey(e)===highlightKey?" is-new":""}" data-index="${t}">
            <a class="line-item-img" href="${l}" tabindex="-1" aria-hidden="true">
                <img src="${smallPhoto(a.images[a.printSide].src)}" alt="" loading="lazy">
            </a>
            <div class="line-item-info">
                <div class="line-item-top">
                    <h3><a href="${l}">${a.name}</a></h3>
                    <span class="line-item-price">
                        ${a.oldPrice&&i?`<s>${formatPrice(a.oldPrice*s)}</s>`:""}
                        ${formatPrice(p)}
                    </span>
                </div>
                <div class="line-item-meta">
                    <span>${escapeHTML(o)}</span>
                    <label class="line-item-size">
                        <span class="sr-only">Tamanho de ${a.name}</span>
                        <select data-action="size" data-index="${t}">
                            ${u.map(d=>`<option value="${escapeHTML(d)}" ${d===n?"selected":""}>Tam. ${escapeHTML(d)}</option>`).join("")}
                        </select>
                    </label>
                    ${s>1?`<span>${formatPrice(a.price)} cada</span>`:""}
                </div>
                ${i?"":`<p class="line-item-alert">${a.isSoldOut?"Esta peça esgotou":"Este tamanho esgotou"}. Ela não vai no pedido.</p>`}
                <div class="line-item-actions">
                    <div class="qty" role="group" aria-label="Quantidade de ${a.name}">
                        <button type="button" class="qty-btn" data-action="minus" data-index="${t}" ${s<=1?"disabled":""} aria-label="Tirar uma">−</button>
                        <span class="qty-value" aria-live="polite">${s}</span>
                        <button type="button" class="qty-btn" data-action="plus" data-index="${t}" ${s>=MAX_QUANTITY||!i?"disabled":""} aria-label="Adicionar mais uma">+</button>
                    </div>
                    <button type="button" class="line-item-remove" data-action="remove" data-index="${t}">Remover</button>
                </div>
            </div>
        </li>
    `},removedHTML=()=>`
    <li class="line-removed">
        <span>${removed.product.name} (${escapeHTML(removed.item.size)}) saiu da sacola.</span>
        <button type="button" data-action="undo">Desfazer</button>
    </li>
`,suggestionHTML=(e,t)=>`
    <p class="label">${t}</p>
    ${e.map(a=>`
        <button type="button" class="suggest-item" data-quick="${a.id}" aria-label="Comprar ${a.name}">
            <img src="${smallPhoto(a.images[a.printSide].src)}" alt="">
            <span><strong>${a.name}</strong>${formatPrice(a.price)}</span>
            <span class="suggest-add" aria-hidden="true">+</span>
        </button>
    `).join("")}
`,renderCart=()=>{if(!cartItemsEl)return;const e=getCartLines(),t=$("#cart-extras"),a=$("#cart-suggest");if(e.length===0){const d=getWishlist().length;cartItemsEl.innerHTML=`
            ${removed?`<ul class="line-list">${removedHTML()}</ul>`:""}
            <div class="panel-empty cart-empty">
                <p class="cart-empty-title">Sua sacola está vazia.</p>
                <p>Cada processo começa com uma peça.</p>
                <div class="cart-empty-actions">
                    <a class="btn btn-primary" href="shop.html">Ver a coleção</a>
                    ${d?`<button type="button" class="btn" id="cart-open-saved">Ver ${pieceCount(d)} ${d===1?"salva":"salvas"}</button>`:""}
                </div>
            </div>
            <div class="cart-suggest">${suggestionHTML(PRODUCTS.filter(v=>!v.isSoldOut).slice(0,4),"Comece por aqui")}</div>
        `,$("#cart-open-saved")?.addEventListener("click",()=>openSaved()),t.hidden=!0,cartFooter.hidden=!0,$("#cart-progress").hidden=!0,$("#cart-heading-count").textContent="";return}t.hidden=!1,cartFooter.hidden=!1,$("#cart-progress").hidden=!1;const o=e.map(lineItemHTML);removed&&o.splice(Math.min(removed.index,o.length),0,removedHTML()),cartItemsEl.innerHTML=`<ul class="line-list">${o.join("")}</ul>`;const{subtotal:n,saving:s,pieces:i}=summarizeCart(e),l=FREE_SHIPPING_MIN-n,u=e.map(d=>d.id),p=l>0?PRODUCTS.filter(d=>!u.includes(d.id)&&!d.isSoldOut&&d.price>=l).slice(0,2):[];a.hidden=p.length===0,a.innerHTML=p.length?suggestionHTML(p,"Mais uma e o frete sai grátis"):"",$("#cart-heading-count").textContent=`(${i})`,$("#cart-summary-count").textContent=`(${pieceCount(i)})`,$("#cart-subtotal").textContent=formatPrice(n),$("#cart-saving-row").hidden=s<=0,$("#cart-saving").textContent=`− ${formatPrice(s)}`,renderTotals(),$("#shipping-note").textContent=l>0?`Faltam ${formatPrice(l)} para o frete grátis`:"Você ganhou frete grátis",$("#shipping-note").classList.toggle("done",l<=0),$("#shipping-bar-fill").style.width=`${Math.min(100,n/FREE_SHIPPING_MIN*100)}%`,$("#cart-pay").disabled=i===0||paymentOffline,$("#cart-offline").hidden=!paymentOffline,highlightKey=null};cartItemsEl&&(cartItemsEl.addEventListener("click",e=>{const t=e.target.closest("button[data-action]");if(!t)return;const a=getCart();if(t.dataset.action==="undo"){if(!removed)return;a.splice(Math.min(removed.index,a.length),0,removed.item),clearRemoved(),setCart(a),renderCart();return}const o=Number(t.dataset.index);if(a[o]){if(t.dataset.action==="plus"){const n=findProduct(a[o].id)?.left?.[a[o].size]??MAX_QUANTITY;a[o].quantity>=n&&showToast(n===1?"Só resta uma neste tamanho":`Só restam ${n} neste tamanho`),a[o].quantity=Math.max(1,Math.min(MAX_QUANTITY,n,a[o].quantity+1))}else if(t.dataset.action==="minus")a[o].quantity=Math.max(1,a[o].quantity-1);else if(t.dataset.action==="remove"){clearRemoved();const[n]=a.splice(o,1);removed={item:n,index:o,product:findProduct(n.id)},removed.timer=setTimeout(()=>{removed=null,cartPanel.open&&renderCart()},6e3)}setCart(a),renderCart()}}),cartItemsEl.addEventListener("change",e=>{const t=e.target.closest('select[data-action="size"]');if(!t)return;const a=getCart(),o=Number(t.dataset.index),n=a[o];if(!n)return;const s=a.find((i,l)=>l!==o&&i.id===n.id&&i.color===n.color&&i.size===t.value);s?(s.quantity=Math.min(MAX_QUANTITY,s.quantity+n.quantity),a.splice(o,1),highlightKey=lineKey(s)):(n.size=t.value,highlightKey=lineKey(n)),setCart(a),renderCart()}));const openCart=()=>{clearRemoved(),$("#pay-points").checked=!1,checkOnlinePayment(),renderCart(),openPanel(cartPanel)},CUSTOMER_STORAGE_KEY="drevik_customer",LAST_ORDER_KEY="drevik_last_order",ORDERS_KEY="drevik_orders",payForm=$("#pay-form"),payFields=payForm.elements,formatCep=e=>{const t=e.replace(/\D/g,"").slice(0,8);return t.length>5?`${t.slice(0,5)}-${t.slice(5)}`:t};let filledCep="";const fillPlace=()=>{!delivery?.place||delivery.cep===filledCep||(filledCep&&(payFields.number.value=payFields.complement.value=""),filledCep=delivery.cep,Object.entries(delivery.place).forEach(([e,t])=>{payFields[e].value=t}))};new MutationObserver(fillPlace).observe($("#cep-result"),{childList:!0});const isCpf=e=>{const t=e.replace(/\D/g,"");if(t.length!==11||/^(.)\1+$/.test(t))return!1;const a=o=>[...t.slice(0,o)].reduce((n,s,i)=>n+s*(o+1-i),0)*10%11%10;return a(9)===Number(t[9])&&a(10)===Number(t[10])},formatCpf=e=>e.replace(/\D/g,"").slice(0,11).replace(/(\d{3})(\d)/,"$1.$2").replace(/(\d{3})(\d)/,"$1.$2").replace(/(\d{3})(\d{1,2})$/,"$1-$2"),DDD=/^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])/,isPhone=e=>{const t=e.replace(/\D/g,"");return DDD.test(t)&&/^..(9\d{8}|[2-5]\d{7})$/.test(t)},formatPhone=e=>{let t=e.replace(/\D/g,"").replace(/^0+/,"");if(t.startsWith("55")&&(t.length>12||t.length===12&&!isPhone(t.slice(0,11)))&&(t=t.slice(2)),t=t.slice(0,11),t.length<3)return t&&`(${t}`;const a=t.length>10?7:6;return`(${t.slice(0,2)}) ${t.slice(2,a)}${t.length>a?`-${t.slice(a)}`:""}`},MASKS={cpf:formatCpf,phone:formatPhone},PHONE_CPF_CHECKS={cpf:(e,t)=>e.length<11?["Faltam números no CPF.",!1]:isCpf(t)?["✓ CPF certo.",!0]:["Esse CPF não existe. Confira os números.",!1],phone:(e,t)=>e.length>1&&!DDD.test(e)?["Esse DDD não existe.",!1]:isPhone(t)?["✓ Telefone certo.",!0]:e.length<10?["Faltam números no telefone.",!1]:["Confira o telefone. Celular começa com 9 depois do DDD.",!1]},checkField=(e,t=!1)=>{const a=e.closest(".pay-field")?.querySelector("[data-hint]");if(!a)return;const o=e.value.replace(/\D/g,""),[n,s]=o?PHONE_CPF_CHECKS[e.name](o,e.value):["",!0],i=t&&n.startsWith("Faltam");e.setCustomValidity(s?"":n),e.toggleAttribute("aria-invalid",!1),!s&&!i&&e.setAttribute("aria-invalid","true"),a.textContent=!o||i?a.dataset.hint:n,a.classList.toggle("is-ok",!!o&&s)};document.addEventListener("input",({target:e})=>{const t=MASKS[e.name];if(!t||!e.matches("input"))return;const a=e.value.slice(0,e.selectionStart).replace(/\D/g,"").length,o=e.selectionStart===e.value.length;if(e.value=t(e.value),!o){let n=0;for(let s=0;n<e.value.length&&s<a;n++)/\d/.test(e.value[n])&&s++;e.setSelectionRange(n,n)}checkField(e,!0)}),document.addEventListener("change",({target:e})=>{MASKS[e.name]&&checkField(e)}),document.addEventListener("invalid",({target:e})=>{e.closest("details")?.setAttribute("open","")},!0);const fieldValid=e=>{if(e.name==="phone")return isPhone(e.value);if(e.name==="cep")return!!findShipping(e.value);if(e.name==="email")return/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.value.trim());if(e.name==="cpf")return isCpf(e.value);if(e.name==="uf")return/^[a-z]{2}$/i.test(e.value.trim());const t={complement:0,number:1,district:2,city:2}[e.name]??3;return e.value.trim().length>=t},fillSaved=(e,t)=>{!e?.street||filledCep||formatCep(t||"")!==cepInput.value||(filledCep=cepInput.value,["street","number","complement","district","city","uf"].forEach(a=>{payFields[a].value=e[a]||""}))},openPay=()=>{try{const e=JSON.parse(localStorage.getItem(CUSTOMER_STORAGE_KEY))||{};["name","email"].forEach(t=>{payFields[t].value||=e[t]||""}),payFields.phone.value||=formatPhone(e.phone||""),fillSaved(e.place,e.cep)}catch{}payFields.cep.value=cepInput.value,fillPlace();try{$("#pay-coupon").value||=sessionStorage.getItem(COUPON_KEY)||""}catch{}$("#pay-coupon").value&&applyCoupon(),countVisit("pagamento"),cepInput.value.length===9&&!delivery?.place&&lookupCep(cepInput.value.replace(/\D/g,"")),loadAccount().then(({user:e})=>{e&&(payFields.name.value||=e.name||"",payFields.email.value||=e.email||"",payFields.phone.value||=formatPhone(e.phone||""),!payFields.cep.value&&e.cep&&(payFields.cep.value=cepInput.value=formatCep(e.cep),fillSaved(e.place,e.cep),payFields.cep.dispatchEvent(new Event("input",{bubbles:!0}))),renderTotals())}),renderTotals(),$("#pay-error").textContent="",openPanel($("#pay-panel"))};$("#cart-pay").addEventListener("click",openPay),$("#pay-back").addEventListener("click",openCart),payForm.addEventListener("input",e=>{if(e.target.id!=="pay-coupon"){if(e.target.id==="pay-points"){renderTotals();return}e.target.type!=="radio"&&(e.target.removeAttribute("aria-invalid"),$("#pay-error").textContent="",e.target.name==="uf"&&(e.target.value=e.target.value.toUpperCase()),e.target.name==="cep"&&(e.target.value=formatCep(e.target.value),cepInput.value=e.target.value,cepInput.dispatchEvent(new Event("input"))))}});const applyCoupon=async()=>{const t=$("#pay-coupon").value.trim().toUpperCase(),a=$("#coupon-result");coupon=null,a.textContent="";try{t?sessionStorage.setItem(COUPON_KEY,t):sessionStorage.removeItem(COUPON_KEY)}catch{}if(t){$("#coupon-apply").disabled=!0;try{const o=await fetch("/api/cupom",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:t,items:getCartLines().filter(isLineAvailable).map(({id:s,size:i,quantity:l})=>({id:s,size:i,quantity:l}))})}),n=await o.json().catch(()=>({}));if(!o.ok)throw new Error(n.error);coupon=n,a.textContent=n.kind==="frete"?"Frete grátis aplicado.":`Desconto de ${formatPrice(n.value)} aplicado.`}catch(o){a.textContent=(o instanceof TypeError?"":o.message)||"Não deu para conferir o cupom. Tente de novo."}$("#coupon-apply").disabled=!1}a.classList.toggle("is-error",!!t&&!coupon),renderTotals()};$("#coupon-apply").addEventListener("click",applyCoupon),$("#pay-coupon").addEventListener("keydown",e=>{e.key==="Enter"&&(e.preventDefault(),applyCoupon())});const setPaying=e=>{$("#pay-submit").disabled=e,$("#pay-submit").textContent=e?"Abrindo o pagamento...":"Pagar com Pix ou cartão"};payForm.addEventListener("submit",async e=>{e.preventDefault();const t=[...payForm.querySelectorAll(".pay-field input")],a=t.filter(p=>!fieldValid(p));if(t.forEach(p=>p.toggleAttribute("aria-invalid",!1)),a.length){a.forEach(p=>p.setAttribute("aria-invalid","true")),$("#pay-error").textContent=a[0].dataset.error,a[0].focus();return}const{available:o,discount:n,total:s,shipping:i}=summarizeCart(getCartLines());if(i===null){$("#pay-error").textContent=quote.state==="loading"?"Espere o cálculo do frete terminar.":"Falta calcular o frete. Confira o CEP.";return}const l=Object.fromEntries(["street","number","complement","district","city","uf"].map(p=>[p,payFields[p].value.trim()])),u={name:payFields.name.value.trim(),email:payFields.email.value.trim(),phone:payFields.phone.value.trim(),cep:payFields.cep.value};setPaying(!0);try{const p=await fetch("/api/pagamento",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items:o.map(({id:v,size:S,quantity:m})=>({id:v,size:S,quantity:m})),customer:{...u,...l,cpf:payFields.cpf.value},delivery:chosenOption().id,note:noteInput.value.trim(),usePoints:n>0,...coupon?{coupon:coupon.code}:{},total:s})}),d=await p.json().catch(()=>({}));if(!p.ok||!d.url)throw p.status===409&&(quote=NO_QUOTE,/cupom/i.test(d.error||"")&&(coupon=null,$("#coupon-result").textContent=""),renderTotals()),new Error(d.error);try{localStorage.setItem(CUSTOMER_STORAGE_KEY,JSON.stringify({...u,place:l})),localStorage.setItem(LAST_ORDER_KEY,JSON.stringify({code:d.code,cart:getCart()}))}catch{}writeList(ORDERS_KEY,[{code:d.code,phone:u.phone},...readList(ORDERS_KEY)].slice(0,10)),window.location.href=d.url}catch(p){setPaying(!1),$("#pay-error").textContent=(p instanceof TypeError?"":p.message)||"Não foi possível abrir o pagamento. Confira a internet e tente de novo."}}),window.addEventListener("pageshow",()=>setPaying(!1));const addToCart=(e,t,a,o=1)=>{countVisit("sacola");const n=getCart(),s=n.find(l=>l.id===e.id&&l.color===t&&l.size===a);s?s.quantity=Math.min(MAX_QUANTITY,s.quantity+o):n.push({id:e.id,color:t,size:a,quantity:o}),highlightKey=lineKey({id:e.id,color:t,size:a}),setCart(n);const i=$("#cart-count");i&&(i.classList.remove("bump"),i.offsetWidth,i.classList.add("bump"))};window.addEventListener("storage",e=>{e.key!==STORAGE_KEYS.cart&&e.key!==STORAGE_KEYS.wishlist||(updateBadges(),cartPanel?.open&&renderCart())});const cartToggle=$("#cart-toggle");cartToggle&&cartToggle.addEventListener("click",openCart);const ORDER_STEPS=["Pago","Em preparação","Enviado","Entregue"],ORDER_STAGES={preparando:1,enviado:2,entregue:3},ORDER_PROBLEMS={aguardando:"Aguardando o pagamento",recusado:"Pagamento não aprovado",devolvido:"Valor devolvido"},trackingHTML=e=>/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(e)?`<a class="btn" href="https://rastreamento.correios.com.br/app/index.php?objetos=${e}" target="_blank" rel="noopener">Rastrear ${e}</a>`:`<a class="btn" href="https://www.melhorrastreio.com.br/app/${encodeURIComponent(e)}" target="_blank" rel="noopener">Rastrear ${escapeHTML(e)}</a>`,longDate=e=>new Date(`${e}T12:00:00`).toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}),orderHTML=({code:e,createdAt:t,payment:a,stage:o,tracking:n,eta:s,payUrl:i,items:l,shipping:u,delivery:p,discount:d,coupon:v,reviewKey:S,points:m,total:f})=>{const b=a==="pago"?ORDER_STAGES[o]??1:-1;return`
        <article class="order-card">
            <header class="order-head">
                <h3>Pedido ${e}</h3>
                ${t?`<p>${new Date(t).toLocaleDateString("pt-BR")}</p>`:""}
            </header>
            ${b<0?`<p class="order-status">${ORDER_PROBLEMS[a]}</p>`:`
                <ol class="order-steps" aria-label="Etapas do pedido">
                    ${ORDER_STEPS.map((h,E)=>`<li class="${E<=b?"is-done":""}" ${E===b?'aria-current="step"':""}>${h}</li>`).join("")}
                </ol>`}
            ${p?.days&&b>=0&&b<2?`<p>Chega em ${daysText(p.days)} depois do pagamento.</p>`:""}
            ${s?`<p class="order-eta">Previsão de chegada: <strong>${longDate(s)}</strong></p>`:""}
            <ul class="order-items">
                ${l.map(h=>`<li><span>${Number(h.quantity)}x ${escapeHTML(h.name)}, tamanho ${escapeHTML(h.size)}</span><span>${formatPrice(h.price*h.quantity)}</span></li>`).join("")}
                ${v?.value?`<li><span>Cupom ${escapeHTML(v.code)}</span><span>− ${formatPrice(v.value)}</span></li>`:""}
                ${d?`<li><span>Desconto dos pontos</span><span>− ${formatPrice(d)}</span></li>`:""}
                <li><span>Frete${p?`, ${escapeHTML(p.name)}`:""}</span><span>${u?formatPrice(u):"Grátis"}</span></li>
                <li class="order-total"><span>Total</span><span>${formatPrice(f)}</span></li>
            </ul>
            ${m?`<p>Este pedido rendeu ${m} pontos para quem tem conta.</p>`:""}
            ${n?trackingHTML(n):""}
            ${S?`<a class="btn" href="avaliar.html#${escapeHTML(S)}">Avaliar a compra</a>`:""}
            ${/^https:/.test(i)?`<a class="btn btn-primary" href="${escapeHTML(i)}">Pagar agora</a>`:""}
        </article>
    `},SIZE_MEASURES=[["largura","Largura"],["altura","Altura"],["manga","Manga"]],sizeTableHTML=e=>{const t=SIZE_GUIDE[e.category],a=e.sizes,o=a.filter(s=>!t.sizes[s]),n=s=>e.sizesOutOfStock.includes(s)?" is-out":"";return`
        <div class="size-table-wrap">
            <table class="size-table">
                <caption class="sr-only">Medidas da ${e.name} por tamanho, em centímetros</caption>
                <thead>
                    <tr>
                        <td></td>
                        ${a.map(s=>`<th scope="col" class="${n(s)}" data-guide-size="${s}">${s}${e.sizesOutOfStock.includes(s)?'<span class="sr-only"> (esgotado)</span>':""}</th>`).join("")}
                    </tr>
                </thead>
                <tbody>
                    ${SIZE_MEASURES.map(([s,i])=>`
                        <tr>
                            <th scope="row">${i}</th>
                            ${a.map(l=>`<td class="${n(l)}" data-guide-size="${l}">${t.sizes[l]?t.sizes[l][s]:"–"}</td>`).join("")}
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
        <p class="size-table-note">${t.note}${o.length?` Medidas do ${o.join(", ")} sob consulta.`:""}</p>
    `},markGuideSize=(e,t)=>{e.querySelectorAll("[data-guide-size]").forEach(a=>{a.classList.toggle("is-selected",a.dataset.guideSize===t)})},sizeDiagramHTML=e=>`
    <svg class="size-diagram" viewBox="0 0 350 300" role="img" aria-label="Camiseta com as três medidas: largura de um lado ao outro do corpo, altura do ombro até a barra e manga do ombro até o punho.">
        <defs>
            <marker id="size-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path class="size-diagram-tip" d="M0 0 8 4 0 8z"></path>
            </marker>
        </defs>
        <path class="size-diagram-tee" d="M130 30Q160 50 190 30L240 44 300 120 262 148 232 110V275H88V110L58 148 20 120 80 44Z"></path>
        <path class="size-diagram-seam" d="M130 30Q160 18 190 30M240 44 232 110M80 44 88 110"></path>
        <g class="size-diagram-measure">
            <line x1="92" y1="${e}" x2="228" y2="${e}" marker-start="url(#size-arrow)" marker-end="url(#size-arrow)"></line>
            <line x1="190" y1="34" x2="190" y2="271" marker-start="url(#size-arrow)" marker-end="url(#size-arrow)"></line>
            <line x1="252" y1="36" x2="312" y2="112" marker-start="url(#size-arrow)" marker-end="url(#size-arrow)"></line>
        </g>
        <g class="size-diagram-label">
            <text x="140" y="${e-9}" text-anchor="middle">Largura</text>
            <text transform="translate(181 200) rotate(-90)" text-anchor="middle">Altura</text>
            <text transform="translate(293 64) rotate(52)" text-anchor="middle">Manga</text>
        </g>
    </svg>
`,quickPanel=$("#quick-panel"),quickBody=$("#quick-body"),openQuickBuy=e=>{const t=findProduct(e);if(!t)return;const a=t.images[t.printSide];quickBody.innerHTML=`
        <div class="quick-head">
            <img src="${a.src}" alt="${a.alt}">
            <div>
                <h3 class="quick-name">${t.name}</h3>
                <p class="script quick-tagline">${t.tagline}</p>
                <p class="quick-price">${formatPrice(t.price)}</p>
                <p class="quick-installments">ou ${MAX_INSTALLMENTS}x de ${formatPrice(t.price/MAX_INSTALLMENTS)} sem juros</p>
            </div>
        </div>
        <fieldset class="selector-group">
            <legend class="selector-label">Tamanho</legend>
            <div class="size-options">
                ${t.sizes.map(s=>{const i=t.sizesOutOfStock.includes(s);return`<button type="button" class="size-btn${s===usualSize(t)?" is-usual":""}" data-quick-size="${s}" aria-pressed="false" ${i?`disabled aria-label="${s}, esgotado"`:""}>${s}</button>`}).join("")}
            </div>
        </fieldset>
        ${SIZE_GUIDE[t.category]?`
            <details class="quick-sizes">
                <summary>Ver medidas</summary>
                ${sizeTableHTML(t)}
            </details>
        `:""}
        <button type="button" class="btn btn-primary btn-block" id="quick-add" disabled>Escolha um tamanho</button>
        <a class="quick-more" href="product.html?id=${t.id}">Ver fotos, medidas e a história</a>
    `;let o=null;const n=$("#quick-add");quickBody.querySelectorAll("[data-quick-size]").forEach(s=>{s.addEventListener("click",()=>{o=s.dataset.quickSize,quickBody.querySelectorAll("[data-quick-size]").forEach(i=>{i.classList.toggle("active",i===s),i.setAttribute("aria-pressed",String(i===s))}),markGuideSize(quickBody,o),n.disabled=!1,n.textContent=`Colocar ${o} na sacola`})}),n.addEventListener("click",()=>{addToCart(t,t.colors[0].name,o),openCart()}),quickBody.querySelector(".quick-more").addEventListener("click",()=>quickPanel.close()),openPanel(quickPanel)};document.addEventListener("click",e=>{const t=e.target.closest("[data-quick]");t&&openQuickBuy(t.dataset.quick)});const searchPanel=$("#search-panel"),searchInput=$("#search-input"),searchResults=$("#search-results"),openSearch=()=>{searchInput.value="",searchResults.innerHTML="",openPanel(searchPanel),searchInput.focus()},searchToggle=$("#search-toggle");searchToggle&&searchToggle.addEventListener("click",openSearch),searchInput.addEventListener("input",e=>{const t=e.target.value.trim().toLowerCase();if(!t){searchResults.innerHTML="";return}const a=PRODUCTS.filter(o=>o.name.toLowerCase().includes(t)||o.tagline.toLowerCase().includes(t)||o.step.toLowerCase().includes(t)||o.category.toLowerCase().includes(t));if(a.length===0){searchResults.innerHTML='<p class="search-empty">Nenhuma peça com esse nome. Tente "scar", "process" ou "oversized".</p>';return}searchResults.innerHTML=a.map(o=>`
        <a href="product.html?id=${o.id}" class="search-result">
            <img src="${smallPhoto(o.images[o.printSide].src)}" alt="">
            <span class="search-result-name">${o.name}</span>
            <span class="search-result-price">${formatPrice(o.price)}</span>
        </a>
    `).join("")});const pageName=e=>e.split("/").pop().replace(".html","")||"index";$$("#menu-panel .menu-nav a").forEach(e=>{e.origin===location.origin&&!e.hash&&pageName(e.pathname)===pageName(location.pathname)&&e.setAttribute("aria-current","page")});const menuToggle=$("#menu-toggle");menuToggle&&menuToggle.addEventListener("click",()=>openPanel($("#menu-panel"))),$("#menu-search").addEventListener("click",openSearch),$("#menu-saved").addEventListener("click",openSaved);const INK_SHAPES={"phase-one":[1,"costas"],"the-process":[2,"costas"],"every-scar":[3,"costas"],"stay-hard":[4,"frente"]},COUNT=["","Uma","Duas","Três","Quatro"],CHAPTERS=PRODUCTS.filter(({slug:e,home:t,printSide:a,images:o})=>t!==!1&&INK_SHAPES[e]?.[1]===a&&o[a].src===`img/colecao/${e}-${a}-modelo.webp`),routeStages=$("#route-stages");if(routeStages){$("#hero-count").textContent=CHAPTERS.length>1?`${COUNT[CHAPTERS.length]} camisetas, ${COUNT[CHAPTERS.length].toLowerCase()} fases.`:"Uma camiseta, um processo.";const e=PRODUCTS.filter(t=>t.home!==!1&&!CHAPTERS.includes(t));$("#novas").hidden=!e.length,$("#novas-grid").innerHTML=e.slice(0,6).map(t=>productCardHTML(t)).join(""),routeStages.innerHTML=CHAPTERS.map((t,a)=>{const o=t.images[t.printSide],{cx:n,cy:s}=t.print;return`
            <article class="chapter" id="etapa-${a+1}" data-shape="${INK_SHAPES[t.slug][0]}" data-tone="${colors0IsDark(t)?"dark":"light"}" aria-labelledby="etapa-${a+1}-titulo">
                <div class="chapter-pin">
                    <div class="chapter-stage" aria-hidden="true"><div class="art-slot"></div></div>
                    <div class="scene" style="background: ${t.studio.backdrop}">
                        <img class="scene-photo" src="${o.src}" alt="${o.alt}" loading="lazy" decoding="async"
                             style="aspect-ratio: ${t.studio.ratio}; transform-origin: ${n*100}% ${s*100}%; --fade: ${t.studio.fade}">
                    </div>
                    <div class="scene-info" style="--studio: ${t.studio.floor}">
                        <h2 class="display scene-verb" id="etapa-${a+1}-titulo">${t.step}</h2>
                        <p class="scene-story">${t.story}</p>
                        <div class="scene-buy">
                            <div class="scene-product">
                                <a href="product.html?id=${t.id}">${t.name}</a>
                                <p>${t.oldPrice?`<s>${formatPrice(t.oldPrice)}</s> `:""}${formatPrice(t.price)}</p>
                            </div>
                            ${sizePickHTML(t)}
                            <a class="scene-more" href="product.html?id=${t.id}">Ver fotos e medidas</a>
                        </div>
                    </div>
                </div>
            </article>
        `}).join("")}window.DREVIK_PRINTS=CHAPTERS;const journeyNav=$("#journey-nav");journeyNav&&(journeyNav.innerHTML=`
        <ol>
            ${CHAPTERS.map((e,t)=>`
                <li><a href="#etapa-${t+1}" data-step="${t}"><span class="journey-bar"><span></span></span><span class="journey-name">${e.step}</span></a></li>
            `).join("")}
        </ol>
    `);const orderExample=$("#order-example");if(orderExample){const e=PRODUCTS.slice(0,2).map(({name:t,price:a})=>({name:t,price:a,size:"G",quantity:1}));orderExample.innerHTML=orderHTML({code:"DRV-7K2M4X",payment:"pago",stage:"enviado",items:e,shipping:0,total:e.reduce((t,a)=>t+a.price,0)})}const shopGrid=$("#shop-grid");if(shopGrid){let e="all",t="relevance";const a=$("#shop-results"),o=()=>{const n=e==="all"?[...PRODUCTS]:e==="new"?PRODUCTS.filter(s=>s.isNew):PRODUCTS.filter(s=>s.category===e);switch(t){case"price-asc":n.sort((s,i)=>s.price-i.price);break;case"price-desc":n.sort((s,i)=>i.price-s.price);break;case"name":n.sort((s,i)=>s.name.localeCompare(i.name));break}a.textContent=`${n.length} ${n.length===1?"peça":"peças"}`,shopGrid.innerHTML=n.length?n.map((s,i)=>productCardHTML(s,{eager:i<2})).join(""):'<p class="shop-empty">Nenhuma peça nesse filtro. Toque em "Todas" para ver a coleção inteira.</p>'};$$(".filter-btn").forEach(n=>{n.addEventListener("click",()=>{$$(".filter-btn").forEach(s=>{s.classList.toggle("active",s===n),s.setAttribute("aria-pressed",String(s===n))}),e=n.dataset.filter,o()})}),$("#sort-select").addEventListener("change",n=>{t=n.target.value,o()}),o()}const setupRestock=e=>{const t=$("#restock-form"),a=$("#restock-result");$("#restock-open").addEventListener("click",({currentTarget:o})=>{t.hidden=!t.hidden,o.setAttribute("aria-expanded",String(!t.hidden)),t.hidden||t.elements.email.focus()}),t.addEventListener("submit",async o=>{o.preventDefault();const{size:n,email:s}=Object.fromEntries(new FormData(t));if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim())){a.textContent="Confira o e-mail.",t.elements.email.focus();return}const i=t.querySelector("button");i.disabled=!0;try{const l=await fetch("/api/avise",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product:e.id,size:n,email:s.trim()})}),u=await l.json().catch(()=>({}));if(!l.ok)throw new Error(u.error);a.textContent=`Combinado. Quando o ${n} voltar, você recebe um e-mail.`}catch(l){a.textContent=(l instanceof TypeError?"":l.message)||"Não deu para anotar agora. Tente de novo."}i.disabled=!1})},REVIEW_FITS={pequeno:"Ficou pequena",certo:"Vestiu certo",grande:"Ficou grande"},showReviews=async e=>{const t=document.createElement("section");t.className="reviews-section",t.id="avaliacoes",t.setAttribute("aria-labelledby","reviews-title"),t.innerHTML='<h2 class="display related-title" id="reviews-title">Quem já veste</h2><div class="reviews-list" id="reviews-list"></div>',$(".story").after(t);try{const a=await fetch(`/api/avaliacao?peca=${e.id}`),{reviews:o}=await a.json();if(!o.length)throw new Error;const n=o.filter(({fit:s})=>s==="certo").length;t.querySelector("h2").insertAdjacentHTML("afterend",`<p class="reviews-sum"><strong>${String(e.reviews.average).replace(".",",")} de 5</strong> ${o.length>2?`Vestiu certo para ${n} de ${o.length}.`:""}</p>`),$("#reviews-list").innerHTML=o.map(({rating:s,fit:i,body:l,name:u,size:p,photo:d,reply:v,at:S})=>`
            <article class="review">
                ${d?`<img src="foto/avaliacao/${escapeHTML(d)}.webp" alt="Foto de ${escapeHTML(u)} com a ${e.name}" loading="lazy">`:""}
                <div class="stitches" role="img" aria-label="${s} de 5">${[1,2,3,4,5].map(m=>`<i${m<=s?' class="is-on"':""}></i>`).join("")}</div>
                ${l?`<p>${escapeHTML(l)}</p>`:""}
                <p class="review-who">${escapeHTML(u)}, tamanho ${escapeHTML(p)}. ${REVIEW_FITS[i]||""}, em <time datetime="${new Date(S).toISOString().slice(0,10)}">${new Date(S).toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</time></p>
                ${v?`<p class="review-reply"><strong>DREVIK</strong> ${escapeHTML(v)}</p>`:""}
            </article>`).join("")}catch{t.remove(),$(".product-rating")?.remove()}},productLayout=$("#product-layout");if(productLayout){const e=new URLSearchParams(window.location.search),t=findProduct(e.get("id"));if(!t)productLayout.innerHTML=`
            <div class="panel-empty product-missing">
                <h1>Peça não encontrada</h1>
                <p>Esse link não leva a nenhuma peça da coleção atual.</p>
                <a class="btn" href="shop.html">Ver a coleção</a>
            </div>
        `;else{document.title=`${t.name} | DREVIK`,$("#breadcrumb-product").textContent=t.name;const a=new URL(`product.html?id=${t.id}`,window.location.href).href,o=document.createElement("link");o.rel="canonical",o.href=a,document.head.appendChild(o),$('meta[name="description"]').content=t.story;const n=document.createElement("script");n.type="application/ld+json",n.textContent=JSON.stringify({"@context":"https://schema.org","@type":"Product",name:t.name,description:t.story,image:new URL(t.images[t.printSide].src,window.location.href).href,brand:{"@type":"Brand",name:"DREVIK"},...t.reviews?{aggregateRating:{"@type":"AggregateRating",ratingValue:t.reviews.average,reviewCount:t.reviews.count}}:{},offers:{"@type":"Offer",url:a,priceCurrency:"BRL",price:t.price.toFixed(2),itemCondition:"https://schema.org/NewCondition",availability:`https://schema.org/${t.isSoldOut?"SoldOut":"InStock"}`}}),document.head.appendChild(n),countVisit("peca",t.id);const s=t.printSide==="costas"?"frente":"costas",i=[t.images[t.printSide],t.images[s],t.images[`${t.printSide}Flat`],t.images[`${s}Flat`]].filter(Boolean).map(r=>({...r,src:r.src.replace("/colecao/","/galeria/1200/")})),l=r=>r.cortada?"is-cropped":r.fundo?.length===6?"is-soft":"";document.documentElement.dataset.tone=colors0IsDark(t)?"light":"dark";const u=t.colors,p=getWishlist().includes(t.id),d=t.isSoldOut?t.sizes:t.sizesOutOfStock,v=formatPrice(t.price/MAX_INSTALLMENTS),S=t.price*2>=FREE_SHIPPING_MIN,m=!!SIZE_GUIDE[t.category],f=m?`Olá, DREVIK! Estou em dúvida sobre o tamanho da ${t.name}. Pode me ajudar?`:`Olá, DREVIK! Quais são as medidas da ${t.name}? Quero escolher o tamanho certo.`,b=r=>{const c=i[r].fundo||[t.studio.floor],y=c.length===6?c:Array(6).fill(c[0]);[productLayout,$("#photo-panel")].forEach(O=>y.forEach((V,K)=>O.style.setProperty(`--wall-${K+1}`,V)));const[C,B,U]=y[1].match(/\w\w/g).map(O=>parseInt(O,16));document.body.dataset.stage=C*.3+B*.59+U*.11<110?"dark":"light",document.body.toggleAttribute("data-cropped",!!i[r].cortada)};b(0),productLayout.innerHTML=`
            <div class="gallery" role="group" aria-label="Fotos da ${t.name}">
                <div class="gallery-stage" id="photo-strip" tabindex="0" aria-label="Foto da peça. Deslize ou use as setas para trocar.">
                    ${i.map((r,c)=>`
                        <button type="button" class="photo-open ${l(r)}" data-photo="${c}" tabindex="-1" aria-label="Ampliar: ${r.alt}">
                            <img ${c===0?`style="view-transition-name: tee-${t.slug}" fetchpriority="high"`:'loading="lazy" decoding="async"'} src="${r.src}" alt="" width="1000" height="1250" draggable="false">
                        </button>
                    `).join("")}
                </div>
                <div class="gallery-thumbs" id="photo-thumbs">
                    ${i.map((r,c)=>`
                        <button type="button" data-thumb="${c}" aria-current="${c===0}" aria-label="Mostrar: ${r.alt}">
                            <img src="${r.src.replace("/1200/","/160/")}" alt="" width="160" height="200">
                        </button>
                    `).join("")}
                </div>
            </div>

            <div class="product-details">
                <h1 class="product-name">${t.name}</h1>
                <p class="script product-tagline">${t.tagline}</p>

                <div class="product-price-row">
                    ${t.oldPrice?`<s class="product-price-old">${formatPrice(t.oldPrice)}</s>`:""}
                    <strong class="product-price">${formatPrice(t.price)}</strong>
                    <span class="product-installments">ou ${MAX_INSTALLMENTS}x de ${v} sem juros</span>
                </div>
                ${t.reviews?`<a class="product-rating" href="#avaliacoes">${String(t.reviews.average).replace(".",",")} de 5, ${t.reviews.count} ${t.reviews.count===1?"avaliação":"avaliações"}</a>`:""}

                ${u.length>1?`
                    <div class="selector-group">
                        <span class="selector-label">Cor: <strong id="selected-color-name">${u[0].name}</strong></span>
                        <div class="color-options" id="color-options">
                            ${u.map((r,c)=>`
                                <button type="button" class="color-btn ${c===0?"active":""}"
                                        style="background-color: ${r.hex};"
                                        data-color="${r.name}"
                                        aria-pressed="${c===0}"
                                        aria-label="${r.name}"></button>
                            `).join("")}
                        </div>
                    </div>
                `:`
                    <p class="selector-label">Cor: <strong>${u[0].name}</strong></p>
                `}

                <fieldset class="selector-group" id="size-group">
                    <div class="size-header">
                        <legend class="selector-label">Tamanho</legend>
                        ${m?'<button type="button" class="size-help" id="size-guide-open">Ver medidas</button>':`<a class="size-help" href="${whatsappUrl(f)}" target="_blank" rel="noopener">Dúvida na medida? Pergunte</a>`}
                    </div>
                    <div class="size-options" id="size-options">
                        ${t.sizes.map(r=>{const c=t.sizesOutOfStock.includes(r);return`<button type="button" class="size-btn${r===usualSize(t)?" is-usual":""}" data-size="${r}" aria-pressed="false" ${c?`disabled aria-label="${r}, esgotado"`:""}>${r}</button>`}).join("")}
                    </div>
                    <p class="size-fit" id="size-fit" aria-live="polite"></p>
                    <p class="size-error" id="size-error" role="alert"></p>
                    ${d.length?`
                        <p class="size-note">${t.isSoldOut?"Todos os tamanhos esgotados.":`${d.join(", ")} esgotado.`} <button type="button" id="restock-open" aria-expanded="false" aria-controls="restock-form">Avisar quando voltar</button></p>`:""}
                </fieldset>

                ${d.length?`
                    <form class="restock-form" id="restock-form" novalidate hidden>
                        <div class="restock-sizes" role="radiogroup" aria-label="Tamanho">${d.map((r,c)=>`<label><input type="radio" name="size" value="${r}" ${c?"":"checked"}><span>${r}</span></label>`).join("")}</div>
                        <label class="pay-field"><span>Seu e-mail</span><input class="cep-input" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required></label>
                        <button type="submit" class="btn">Quero saber</button>
                        <p role="status" id="restock-result"></p>
                    </form>`:""}

                <div class="product-actions" id="product-actions">
                    <div class="product-actions-row">
                        <button type="button" class="btn btn-primary btn-block" id="btn-add-cart" ${t.isSoldOut?"disabled":""}>${t.isSoldOut?"Esgotado":"Colocar na sacola"}</button>
                        <button type="button" class="save-btn save-btn-inline ${p?"active":""}" data-save="${t.id}"
                                aria-pressed="${p}" aria-label="Salvar ${t.name}">${HEART_ICON}</button>
                    </div>
                    ${t.isSoldOut?"":'<button type="button" class="btn btn-block" id="btn-buy-now">Comprar agora</button>'}
                    <ul class="product-hints">
                        <li>Pix, boleto ou cartão, em até ${MAX_INSTALLMENTS}x sem juros. O frete aparece na sacola, pelo CEP.</li>
                        ${t.model?`<li>Na foto: ${t.model}.</li>`:""}
                        ${S?"<li>Levando duas peças, o frete sai grátis.</li>":""}
                    </ul>
                    ${t.fabric?.length?`<details class="product-fabric"><summary>Tecido e cuidados</summary><ul>${t.fabric.map(r=>`<li>${r}</li>`).join("")}</ul></details>`:""}
                    <button type="button" class="share-btn" id="share-product">Compartilhar esta peça</button>
                </div>

            </div>
        `,productLayout.insertAdjacentHTML("afterend",`
            <section class="story ${colors0IsDark(t)?"story-dark":"story-light"}" aria-labelledby="story-title">
                ${t.ink?`<img class="story-art" src="${t.ink}" alt="Estampa da ${t.name}" loading="lazy">`:""}
                <div class="story-text">
                    <h2 class="display" id="story-title">${t.step}</h2>
                    ${t.description.map(r=>`<p>${r}</p>`).join("")}
                    <ul>${t.details.map(r=>`<li>${r}</li>`).join("")}</ul>
                </div>
            </section>
        `),t.reviews&&showReviews(t),d.length&&setupRestock(t),$("#share-product").addEventListener("click",async()=>{const r=new URL(`peca/${t.slug}.html`,window.location.href).href;try{navigator.share?await navigator.share({title:`${t.name} | DREVIK`,text:t.tagline,url:r}):(await navigator.clipboard.writeText(r),showToast("Link copiado"))}catch(c){c.name!=="AbortError"&&showToast("Não foi possível compartilhar agora")}});const h=$("#size-body");m&&(h.innerHTML=`
                ${sizeDiagramHTML(SIZE_GUIDE[t.category].widthLineY)}
                ${sizeTableHTML(t)}
                <p class="size-guide-tip">Na dúvida, estenda uma camiseta sua em uma superfície plana, meça e compare com a tabela.</p>
                <a class="size-guide-ask" href="medidas.html#${t.category}">Comparar com uma camiseta minha</a>
                <a class="size-guide-ask" href="${whatsappUrl(f)}" target="_blank" rel="noopener">Ainda em dúvida? Pergunte no WhatsApp</a>
            `,$("#size-guide-open").addEventListener("click",()=>openPanel($("#size-panel"))));let E=u[0].name,g=null;const k=$$(".size-btn"),x=$("#size-group"),z=$("#size-error"),P=$("#buy-bar-btn");$$(".color-btn").forEach(r=>{r.addEventListener("click",()=>{$$(".color-btn").forEach(c=>{c.classList.toggle("active",c===r),c.setAttribute("aria-pressed",String(c===r))}),E=r.dataset.color,$("#selected-color-name").textContent=E})}),k.forEach(r=>{r.addEventListener("click",()=>{k.forEach(C=>{C.classList.toggle("active",C===r),C.setAttribute("aria-pressed",String(C===r))}),g=r.dataset.size,markGuideSize(h,g);const c=SIZE_GUIDE[t.category]?.sizes[g];$("#size-fit").textContent=c?`${g}: ${c.largura} cm de largura, ${c.altura} cm de altura, manga de ${c.manga} cm.`:"";const y=t.left?.[g];y&&$("#size-fit").insertAdjacentHTML("beforeend",` <strong>${y===1?"Última peça neste tamanho.":`Últimas ${y} neste tamanho.`}</strong>`),x.classList.remove("has-error"),z.textContent="",P.textContent=`Colocar ${g} na sacola`,t.isSoldOut||($("#btn-add-cart").textContent=`Colocar ${g} na sacola`)})}),usualSize(t)&&($("#size-fit").textContent=`Seu tamanho de sempre é ${usualSize(t)}.`);const D=()=>{if(g)return!0;x.classList.add("has-error"),z.textContent="Escolha um tamanho para continuar.",x.scrollIntoView({behavior:"smooth",block:"center"});const r=[...k].find(c=>!c.disabled);return r&&r.focus({preventScroll:!0}),!1},q=()=>{D()&&(addToCart(t,E,g),openCart())};t.isSoldOut||($("#btn-add-cart").addEventListener("click",q),P.addEventListener("click",q),$("#btn-buy-now").addEventListener("click",async()=>{D()&&(addToCart(t,E,g),await checkOnlinePayment(),paymentOffline?openCart():openPay())}));const N=$("#buy-bar");$("#buy-bar-name").textContent=t.name,$("#buy-bar-price").textContent=formatPrice(t.price),t.isSoldOut||new IntersectionObserver(([r])=>{N.hidden=r.isIntersecting}).observe($("#product-actions"));const _=$("#related-section"),w=$("#photo-strip"),R=$$("[data-thumb]"),L=()=>Math.round(w.scrollLeft/w.clientWidth),M=r=>{const c=Math.min(Math.max(r,0),i.length-1),y=window.matchMedia("(prefers-reduced-motion: reduce)").matches;w.scrollTo({left:c*w.clientWidth,behavior:y?"auto":"smooth"})};R.forEach((r,c)=>r.addEventListener("click",()=>M(c)));let A=0;w.addEventListener("scroll",()=>{const r=L();r===A||!i[r]||(A=r,b(r),R.forEach((c,y)=>c.setAttribute("aria-current",String(y===r))))},{passive:!0}),w.addEventListener("keydown",r=>{(r.key==="ArrowLeft"||r.key==="ArrowRight")&&(r.preventDefault(),M(L()+(r.key==="ArrowRight"?1:-1))),r.key==="Enter"&&r.target===w&&w.children[L()].click()});const H={frente:"Frente",costas:"Costas"};let I;const T=()=>I||=import("./visor.js").then(({createViewer:r})=>r({panel:$("#photo-panel"),photos:i.map((c,y)=>({...c,big:c.src.replace("/1200/","/2000/"),small:c.src.replace("/1200/","/160/"),shape:l(c),label:H[y%2?s:t.printSide]})),paint:b,pageImage:c=>(w.scrollTo({left:c*w.clientWidth,behavior:"instant"}),w.children[c].querySelector("img")),open:openPanel})).catch(()=>{I=null});document.readyState==="complete"?T():window.addEventListener("load",T,{once:!0}),w.addEventListener("click",async r=>{const c=r.target.closest("[data-photo]");if(!c)return;const y=r.pointerType==="mouse"&&r.detail?{x:r.clientX,y:r.clientY}:null;(await T())?.open(Number(c.dataset.photo),y)});const j=PRODUCTS.indexOf(t),F=[...PRODUCTS.slice(j+1),...PRODUCTS.slice(0,j)];_.hidden=!1,$("#related-grid").innerHTML=F.map(r=>productCardHTML(r)).join("")}}const siteHeader=$("#header");let lastScroll=window.scrollY;window.addEventListener("scroll",()=>{const e=window.scrollY;if(Math.abs(e-lastScroll)<6)return;const t=e>lastScroll&&e>80;siteHeader.classList.toggle("is-solid",e>24),document.documentElement.classList.toggle("header-away",t),lastScroll=e},{passive:!0}),applyWhatsappLinks(),updateBadges();const ordersPage=$("#orders-page");if(ordersPage){const e=new URLSearchParams(window.location.search),t=e.get("external_reference")||"",a=e.get("order_id")||"",o=/^DRV-/.test(t),n=$("#orders-title"),s=$("#orders-notice"),i=$("#orders-list"),l=$("#order-form"),u=$("#order-form-error"),p=async m=>{const f=await fetch("/api/pedido",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(m)}),b=await f.json().catch(()=>({}));if(!f.ok)throw new Error(b.error||"A consulta de pedidos está fora do ar no momento.");return b},d=m=>{try{const f=JSON.parse(localStorage.getItem(LAST_ORDER_KEY)),b=m.payment==="pago"||m.payment==="aguardando"&&!m.payUrl;if(f?.code!==m.code||!b)return;JSON.stringify(f.cart)===JSON.stringify(getCart())&&setCart([]),localStorage.removeItem(LAST_ORDER_KEY)}catch{}},v=m=>{m.payment==="pago"?(n.textContent="Pagamento aprovado",s.textContent=`Guarde o código ${m.code}: com ele e o seu WhatsApp você acompanha a entrega em qualquer aparelho.`):m.payment==="aguardando"&&!m.payUrl?(n.textContent="Falta confirmar",s.textContent="Pix e boleto aparecem aqui assim que o pagamento é confirmado."):(n.textContent="Pagamento não concluído",s.textContent=m.payUrl?"Suas peças continuam na sacola. Você pode tentar de novo pelo botão do pedido.":"Suas peças continuam na sacola. Abra a sacola para tentar de novo com outra forma de pagamento.")};loadAccount().then(({user:m})=>{$("#orders-account").hidden=m?!1:!account.active});const S=async()=>{const f=readList(ORDERS_KEY).map(({code:g,phone:k})=>({code:g,phone:k}));if(o&&/^ORD/i.test(a)&&!f.some(g=>g.code===t)&&f.unshift({code:t,payment:a}),!f.length){ordersPage.removeAttribute("aria-busy"),s.textContent="Informe o código do pedido e o WhatsApp usado na compra.";return}const h=(await Promise.allSettled(f.map(p))).filter(g=>g.status==="fulfilled").map(g=>g.value);i.innerHTML=h.map(orderHTML).join(""),h.forEach(d),ordersPage.removeAttribute("aria-busy");const E=o&&h.find(g=>g.code===t);E?v(E):o?(n.textContent="Não deu para confirmar agora",s.textContent=`O pagamento do pedido ${t} pode ter sido feito. Atualize a página em alguns minutos antes de pagar de novo.`):s.textContent=h.length?"":"Não foi possível carregar os pedidos deste aparelho. Busque pelo código."};l.addEventListener("submit",async m=>{m.preventDefault();const f=l.querySelector("button"),b={code:l.elements.code.value.trim().toUpperCase(),phone:l.elements.phone.value};u.textContent="",f.disabled=!0;try{const h=await p(b),E=readList(ORDERS_KEY).filter(g=>g.code!==h.code);writeList(ORDERS_KEY,[{code:h.code,phone:b.phone},...E].slice(0,10)),i.innerHTML=orderHTML(h),s.textContent="",i.scrollIntoView({block:"start"})}catch(h){u.textContent=h instanceof TypeError?"Confira a internet e tente de novo.":h.message}finally{f.disabled=!1}}),S()}cadastroNote.due()&&!$("#account-page")&&setTimeout(()=>import("./cadastro.js").then(({remind:e})=>e()).catch(()=>{}),2500);const helpIndex=$(".help-index");if(helpIndex){const e=[...$$(".help-index a")],t=e.map(n=>document.getElementById(n.hash.slice(1)));let a=-1;const o=()=>{const n=window.innerHeight*.3,s=window.scrollY+window.innerHeight>=t.at(-1).offsetTop+t.at(-1).offsetHeight,i=a>=0?a:s?t.length-1:Math.max(0,t.findLastIndex(l=>l.getBoundingClientRect().top<=n));e.forEach((l,u)=>{u===i?l.setAttribute("aria-current","true"):l.removeAttribute("aria-current")})};e.forEach((n,s)=>n.addEventListener("click",()=>{a=s,o()})),["wheel","touchmove","keydown"].forEach(n=>window.addEventListener(n,s=>{s.key!=="Enter"&&(a=-1)},{passive:!0})),window.addEventListener("scroll",o,{passive:!0}),o()}

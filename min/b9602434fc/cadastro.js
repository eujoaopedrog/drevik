import{createTag as T}from"./etiqueta.js";const p=[...new Set(PRODUCTS.map(({category:e})=>e))],f=4320*60*1e3,u=e=>(e.name||"").trim().length>=3,h=e=>`
    <label class="pay-field"><span>Nome completo</span>
        <input class="cep-input" name="name" autocomplete="name" maxlength="80" minlength="3" value="${escapeHTML(e.name||"")}" required></label>`;export const ITEMS=[{id:"contato",label:"o celular",title:"Seu celular",action:"perfil",why:"Vai junto com o pedido, caso a transportadora precise falar com você. Também serve para entrar na conta.",done:e=>!!e.phone&&u(e),fields:(e,a)=>`
            ${a||!u(e)?h(e):""}
            <div class="pay-field">
                <label for="cadastro-phone">Celular com DDD</label>
                <input class="cep-input" id="cadastro-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="(00) 00000-0000" value="${escapeHTML(formatPhone(e.phone||""))}" aria-describedby="cadastro-phone-hint" required>
                <p class="form-hint" id="cadastro-phone-hint" data-hint="" role="status"></p>
            </div>`,values:(e,a)=>({name:e.name,...a,cpf:""}),apply:(e,{name:a,phone:t})=>{e.name=a.trim(),e.phone=t.replace(/\D/g,"")}},{id:"entrega",label:"o endereço",title:"Onde entregar",action:"endereco",why:"Na próxima compra, o endereço já vem preenchido.",done:e=>!!e.place?.street,fields:({cep:e,place:a={}})=>{const t=(s,o)=>`<input class="cep-input" name="${s}" value="${escapeHTML(a?.[s]||"")}" ${o}>`;return`
            <label class="pay-field"><span>CEP</span>
                <input class="cep-input" name="cep" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000" value="${escapeHTML(formatCep(e||""))}" required></label>
            <p class="form-hint" data-cep-hint role="status"></p>
            <label class="pay-field"><span>Rua</span>${t("street",'autocomplete="address-line1" maxlength="80" required')}</label>
            <div class="pay-pair">
                <label class="pay-field"><span>Número</span>${t("number",'autocomplete="off" maxlength="10" placeholder="Ou S/N" required')}</label>
                <label class="pay-field"><span>Complemento</span>${t("complement",'autocomplete="address-line2" maxlength="40" placeholder="Opcional"')}</label>
            </div>
            <label class="pay-field"><span>Bairro</span>${t("district",'autocomplete="address-level3" maxlength="50" required')}</label>
            <div class="pay-pair pay-city">
                <label class="pay-field"><span>Cidade</span>${t("city",'autocomplete="address-level2" maxlength="50" required')}</label>
                <label class="pay-field"><span>Estado</span>${t("uf",'autocomplete="address-level1" autocapitalize="characters" maxlength="2" placeholder="PR" required')}</label>
            </div>`},values:(e,a)=>a,apply:(e,{cep:a,...t})=>{e.cep=a.replace(/\D/g,""),e.place={...t,uf:t.uf.toUpperCase()}}},{id:"tamanho",label:"o tamanho",title:"Seu tamanho",action:"tamanhos",why:"Ele fica marcado nas peças da loja.",done:e=>p.some(a=>e.sizes?.[a]),fields:e=>p.map(a=>{const t=PRODUCTS.filter(({category:o})=>o===a),s=[...new Set(t.flatMap(o=>o.sizes))];return`
                <fieldset class="home-fit" data-fit="${a}">
                    <legend>${a[0].toUpperCase()+a.slice(1)} <span>${t.map(({name:o})=>o.replace(" Tee","")).join(" e ")}</span></legend>
                    <div class="fit-options">${s.map(o=>`<label><input type="radio" name="${a}" value="${o}" ${e.sizes?.[a]===o?"checked":""}><span>${o}</span></label>`).join("")}</div>
                    <p class="form-hint" role="status"></p>
                </fieldset>`}).join(""),values:(e,a)=>a,apply:(e,a)=>{e.sizes={...a},saveUsualSizes(e.sizes)}},{id:"cpf",optional:!0,label:"o CPF",title:"Seu CPF",action:"perfil",why:"Serve para entrar na conta sem lembrar o e-mail. Mostramos só os dois últimos números.",done:e=>!!e.cpfEnd,fields:e=>`
            ${u(e)?"":h(e)}
            <div class="pay-field">
                <label for="cadastro-cpf">CPF</label>
                <input class="cep-input" id="cadastro-cpf" name="cpf" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="${e.cpfEnd?`Cadastrado, termina em ${escapeHTML(e.cpfEnd)}`:"000.000.000-00"}" aria-describedby="cadastro-cpf-hint" required>
                <p class="form-hint" id="cadastro-cpf-hint" data-hint="" role="status"></p>
            </div>`,values:(e,a)=>({name:e.name,phone:e.phone,...a}),apply:(e,{name:a,cpf:t})=>{e.name=a.trim(),e.cpfEnd=t.replace(/\D/g,"").slice(-2)}}],missingOf=e=>ITEMS.filter(a=>!a.optional&&!a.done(e)),sewnSides=e=>[!0,...ITEMS.filter(a=>!a.optional).map(a=>a.done(e))];const E=e=>{const a=e.map(({label:t})=>t);return a.length>1?`${a.slice(0,-1).join(", ")} e ${a.at(-1)}`:a[0]};export const missingText=e=>`${e.length>1?"Faltam":"Falta"} ${E(e)}.`;let l=null,b=null,n=null;const w=()=>{document.body.insertAdjacentHTML("beforeend",`
        <dialog class="panel panel-cadastro" id="cadastro-panel" aria-labelledby="cadastro-title" data-lenis-prevent>
            <div class="guest-tag" aria-hidden="true">
                <div class="tag">
                    <span class="logo-mark"></span>
                    <span class="script tag-lead"></span>
                    <span class="display tag-name"></span>
                    <span class="tag-foot"><span>Phase One</span><span>We Don’t Fold</span></span>
                    <svg class="tag-seam" viewBox="0 0 600 400"></svg>
                </div>
            </div>
            <form class="cadastro-form order-form" id="cadastro-form"></form>
        </dialog>`),l=$("#cadastro-panel"),b=T(l.querySelector(".guest-tag"));const e=$("#cadastro-form");l.addEventListener("click",({target:a})=>{a===l||a.closest("[data-close]")?l.close():a.closest("[data-skip]")&&S()}),l.addEventListener("close",()=>{!n.editing&&missingOf(n.user).length&&cadastroNote.later(f),n.onClose?.()}),e.addEventListener("submit",D),e.addEventListener("input",({target:a})=>{e.querySelector(".pay-error").textContent="",a.name==="cep"&&q(a),a.type==="radio"&&v()})},v=()=>$("#cadastro-form").querySelectorAll("[data-fit]").forEach(e=>{const a=e.querySelector(":checked")?.value,t=SIZE_GUIDE[e.dataset.fit]?.sizes[a];e.querySelector(".form-hint").textContent=t?`${t.largura} cm de largura, ${t.altura} cm de altura, manga de ${t.manga} cm.`:""});let m=0;const q=async e=>{const{elements:a}=e.form,t=e.form.querySelector("[data-cep-hint]"),s=++m;if(e.value=formatCep(e.value),t.textContent="",e.value.length===9){t.textContent="Buscando endereço...";try{const o=await(await fetch(`https://viacep.com.br/ws/${e.value.replace(/\D/g,"")}/json/`)).json();if(s!==m||!e.isConnected||(t.textContent=o.erro?"CEP não encontrado. Confira os números.":"",o.erro))return;[a.street.value,a.district.value,a.city.value,a.uf.value]=[o.logradouro||"",o.bairro||"",o.localidade||"",o.uf||""],(a.street.value?a.number:a.street).focus()}catch{s===m&&(t.textContent="Não foi possível buscar o endereço. Preencha os campos abaixo.")}}},y=()=>b.sides(n.user.name||"",sewnSides(n.user)),g=()=>{const{user:e,steps:a,at:t,editing:s}=n,o=a[t];$("#cadastro-form").innerHTML=`
        <div class="cadastro-top">
            <p>${s?"Seu cadastro":`Complete seu cadastro, ${t+1} de ${a.length}`}</p>
            <button type="button" class="panel-close" data-close>${s?"Fechar":"Depois"}</button>
        </div>
        <h2 class="display cadastro-title" id="cadastro-title" tabindex="-1">${o.title}</h2>
        <p>${o.why}</p>
        ${o.fields(e,s)}
        <p class="pay-error" role="alert"></p>
        <button type="submit" class="btn btn-primary btn-block">${s||t===a.length-1?"Salvar":"Salvar e continuar"}</button>
        ${!s&&a.length>1&&t<a.length-1?'<button type="button" class="link-btn" data-skip>Pular esta parte</button>':""}`;const{phone:c}=$("#cadastro-form").elements;c?.value&&checkField(c),o.id==="tamanho"&&v(),l.scrollTop=0,$("#cadastro-title").focus({preventScroll:!0})},L=()=>{$("#cadastro-form").innerHTML=`
        <div class="cadastro-top"><p>Tudo certo</p><button type="button" class="panel-close" data-close>Fechar</button></div>
        <h2 class="display cadastro-title" id="cadastro-title" tabindex="-1">Cadastro completo</h2>
        <p>Os quatro lados estão costurados. Na próxima compra, a entrega já vem preenchida.</p>
        <a class="btn btn-primary btn-block" href="shop.html">Ver a coleção</a>`,$("#cadastro-title").focus({preventScroll:!0})},S=()=>{n.at+=1,n.at<n.steps.length?g():!n.editing&&!missingOf(n.user).length?L():l.close()},D=async e=>{e.preventDefault();const a=e.currentTarget,t=a.querySelector(".pay-error");if(!t)return;const s=a.querySelector('[type="submit"]'),{user:o,steps:c,at:x}=n,i=c[x],d=i.values(o,Object.fromEntries(new FormData(a)));if(i.id==="tamanho"&&!p.some(r=>d[r])){t.textContent="Escolha pelo menos um tamanho.";return}s.disabled=!0;try{const r=await fetch("/api/conta",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:i.action,...d})}),C=await r.json().catch(()=>({}));if(!r.ok)throw new Error(C.error||"Não foi possível salvar. Tente de novo em alguns minutos.");i.apply(o,d),missingOf(o).length||cadastroNote.clear(),y(),n.onSaved?.(o),n.editing&&showToast("Dados salvos."),S()}catch(r){t.textContent=r instanceof TypeError?"Confira a internet e tente de novo.":r.message,s.disabled=!1}};export const openCadastro=(e,{only:a,onSaved:t,onClose:s}={})=>{const o=a?ITEMS.filter(({id:c})=>c===a):missingOf(e);o.length&&(l||w(),!l.open&&(n={user:e,steps:o,at:0,editing:!!a,onSaved:t,onClose:s},openPanel(l),y(),g()))},remind=async()=>{const{user:e}=await loadAccount(),a=e?missingOf(e):[];if(!a.length){cadastroNote.clear();return}if(document.querySelector("dialog[open]"))return;document.body.insertAdjacentHTML("beforeend",`
        <aside class="cadastro-card" id="cadastro-card" aria-labelledby="cadastro-card-title">
            <h2 class="display" id="cadastro-card-title">Complete seu cadastro</h2>
            <p>${missingText(a)} Leva um minuto.</p>
            <div>
                <button type="button" class="btn" data-go>Completar</button>
                <button type="button" class="link-btn" data-later>Depois</button>
            </div>
        </aside>`);const t=$("#cadastro-card");t.querySelector("[data-later]").addEventListener("click",()=>{cadastroNote.later(f),t.remove()}),t.querySelector("[data-go]").addEventListener("click",()=>{t.remove(),openCadastro(e)})};

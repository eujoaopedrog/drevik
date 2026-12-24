import{$ as u,fromInputTime as y,money as w,readNumber as h,safe as f,thumb as M,toInputTime as x}from"./painel-base.js";const q={frente:"Frente, no modelo",costas:"Costas, no modelo",frenteFlat:"Frente, só a peça",costasFlat:"Costas, só a peça"},A=[["colecao",1e3,.86],["colecao-560",560,.84],["galeria-160",160,.8],["galeria-1200",1200,.86],["galeria-2000",2e3,.84]],k=1250*1024,F=`

`;let m,n=null;const D=o=>o.active?o.launchAt>Date.now()?[`Entra na loja em ${new Date(o.launchAt).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}`,"wait"]:o.isSoldOut?["Esgotada","out"]:["Na loja","on"]:["Oculta","off"];export const renderProducts=()=>{const{products:o}=m.getStore();u("#panel-products-view").innerHTML=`
        <div class="view-bar"><p class="soft">A ordem daqui é a ordem da loja.</p><button type="button" class="btn btn-primary" data-new-product>Nova peça</button></div>
        <ul class="pieces">${o.map((e,t)=>{const[r,a]=D(e),s=Object.values(e.stock),i=s.reduce((c,{quantity:p,held:v})=>c+Math.max(0,p-v),0),l=e.cost?Math.round((1-e.cost/e.price)*100):null;return`<li data-id="${e.id}">
                <div class="piece-move"><button type="button" data-move="-1" aria-label="Subir ${f(e.name)}" ${t?"":"disabled"}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 10l5-5 5 5"/></svg></button><button type="button" data-move="1" aria-label="Descer ${f(e.name)}" ${t<o.length-1?"":"disabled"}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg></button></div>
                <button type="button" class="piece-photo" data-edit="${e.id}" aria-label="Editar ${f(e.name)}">${M(e)?`<img src="${f(M(e))}" alt="" loading="lazy">`:"<span>Sem foto</span>"}</button>
                <div class="piece-main"><h2>${f(e.name)}</h2><p class="state state-${a}">${r}</p></div>
                <dl>
                    <div><dt>Preço</dt><dd>${w(e.price)}${e.oldPrice?` <s>${w(e.oldPrice)}</s>`:""}</dd></div>
                    <div><dt>Margem</dt><dd>${l===null?"sem custo":`${l}%`}</dd></div>
                    <div><dt>Estoque</dt><dd>${s.length?i:"livre"}</dd></div>
                    <div><dt>Nota</dt><dd>${e.reviews?`${String(e.reviews.average).replace(".",",")} (${e.reviews.count})`:"sem notas"}</dd></div>
                </dl>
                <div class="piece-actions">
                    <button type="button" class="filter-btn" data-edit="${e.id}">Editar</button>
                    <button type="button" class="filter-btn" data-show="${e.active?0:1}">${e.active?"Ocultar":"Mostrar"}</button>
                    <button type="button" class="filter-btn" data-copy>Duplicar</button>
                    <button type="button" class="filter-btn" data-drop>Excluir</button>
                </div>
            </li>`}).join("")}</ul>`};const R=async o=>{try{return await createImageBitmap(o,{imageOrientation:"from-image"})}catch{throw new Error("Não deu para abrir esta foto. Use JPG, PNG ou WebP.")}},S=(o,e)=>{const t=document.createElement("canvas");t.width=e,t.height=Math.round(e*1.25);const r=Math.max(t.width/o.width,t.height/o.height),a=t.getContext("2d");return a.fillStyle="#ffffff",a.fillRect(0,0,t.width,t.height),a.imageSmoothingQuality="high",a.drawImage(o,(t.width-o.width*r)/2,(t.height-o.height*r)/2,o.width*r,o.height*r),t},U=o=>{const t=S(o,160).getContext("2d");return[0,156].flatMap(r=>[0,96,190].map(a=>{const{data:s}=t.getImageData(r,a,4,10);return`#${[0,1,2].map(l=>Math.round(s.filter((c,p)=>p%4===l).reduce((c,p)=>c+p,0)/(s.length/4))).map(l=>l.toString(16).padStart(2,"0")).join("")}`}))},z=async(o,e)=>{for(let t=e;t>.3;t-=.12){const r=await new Promise(s=>o.toBlob(s,"image/webp",t)).then(s=>s?.type==="image/webp"?s:new Promise(i=>o.toBlob(i,"image/jpeg",t))),a=await new Promise((s,i)=>{const l=new FileReader;l.onload=()=>s(l.result.split(",")[1]),l.onerror=()=>i(new Error("Não deu para preparar esta foto.")),l.readAsDataURL(r)});if(a.length<k)return a}throw new Error("A foto ficou grande demais. Tente outra.")},B=async(o,e)=>{const t=[...crypto.getRandomValues(new Uint8Array(12))].map(r=>r.toString(16).padStart(2,"0")).join("");for(const[r,[a,s,i]]of A.entries()){e(r/A.length);const l=await fetch(`/api/foto?id=${t}&tamanho=${a}`,{method:"POST",headers:{Authorization:`Bearer ${encodeURIComponent(m.getPassword())}`,"Content-Type":"text/plain"},body:await z(S(o,s),i)});if(!l.ok)throw new Error((await l.json().catch(()=>({}))).error||"A foto não subiu. Tente de novo.")}return`foto/colecao/${t}.webp`},d=(o,e,t="")=>`<label>${o}${e}${t?`<small>${t}</small>`:""}</label>`,O=o=>{const e=n.images[o],t=e&&(e.preview||e.src.replace("/colecao/","/colecao/560/"));return`<div class="slot" data-slot="${o}">
        <div class="slot-frame">${e?`<img src="${f(t)}" alt=""><i style="left:${e.estampa[0]*100}%;top:${e.estampa[1]*100}%"></i>`:""}<p></p></div>
        <label class="slot-pick"><input type="file" accept="image/jpeg,image/png,image/webp" data-file="${o}"><span>${e?"Trocar foto":"Escolher foto"}</span></label>
        <small>${q[o]}${["frente","costas"].includes(o)?"":", opcional"}</small>
    </div>`},C=({name:o="",hex:e="#111111"}={})=>`<div class="color-row"><input type="color" name="colorHex" value="${e}" aria-label="Cor"><input name="colorName" maxlength="30" placeholder="Preto" value="${f(o)}" aria-label="Nome da cor"><button type="button" class="filter-btn" data-color-drop>Tirar</button></div>`,b=(o,e,t)=>`<label class="check"><input type="checkbox" name="${o}" ${t?"checked":""}> <span>${e}</span></label>`,P=o=>{const{sizes:e}=m.getStore();n=structuredClone(o||{name:"",basePrice:0,category:"oversized",printSide:"costas",colors:[{name:"Preto",hex:"#111111"}],sizes:["P","M","G","GG"],images:{},active:!0,home:!0,isNew:!0}),n.images||={};const t=u("#sheet"),r=a=>f(n[a]??"");t.innerHTML=`<form id="product-form" novalidate>
        <header><h2 id="sheet-title">${n.id?r("name"):"Nova peça"}</h2><button type="button" class="filter-btn" data-close>Fechar</button></header>
        <div class="sheet-body">
            <fieldset><legend>Fotos</legend>
                <p class="soft">A loja recorta em 4 por 5. Toque no centro da estampa: é para lá que o zoom da loja vai.</p>
                <div class="slots">${Object.keys(q).map(O).join("")}</div>
            </fieldset>
            <fieldset><legend>Peça</legend>
                <div class="fields">
                    ${d("Nome",`<input name="name" maxlength="60" required value="${r("name")}">`)}
                    ${d("Frase curta",`<input name="tagline" maxlength="80" value="${r("tagline")}">`)}
                    ${d("Modelagem",`<select name="category"><option value="oversized">Oversized</option><option value="regular" ${n.category==="regular"?"selected":""}>Regular</option></select>`)}
                    ${d("Lado da estampa principal",`<select name="printSide"><option value="costas">Costas</option><option value="frente" ${n.printSide==="frente"?"selected":""}>Frente</option></select>`)}
                </div>
                <div class="chips" role="group" aria-label="Tamanhos à venda">${e.map(a=>`<label><input type="checkbox" name="sizes" value="${a}" ${n.sizes.includes(a)?"checked":""}><span>${a}</span></label>`).join("")}</div>
                <div class="colors">${n.colors.map(C).join("")}</div>
                <button type="button" class="link" data-color-add>Mais uma cor</button>
            </fieldset>
            <fieldset><legend>Preço</legend>
                <div class="fields">
                    ${d("Preço",`<input name="price" inputmode="decimal" required value="${n.basePrice?String(n.basePrice.toFixed(2)).replace(".",","):""}">`)}
                    ${d("Preço antigo, riscado",`<input name="oldPrice" inputmode="decimal" value="${n.baseOldPrice?String(n.baseOldPrice.toFixed(2)).replace(".",","):""}">`,"Só use um preço que já foi cobrado.")}
                    ${d("Custo da peça",`<input name="cost" inputmode="decimal" value="${n.cost?String(n.cost.toFixed(2)).replace(".",","):""}">`,"Só você vê.")}
                </div>
                <p class="advice" id="margin"></p>
                <details ${n.promo?"open":""}><summary>Promoção com data para começar e acabar</summary><div class="fields">
                    ${d("Preço na promoção",`<input name="promoPrice" inputmode="decimal" value="${n.promo?String(n.promo.price.toFixed(2)).replace(".",","):""}">`)}
                    ${d("Começa",`<input type="datetime-local" name="promoFrom" value="${x(n.promo?.from)}">`)}
                    ${d("Acaba",`<input type="datetime-local" name="promoUntil" value="${x(n.promo?.until)}">`)}
                </div></details>
            </fieldset>
            <fieldset><legend>Texto da página</legend>
                <div class="fields">
                    ${d("Etapa da coleção",`<input name="step" maxlength="24" placeholder="Começar" value="${r("step")}">`)}
                    ${d("Modelo da foto",`<input name="model" maxlength="120" placeholder="1,80 m, veste G" value="${r("model")}">`)}
                </div>
                ${d("Resumo",`<textarea name="story" rows="2" maxlength="240">${r("story")}</textarea>`)}
                ${d("Descrição",`<textarea name="description" rows="8" maxlength="6000">${f((n.description||[]).join(F))}</textarea>`,"Uma linha em branco separa os parágrafos.")}
                <div class="fields">
                    ${d("Detalhes",`<textarea name="details" rows="4">${f((n.details||[]).join(`
`))}</textarea>`,"Um por linha.")}
                    ${d("Tecido e cuidados",`<textarea name="fabric" rows="4" placeholder="Composição, gramatura e como lavar">${f((n.fabric||[]).join(`
`))}</textarea>`,"Um por linha.")}
                </div>
            </fieldset>
            <fieldset><legend>Na loja</legend>
                ${b("active","Mostrar na loja",n.active)}
                ${b("home","Mostrar na página inicial",n.home)}
                ${b("isNew","Marcar como novidade",n.isNew)}
                ${b("isSoldOut","Marcar como esgotada, mesmo com estoque",n.baseSoldOut)}
                <div class="fields">${d("Lançar em uma data",`<input type="datetime-local" name="launchAt" value="${x(n.launchAt)}">`,"Até lá, ninguém vê a peça.")}</div>
            </fieldset>
        </div>
        <footer><p id="product-error" role="alert"></p><button type="submit" class="btn btn-primary">${n.id?"Salvar peça":"Criar peça"}</button></footer>
    </form>`,t.showModal(),t.querySelector(".sheet-body").scrollTop=0,T()},T=()=>{const o=u("#product-form"),[e,t]=[o.elements.price.value,o.elements.cost.value].map(h),r=m.getStore().shop.feePercent||0,a=e-t-e*r/100;u("#margin").textContent=e&&t?`Sobram ${w(a)} por peça, ${Math.round(a/e*100)}% do preço${r?`, já sem a taxa de ${String(r).replace(".",",")}%`:""}.`:"Com o custo preenchido, o lucro de cada peça aparece aqui."},N=async o=>{const e=o.dataset.file,[t]=o.files,r=o.closest(".slot");if(!t)return;const a=r.querySelector(".slot-frame p");u("#sheet").dataset.busy=Number(u("#sheet").dataset.busy||0)+1;const s=n;try{a.textContent="Preparando...";const i=await R(t);if(i.width<800)throw new Error("Esta foto é pequena. Use uma com 1200 pixels de largura ou mais.");const l=await B(i,c=>{a.textContent=`Enviando ${Math.round(c*100)}%`});if(s!==n)return;n.images[e]={src:l,preview:S(i,320).toDataURL("image/jpeg",.8),fundo:U(i),estampa:n.images[e]?.estampa||[.5,e.startsWith("costas")?.45:.4,.33]},r.outerHTML=O(e)}catch(i){a.textContent=i.message}finally{u("#sheet").dataset.busy=Number(u("#sheet").dataset.busy)-1}},j=(o,e=`
`)=>o.split(e).map(t=>t.trim()).filter(Boolean),H=o=>{const e=Object.fromEntries(new FormData(o)),t=h(e.promoPrice);return{id:n.id,ink:n.ink,name:e.name,tagline:e.tagline,category:e.category,printSide:e.printSide,step:e.step,model:e.model,story:e.story,price:h(e.price),oldPrice:h(e.oldPrice)||null,cost:h(e.cost),promo:t?{price:t,from:y(e.promoFrom),until:y(e.promoUntil)}:null,description:j(e.description,/\n\s*\n/),details:j(e.details),fabric:j(e.fabric),sizes:new FormData(o).getAll("sizes"),colors:[...o.querySelectorAll(".color-row")].map(r=>({hex:r.querySelector('[type="color"]').value,name:r.querySelector('[name="colorName"]').value})),images:Object.fromEntries(Object.entries(n.images).map(([r,{src:a,alt:s,fundo:i,estampa:l}])=>[r,{src:a,alt:s,fundo:i,estampa:l}])),launchAt:y(e.launchAt),...Object.fromEntries(["active","home","isNew","isSoldOut"].map(r=>[r,o.elements[r].checked]))}};export const setupProducts=o=>{m=o;const e=async(a,s)=>{try{await m.manage(a),await m.load(),m.say(s)}catch(i){m.say(i.message)}};u("#panel-products-view").addEventListener("click",async a=>{const{target:s}=a,{products:i}=m.getStore();if(s.closest("[data-new-product]")){P();return}const l=s.closest("[data-id]")?.dataset.id,c=i.find(g=>g.id===l);if(!c)return;s.closest("[data-edit]")&&P(c);const p=s.closest("[data-show]");p&&e({action:"show",id:l,active:p.dataset.show==="1"},p.dataset.show==="1"?`${c.name} está na loja.`:`${c.name} saiu da loja.`);const v=s.closest("[data-move]");if(v){const g=i.map(E=>E.id),$=g.indexOf(l);g.splice($+Number(v.dataset.move),0,g.splice($,1)[0]),e({action:"order",ids:g},"Ordem salva.")}if(s.closest("[data-copy]")){const{id:g,slug:$,ink:E,stock:G,seed:I,...L}=c;P({...L,name:`${c.name} 2`,active:!1})}s.closest("[data-drop]")&&await m.confirmAction({title:`Excluir ${c.name}?`,text:"Ela sai da loja com o estoque e a lista de aviso. Os pedidos já feitos continuam guardados. Se quiser só tirar por um tempo, use Ocultar.",yes:"Excluir",no:"Manter"})&&e({action:"remove",id:l},`${c.name} foi excluída.`)});const t=u("#sheet"),r=async()=>{t.querySelector("[data-dirty]")&&!await m.confirmAction({title:"Sair sem salvar?",text:"O que você mudou nesta ficha será perdido.",yes:"Sair",no:"Continuar editando"})||(n=null,t.close())};t.addEventListener("cancel",a=>{a.target===t&&(a.preventDefault(),r())}),t.addEventListener("input",a=>{const s=a.target.closest("form");s.dataset.dirty="",s.querySelector('[role="alert"]').textContent="",s.id==="product-form"&&T()}),t.addEventListener("change",a=>{a.target.dataset.file&&N(a.target)}),t.addEventListener("dragover",a=>{a.target.closest(".slot")&&a.preventDefault()}),t.addEventListener("drop",a=>{const s=a.target.closest(".slot");if(!s||!a.dataTransfer.files.length)return;a.preventDefault();const i=s.querySelector('[type="file"]');i.files=a.dataTransfer.files,t.querySelector("form").dataset.dirty="",N(i)}),t.addEventListener("click",a=>{const{target:s}=a;s.closest("[data-close]")&&r(),s.closest("[data-color-add]")&&t.querySelector(".colors").insertAdjacentHTML("beforeend",C()),s.closest("[data-color-drop]")&&s.closest(".color-row").remove();const i=s.closest(".slot-frame"),l=i&&n?.images[i.closest(".slot").dataset.slot];if(l){const c=i.getBoundingClientRect();l.estampa=[(a.clientX-c.left)/c.width,(a.clientY-c.top)/c.height,l.estampa[2]].map(p=>Math.round(Math.min(1,Math.max(0,p))*1e3)/1e3),Object.assign(i.querySelector("i").style,{left:`${l.estampa[0]*100}%`,top:`${l.estampa[1]*100}%`}),t.querySelector("form").dataset.dirty=""}}),t.addEventListener("submit",async a=>{if(a.target.id!=="product-form")return;a.preventDefault();const s=a.target,i=u("#product-error");if(Number(t.dataset.busy)){i.textContent="Espere as fotos terminarem de subir.";return}const l=s.querySelector('[type="submit"]');l.disabled=!0,i.textContent="";try{const c=H(s);await m.manage({action:"product",product:c}),n=null,t.close(),await m.load(),m.say(c.active?`${c.name} salva. A loja já mostra a mudança.`:`${c.name} salva, ainda oculta.`)}catch(c){i.textContent=c.message,l.disabled=!1}})};

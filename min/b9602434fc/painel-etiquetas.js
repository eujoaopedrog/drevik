import{$ as p,cityOf as P,money as y,plural as O,safe as b}from"./painel-base.js";const g=40,S=["name","document","phone","email","cep","street","number","complement","district","city","uf","weight","height","width","length","prepDays"],x=e=>e.payment==="pago"&&e.stage==="preparando",q=e=>x(e)&&e.label?.status==="pronta",k={carrinho:"A compra não terminou. Confira o saldo no Melhor Envio e tente de novo.",paga:"Etiqueta paga, mas ainda não gerada. Clique de novo para terminar, sem pagar outra vez.",cancelada:"A etiqueta anterior foi cancelada.",vencida:"A etiqueta anterior venceu sem ser usada."};let w={};const j=e=>`
    <div>
        <h3>${e.code}</h3>
        <p>${b(e.customer.name)}, ${b(P(e.customer))}</p>
        <p>${e.items.map(a=>`${a.quantity}x ${b(a.name)} ${b(a.size)}`).join(", ")}</p>
    </div>`,N=e=>{const a=w[e.delivery?.id]?e.delivery.id:"",l=e.label&&["carrinho","paga"].includes(e.label.status),o=a&&e.delivery.cost?`, ${y(e.delivery.cost)}`:"";return`
    <form class="label-row" data-buy="${e.code}">
        ${j(e)}
        <div>
            ${e.label?`<p>${k[e.label.status]||""}</p>`:""}
            ${l?"":`<div class="label-fields">
                <label>Forma de envio
                    <select name="service" required>
                        ${a?"":'<option value="">Escolha</option>'}
                        ${Object.entries(w).map(([i,{name:c}])=>`<option value="${i}" ${i===a?"selected":""}>${b(c)}${i===a?o:""}</option>`).join("")}
                    </select>
                </label>
                <label>Chave da nota fiscal, se tiver
                    <input name="invoice" inputmode="numeric" maxlength="54" autocomplete="off" placeholder="44 números">
                </label>
            </div>`}
        </div>
        <button type="submit" class="btn btn-primary">${l?"Terminar compra":"Comprar etiqueta"}</button>
    </form>`},T=e=>`
    <div class="label-row" data-code="${e.code}">
        ${j(e)}
        <p>${e.delivery?b(e.delivery.name):""}${e.label.cost?`<br>Custou ${y(e.label.cost)}`:""}${e.tracking?`<br>Rastreio ${b(e.tracking)}`:""}</p>
        <div class="panel-actions">
            <button type="button" class="filter-btn" data-print="${e.code}">Imprimir</button>
            <button type="button" class="filter-btn" data-unlabel="${e.code}">Cancelar etiqueta</button>
        </div>
    </div>`,A=(e,a,l,o,i)=>`
    <section class="label-group">
        <header><h2>${e} (${a.length})</h2>${a.length>1?o:""}</header>
        ${a.length?a.map(l).join(""):`<p>${i}</p>`}
    </section>`;export const renderLabels=(e,a)=>{w=a.services;const l=e.filter(q),o=e.filter(i=>x(i)&&!q(i));p("#labels-warning").textContent=a.active?a.ready?"":"Falta preencher o remetente em Envio. Sem ele, não dá para calcular o frete nem comprar etiqueta.":"Falta cadastrar a chave do Melhor Envio na Cloudflare. Até lá, a loja cobra o frete fixo por região.",p("#labels").hidden=!a.active||!a.ready,p("#labels").innerHTML=A("Prontas para imprimir",l,T,`<button type="button" class="btn btn-primary" data-print-all>Imprimir ${l.length>g?`as ${g} primeiras`:"todas"}</button>`,"As etiquetas compradas aparecem aqui.")+A("Falta comprar",o,N,'<button type="button" class="btn" data-buy-all>Comprar todas</button>',"Nenhum pedido esperando etiqueta.")},renderShipping=({active:e,ready:a,settings:l,services:o})=>{const i=p("#shipping-form");S.forEach(c=>{i.elements.namedItem(c).value=l[c]}),p("#shipping-services").innerHTML=Object.entries(o).map(([c,{name:h,invoice:v}])=>`<label><input type="checkbox" name="services" value="${c}" ${l.services.includes(c)?"checked":""}> ${b(h)}${v?", só com nota fiscal":""}</label>`).join(""),p("#shipping-status").textContent=e?a?"O frete é calculado na hora, com estes dados.":"Preencha os dados para a loja calcular o frete e comprar etiquetas.":"Falta cadastrar a chave do Melhor Envio na Cloudflare."},setupLabels=({request:e,load:a,confirmAction:l,say:o,getOrders:i})=>{const c=n=>e({method:"POST",body:JSON.stringify(n)}),h=(n,t)=>t===n.delivery?.id?n.delivery.cost||0:null,v=async n=>{const t=n.map(r=>({order:i().find(m=>m.code===r.dataset.buy),service:r.elements.service?.value||"",invoice:r.elements.invoice?.value||""})),s=t.map(({order:r,service:m})=>h(r,m)),u=s.every(r=>r!==null),d=s.reduce((r,m)=>r+(m||0),0),$=O(t.length,"etiqueta","etiquetas");if(!await l({title:t.length===1?`Comprar a etiqueta de ${t[0].order.code}?`:`Comprar ${$}?`,text:`${u?`O custo previsto é ${y(d)}. `:""}O valor sai do saldo da sua carteira no Melhor Envio.`,yes:"Comprar",no:"Voltar"}))return;const f=[];document.querySelectorAll("#labels button").forEach(r=>{r.disabled=!0});for(const[r,{order:m,service:I,invoice:L}]of t.entries()){o(`Comprando etiqueta ${r+1} de ${t.length}...`);try{await c({label:m.code,service:I,invoice:L})}catch(M){f.push(`${m.code}: ${M.message}`)}}await a();const C=t.length-f.length;o([C?`${O(C,"etiqueta comprada","etiquetas compradas")}.`:"",...f].filter(Boolean).join(" "))},E=async n=>{const t=window.open("about:blank");o("Preparando a impressão...");try{const{url:s}=await c({print:n});t?(t.opener=null,t.location.replace(s),o("As etiquetas abriram em outra aba. Se pedir login, entre na sua conta do Melhor Envio.")):o("O navegador bloqueou a aba. Libere pop-ups para este site e clique de novo.")}catch(s){t?.close(),o(s.message)}};p("#labels").addEventListener("submit",n=>{n.preventDefault(),v([n.target])}),p("#labels").addEventListener("click",async n=>{const{target:t}=n;if(t.closest("[data-print]")&&E([t.closest("[data-print]").dataset.print]),t.closest("[data-print-all]")&&E(i().filter(q).slice(0,g).map(u=>u.code)),t.closest("[data-buy-all]")){const u=[...document.querySelectorAll("[data-buy]")],d=u.find($=>!$.checkValidity());d?d.reportValidity():v(u)}const s=t.closest("[data-unlabel]")?.dataset.unlabel;if(!(!s||!await l({title:`Cancelar a etiqueta de ${s}?`,text:"Só funciona antes de postar. O Melhor Envio devolve o valor para a sua carteira.",yes:"Cancelar etiqueta",no:"Voltar"})))try{await c({unlabel:s}),await a(),o(`Etiqueta de ${s} cancelada.`)}catch(u){o(u.message)}}),p("#shipping-form").addEventListener("submit",async n=>{n.preventDefault();const t=n.target,s=t.querySelector('[type="submit"]'),u=Object.fromEntries(S.map(d=>[d,t.elements.namedItem(d).value]));u.services=[...t.querySelectorAll('[name="services"]:checked')].map(d=>d.value),s.disabled=!0;try{await c({settings:u}),await a(),o("Dados de envio salvos.")}catch(d){o(d.message)}finally{s.disabled=!1,window.scrollTo(0,0)}})};

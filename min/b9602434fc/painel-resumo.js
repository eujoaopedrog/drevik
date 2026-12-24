import{DAY as b,cityOf as O,dayStart as L,money as m,plural as x,safe as y,sum as h}from"./painel-base.js";export const PERIODS={7:"7 dias",30:"30 dias",90:"90 dias",0:"Desde o início"};const C=8,F=s=>h(s.items,r=>r.quantity),M=s=>{const r=new Map;return s.forEach(({key:a,name:d,amount:t,revenue:e,search:c})=>{const o=r.get(a)||{name:d,search:c,amount:0,revenue:0};o.amount+=t,o.revenue+=e,r.set(a,o)}),[...r.values()].sort((a,d)=>d.amount-a.amount||d.revenue-a.revenue)},j=s=>{const r=s.flatMap(t=>t.items),a=(t,e,c,o)=>({key:t,name:e,search:o,amount:c.quantity,revenue:c.quantity*c.price}),d=globalThis.DREVIK_CATALOG.products.map(({id:t,name:e})=>({key:t,name:e,search:e,amount:0,revenue:0}));return{products:M([...r.map(t=>a(t.id,t.name,t,t.name)),...d]),sizes:M(r.map(t=>a(t.size,`Tamanho ${t.size}`,t))),customers:M(s.map(t=>({key:t.customer.phone,name:t.customer.name,search:t.customer.phone,amount:1,revenue:t.total}))).sort((t,e)=>e.revenue-t.revenue),cities:M(s.map(t=>{const e=O(t.customer);return{key:e,name:e,search:e,amount:1,revenue:t.total}}))}},D=(s,r,a,d,t,e)=>{const c=Math.max(1,...a.map(e));return`
        <section class="summary-block">
            <header><h2>${s}</h2><p class="summary-soft">${r}</p></header>
            ${a.length?`<ol class="rank">${a.slice(0,C).map(o=>`
                <li><button type="button" data-search="${y(o.search??"")}" data-size="${o.search?"":y(o.name.replace("Tamanho ",""))}" aria-label="Ver pedidos: ${y(o.name)}">
                    <span class="rank-name">${y(o.name)}</span>
                    <span class="rank-value">${d(o)}</span>
                    <span class="rank-bar" style="--size: ${(e(o)/c*100).toFixed(1)}%"></span>
                    <span class="rank-note">${t(o)}</span>
                </button></li>`).join("")}</ol>`:'<p class="summary-soft">Nenhuma venda neste período.</p>'}
        </section>`},H=(s,r)=>{const a=L(Date.now()),d=o=>new Date(o).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}),t=[],e=Math.min(a,...s.map(o=>L(o.createdAt))),c=r||Math.round((a-e)/b)+1;if(c>120){const o=new Date(e);for(let l=new Date(o.getFullYear(),o.getMonth(),1);l<=a;l=new Date(l.getFullYear(),l.getMonth()+1,1)){const p=l.toLocaleDateString("pt-BR",{month:"short",year:"2-digit"});t.push({start:l.getTime(),label:p,full:l.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})})}}else{const o=c>31?7:1,l=new Date(a);for(let p=Math.ceil(c/o)-1;p>=0;p--){const i=new Date(l.getFullYear(),l.getMonth(),l.getDate()-p*o-(o-1)).getTime();t.push({start:i,label:d(i),full:o===1?new Date(i).toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}):`Semana de ${d(i)}`})}}return t.forEach((o,l)=>{const p=s.filter(i=>i.createdAt>=o.start&&(l===t.length-1||i.createdAt<t[l+1].start));o.count=p.length,o.revenue=h(p,i=>i.total)}),{buckets:t,unit:c>120?"mês":c>31?"semana":"dia"}},N=s=>{const r=10**Math.floor(Math.log10(Math.max(s,10)));return[1,2,4,5,10].map(a=>a*r).find(a=>a>=s)},S=s=>`R$ ${s.toLocaleString("pt-BR")}`,W=({buckets:s,unit:r})=>{const a=N(Math.max(...s.map(e=>e.revenue))),d=s[Math.floor((s.length-1)/2)],t=s.length>2?[s[0],d,s.at(-1)]:s;return`
        <section class="summary-block summary-wide">
            <header><h2>Vendas por ${r}</h2></header>
            <div class="sales-chart">
                <div class="sales-axis" aria-hidden="true"><span>${S(a)}</span><span>${S(a/2)}</span><span>0</span></div>
                <div class="sales-plot">${s.map((e,c)=>`
                    <button type="button" class="sales-bar" data-bar="${c}" aria-label="${e.full}: ${m(e.revenue)}, ${x(e.count,"pedido","pedidos")}">
                        ${e.revenue?`<span style="--size: ${(e.revenue/a*100).toFixed(1)}%"></span>`:""}
                    </button>`).join("")}
                </div>
                <div class="sales-dates" aria-hidden="true">${t.map(({label:e})=>`<span>${e}</span>`).join("")}</div>
            </div>
            <details class="summary-table">
                <summary>Ver em tabela</summary>
                <table>
                    <thead><tr><th scope="col">Período</th><th scope="col">Pedidos</th><th scope="col">Vendas</th></tr></thead>
                    <tbody>${s.filter(e=>e.count).reverse().map(e=>`<tr><th scope="row">${e.full}</th><td>${e.count}</td><td>${m(e.revenue)}</td></tr>`).join("")||'<tr><td colspan="3">Nenhuma venda neste período.</td></tr>'}</tbody>
                </table>
            </details>
        </section>`},Y=(s,r,a)=>{if(!a||!r)return"";const d=Math.round((s/r-1)*100);return`<p class="summary-soft">${d===0?"Igual aos":`${d>0?"+":"−"}${Math.abs(d)}% em relação aos`} ${a} dias anteriores</p>`};export const renderSummary=(s,r,a)=>{const d=a?L(Date.now())-(a-1)*b:0,t=r.filter(n=>n.payment==="pago"),e=t.filter(n=>n.createdAt>=d),c=t.filter(n=>n.createdAt<d&&n.createdAt>=d-a*b),o=r.filter(n=>n.payment==="aguardando"&&n.createdAt>=d),l=h(e,n=>n.total),{products:p,sizes:i,customers:R,cities:q}=j(e),T=H(e,a),E=n=>x(n.amount,"pedido","pedidos"),v=n=>m(n.revenue);s.innerHTML=`
        <dl class="summary-figures">
            <div><dt>Vendas, com frete</dt><dd>${m(l)}</dd>${Y(l,h(c,n=>n.total),a)}</div>
            <div><dt>Pedidos pagos</dt><dd>${e.length}</dd></div>
            <div><dt>Peças vendidas</dt><dd>${h(e,F)}</dd></div>
            <div><dt>Valor médio por pedido</dt><dd>${m(e.length?l/e.length:0)}</dd></div>
            <div><dt>Esperando pagamento</dt><dd>${o.length}</dd></div>
        </dl>
        ${W(T)}
        ${D("Peças que mais saem","por unidades",p,n=>n.amount,v,n=>n.amount)}
        ${D("Clientes que mais compram","por valor",R,v,E,n=>n.revenue)}
        ${D("Cidades que mais pedem","por pedidos pagos",q,n=>n.amount,v,n=>n.amount)}
        ${D("Tamanhos que mais saem","por unidades",i,n=>n.amount,v,n=>n.amount)}
        <p class="summary-soft summary-wide">Valores antes das taxas do Mercado Pago. Pedidos devolvidos não entram na conta.</p>`;const g=s.querySelector(".sales-plot"),$=s.querySelector(".sales-chart"),w=()=>$.querySelector(".sales-tip")?.remove(),A=n=>{const f=n.target.closest("[data-bar]");if(w(),!f)return;const{full:P,count:B,revenue:V}=T.buckets[f.dataset.bar],u=document.createElement("div");u.className="sales-tip",u.innerHTML=`<strong>${m(V)}</strong>${P}, ${x(B,"pedido","pedidos")}`,$.append(u);const z=f.getBoundingClientRect().left-$.getBoundingClientRect().left+f.offsetWidth/2;u.style.left=`${Math.max(0,Math.min($.offsetWidth-u.offsetWidth,z-u.offsetWidth/2))}px`};g.addEventListener("pointerover",A),g.addEventListener("focusin",A),g.addEventListener("pointerleave",w),g.addEventListener("focusout",w)};

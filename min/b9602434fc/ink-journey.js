import{checkCard as ae,createWatch as re,linked as ie,strength as ne,weaken as se}from"./forca.js";const ce=`
    // Posições chegam compactadas em 16 bits, entre -1 e 1.
    // Só as duas formas da passagem atual vão para a placa, e não as seis
    attribute vec4 aFrom;
    attribute vec4 aTo;
    attribute vec4 aGold;
    attribute vec4 aRand;

    // Quanto da passagem já andou, de 0 a 1
    uniform float uLocal;
    uniform float uTime;
    // Caixa de cada forma na tela: centro x, centro y, tamanho e profundidade
    uniform vec4 uBoxFrom;
    uniform vec4 uBoxTo;
    uniform float uSize;
    // Grão proporcional ao tamanho de cada forma: a estampa grande continua cheia de tinta
    uniform vec2 uGrain;
    uniform float uGoldMix;
    uniform float uOpacity;
    uniform vec3 uInk;
    uniform vec2 uPointer;
    uniform float uPointerForce;
    // Inclinação do campo e lente da câmera
    uniform vec2 uTilt;
    uniform vec2 uLens;

    varying vec3 vColor;
    varying float vAlpha;

    vec3 fit(vec4 p, vec4 box) {
        return vec3(p.xy * box.z + box.xy, p.z * box.w);
    }

    void main() {
        // Cada grão parte em um instante diferente: a forma se desfaz em vez de deslizar
        float start = aRand.x * 0.45;
        float t = smoothstep(start, start + 0.55, uLocal);
        vec3 pos = mix(fit(aFrom, uBoxFrom), fit(aTo, uBoxTo), t);

        // Na passagem o grão vira poeira e faz um arco
        float travel = sin(t * 3.14159);
        pos.xy += vec2(
            sin(aRand.y * 40.0 + pos.y * 2.0 + uTime * 0.4),
            cos(aRand.z * 40.0 + pos.x * 2.0 - uTime * 0.3)
        ) * travel * (0.25 + aRand.w * 0.55);
        pos.z += travel * (aRand.y - 0.5) * 1.6;

        // O ponteiro afasta os grãos, como um dedo passando em tinta fresca
        vec2 away = pos.xy - uPointer;
        float push = (1.0 - smoothstep(0.0, 0.42, length(away))) * uPointerForce;
        pos.xy += normalize(away + 0.0001) * push * (0.16 + aRand.w * 0.14);
        pos.z += push * 0.3 * aRand.y;

        // Gira em y e depois em x; a câmera fica a 6 unidades
        vec2 s = sin(uTilt);
        vec2 c = cos(uTilt);
        pos = vec3(c.y * pos.x + s.y * pos.z, pos.y, c.y * pos.z - s.y * pos.x);
        pos = vec3(pos.x, c.x * pos.y - s.x * pos.z, s.x * pos.y + c.x * pos.z);
        float depth = 6.0 - pos.z;

        gl_Position = vec4(pos.xy * uLens, 0.0, depth);
        gl_PointSize = uSize * mix(uGrain.x, uGrain.y, t) * (0.9 + aRand.w * 0.25) * (6.0 / depth);

        // Só os grãos coloridos da porta guardam cor própria; os outros usam a tinta da fase
        vColor = mix(uInk, pow(aGold.rgb, vec3(0.4545)), uGoldMix * step(0.001, length(aGold.rgb)));
        vAlpha = uOpacity * (0.9 + aRand.y * 0.1);
    }
`,le=`
    precision mediump float;
    varying vec3 vColor;
    varying float vAlpha;

    void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.4, 0.5, d)) * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
    }
`,ue=6,I=1/Math.tan(35*Math.PI/360),O=2*ue/I,fe=r=>{const c=new URL("../../",import.meta.url).href;return new Promise((d,e)=>{const u=async()=>{const{sampleAllShapes:f}=await import("./ink-sampler.js");d(await f(c,r))};try{const f=new Worker(new URL("./ink-worker.js",import.meta.url),{type:"module"});f.addEventListener("message",({data:R})=>{f.terminate(),R.shapes?d(R):u().catch(e)}),f.addEventListener("error",()=>{f.terminate(),u().catch(e)}),f.postMessage({baseUrl:c,count:r})}catch{u().catch(e)}})},J=r=>{const c=r.createProgram();return[[r.VERTEX_SHADER,ce],[r.FRAGMENT_SHADER,le]].forEach(([d,e])=>{const u=r.createShader(d);r.shaderSource(u,e),r.compileShader(u),r.attachShader(c,u)}),r.linkProgram(c),c};export const createInkJourney=async(r,{count:c,slots:d=[]})=>{const e=r.getContext("webgl",{alpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:"high-performance"});if(!e)throw new Error("sem WebGL");ae(e);const u=J(e),[{shapes:f,dust:R,rand:K}]=await Promise.all([fe(c),ie(e,u)]),Q=[...f.map(o=>o.positions),R],j=f[1].colors,p={uProgress:{value:0},uGoldMix:{value:0},uOpacity:{value:1},uInk:{value:[1,1,1]}},A=new Float32Array(6).fill(5);d.forEach(({shape:o},t)=>{A[t]=o});const h=new Float32Array(15).fill(0),F=new Float32Array(6).fill(1),a={x:99,y:99,toX:99,toY:99,energy:0,force:0},l={x:0,y:0,toX:0,toY:0};let n={},k=[],v=[],L=-1,N=2,M=1,b=1,E=c,U=1,w=ne()===1?1.5:2,D=!0;const z=new Set;let P=!0;const H=new Float32Array(12).fill(NaN),C=new Float32Array(12),G=o=>{const t=e.createBuffer();return e.bindBuffer(e.ARRAY_BUFFER,t),e.bufferData(e.ARRAY_BUFFER,o,e.STATIC_DRAW),t},_=(o,t,i)=>{e.bindBuffer(e.ARRAY_BUFFER,t),e.vertexAttribPointer(o,4,i,!0,0,0)},Y=(o=J(e))=>{if(!e.getProgramParameter(o,e.LINK_STATUS)&&!e.isContextLost())throw new Error(e.getProgramInfoLog(o)||"shader");e.useProgram(o),k=Q.map(G),v=["aFrom","aTo","aGold","aRand"].map(t=>e.getAttribLocation(o,t)),v.forEach(t=>e.enableVertexAttribArray(t)),_(v[2],G(j),e.UNSIGNED_BYTE),_(v[3],G(K),e.UNSIGNED_SHORT),L=-1,n={},["uLocal","uTime","uBoxFrom","uBoxTo","uSize","uGrain","uGoldMix","uOpacity","uInk","uPointer","uPointerForce","uTilt","uLens"].forEach(t=>{n[t]=e.getUniformLocation(o,t)}),e.enable(e.BLEND),e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA),e.clearColor(0,0,0,0),e.viewport(0,0,r.width,r.height),P=!0},S=()=>{const o=window.innerWidth,t=window.innerHeight,i=Math.min(window.devicePixelRatio||1,w),s=Math.round(o*i),y=Math.round(t*i);(r.width!==s||r.height!==y)&&(r.width=s,r.height=y,e.viewport(0,0,s,y)),M=o/t;const x=O/t,g=c<=9e4,$=Math.sqrt(c/(g?9e4:26e4));d.forEach(({slot:ee,frame:oe,aspect:W,shape:T})=>{const m=ee.getBoundingClientRect(),V=oe.getBoundingClientRect();if(!m.width||!m.height)return;const q=W==="width"?m.width:m.height;h[T*3]=(m.left-V.left+m.width/2-o/2)*x,h[T*3+1]=(t/2-(m.top-V.top+m.height/2))*x,h[T*3+2]=q*x;const te=(W==="width"?g?330:690:g?400:590)*$;F[T]=Math.min(Math.max(q/te,.85),3.4)}),N=(o<768?1.05:1.15)*i*U,P=!0};if(Y(u),S(),window.addEventListener("pointermove",o=>{const t=o.clientX/window.innerWidth-.5,i=o.clientY/window.innerHeight-.5;a.toX=t*O*M,a.toY=-i*O,a.energy=1,l.toY=t*.22,l.toX=i*.12},{passive:!0}),window.addEventListener("resize",S),"ResizeObserver"in window){const o=new ResizeObserver(S);d.forEach(({slot:t})=>o.observe(t))}r.addEventListener("webglcontextlost",o=>o.preventDefault()),r.addEventListener("webglcontextrestored",()=>Y());const X=re(()=>{if(w>1.5&&window.devicePixelRatio>1.5)w=1.5;else if(E>c*.45)E=Math.floor(E*.72),U*=1.12;else if(w>1&&window.devicePixelRatio>1)w=1;else return;se(),S()}),B=new Float32Array(4),Z=o=>{[o,o+1].forEach((t,i)=>{const s=A[Math.min(t,5)];L!==o&&_(v[i],k[s],e.SHORT),s===5?B.set([0,0,4,4]):B.set([h[s*3],h[s*3+1],h[s*3+2],1]),e.uniform4fv(i?n.uBoxTo:n.uBoxFrom,B)}),e.uniform2f(n.uGrain,F[A[Math.min(o,5)]],F[A[Math.min(o+1,5)]]),L=o};return{uniforms:p,setActive:o=>{D=o,r.style.visibility=o?"visible":"hidden"},setCovered:(o,t)=>{t?z.add(o):z.delete(o)},setStill:o=>{b=o},tick:(o,t)=>{if(!D||z.size||e.isContextLost())return;a.x+=(a.toX-a.x)*.14,a.y+=(a.toY-a.y)*.14,a.energy*=Math.pow(.05,t),a.force+=(a.energy*b-a.force)*.1,a.force<.002&&(a.force=0),l.x+=(l.toX*b-l.x)*.05,l.y+=(l.toY*b-l.y)*.05;const i=p.uProgress.value,s=p.uInk.value,y=i%1>5e-4&&i%1<.9995;if(C.set([i,p.uGoldMix.value,p.uOpacity.value,s[0],s[1],s[2],a.force,a.force?a.x:0,a.force?a.y:0,Math.round(l.x*5e3),Math.round(l.y*5e3),y?o:0]),!P&&C.every((x,g)=>x===H[g])){X.reset();return}H.set(C),P=!1,X.frame(t),Z(Math.floor(i)),e.uniform1f(n.uLocal,i-Math.floor(i)),e.uniform1f(n.uTime,o),e.uniform1f(n.uSize,N),e.uniform1f(n.uGoldMix,p.uGoldMix.value),e.uniform1f(n.uOpacity,p.uOpacity.value),e.uniform3fv(n.uInk,s),e.uniform2f(n.uPointer,a.x,a.y),e.uniform1f(n.uPointerForce,a.force),e.uniform2f(n.uTilt,l.x,l.y),e.uniform2f(n.uLens,I/M,I),e.clear(e.COLOR_BUFFER_BIT),e.drawArrays(e.POINTS,0,E)}}};

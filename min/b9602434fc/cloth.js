import{checkCard as we,createWatch as be,linked as ye,strength as ee,weaken as Ae}from"./forca.js";const Me=`#version 300 es
in vec2 aCorner;
void main() { gl_Position = vec4(aCorner, 0.0, 1.0); }`,Fe=`#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform float uSize;
layout(location = 0) out vec4 crumple;
layout(location = 1) out vec4 drape;

vec4 weights(float t) {
    float a = 1.0 - t;
    return vec4(a * a * a, 4.0 - 6.0 * t * t + 3.0 * t * t * t, 4.0 - 6.0 * a * a + 3.0 * a * a * a, t * t * t) / 6.0;
}
float smoothed(vec2 p, ivec2 panel) {
    ivec2 i = ivec2(floor(p));
    vec4 wx = weights(fract(p.x)), wy = weights(fract(p.y));
    float sum = 0.0;
    for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++)
        sum += wx[x] * wy[y] * texelFetch(uAtlas, ((i + ivec2(x, y) - 1 + 256) % 256) + panel * 256, 0).r;
    return sum;
}
vec4 relief(vec2 p, int row) {
    return vec4(smoothed(p, ivec2(2, row)), smoothed(p, ivec2(0, row)), smoothed(p, ivec2(1, row)), 1.0);
}
void main() {
    vec2 p = gl_FragCoord.xy / uSize * 256.0;
    crumple = relief(p, 0);
    drape = relief(p, 1);
}`,Ue=`#version 300 es
precision highp float;
uniform sampler2D uCrumple;
uniform sampler2D uDrape;
uniform sampler2D uPull;
uniform sampler2D uPrint;
uniform sampler2D uNoise;   // sorteio pronto: a placa lê em vez de calcular
uniform bool uPulled;       // alguém mexeu no pano, ou ele ainda balança
uniform vec2 uCanvas;     // tamanho em pixels de verdade
uniform vec2 uBox;        // tamanho em pixels de CSS
uniform float uFrom;     // onde a tela começa dentro do tecido
uniform vec2 uCells;
uniform float uUnit;
uniform float uRange;
uniform float uHem;       // sobra acima da seção, onde fica a barra do tecido
uniform float uOpen;      // 0 amassado, 1 esticado
uniform float uTime;
uniform vec4 uText;      // área dos parágrafos: ali o fio claro some
uniform vec3 uLamp;       // posição do cursor e força da luz
out vec4 color;

const vec3 CLOTH_COLOR = vec3(0.066, 0.065, 0.062);
const vec3 INK = vec3(0.925, 0.910, 0.875);
const vec3 GOLD = vec3(0.910, 0.694, 0.290);

vec4 relief(sampler2D map, vec2 at) {
    vec4 r = texture(map, at);
    r.yz = (r.yz - 0.5) * 3.6;
    return r;
}
float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return textureLod(uNoise, (i + f + 0.5) / 256.0, 0.0).r;
}

// Malha de perto; de longe sobra só a fibra, sem desenho repetido
float knit(vec2 px, float sharp) {
    vec2 g = px / vec2(3.4, 2.7);
    float side = abs(fract(g.x) - 0.5) * 2.0;
    float loop = 0.5 + 0.5 * sin((g.y + side * 0.6) * 6.2832);
    float fiber = noise(px * vec2(0.9, 0.34)) * 0.5 + noise(px * vec2(0.22, 0.75) + 40.0) * 0.5;
    return mix(fiber, loop * (1.0 - side * 0.5), 0.34 * sharp);
}

void main() {
    vec2 px = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) * (uBox.x / uCanvas.x);
    px.y += uFrom;
    if (px.y < 0.0 || px.y > uBox.y) { color = vec4(0.0); return; }
    vec2 p = px / uUnit;
    vec2 uv = px / uBox;

    // Quanto o tecido foi puxado aqui, e onde ele se juntou
    vec2 cell = 1.0 / uCells;
    vec4 pull = vec4(0.0);
    float squeezeX = 0.0, squeezeY = 0.0;
    if (uPulled) {
        pull = textureLod(uPull, uv, 0.0);
        squeezeX = textureLod(uPull, uv + vec2(cell.x, 0.0), 0.0).z - textureLod(uPull, uv - vec2(cell.x, 0.0), 0.0).z;
        squeezeY = textureLod(uPull, uv + vec2(0.0, cell.y), 0.0).z - textureLod(uPull, uv - vec2(0.0, cell.y), 0.0).z;
    }
    float strain = pull.w;
    vec2 q = p - pull.xy;

    // A frente que estica passa em diagonal, de cima para baixo
    vec2 reach = uBox / uUnit;
    vec4 soft = relief(uDrape, q / uRange + 0.13);
    vec4 hard = relief(uCrumple, q / uRange + 0.31);
    float s = clamp((q.x * 0.34 + q.y) / (reach.x * 0.34 + reach.y), 0.0, 1.0) + soft.y * 0.05;
    float folded = 1.0 - smoothstep(0.0, 0.62, uOpen * 1.72 - s);

    // O caimento respira devagar, como pano pendurado
    vec2 drift = vec2(sin(uTime * 0.21), cos(uTime * 0.17)) * 0.022;
    vec4 air = relief(uDrape, (q.yx * vec2(0.8, -0.8) + drift) / uRange + 0.57);
    float pinch = min(strain * 3.4, 0.6);
    float crush = mix(0.13, 0.95, folded) + pinch;
    float fall = mix(0.42, 0.30, folded);
    vec2 slope = hard.yz * crush + soft.yz * fall
        + vec2(-air.z, air.y) * 0.13 * (0.8 + 0.2 * sin(uTime * 0.4))
        + vec2(squeezeX, squeezeY) * uCells / reach * 0.045;
    float shadow = mix(1.0, hard.x, min(crush * 1.15, 1.0)) * mix(1.0, soft.x, 0.45);

    // As letras acompanham a dobra
    vec2 shift = slope * mix(0.006, 0.024, folded) + slope * min(strain, 0.25) * 0.04;
    vec2 printUv = ((q - shift) * uUnit) / uBox;
    vec2 clothPx = (q - shift * 0.8) * uUnit;

    // Barra do tecido, com a costura dupla
    float edge = q.y * uUnit - uHem * (0.42 + 0.14 * sin(q.x * 3.1 + 0.6) + 0.10 * sin(q.x * 7.3 + 2.0)) - clamp(slope.y, -1.0, 1.0) * min(5.0, uHem * 0.12);
    float inside = smoothstep(-0.7, 0.7, edge);
    if (inside <= 0.0) { color = vec4(0.0); return; }

    vec3 normal = normalize(vec3(-slope, 1.0));
    vec3 key = normalize(vec3(-0.60, -0.56, 0.62));
    float sharp = smoothstep(1.3, 2.0, uCanvas.x / uBox.x);
    float thread = knit(clothPx, sharp);
    vec3 base = CLOTH_COLOR * (0.80 + 0.40 * thread);
    // Poucos fios claros na malha, e quase nenhum atrás do texto
    vec2 off = max(uText.xy - px, px - uText.zw);
    float calm = smoothstep(0.0, 70.0, max(off.x, off.y));
    float fleck = hash(floor(clothPx * 0.8));
    base += calm * vec3(0.13, 0.127, 0.12) * step(0.9988, fleck);

    // Bordado: a linha atravessa a letra em pontos longos, um ao lado do outro
    vec2 along = vec2(0.93, -0.37), across = vec2(0.37, 0.93);
    // Letra menor, linha mais fina
    float gauge = clamp(uUnit * 0.0038, 1.7, 3.1);
    float row = dot(clothPx, across) / gauge;
    float strand = floor(row);
    vec2 perPx = 1.0 / uBox;
    // Nenhum ponto termina exatamente na borda
    vec2 needle = printUv + along * (hash(vec2(strand, 3.0)) - 0.5) * gauge * 0.48 * perPx;
    vec4 art = texture(uPrint, needle);
    float title = art.r, stitch = texture(uPrint, printUv).g;
    float printed = max(title, stitch);

    // Quanto a linha estufa: cheia no meio da letra, caindo na borda
    float swell = mix(2.0, clamp(uUnit * 0.0052, 1.6, 5.5), step(stitch, title));
    vec2 rise = vec2(0.0);
    if (printed > 0.0) for (int i = 0; i < 8; i++) {
        float turn = float(i) * 0.7854;
        vec2 to = vec2(cos(turn), sin(turn));
        vec4 near = textureLod(uPrint, printUv + to * swell * perPx, 0.0);
        rise += to * max(near.r, near.g);
    }
    rise *= 0.25;

    float roundness = fract(row) * 2.0 - 1.0;
    float hold = abs(fract(dot(clothPx, along) / (gauge * 9.7) + hash(vec2(strand, 9.0))) - 0.5) * 2.0;
    float dent = smoothstep(0.90, 1.0, hold);
    vec3 yarn = INK * (0.90 + 0.13 * hash(vec2(strand, 5.0))) * (1.0 - 0.30 * roundness * roundness) * (1.0 - 0.26 * dent);
    base = mix(base, yarn, title);
    float floss = 0.80 + 0.20 * sin((clothPx.x * 0.9 + clothPx.y * 0.55) * 2.4);
    base = mix(base, GOLD * floss, stitch);
    normal = normalize(vec3(-slope - (rise * 0.62 + across * roundness * 0.20 * title) * printed, 1.0));

    // O bordado é mais alto que a malha e faz sombra nela
    vec4 above = texture(uPrint, printUv + key.xy * gauge * 1.6 * perPx);
    base *= 1.0 - 0.55 * max(above.r, above.g) * (1.0 - printed);

    float seamY = edge - 9.0;
    float dash = smoothstep(0.62, 0.52, abs(fract(clothPx.x / 11.0) - 0.5) * 2.0);
    float seam = dash * (smoothstep(1.3, 0.4, abs(seamY)) + smoothstep(1.3, 0.4, abs(seamY - 7.0)));
    base = mix(base, GOLD * 0.72, seam);
    base *= 1.0 - 0.35 * smoothstep(3.5, 0.0, abs(edge - 21.0));

    // A mesma luz para malha, tinta e linha: é isso que junta tudo num pano só
    float facing = max(dot(normal, key), 0.0) / key.z;
    float direct = pow(facing, 1.7) * shadow;
    // O preto precisa de mais luz que a tinta para a dobra aparecer
    float onCloth = 0.34 * mix(0.5, 1.0, shadow) + 0.92 * pow(facing, 2.5) * shadow;
    float fill = mix(0.56, 0.30, folded);
    float onPrint = fill * mix(0.7, 1.0, shadow) + (1.02 - fill) * min(direct, 1.25);
    vec3 result = base * mix(onCloth, onPrint, printed);
    // Pelo do algodão: a luz de lado contorna a dobra
    float graze = pow(1.0 - normal.z, 1.2);
    result += vec3(0.34, 0.332, 0.312) * graze * direct * (0.75 + 0.5 * thread) * (1.0 - printed);

    // O cursor carrega uma luz dourada que raspa no relevo
    vec2 away = px - uLamp.xy;
    float far = length(away) / uUnit;
    vec3 lampDir = normalize(vec3(-away / uUnit, 0.13));
    float lamp = uLamp.z * exp(-far * far * 11.0);
    result += GOLD * lamp * (max(dot(normal, lampDir) - lampDir.z * 0.9, 0.0) * 0.42 + 0.006) * (0.4 + 0.6 * thread) * (1.0 - printed * 0.55);

    result += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
    color = vec4(clamp(result, 0.0, 1.0) * inside, inside);
}`,Re=(t,n)=>{const s=t.createProgram();return[[t.VERTEX_SHADER,Me],[t.FRAGMENT_SHADER,n]].forEach(([c,p])=>{const x=t.createShader(c);t.shaderSource(x,p),t.compileShader(x),t.attachShader(s,x)}),t.bindAttribLocation(s,0,"aCorner"),t.linkProgram(s),s},_e=(t,n)=>{if(!t.getProgramParameter(n,t.LINK_STATUS))throw new Error(t.getAttachedShaders(n).map(c=>t.getShaderInfoLog(c)).join(`
`)||"tecido");const s={};for(let c=t.getProgramParameter(n,t.ACTIVE_UNIFORMS)-1;c>=0;c--){const{name:p}=t.getActiveUniform(n,c);s[p]=t.getUniformLocation(n,p)}return{program:n,at:s}},W=(t,n=t.LINEAR,s=t.CLAMP_TO_EDGE)=>{const c=t.createTexture();return t.bindTexture(t.TEXTURE_2D,c),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,n),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,n),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,s),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,s),c},Ce=()=>{let t=0,n=0,s,c,p,x,w,B=!1;return{get cols(){return t},get rows(){return n},get data(){return w},get awake(){return B},resize(a,e){t=a>=e?72:40,n=Math.max(12,Math.min(96,Math.round(t*e/a))),[s,c,p,x]=Array.from({length:4},()=>new Float32Array(t*n)),w=new Float32Array(t*n*4),B=!1},drag(a,e,f,i,b,h){const l=b*2.2;for(let u=Math.max(0,Math.floor((e-l*h)*n));u<Math.min(n,(e+l*h)*n);u++)for(let m=Math.max(0,Math.floor((a-l)*t));m<Math.min(t,(a+l)*t);m++){const y=((m+.5)/t-a)/b,N=((u+.5)/n-e)/(b*h),F=Math.exp(-(y*y+N*N)*1.4),g=u*t+m,U=F/(1+(s[g]*s[g]+c[g]*c[g])*130);s[g]+=f*U,c[g]+=i*U}B=!0},shake(a){for(let e=0;e<n;e++)for(let f=0;f<t;f++){const i=e*t+f;x[i]+=a*(.55+.45*Math.sin(f*.33+e*.21)),p[i]+=a*.35*Math.sin(e*.42+f*.17)}B=!0},step(a){if(!B)return!1;const e=Math.exp(-4.2*a);let f=0;for(let i=0;i<n;i++){const b=i?-t:0,h=i<n-1?t:0;for(let l=0;l<t;l++){const u=i*t+l,m=l?-1:0,y=l<t-1?1:0;p[u]=(p[u]+((s[u+m]+s[u+y]+s[u+b]+s[u+h]-4*s[u])*330-s[u]*62)*a)*e,x[u]=(x[u]+((c[u+m]+c[u+y]+c[u+b]+c[u+h]-4*c[u])*330-c[u]*62)*a)*e}}for(let i=0;i<s.length;i++)s[i]+=p[i]*a,c[i]+=x[i]*a,f=Math.max(f,Math.abs(s[i]),Math.abs(c[i]),Math.abs(p[i])*.1,Math.abs(x[i])*.1);return B=f>25e-5,!0},pack(a,e){for(let f=0;f<n;f++){const i=f?-t:0,b=f<n-1?t:0;for(let h=0;h<t;h++){const l=f*t+h,u=h?-1:0,m=h<t-1?1:0,y=(s[l+m]-s[l+u])*a,N=(c[l+b]-c[l+i])*e,F=(s[l+b]-s[l+i])*e,g=(c[l+m]-c[l+u])*a,U=l*4;w[U]=s[l],w[U+1]=c[l],w[U+2]=-(y+N),w[U+3]=Math.sqrt(y*y+N*N+F*F+g*g)*.25}}return w}}},Pe=(t,n,s,c,p,x)=>{const w=n.clientWidth,B=n.offsetHeight+p,a=Math.min(x,4096/w,4096/B);t.width=Math.round(w*a),t.height=Math.round(B*a);const e=t.getContext("2d",{alpha:!1});e.fillStyle="#000",e.fillRect(0,0,t.width,t.height),e.scale(a,a),e.textBaseline="alphabetic";const f=(i,b,h)=>{const l=getComputedStyle(i);e.font=`${l.fontWeight} ${h} ${l.fontSize} ${l.fontFamily}`,"fontStretch"in e&&(e.fontStretch=h);const u=parseFloat(l.letterSpacing)||0;e.fillStyle=e.strokeStyle=b;const m=l.textTransform==="uppercase"?i.textContent.toLocaleUpperCase("pt-BR"):i.textContent,{fontBoundingBoxAscent:y,fontBoundingBoxDescent:N}=e.measureText(m);let F=0,g=p;for(let A=i;A&&A!==n;A=A.offsetParent)F+=A.offsetLeft,g+=A.offsetTop;const U=g+(i.offsetHeight-y-N)/2+y,Y=parseFloat(l.webkitTextStrokeWidth),$=(A,q)=>{e.fillText(A,q,U),Y&&(e.lineWidth=Y,e.strokeText(A,q,U))},K=document.createRange();K.selectNodeContents(i);const oe=e.measureText(m).width+u*m.length,V=K.getBoundingClientRect().width/oe||1;e.save(),e.translate(F,0),Math.abs(V-1)>.04&&e.scale(V,1),u?[...m].forEach((A,q)=>{const R=e.measureText(m.slice(0,q+1)).width-e.measureText(A).width;$(A,R+u*q)}):$(m,0),e.restore()};s.querySelectorAll("span").forEach(i=>f(i,"#f00",s.dataset.stretch||"semi-expanded")),f(c,"#0f0","normal")},te=()=>new Promise(t=>setTimeout(t));let ae=1;export const createCloth=async(t,{still:n=!1,velocity:s=()=>0,room:c=()=>72,last:p=!1,title:x=t.querySelector(".manifesto-title"),sign:w=t.querySelector(".manifesto-sign"),text:B=t.querySelector(".manifesto-text")}={})=>{const a=document.createElement("canvas");a.className="cloth-canvas",a.setAttribute("aria-hidden","true");const e=a.getContext("webgl2",{alpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:"high-performance"});if(!e)throw new Error("sem WebGL 2");const f=e.getExtension("EXT_color_buffer_float")||e.getExtension("EXT_color_buffer_half_float");we(e),ee()===1&&(ae=Math.min(ae,.8));const i=[Re(e,Fe),Re(e,Ue)],b=getComputedStyle(x),h=getComputedStyle(w),l=new Image;l.src=new URL("../../img/tecido.webp?v=1",import.meta.url),await Promise.all([l.decode(),document.fonts.load(`${b.fontWeight} 80px ${b.fontFamily}`,x.textContent),document.fonts.load(`${h.fontWeight} 80px ${h.fontFamily}`,w.textContent),...i.map(o=>ye(e,o))]),await te();const[u,m]=i.map(o=>_e(e,o));await te();const y=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,y),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);const N=1.55,F=ee()===1?512:1024,[g,U]=[W(e,e.LINEAR,e.REPEAT),W(e,e.LINEAR,e.REPEAT)],Y=W(e,e.NEAREST);e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.NONE),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,l),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.BROWSER_DEFAULT_WEBGL);const $=e.createFramebuffer();if(e.bindFramebuffer(e.FRAMEBUFFER,$),[g,U].forEach((o,r)=>{e.bindTexture(e.TEXTURE_2D,o),e.texStorage2D(e.TEXTURE_2D,1,f?e.RGBA16F:e.RGBA8,F,F),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+r,e.TEXTURE_2D,o,0)}),e.drawBuffers([e.COLOR_ATTACHMENT0,e.COLOR_ATTACHMENT1]),e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE)throw new Error("textura");e.viewport(0,0,F,F),e.useProgram(u.program),e.bindTexture(e.TEXTURE_2D,Y),e.uniform1i(u.at.uAtlas,0),e.uniform1f(u.at.uSize,F),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.deleteFramebuffer($),e.deleteTexture(Y),await te();const K=W(e),oe=W(e),V=W(e,e.LINEAR,e.REPEAT),A=new Uint8Array(256*256).map(()=>Math.random()*256);e.texImage2D(e.TEXTURE_2D,0,e.R8,256,256,0,e.RED,e.UNSIGNED_BYTE,A);const q=document.createElement("canvas"),R=Ce(),{at:_}=m,D=window.matchMedia("(hover: hover) and (pointer: fine)").matches;let v=0,M=0,O=1,C=0,k=ae;const E={frame:e.createFramebuffer(),buffer:e.createRenderbuffer(),width:0,height:0},le=()=>{E.width=Math.round(a.width*k),E.height=Math.round(a.height*k),k<1&&(e.bindRenderbuffer(e.RENDERBUFFER,E.buffer),e.renderbufferStorage(e.RENDERBUFFER,e.RGBA8,E.width,E.height),e.bindFramebuffer(e.FRAMEBUFFER,E.frame),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.RENDERBUFFER,E.buffer),e.bindFramebuffer(e.FRAMEBUFFER,null)),e.viewport(0,0,E.width,E.height),e.uniform2f(_.uCanvas,E.width,E.height)};let I=n?1:0,ce=!1,ue=!1;const P={x:0,y:0,force:0,on:!1},fe=()=>{e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,K);const o=R.pack(R.cols*O/(2*v),R.rows*O/(2*M));e.texImage2D(e.TEXTURE_2D,0,e.RGBA16F,R.cols,R.rows,0,e.RGBA,e.FLOAT,o)},me=()=>{v=t.clientWidth,C=Math.round(Math.max(8,Math.min(72,window.innerHeight*.08,c()-3))),M=t.offsetHeight+C;const o=D?window.innerHeight:M;a.style.position=D?"fixed":"absolute",a.style.top=D?"0":`${-C}px`,a.style.width=`${v}px`,a.style.height=`${o}px`,O=Math.max(v*.6,420,M/2.7);const r=Math.sqrt(32e5/(v*o)),d=Math.min(window.devicePixelRatio||1,2,Math.max(r,.75));a.width=Math.round(v*d),a.height=Math.round(o*d),Pe(q,t,x,w,C,Math.max(d,1)),R.resize(v,M),e.useProgram(m.program),[g,U].forEach((G,S)=>{e.activeTexture(e.TEXTURE0+S),e.bindTexture(e.TEXTURE_2D,G)}),fe(),e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,oe),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,q),e.activeTexture(e.TEXTURE4),e.bindTexture(e.TEXTURE_2D,V),["uCrumple","uDrape","uPull","uPrint","uNoise"].forEach((G,S)=>e.uniform1i(_[G],S)),le(),e.uniform2f(_.uBox,v,M),e.uniform2f(_.uCells,R.cols,R.rows),e.uniform1f(_.uUnit,O),e.uniform1f(_.uRange,N),e.uniform1f(_.uHem,C);const T=B.getBoundingClientRect(),L=t.getBoundingClientRect(),X=T.left-L.left,z=T.top-L.top+C;e.uniform4f(_.uText,X,z,X+T.width,z+T.height)},de=(o,r,d)=>{const T=D?o-C:0,L=D?2:window.innerHeight*.4,X=Math.max(0,D?T-L:C-o-L),z=D?Math.min(window.innerHeight,T+M+L):Math.min(M,C-o+window.innerHeight+L),G=Math.floor(d-z*r),S=Math.ceil((z-X)*r)+1;e.scissor(0,Math.max(0,G),a.width,Math.max(0,S))},re=(o,r=t.getBoundingClientRect().top)=>{e.uniform1f(_.uFrom,D?C-r:0),e.uniform1i(_.uPulled,R.awake||ce?1:0),e.uniform1f(_.uOpen,I),e.uniform1f(_.uTime,n?0:o),e.uniform3f(_.uLamp,P.x,P.y,P.force),e.bindFramebuffer(e.FRAMEBUFFER,k<1?E.frame:null),e.enable(e.SCISSOR_TEST),de(r,E.width/v,E.height),!ue&&(r>window.innerHeight||r+M<0)&&e.scissor(0,0,32,32),e.drawArrays(e.TRIANGLES,0,3),k!==1&&(e.bindFramebuffer(e.READ_FRAMEBUFFER,E.frame),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),de(r,a.width/v,a.height),e.blitFramebuffer(0,0,E.width,E.height,0,0,a.width,a.height,e.COLOR_BUFFER_BIT,e.LINEAR))};let Q=!1,j=0,J=0,ne=0,he=!1;const Z={top:NaN,open:NaN},pe=be(()=>{k<=.5||(k=ae=Math.max(.5,k*.8),Ae(),le())}),xe=o=>{if(!Q)return;if(requestAnimationFrame(xe),document.querySelector("dialog[open]")){j=o;return}const r=Math.min((o-j)/1e3||.016,.05);j=o;const d=t.getBoundingClientRect().top,T=window.innerHeight,L=T*(p?.95:.72),X=p?Math.max(T*.02,T-t.offsetHeight+4):T*.02,z=Math.min(Math.max((L-d)/Math.max(L-X,1),0),1);I+=((n?1:z)-I)*(1-Math.exp(-r*3.6)),!n&&Math.abs(z-I)<5e-4&&(I=z),P.force+=((P.on?1:0)-P.force)*(1-Math.exp(-r*5));const G=s();!n&&Math.abs(G)>.6&&R.shake(Math.max(-1,Math.min(1,G/40))*-.07),J=Math.min(J+r,.05);let S=!1;for(;J>=1/120;)S=R.step(1/120)||S,J-=1/120;S&&fe(),ce=S;const se=!S&&d===Z.top&&I===Z.open&&P.force<.002;ne=se?ne+1:0,Z.top=d,Z.open=I,pe.frame(r),!(se&&ne%(ee()===1?3:2))&&(!se&&!D&&ee()===1&&(he=!he)||re(o/1e3,d))};let H=null;const ve=o=>{const r=t.getBoundingClientRect();return{x:o.clientX-r.left,y:o.clientY-r.top+C}},ge=o=>{const r=ve(o);if(P.x=r.x,P.y=r.y,P.on||(H=null),P.on=o.pointerType==="mouse",H){const d=(o.buttons||o.pointerType!=="mouse"?.95:.42)/O,T=O*.12,L=Math.max(-T,Math.min(T,r.x-H.x)),X=Math.max(-T,Math.min(T,r.y-H.y));R.drag(r.x/v,r.y/M,L*d,X*d,Math.max(.13*O,70)/v,v/M)}H=r},ie=()=>{P.on=!1,H=null};if(me(),await te(),!x.querySelector("span"))throw new Error("sem frase");if(t.prepend(a),re(0),ue=!0,e.getError()!==e.NO_ERROR)throw a.remove(),new Error("desenho");if(a.style.visibility="hidden",t.classList.add("has-cloth"),t.dispatchEvent(new Event("cloth")),!n){t.addEventListener("pointermove",ge,{passive:!0}),t.addEventListener("pointerleave",ie),t.addEventListener("pointercancel",ie),t.addEventListener("pointerup",r=>{r.pointerType!=="mouse"&&ie()});let o=null;t.addEventListener("touchmove",({touches:[r]})=>{const d=ve(r);o&&R.drag(d.x/v,d.y/M,(d.x-o.x)*.9/O,(d.y-o.y)*.9/O,Math.max(.13*O,70)/v,v/M),o=d},{passive:!0}),["touchend","touchcancel"].forEach(r=>t.addEventListener(r,()=>{o=null},{passive:!0}))}new IntersectionObserver(([o])=>{const r=o.isIntersecting;r!==Q&&(Q=r,a.style.visibility=r?"visible":"hidden",r&&(j=performance.now(),pe.reset(),requestAnimationFrame(xe)))},{rootMargin:D?"10% 0px":"40% 0px"}).observe(t);let Ee=0;const Te=()=>{clearTimeout(Ee),Ee=setTimeout(()=>{me(),re(performance.now()/1e3)},120)};return new ResizeObserver(()=>{(t.clientWidth!==v||t.offsetHeight+C!==M)&&Te()}).observe(t),D&&window.addEventListener("resize",Te),a.addEventListener("webglcontextlost",()=>{Q=!1,t.classList.remove("has-cloth"),t.dispatchEvent(new Event("cloth")),a.remove()}),{canvas:a,get open(){return I},get awake(){return R.awake}}};

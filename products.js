// =========================================
// BANCO DE DADOS DE PRODUTOS - DREVIK
// =========================================
// Regras de venda, usadas pela sacola e pela cobrança (functions/api/pagamento.js)
const STORE = {
    // Frete grátis a partir deste valor em peças
    freeShippingMin: 299,
    maxInstallments: 3,
    // Fidelidade: cada real em peças vale pontos, e cada bloco de pontos vira desconto.
    // O desconto nunca passa de "maxShare" do valor das peças.
    loyalty: { pointsPerReal: 1, pointsBlock: 100, blockValue: 5, maxShare: 0.5 }
};

// Desconto que um saldo de pontos dá em um valor de peças
const findDiscount = (points, subtotal, rules = STORE.loyalty) => {
    const { pointsBlock, blockValue, maxShare } = rules;
    if (!blockValue) return { points: 0, value: 0 };
    const blocks = Math.max(0, Math.min(Math.floor(points / pointsBlock), Math.floor(subtotal * maxShare / blockValue)));
    return { points: blocks * pointsBlock, value: blocks * blockValue };
};

// Frete por região, em reais. Para mudar um valor, basta editar o "price".
// "ceps" usa os cinco primeiros números do CEP.
const SHIPPING_ZONES = [
    { name: 'Curitiba', price: 20, ceps: [[80000, 82999]] },
    { name: 'região de Curitiba', price: 25, ceps: [[83000, 83849]] },
    { name: 'Paraná', price: 30, ceps: [[83850, 87999]] },
    { name: 'Santa Catarina, Rio Grande do Sul e São Paulo', price: 35, ceps: [[1000, 19999], [88000, 99999]] },
    { name: 'Rio de Janeiro, Minas Gerais e Espírito Santo', price: 40, ceps: [[20000, 39999]] },
    { name: 'Centro-Oeste', price: 45, ceps: [[70000, 76799], [78000, 78899], [79000, 79999]] },
    { name: 'Nordeste', price: 50, ceps: [[40000, 65999]] },
    { name: 'Norte', price: 60, ceps: [[66000, 69999], [76800, 77999], [78900, 78999]] }
];

const findShipping = (cep, zones = SHIPPING_ZONES) => {
    const digits = String(cep ?? '').replace(/\D/g, '');
    if (digits.length !== 8) return null;
    const area = Number(digits.slice(0, 5));
    return zones.find(({ ceps }) => ceps.some(([from, to]) => area >= from && area <= to)) || null;
};

// Medidas em centímetros, por modelagem. Cada peça só mostra os tamanhos que vende.
// Modelagem sem tabela aqui continua tirando a dúvida de tamanho pelo WhatsApp.
const SIZE_GUIDE = {
    oversized: {
        // Na oversized a largura é medida perto da barra; na regular, logo abaixo das mangas
        widthLineY: 256,
        note: 'Medidas em centímetros. Podem variar em até 2 cm.',
        sizes: {
            P: { largura: 54, altura: 74, manga: 26 },
            M: { largura: 58, altura: 76, manga: 27 },
            G: { largura: 62, altura: 78, manga: 28 },
            GG: { largura: 66, altura: 80, manga: 29 },
            XG: { largura: 70, altura: 82, manga: 30 },
            XGG: { largura: 74, altura: 84, manga: 31 }
        }
    },
    regular: {
        widthLineY: 135,
        note: 'Medidas em centímetros.',
        sizes: {
            PP: { largura: 48, altura: 68, manga: 19 },
            P: { largura: 52, altura: 70, manga: 20 },
            M: { largura: 54, altura: 73, manga: 21 },
            G: { largura: 56, altura: 76, manga: 22 },
            GG: { largura: 58, altura: 78, manga: 23 },
            // Na tabela original este tamanho se chama XGG; na loja, XG
            XG: { largura: 62, altura: 81, manga: 24 },
            '2XGG': { largura: 67, altura: 84, manga: 26 }
        }
    }
};

// A ordem do array é a ordem do percurso da coleção (etapa 1 a 4).
// fundo: cor do estúdio na foto, para a página da peça continuar a mesma parede. Uma cor só,
// ou seis: topo, meio e pé da borda esquerda, depois os mesmos da direita. Sem ele, vale studio.floor.
// estampa: centro (x, y) e tamanho dela na foto, em frações; é para onde o visor voa em "Chegar perto".
// cortada: a cabeça passa do alto da foto e as mangas chegam às bordas; a foto sobe até o topo da tela.
// printSide indica o lado da camiseta onde está a estampa principal.
const PRODUCTS = [
    {
        id: 'phase-one-tee',
        slug: 'phase-one',
        ink: 'img/ink/phase-one.webp',
        // Centro, altura e giro da estampa dentro da foto no modelo (frações da foto)
        print: { cx: 0.4994, cy: 0.4458, h: 0.298, rot: 0, art: 1 },
        studio: { backdrop: '#ffffff', floor: '#ffffff', fade: '4%', ratio: '1000 / 1500' },
        name: 'Phase One Tee',
        price: 159.90,
        category: 'oversized',
        tagline: 'Phase one begins here.',
        step: 'Começar',
        story: 'Existe um momento em que a decisão de mudar se torna maior do que o medo de começar.',
        printSide: 'costas',
        isNew: true,
        isSoldOut: false,
        colors: [{ name: 'Preto', hex: '#111111' }],
        sizes: ['P', 'M', 'G', 'GG', 'XG'],
        sizesOutOfStock: [],
        images: {
            frente: { src: 'img/colecao/phase-one-frente-modelo.webp', alt: 'Phase One Tee - frente no modelo', fundo: ['#e9e8eb'], estampa: [0.605, 0.39, 0.1] },
            costas: { src: 'img/colecao/phase-one-costas-modelo.webp', alt: 'Phase One Tee - costas no modelo, com a estampa da porta iluminada', estampa: [0.505, 0.47, 0.33] },
            frenteFlat: { src: 'img/colecao/phase-one-frente.webp', alt: 'Phase One Tee - frente da peça', estampa: [0.62, 0.38, 0.1] },
            costasFlat: { src: 'img/colecao/phase-one-costas.webp', alt: 'Phase One Tee - costas da peça', estampa: [0.5, 0.44, 0.28] }
        },
        description: [
            'Toda transformação começa antes de ser percebida. Existe um momento em que a decisão de mudar se torna maior do que o medo de começar.',
            'A estampa retrata uma porta iluminada em meio à escuridão, representando a passagem entre aquilo que fomos e aquilo que ainda podemos nos tornar. A luz simboliza a possibilidade de um novo caminho, enquanto o ambiente escuro representa o desconhecido que acompanha toda mudança.',
            'Phase One marca o início. O primeiro movimento de uma jornada construída com intenção, paciência e propósito.',
            'Confeccionada em algodão preto, a peça apresenta modelagem oversized e uma composição gráfica que combina contraste, profundidade e iluminação. A estampa centralizada nas costas transforma a ideia de recomeço em um elemento visual marcante, mantendo uma estética urbana e minimalista.'
        ],
        details: ['Modelagem oversized', 'Base preta', 'Estampa centralizada nas costas']
    },
    {
        id: 'the-process-tee',
        slug: 'the-process',
        ink: 'img/ink/the-process.webp',
        // Centro, altura e giro da estampa dentro da foto no modelo (frações da foto)
        print: { cx: 0.4992, cy: 0.4821, h: 0.3489, rot: 0, art: 1 },
        studio: { backdrop: '#f8f9f2', floor: '#f8f9f2', fade: '15%', ratio: '1000 / 1241' },
        name: 'The Process Tee',
        price: 149.90,
        oldPrice: 189.90,
        category: 'oversized',
        tagline: 'The process is the only way.',
        step: 'Subir',
        story: 'O caminho nem sempre é linear, mas cada passo tem seu propósito.',
        printSide: 'costas',
        isNew: true,
        isSoldOut: false,
        colors: [{ name: 'Branco', hex: '#f5f5f0' }],
        sizes: ['P', 'M', 'G', 'GG', 'XG'],
        sizesOutOfStock: [],
        images: {
            frente: { src: 'img/colecao/the-process-frente-modelo.webp', alt: 'The Process Tee - frente no modelo', fundo: ['#bcbcbc', '#b2b1ac', '#9a9994', '#c4c1bd', '#cccac6', '#c2bcba'], estampa: [0.5, 0.39, 0.1] },
            costas: { src: 'img/colecao/the-process-costas-modelo.webp', alt: 'The Process Tee - costas no modelo, com a estampa da montanha sinuosa', fundo: ['#f5f6ef', '#fdfdf7', '#f8f9f2', '#f6f7f0', '#fcfdf7', '#f9faf3'], estampa: [0.5, 0.48, 0.43] },
            frenteFlat: { src: 'img/colecao/the-process-frente.webp', alt: 'The Process Tee - frente da peça', fundo: ['#000000'], estampa: [0.485, 0.375, 0.1] },
            costasFlat: { src: 'img/colecao/the-process-costas.webp', alt: 'The Process Tee - costas da peça', fundo: ['#000000'], estampa: [0.475, 0.445, 0.34] }
        },
        description: [
            'A evolução não acontece de uma vez. Ela é construída em cada escolha, em cada tentativa e em cada etapa do caminho.',
            'A estampa representa uma montanha sinuosa cercada pela natureza, simbolizando os desafios e as mudanças que fazem parte do crescimento. O caminho nem sempre é linear, mas cada passo tem seu propósito. Para a Drevik, o processo não é apenas parte da conquista — é o que torna a conquista possível.',
            'Confeccionada em algodão, a peça combina conforto, estrutura e uma estética minimalista com referências vintage. A modelagem oversized proporciona um caimento amplo, enquanto a estampa em preto cria contraste com a base off white, trazendo personalidade sem excessos.'
        ],
        details: ['Modelagem oversized', 'Base off white', 'Estampa preta com referências vintage']
    },
    {
        id: 'every-scar-tee',
        slug: 'every-scar',
        ink: 'img/ink/every-scar.webp',
        // Centro, altura e giro da estampa dentro da foto no modelo (frações da foto)
        print: { cx: 0.5255, cy: 0.4653, h: 0.3719, rot: -4.02, art: 1 },
        studio: { backdrop: '#e5e5e5', floor: '#e5e5e5', fade: '4%; --cut: 1.6%; --trim: 1.6', ratio: '1000 / 1221' },
        name: 'Every Scar Tee',
        price: 149.90,
        category: 'regular',
        tagline: 'Every scar is temporary.',
        step: 'Cicatrizar',
        story: 'Nenhuma fase é permanente. Cada experiência constrói uma nova versão de nós mesmos.',
        printSide: 'costas',
        isNew: true,
        isSoldOut: false,
        colors: [{ name: 'Preto', hex: '#111111' }],
        sizes: ['P', 'M', 'G', 'GG', 'XG'],
        sizesOutOfStock: ['P'],
        images: {
            frente: { src: 'img/colecao/every-scar-frente-modelo.webp', alt: 'Every Scar Tee - frente no modelo', fundo: ['#dbdbdb', '#d7d7d7', '#d2d2d2', '#dbdbdb', '#d5d5d5', '#d1d1d1'], estampa: [0.5, 0.445, 0.1] },
            costas: { src: 'img/colecao/every-scar-costas-modelo.webp', alt: 'Every Scar Tee - costas no modelo, com a estampa da figura diante do espelho', fundo: ['#e4e5e2', '#e7e5e5', '#e7e5e5', '#e7e5e5', '#e7e6e6', '#e6e5e5'], cortada: true, estampa: [0.54, 0.46, 0.46] },
            frenteFlat: { src: 'img/colecao/every-scar-frente.webp', alt: 'Every Scar Tee - frente da peça', fundo: ['#ffffff'], estampa: [0.5, 0.37, 0.1] },
            costasFlat: { src: 'img/colecao/every-scar-costas.webp', alt: 'Every Scar Tee - costas da peça', fundo: ['#ffffff'], estampa: [0.505, 0.42, 0.36] }
        },
        description: [
            'A evolução transforma não apenas aquilo que fazemos, mas também quem nos tornamos ao longo do caminho.',
            'A estampa apresenta uma figura marcada pela luta, acompanhada por uma presença sombria que representa os conflitos internos e os desafios que enfrentamos durante o processo. A composição simboliza a relação entre força e vulnerabilidade, lembrando que nenhuma fase é permanente e que cada experiência contribui para a construção de uma nova versão de nós mesmos.',
            'Mais do que resistir, evoluir significa aprender a mudar sem perder a própria essência.',
            'A Every Scar apresenta uma estética dark com referências artísticas e elementos gráficos fortes. A base preta destaca a ilustração monocromática nas costas, criando uma peça de presença visual. A modelagem regular completa a proposta com um caimento perfeito e uma silhueta alinhada ao streetwear contemporâneo.'
        ],
        details: ['Modelagem regular', 'Base preta', 'Ilustração monocromática nas costas']
    },
    {
        id: 'stay-hard-tee',
        slug: 'stay-hard',
        ink: 'img/ink/stay-hard.webp',
        // Centro, altura e giro da estampa dentro da foto no modelo (frações da foto)
        print: { cx: 0.5147, cy: 0.4637, h: 0.2107, rot: 0, art: 0.836 },
        studio: { backdrop: 'linear-gradient(#c1bec3, #e1dcde 50%, #d8d2d9)', floor: '#dcd6db', fade: '18%', ratio: '1000 / 1250' },
        name: 'Stay Hard Tee',
        price: 149.90,
        category: 'regular',
        tagline: 'Stay hard.',
        step: 'Ficar de pé',
        story: 'Aquilo que permanece de pé mesmo depois das provações.',
        printSide: 'frente',
        isNew: false,
        isSoldOut: false,
        colors: [{ name: 'Branco', hex: '#f5f5f0' }],
        sizes: ['P', 'M', 'G', 'GG', 'XG'],
        sizesOutOfStock: [],
        images: {
            frente: { src: 'img/colecao/stay-hard-frente-modelo.webp', alt: 'Stay Hard Tee - frente no modelo, com a estampa da figura sobre as ruínas', fundo: ['#c5bdc6', '#e0dadf', '#dbd5dc', '#c1bdc7', '#d5d1d8', '#c3c2ca'], estampa: [0.525, 0.465, 0.27] },
            costas: { src: 'img/colecao/stay-hard-costas-modelo.webp', alt: 'Stay Hard Tee - costas no modelo', fundo: ['#efefef', '#e9e9e7', '#d4d5d2', '#ebebeb', '#e0e0de', '#c5cac6'], estampa: [0.5, 0.265, 0.1] },
            frenteFlat: { src: 'img/colecao/stay-hard-frente.webp', alt: 'Stay Hard Tee - frente da peça', fundo: ['#000000'], estampa: [0.5, 0.42, 0.22] },
            costasFlat: { src: 'img/colecao/stay-hard-costas.webp', alt: 'Stay Hard Tee - costas da peça', fundo: ['#000000'], estampa: [0.48, 0.3, 0.1] }
        },
        description: [
            'Evoluir exige mais do que vontade. Exige disciplina para continuar quando a motivação desaparece e força para permanecer firme diante das dificuldades.',
            'A estampa representa uma figura imponente entre ruínas, simbolizando aquilo que permanece de pé mesmo depois das provações. Stay Hard é um lembrete de que a verdadeira força não está em nunca enfrentar obstáculos, mas em desenvolver a capacidade de atravessá-los sem abandonar o próprio propósito.',
            'A Stay Hard combina uma base off white com uma estampa gráfica de inspiração grega e estética vintage. Sua modelagem regular cria uma silhueta ideal e contemporânea, enquanto a composição visual reforça a identidade da peça. Desenvolvida para quem entende que consistência e evolução caminham juntas.'
        ],
        details: ['Modelagem regular', 'Base off white', 'Estampa gráfica de inspiração grega']
    }
];

// A cobrança no servidor lê os preços daqui
globalThis.DREVIK_CATALOG = { products: PRODUCTS, store: STORE, zones: SHIPPING_ZONES, findShipping, findDiscount };

// O que foi mudado no painel chega por /api/catalogo, logo depois deste arquivo, e entra aqui
globalThis.DREVIK_APPLY = ({ products, store, zones, shop }) => {
    PRODUCTS.splice(0, PRODUCTS.length, ...products);
    Object.assign(STORE, store);
    SHIPPING_ZONES.forEach(zone => { zone.price = zones[zone.name] ?? zone.price; });
    globalThis.DREVIK_SHOP = shop;
};

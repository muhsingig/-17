// ─────────────────────────────────────────────────────────────
//  Everything you'd edit to make this someone's real portfolio.
//  Kaizad Contractor is a made-up person; all clients are fictional.
// ─────────────────────────────────────────────────────────────

export const PERSON = {
  name: 'Kaizad Contractor',
  first: 'Kaizad',
  role: 'Creative developer',
  base: 'Colaba, Bombay 400 005',
  email: 'hello@kaizadcontractor.in',
  availability: 'Booking projects from February 2027',
  socials: [
    { label: 'Instagram', handle: '@kaizad.builds', href: '#' },
    { label: 'LinkedIn', handle: 'in/kaizadcontractor', href: '#' },
    { label: 'GitHub', handle: 'kaizad-c', href: '#' },
    { label: 'Read.cv', handle: 'kaizad', href: '#' },
  ],
};

// The route. `at` names an anchor on the ride (see main.js → anchors()).
export const CHAPTERS = [
  { id: 'apollo', no: '01', name: 'Apollo Bunder', what: 'Hello', coord: '18.9220° N · 72.8347° E', at: 'start' },
  { id: 'kala', no: '02', name: 'Kala Ghoda', what: 'About', coord: '18.9281° N · 72.8317° E', at: 'kala' },
  { id: 'fort', no: '03', name: 'Fort', what: 'What I do', coord: '18.9297° N · 72.8293° E', at: 'fort' },
  { id: 'work', no: '04', name: 'Over the Back Bay', what: 'Selected work', coord: 'Monsoon altitude · 58 m', at: 'work' },
  { id: 'drive', no: '05', name: 'Marine Drive', what: 'Experience', coord: '18.9440° N · 72.8230° E', at: 'drive' },
  { id: 'contact', no: '06', name: 'Nariman Point', what: 'Contact', coord: '18.9256° N · 72.8216° E', at: 'end' },
];

export const HELLO = {
  title: 'Namaste. I’m Kaizad.',
  body: 'A creative developer from South Bombay. For eleven years I’ve turned briefs into places: websites you wander, scroll and, sometimes, ride. This one starts where every Bombay story starts, at the Gateway.',
  hint: 'Keep scrolling. Ride through the arch.',
};

export const ABOUT = {
  title: 'Raised between Irani cafés and art galleries.',
  body: 'I grew up in a third-floor flat in Dhobi Talao and learnt HTML in a cyber café on Colaba Causeway. I shipped my first WebGL piece for a gallery three lanes from this black horse. I studied architecture for four years, quit in the fifth, and have been building in the browser ever since.',
  facts: [
    ['Based in', 'Colaba, Bombay'],
    ['Speaks', 'English, Hindi, Marathi, Gujarati'],
    ['Runs on', 'Cutting chai, bun maska'],
    ['Off-grid', 'Sunday mornings, cricket at the Oval'],
  ],
};

export const SERVICES = {
  title: 'Architecture, but for the browser.',
  items: [
    ['Creative development', 'Three.js, WebGL and GLSL worlds that load fast and still run on your mum’s phone.'],
    ['Interactive storytelling', 'Scroll-led narratives for brands, museums and newsrooms.'],
    ['Design engineering', 'Design systems, motion and prototypes that survive contact with production.'],
    ['Sound for the web', 'Generative scores and spatial audio, like the one you might be hearing now.'],
  ],
  stack: ['Three.js', 'GLSL', 'React', 'Astro', 'GSAP', 'Blender', 'Web Audio', 'Node'],
};

export const WORK_INTRO = {
  title: 'The monsoon lifts you over the city.',
  body: 'Six projects, 2022–2026, hanging in the clouds over the Back Bay. Click any poster to open it.',
};

export const PROJECTS = [
  {
    id: 'mehernosh', no: '01', title: 'Café Mehernosh', client: 'Café Mehernosh, Fort', year: '2026',
    kind: 'Commerce · WebGL', role: 'Design & development',
    summary: 'A 1931 Irani café gets online ordering without losing its bentwood soul. The menu is a marble tabletop you rearrange in 3D, and every order prints a hand-drawn receipt.',
    stack: ['Three.js', 'Astro', 'Payments', 'GSAP'], result: 'Online orders up 3.4× in the first quarter',
    palette: ['#f3e9d6', '#b8322a', '#2b2622'],
  },
  {
    id: 'kaali-peeli', no: '02', title: 'Kaali Peeli Type', client: 'Self-initiated', year: '2025',
    kind: 'Type · Generative', role: 'Type design & tooling',
    summary: 'A variable typeface drawn from 400 photographs of hand-painted taxi doors, and a poster generator that 30,000 people have used to make their own.',
    stack: ['Glyphs', 'Canvas', 'WebGPU'], result: 'Typeface of the Month, two type foundries',
    palette: ['#f2c230', '#141416', '#f6efe0'],
  },
  {
    id: 'deco-ledger', no: '03', title: 'The Deco Ledger', client: 'Bombay Deco Society', year: '2025',
    kind: 'Archive · Maps', role: 'Creative development',
    summary: 'An interactive archive of 212 art deco buildings along Marine Drive and the Oval. Every facade is modelled and every story catalogued, from sunburst grilles to the families who still live behind them.',
    stack: ['Three.js', 'MapLibre', 'Postgres'], result: 'Used in three school curriculums',
    palette: ['#cde0cf', '#e7a98f', '#2f4a44'],
  },
  {
    id: 'dabba', no: '04', title: 'Dabba Route', client: 'Dabba Collective', year: '2024',
    kind: 'Data viz · Realtime', role: 'Lead developer',
    summary: 'A live visualisation of 4,000 tiffins a day moving across the city by train, cycle and hand. One of the most punctual networks in the world, finally on a screen.',
    stack: ['D3', 'WebSockets', 'deck.gl'], result: 'Developer award + 11 days on the front page',
    palette: ['#14213d', '#f6efe0', '#ef7d34'],
  },
  {
    id: 'high-tide', no: '05', title: 'High Tide', client: 'Tidewater Studio', year: '2023',
    kind: 'Weather · WebGL', role: 'Creative development',
    summary: 'A monsoon tide forecast that shows you the wave instead of the number. It’s built for the evening walkers of Marine Drive and works offline when the network floods.',
    stack: ['GLSL', 'Open data', 'PWA'], result: '1.2M visits in the first monsoon',
    palette: ['#0f3b57', '#7fd1d8', '#f6efe0'],
  },
  {
    id: 'banganga', no: '06', title: 'Banganga Sound', client: 'Walkeshwar Arts Trust', year: '2022',
    kind: 'Spatial audio', role: 'Sound & development',
    summary: 'A GPS audio walk around the 12th-century Banganga tank. Temple bells, washer folk and crows are mixed live as you walk down the steps.',
    stack: ['Web Audio', 'Ambisonics', 'Geolocation'], result: 'Honourable mention, sound category',
    palette: ['#3b2f63', '#f0b48a', '#f6efe0'],
  },
];

export const EXPERIENCE = [
  ['2023 — now', 'Independent studio, Colaba', 'Creative development for brands, galleries and newsrooms in Bombay, London and Tokyo.'],
  ['2021 — 23', 'Lead creative developer, Monsoon Labs', 'Led a team of six building WebGL campaigns and launch sites.'],
  ['2018 — 21', 'Front-end developer, Studio Kitab', 'Editorial sites, long-reads and interactive features.'],
  ['2015 — 18', 'Freelance, everywhere', 'Wedding websites for cousins. A lot of jQuery.'],
];

export const RECOGNITION = [
  ['7', 'Sites of the Day'],
  ['11', 'Developer awards'],
  ['19', 'Honourable mentions'],
  ['4', 'Talks, one of them during a monsoon power cut'],
];

export const WORDS = [
  ['Kaizad made our ninety-year-old café feel brand new without losing a single crumb of it.', 'Meher Irani', 'Café Mehernosh'],
  ['He’s the only developer I know who asks about the light before the layout.', 'Anaya Rao', 'Creative director, Tidewater Studio'],
  ['Shipped on time in the middle of the monsoon. Legend.', 'Farhan Qureshi', 'Product lead, Dabba Collective'],
];

export const CONTACT = {
  title: 'Chal, milte hain.',
  sub: '(Let’s meet.)',
  body: 'Got a world you want built? Tell me about it over chai. The chai’s on me.',
};

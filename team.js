// Maillots et systèmes tactiques.
const MODELES = { uni: 'Uni', rayures: 'Rayures verticales', bandes: 'Bandes horizontales', diagonale: 'Bande diagonale', bicolore: 'Bicolore', centrale: 'Bande centrale' };

// Lignes de la défense vers l'attaque, chacune de gauche à droite.
const SYSTEMES = {
  '4-3-3': ['DG DC DC DD', 'MC MDC MC', 'AG BU AD'],
  '4-4-2': ['DG DC DC DD', 'MG MC MC MD', 'BU BU'],
  '4-4-2 losange': ['DG DC DC DD', 'MDC', 'MC MC', 'MOC', 'BU BU'],
  '4-3-1-2': ['DG DC DC DD', 'MC MDC MC', 'MOC', 'BU BU'],
  '4-3-2-1': ['DG DC DC DD', 'MC MDC MC', 'MOC MOC', 'BU'],
  '4-2-3-1': ['DG DC DC DD', 'MDC MDC', 'MG MOC MD', 'BU'],
  '3-5-2': ['DC DC DC', 'MG MC MDC MC MD', 'BU BU'],
  '3-4-3': ['DC DC DC', 'MG MC MC MD', 'AG BU AD'],
  '5-3-2': ['DG DC DC DC DD', 'MC MDC MC', 'BU BU']
};

const FORME = 'M35 6 L10 16 L2 42 L20 50 L24 40 V114 H96 V40 L100 50 L118 42 L110 16 L85 6 Q60 24 35 6 Z';
let numeroMaillot = 0;

function svg(balise, attributs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', balise);
  for (const [nom, valeur] of Object.entries(attributs)) el.setAttribute(nom, valeur);
  return el;
}

function maillot(nom, couleur1 = '#111111', couleur2 = '#D6B56C', modele = 'uni') {
  const id = 'maillot' + numeroMaillot++;
  const image = svg('svg', { viewBox: '0 0 120 120', class: 'maillot', role: 'img', 'aria-label': `Maillot de ${nom}` });
  const decoupe = svg('clipPath', { id });
  decoupe.append(svg('path', { d: FORME }));
  const fond = svg('g', { 'clip-path': `url(#${id})` });
  const bloc = (x, y, width, height, extra = {}) => fond.append(svg('rect', { x, y, width, height, fill: couleur2, ...extra }));
  fond.append(svg('rect', { width: 120, height: 120, fill: couleur1 }));
  if (modele === 'rayures') [14, 38, 62, 86, 110].forEach(x => bloc(x - 4, 0, 12, 120));
  if (modele === 'bandes') [22, 46, 70, 94].forEach(y => bloc(0, y, 120, 12));
  if (modele === 'diagonale') bloc(48, -30, 24, 180, { transform: 'rotate(40 60 60)' });
  if (modele === 'bicolore') bloc(60, 0, 60, 120);
  if (modele === 'centrale') bloc(44, 0, 32, 120);
  const texte = svg('text', { x: 60, y: 68, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: '#fff', stroke: '#111', 'stroke-width': 3, 'paint-order': 'stroke' });
  texte.textContent = nom.toUpperCase();
  if (nom.length > 9) { texte.setAttribute('textLength', 68); texte.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
  image.append(decoupe, fond, texte, svg('path', { d: FORME, fill: 'none', stroke: '#111', 'stroke-width': 2 }));
  return image;
}

function dessinerSysteme(terrain, systeme) {
  const lignes = ['GB', ...(SYSTEMES[systeme] || [])];
  terrain.replaceChildren(...(systeme ? lignes.flatMap((ligne, rang) => ligne.split(' ').map((poste, i, tous) => {
    const place = document.createElement('span');
    place.textContent = poste;
    place.style.left = `${(i + .5) * 100 / tous.length}%`;
    place.style.top = `${90 - rang * 80 / (lignes.length - 1)}%`;
    return place;
  })) : []));
}

// Draft : les tirages et les règles sont gérés par la base, ici on ne fait qu'afficher.
const PAYS = { 'Algérie':'DZ','Allemagne':'DE','Argentine':'AR','Arménie':'AM','Australie':'AU','Autriche':'AT','Belgique':'BE','Biélorussie':'BY','Bosnie-Herzégovine':'BA','Brésil':'BR','Bulgarie':'BG','Bénin':'BJ','Cameroun':'CM','Canada':'CA','Chili':'CL','Colombie':'CO','Corée du Sud':'KR','Costa Rica':'CR','Croatie':'HR','Côte d’Ivoire':'CI','Danemark':'DK','Espagne':'ES','Finlande':'FI','France':'FR','Gabon':'GA','Ghana':'GH','Guinée':'GN','Géorgie':'GE','Hongrie':'HU','Irlande':'IE','Israël':'IL','Italie':'IT','Japon':'JP','Liberia':'LR','Macédoine du Nord':'MK','Mali':'ML','Maroc':'MA','Mexique':'MX','Monténégro':'ME','Nigeria':'NG','Norvège':'NO','Paraguay':'PY','Pays-Bas':'NL','Pologne':'PL','Portugal':'PT','Pérou':'PE','RD Congo':'CD','Roumanie':'RO','Russie':'RU','Serbie':'RS','Slovaquie':'SK','Slovénie':'SI','Suisse':'CH','Suède':'SE','Sénégal':'SN','Tchad':'TD','Tchéquie':'CZ','Trinité-et-Tobago':'TT','Turquie':'TR','Ukraine':'UA','Uruguay':'UY','Égypte':'EG','Équateur':'EC','États-Unis':'US' };
const REGIONS = { 'Angleterre':'gbeng', 'Écosse':'gbsct', 'Pays de Galles':'gbwls' };
const MENTALITES = { offensive: 'Offensive', equilibree: 'Équilibrée', defensive: 'Défensive' };

function drapeau(nation) {
  if (PAYS[nation]) return String.fromCodePoint(...[...PAYS[nation]].map(l => 127397 + l.charCodeAt(0)));
  if (REGIONS[nation]) return String.fromCodePoint(0x1F3F4, ...[...REGIONS[nation]].map(l => 0xE0000 + l.charCodeAt(0)), 0xE007F);
  return '';
}

function element(balise, classe, texte) {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  if (texte !== undefined) el.textContent = texte;
  return el;
}

// Terrain avec les joueurs placés ; auClic(place) rend les emplacements libres touchables.
function terrainComposition(systeme, composition, apercu, auClic) {
  const terrain = element('div', 'pelouse compo');
  dessinerSysteme(terrain, systeme);
  [...terrain.children].forEach((rond, place) => {
    const joueur = composition.find(j => j.place === place);
    const poste = rond.textContent;
    const case_ = element(auClic && !joueur ? 'button' : 'div', 'place');
    case_.style.cssText = rond.style.cssText;
    if (joueur) {
      case_.classList.add('carte-' + joueur.categorie);
      case_.title = joueur.nom;
      case_.append(element('b', '', joueur.note), element('span', '', joueur.nom), element('small', '', `${drapeau(joueur.nation)} ${poste}`));
    } else {
      case_.append(element('b', '', poste));
      const note = apercu ? apercu[place] : undefined;
      if (note != null) case_.append(element('small', '', `note ${note}`));
      if (auClic) {
        case_.type = 'button';
        case_.disabled = note == null;
        case_.onclick = () => auClic(place);
      }
    }
    rond.replaceWith(case_);
  });
  return terrain;
}

async function ouvrirDraft(id) {
  const zone = $('#draft-zone');
  const erreur = $('#draft .erreur');
  $('#draft-titre').textContent = 'Draft';
  $('#draft-retour').href = '#salon/' + id;
  zone.replaceChildren();
  const ici = () => location.hash === '#draft/' + id;

  const montrer = etat => {
    if (!ici()) return;
    erreur.textContent = '';
    if (etat.cartes) return montrerTirage(etat);
    $('#draft-titre').textContent = 'Ma composition';
    zone.replaceChildren(element('p', 'note-equipe', `Note de l’équipe : ${etat.note}`), terrainComposition(etat.systeme, etat.composition));
    if (etat.mentalite) return zone.append(element('p', 'encadre', `Composition validée. Mentalité : ${MENTALITES[etat.mentalite].toLowerCase()}.`));
    zone.append(element('p', '', 'Choisis ta mentalité. Ce choix est définitif.'));
    for (const [valeur, texte] of Object.entries(MENTALITES)) {
      const bouton = element('button', 'bouton', texte);
      bouton.type = 'button';
      bouton.onclick = async () => {
        if (!confirm(`Valider la mentalité ${texte.toLowerCase()} ?`)) return;
        try {
          await appeler('valider_mentalite', { p_competition: id, p_mentalite: valeur });
          montrer(await appeler('draft', { p_competition: id }));
        } catch (e) { erreur.textContent = e.message; }
      };
      zone.append(bouton);
    }
  };

  const montrerTirage = etat => {
    let carte = null, place = null;
    $('#draft-titre').textContent = `Tirage ${etat.numero} sur 11`;
    const dessiner = () => {
      const cartes = element('div', 'cartes');
      cartes.append(...etat.cartes.map(c => {
        const b = element('button', `carte carte-${c.categorie}` + (carte === c ? ' choisie' : ''));
        b.type = 'button';
        b.append(element('b', '', c.note), element('span', '', `${drapeau(c.nation)} ${c.nom}`),
          element('small', '', c.postes.join(' · ')));
        b.onclick = () => { carte = c; place = null; dessiner(); };
        return b;
      }));
      // Aperçu du joueur touché sur son emplacement avant validation.
      const apercu = carte && place != null
        ? [...etat.composition, { place, nom: carte.nom, nation: carte.nation, note: carte.notes[place], categorie: carte.categorie }]
        : etat.composition;
      const terrain = terrainComposition(etat.systeme, apercu, carte ? carte.notes : [], p => { place = p; dessiner(); });
      const valider = element('button', 'bouton plein', 'Valider définitivement');
      valider.type = 'button';
      valider.disabled = !carte || place == null;
      valider.onclick = async () => {
        valider.disabled = true;
        try {
          montrer(await appeler('choisir', { p_competition: id, p_numero: etat.numero, p_joueur: carte.id, p_place: place }));
          scrollTo(0, 0);
        } catch (e) {
          erreur.textContent = e.message;
          valider.disabled = false;
        }
      };
      const consigne = !carte ? 'Touche un joueur.' : place == null ? 'Touche un emplacement libre.' : 'Vérifie, puis valide.';
      zone.replaceChildren(cartes, element('p', '', consigne), terrain, valider);
      if (place != null) {
        const autre = element('button', 'lien', 'Changer d’emplacement');
        autre.type = 'button';
        autre.onclick = () => { place = null; dessiner(); };
        zone.append(autre);
      }
    };
    dessiner();
  };

  try {
    montrer(await appeler('draft', { p_competition: id }));
  } catch (e) {
    erreur.textContent = e.message;
  }
}

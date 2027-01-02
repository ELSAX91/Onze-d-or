// Draft : les tirages et les règles sont gérés par la base, ici on ne fait qu'afficher.
const PAYS = { 'Algérie':'DZ','Allemagne':'DE','Argentine':'AR','Arménie':'AM','Australie':'AU','Autriche':'AT','Belgique':'BE','Biélorussie':'BY','Bosnie-Herzégovine':'BA','Brésil':'BR','Bulgarie':'BG','Bénin':'BJ','Cameroun':'CM','Canada':'CA','Chili':'CL','Colombie':'CO','Corée du Sud':'KR','Costa Rica':'CR','Croatie':'HR','Côte d’Ivoire':'CI','Danemark':'DK','Espagne':'ES','Finlande':'FI','France':'FR','Gabon':'GA','Ghana':'GH','Guinée':'GN','Géorgie':'GE','Hongrie':'HU','Irlande':'IE','Israël':'IL','Italie':'IT','Japon':'JP','Liberia':'LR','Macédoine du Nord':'MK','Mali':'ML','Maroc':'MA','Mexique':'MX','Monténégro':'ME','Nigeria':'NG','Norvège':'NO','Paraguay':'PY','Pays-Bas':'NL','Pologne':'PL','Portugal':'PT','Pérou':'PE','RD Congo':'CD','Roumanie':'RO','Russie':'RU','Serbie':'RS','Slovaquie':'SK','Slovénie':'SI','Suisse':'CH','Suède':'SE','Sénégal':'SN','Tchad':'TD','Tchéquie':'CZ','Trinité-et-Tobago':'TT','Turquie':'TR','Ukraine':'UA','Uruguay':'UY','Égypte':'EG','Équateur':'EC','États-Unis':'US' };
const REGIONS = { 'Angleterre':'gbeng', 'Écosse':'gbsct', 'Pays de Galles':'gbwls' };
const LIGNES = { DD: 'defense', DG: 'defense', DC: 'defense', MDC: 'milieu', MC: 'milieu', MOC: 'milieu', MD: 'milieu', MG: 'milieu', AD: 'attaque', AG: 'attaque', BU: 'attaque' };
// Noms qui défilent pendant le tirage (décor uniquement).
const ROULEAU = ['Messi','Ronaldo','Zidane','Maradona','Pelé','Cruyff','Henry','Mbappé','Iniesta','Maldini','Buffon','Neymar','Xavi','Ramos','Modrić','Kaká','Haaland','Salah','Neuer','Baresi','Ronaldinho','Platini','Figo','Drogba','Pirlo','Cafu','Kanté','Lahm'];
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

// Machine à sous : les noms défilent sur les deux cartes, qui s'arrêtent l'une après l'autre.
function tourner(cartes, fin) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return fin();
  const boutons = [...cartes.children];
  const vraies = boutons.map(b => ({ classe: b.className, contenu: [...b.childNodes] }));
  boutons.forEach(b => {
    b.disabled = true;
    b.className = 'carte carte-argent tourne';
    b.replaceChildren(element('b', '', '?'), element('span'), element('small', '', '···'));
  });
  let tour = 0;
  const minuteur = setInterval(() => {
    if (!cartes.isConnected) return clearInterval(minuteur);
    tour++;
    boutons.forEach((b, i) => {
      const arret = 14 + i * 7;
      if (tour < arret) b.children[1].textContent = ROULEAU[(tour + i * 11) % ROULEAU.length];
      if (tour === arret) {
        b.disabled = false;
        b.className = vraies[i].classe;
        b.replaceChildren(...vraies[i].contenu);
      }
    });
    if (tour > 14 + (boutons.length - 1) * 7) { clearInterval(minuteur); fin(); }
  }, 60);
}

// Terrain avec les joueurs placés ; auClic(place) rend les emplacements libres touchables,
// surJoueur(place, poste) renvoie l'action d'un emplacement occupé.
function terrainComposition(systeme, composition, apercu, auClic, surJoueur) {
  const terrain = element('div', 'pelouse compo');
  dessinerSysteme(terrain, systeme);
  [...terrain.children].forEach((rond, place) => {
    const joueur = composition.find(j => j.place === place);
    const poste = rond.textContent;
    const case_ = element((auClic && !joueur) || (surJoueur && joueur) ? 'button' : 'div', 'place');
    case_.style.cssText = rond.style.cssText;
    if (joueur) {
      case_.classList.add('carte-' + joueur.categorie);
      case_.title = joueur.nom;
      case_.append(element('b', '', joueur.note), element('span', '', joueur.nom), element('small', '', `${drapeau(joueur.nation)} ${poste}`));
      if (surJoueur) {
        const action = surJoueur(place, poste);
        case_.type = 'button';
        case_.disabled = !action.clic;
        case_.onclick = action.clic;
        if (action.classe) case_.classList.add(action.classe);
      }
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
    if (etat.mentalite) {
      zone.replaceChildren(element('p', 'note-equipe', `Note de l’équipe : ${etat.note}`), terrainComposition(etat.systeme, etat.composition),
        element('p', 'encadre', `Composition validée. Mentalité : ${MENTALITES[etat.mentalite].toLowerCase()}.`));
      return;
    }
    montrerEchanges(etat);
  };

  // Avant la mentalité : toucher deux joueurs d'une même ligne les échange.
  const montrerEchanges = etat => {
    let premier = null, occupe = false;
    const dessiner = () => {
      const terrain = terrainComposition(etat.systeme, etat.composition, null, null, (place, poste) => {
        const ligne = LIGNES[poste];
        if (!ligne) return {};
        if (premier && premier.place === place) return { classe: 'choisi', clic: () => { premier = null; dessiner(); } };
        if (premier && premier.ligne !== ligne) return {};
        return {
          classe: premier ? 'possible' : '',
          clic: async () => {
            if (!premier) { premier = { place, ligne }; return dessiner(); }
            if (occupe) return;
            occupe = true;
            try {
              montrer(await appeler('echanger', { p_competition: id, p_place_a: premier.place, p_place_b: place }));
            } catch (e) { erreur.textContent = e.message; occupe = false; }
          }
        };
      });
      zone.replaceChildren(element('p', 'note-equipe', `Note de l’équipe : ${etat.note}`),
        element('p', '', premier ? 'Touche un joueur de la même ligne.' : 'Touche deux joueurs d’une même ligne pour les échanger.'),
        terrain, element('p', '', 'Puis choisis ta mentalité. Ce choix est définitif.'));
      const choix = element('div', 'mentalites');
      zone.append(choix);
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
        choix.append(bouton);
      }
    };
    dessiner();
  };

  const montrerTirage = etat => {
    let carte = null, envoi = false;
    $('#draft-titre').textContent = `Tirage ${etat.numero} sur 11`;

    // Toucher un emplacement valide immédiatement le joueur choisi.
    const placer = async place => {
      if (envoi) return;
      envoi = true;
      try {
        montrer(await appeler('choisir', { p_competition: id, p_numero: etat.numero, p_joueur: carte.id, p_place: place }));
        scrollTo(0, 0);
      } catch (e) {
        erreur.textContent = e.message;
        envoi = false;
      }
    };

    const dessiner = () => {
      const cartes = element('div', 'cartes');
      cartes.append(...etat.cartes.map(c => {
        const b = element('button', `carte carte-${c.categorie}` + (carte === c ? ' choisie' : ''));
        b.type = 'button';
        b.append(element('b', '', c.note), element('span', '', `${drapeau(c.nation)} ${c.nom}`),
          element('small', '', c.postes.join(' · ')));
        b.onclick = () => { carte = c; dessiner(); };
        return b;
      }));
      const terrain = terrainComposition(etat.systeme, etat.composition, carte ? carte.notes : [], placer);
      zone.replaceChildren(cartes, element('p', '', carte ? 'Touche un emplacement : le choix est définitif.' : 'Touche un joueur.'), terrain);
      return cartes;
    };
    tourner(dessiner(), () => {});
  };

  try {
    montrer(await appeler('draft', { p_competition: id }));
  } catch (e) {
    erreur.textContent = e.message;
  }
}

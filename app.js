const NOMS = ['La Coupe des Légendes','Le Choc des Générations','La Coupe des Potes','Le Tournoi des Titans','La Nuit des Champions','Le Derby des Légendes','La Coupe du Destin','Le Onze Suprême','La Coupe des GOAT','La Bataille des Onze','Le Trophée des Époques','La Coupe des Rois'];
const $ = s => document.querySelector(s);
let minuterie, recuperation = {};

function afficher() {
  const sections = [...document.querySelectorAll('main section')];
  const [page, id] = location.hash.slice(1).split('/');
  const cible = sections.find(s => s.id === page) || sections[0];
  sections.forEach(s => s.hidden = s !== cible);
  document.querySelectorAll('.erreur').forEach(p => p.textContent = '');
  clearInterval(minuterie);
  scrollTo(0, 0);
  if (cible.id === 'salon') ouvrirSalon(id);
  if (cible.id === 'equipe') ouvrirEquipe(id);
  if (cible.id === 'draft') ouvrirDraft(id);
  if (cible.id === 'reprendre') listerMesCompetitions();
}

async function ouvrirSalon(id) {
  ['#salon-nom', '#salon-code', '#salon-places', '#equipes'].forEach(s => $(s).textContent = '');
  $('#personnaliser').hidden = true;
  $('#aller-draft').hidden = true;
  $('#revelation').replaceChildren();
  let dejaRevele = false;
  const code = recuperation[id];
  $('#recup').hidden = !code;
  if (code) $('#recup').textContent = `Ton code de récupération : ${code}. Note-le : il ne sera plus affiché après fermeture de la page.`;

  const actualiser = async () => {
    try {
      const s = await appeler('salon', { p_competition: id });
      if (location.hash !== '#salon/' + id) return;
      $('#salon .erreur').textContent = '';
      $('#salon-nom').textContent = s.nom;
      $('#salon-code').textContent = s.code;
      $('#salon-places').textContent = `${s.equipes.length} équipe(s) sur ${s.places}`;
      $('#equipes').replaceChildren(...s.equipes.map(e => {
        const li = document.createElement('li');
        const texte = document.createElement('span');
        texte.textContent = e.nom + (e.hote ? ' (hôte)' : '') + (e.moi ? ' : toi' : '');
        const etat = document.createElement('small');
        etat.textContent = e.validee ? 'Prêt' : e.tirages ? `Draft ${e.tirages}/11` : e.prete ? 'Maillot choisi' : 'En préparation';
        if (e.note != null && (e.validee || e.moi)) etat.textContent += ` · note ${e.note}`;
        texte.append(etat);
        li.append(maillot(e.nom, e.couleur1, e.couleur2, e.modele), texte);
        return li;
      }));
      $('#personnaliser').href = '#equipe/' + id;
      $('#personnaliser').hidden = false;
      const moi = s.equipes.find(e => e.moi);
      $('#aller-draft').href = '#draft/' + id;
      $('#aller-draft').textContent = moi.tirages === 0 ? 'Commencer ma draft' : moi.tirages < 11 ? 'Reprendre ma draft' : moi.validee ? 'Voir ma composition' : 'Choisir ma mentalité';
      $('#aller-draft').hidden = !moi.prete;
      if (s.revelee && !dejaRevele) {
        dejaRevele = true;
        $('#revelation').replaceChildren(element('h2', '', 'Les compositions'), ...s.equipes.map(e => {
          const bloc = element('details');
          bloc.append(element('summary', '', `${e.nom} · ${e.note}`), maillot(e.nom, e.couleur1, e.couleur2, e.modele),
            element('p', '', `${e.systeme} · mentalité ${MENTALITES[e.mentalite].toLowerCase()}`), terrainComposition(e.systeme, e.composition));
          return bloc;
        }));
      }
    } catch (e) {
      $('#salon .erreur').textContent = e.message;
    }
  };
  await actualiser();
  clearInterval(minuterie);
  if (location.hash === '#salon/' + id) minuterie = setInterval(actualiser, 5000);
}

const formEquipe = $('#equipe form');
let nomEquipe = '';
formEquipe.modele.append(...Object.entries(MODELES).map(([valeur, texte]) => new Option(texte, valeur)));
formEquipe.systeme.append(new Option('Choisir…', ''), ...Object.keys(SYSTEMES).map(s => new Option(s, s)));

function majApercu() {
  const f = formEquipe;
  $('#apercu').replaceChildren(maillot(nomEquipe, f.couleur1.value, f.couleur2.value, f.modele.value));
  dessinerSysteme($('#pelouse'), f.systeme.value);
}
formEquipe.oninput = majApercu;

async function ouvrirEquipe(id) {
  const bouton = formEquipe.querySelector('.plein');
  bouton.disabled = true;
  formEquipe.reset();
  $('#apercu').replaceChildren();
  $('#pelouse').replaceChildren();
  $('#retour').href = '#salon/' + id;
  try {
    const moi = (await appeler('salon', { p_competition: id })).equipes.find(e => e.moi);
    if (location.hash !== '#equipe/' + id) return;
    nomEquipe = moi.nom;
    formEquipe.systeme.disabled = false;
    for (const champ of ['couleur1', 'couleur2', 'modele', 'systeme']) {
      if (moi[champ]) formEquipe[champ].value = moi[champ];
    }
    formEquipe.systeme.disabled = moi.tirages > 0;
    majApercu();
    bouton.disabled = false;
  } catch (e) {
    $('#equipe .erreur').textContent = e.message;
  }
}

async function listerMesCompetitions() {
  $('#liste').replaceChildren();
  try {
    const liste = await appeler('mes_competitions');
    $('#liste').replaceChildren(...liste.map(c => {
      const a = document.createElement('a');
      a.className = 'bouton';
      a.href = '#salon/' + c.id;
      a.textContent = `${c.nom} (${c.equipe})`;
      return a;
    }));
  } catch (e) {
    $('#reprendre .erreur').textContent = e.message;
  }
}

function brancher(page, fonction, parametres) {
  const formulaire = $(`#${page} form`);
  formulaire.onsubmit = async evenement => {
    evenement.preventDefault();
    const bouton = formulaire.querySelector('.plein');
    const erreur = formulaire.querySelector('.erreur');
    bouton.disabled = true;
    erreur.textContent = '';
    try {
      const r = await appeler(fonction, parametres(Object.fromEntries(new FormData(formulaire))));
      if (r.recuperation) recuperation[r.id] = r.recuperation;
      formulaire.reset();
      majFormat();
      location.hash = 'salon/' + r.id;
    } catch (e) {
      erreur.textContent = e.message;
    } finally {
      bouton.disabled = false;
    }
  };
}

const majFormat = () => $('#format').hidden = $('[name=places]').value !== '2';
$('[name=places]').onchange = majFormat;
majFormat();

brancher('creer', 'creer_competition', f => ({ p_code_organisateur: f.organisateur, p_nom: f.nom, p_places: Number(f.places), p_format: f.format, p_equipe: f.equipe }));
brancher('rejoindre', 'rejoindre_competition', f => ({ p_code: f.code, p_equipe: f.equipe }));
brancher('equipe', 'enregistrer_equipe', f => ({ p_competition: location.hash.split('/')[1], p_couleur1: f.couleur1, p_couleur2: f.couleur2, p_modele: f.modele, p_systeme: f.systeme ?? formEquipe.systeme.value }));
brancher('reprendre', 'reprendre_equipe', f => ({ p_recuperation: f.recuperation }));

$('#hasard').onclick = () => {
  const autres = NOMS.filter(n => n !== $('#nom').value);
  $('#nom').value = autres[Math.floor(Math.random() * autres.length)];
};
$('#copier').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('#salon-code').textContent);
    $('#copier').textContent = 'Code copié';
    setTimeout(() => $('#copier').textContent = 'Copier le code', 2000);
  } catch {
    $('#salon .erreur').textContent = 'Copie impossible : note le code à la main.';
  }
};

addEventListener('hashchange', afficher);
afficher();

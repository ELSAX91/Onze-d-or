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
  if (cible.id === 'reprendre') listerMesCompetitions();
}

async function ouvrirSalon(id) {
  ['#salon-nom', '#salon-code', '#salon-places', '#equipes'].forEach(s => $(s).textContent = '');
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
        li.textContent = e.nom + (e.hote ? ' (hôte)' : '') + (e.moi ? ' : toi' : '');
        return li;
      }));
    } catch (e) {
      $('#salon .erreur').textContent = e.message;
    }
  };
  await actualiser();
  clearInterval(minuterie);
  if (location.hash === '#salon/' + id) minuterie = setInterval(actualiser, 5000);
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

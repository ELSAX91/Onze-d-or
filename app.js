const NOMS = ['La Coupe des Légendes','Le Choc des Générations','La Coupe des Potes','Le Tournoi des Titans','La Nuit des Champions','Le Derby des Légendes','La Coupe du Destin','Le Onze Suprême','La Coupe des GOAT','La Bataille des Onze','Le Trophée des Époques','La Coupe des Rois'];

function afficher() {
  const sections = [...document.querySelectorAll('main section')];
  const cible = sections.find(s => s.id === location.hash.slice(1)) || sections[0];
  sections.forEach(s => s.hidden = s !== cible);
  scrollTo(0, 0);
}
addEventListener('hashchange', afficher);
afficher();

document.getElementById('hasard').onclick = () => {
  const champ = document.getElementById('nom');
  const autres = NOMS.filter(n => n !== champ.value);
  champ.value = autres[Math.floor(Math.random() * autres.length)];
};

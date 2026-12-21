// Roue des binômes : l'ordre est tiré une seule fois, chaque appareil rejoue la même animation.
import { maintenant, esc } from "./commun.js";
const PAS = 3500, TOUR = 2800, TEINTES = ["#e21b3c", "#1368ce", "#e8a400", "#26890c", "#8833f0", "#ff4d8d"];

// Son fabriqué par le navigateur (aucun fichier). Il faut un clic pour l'autoriser.
let ac, voir = false;
export function activerSon() { ac ||= new AudioContext(); ac.resume(); }
function bip(frequence, duree) {
  if (ac?.state !== "running") return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = "triangle"; o.frequency.value = frequence;
  g.gain.setValueAtTime(.4, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + duree);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + duree);
}

export function melanger(liste) {
  const t = [...liste], h = new Uint32Array(1);
  for (let i = t.length - 1; i > 0; i--) { crypto.getRandomValues(h); const j = h[0] % (i + 1); [t[i], t[j]] = [t[j], t[i]]; }
  return t;
}
// Nombre impair : la dernière personne rejoint le dernier duo (trio).
function groupes(noms) {
  const g = [];
  for (let i = 0; i < noms.length; i += 2) g.push(noms.slice(i, i + 2));
  if (g.length > 1 && g[g.length - 1].length === 1) { const seul = g.pop()[0]; g[g.length - 1].push(seul); }
  return g;
}

export function roue(tirage, { son = false, choix = false } = {}) {
  let v = document.getElementById("tirage");
  if (!tirage?.noms) return v?.remove();
  if (v?.dataset.t === String(tirage.t)) return;
  v?.remove();
  v = document.createElement("div"); v.id = "tirage"; v.dataset.t = tirage.t;
  v.innerHTML = `<h2></h2><div class="cadre"><div class="disque-roue"></div></div><ol></ol>`;
  document.body.append(v);
  if (choix) { // téléphone : les noms seuls, la roue sur demande
    const b = document.createElement("button"); b.className = "btn petit";
    const afficher = () => { v.classList.toggle("sans-roue", !voir); b.textContent = voir ? "Masquer la roue" : "🎡 Voir la roue"; };
    b.onclick = () => { voir = !voir; afficher(); }; v.append(b); afficher();
  }
  let cran = null;
  const [titre, disque, liste] = [v.querySelector("h2"), v.querySelector(".disque-roue"), v.querySelector("ol")], noms = tirage.noms;
  let etape = -1, vus = -1;
  const image = () => {
    if (!v.isConnected) return;
    const temps = Math.max(0, maintenant() - tirage.t), i = Math.min(Math.floor(temps / PAS), noms.length - 1);
    const local = temps - i * PAS, p = Math.min(1, local / TOUR), tombe = p === 1, n = tombe ? i + 1 : i;
    const reste = noms.slice(i).sort((a, b) => a.localeCompare(b, "fr")), arc = 360 / reste.length;
    if (i !== etape) {
      etape = i;
      disque.style.background = `conic-gradient(${reste.map((_, k) => `${TEINTES[k % 6]} ${k * arc}deg ${(k + 1) * arc}deg`).join(",")})`;
      disque.innerHTML = reste.map((x, k) => `<i style="transform:rotate(${(k + .5) * arc}deg)"><b>${esc(x)}</b></i>`).join("");
    }
    const cible = 1440 - (reste.indexOf(noms[i]) + .5) * arc;
    const angle = cible * (1 - (1 - p) ** 3), c = Math.floor(angle / arc);
    disque.style.transform = `rotate(${angle}deg)`;
    if (son && !tombe && c !== cran) bip(700, .04);
    cran = c;
    titre.textContent = tombe ? noms[i] + " !" : "Qui sera tiré ?";
    if (n !== vus) {
      if (son && vus >= 0) bip(1200, .5);
      vus = n; let debut = 0;
      liste.innerHTML = groupes(noms).map(g => {
        const tires = g.filter((_, k) => debut + k < n); debut += g.length;
        return tires.length ? `<li>${tires.map(esc).join(" &amp; ")}${tires.length < g.length ? " &amp; …" : ""}</li>` : "";
      }).join("");
    }
    if (n < noms.length) requestAnimationFrame(image); else titre.textContent = "Les binômes sont prêts !";
  };
  image();
}

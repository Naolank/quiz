import { signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { demarrer, auth, R, set, lire, suivreHorloge, esc } from "./commun.js";

export function sessionAdmin(pret) {
  demarrer("admin");
  const boite = document.getElementById("connexion");
  let lance = false;
  const entrer = () => { boite.hidden = true; if (!lance) { lance = true; suivreHorloge(); pret(); } };
  const formulaire = (uid, erreur) => {
    boite.hidden = false;
    boite.innerHTML = `<form class="carte centre"><h2>Code organisateur</h2>
      <input id="mot" type="password" placeholder="Code" required autocomplete="off">
      <button class="btn">Entrer</button><p class="erreur">${esc(erreur || "")}</p></form>`;
    boite.firstChild.onsubmit = async e => {
      e.preventDefault();
      try { await set(R("admins/" + uid), boite.querySelector("#mot").value.trim().toUpperCase()); entrer(); }
      catch { formulaire(uid, "Code refusé."); }
    };
  };
  onAuthStateChanged(auth, async u => {
    if (!u) return signInAnonymously(auth);
    let ok = false;
    try { ok = !!(await lire("admins/" + u.uid)); } catch {}
    ok ? entrer() : formulaire(u.uid);
  });
}

import { signInAnonymously } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { demarrer, auth, R, set, lire, ecouter, serverTimestamp, suivreHorloge, secondes, maintenant, classement, devenirAdmin, remove, esc, toast, avatar, COULEURS } from "./commun.js";

import { roue } from "./roue.js";
demarrer("joueur");
const app = document.getElementById("app");
let uid, live = null, joueurs = {}, board = {}, exclu = false, maReponse = null, ridLu = null, vue = "";

(async () => {
  await auth.authStateReady();
  uid = (auth.currentUser || (await signInAnonymously(auth)).user).uid;
  suivreHorloge();
  ecouter("banned/" + uid, v => { exclu = !!v; dessiner(); });
  ecouter("players", v => { joueurs = v || {}; dessiner(); });
  ecouter("board", v => { board = v || {}; dessiner(); });
  ecouter("live", async v => {
    live = v;
    if (live?.rid !== ridLu) {
      ridLu = live?.rid; maReponse = null;
      if (ridLu) { const r = await lire(`answers/${ridLu}/${uid}`).catch(() => null); if (r) maReponse = r; }
    }
    dessiner();
  });
  setInterval(() => { const c = document.getElementById("chrono"); if (c) c.textContent = secondes(live) ?? ""; }, 250);
})().catch(e => app.innerHTML = `<p class="centre erreur">Connexion impossible : ${esc(e.message)}</p>`);

const msg = (icone, titre, texte = "") => `<div class="message"><div class="gros">${icone}</div><h2>${esc(titre)}</h2><p>${esc(texte)}</p></div>`;

const liste = rangs => `<ol class="rangs">${rangs.map(j => `<li class="${j.uid === uid ? "moi" : ""}"><span>${j.rang}</span><span>${avatar(j)}${esc(j.name)}</span><b>${j.score} pts</b></li>`).join("")}</ol>`;

// « 🏆 Scores » : le classement passe par-dessus l'écran sans effacer une réponse en cours de saisie.
function voile(rangs) {
  let v = document.getElementById("voile-tel");
  if (!rangs) return v?.remove();
  if (!v) { v = document.createElement("div"); v.id = "voile-tel"; document.body.append(v); }
  v.innerHTML = `<h2>🏆 Classement</h2>${liste(rangs)}`;
}

// On ne reconstruit l'écran que s'il change, pour ne pas effacer ce que le joueur est en train d'écrire.
function afficher(cle, html, brancher) {
  if (cle === vue) return;
  vue = cle; app.innerHTML = html; brancher?.();
}

async function envoyer(donnees) {
  const rid = live.rid;
  try {
    await set(R(`answers/${rid}/${uid}`), { ...donnees, at: serverTimestamp() });
    if (rid === ridLu) maReponse = donnees;
  } catch { toast("Réponse refusée (trop tard ?)"); }
  vue = ""; dessiner();
}

// Photo facultative : recadrée en carré et réduite à 128 px.
async function vignette(fichier) {
  if (!fichier) return null;
  try {
    const b = await createImageBitmap(fichier), t = Math.min(b.width, b.height);
    const c = document.createElement("canvas"); c.width = c.height = 128;
    c.getContext("2d").drawImage(b, (b.width - t) / 2, (b.height - t) / 2, t, t, 0, 0, 128, 128);
    return c.toDataURL("image/jpeg", .8);
  } catch { toast("Photo illisible : inscription sans photo."); return null; }
}

function inscription() {
  afficher("inscription", `<form class="carte centre"><h1>Vous n'êtes pas prêts.</h1>
    <input id="nom" maxlength="20" placeholder="Ton prénom" required>
    <label>Photo de profil (facultatif)<input id="photo" type="file" accept="image/*"></label>
    <button class="btn">Rejoindre</button></form>`, () => {
    app.querySelector("form").onsubmit = async e => {
      e.preventDefault();
      const name = app.querySelector("#nom").value.trim();
      if (!name) return;
      // Le mot secret ouvre la télécommande ; les règles refusent tout autre pseudo.
      try {
        await set(R("admins/" + uid), name.toUpperCase());
        await remove(R("admins/" + uid));
        await devenirAdmin(name);
        return location.assign("admin.html");
      } catch {}
      if (Object.values(joueurs).some(j => j.name.toLowerCase() === name.toLowerCase()))
        if (!confirm(`« ${name} » est déjà inscrit. C'est bien toi qui reviens ? Ton score sera repris.`))
          return toast("Choisis un autre prénom.");
      try {
        const profil = { name, at: serverTimestamp() }, photo = await vignette(app.querySelector("#photo").files[0]);
        try { await set(R("players/" + uid), photo ? { ...profil, photo } : profil); }
        catch (err) {
          if (!photo) throw err;
          await set(R("players/" + uid), profil);
          toast("Photo refusée par la base : inscription sans photo.");
        }
      } catch { toast("Inscription refusée. Préviens l’organisateur."); }
    };
  });
}

function dessiner() {
  if (!uid) return;
  if (exclu || !joueurs[uid] || !live?.overlay) voile(null);
  if (exclu) return afficher("exclu", msg("🚪", "Tu as été exclu de la partie."));
  const moi = joueurs[uid];
  roue(moi && (!live || live.view === "lobby") ? board.tirage : null, { choix: true });
  if (!moi) return inscription();
  const rangs = classement(joueurs, board), r = rangs.find(x => x.uid === uid);
  const barre = `<div class="barre" ${live?.view === "fin" || live?.podium ? "hidden" : ""}><span>${avatar(moi)}${esc(moi.name)}</span><span>${r.score} pts · ${r.rang}${r.rang === 1 ? "er" : "e"}/${rangs.length}</span></div>`;
  const l = live;
  voile(l?.overlay ? rangs : null);
  const base = JSON.stringify([l?.podium, moi.name, r.score, r.rang, rangs.length, l?.view, l?.status, l?.rid, l?.paused, l?.qKey, !!maReponse, l?.view === "classement" || l?.podium ? rangs.map(j => [j.uid, j.name, j.score]) : 0]);
  const page = (corps, brancher) => afficher(base, barre + corps, brancher);

  if (!l || l.view === "lobby") return page(msg("🎉", "Tu es dedans !", "Regarde l'écran principal."));
  if (l.paused) return page(msg("⏸️", "Partie en pause"));
  if (l.view === "pause") return page(msg("🍹", "Pause fraîcheur"));
  if (l.view === "fin" && !l.podium) return page(msg("🥁", "Roulement de tambour…", "Regarde l'écran !"));
  if (l.podium) {
    const attente = (l.podium + 6500) - maintenant();
    if (attente > 0) { setTimeout(dessiner, attente + 50); return afficher("suspense" + l.podium, msg("🥁", "Regarde l'écran !")); }
    return page(msg(r.rang === 1 ? "🏆" : r.rang <= 3 ? "🎖️" : "👏", `${r.rang}${r.rang === 1 ? "er" : "e"} avec ${r.score} pts`) + liste(rangs));
  }
  if (l.view === "classement") return page(`<h2 class="titre-rangs">🏆 Classement</h2>` + liste(rangs));
  if (l.view !== "question" || l.status === "idle") return page(msg("👀", l.gameTitle || "Prépare-toi", "Ça arrive…"));

  if (l.status === "reveal") {
    const pts = board.awards?.[l.qKey]?.[uid] || 0;
    const bon = l.type === "quiz" ? maReponse?.c === l.reveal?.correct : pts > 0;
    return page(msg(bon ? "✅" : "❌", bon ? "Bien joué !" : maReponse || l.type !== "quiz" ? "Raté…" : "Pas de réponse",
      `${pts > 0 ? "+" : ""}${pts} pt(s) · ${l.reveal?.text || ""}`));
  }
  const chrono = `<div class="chrono-tel">⏱ <span id="chrono">${secondes(l) ?? ""}</span></div>`;
  if (l.type === "quiz") {
    if (l.status !== "open") return page(msg("⌛", "Temps écoulé"));
    return page(chrono + `<div class="boutons">${COULEURS.map((c, i) => `<button class="${c.classe} ${maReponse?.c === i ? "choisi" : ""}" data-i="${i}" ${maReponse ? "disabled" : ""} aria-label="${c.nom}">${c.forme}</button>`).join("")}</div>`,
      () => app.querySelectorAll("[data-i]").forEach(b => b.onclick = () => { app.querySelectorAll("[data-i]").forEach(x => x.disabled = true); envoyer({ c: +b.dataset.i }); }));
  }
  if (maReponse) return page(msg("📨", "Réponse envoyée", Object.values(l.type === "photo" ? { t: maReponse.txt } : { a: maReponse.artist, t: maReponse.title }).filter(Boolean).join(" – ")));
  if (l.status !== "open") return page(msg("⌛", "Temps écoulé"));
  const champs = l.type === "photo" ? `<input id="txt" maxlength="80" placeholder="Qui est-ce ?" autocomplete="off">`
    : `<input id="artist" maxlength="80" placeholder="Artiste" autocomplete="off"><input id="title" maxlength="80" placeholder="Titre" autocomplete="off">`;
  // Le score qui change ne doit pas vider les champs : clé indépendante du classement.
  afficher(`saisie ${l.rid}`, barre + chrono + `<p>Phase ${l.phase}/${l.phases} — une seule proposition !</p><form class="reponse">${champs}<button class="btn">Envoyer</button></form>`, () => {
    app.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const d = {};
      app.querySelectorAll("input").forEach(i => { if (i.value.trim()) d[i.id] = i.value.trim(); });
      if (Object.keys(d).length) envoyer(d);
    };
  });
}

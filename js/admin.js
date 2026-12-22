import { sessionAdmin } from "./session-admin.js";
import { R, set, update, classement, secondes, maintenant, esc, toast, COULEURS } from "./commun.js";
import * as M from "./moteur.js";
import { editeur } from "./editeur.js";
import { melanger } from "./roue.js";
const { S } = M;
const $ = s => document.querySelector(s);

sessionAdmin(() => {
  $("#app").hidden = false;
  M.brancher();
  M.surChangement(q => {
    if (q === "content") editeur($("#edit"));
    pilotage(); infos();
    if (q !== "answers") { joueurs(); reglages(); }
  });
  setInterval(() => { const c = $("#chrono"); if (c) c.textContent = secondes(S.live) ?? "–"; }, 250);
  editeur($("#edit")); pilotage(); reglages();
});

document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("actif", x === b));
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== b.dataset.o);
});

const infos = () => $("#infos").innerHTML = `
  <span>Code : ${esc(S.code || "—")}</span>
  <span>👥 ${Object.keys(S.joueurs).length}</span>
  <a class="btn petit" href="ecran.html" target="_blank" rel="noopener">
    📺 Voir l'écran TV
  </a>
`;

const faire = f => async () => { try { await f(); } catch (e) { toast("Erreur : " + e.message); } };

// Fabrique des boutons puis branche leurs actions dans la zone.
function boutons() {
  const actions = [];
  const b = (nom, f, style = "") => `<button class="btn ${style}" data-a="${actions.push(f) - 1}">${nom}</button>`;
  const brancher = zone => zone.querySelectorAll("[data-a]").forEach(x => x.onclick = faire(actions[x.dataset.a]));
  return { b, brancher };
}

// Carte créée une seule fois : les noms tapés restent même quand la page se met à jour.
const carte = document.createElement("div"); carte.className = "carte";
carte.innerHTML = `<h2>🎡 Roue des binômes</h2><textarea rows="6" placeholder="Léa, Tom, Jean-Pierre, Zoé"></textarea><div class="actions"><button class="btn ok">Lancer la roue</button><button class="btn gris">Fermer la roue</button></div>`;
const [lancerRoue, fermerRoue] = carte.querySelectorAll("button");
lancerRoue.onclick = faire(async () => {
  const noms = carte.querySelector("textarea").value.split(/[\n,.–—]|\s-|-\s/).map(n => n.trim().slice(0, 20)).filter(Boolean);
  if (noms.length < 2) return toast("Entrez au moins deux noms.");
  if (S.board.tirage && !confirm("Refaire le tirage ?")) return;
  await set(R("board/tirage"), { t: Math.round(maintenant()), noms: melanger(noms) });
});
fermerRoue.onclick = faire(() => set(R("board/tirage"), null));

function pilotage() {
  const saisie = document.activeElement?.tagName === "TEXTAREA";
  const zone = $("#pilotage"), { b, brancher } = boutons();
  if (!S.content) return zone.innerHTML = `<div class="carte">Aucune question pour l'instant. Allez dans <b>⚙️ Réglages</b> et importez <b>contenu-de-depart.json</b>.</div>`;
  const l = S.live, et = M.etapes();
  if (!l) {
    zone.innerHTML = b("▶ Ouvrir la partie", async () => { if (!S.code) await M.nouveauCode(); await M.allerA(0); }, "gros-bouton ok");
    return brancher(zone);
  }
  const pas = l.step, g = M.jeuDe(l.game), it = M.itemDe(l.game, l.qKey), question = l.view === "question" && it;
  const suivant = () => M.allerA(pas + 1);
  let infoQ = "", principal = b("Suivant ▶", suivant, "gros-bouton"), second = "";
  if (question) {
    const bonne = g.type === "quiz" ? `${COULEURS[it.correct].forme} ${it.options[it.correct]}` : g.type === "photo" ? [it.answer, it.caption].filter(Boolean).join(" · ") : `${it.artist} – ${it.title}`;
    infoQ = `<p>✅ ${esc(bonne)}</p>${l.status === "idle" ? "" : `<p>⏱ <b id="chrono">${secondes(l) ?? "–"}</b>${l.phases > 1 ? ` · Phase ${l.phase}/${l.phases}` : ""}${g.type === "quiz" ? ` · ${Object.keys(S.answers).length} réponse(s)` : ""}</p>`}`;
    if (l.status === "idle") principal = b("▶ Lancer", () => M.lancer(1), "gros-bouton ok");
    else if (l.status !== "reveal") {
      const reveler = b("💡 Révéler", M.reveler, "gros-bouton");
      if (l.phase < l.phases) { principal = b(`⏭ Phase ${l.phase + 1}`, () => M.lancer(l.phase + 1), "gros-bouton ok"); second = reveler; }
      else principal = reveler;
      if (g.type === "blind") second += b("🔁 Rejouer le son", async () => { await M.chrono(true); await M.rejouer(); }, "gris");
    }
  }
  if (l.view === "fin") principal = b(l.podium ? "Masquer le podium" : "🏆 AFFICHER LE PODIUM", M.podium, "gros-bouton " + (l.podium ? "gris" : "ok"));
  zone.innerHTML = `<div class="carte"><h2>${esc(et[pas]?.nom || "")}</h2>${infoQ}</div>${principal}${second}
    ${question && l.status !== "idle" ? reponses(l, g, it) : ""}
    <div class="duo">${b("◀ Retour", () => M.allerA(pas - 1), "gris")}${l.view === "fin" ? "<span></span>" : b("Suivant ▶", suivant, "gris")}
    ${b(l.paused ? "▶ Reprendre" : "⏸ Pause", M.pause, "gris")}${b(l.overlay ? "Cacher scores" : "🏆 Scores", () => update(R("live"), { overlay: l.overlay ? null : true }), "gris")}</div>`;
  brancher(zone);
  if (l.view === "lobby") { zone.append(carte); if (saisie) carte.querySelector("textarea").focus(); }
  zone.querySelectorAll("[data-m]").forEach(x => x.onclick = faire(() => M.marquer(x.dataset.u, x.dataset.m, x.dataset.v === "1")));
  zone.querySelectorAll("[data-d]").forEach(x => x.onclick = faire(async () => { await M.ajuster(x.dataset.u, +x.dataset.d); toast(`${S.joueurs[x.dataset.u].name} : ${x.dataset.d > 0 ? "+" : ""}${x.dataset.d}`); }));
}

// Qui est-ce / Blind test : uniquement les joueurs qui ont répondu, avec de gros boutons de validation.
function reponses(l, g, it) {
  if (g.type === "quiz") return "";
  const ids = Object.keys(S.answers).filter(u => S.joueurs[u]).sort((a, b) => S.answers[a].at - S.answers[b].at);
  const coche = (u, champ, nom) => {
    const v = S.marks[l.qKey]?.[u]?.[l.phase]?.[champ];
    return `<button class="btn ${v ? "ok" : "gris"}" data-m="${champ}" data-u="${u}" data-v="${v ? 0 : 1}">${v ? "✓" : "○"} ${nom}</button>`;
  };
  const montrer = `<button class="btn petit gris" data-montrer>${l.shown ? "🙈 Masquer les réponses" : "📺 Montrer les réponses"}</button>`;
  setTimeout(() => { const m = $("[data-montrer]"); if (m) m.onclick = faire(() => update(R("live"), { shown: !S.live.shown })); });
  return (ids.map(u => {
    const a = S.answers[u];
    const v = g.type === "photo" ? coche(u, "ok", "Bonne réponse") + [["Deepfake", 4], ["Scène", 1], ["Date/lieu", 1], ["Triche", -1]].map(([n, p]) => `<button class="btn petit ${p < 0 ? "danger" : "gris"}" data-u="${u}" data-d="${p}">${n} ${p > 0 ? "+" : ""}${p}</button>`).join("")
      : coche(u, "a", "Artiste") + coche(u, "t", "Titre");
    return `<div class="ligne-rep"><div><b>${esc(S.joueurs[u].name)}</b> : ${esc([a.txt, a.artist, a.title].filter(Boolean).join(" – "))} ${S.board.awards?.[l.qKey]?.[u] ? `(+${S.board.awards[l.qKey][u]})` : ""}</div><div class="actions">${v}</div></div>`;
  }).join("") || "<p>En attente des réponses…</p>") + montrer;
}

function joueurs() {
  const z = $("#joueurs"), liste = classement(S.joueurs, S.board);
  z.innerHTML = liste.map(j => `<div class="ligne-rep" data-u="${j.uid}"><div><b>${j.rang}. ${esc(j.name)}</b> — ${j.score} pts</div><div class="actions">
    ${[-5, -1, 1, 5].map(d => `<button class="btn petit gris" data-d="${d}">${d > 0 ? "+" : ""}${d}</button>`).join("")}
    <button class="btn petit" data-x="score">= Score</button><button class="btn petit" data-x="nom">✏️</button><button class="btn petit danger" data-x="kick">Exclure</button></div></div>`).join("") || "<p>Personne pour l'instant.</p>";
  z.querySelectorAll("[data-u].ligne-rep").forEach(tr => {
    const u = tr.dataset.u, j = liste.find(x => x.uid === u);
    tr.querySelectorAll("[data-d]").forEach(b => b.onclick = faire(() => M.ajuster(u, +b.dataset.d)));
    tr.querySelectorAll("[data-x]").forEach(b => b.onclick = faire(async () => {
      if (b.dataset.x === "score") { const v = prompt(`Nouveau score de ${j.name}`, j.score); if (v !== null && Number.isFinite(+v)) await M.fixerScore(u, +v); }
      if (b.dataset.x === "nom") { const v = prompt("Nouveau pseudo", j.name)?.trim().slice(0, 20); if (v && liste.some(x => x.uid !== u && x.name.toLowerCase() === v.toLowerCase())) toast("Ce prénom est déjà pris.");
        else if (v) await set(R(`players/${u}/name`), v); }
      if (b.dataset.x === "kick" && confirm(`Exclure ${j.name} ?`)) await M.exclure(u);
    }));
  });
}

function reglages() {
  const z = $("#reglages"), { b, brancher } = boutons(), l = S.live;
  const et = S.content ? M.etapes() : [];
  z.innerHTML = `<div class="carte"><h2>Aller à…</h2><select>${et.map((e, i) => `<option value="${i}" ${i === l?.step ? "selected" : ""}>${esc(e.nom)}</option>`).join("")}</select>
    <div class="actions">${l?.view === "question" && l.status !== "idle" ? b("↺ Rejouer cette question", async () => { if (confirm("Annuler ses points et la relancer ?")) { await M.annulerPoints(l.qKey); await M.allerA(l.step); } }, "gris petit") : ""}
    ${l ? b(l.podium ? "Masquer le podium" : "🏆 Podium maintenant", M.podium, "gris petit") : ""}
    ${b("Scores à zéro", async () => { if (confirm("Effacer tous les scores ?")) await M.nouvellePartie(true); }, "danger petit")}
    ${b("Nouvelle partie", async () => { if (confirm("Effacer joueurs et scores ?")) await M.nouvellePartie(false); }, "danger petit")}</div></div>`;
  z.querySelector("select").onchange = faire(() => M.allerA(+z.querySelector("select").value));
  brancher(z);
}

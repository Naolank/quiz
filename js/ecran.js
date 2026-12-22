
import qrcode from "./qrcode.js";
import { sessionAdmin } from "./session-admin.js";
import { lire, secondes, classement, esc, avatar, COULEURS } from "./commun.js";
import { S, brancher, surChangement, jeuDe, itemDe, allerA, nouveauCode } from "./moteur.js";

import { roue, activerSon } from "./roue.js";
const scene = document.getElementById("scene"), audio = document.getElementById("audio"), son = document.getElementById("son");
const cache = {}; let cle = "", audioN = 0, sonActif = false, rangsVus = {}, lignes = [], tour = 0;

son.onclick = () => { activerSon(); sonActif = true; son.hidden = true; audio.play().catch(() => {}); audioN = 0; gererAudio(); };
let ouverture = false;
async function ouvrir() {
  if (ouverture || !S.content) return;
  ouverture = true;
  if (!(await lire("secret/code"))) await nouveauCode();
  if (!(await lire("live"))) await allerA(0);
  ouverture = false;
}
sessionAdmin(() => { brancher(); surChangement(q => { if (q === "content") { cle = ""; for (const k in cache) delete cache[k]; } dessiner(); gererAudio(); if (q === "content" || q === "live") ouvrir(); }); setInterval(chrono, 200); });

const media = id => !id ? Promise.resolve("") : /^(https?:|data:|media\/)/.test(id) ? Promise.resolve(id) : (cache[id] ||= lire("media/" + id));
function chargerMedias() { scene.querySelectorAll("[data-media]").forEach(async e => { const v = await media(e.dataset.media); if (v) e.src = v; }); }
const img = (id, classe = "media") => id ? `<img class="${classe}" data-media="${esc(id)}" alt="">` : "";

function chrono() {
  const e = document.getElementById("chrono"), l = S.live;
  const s = secondes(l);
  if (e) { e.textContent = s ?? ""; e.classList.toggle("urgent", s <= 5 && !l.paused); }
  if (l?.type === "blind" && audio.src && (s === 0 || l.status !== "open" || l.paused) && !audio.paused && l.status !== "reveal") audio.pause();
  document.querySelector(".disque")?.classList.toggle("joue", !audio.paused);
}

async function gererAudio() {
  const l = S.live;
  if (!l || l.type !== "blind" || l.view !== "question" || l.status === "idle") { audio.pause(); audioN = 0; return; }
  if (l.paused || l.status === "closed") return audio.pause();
  if (!sonActif || !l.audio) return;
  const src = await media(itemDe(l.game, l.qKey)?.audio);
  if (!src) return;
  if (audio.dataset.id !== l.qKey) { audio.src = src; audio.dataset.id = l.qKey; }
  if (l.status !== "open") return;
  if (l.audio.n !== audioN) { audioN = l.audio.n; audio.currentTime = l.audio.from || 0; audio.dataset.fin = ""; }
  else if (!audio.paused) return;
  if (secondes(l) > 0) audio.play().catch(() => { sonActif = false; son.hidden = false; });
}

function tableau(conteneur) {
  const liste = classement(S.joueurs, S.board).slice(0, 40);
  const h = Math.min(8, 76 / Math.max(liste.length, 1));
  const box = conteneur.querySelector(".classement");
  box.style.cssText = `--h:${h * .9}vh;height:${h * liste.length}vh`;
  const garder = new Set(liste.map(j => j.uid));
  [...box.children].forEach(c => { if (!garder.has(c.dataset.u)) c.remove(); });
  liste.forEach((j, i) => {
    let e = box.querySelector(`[data-u="${j.uid}"]`);
    const avant = rangsVus[j.uid];
    if (!e) {
      e = document.createElement("div"); e.dataset.u = j.uid; e.className = "ligne";
      e.style.top = h * Math.min(avant?.pos ?? i, liste.length - 1) + "vh"; box.append(e); e.offsetHeight;
    }
    const delta = avant ? avant.pos - i : 0, fleche = delta > 0 ? ` ▲${delta}` : delta < 0 ? ` ▼${-delta}` : "";
    if (!avant || avant.pos !== i || avant.score !== j.score || avant.name !== j.name || !e.innerHTML) {
      e.className = `ligne ${delta > 0 ? "monte" : delta < 0 ? "descend" : ""} ${j.rang === 1 ? "premier" : ""}`;
      e.innerHTML = `<span>${j.rang}</span><span>${avatar(j)}${esc(j.name)}${fleche}</span><span class="pts">${j.score} pts</span>`;
    }
    e.style.top = h * i + "vh";
    rangsVus[j.uid] = { pos: i, score: j.score, name: j.name };
  });
}

function voileClassement() {
  let v = document.getElementById("voile");
  if (!S.live?.overlay) return v?.remove();
  if (!v) { v = document.createElement("div"); v.id = "voile"; v.className = "voile"; v.innerHTML = `<h1 class="sous">🏆 Classement général</h1><div class="classement"></div>`; document.body.append(v); }
  tableau(v);
}

function dessinerQR() {
  const zone = document.getElementById("qr");
  if (!zone || !S.code || zone.dataset.code === S.code) return;
  const q = qrcode(0, "M");
  q.addData(location.href.replace(/ecran\.html.*$/, "") + "?code=" + S.code); q.make();
  zone.innerHTML = q.createSvgTag({ cellSize: 8, margin: 32, scalable: true });
  zone.dataset.code = S.code;
}

function voilePodium() {
  let v = document.getElementById("podium");
  if (!S.live?.podium) return v?.remove();

  const top = classement(S.joueurs, S.board).slice(0, 3);
  const gagnant = top[0];
  const sig = JSON.stringify([S.live.podium, top]);

  if (v?.dataset.sig === sig) return;
  v?.remove();

  v = document.createElement("div");
  v.id = "podium";
  v.className = "voile";
  v.dataset.sig = sig;

  const marche = i => !top[i]
    ? "<div class='place'></div>"
    : `<div class="place p${i + 1}">
        <div class="nom">
          ${["👑", "🥈", "🥉"][i]}<br>
          ${avatar(top[i])}${esc(top[i].name)}
          <small>${top[i].score} pts</small>
        </div>
        <div class="bloc">${top[i].rang}</div>
      </div>`;

  const confettis = Array.from({ length: 140 }, () =>
    `<i style="left:${Math.random() * 100}%;background:hsl(${Math.random() * 360},95%,60%);animation-delay:${5.6 + Math.random() * 3}s;animation-duration:${2.5 + Math.random() * 2.5}s"></i>`
  ).join("");

  v.innerHTML = `
    <h1 class="geant" style="font-size:5vw">🏆 FIN DE LA PARTIE 🏆</h1>

    ${gagnant ? `
      <div style="font-size:2vw;margin:1vh 0;color:#ffd700;font-weight:900">
        🥇 GRAND GAGNANT
      </div>
      <div style="font-size:4vw;font-weight:900;color:#ffd700;text-shadow:0 0 20px #ffd700">
        ${avatar(gagnant)} ${esc(gagnant.name)}
      </div>
      <div style="font-size:1.5vw;margin-bottom:2vh">
        ${gagnant.score} points !
      </div>
    ` : `<h2 class="sous">Bravo à tous les participants !</h2>`}

    <div class="podium">
      ${marche(1)}${marche(0)}${marche(2)}
    </div>

    <a href="index.html" style="
      display:inline-flex;
      align-items:center;
      justify-content:center;
      gap:12px;
      margin-top:3vh;
      padding:16px 30px;
      background:linear-gradient(135deg,#7654e8,#4c6fff);
      color:white;
      border-radius:15px;
      font-size:1.5vw;
      font-weight:900;
      text-decoration:none;
      box-shadow:0 5px 20px #7654e888;
      position:relative;
      z-index:20;
      cursor:pointer;
    ">
      🏠 Retour au menu principal
    </a>

    <div class="confettis">${confettis}</div>
  `;

  document.body.append(v);
}

function dessiner() {
  const l = S.live;
  if (!S.content) return scene.innerHTML = `<h1 class="geant">Aucun contenu</h1><p class="sous">Dans l'admin, onglet Contenu : importez le fichier de départ.</p>`;
  if (!l) return scene.innerHTML = `<h1 class="geant">${esc(S.content.title)}</h1><p class="sous">En attente de l'administrateur…</p>`;
  const g = jeuDe(l.game), it = itemDe(l.game, l.qKey);
  const nouvelle = JSON.stringify([l.view, l.qKey, l.game, l.status === "idle", l.status === "reveal"]);
  if (nouvelle !== cle) {
    cle = nouvelle; let h = "";
    if (l.view === "lobby") {
      h = `<h1 class="geant">${esc(S.content.title)}</h1><div id="qr"></div><p class="sous">📱 Scanne pour jouer</p><p class="sous" id="nb"></p><div class="puces" id="puces"></div>`;
    } else if (l.view === "titre") h = `<h1 class="geant">${esc(g?.title)}</h1>`;
    else if (l.view === "regles") h = `<h1 class="geant" style="font-size:5vw">Comment jouer ?</h1><div class="colonnes"><ul class="liste-regles">${(g?.rules || []).map(r => `<li>👉 ${esc(r)}</li>`).join("")}</ul><ul class="liste-regles">${(g?.scale || []).map(r => `<li>⭐ ${esc(r)}</li>`).join("")}</ul></div>`;
    else if (l.view === "pause") h = `<div class="disque">🍹</div><h1 class="geant">Pause fraîcheur</h1>`;
    else if (l.view === "classement") h = `<h1 class="sous">🏆 Classement général</h1><div class="classement"></div>`;
    else if (l.view === "fin") h = `<h1 class="geant">C'est fini !</h1><div class="disque">🥁</div>`;
    else if (it) h = question(l, g, it);
    scene.innerHTML = h; chargerMedias();
  }
  if (l.view === "lobby") {
    const inscrits = Object.values(S.joueurs);
    dessinerQR();
    document.getElementById("nb").textContent = `${inscrits.length} joueur(s) connecté(s)`;
    document.getElementById("puces").innerHTML = inscrits.map(j => `<span class="puce">${avatar(j)}${esc(j.name)}</span>`).join("");
  }
  if (l.view === "classement") tableau(scene);
  if (l.view === "question") {
    const photo = scene.querySelector(".photo");
    if (photo && l.status !== "reveal") photo.className = "photo flou" + l.phase;
    const ph = document.getElementById("phase"); if (ph) ph.textContent = `Phase ${l.phase}/${l.phases}`;
    const rep = document.getElementById("reponses");
    if (rep) {
      const e = Object.entries(S.answers).filter(([u]) => S.joueurs[u]).sort((a, b) => a[1].at - b[1].at);
      rep.innerHTML = l.status === "idle" ? "" : `<span class="puce">${e.length}/${Object.keys(S.joueurs).length} réponses</span>` + e.map(([u, a]) =>
        `<span class="puce">${esc(S.joueurs[u].name)}${l.shown && l.type !== "quiz" ? " : " + esc([a.txt, a.artist, a.title].filter(Boolean).join(" – ")) : ""}</span>`).join("");
    }
    if (l.status === "reveal" && l.type !== "quiz") {
      const g2 = document.getElementById("gagnants");
      if (g2) g2.innerHTML = Object.entries(S.board.awards?.[l.qKey] || {}).filter(([u, p]) => p && S.joueurs[u]).map(([u, p]) => `<span class="puce">${esc(S.joueurs[u].name)} +${p}</span>`).join("");
    }
    chrono();
  }
  roue(l.view === "lobby" ? S.board.tirage : null, { son: true });
  voileClassement();
  voilePodium();
  document.getElementById("pause")?.remove();
  if (l.paused) document.body.insertAdjacentHTML("beforeend", '<div id="pause">⏸ Partie en pause</div>');
}

function question(l, g, it) {
  const titre = `<p class="sous">${esc(g.title)} — ${l.num}/${l.total} ${l.phases > 1 ? `· <span id="phase"></span>` : ""}</p>`;
  if (l.status === "idle") return titre + `<h1 class="geant">Prêts ?</h1>`;
  const revele = l.status === "reveal", c = revele ? "" : `<div class="chrono" id="chrono"></div>`;
  const bas = `<div class="puces" id="${revele ? "gagnants" : "reponses"}"></div>`;
  if (g.type === "quiz") {
    const opts = `<div class="grille">${it.options.map((o, i) => `<div class="option ${COULEURS[i].classe} ${revele ? (i === it.correct ? "juste" : "faux") : ""}">${COULEURS[i].forme} <span>${esc(o)}</span>${revele ? `<b>${l.reveal?.dist?.[i] || 0}</b>` : ""}</div>`).join("")}</div>`;
    return c + titre + `<h2 class="question">${esc(it.question)}</h2>` + (revele ? img(it.revealImg) + `<div class="reponse-texte">${esc(l.reveal?.text)}</div>` : "") + opts + (revele ? "" : bas);
  }
  if (g.type === "photo") return c + titre + `<div class="photo ${revele ? "flou3" : "flou" + l.phase}">${img(it.img, "")}</div>` + (revele && l.reveal?.text ? `<div class="reponse-texte">${esc(l.reveal.text)}</div>` : "") + bas;
  return c + titre + (revele ? img(it.revealImg) + `<div class="reponse-texte">${esc(l.reveal?.text)}</div>` : `<div class="disque">💿</div><h2 class="question">Quel est ce morceau ?</h2>${it.audio ? "" : `<p class="erreur">Aucun fichier audio pour ce morceau</p>`}`) + bas;
}

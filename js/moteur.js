
// Logique de jeu, exécutée uniquement par les pages de l'organisateur.
import { R, ecouter, lire, set, update, remove, runTransaction, maintenant } from "./commun.js";

export const S = { live: null, content: null, joueurs: {}, board: {}, answers: {}, marks: {}, code: "", banned: {} };
const abonnes = []; let finReponses = null, ridSuivi = null, occupe = false;
export const surChangement = fn => abonnes.push(fn);
const notifier = quoi => abonnes.forEach(f => f(quoi));

export function brancher() {
  ecouter("content", v => { S.content = v; notifier("content"); });
  ecouter("players", v => { S.joueurs = v || {}; notifier("joueurs"); reprendre().catch(e => console.warn(e)); });
  ecouter("board", v => { S.board = v || {}; notifier("board"); });
  ecouter("marks", v => { S.marks = v || {}; notifier("marks"); });
  ecouter("secret/code", v => { S.code = v || ""; notifier("code"); });
  ecouter("live", v => {
    S.live = v;
    if (v?.rid !== ridSuivi) {
      finReponses?.(); finReponses = null; ridSuivi = v?.rid; S.answers = {};
      if (ridSuivi) finReponses = ecouter("answers/" + ridSuivi, a => { S.answers = a || {}; notifier("answers"); });
    }
    notifier("live");
  });
  setInterval(tic, 250);
}

// Retour d'un joueur : la nouvelle inscription reprend le score de l'ancienne (même prénom).
// Valeurs absolues et écriture en une fois : sans risque si l'écran et la télécommande le font ensemble.
async function reprendre() {
  const noms = {};
  for (const [uid, j] of Object.entries(S.joueurs)) if (j.name) (noms[j.name.toLowerCase()] ||= []).push({ uid, ...j });
  for (const liste of Object.values(noms)) {
    if (liste.length < 2) continue;
    liste.sort((a, b) => (a.at || 0) - (b.at || 0));
    const neuf = liste.pop(), board = (await lire("board")) || {}, marks = (await lire("marks")) || {}, maj = {};
    let manuel = board.manual?.[neuf.uid] || 0;
    for (const ancien of liste) {
      manuel += board.manual?.[ancien.uid] || 0;
      for (const [q, a] of Object.entries(board.awards || {})) if (a[ancien.uid] != null) {
        maj[`board/awards/${q}/${neuf.uid}`] = a[ancien.uid]; maj[`board/awards/${q}/${ancien.uid}`] = null;
      }
      for (const [q, m] of Object.entries(marks)) if (m[ancien.uid]) {
        maj[`marks/${q}/${neuf.uid}`] = m[ancien.uid]; maj[`marks/${q}/${ancien.uid}`] = null;
      }
      if (ancien.photo && !neuf.photo) maj[`players/${neuf.uid}/photo`] = neuf.photo = ancien.photo;
      maj[`board/manual/${ancien.uid}`] = null; maj[`players/${ancien.uid}`] = null; maj[`joins/${ancien.uid}`] = null;
    }
    maj[`board/manual/${neuf.uid}`] = manuel || null;
    await update(R("/"), maj);
  }
}

export const jeuDe = id => (S.content?.games || []).find(g => g.id === id);
export const itemDe = (g, id) => (jeuDe(g)?.items || []).find(i => i.id === id);
export const nbPhases = type => type === "photo" ? 3 : type === "blind" ? 4 : 1;

/** Le déroulé complet de la soirée. */
export function etapes() {
  const jeux = S.content?.games || [], t = [{ view: "lobby", nom: "Salle d'attente" }];
  jeux.forEach((g, i) => {
    t.push({ view: "titre", game: g.id, nom: "Titre : " + g.title });
    t.push({ view: "regles", game: g.id, nom: "Règles et barème" });
    (g.items || []).forEach((it, n) => t.push({ view: "question", game: g.id, qKey: it.id,
      nom: `${n + 1}. ${it.question || it.caption || (it.artist ? it.artist + " – " + it.title : "Photo")}` }));
    // Pas de classement après le dernier jeu : le podium garde la surprise.
    if (i < jeux.length - 1) t.push({ view: "classement", game: g.id, nom: "🏆 Classement" });
    if (i < jeux.length - 1) t.push({ view: "pause", game: g.id, nom: "🍹 Pause fraîcheur" });
  });
  t.push({ view: "fin", nom: "Podium final" });
  return t;
}

export async function allerA(n) {
  const t = etapes(); n = Math.max(0, Math.min(n, t.length - 1));
  const e = t[n], g = jeuDe(e.game);

  await set(R("live"), {
    view: e.view,
    step: n,
    game: e.game || "",
    type: g?.type || "",
    gameTitle: g?.title || "",
    qKey: e.qKey || "",
    num: e.qKey ? g.items.findIndex(i => i.id === e.qKey) + 1 : 0,
    total: g?.items?.length || 0,
    status: "idle",
    phase: 1,
    phases: nbPhases(g?.type),
    rid: "",
    paused: false,
    deadline: 0,
    timerEnd: 0,

    // Active automatiquement le podium à la dernière étape.
    podium: e.view === "fin" ? maintenant() : null,
    overlay: null
  });
}

export async function lancer(phase = S.live.phase) {
  const l = S.live, g = jeuDe(l.game), it = itemDe(l.game, l.qKey), d = (g.duration || 20) * 1000;
  const fin = maintenant() + d;
  const n = { ...l, status: "open", phase, rid: `${l.qKey}_${phase}_${Date.now()}`, paused: false, remaining: 0,
    timerEnd: fin, deadline: g.type === "blind" ? 0 : fin, reveal: null, overlay: null, shown: false };
  if (g.type === "quiz") {
    await remove(R(`board/awards/${l.qKey}`));
  }
  if (g.type === "blind") n.audio = { n: Date.now(), from: (it.start || 0) + (it.replay ? 0 : (phase - 1) * (g.duration || 20)) };
  await set(R("live"), n);
}

export const rejouer = () => update(R("live/audio"), { n: Date.now() });

export async function chrono(marche) {
  const l = S.live;
  if (marche) {
    const fin = maintenant() + (jeuDe(l.game).duration || 20) * 1000;
    await update(R("live"), { status: "open", paused: false, timerEnd: fin, deadline: l.type === "blind" ? 0 : fin });
  } else {
    await update(R("live"), { timerEnd: maintenant(), paused: false, ...(l.type === "blind" ? {} : { status: "closed" }) });
  }
}

export const fermer = () => update(R("live"), { status: "closed", timerEnd: maintenant(), paused: false });

export async function pause() {
  const l = S.live;
  if (!l.paused) return update(R("live"), { paused: true, remaining: Math.max(0, (l.timerEnd || 0) - maintenant()) });
  const fin = l.remaining > 0 ? maintenant() + l.remaining : l.timerEnd;
  return update(R("live"), { paused: false, remaining: 0, timerEnd: fin, deadline: l.deadline ? fin : 0 });
}

function distribution() {
  const d = [0, 0, 0, 0];
  Object.entries(S.answers).forEach(([u, a]) => { if (S.joueurs[u] && d[a.c] !== undefined) d[a.c]++; });
  return d;
}

export async function reveler() {
  const l = S.live, g = jeuDe(l.game), it = itemDe(l.game, l.qKey);
  let reveal;
  if (g.type === "quiz") {
    const rep = l.rid ? (await lire("answers/" + l.rid)) || {} : {}, a = {};
    for (const [u, r] of Object.entries(rep)) if (S.joueurs[u]) a[u] = r.c === it.correct ? g.points.good : g.points.bad;
    await set(R(`board/awards/${l.qKey}`), a);
    reveal = { correct: it.correct, text: it.revealText || it.options[it.correct], dist: distribution() };
  } else if (g.type === "photo") reveal = { text: [it.answer, it.caption].filter(Boolean).join(" · ") };
  else reveal = { text: `${it.artist} – ${it.title}` };
  await update(R("live"), { status: "reveal", reveal, paused: false, timerEnd: 0, deadline: 0 });
}

/** Validation manuelle (Qui est-ce / Blind test) : les points sont recalculés à partir des coches. */
export async function marquer(uid, champ, valeur) {
  const l = S.live, g = jeuDe(l.game), chemin = `marks/${l.qKey}/${uid}`;
  await set(R(`${chemin}/${l.phase}/${champ}`), valeur);
  const m = Object.values((await lire(chemin)) || {});
  let pts = 0;
  if (g.type === "photo") {
    Object.entries((await lire(chemin)) || {}).forEach(([p, v]) => { if (v.ok) pts = Math.max(pts, g.points.p[p - 1] || 0); });
  } else {
    const a = m.some(v => v.a), t = m.some(v => v.t);
    pts = a && t ? g.points.both : a || t ? g.points.one : 0;
  }
  await set(R(`board/awards/${l.qKey}/${uid}`), pts || null);
}

export const annulerPoints = q => Promise.all([remove(R(`board/awards/${q}`)), remove(R(`marks/${q}`))]);
export const ajuster = (uid, delta) => runTransaction(R("board/manual/" + uid), v => (v || 0) + delta);
export const fixerScore = (uid, total) => {
  const auto = Object.values(S.board.awards || {}).reduce((s, a) => s + (a[uid] || 0), 0);
  return set(R("board/manual/" + uid), total - auto);
};
export const nouveauCode = () => set(R("secret/code"), String(Math.floor(10000 + Math.random() * 90000)));
export const exclure = uid => update(R("/"), { [`banned/${uid}`]: true, [`players/${uid}`]: null, [`joins/${uid}`]: null });

export async function nouvellePartie(garderJoueurs) {
  const vide = { board: null, marks: null, answers: null };
  if (!garderJoueurs) Object.assign(vide, { players: null, banned: null, joins: null });
  await update(R("/"), vide);
  if (!garderJoueurs) await nouveauCode();
  await allerA(0);
}

// Fin de chrono et « tout le monde a répondu ».
async function tic() {
  const l = S.live;
  if (occupe || !l || !S.content || l.view !== "question" || l.status !== "open" || l.paused || l.type === "blind") return;
  const ids = Object.keys(S.joueurs);
  const tous = l.type === "quiz" && ids.length && ids.every(u => S.answers[u]);
  if (!tous && maintenant() < l.deadline + 1500) return;
  occupe = true;
  try {
    const r = await runTransaction(R("live"), v => {
      if (v === null) return v;
      if (v.rid !== l.rid || v.status !== "open") return;
      return { ...v, status: "closed" };
    });
    if (r.committed && r.snapshot.val()?.rid === l.rid && l.type === "quiz") {
      S.live = r.snapshot.val();
      await reveler();
    }
  } finally { occupe = false; }
}

export const podium = () => update(R("live"), { podium: S.live.podium ? null : maintenant(), overlay: null });


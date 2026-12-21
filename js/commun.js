import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, connectAuthEmulator, signInAnonymously } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { getDatabase, connectDatabaseEmulator, ref, onValue, get, set, update, remove, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-database.js";
import { firebaseConfig } from "./config.js";

export { ref, onValue, get, set, update, remove, runTransaction, serverTimestamp };
export let auth, db;
let offset = 0;
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration

// Initialize Firebase
const app = initializeApp(firebaseConfig);

/** Le joueur et l'admin utilisent deux sessions séparées (on peut tester sur un seul ordinateur). */
export function demarrer(nom) {
  if (firebaseConfig.apiKey === "AIzaSyCzaq4fin2ABQKFEyG5RlqAzVVpKcRKOPA") {
    document.body.innerHTML = '<div class="carte centre"><h2>Configuration manquante</h2><p>Remplissez <b>js/config.js</b> avec votre projet Firebase (voir README).</p></div>';
    throw new Error("Firebase non configuré");
  }
  const app = initializeApp(firebaseConfig, nom);
  auth = getAuth(app); db = getDatabase(app);
  if (firebaseConfig.apiKey === "emulateur") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectDatabaseEmulator(db, "127.0.0.1", 9000);
  }
}
export const suivreHorloge = () => onValue(ref(db, ".info/serverTimeOffset"), s => offset = s.val() || 0);
export const maintenant = () => Date.now() + offset;
export const R = p => ref(db, p);
export const ecouter = (p, fn) => onValue(R(p), s => fn(s.val()), e => console.warn(p, e.message));
export const lire = async p => (await get(R(p))).val();

export const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const COULEURS = [
  { nom: "Rouge", classe: "rouge", forme: "▲" }, { nom: "Bleu", classe: "bleu", forme: "◆" },
  { nom: "Jaune", classe: "jaune", forme: "●" }, { nom: "Vert", classe: "vert", forme: "■" }];

export function secondes(live) {
  if (!live) return null;
  if (live.paused) return Math.ceil((live.remaining || 0) / 1000);
  if (!live.timerEnd) return null;
  return Math.max(0, Math.ceil((live.timerEnd - maintenant()) / 1000));
}

export const avatar = j => /^data:image\//.test(j?.photo) ? `<img class="avatar" src="${esc(j.photo)}" alt="">` : "";

export function classement(joueurs, board) {
  const manual = board?.manual || {}, awards = Object.values(board?.awards || {});
  return Object.entries(joueurs || {}).map(([uid, j]) => ({
    uid, name: j.name, photo: j.photo,
    score: (manual[uid] || 0) + awards.reduce((s, a) => s + (a[uid] || 0), 0)
  })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "fr"))
    .map((j, i, t) => ({ ...j, rang: t.findIndex(x => x.score === j.score) + 1 }));
}

export const toast = msg => {
  const d = document.createElement("div"); d.className = "toast"; d.textContent = msg;
  document.body.append(d); setTimeout(() => d.remove(), 3500);
};

/** Le mot secret est vérifié par les règles Firebase : il n'est écrit nulle part dans le site. */
export async function devenirAdmin(mot) {
  const app = initializeApp(firebaseConfig, "admin"), a = getAuth(app);
  await a.authStateReady();
  const u = a.currentUser || (await signInAnonymously(a)).user;
  await set(ref(getDatabase(app), "admins/" + u.uid), mot.trim().toUpperCase());
}

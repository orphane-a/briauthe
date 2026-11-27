// Scène minimale du socle : un sol, une lumière douce, une stèle bordeaux.
// Les salles générées arrivent au ticket 2.
import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';
import { COULEURS, HAUTEUR_YEUX, ratioPixels } from './rendu.js';

export function creerScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(ratioPixels(window.devicePixelRatio));

  const scene = new Scene();
  scene.background = new Color(COULEURS.creme);
  scene.fog = new Fog(COULEURS.creme, 12, 40);

  const camera = new PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(0, HAUTEUR_YEUX, 6);
  camera.lookAt(0, 1.1, 0);

  // Lumière douce : ciel crème, reflet du sol gris, et une lumière directionnelle légère.
  scene.add(new HemisphereLight(COULEURS.creme, COULEURS.grisClair, 1.6));
  scene.add(new AmbientLight(COULEURS.creme, 0.3));
  const soleil = new DirectionalLight(0xffffff, 1.4);
  soleil.position.set(4, 8, 5);
  scene.add(soleil);

  const sol = new Mesh(
    new PlaneGeometry(80, 80),
    new MeshStandardMaterial({ color: COULEURS.grisClair, roughness: 0.95 }),
  );
  sol.rotation.x = -Math.PI / 2;
  scene.add(sol);

  const stele = new Mesh(
    new BoxGeometry(0.8, 1.2, 0.8),
    new MeshStandardMaterial({ color: COULEURS.bordeaux, roughness: 0.6 }),
  );
  stele.position.y = 0.6;
  stele.rotation.y = Math.PI / 5;
  scene.add(stele);

  function redimensionner() {
    const largeur = window.innerWidth;
    const hauteur = window.innerHeight;
    renderer.setPixelRatio(ratioPixels(window.devicePixelRatio));
    renderer.setSize(largeur, hauteur, false);
    camera.aspect = largeur / hauteur;
    // En portrait, on recule un peu pour garder la stèle dans le champ.
    camera.position.z = camera.aspect < 1 ? 8 : 6;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  window.addEventListener('resize', redimensionner);
  redimensionner();

  return { renderer, scene, camera, redimensionner };
}

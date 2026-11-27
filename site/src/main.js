import './styles.css';

const canvas = document.getElementById('scene');

function webglDisponible() {
  try {
    const essai = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (essai.getContext('webgl2') || essai.getContext('webgl')));
  } catch {
    return false;
  }
}

if (webglDisponible()) {
  // Three.js n'est chargé que si le navigateur sait afficher la 3D.
  import('./scene.js')
    .then(({ creerScene }) => creerScene(canvas))
    .catch((erreur) => {
      console.error(erreur);
      document.body.classList.add('sans-webgl');
    });
} else {
  document.body.classList.add('sans-webgl');
}

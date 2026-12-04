import * as THREE from './assets/vendor/three.module.min.js';
import { RoundedBoxGeometry } from './assets/vendor/RoundedBoxGeometry.js';

const primitives = {
  box: (element) => element.cornerRadius > 0
    ? new RoundedBoxGeometry(1, 1, 1, 3, Math.min(element.cornerRadius, 0.5))
    : new THREE.BoxGeometry(),
  // The editor exports multipliers for these primitives, whose base radius is one unit.
  sphere: () => new THREE.SphereGeometry(1, 32, 16),
  cone: () => new THREE.ConeGeometry(1, 1.2, 32),
  cylinder: () => new THREE.CylinderGeometry(1, 1, 1, 32),
  torus: () => new THREE.TorusGeometry(1, 0.3, 16, 32),
  pyramid: () => new THREE.ConeGeometry(Math.SQRT2, 2, 4).rotateY(Math.PI / 4),
  heart: () => {
    const outline = new THREE.Shape();
    outline.moveTo(0, 0.45);
    outline.bezierCurveTo(-0.35, 1.14, -1, 0.9, -1, 0.35);
    outline.bezierCurveTo(-1, -0.1, -0.45, -0.58, 0, -1);
    outline.bezierCurveTo(0.45, -0.58, 1, -0.1, 1, 0.35);
    outline.bezierCurveTo(1, 0.9, 0.35, 1.14, 0, 0.45);
    outline.closePath();
    return new THREE.ExtrudeGeometry(outline, { depth: 0.2, bevelEnabled: false })
      .center()
      .rotateZ(Math.PI);
  },
  star: () => {
    const outline = new THREE.Shape();
    for (let index = 0; index < 10; index++) {
      const angle = -Math.PI / 2 + index * Math.PI / 5;
      const radius = index % 2 === 0 ? 1 : 0.44;
      const x = radius * Math.cos(angle);
      const y = radius * Math.sin(angle);
      if (index === 0) outline.moveTo(x, y);
      else outline.lineTo(x, y);
    }
    outline.closePath();
    return new THREE.ExtrudeGeometry(outline, { depth: 0.2, bevelEnabled: false })
      .translate(0, 0, -0.1);
  },
};

function validVector(value) {
  return Array.isArray(value) && value.length === 3
    && value.every((number) => Number.isFinite(number) && Math.abs(number) <= 100_000);
}

export async function readModel(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Не удалось прочитать JSON. Скачай проект из 3D-редактора и попробуй снова.');
  }
  if (data?.version !== 1 || !data.elements || typeof data.elements !== 'object' || Array.isArray(data.elements)) {
    throw new Error('Выбери JSON-проект из 3D-редактора.');
  }
  const elements = new Map(Object.entries(data.elements));
  if (!elements.size || elements.size > 500) throw new Error('В проекте должно быть от 1 до 500 элементов.');
  for (const [id, element] of elements) {
    if (element?.id !== id || ![element.position, element.rotation, element.scale].every(validVector)) {
      throw new Error('В проекте есть элементы с неверными параметрами.');
    }
    if (element.type !== 'group' && !Object.hasOwn(primitives, element.type)) {
      throw new Error('Эта фигура пока не поддерживается: ' + String(element.type).slice(0, 60) + '.');
    }
    const visited = new Set([id]);
    let parentId = element.parentId;
    while (parentId != null) {
      if (visited.has(parentId) || elements.get(parentId)?.type !== 'group') {
        throw new Error('Не удалось прочитать структуру групп в проекте.');
      }
      visited.add(parentId);
      parentId = elements.get(parentId).parentId;
    }
  }
  if (![...elements.values()].some((element) => element.type !== 'group')) {
    throw new Error('Добавь в проект хотя бы одну фигуру.');
  }
  return elements;
}

export function createModelViewer(elements, canvas, initialView = { yaw: 40, pitch: 25 }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch {
    throw new Error('Для просмотра 3D-модели нужен браузер с поддержкой WebGL 2.');
  }
  renderer.setSize(800, 600, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f2f6eb');
  const nodes = new Map();
  for (const [id, element] of elements) {
    const color = /^#[\da-f]{6}$/i.test(element.color) ? element.color : '#3b82f6';
    const node = element.type === 'group'
      ? new THREE.Group()
      : new THREE.Mesh(primitives[element.type](element), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    node.position.fromArray(element.position);
    node.rotation.set(...element.rotation);
    node.scale.fromArray(element.scale);
    nodes.set(id, node);
  }
  for (const [id, element] of elements) {
    (nodes.get(element.parentId) ?? scene).add(nodes.get(id));
  }
  const bounds = new THREE.Box3().setFromObject(scene);
  const { center, radius } = bounds.getBoundingSphere(new THREE.Sphere());
  const distance = Math.max(radius, 0.1) * 3.5;
  const frame = Math.max(radius, 0.1) * 1.15;
  const aspect = canvas.width / canvas.height;
  const camera = new THREE.OrthographicCamera(-frame * aspect, frame * aspect, frame, -frame, 0.01, distance * 2);
  const light = new THREE.DirectionalLight('#fff6df', 2.3);
  light.position.set(3, 6, 4);
  scene.add(light, new THREE.HemisphereLight('#ffffff', '#80917e', 2));

  const view = { ...initialView };
  function draw() {
    const yaw = THREE.MathUtils.degToRad(view.yaw);
    const pitch = THREE.MathUtils.degToRad(view.pitch);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    camera.position.multiplyScalar(distance).add(center);
    camera.lookAt(center);
    renderer.render(scene, camera);
  }
  draw();
  return {
    view,
    draw,
    snapshot() {
      draw();
      return new Promise((resolve, reject) => {
        canvas.toBlob((image) => image ? resolve(image) : reject(new Error('Не удалось получить изображение.')), 'image/png');
      });
    },
    dispose() {
      for (const node of nodes.values()) {
        if (node.isMesh) {
          node.geometry.dispose();
          node.material.dispose();
        }
      }
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

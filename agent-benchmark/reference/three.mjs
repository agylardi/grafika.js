// Reference solutions: they prove that every task can be solved. Agents under test must not see them.
const HEAD = `import * as THREE from 'three';
const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true }); renderer.setPixelRatio(1); renderer.setSize(400, 400); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o }), add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); scene.add(o); return o; };
`;
// 2D: pixels, origin top left, y down (so triangles are seen from behind: DoubleSide)
const F2 = (bg, body, draw = '') => HEAD + `const camera = new THREE.OrthographicCamera(0, 400, 0, 400, -1000, 1000); scene.background = new THREE.Color('${bg}');
const flat = (c, o = {}) => basic(c, { side: THREE.DoubleSide, ...o }), circle = (x, y, d, m, z = 0) => add(new THREE.CircleGeometry(d / 2, 64), m, x, y, z), rect = (x, y, w, h, m, z = 0) => add(new THREE.PlaneGeometry(w, h), m, x + w / 2, y + h / 2, z);
const clock = new THREE.Clock(); ${body}
renderer.setAnimationLoop(() => { const t = clock.getElapsedTime(); ${draw} renderer.render(scene, camera); });`;
const F3 = (bg, body, draw = '') => HEAD + `const camera = new THREE.PerspectiveCamera(60, 1, 1, 5000); camera.position.z = 346.4; scene.background = new THREE.Color('${bg}'); ${body}
renderer.setAnimationLoop(() => { ${draw} renderer.render(scene, camera); });`;
const POINTER = "let mx = -999, my = -999; addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; });";
const TEX = "const tex = new THREE.TextureLoader().load('assets/tiles.png'); tex.colorSpace = THREE.SRGBColorSpace;";
const RAW = (frag, u = '') => `new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ${u} }, vertexShader: 'varying vec2 p; void main() { p = (modelMatrix * vec4(position, 1.0)).xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 p; ${frag}' })`;
const BLEND = 'transparent: true, depthTest: false';
export default {
  '01-circle': F2('#ffffff', "circle(200, 200, 200, flat('#ff0000'));"),
  '02-checkerboard': F2('#ffffff', "for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if ((a + b) % 2) rect(a * 50, b * 50, 50, 50, flat('#000000'));"),
  '03-gradient': F2('#ffffff', `rect(0, 0, 400, 400, ${RAW('void main() { gl_FragColor = vec4(1.0 - p.x / 400.0, 0.0, p.x / 400.0, 1.0); }')});`),
  '04-transparency': F2('#ffffff', `circle(150, 200, 200, flat('#ff0000', { opacity: 0.5, ${BLEND} })).renderOrder = 1; circle(250, 200, 200, flat('#0000ff', { opacity: 0.5, ${BLEND} })).renderOrder = 2;`),
  '05-hole': F2('#ffffff', "for (let i = 0; i < 20; i += 2) rect(0, i * 20, 400, 20, flat('#000000')); add(new THREE.RingGeometry(80, 150, 96), flat('#ff8000'), 200, 200, 5);"),
  '06-rotated': F2('#ffffff', "rect(100, 180, 200, 40, flat('#0000ff')).rotation.z = Math.PI / 4;"),
  '07-text': F2('#ffffff', "const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 400); x.fillStyle = '#000'; x.font = 'bold 80px sans-serif'; x.textAlign = 'center'; x.fillText('HELLO', 200, 229); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.flipY = false; rect(0, 0, 400, 400, flat('#ffffff', { map: q }));"),
  '08-clip': F2('#000000', `circle(200, 200, 240, ${RAW('void main() { gl_FragColor = mod(floor(p.x / 20.0), 2.0) < 0.5 ? vec4(0.0, 0.6275, 0.6275, 1.0) : vec4(1.0, 0.8157, 0.0, 1.0); }')});`),
  '09-image': F2('#808080', TEX + " tex.flipY = false; rect(100, 100, 200, 200, flat('#ffffff', { map: tex }));"),
  '10-random': F2('#ffffff', "let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 300; i++) circle(rnd() * 400, rnd() * 400, 6, flat('#000000'));"),
  '11-sunflower': F2('#000000', "for (let n = 0; n < 300; n++) { const a = n * 137.508 * Math.PI / 180, r = 10 * Math.sqrt(n); circle(200 + r * Math.cos(a), 200 + r * Math.sin(a), 10, flat('#ffffff')); }"),
  '12-additive': F2('#000000', `for (const [x, y, c] of [[200, 150, '#ff0000'], [150, 240, '#00ff00'], [250, 240, '#0000ff']]) circle(x, y, 180, flat(c, { blending: THREE.AdditiveBlending, ${BLEND} }));`),
  '13-blur': F2('#000000', `rect(0, 0, 400, 400, ${RAW('void main() { gl_FragColor = vec4(vec3(1.0 - smoothstep(45.0, 115.0, distance(p, vec2(200.0)))), 1.0); }')});`),
  '14-trail': F2('#000080', "const line = rect(0, 190, 1, 20, flat('#ffff00')), a = circle(20, 200, 20, flat('#ffff00')), b = circle(20, 200, 20, flat('#ffff00'));", 'const x = Math.min(380, 20 + t * 200); b.position.x = x; line.scale.x = Math.max(0.01, x - 20); line.position.x = (x + 20) / 2;'),
  '15-motion': F2('#000000', "const d = circle(50, 200, 40, flat('#00ff00'));", 'd.position.x = 50 + (t * 100) % 300;'),
  '16-spin': F2('#000000', "const d = rect(120, 120, 160, 160, flat('#ffffff'));", 'd.rotation.z = t * Math.PI / 2;'),
  '17-pointer': F2('#ffffff', POINTER + " const d = circle(-999, -999, 60, flat('#ff0000'));", 'd.position.set(mx, my, 0);'),
  '18-click': F2('#ffffff', "addEventListener('pointerdown', e => rect(e.clientX - 20, e.clientY - 20, 40, 40, flat('#0000ff')));"),
  '19-key': F2('#000000', "let on = false; addEventListener('keydown', e => { if (e.code === 'Space') { on = !on; scene.background.set(on ? '#ffffff' : '#000000'); } });"),
  '20-hover': F2('#ffffff', POINTER + " const d = rect(100, 100, 200, 200, flat('#808080'));", "d.material.color.set(mx > 100 && mx < 300 && my > 100 && my < 300 ? '#00c000' : '#808080');"),
  '21-lit-sphere': F3('#000000', "scene.add(new THREE.AmbientLight('#ffffff', 0.05)); const l = new THREE.DirectionalLight('#ffffff', 3); l.position.set(-1, 0, 0); scene.add(l); add(new THREE.SphereGeometry(113, 64, 48), new THREE.MeshStandardMaterial({ color: '#d0d0d0', roughness: 1 }));"),
  '22-textured-cube': F3('#000000', TEX + " add(new THREE.BoxGeometry(180, 180, 180), basic('#ffffff', { map: tex }));"),
  '23-perspective': F3('#000000', "const g = new THREE.BoxGeometry(80, 80, 80); add(g, basic('#ff0000'), -90, 0, 0); add(g, basic('#0000ff'), 130, 0, -400);"),
  '24-depth': F3('#000000', "add(new THREE.SphereGeometry(95, 48, 32), basic('#00ff00')); add(new THREE.BoxGeometry(340, 30, 30), basic('#ff0000'));"),
  '25-shadow': F3('#80b0ff', "renderer.shadowMap.enabled = true; camera.position.set(0, 330, 420); camera.lookAt(0, 0, 0); scene.add(new THREE.AmbientLight('#ffffff', 0.8)); const l = new THREE.DirectionalLight('#ffffff', 2.5); l.position.set(-90, 300, 60); l.castShadow = true; Object.assign(l.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, near: 1, far: 1000 }); scene.add(l); const f = add(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ color: '#e0e0e0' })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; add(new THREE.BoxGeometry(80, 80, 80), new THREE.MeshStandardMaterial({ color: '#ff0000' }), 0, 80, 0).castShadow = true;"),
  '26-orbit': F3('#000000', "const ctl = new OrbitControls(camera, renderer.domElement); add(new THREE.BoxGeometry(150, 150, 150), ['#00ff00', '#ffff00', '#00ffff', '#ffffff', '#ff0000', '#0000ff'].map(c => basic(c)));", 'ctl.update();').replace("from 'three';", "from 'three'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js';"),
  '27-glass': F3('#ffffff', "add(new THREE.SphereGeometry(100, 48, 32), basic('#ff0000')); add(new THREE.PlaneGeometry(200, 400), basic('#0000ff', { transparent: true, opacity: 0.5 }), -100, 0, 150);").replace("new THREE.PerspectiveCamera(60, 1, 1, 5000)", 'new THREE.OrthographicCamera(-200, 200, 200, -200, 1, 2000)'),
  '28-metal': F3('#000000', "new THREE.TextureLoader().load('assets/env.png', t => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; scene.environment = t; }); add(new THREE.SphereGeometry(113, 64, 48), new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.05 }));"),
  '29-model': F3('#ffffff', "new OBJLoader().load('assets/pyramid.obj', o => { o.traverse(c => { if (c.isMesh) c.material = basic('#ff00ff'); }); o.scale.setScalar(90); scene.add(o); });").replace("from 'three';", "from 'three'; import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';"),
  '30-shader': F2('#000000', `rect(0, 0, 400, 400, ${RAW('void main() { gl_FragColor = vec4(p / 400.0, 0.5 + 0.5 * sin(p.x * 0.05), 1.0); }')});`)
};

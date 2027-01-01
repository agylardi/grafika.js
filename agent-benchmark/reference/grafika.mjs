// Reference solutions: they prove that every task can be solved. Agents under test must not see them.
const S = (draw, { mode = '', setup = '', extra = '', async = '' } = {}) => `Grafika.sketch({ ${async}setup() { this.createCanvas(400, 400${mode && ", '3d'"}); this.noStroke(); ${setup} }, draw() { ${draw} }${extra && ', ' + extra} });`;
const D3 = (draw, o = {}) => S(draw, { mode: '3d', ...o });
const FLAT = "this.ortho(-200, 200, -200, 200, -1000, 2000);";
export default {
  '01-circle': S("this.background(255); this.fill('#ff0000'); this.circle(200, 200, 200);"),
  '02-checkerboard': S("for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { this.fill((a + b) % 2 ? 0 : 255); this.rect(a * 50, b * 50, 50, 50); }"),
  '03-gradient': S("this.fill(this.linearGradient(0, 0, 400, 0, ['#ff0000', '#0000ff'])); this.rect(0, 0, 400, 400);"),
  '04-transparency': S("this.background(255); this.fill(255, 0, 0, 127.5); this.circle(150, 200, 200); this.fill(0, 0, 255, 127.5); this.circle(250, 200, 200);"),
  '05-hole': S("for (let i = 0; i < 20; i++) { this.fill(i % 2 ? 255 : 0); this.rect(0, i * 20, 400, 20); } this.noFill(); this.stroke('#ff8000'); this.strokeWeight(70); this.circle(200, 200, 230); this.noStroke();"),
  '06-rotated': S("this.background(255); this.fill('#0000ff'); this.translate(200, 200); this.rotate(Math.PI / 4); this.rect(-100, -20, 200, 40);"),
  '07-text': S("this.background(255); this.fill(0); this.textFont('sans-serif'); this.textStyle('bold'); this.textSize(80); this.textAlign('center', 'baseline'); this.text('HELLO', 200, 229);"),
  '08-clip': S("this.background(0); this.push(); this.clip(() => this.circle(200, 200, 240)); for (let i = 0; i < 20; i++) { this.fill(i % 2 ? '#ffd000' : '#00a0a0'); this.rect(i * 20, 0, 20, 400); } this.pop();"),
  '09-image': S("this.background('#808080'); this.image(this.im, 100, 100, 200, 200);", { async: 'async ', setup: "this.im = await this.loadImage('assets/tiles.png');" }),
  '10-random': S("this.background(255); this.fill(0); this.randomSeed(4); for (let i = 0; i < 300; i++) this.circle(this.random(400), this.random(400), 6);"),
  '11-sunflower': S("this.background(0); this.fill(255); for (let n = 0; n < 300; n++) { const a = this.radians(n * 137.508), r = 10 * Math.sqrt(n); this.circle(200 + r * Math.cos(a), 200 + r * Math.sin(a), 10); }"),
  '12-additive': S("this.background(0); this.blendMode('add'); this.fill(255, 0, 0); this.circle(200, 150, 180); this.fill(0, 255, 0); this.circle(150, 240, 180); this.fill(0, 0, 255); this.circle(250, 240, 180); this.blendMode('blend');"),
  '13-blur': S("this.background(0); this.fill(255); this.circle(200, 200, 160); this.filter('blur', 18);"),
  '14-trail': S("this.fill('#ffff00'); const x = Math.min(380, 20 + this.millis() * 0.2); this.rect(this.last, 190, x - this.last, 20); this.circle(x, 200, 20); this.last = x;", { setup: "this.background('#000080'); this.last = 20;" }),
  '15-motion': S("this.background(0); this.fill('#00ff00'); this.circle(50 + (this.millis() / 10) % 300, 200, 40);"),
  '16-spin': S("this.background(0); this.fill(255); this.translate(200, 200); this.rotate(this.millis() / 1000 * Math.PI / 2); this.rect(-80, -80, 160, 160);"),
  '17-pointer': S("this.background(255); this.fill('#ff0000'); this.circle(this.mouseX, this.mouseY, 60);"),
  '18-click': S("this.background(255); this.fill('#0000ff'); for (const [x, y] of this.list) this.rect(x - 20, y - 20, 40, 40);", { setup: 'this.list = [];', extra: 'mousePressed() { this.list.push([this.mouseX, this.mouseY]); }' }),
  '19-key': S("this.background(this.on ? 255 : 0);", { extra: "keyPressed() { if (this.key === ' ') this.on = !this.on; }" }),
  '20-hover': S("this.background(255); this.fill(this.mouseX > 100 && this.mouseX < 300 && this.mouseY > 100 && this.mouseY < 300 ? '#00c000' : '#808080'); this.rect(100, 100, 200, 200);"),
  '21-lit-sphere': D3("this.background(0); this.ambientLight(30); this.directionalLight(255, 255, 255, 1, 0, 0); this.fill(210); this.sphere(115, 64);"),
  '22-textured-cube': D3("this.background(0); this.fill(255); this.texture(this.im); this.box(180);", { async: 'async ', setup: "this.im = await this.loadImage('assets/tiles.png');" }),
  '23-perspective': D3("this.background(0); this.push(); this.translate(-90, 0, 0); this.fill('#ff0000'); this.box(80); this.pop(); this.translate(130, 0, -400); this.fill('#0000ff'); this.box(80);"),
  '24-depth': D3("this.background(0); this.fill('#00ff00'); this.sphere(95, 48); this.fill('#ff0000'); this.box(340, 30, 30);"),
  '25-shadow': D3("this.background('#80b0ff'); this.camera(0, 330, 420); this.ambientLight(90); this.directionalLight(200, 200, 200, 0.3, -1, -0.2); this.shadows(); this.push(); this.rotateX(-Math.PI / 2); this.fill(230); this.plane(420, 420); this.pop(); this.translate(0, 80, 0); this.fill('#ff0000'); this.box(80);"),
  '26-orbit': D3("this.background(0); this.orbitControl(); const f = (c, x, y) => { this.push(); this.rotateY(y); this.rotateX(x); this.translate(0, 0, 75); this.fill(c); this.plane(150, 150); this.pop(); }; f('#ff0000', 0, 0); f('#00ff00', 0, Math.PI / 2); f('#0000ff', 0, Math.PI); f('#ffff00', 0, -Math.PI / 2); f('#00ffff', Math.PI / 2, 0); f('#ffffff', -Math.PI / 2, 0);"),
  '27-glass': D3("this.background(255); " + FLAT + " this.fill('#ff0000'); this.sphere(100, 48); this.translate(-100, 0, 150); this.fill(0, 0, 255, 127.5); this.plane(200, 400);"),
  '28-metal': D3("this.background(0); this.environment(this.env, { background: false }); this.material({ metalness: 1, roughness: 0.05 }); this.fill(255); this.sphere(115, 64);", { async: 'async ', setup: "this.env = await this.loadImage('assets/env.png');" }),
  '29-model': D3("this.background(255); this.fill('#ff00ff'); this.mesh(this.m);", { async: 'async ', setup: "this.m = await this.loadModel('assets/pyramid.obj', { size: 190 });" }),
  '30-shader': S("this.background(0); this.filter(this.sh);", { setup: "this.sh = this.createShader('vec4 effect(vec2 uv, vec4 color) { return vec4(uv.x, uv.y, 0.5 + 0.5 * sin(uv.x * 400.0 * 0.05), 1.0); }');" })
};

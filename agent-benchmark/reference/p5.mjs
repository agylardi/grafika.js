// Reference solutions: they prove that every task can be solved. Agents under test must not see them.
const S = (draw, { mode = '', setup = '', extra = '' } = {}) => `${extra}\nfunction setup() { createCanvas(400, 400${mode && ', WEBGL'}); pixelDensity(1); noStroke(); ${setup} }\nfunction draw() { ${draw} }`;
const D3 = (draw, o = {}) => S(draw, { mode: '3d', ...o });
const IMG = { extra: "let im; function preload() { im = loadImage('assets/tiles.png'); }" };
export default {
  '01-circle': S("background(255); fill('#ff0000'); circle(200, 200, 200);"),
  '02-checkerboard': S("for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { fill((a + b) % 2 ? 0 : 255); rect(a * 50, b * 50, 50, 50); }"),
  '03-gradient': S("const g = drawingContext.createLinearGradient(0, 0, 400, 0); g.addColorStop(0, '#ff0000'); g.addColorStop(1, '#0000ff'); drawingContext.fillStyle = g; rect(0, 0, 400, 400);"),
  '04-transparency': S("background(255); fill(255, 0, 0, 127.5); circle(150, 200, 200); fill(0, 0, 255, 127.5); circle(250, 200, 200);"),
  '05-hole': S("for (let i = 0; i < 20; i++) { fill(i % 2 ? 255 : 0); rect(0, i * 20, 400, 20); } noFill(); stroke('#ff8000'); strokeWeight(70); circle(200, 200, 230); noStroke();"),
  '06-rotated': S("background(255); fill('#0000ff'); translate(200, 200); rotate(PI / 4); rect(-100, -20, 200, 40);"),
  '07-text': S("background(255); fill(0); textFont('sans-serif'); textStyle(BOLD); textSize(80); textAlign(CENTER, BASELINE); text('HELLO', 200, 229);"),
  '08-clip': S("background(0); push(); clip(() => circle(200, 200, 240)); for (let i = 0; i < 20; i++) { fill(i % 2 ? '#ffd000' : '#00a0a0'); rect(i * 20, 0, 20, 400); } pop();"),
  '09-image': S("background('#808080'); image(im, 100, 100, 200, 200);", IMG),
  '10-random': S("background(255); fill(0); randomSeed(4); for (let i = 0; i < 300; i++) circle(random(400), random(400), 6);"),
  '11-sunflower': S("background(0); fill(255); for (let n = 0; n < 300; n++) { const a = radians(n * 137.508), r = 10 * sqrt(n); circle(200 + r * cos(a), 200 + r * sin(a), 10); }"),
  '12-additive': S("blendMode(BLEND); background(0); blendMode(ADD); fill(255, 0, 0); circle(200, 150, 180); fill(0, 255, 0); circle(150, 240, 180); fill(0, 0, 255); circle(250, 240, 180);"),
  '13-blur': S("background(0); fill(255); circle(200, 200, 160); filter(BLUR, 20); noLoop();"),
  '14-trail': S("fill('#ffff00'); const x = min(380, 20 + (millis() - t0) * 0.2); rect(last, 190, x - last, 20); circle(x, 200, 20); last = x;", { setup: "background('#000080'); t0 = millis();", extra: 'let last = 20, t0;' }),
  '15-motion': S("background(0); fill('#00ff00'); circle(50 + (millis() / 10) % 300, 200, 40);"),
  '16-spin': S("background(0); fill(255); translate(200, 200); rotate(millis() / 1000 * HALF_PI); rect(-80, -80, 160, 160);"),
  '17-pointer': S("background(255); fill('#ff0000'); circle(mouseX, mouseY, 60);"),
  '18-click': S("background(255); fill('#0000ff'); for (const [x, y] of list) rect(x - 20, y - 20, 40, 40);", { extra: 'const list = []; function mousePressed() { list.push([mouseX, mouseY]); }' }),
  '19-key': S('background(on ? 255 : 0);', { extra: "let on = false; function keyPressed() { if (key === ' ') on = !on; }" }),
  '20-hover': S("background(255); fill(mouseX > 100 && mouseX < 300 && mouseY > 100 && mouseY < 300 ? '#00c000' : '#808080'); rect(100, 100, 200, 200);"),
  '21-lit-sphere': D3('background(0); ambientLight(30); directionalLight(255, 255, 255, 1, 0, 0); fill(210); sphere(115, 48, 32);'),
  '22-textured-cube': D3('background(0); texture(im); box(180);', IMG),
  '23-perspective': D3("background(0); push(); translate(-90, 0, 0); fill('#ff0000'); box(80); pop(); translate(130, 0, -400); fill('#0000ff'); box(80);"),
  '24-depth': D3("background(0); fill('#00ff00'); sphere(95, 48, 32); fill('#ff0000'); box(340, 30, 30);"),
  // p5.js has no shadows: the cube is drawn again, flattened onto the floor along the direction of the sun.
  '25-shadow': D3("background('#80b0ff'); camera(0, -330, 420, 0, 0, 0, 0, 1, 0); push(); rotateX(HALF_PI); fill(225); plane(420, 420); pop(); push(); applyMatrix(1, 0, 0, 0, -0.3, 0, 0.2, 0, 0, 0, 1, 0, 0, -1, 0, 1); translate(0, -80, 0); fill(90); box(80); pop(); ambientLight(90); directionalLight(200, 200, 200, 0.3, 1, -0.2); translate(0, -80, 0); fill('#ff0000'); box(80);"),
  '26-orbit': D3("background(0); orbitControl(); const f = (c, x, y) => { push(); rotateY(y); rotateX(x); translate(0, 0, 75); fill(c); plane(150, 150); pop(); }; f('#ff0000', 0, 0); f('#00ff00', 0, HALF_PI); f('#0000ff', 0, PI); f('#ffff00', 0, -HALF_PI); f('#00ffff', HALF_PI, 0); f('#ffffff', -HALF_PI, 0);"),
  '27-glass': D3("background(255); ortho(-200, 200, -200, 200, -1000, 2000); fill('#ff0000'); sphere(100, 48, 32); translate(-100, 0, 150); fill(0, 0, 255, 127.5); plane(200, 400);"),
  '28-metal': D3('background(0); imageLight(env); specularMaterial(255); shininess(200); metalness(100); sphere(115, 48, 32);', { extra: "let env; function preload() { env = loadImage('assets/env.png'); }" }),
  '29-model': D3("background(255); scale(1, -1, 1); fill('#ff00ff'); model(m);", { extra: "let m; function preload() { m = loadModel('assets/pyramid.obj', true); }" }),
  '30-shader': D3("shader(sh); rect(-200, -200, 400, 400);", { setup: "sh = createShader('attribute vec3 aPosition; void main() { gl_Position = vec4(aPosition.xy * 2.0 - 1.0, 0.0, 1.0); }', 'precision highp float; void main() { vec2 p = vec2(gl_FragCoord.x, 400.0 - gl_FragCoord.y); gl_FragColor = vec4(p / 400.0, 0.5 + 0.5 * sin(p.x * 0.05), 1.0); }');", extra: 'let sh;' })
};

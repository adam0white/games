import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const moduleURL = new URL('../experiments/kit/fireflies.js', import.meta.url);

test('Firefly Jar opens on demand in both languages and closes without keeping a jar', async () => {
  const { fireflies } = await import(moduleURL);
  const element = tag => ({
    tag, children: [], events: {}, attributes: {}, style: { setProperty() {} },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren() { this.children = []; },
    setAttribute(key, value) { this.attributes[key] = value; },
    attachShadow() { return this.shadow = element('shadow'); },
    addEventListener(type, fn) { this.events[type] = fn; },
    showModal() { this.open = true; },
    close() { this.open = false; this.events.close(); },
    remove() { this.removed = true; },
  });
  const body = element('body'), opener = { focus() { this.focused = true; }, isConnected: true };
  const doc = { body, activeElement: opener, createElement: element };
  for (const [lang, title, release, reveal, again, close] of [
    ['en', 'Firefly Jar', 'Let one go', 'A teapot in the sky', 'Another jar', 'Close'],
    ['tr', 'Ateş Böceği Kavanozu', 'Birini sal', 'Gökyüzünde bir çaydanlık', 'Yeni kavanoz', 'Kapat'],
  ]) {
    fireflies(lang, doc);
    const host = body.children.at(-1), dialog = host.shadow.children.at(-1);
    const [heading, scene, caption, actions] = dialog.children;
    const [light, done] = actions.children;
    assert.equal(dialog.open, true);
    assert.equal(dialog.attributes['aria-label'], title);
    assert.equal(heading.textContent, title);
    assert.equal(light.textContent, release);
    assert.equal(done.textContent, close);
    assert.equal(scene.children.length, 0);
    for (let i = 0; i < 10; i++) light.events.click();
    assert.equal(scene.children.length, 10);
    assert.equal(caption.textContent, reveal);
    assert.equal(light.textContent, again);
    light.events.click();
    assert.equal(scene.children.length, 0);
    assert.equal(caption.textContent, '');
    done.events.click();
    assert.equal(dialog.open, false);
    assert.equal(host.removed, true);
    assert.equal(opener.focused, true);
  }
});

test('Firefly Jar fits its byte budget and only animates when motion is allowed', () => {
  const source = readFileSync(moduleURL);
  assert.ok(source.byteLength < 6000);
  assert.match(source.toString(), /@media \(prefers-reduced-motion: no-preference\)\s*\{[^}]+animation:/);
  assert.match(source.toString(), /min-height:\s*44px/);
});

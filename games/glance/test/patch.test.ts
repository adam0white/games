// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { patch, words } from '../src/ui/patch.ts';

let el: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<div id="el"></div>';
  el = document.getElementById('el') as HTMLElement;
});

it('keeps a button, its focus and its listener while its words and style change', () => {
  el.innerHTML = '<button data-g="level" style="--fade:1.00"><b>4.10</b><span>read 22:00</span></button>';
  const button = el.querySelector('button') as HTMLButtonElement;
  const pressed = vi.fn();
  button.addEventListener('click', pressed);
  button.focus();
  patch(el, '<button data-g="level" style="--fade:0.98"><b>4.30</b><span>read 22:20</span></button>');
  expect(el.querySelector('button')).toBe(button);
  expect(document.activeElement).toBe(button);
  expect(button.textContent).toBe('4.30read 22:20');
  expect(button.getAttribute('style')).toBe('--fade:0.98');
  button.click();
  expect(pressed).toHaveBeenCalledTimes(1);
});

it('keeps each button when others are added before it, removed, or put after it', () => {
  el.innerHTML = '<button data-k="dai">Dai</button><button data-inn="1">Inn</button>';
  const [dai, inn] = [...el.querySelectorAll('button')];
  patch(
    el,
    '<p>New</p><button data-k="dai">Dai: at the gauge</button><button data-k="callum">Callum</button><button data-inn="1">Inn</button>',
  );
  expect(el.querySelector('[data-k=dai]')).toBe(dai);
  expect(el.querySelector('[data-inn]')).toBe(inn);
  expect(el.textContent).toBe('NewDai: at the gaugeCallumInn');
  patch(el, '<button data-inn="1">Inn</button>');
  expect([...el.children]).toEqual([inn]);
});

it('gives the same markup as writing it afresh', () => {
  const states = [
    '<p class="a">One</p>text<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>',
    '<p>Two</p><p class="b" hidden>Three</p><svg viewBox="0 0 2 2"><path d="M1 1"/><path d="M2 2"/></svg>',
    'text<button disabled data-job="gate" data-t="2">2 turns</button>',
    '<button data-job="gate" data-t="3">3 turns</button>',
    '',
  ];
  for (const html of [...states, ...states.toReversed()]) {
    patch(el, html);
    const fresh = document.createElement('div');
    fresh.innerHTML = html;
    expect(el.innerHTML).toBe(fresh.innerHTML);
  }
});

it('leaves the player’s own choices and the tutorial mark alone', () => {
  el.innerHTML = '<button data-g="gate">Gate</button><details><summary>More</summary>a</details>';
  const details = el.querySelector('details') as HTMLDetailsElement;
  details.open = true;
  const gate = el.querySelector('button') as HTMLButtonElement;
  gate.classList.add('tutorial-target');
  gate.setAttribute('aria-describedby', 'tutorial-cue');
  patch(el, '<button data-g="gate">Gate 2</button><details><summary>More</summary>b</details>');
  expect(details.open).toBe(true);
  expect(gate.classList.contains('tutorial-target')).toBe(true);
  expect(gate.getAttribute('aria-describedby')).toBe('tutorial-cue');
});

it('does not touch text that has not changed', () => {
  el.textContent = 'same';
  const node = el.firstChild;
  words(el, 'same');
  expect(el.firstChild).toBe(node);
});

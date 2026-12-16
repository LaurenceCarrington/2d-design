// Presents illustrated tool instructions in the same two-pane layout as Settings.
import question from '@phosphor-icons/core/regular/question.svg?raw';
import cross from '@phosphor-icons/core/regular/x.svg?raw';
import type { KeyboardControls } from '../app/keyboard-controls';
import { createIcon } from './icons/icon';
import { addSamples, sampleNames, stepExample } from './help-examples';
import { helpTopics, type HelpTopic } from './help-topics';

/** Present platform differences as labelled columns, keeping shared shortcuts aligned. */
function shortcutTable(
  rows: NonNullable<HelpTopic['shortcuts']>,
): HTMLTableElement {
  const table = document.createElement('table');
  table.setAttribute('aria-label', 'Keyboard shortcuts by platform');
  const header = table.createTHead().insertRow();
  for (const label of ['Action', 'Windows', 'Mac']) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    header.append(cell);
  }
  const body = table.createTBody();
  for (const [action, windows, mac] of rows) {
    const row = body.insertRow();
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = action;
    row.append(name);
    row.insertCell().textContent = windows;
    if (mac) row.insertCell().textContent = mac;
    else row.cells[1].colSpan = 2;
  }
  return table;
}

/** Replace the reading pane, leaving navigation and its scroll position intact. */
function renderTopic(content: HTMLElement, topic: HelpTopic, match = -1): void {
  const header = document.createElement('header');
  header.className = 'settings-section-header';
  const title = document.createElement('h2');
  title.textContent = topic.title;
  header.append(title);

  const figure = document.createElement('figure');
  // Only bundled SVG geometry from help-topics is inserted as markup.
  figure.innerHTML = `<svg viewBox="0 0 360 108" aria-hidden="true">${topic.diagram}</svg>`;
  const caption = document.createElement('figcaption');
  caption.textContent = topic.caption;
  figure.append(caption);
  content.setAttribute('aria-label', topic.title);
  content.replaceChildren(header, figure);
  if (topic.shortcuts) content.append(shortcutTable(topic.shortcuts));
  let target: HTMLElement | undefined;
  for (const [index, [subject, instructions, path]] of topic.steps.entries()) {
    const block = document.createElement('div');
    block.className = 'help-step';
    if (index === match) target = block;
    const example = stepExample(subject, path);
    if (example) block.append(example);
    const heading = document.createElement('h3');
    if (typeof subject === 'string') heading.textContent = subject;
    else heading.append(createIcon(subject.icon, { size: 18 }), subject.label);
    const paragraph = document.createElement('p');
    paragraph.textContent = instructions;
    block.append(heading, paragraph);
    if (typeof subject !== 'string') addSamples(block, subject.id);
    content.append(block);
  }
  if (topic.tip) {
    const tip = document.createElement('p');
    tip.className = 'help-tip';
    const label = document.createElement('strong');
    label.textContent = 'Tip';
    tip.append(label, ' ', topic.tip);
    content.append(tip);
  }
  content.scrollTop = target ? target.offsetTop - 16 : 0;
}

/** Create the topic controls once, when Help is first opened in this editor. */
function populateHelp(dialog: HTMLDialogElement): void {
  const navigation = document.createElement('nav');
  navigation.className = 'settings-navigation';
  navigation.setAttribute('aria-label', 'Help topics');
  const title = document.createElement('h1');
  title.className = 'settings-title';
  title.append(createIcon(question, { size: 20 }), 'Help');
  const items = document.createElement('div');
  items.className = 'settings-navigation-items';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Search Help';
  search.setAttribute('aria-label', 'Search Help');
  const status = document.createElement('div');
  status.className = 'help-status';
  status.setAttribute('role', 'status');
  navigation.append(title, search, status, items);
  const content = document.createElement('section');
  content.className = 'settings-content settings-section';
  content.tabIndex = 0;
  // Index only guide text. No project or search data leaves the editor.
  let current: HTMLButtonElement | undefined;
  const entries = helpTopics.map((topic) => {
    const headings = topic.steps.map(([subject]) => {
      const name =
        typeof subject === 'string'
          ? subject
          : [subject.label, ...sampleNames(subject.id)].join(' ');
      return name.toLowerCase();
    });
    const steps = topic.steps.map(
      ([, body], i) => headings[i] + ' ' + body.toLowerCase(),
    );
    const name = topic.title.toLowerCase();
    const text = [
      name,
      topic.caption,
      ...steps,
      topic.tip,
      ...(topic.shortcuts ?? []).flat(),
    ]
      .join(' ')
      .toLowerCase();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'settings-navigation-item';
    button.append(createIcon(topic.icon, { size: 18 }), topic.title);
    button.addEventListener('click', () => {
      current?.removeAttribute('aria-current');
      current = button;
      button.setAttribute('aria-current', 'page');
      const words = search.value
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((word) => !name.includes(word));
      const heading = words.length
        ? headings.findIndex((value) =>
            words.every((word) => value.includes(word)),
          )
        : -1;
      const match = words.length
        ? steps.findIndex((step) => words.every((word) => step.includes(word)))
        : -1;
      renderTopic(content, topic, heading >= 0 ? heading : match);
      content.focus({ preventScroll: true });
    });
    return { button, name, text, headings };
  });
  /** Keep direct title matches first and let Enter open the first result. */
  function filterTopics(): void {
    const words = search.value.trim().toLowerCase().split(/\s+/);
    const results = entries.filter((entry) =>
      words.every((word) => entry.text.includes(word)),
    );
    const matches = (text: string) =>
      words.every((word) => text.includes(word));
    const rank = (entry: (typeof entries)[number]) =>
      matches(entry.name) ? 2 : Number(entry.headings.some(matches));
    results.sort((a, b) => rank(b) - rank(a));
    items.replaceChildren(...results.map((entry) => entry.button));
    items.scrollTop = 0;
    status.textContent =
      results.length === 0
        ? 'No matches. Try a tool name.'
        : search.value.trim()
          ? results.length + (results.length === 1 ? ' topic' : ' topics')
          : '';
  }
  search.addEventListener('input', filterTopics);
  search.addEventListener('keydown', (event) => {
    const first = items.querySelector('button');
    if (event.key === 'Enter' && !event.isComposing) first?.click();
    if (event.key === 'ArrowDown' && first) {
      event.preventDefault();
      first.focus();
    }
  });
  filterTopics();
  current = entries[0].button;
  current.setAttribute('aria-current', 'page');
  renderTopic(content, helpTopics[0]);
  dialog.prepend(navigation, content);
}

/** Keep the drawing inert while reading and return focus to Help on dismissal. */
export function createHelpDialog(
  trigger: HTMLButtonElement,
  closeMenus: () => void,
  keyboard: KeyboardControls,
  signal: AbortSignal,
): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = 'settings-dialog help-dialog';
  dialog.id = 'help-dialog';
  dialog.setAttribute('aria-label', 'Help');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'large-dialog-close';
  close.setAttribute('aria-label', 'Close help');
  close.append(createIcon(cross, { size: 16 }));
  dialog.append(close);
  let unregister: (() => void) | undefined;

  /** Release the editor keyboard overlay before another menu can open. */
  function dismiss(): void {
    unregister?.();
    unregister = undefined;
    if (dialog.open) dialog.close();
    trigger.focus();
  }

  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', dialog.id);
  trigger.addEventListener(
    'click',
    () => {
      if (dialog.open) return;
      closeMenus();
      if (!dialog.querySelector('nav')) populateHelp(dialog);
      dialog.showModal();
      unregister = keyboard.pushEscapeOverlay({ dismiss });
      dialog.querySelector('input')?.focus();
    },
    { signal },
  );
  close.addEventListener('click', dismiss);
  dialog.addEventListener('close', () => {
    if (!dialog.open && unregister) dismiss();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (
      event.clientX < left ||
      event.clientX > right ||
      event.clientY < top ||
      event.clientY > bottom
    )
      dismiss();
  });
  return dialog;
}

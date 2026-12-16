// Presents illustrated tool instructions in the same two-pane layout as Settings.
import question from '@phosphor-icons/core/regular/question.svg?raw';
import cross from '@phosphor-icons/core/regular/x.svg?raw';
import type { KeyboardControls } from '../app/keyboard-controls';
import { createIcon } from './icons/icon';
import { helpTopics, type HelpTopic } from './help-topics';

/** Replace the reading pane, leaving navigation and its scroll position intact. */
function renderTopic(content: HTMLElement, topic: HelpTopic): void {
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
  for (const [subject, instructions] of topic.steps) {
    const heading = document.createElement('h3');
    if (typeof subject === 'string') heading.textContent = subject;
    else heading.append(createIcon(subject.icon, { size: 18 }), subject.label);
    const paragraph = document.createElement('p');
    paragraph.textContent = instructions;
    content.append(heading, paragraph);
  }
  content.scrollTop = 0;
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
  navigation.append(title, items);
  const content = document.createElement('section');
  content.className = 'settings-content settings-section';
  content.tabIndex = 0;
  for (const topic of helpTopics) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'settings-navigation-item';
    button.append(createIcon(topic.icon, { size: 18 }), topic.title);
    button.addEventListener('click', () => {
      items.querySelector('[aria-current]')?.removeAttribute('aria-current');
      button.setAttribute('aria-current', 'page');
      renderTopic(content, topic);
      content.focus({ preventScroll: true });
    });
    items.append(button);
  }
  items.firstElementChild?.setAttribute('aria-current', 'page');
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
      close.focus();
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

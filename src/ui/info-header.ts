// Creates a shared dialog heading with an accessible information tooltip.
import infoIcon from '@phosphor-icons/core/regular/info.svg?raw';
import { createIcon } from './icons/icon';

/** Builds a heading and a decorative icon whose tooltip is available on hover and focus. */
export function createInfoHeader(
  titleText: string,
  titleId: string,
  infoLabel: string,
  tooltipId: string,
  description: string,
): HTMLElement {
  const header = document.createElement('header');
  header.className = 'export-header';
  const title = document.createElement('h2');
  title.id = titleId;
  title.textContent = titleText;
  const info = document.createElement('div');
  info.className = 'export-info';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'export-info-button';
  button.setAttribute('aria-label', infoLabel);
  button.setAttribute('aria-describedby', tooltipId);
  button.append(createIcon(infoIcon, { size: 16 }));
  const tooltip = document.createElement('span');
  tooltip.id = tooltipId;
  tooltip.className = 'export-info-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.textContent = description;
  info.append(button, tooltip);
  header.append(title, info);
  return header;
}

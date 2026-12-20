// Provides the local recovery preference in the existing Settings window.
import pencilIcon from '@phosphor-icons/core/regular/pencil.svg?raw';
import closeIcon from '@phosphor-icons/core/regular/x.svg?raw';
import databaseIcon from '@phosphor-icons/core/regular/database.svg?raw';
import type { ProjectRecovery } from '../app/project-recovery';
import type { KeyboardControls } from '../app/keyboard-controls';
import { createIcon } from './icons/icon';
import { createEditorDropdown } from './editor-dropdown';

/** Creates synchronized navigation and a storage preference without deleting saved copies. */
export function createRecoverySettings(
  recovery: ProjectRecovery,
  keyboard: KeyboardControls,
  dialog: HTMLElement,
  signal: AbortSignal,
): { button: HTMLButtonElement; content: HTMLElement; restore(): void } {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'settings-navigation-item';
  button.append(createIcon(databaseIcon, { size: 18 }), 'Recovery');
  const content = document.createElement('section');
  content.className = 'grid-settings';
  content.setAttribute('aria-label', 'Recovery settings');
  const header = document.createElement('header');
  header.className = 'settings-section-header';
  const title = document.createElement('h2');
  title.textContent = 'Recovery';
  const description = document.createElement('p');
  description.textContent =
    'Keep a recovery copy of completed edits in this browser.';
  header.append(title, description);
  const fields = document.createElement('div');
  fields.className = 'grid-setting-fields';
  const row = document.createElement('div');
  row.className = 'grid-setting-field';
  const copy = document.createElement('div');
  copy.className = 'settings-row-copy';
  const label = document.createElement('label');
  label.textContent = 'Local recovery';
  label.htmlFor = 'local-recovery-toggle';
  const detail = document.createElement('p');
  detail.textContent =
    'Browser data can be cleared. Keep saving project files too.';
  copy.append(label, detail);
  const toggle = document.createElement('input');
  toggle.id = 'local-recovery-toggle';
  toggle.type = 'checkbox';
  toggle.className = 'grid-snap-toggle';
  const error = document.createElement('p');
  error.className = 'recovery-settings-error';
  error.setAttribute('role', 'status');
  error.hidden = true;
  const intervalRow = document.createElement('div');
  intervalRow.className = 'grid-setting-field';
  const intervalCopy = document.createElement('div');
  intervalCopy.className = 'settings-row-copy';
  const intervalLabel = document.createElement('label');
  intervalLabel.textContent = 'Save frequency';
  intervalLabel.htmlFor = 'recovery-interval';
  const intervalDetail = document.createElement('p');
  intervalDetail.textContent = 'Save completed edits at this interval.';
  intervalCopy.append(intervalLabel, intervalDetail);
  const interval = createEditorDropdown<string>({
    id: 'recovery-interval',
    label: 'Save frequency',
    dialog,
    keyboard,
    signal,
    values: [
      { value: '0', label: 'Immediately' },
      { value: '10000', label: 'Every 10 seconds' },
      { value: '30000', label: 'Every 30 seconds' },
      { value: '60000', label: 'Every minute' },
      { value: '300000', label: 'Every 5 minutes' },
    ],
    onChange: (value) => {
      try {
        recovery.setInterval(Number(value));
        error.hidden = true;
      } catch {
        error.textContent = 'Could not save the recovery frequency.';
        error.hidden = false;
        interval.setValue(String(recovery.getInterval()));
      }
    },
    onTabOut: (backward) =>
      (backward ? toggle : usage).focus({ preventScroll: true }),
  });
  intervalRow.append(intervalCopy, interval.element);
  const usageRow = document.createElement('div');
  usageRow.className = 'grid-setting-field recovery-usage';
  const usageTop = document.createElement('div');
  usageTop.className = 'recovery-usage-top';
  const usageLabel = document.createElement('span');
  usageLabel.textContent = 'Browser storage';
  const usageValue = document.createElement('span');
  usageValue.textContent = 'Checking…';
  usageTop.append(usageLabel, usageValue);
  const usage = document.createElement('div');
  usage.className = 'recovery-usage-track';
  usage.tabIndex = 0;
  usage.setAttribute('role', 'progressbar');
  usage.setAttribute('aria-label', 'Browser storage used');
  usage.hidden = true;
  const usageFill = document.createElement('div');
  usageFill.className = 'recovery-usage-fill';
  usage.append(usageFill);
  const usageDetail = document.createElement('p');
  usageDetail.textContent =
    'Estimate for this site, including cached editor files.';
  usageRow.append(usageTop, usage, usageDetail);
  const history = document.createElement('section');
  history.className = 'recovery-history';
  history.setAttribute('aria-label', 'Version history');
  const historyTitle = document.createElement('h3');
  historyTitle.textContent = 'Version history';
  const historyDetail = document.createElement('p');
  historyDetail.textContent =
    'Open an earlier saved version as a separate project. Up to 10 previous versions are kept per workspace.';
  const historyList = document.createElement('div');
  historyList.className = 'recovery-history-list';
  const historyStatus = document.createElement('p');
  historyStatus.className = 'recovery-history-status';
  historyStatus.setAttribute('role', 'status');
  historyStatus.textContent = 'Loading versions…';
  history.append(historyTitle, historyDetail, historyStatus, historyList);
  let refreshRequest = 0;
  /** Formats the browser's byte estimate without inventing a storage limit. */
  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let value = bytes / 1024,
      index = 0;
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index++;
    }
    return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[index]}`;
  }
  /** Reads current browser estimates and cached versions when the section is shown. */
  async function refresh(): Promise<void> {
    const request = ++refreshRequest;
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (request !== refreshRequest || signal.aborted) return;
      const used = estimate?.usage,
        quota = estimate?.quota;
      if (
        typeof used === 'number' &&
        Number.isFinite(used) &&
        typeof quota === 'number' &&
        Number.isFinite(quota) &&
        quota > 0
      ) {
        const fraction = Math.min(1, Math.max(0, used / quota));
        usageValue.textContent = `${formatBytes(used)} of ${formatBytes(quota)}`;
        usageFill.style.width = `${fraction * 100}%`;
        usage.setAttribute('aria-valuemin', '0');
        usage.setAttribute('aria-valuemax', String(quota));
        usage.setAttribute('aria-valuenow', String(Math.min(used, quota)));
        usage.setAttribute(
          'aria-valuetext',
          `${formatBytes(used)} of ${formatBytes(quota)}`,
        );
        usage.hidden = false;
      } else {
        usageValue.textContent = 'Estimate unavailable';
        usage.hidden = true;
      }
    } catch {
      usageValue.textContent = 'Estimate unavailable';
      usage.hidden = true;
    }
    try {
      const versions = await recovery.listVersions();
      if (request !== refreshRequest || signal.aborted) return;
      historyStatus.textContent = versions.length
        ? ''
        : 'No saved versions yet.';
      historyList.replaceChildren(
        ...versions.map((version) => {
          const item = document.createElement('div');
          item.className = 'recovery-history-item';
          const info = document.createElement('div');
          info.className = 'recovery-history-info';
          const name = document.createElement('span');
          name.textContent = version.name;
          const date = document.createElement('time');
          date.dateTime = new Date(version.updatedAt).toISOString();
          date.textContent = new Intl.DateTimeFormat(undefined, {
            dateStyle: 'medium',
            timeStyle: 'medium',
          }).format(version.updatedAt);
          const count = document.createElement('span');
          count.className = 'recovery-history-count';
          count.textContent = `${version.objectCount} ${version.objectCount === 1 ? 'object' : 'objects'}`;
          info.append(name, date, count);
          const open = document.createElement('button');
          open.type = 'button';
          open.textContent = 'Open copy';
          open.setAttribute(
            'aria-label',
            `Open ${version.name}, saved ${date.textContent}, ${count.textContent}`,
          );
          open.addEventListener(
            'click',
            () => {
              open.disabled = true;
              void recovery
                .openVersion(version.key, version.index)
                .catch((cause: unknown) => {
                  historyStatus.textContent =
                    cause instanceof Error
                      ? cause.message
                      : 'Could not open this version.';
                })
                .finally(() => {
                  open.disabled = false;
                });
            },
            { signal },
          );
          item.append(info, open);
          return item;
        }),
      );
    } catch {
      if (request === refreshRequest && !signal.aborted)
        historyStatus.textContent = 'Could not read saved versions.';
    }
  }
  content.addEventListener(
    'focus',
    () => {
      void refresh();
    },
    { signal },
  );
  const projects = document.createElement('div');
  projects.className = 'recovery-projects';
  const projectsHeading = document.createElement('h3');
  projectsHeading.textContent = 'Open projects';
  const projectList = document.createElement('div');
  projectList.className = 'recovery-project-list';
  projects.append(projectsHeading, projectList);
  let renderedProjects = '';
  /** Reflects preference changes made in any open editor. */
  function update(): void {
    toggle.checked = recovery.isEnabled();
    interval.setValue(String(recovery.getInterval()));
    if (content.isConnected && !content.hidden && dialog.hasAttribute('open'))
      void refresh();
    const entries = recovery.getProjects();
    // Saving a new history checkpoint must not replace a focused project row.
    const signature = JSON.stringify(entries);
    if (signature === renderedProjects) return;
    renderedProjects = signature;
    projectList.replaceChildren(
      ...entries.map((entry, index) => {
        const project = document.createElement('button');
        project.type = 'button';
        project.className = 'settings-navigation-item';
        project.textContent = entry.name;
        if (entry.active) project.setAttribute('aria-current', 'true');
        project.addEventListener(
          'click',
          () => recovery.activateProject(index),
          { signal },
        );
        const row = document.createElement('div');
        row.className = 'recovery-project-row';
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'settings-navigation-item';
        close.setAttribute('aria-label', `Close ${entry.name}`);
        close.append(createIcon(closeIcon, { size: 16 }));
        close.onclick = () => recovery.closeProject(index, close);
        const rename = document.createElement('button');
        rename.type = 'button';
        rename.className = 'settings-navigation-item';
        rename.setAttribute('aria-label', `Rename ${entry.name}`);
        rename.append(createIcon(pencilIcon, { size: 16 }));
        /** Edit the name in place, preserving keyboard focus after the list refreshes. */
        function editName(): void {
          const input = document.createElement('input');
          input.type = 'text';
          input.setAttribute('aria-label', 'Document name');
          input.value = entry.name;
          project.replaceWith(input);
          /** Resolve this edit once, including blur caused by replacing the field. */
          function finish(commit: boolean, focus: boolean): void {
            if (!input.isConnected) return;
            input.onblur = null;
            input.replaceWith(project);
            if (commit) recovery.renameProject(index, input.value);
            if (focus)
              projectList.children[index]
                ?.querySelector<HTMLButtonElement>('.project-rename')
                ?.focus();
          }
          input.onblur = () => finish(true, false);
          input.onkeydown = (event) => {
            if (event.isComposing || !['Enter', 'Escape'].includes(event.key))
              return;
            event.preventDefault();
            event.stopPropagation();
            finish(event.key === 'Enter', true);
          };
          input.select();
        }
        rename.classList.add('project-rename');
        rename.onclick = editName;
        project.onkeydown = (event) => {
          if (event.key === 'F2') {
            event.preventDefault();
            editName();
          }
        };
        row.append(project, rename, close);
        return row;
      }),
    );
  }
  const unsubscribe = recovery.subscribe(update);
  signal.addEventListener('abort', unsubscribe, { once: true });
  update();
  /** Changes the preference and reports failures within the active section. */
  function setEnabled(enabled: boolean): void {
    toggle.disabled = true;
    error.hidden = true;
    void recovery
      .setEnabled(enabled)
      .catch((cause: unknown) => {
        error.textContent =
          cause instanceof Error
            ? cause.message
            : 'Could not update local recovery.';
        error.hidden = false;
        update();
      })
      .finally(() => {
        toggle.disabled = false;
      });
  }
  toggle.addEventListener('change', () => setEnabled(toggle.checked), {
    signal,
  });
  row.append(copy, toggle);
  fields.append(row, intervalRow, usageRow, error, history, projects);
  content.append(header, fields);
  return {
    button,
    content,
    restore: () => {
      try {
        recovery.setInterval(0);
      } catch {
        error.textContent = 'Could not restore the recovery frequency.';
        error.hidden = false;
      }
      setEnabled(false);
    },
  };
}

import { bindTabs } from './win-tabs.js';
import { focusVisible } from './win-events.js';

let serial = 0;

// Keep the owner inactive until its last modal closes, including nested prompts.
export function createDialogs(owner, focusTarget, signal) {
  const doc = owner.ownerDocument;
  const root = owner.closest('.shell32');
  const host = root === doc.documentElement ? doc.body : root;
  const stack = [];
  function make(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function showModal(dialog) {
    if (signal?.aborted) throw new Error('The window has been destroyed');
    if (stack.includes(dialog)) throw new Error('The dialog is already open');
    const parent = stack.at(-1) || owner;
    const previous = doc.activeElement;
    dialog.showModal();
    parent.setAttribute('data-win-inactive', '');
    stack.push(dialog);
    return new Promise(resolve => {
      dialog.addEventListener('close', () => {
        stack.splice(stack.indexOf(dialog), 1);
        const active = stack.at(-1) || owner;
        if (active === parent || active === owner) {
          active.removeAttribute('data-win-inactive');
          if (!signal?.aborted) focusVisible(previous, focusTarget, active);
        }
        resolve(dialog.returnValue);
      }, { once:true });
    });
  }
  signal?.addEventListener('abort', () => {
    for (const dialog of [...stack].reverse()) dialog.close();
  }, { once:true });

  function open({ title, body, ok = 'OK', cancel = true, apply, submit, setup, icon }) {
    const dialog = make('dialog', 'win-window win-dialog-box');
    const id = 'win-dialog-' + ++serial;
    dialog.setAttribute('aria-labelledby', id);
    const header = make('header', 'win-caption');
    const heading = make('span', 'win-title', title);
    heading.id = id;
    const controls = make('div', 'win-window-controls');
    const close = make('button', 'win-close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.disabled = !ok && !cancel;
    close.onclick = () => dialog.close();
    controls.append(close);
    header.append(heading, controls);
    const form = make('form');
    form.method = 'dialog';
    const fields = make('div', 'win-dialog-body');
    if (icon) {
      const glyph = make('i', 'win-' + icon);
      glyph.setAttribute('aria-hidden', 'true');
      fields.append(glyph);
      fields.classList.add('win-message');
    }
    fields.append(body);
    const feedback = make('div', 'win-feedback');
    feedback.role = 'alert';
    const actions = make('footer', 'win-actions');
    function action(label, type = 'button') {
      const button = make('button', 'win-button');
      button.append(make('span', 'win-label', label));
      button.type = type;
      actions.append(button);
      return button;
    }
    if (ok) {
      const primary = action(ok, 'submit');
      primary.classList.add('win-default');
      primary.autofocus = !fields.querySelector('[autofocus]');
    }
    if (cancel) action('Cancel').onclick = () => dialog.close();
    const applyButton = apply && action('Apply', 'submit');
    if (applyButton) {
      applyButton.disabled = true;
      form.oninput = () => { applyButton.disabled = false; };
    }
    form.append(fields, feedback, actions);
    dialog.append(header, form);
    let busy = false;
    let result = null;
    dialog.oncancel = event => { if (busy || (!ok && !cancel)) event.preventDefault(); };
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy || !ok) return;
      const applying = Boolean(applyButton && event.submitter === applyButton);
      let success = false;
      feedback.textContent = '';
      busy = true;
      fields.inert = true;
      const enabled = [...dialog.querySelectorAll('.win-actions button:enabled, .win-close:enabled')];
      for (const button of enabled) button.disabled = true;
      form.setAttribute('aria-busy', 'true');
      try {
        const value = submit ? await submit(form, applying) : true;
        success = true;
        if (!applying) {
          result = value;
          dialog.close('ok');
        }
      } catch (error) {
        feedback.textContent = error.message || String(error);
      } finally {
        busy = false;
        fields.inert = false;
        form.removeAttribute('aria-busy');
        for (const button of enabled) button.disabled = false;
        if (success && applying) applyButton.disabled = true;
      }
    };
    host.append(dialog);
    try {
      setup?.(form, dialog);
      const done = showModal(dialog).then(() => result).finally(() => dialog.remove());
      return { dialog, done };
    } catch (error) {
      dialog.remove();
      throw error;
    }
  }

  function messageBox(message, { title = 'Information', icon = 'info', cancel = false, ok = 'OK' } = {}) {
    return open({ title, body:make('div', '', message), icon, cancel, ok }).done;
  }
  const confirm = async (text, options) => Boolean(await messageBox(text, {
    title:'Confirm', icon:'question', ...options, cancel:true
  }));
  const error = (text, title = 'Error') => messageBox(text, { title, icon:'error' });

  function prompt(message, { title = 'Input', value = '', required = false, validate } = {}) {
    const label = make('label', 'win-field', message);
    const input = make('input', 'win-edit');
    input.value = value;
    input.required = required;
    input.autofocus = true;
    label.append(input);
    return open({ title, body:label, submit:async () => {
      await validate?.(input.value);
      return input.value;
    }}).done;
  }

  function properties({ title = 'Properties', pages, initial = 0, onApply, onTab }) {
    if (!pages?.length) throw new TypeError('Expected at least one property page');
    let active = Number.isInteger(initial) && initial >= 0 && initial < pages.length ? initial : 0;
    let applied = false;
    const sheet = make('div', 'win-sheet');
    const list = make('div', 'win-tab-list');
    list.role = 'tablist';
    list.setAttribute('aria-label', title);
    sheet.append(list);
    const buttons = pages.map(({ label, content }, index) => {
      const button = make('button', 'win-tab', label);
      button.role = 'tab';
      button.id = 'win-tab-' + ++serial;
      button.type = 'button';
      button.setAttribute('aria-selected', index === active);
      button.autofocus = index === active;
      const panel = make('div', 'win-tab-panel');
      panel.id = button.id + '-panel';
      panel.role = 'tabpanel';
      panel.setAttribute('aria-labelledby', button.id);
      button.setAttribute('aria-controls', panel.id);
      panel.append(content);
      list.append(button);
      sheet.append(panel);
      return button;
    });
    return open({
      title, body:sheet, apply:Boolean(onApply),
      setup(form) {
        bindTabs(list);
        form.addEventListener('input', () => { applied = false; });
        list.addEventListener('win-tab', event => {
          active = event.detail.index;
          onTab?.(active);
        });
        form.addEventListener('invalid', event => {
          const panel = event.target.closest('[role=tabpanel]');
          if (panel?.hidden) buttons.find(tab => tab.getAttribute('aria-controls') === panel.id)?.click();
        }, true);
        form.addEventListener('keydown', event => {
          if (event.ctrlKey && event.key === 'Tab') {
            event.preventDefault();
            const next = buttons[(active + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length];
            next.click();
            next.focus();
          }
        });
      },
      async submit(form) {
        const values = new FormData(form);
        const page = active;
        if (!applied && onApply) {
          await onApply(values, page);
          applied = true;
        }
        return { values, page };
      }
    }).done;
  }

  function progress({ title = 'Progress', message = '', max = 100, cancel = true } = {}) {
    if (!(max > 0 && Number.isFinite(max))) throw new RangeError('Expected a positive maximum');
    const body = make('div');
    const label = make('div', '', message);
    label.role = 'status';
    const meter = make('div', 'win-progress');
    const bar = make('progress');
    bar.setAttribute('aria-label', title);
    bar.max = max;
    bar.value = 0;
    meter.append(bar);
    body.append(label, meter);
    const { dialog, done } = open({ title, body, ok:null, cancel });
    const controller = new AbortController();
    dialog.addEventListener('close', () => {
      if (dialog.returnValue !== 'complete') controller.abort();
    }, { once:true });
    return {
      signal:controller.signal, done,
      update(value, text) {
        bar.value = value;
        meter.style.setProperty('--win-progress', bar.position * 100 + '%');
        if (text !== undefined) label.textContent = text;
      },
      close() { dialog.close('complete'); }
    };
  }

  function filePicker(save, { files, title = save ? 'Save As' : 'Open', name = '', extensions = [] }) {
    const body = make('div', 'win-file-picker');
    const list = make('select', 'win-list');
    list.size = 8;
    list.setAttribute('aria-label', 'Files');
    const matches = file => !extensions.length || extensions.some(ext => file.toLowerCase().endsWith(ext.toLowerCase()));
    for (const file of files.filter(matches)) list.append(make('option', '', file));
    const label = make('label', 'win-field', 'File name');
    const input = make('input', 'win-edit');
    input.value = name;
    input.autofocus = save;
    input.required = true;
    list.autofocus = !save;
    list.onchange = () => { input.value = list.value; };
    if (name) list.value = name;
    else if (!save && list.length) { list.selectedIndex = 0; list.onchange(); }
    label.append(input);
    body.append(list, label);
    if (extensions.length) body.append(make('div', '', 'Files of type  ' + extensions.join(', ')));
    return open({
      title, body, ok:save ? 'Save' : 'Open',
      setup(form) {
        list.ondblclick = () => { if (list.value) form.requestSubmit(); };
        list.onkeydown = event => {
          if (event.key === 'Enter') { event.preventDefault(); form.requestSubmit(); }
        };
      },
      async submit() {
        let file = input.value.trim();
        if (!file || /[\\/:*?"<>|\x00-\x1f]/.test(file) || file === '.' || file.endsWith('.')) {
          throw Error('Enter a file name without a path.');
        }
        if (!file.includes('.') && extensions.length) file += extensions[0];
        if (!matches(file)) throw Error('Choose a file ending in ' + extensions.join(' or ') + '.');
        const existing = files.find(item => item.toLowerCase() === file.toLowerCase());
        if (!save && !existing) throw Error('File not found.');
        if (save && existing && !await confirm('Replace ' + existing + '?', { title, ok:'Replace' })) {
          throw Error('Choose another name to keep both files.');
        }
        return existing || file;
      }
    }).done;
  }

  return {
    showModal, messageBox, confirm, error, prompt, properties, progress,
    form:options => open(options).done,
    openFile:options => filePicker(false, options),
    saveFile:options => filePicker(true, options)
  };
}

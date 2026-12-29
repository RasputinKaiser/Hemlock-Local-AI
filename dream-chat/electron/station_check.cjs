'use strict';
// Fixed cold-start journey. Used only by --workspace-check with a disposable profile.
// The renderer gets no paths, model access, evaluation bypass or special IPC commands.
async function checkView() {
  const find = (selector) => document.querySelector(selector);
  async function until(selector) {
    const deadline = performance.now() + 3500;
    do {
      const node = find(selector);
      if (node && node.getClientRects().length) return node;
      if (find('.window-boundary-card')) throw Error('An app failed to render');
      await new Promise(resolve => setTimeout(resolve, 25));
    } while (performance.now() < deadline);
    throw Error('Did not open ' + selector);
  }
  await until('.station');
  const response = await window.hemlockOS.request('window', { app:'weights', action:'open' });
  if (!response?.ok) throw Error('Could not open Model Lab');
  (await until('.model-lab .lw-open')).click();
  await until('.lw-paper');
  if (document.querySelectorAll('.lw-paper').length < 2) throw Error('Missing comparison draft');
  (await until('.lw-back')).click();
  (await until('.model-lab .wi-entry')).click();
  const setText = async (selector, value) => {
    const box = await until(selector);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, value);
    box.dispatchEvent(new Event('input', {bubbles:true}));
  };
  const trial = 'A rope, ' + Array(6).fill('a brass key').join(', ') + ', a note.';
  await setText('[aria-label="Writing request"]', 'Write one line.');
  await setText('[aria-label="Draft text"]', trial);
  (await until('.wi-scan:enabled')).click();
  const phrase = await until('.wi-phrase');
  if (!phrase.textContent.includes('× 6')) throw Error('Phrase count changed');
  phrase.click();
  const first = await until('.wi-tape .wi-first');
  if (first.textContent !== 'a brass key, ' || find('.wi-copies').textContent !== Array(5).fill('a brass key').join(', ') ||
      first.parentElement.textContent !== trial) throw Error('Phrase selection changed the draft');
  if (find('.wi-cards > div:last-child b').textContent !== '6 copies') throw Error('Phrase counter missing');
  (await until('.wi-notes .as-link')).click();
  await until('.wi-phrase[aria-pressed="false"]');
  if (find('.wi-tape mark')) throw Error('Highlight not reset');
  (await until('.wi-clear')).click();
  await until('.wi-new');
  if (find('.wi-phrase') || find('[aria-label="Draft text"]').value) throw Error('Draft not cleared');
  (await until('.wi-page .as-link')).click();
  (await until('.model-lab .open-experiment')).click();
  await until('.br-form .br-prompt');
  const blocked = await window.hemlockOS.request('tool',{command:'shell.exec',input:{}});
  if (blocked?.ok !== false) throw Error('Unexpected action grant');
  return {
    title:document.title, desktop:!!find('.station'), fail:!!find('.window-boundary-card,.toast'),
    api:typeof window.hemlockOS?.request, checks:['desktop','recorded drafts','phrase count and private clear','blind request','unregistered action denied']
  };
}
module.exports = async function check(lab) {
  const status = await lab.win.webContents.executeJavaScript('(' + checkView.toString() + ')()');
  if (lab.state.backend || lab.state.pool.snapshot().length || lab.state.running) throw Error('Expected an idle desktop');
  return status;
};

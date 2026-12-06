'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const inv = (c, ...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('cfsDesk', {
  standalone: true,
  fs: {
    readdir: p => inv('fs:readdir', p), stat: p => inv('fs:stat', p), readFile: p => inv('fs:readFile', p),
    exists: p => inv('fs:exists', p), mkdir: p => inv('fs:mkdir', p), writeFile: (p, d) => inv('fs:writeFile', p, d)
  },
  permissions: {
    state: async () => 'granted',
    request: async () => ({ 'full-access': 'granted', notifications: 'granted', shortcuts: 'unavailable', overlay: 'unavailable', 'menu-bar': 'unavailable' }),
    manage: async () => {}
  },
  shell: { showItemInFolder: p => inv('shell:show', p) },
  notification: { show: o => inv('notify', o && o.body) },
  window: { print: () => inv('print') },
  app: { dock: { setIcon: async () => ({ written: false }), setBadge: t => inv('badge', t) } },
  pickDir: () => inv('dialog:dir')
});

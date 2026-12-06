'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog, Notification, Menu } = require('electron');
const path = require('path');
const fsp = require('fs/promises');
const os = require('os');

const exp = p => {
  p = String(p || '');
  if (p === '~' || p.startsWith('~/') || p.startsWith('~\\')) p = path.join(os.homedir(), p.slice(2));
  else if (!path.isAbsolute(p)) p = path.join(os.homedir(), p);
  return path.normalize(p);
};

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 720, minHeight: 560,
    title: 'Contrôle facturation santé',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#ffffff',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  // liens externes : navigateur par défaut ; aucune navigation hors du logiciel
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
}

Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'Fichier', submenu: [{ label: 'Recharger', accelerator: 'F5', click: () => win && win.reload() }, { type: 'separator' }, { label: 'Quitter', role: 'quit' }] },
  { label: 'Édition', submenu: [{ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, { type: 'separator' }, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }] },
  { label: 'Affichage', submenu: [{ role: 'zoomIn', label: 'Zoom avant' }, { role: 'zoomOut', label: 'Zoom arrière' }, { role: 'resetZoom', label: 'Taille réelle' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Plein écran' }] }
]));

ipcMain.handle('fs:readdir', async (_e, p) => (await fsp.readdir(exp(p), { withFileTypes: true })).map(d => ({ name: d.name, isFile: d.isFile(), isDirectory: d.isDirectory(), isSymbolicLink: d.isSymbolicLink() })));
ipcMain.handle('fs:stat', async (_e, p) => { const s = await fsp.stat(exp(p)); return { size: s.size, mtimeMs: s.mtimeMs, isFile: s.isFile(), isDirectory: s.isDirectory() }; });
ipcMain.handle('fs:readFile', async (_e, p) => new Uint8Array(await fsp.readFile(exp(p))));
ipcMain.handle('fs:exists', async (_e, p) => fsp.access(exp(p)).then(() => true, () => false));
ipcMain.handle('fs:mkdir', async (_e, p) => { await fsp.mkdir(exp(p), { recursive: true }); });
ipcMain.handle('fs:writeFile', async (_e, p, data) => { await fsp.writeFile(exp(p), data, 'utf8'); });
ipcMain.handle('shell:show', async (_e, p) => { shell.showItemInFolder(exp(p)); });
ipcMain.handle('notify', async (_e, body) => { if (Notification.isSupported()) new Notification({ title: 'Contrôle facturation santé', body: String(body).slice(0, 300) }).show(); });
ipcMain.handle('print', async () => new Promise(res => win.webContents.print({}, ok => res(ok))));
ipcMain.handle('badge', async (_e, t) => { if (win) win.setTitle('Contrôle facturation santé' + (t ? ' — ' + t + ' bloquant(s)' : '')); return true; });
ipcMain.handle('dialog:dir', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.setAppUserModelId('fr.centre-sante.controle-facturation');
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}

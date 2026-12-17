// Ponte segura entre as páginas e o processo principal (contextIsolation ligado).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bridge', {
  load: () => ipcRenderer.invoke('save:load'),
  save: (data) => ipcRenderer.send('save:write', data),
  setClickThrough: (ignore) => ipcRenderer.send('strip:clickthrough', ignore),
  openPanel: (section) => ipcRenderer.send('panel:open', section || null),
  onGoto: (cb) => ipcRenderer.on('panel:goto', (_e, section) => cb(section)),
  windowControl: (action) => ipcRenderer.send('panel:win', action), // 'close' | 'min' | 'closeAll' | 'pin'
  onPinned: (cb) => ipcRenderer.on('panel:pinned', (_e, on) => cb(on)),
  selectCreature: (uid) => ipcRenderer.send('ui:select', uid),
  onSelect: (cb) => ipcRenderer.on('ui:select', (_e, uid) => cb(uid)),
  pushState: (s) => ipcRenderer.send('state:push', s),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  sendCommand: (c) => ipcRenderer.send('cmd', c),
  onCommand: (cb) => ipcRenderer.on('cmd', (_e, c) => cb(c)),
  requestState: () => ipcRenderer.send('state:request'),
  onStateRequest: (cb) => ipcRenderer.on('state:request', () => cb()),
  onRelayout: (cb) => ipcRenderer.on('strip:relayout', () => cb()),
  onCursor: (cb) => ipcRenderer.on('strip:cursor', (_e, p) => cb(p)),
  onPress: (cb) => ipcRenderer.on('strip:press', (_e, p) => cb(p)),
  onDebug: (cb) => ipcRenderer.on('strip:debug', (_e, d) => cb(d)),
  dragStart: () => ipcRenderer.send('strip:dragStart'),
  dragEnd: () => ipcRenderer.send('strip:dragEnd'),
  onDragEnd: (cb) => ipcRenderer.on('strip:dragEnd', (_e, r) => cb(r)),
  resizeStart: () => ipcRenderer.send('strip:resizeStart'),
  resizeEnd: () => ipcRenderer.send('strip:resizeEnd'),
  onResizeEnd: (cb) => ipcRenderer.on('strip:resizeEnd', (_e, r) => cb(r)),
  stripScale: (dir) => ipcRenderer.send('strip:scale', dir),
  stripWidth: (w) => ipcRenderer.send('strip:width', w),
  // Ajustes: tamanho da faixa e diagnóstico do mouse (config da janela, no main)
  getStripConfig: () => ipcRenderer.invoke('strip:config'),
  onStripConfig: (cb) => ipcRenderer.on('strip:config', (_e, c) => cb(c)),
  setStripSize: (n) => ipcRenderer.send('strip:size', n),
  setDebugMouse: (on) => ipcRenderer.send('strip:debugMouse', on),
  onSide: (cb) => ipcRenderer.on('strip:side', (_e, mirror) => cb(mirror)),
  // sprites customizados
  loadAssets: () => ipcRenderer.invoke('assets:load'),
  onAssetsChanged: (cb) => ipcRenderer.on('assets:changed', () => cb()),
  openSpritesFolder: () => ipcRenderer.send('assets:openFolder'),
  reloadAssets: () => ipcRenderer.send('assets:reload'),
});

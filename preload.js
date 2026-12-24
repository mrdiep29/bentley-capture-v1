const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('snapAPI', {
  onCaptureData: (callback) => {
    ipcRenderer.on('capture-data', (_event, payload) => callback(payload));
  },
  copyImage: (dataUrl) => ipcRenderer.invoke('copy-image', dataUrl),
  saveImage: (dataUrl) => ipcRenderer.invoke('save-image', dataUrl),
  closeOverlay: () => ipcRenderer.send('close-overlay')
});

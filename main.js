const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  globalShortcut,
  desktopCapturer,
  screen,
  ipcMain,
  clipboard,
  nativeImage,
  dialog,
  systemPreferences,
  Notification
} = require('electron');
const path = require('path');
const fs = require('fs');

const APP_NAME = 'Bentley Capture V1';

let tray = null;
let overlayWindow = null;
let isCapturing = false;

// Ngăn mở nhiều instance cùng lúc
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function createTrayIcon() {
  const strokeColor = process.platform === 'darwin' ? '#000000' : '#ffffff';
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 8V6a2 2 0 0 1 2-2h2"/>
      <path d="M4 16v2a2 2 0 0 0 2 2h2"/>
      <path d="M16 4h2a2 2 0 0 1 2 2v2"/>
      <path d="M16 20h2a2 2 0 0 0 2-2v-2"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  `;
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  const img = nativeImage.createFromDataURL(dataUrl).resize({ width: 18, height: 18 });
  if (process.platform === 'darwin') {
    img.setTemplateImage(true);
  }
  return img;
}

function buildTrayMenu() {
  const shortcutLabel = process.platform === 'darwin' ? 'Cmd+Shift+A' : 'Ctrl+Shift+A';
  const loginSettings = app.getLoginItemSettings();

  return Menu.buildFromTemplate([
    {
      label: `Chụp màn hình (${shortcutLabel})`,
      click: () => startCapture()
    },
    { type: 'separator' },
    {
      label: 'Khởi động cùng hệ thống',
      type: 'checkbox',
      checked: Boolean(loginSettings.openAtLogin),
      click: (menuItem) => {
        app.setLoginItemSettings({
          openAtLogin: menuItem.checked,
          openAsHidden: true
        });
      }
    },
    { type: 'separator' },
    {
      label: `Thoát ${APP_NAME}`,
      click: () => {
        app.isQuitting = true;
        app.quit();
      }
    }
  ]);
}

function createTray() {
  tray = new Tray(createTrayIcon());
  const shortcutLabel = process.platform === 'darwin' ? 'Cmd+Shift+A' : 'Ctrl+Shift+A';
  tray.setToolTip(`${APP_NAME} (${shortcutLabel})`);
  tray.setContextMenu(buildTrayMenu());
  tray.on('double-click', () => startCapture());
}

async function startCapture() {
  if (isCapturing) return;

  if (process.platform === 'darwin') {
    const status = systemPreferences.getMediaAccessStatus('screen');
    if (status === 'denied') {
      dialog.showMessageBox({
        type: 'warning',
        title: 'Cần cấp quyền Ghi màn hình (Screen Recording)',
        message:
          `Vui lòng vào System Settings → Privacy & Security → Screen Recording, bật quyền cho ${APP_NAME} rồi mở lại ứng dụng.`
      });
      return;
    }
  }

  isCapturing = true;

  try {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
      overlayWindow = null;
    }

    const cursorPoint = screen.getCursorScreenPoint();
    const activeDisplay = screen.getDisplayNearestPoint(cursorPoint);
    const { x, y, width, height } = activeDisplay.bounds;
    const scaleFactor = activeDisplay.scaleFactor || 1;

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(width * scaleFactor),
        height: Math.round(height * scaleFactor)
      }
    });

    if (!sources || sources.length === 0) {
      throw new Error('Không thể lấy nguồn màn hình.');
    }

    const allDisplays = screen.getAllDisplays();
    const displayIndex = allDisplays.findIndex((d) => d.id === activeDisplay.id);
    const matchedSource =
      sources.find((s) => String(s.display_id) === String(activeDisplay.id)) ||
      sources[displayIndex] ||
      sources[0];

    const dataUrl = matchedSource.thumbnail.toDataURL();

    overlayWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      enableLargerThanScreen: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false
      }
    });

    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    await overlayWindow.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));

    overlayWindow.webContents.send('capture-data', {
      dataUrl,
      width,
      height,
      scaleFactor,
      platform: process.platform
    });

    const revealOverlay = () => {
      if (!overlayWindow || overlayWindow.isDestroyed() || overlayWindow.isVisible()) return;
      overlayWindow.setBounds({ x, y, width, height });
      overlayWindow.show();
      overlayWindow.setBounds({ x, y, width, height });
      overlayWindow.focus();
    };

    overlayWindow.once('ready-to-show', revealOverlay);
    setTimeout(revealOverlay, 80);

    overlayWindow.on('closed', () => {
      overlayWindow = null;
      isCapturing = false;
    });
  } catch (err) {
    console.error('Lỗi chụp màn hình:', err);
    isCapturing = false;
  }
}

function closeOverlay() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.close();
  }
  overlayWindow = null;
  isCapturing = false;
}

ipcMain.on('close-overlay', () => {
  closeOverlay();
});

ipcMain.handle('copy-image', async (_event, dataUrl) => {
  const image = nativeImage.createFromDataURL(dataUrl);
  clipboard.writeImage(image);
  closeOverlay();

  if (Notification.isSupported()) {
    new Notification({
      title: APP_NAME,
      body: 'Đã sao chép ảnh vào Clipboard. Dán ngay bằng Ctrl+V / Cmd+V.',
      silent: true
    }).show();
  }
  return { ok: true };
});

ipcMain.handle('save-image', async (_event, dataUrl) => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const defaultName = `BentleyCapture_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setAlwaysOnTop(false);
  }

  const { canceled, filePath } = await dialog.showSaveDialog(overlayWindow, {
    title: `${APP_NAME} - Lưu ảnh chụp màn hình`,
    defaultPath: path.join(app.getPath('desktop'), defaultName),
    filters: [{ name: 'PNG Image', extensions: ['png'] }]
  });

  if (canceled || !filePath) {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.setAlwaysOnTop(true, 'screen-saver');
      overlayWindow.focus();
    }
    return { ok: false, canceled: true };
  }

  const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
  fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
  closeOverlay();

  if (Notification.isSupported()) {
    new Notification({
      title: `${APP_NAME} - Đã lưu ảnh`,
      body: path.basename(filePath),
      silent: true
    }).show();
  }
  return { ok: true, filePath };
});

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.hide();
  }

  createTray();

  const registered = globalShortcut.register('CommandOrControl+Shift+A', () => {
    startCapture();
  });

  if (!registered) {
    console.warn('Không thể đăng ký phím tắt CommandOrControl+Shift+A');
  }
});

app.on('window-all-closed', (e) => {
  e.preventDefault();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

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
  Notification,
  shell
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

// Trỏ đúng thư mục icon cả khi chạy dev lẫn khi đã đóng gói (nằm ngoài app.asar)
function getAssetPath(filename) {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'build', filename);
  }
  return path.join(__dirname, 'build', filename);
}

function getNotificationIcon() {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const iconPath = getAssetPath(iconFile);
  return fs.existsSync(iconPath) ? iconPath : undefined;
}

function createTrayIcon() {
  if (process.platform === 'win32') {
    // Ưu tiên tray-icon.ico (chỉ gồm biểu tượng màn hình + máy ảnh, rõ nét ở cỡ 16-24px)
    const trayIco = getAssetPath('tray-icon.ico');
    if (fs.existsSync(trayIco)) {
      return trayIco;
    }
    const fallbackIco = getAssetPath('icon.ico');
    if (fs.existsSync(fallbackIco)) {
      return fallbackIco;
    }
  }

  // macOS Menu Bar: tạo ảnh đa độ phân giải 1x (18px) & 2x (36px) sắc nét trên màn Retina / Liquid Retina
  const trayPng = getAssetPath('tray-icon.png');
  const fallbackPng = getAssetPath('icon.png');
  const targetPath = fs.existsSync(trayPng) ? trayPng : fallbackPng;
  const baseImg = nativeImage.createFromPath(targetPath);
  if (!baseImg.isEmpty()) {
    const icon1x = baseImg.resize({ width: 18, height: 18, quality: 'best' });
    const icon2x = baseImg.resize({ width: 36, height: 36, quality: 'best' });
    const multi = nativeImage.createEmpty();
    multi.addRepresentation({ scaleFactor: 1.0, width: 18, height: 18, buffer: icon1x.toPNG() });
    multi.addRepresentation({ scaleFactor: 2.0, width: 36, height: 36, buffer: icon2x.toPNG() });
    return multi;
  }
  return targetPath;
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
      const { response } = await dialog.showMessageBox({
        type: 'warning',
        title: 'Cần cấp quyền Ghi màn hình (Screen Recording)',
        message: `${APP_NAME} chưa có quyền Ghi màn hình.`,
        detail: `Vào System Settings → Privacy & Security → Screen Recording, bật quyền cho ${APP_NAME} rồi khởi động lại ứng dụng.`,
        buttons: ['Mở Cài đặt hệ thống', 'Đóng'],
        defaultId: 0,
        cancelId: 1
      });
      if (response === 0) {
        shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
      }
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
      icon: getNotificationIcon(),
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
      icon: getNotificationIcon(),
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
      icon: getNotificationIcon(),
      silent: true
    }).show();
  }
  return { ok: true, filePath };
});

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.bentley.capture.v1');
  }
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

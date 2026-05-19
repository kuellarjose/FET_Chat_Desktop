// src/main.js
const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

// Si usas Squirrel en Windows
if (require('electron-squirrel-startup')) app.quit();

// ---- Opcional/Dev: media falsa para pruebas con OBS ----
// Activa solo en tu PC poniendo FAKE_MEDIA=1 en las variables de entorno
if (process.env.FAKE_MEDIA === '1') {
  app.commandLine.appendSwitch('use-fake-device-for-media-stream'); // video/audio sintéticos
  app.commandLine.appendSwitch('use-fake-ui-for-media-stream');     // auto-permisos en dev
}

// Dominios que consideramos "internos" (tu app) o "seguros" para abrir fuera
const INTERNAL_ORIGINS = [
  'file://',
  'http://localhost',
  // aquí podrías agregar un dominio web si algún día lo usas
];

// Helper: ¿la URL es interna?
function isInternal(url) {
  return INTERNAL_ORIGINS.some(prefix => url.startsWith(prefix));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  // 👉 IMPORTANTE: como main.js está en src, el index está en src/renderer
  win.loadFile(path.join(__dirname,'renderer', 'index.html'));

  // 1) Controla window.open / target="_blank"
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!isInternal(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // 2) Evita navegaciones externas dentro de la ventana
  win.webContents.on('will-navigate', (event, url) => {
    if (!isInternal(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // 3) Evita navegar arrastrando y soltando archivos/links
  win.webContents.on('dom-ready', () => {
    win.webContents.executeJavaScript(`
      document.addEventListener('dragover', e => e.preventDefault());
      document.addEventListener('drop', e => e.preventDefault());
    `);
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

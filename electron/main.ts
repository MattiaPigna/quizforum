// ForumQuiz.exe: avvia il server locale e apre le finestre Regia e Maxischermo.
import path from 'node:path';
import { app, BrowserWindow, Menu, screen, shell } from 'electron';
import { startServer, type RunningServer } from '../server/index';

let server: RunningServer;
let showWin: BrowserWindow | null = null;
let regiaWin: BrowserWindow | null = null;

const base = () => `http://localhost:${server.port}`;

function openShow() {
  if (showWin && !showWin.isDestroyed()) {
    showWin.focus();
    return;
  }
  // se c'è un secondo schermo (proiettore) il maxischermo va lì, a schermo intero
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const external = displays.find((d) => d.id !== primary.id);
  const target = external ?? primary;
  showWin = new BrowserWindow({
    x: target.bounds.x + 40,
    y: target.bounds.y + 40,
    width: 1280,
    height: 720,
    backgroundColor: '#0b0b1a',
    title: 'ForumQuiz - Maxischermo',
    autoHideMenuBar: true,
  });
  if (external) showWin.setFullScreen(true);
  showWin.loadURL(`${base()}/show?key=${server.hostKey}`);
  showWin.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') showWin?.setFullScreen(!showWin.isFullScreen());
    if (input.type === 'keyDown' && input.key === 'Escape') showWin?.setFullScreen(false);
  });
  showWin.on('closed', () => (showWin = null));
}

async function main() {
  server = await startServer({
    port: 8080,
    dataDir: path.join(app.getPath('userData'), 'data'),
    staticDir: path.join(__dirname, 'client'),
  });

  Menu.setApplicationMenu(null);
  regiaWin = new BrowserWindow({
    width: 1300,
    height: 850,
    backgroundColor: '#0b0b1a',
    title: 'ForumQuiz - Regia',
  });
  regiaWin.loadURL(`${base()}/regia?key=${server.hostKey}&app=1`);
  // i link esterni si aprono nel browser
  regiaWin.webContents.setWindowOpenHandler(({ url }) => {
    // la regia apre il maxischermo con window.open('/show')
    if (url.startsWith(base() + '/show')) {
      openShow();
      return { action: 'deny' };
    }
    if (url.startsWith(base())) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, width: 1200, height: 800 } };
    shell.openExternal(url);
    return { action: 'deny' };
  });
  regiaWin.on('closed', () => {
    regiaWin = null;
    app.quit();
  });
  openShow();
}


app.whenReady().then(main);
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => {
  server?.close();
});

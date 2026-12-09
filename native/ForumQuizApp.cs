// ForumQuiz.exe - applicazione Windows (WinForms + WebView2).
// Avvia il server nascosto (ForumQuizServer.exe) e apre Regia e Studio; il Maxischermo si apre dal pulsante in Regia.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ForumQuiz
{
    static class App
    {
        public const int Port = 8080;
        public static string BaseDir = AppDomain.CurrentDomain.BaseDirectory;
        public static string HostKey = "";
        public static CoreWebView2Environment Env;
        public static Process Server;
        public static WebForm Regia, Show, Studio;
        public static Icon AppIcon;

        public static string Url(string page)
        {
            return "http://localhost:" + Port + "/" + page + "?key=" + Uri.EscapeDataString(HostKey) + "&app=1";
        }

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try { AppIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            bool mine;
            using (var mutex = new Mutex(true, "ForumQuizApp_SingleInstance", out mine))
            {
                if (!mine)
                {
                    MessageBox.Show("ForumQuiz è già aperto.", "ForumQuiz", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                var splash = new SplashForm();
                splash.Show();
                Application.DoEvents();

                if (!ServerAlive()) StartServer();
                if (!WaitServer(20000))
                {
                    splash.Close();
                    MessageBox.Show("Il server di ForumQuiz non si è avviato.\nControlla che la porta " + Port + " sia libera e riprova.",
                        "ForumQuiz", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    StopServer();
                    return;
                }
                try { HostKey = File.ReadAllText(Path.Combine(BaseDir, "data", "host.key")).Trim(); } catch { }

                Regia = new WebForm("ForumQuiz - Regia", Url("regia"), WindowKind.Regia);
                Regia.FormClosing += (s, e) =>
                {
                    var r = MessageBox.Show("Chiudere ForumQuiz?\nIl quiz si spegnerà e i telefoni verranno scollegati.",
                        "ForumQuiz", MessageBoxButtons.YesNo, MessageBoxIcon.Question);
                    if (r != DialogResult.Yes) e.Cancel = true;
                };
                Regia.FormClosed += (s, e) => { StopServer(); Application.Exit(); };
                // all'avvio solo Regia e Studio: il Maxischermo si apre dalla Regia quando serve
                Regia.Shown += (s, e) => { splash.Close(); OpenStudio(); Regia.Activate(); };
                Application.Run(Regia);
            }
        }

        public static void OpenShow()
        {
            if (Show != null && !Show.IsDisposed) { Show.Activate(); return; }
            Show = new WebForm("ForumQuiz - Maxischermo", Url("show"), WindowKind.Show);
            // con un secondo schermo (proiettore) il maxischermo va lì a schermo intero
            var primary = Screen.PrimaryScreen;
            var other = Screen.AllScreens.FirstOrDefault(sc => !sc.Primary);
            if (other != null)
            {
                Show.StartPosition = FormStartPosition.Manual;
                Show.Bounds = other.Bounds;
                Show.Load += (s, e) => Show.SetFullScreen(true);
            }
            else
            {
                Show.StartPosition = FormStartPosition.Manual;
                Show.Size = new Size(1280, 760);
                Show.Location = new Point(primary.WorkingArea.Left + 60, primary.WorkingArea.Top + 60);
            }
            Show.Show();
        }

        public static void OpenStudio()
        {
            if (Studio != null && !Studio.IsDisposed) { Studio.Activate(); return; }
            Studio = new WebForm("ForumQuiz - Studio", Url("editor"), WindowKind.Studio);
            Studio.WindowState = FormWindowState.Maximized;
            Studio.Show();
        }

        static bool ServerAlive()
        {
            try
            {
                var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + Port + "/api/public");
                req.Timeout = 800;
                req.Proxy = null;
                using (var res = (HttpWebResponse)req.GetResponse())
                using (var sr = new StreamReader(res.GetResponseStream()))
                    return sr.ReadToEnd().Contains("eventName");
            }
            catch { return false; }
        }

        static bool WaitServer(int ms)
        {
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < ms)
            {
                if (ServerAlive()) return true;
                if (Server != null && Server.HasExited) return false;
                Thread.Sleep(250);
                Application.DoEvents();
            }
            return false;
        }

        static void StartServer()
        {
            var exe = Path.Combine(BaseDir, "ForumQuizServer.exe");
            if (!File.Exists(exe))
            {
                MessageBox.Show("Manca ForumQuizServer.exe nella cartella del programma.", "ForumQuiz", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Environment.Exit(1);
            }
            var psi = new ProcessStartInfo(exe, "--headless")
            {
                WorkingDirectory = BaseDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden,
            };
            Server = Process.Start(psi);
        }

        static void StopServer()
        {
            // chiude il server e i processi figli (tunnel internet)
            try
            {
                if (Server != null && !Server.HasExited)
                {
                    var k = Process.Start(new ProcessStartInfo("taskkill", "/PID " + Server.Id + " /T /F") { CreateNoWindow = true, UseShellExecute = false });
                    if (k != null) k.WaitForExit(5000);
                }
            }
            catch { }
        }

        public static async Task<CoreWebView2Environment> GetEnv()
        {
            if (Env == null)
            {
                var folder = Path.Combine(BaseDir, "data", "webview");
                // l'audio del maxischermo parte senza dover cliccare
                var opts = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
                Env = await CoreWebView2Environment.CreateAsync(null, folder, opts);
            }
            return Env;
        }
    }

    enum WindowKind { Regia, Show, Studio }

    class WebForm : Form
    {
        readonly WebView2 web = new WebView2();
        readonly string url;
        readonly WindowKind kind;
        bool fullscreen;
        FormBorderStyle oldStyle;
        Rectangle oldBounds;

        public WebForm(string title, string url, WindowKind kind)
        {
            this.url = url;
            this.kind = kind;
            Text = title;
            if (App.AppIcon != null) Icon = App.AppIcon;
            BackColor = Color.FromArgb(11, 11, 26);
            Size = new Size(1500, 920);
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = new Size(640, 400);
            KeyPreview = true;
            web.Dock = DockStyle.Fill;
            web.DefaultBackgroundColor = Color.FromArgb(11, 11, 26);
            Controls.Add(web);
            Load += async (s, e) => await Init();
        }

        async Task Init()
        {
            try
            {
                await web.EnsureCoreWebView2Async(await App.GetEnv());
            }
            catch (Exception ex)
            {
                MessageBox.Show("Impossibile avviare WebView2: " + ex.Message + "\nInstalla \"Microsoft Edge WebView2 Runtime\".",
                    "ForumQuiz", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }
            var core = web.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsZoomControlEnabled = kind != WindowKind.Show;
            core.DocumentTitleChanged += (s, e) => { };
            // window.open dalla regia: maxischermo e studio diventano finestre dell'app
            core.NewWindowRequested += (s, e) =>
            {
                e.Handled = true;
                var u = e.Uri ?? "";
                if (u.Contains("/show")) App.OpenShow();
                else if (u.Contains("/editor")) App.OpenStudio();
                else if (u.Contains("/regia")) { if (App.Regia != null) App.Regia.Activate(); }
                else { try { Process.Start(u); } catch { } }
            };
            core.ContainsFullScreenElementChanged += (s, e) => SetFullScreen(core.ContainsFullScreenElement);
            web.Source = new Uri(url);
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            if (e.KeyCode == Keys.F11) { SetFullScreen(!fullscreen); e.Handled = true; }
            else if (e.KeyCode == Keys.Escape && fullscreen) { SetFullScreen(false); e.Handled = true; }
            else if (e.KeyCode == Keys.F5 && web.CoreWebView2 != null) { web.CoreWebView2.Reload(); e.Handled = true; }
            base.OnKeyDown(e);
        }

        public void SetFullScreen(bool on)
        {
            if (on == fullscreen) return;
            fullscreen = on;
            if (on)
            {
                oldStyle = FormBorderStyle;
                oldBounds = Bounds;
                var screen = Screen.FromControl(this);
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Normal;
                Bounds = screen.Bounds;
                TopMost = kind == WindowKind.Show;
            }
            else
            {
                TopMost = false;
                FormBorderStyle = oldStyle == 0 ? FormBorderStyle.Sizable : oldStyle;
                Bounds = oldBounds.Width > 0 ? oldBounds : new Rectangle(100, 100, 1280, 760);
            }
        }
    }

    class SplashForm : Form
    {
        public SplashForm()
        {
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(460, 220);
            BackColor = Color.FromArgb(11, 11, 26);
            ShowInTaskbar = false;
            TopMost = true;
            var title = new Label
            {
                Text = "ForumQuiz",
                ForeColor = Color.FromArgb(255, 204, 0),
                Font = new Font("Segoe UI Black", 32f),
                AutoSize = false,
                TextAlign = ContentAlignment.MiddleCenter,
                Dock = DockStyle.Top,
                Height = 140,
            };
            var sub = new Label
            {
                Text = "Avvio in corso…",
                ForeColor = Color.Gainsboro,
                Font = new Font("Segoe UI", 12f),
                AutoSize = false,
                TextAlign = ContentAlignment.MiddleCenter,
                Dock = DockStyle.Fill,
            };
            Controls.Add(sub);
            Controls.Add(title);
        }
    }
}

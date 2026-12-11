// Copyright (c) 2026 Nour Mustafa. All rights reserved.
// LoopLab — Process Control Training & Simulation.
//
// Desktop launcher. The web app is inside this .exe as one encrypted archive, so there are no loose files to edit. It is
// unpacked in memory only, served on a local-only port (127.0.0.1) and opened
// in a Microsoft Edge app window (no address bar or tabs) with its own profile, so saved sheets, exams and
// settings persist between runs. The server stops when the LoopLab window is closed.
// While it starts, a splash window shows the LoopLab wordmark with a dot running round its two o's, and the copyright
// notice. The page tells the launcher when it has drawn its first frame (GET /__looplab/ready); then the splash fades out.
// The archive's key is derived from the copyright notice below, and its checksum is compiled in. Changing the notice or the
// archive therefore stops the program from starting. This deters casual editing; it is not cryptographic protection, because
// everything needed to open the archive is necessarily in this file.
// Built with the C# compiler that ships with Windows (.NET Framework 4, C# 5); see build.ps1.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: System.Reflection.AssemblyTitle("LoopLab")]
[assembly: System.Reflection.AssemblyProduct("LoopLab — Process Control Training & Simulation")]
[assembly: System.Reflection.AssemblyCopyright("© 2026 Nour Mustafa. All rights reserved.")]
[assembly: System.Reflection.AssemblyCompany("Nour Mustafa")]
[assembly: System.Reflection.AssemblyVersion("2.0.0.0")]

static partial class LoopLab                                    // the other part, PayloadHash, is written by build.ps1
{
    // Fixed ports keep the page origin the same between runs (browser storage is per origin).
    static readonly int[] Ports = { 47815, 47816, 47817, 47818, 47819 };
    const string Hello = "/__looplab";
    static readonly Dictionary<string, byte[]> files = new Dictionary<string, byte[]>(StringComparer.Ordinal);
    static readonly ManualResetEvent ready = new ManualResetEvent(false);
    static TcpListener listener;
    static Process win;
    static string error;

    static readonly Dictionary<string, string> Mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".mjs", "text/javascript; charset=utf-8" },
        { ".css", "text/css; charset=utf-8" }, { ".json", "application/json; charset=utf-8" }, { ".svg", "image/svg+xml" },
        { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".ico", "image/x-icon" }, { ".txt", "text/plain; charset=utf-8" },
        { ".woff2", "font/woff2" }, { ".woff", "font/woff" }, { ".ttf", "font/ttf" }
    };

    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread]
    static int Main()
    {
        try { SetProcessDPIAware(); } catch (Exception) { }          // a crisp splash on high-DPI screens
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var splash = new Splash();
        var start = new Thread(() => Start(splash)); start.IsBackground = true; start.Start();
        Application.Run(splash);                                    // returns when the splash has faded out
        if (error != null) { Fail(error); return 1; }
        if (listener == null) return 0;                             // another LoopLab served the new window
        if (win != null) { try { win.WaitForExit(); } catch (Exception) { } }
        // Edge can hand the window to an already-running instance of the same profile; keep serving while one is open.
        while (ProfileInUse()) Thread.Sleep(2000);
        listener.Stop();
        return 0;
    }

    // Everything slow happens here, while the splash animates on the UI thread.
    static void Start(Splash splash)
    {
        var shown = Stopwatch.StartNew();
        try {
            if (!Unpack()) { error = "This copy of LoopLab is damaged or was changed, so it cannot start.\n\nGet an original copy from the person who gave it to you."; return; }
            string edge = FindEdge();
            if (edge == null) { error = "Microsoft Edge was not found. LoopLab opens in an Edge app window.\n\nInstall Microsoft Edge and try again."; return; }
            foreach (int p in Ports) {
                if (IsOurs(p)) { Open(edge, p); Thread.Sleep(1500); return; }   // LoopLab already running: it serves the new window
                try { var l = new TcpListener(IPAddress.Loopback, p); l.Start(); listener = l; break; }
                catch (SocketException) { }
            }
            if (listener == null) { error = "Could not open a local port for LoopLab (47815–47819 are all in use)."; return; }
            var server = new Thread(() => Serve(listener)); server.IsBackground = true; server.Start();
            win = Open(edge, listener.LocalEndpoint is IPEndPoint ? ((IPEndPoint)listener.LocalEndpoint).Port : Ports[0]);
            if (win == null) return;
            // until the page has drawn, at most 45 s (a first start with a new Edge profile can take a while)
            while (!ready.WaitOne(200)) {
                if (shown.ElapsedMilliseconds > 45000) break;
                if (win.HasExited && shown.ElapsedMilliseconds > 15000 && !ProfileInUse()) break;
            }
        } catch (Exception e) { error = "LoopLab could not start:\n" + e.Message; }
        finally {
            long wait = 900 - shown.ElapsedMilliseconds; if (wait > 0) Thread.Sleep((int)wait);   // long enough to be seen, not a flash
            try { splash.BeginInvoke((MethodInvoker)delegate { if (error != null) splash.Close(); else splash.FadeOut(); }); } catch (Exception) { }
        }
    }

    // Reads the app into memory. False when the notice, the file properties or the archive are not the original ones.
    static bool Unpack()
    {
        try {
            Assembly me = Assembly.GetExecutingAssembly();
            string notice = Notice();
            if (FileVersionInfo.GetVersionInfo(me.Location).LegalCopyright != notice) return false;
            byte[] data;
            using (Stream s = me.GetManifestResourceStream("app")) using (var m = new MemoryStream()) { s.CopyTo(m); data = m.ToArray(); }
            using (SHA256 sha = SHA256.Create()) {
                if (BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "") != PayloadHash) return false;
                using (Aes aes = Aes.Create()) {
                    aes.Key = sha.ComputeHash(Encoding.UTF8.GetBytes(notice));
                    byte[] iv = new byte[16]; Array.Copy(data, iv, 16); aes.IV = iv;
                    using (ICryptoTransform d = aes.CreateDecryptor()) data = d.TransformFinalBlock(data, 16, data.Length - 16);
                }
            }
            using (var zip = new ZipArchive(new MemoryStream(data), ZipArchiveMode.Read))
                foreach (ZipArchiveEntry e in zip.Entries)
                    using (Stream s = e.Open()) using (var m = new MemoryStream()) { s.CopyTo(m); files["/" + e.FullName] = m.ToArray(); }
            return files.ContainsKey("/index.html");
        } catch (Exception) { return false; }
    }

    /// The copyright notice of this program, from its assembly attribute (the same text the archive key is made from).
    internal static string Notice()
    {
        var a = (AssemblyCopyrightAttribute)Attribute.GetCustomAttribute(Assembly.GetExecutingAssembly(), typeof(AssemblyCopyrightAttribute));
        return a == null ? "" : a.Copyright;
    }

    static string Profile() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LoopLab", "EdgeProfile"); }

    static Process Open(string edge, int port)
    {
        string args = "--app=http://127.0.0.1:" + port + "/ --user-data-dir=\"" + Profile() + "\" --no-first-run --no-default-browser-check --window-size=1440,900";
        try { return Process.Start(new ProcessStartInfo(edge, args) { UseShellExecute = false }); }
        catch (Exception e) { error = "Could not start Microsoft Edge:\n" + e.Message; return null; }
    }

    static bool ProfileInUse()
    {
        // Edge holds this lock file while any window of the profile is open.
        string f = Path.Combine(Profile(), "lockfile");
        if (!File.Exists(f)) return false;
        try { using (File.Open(f, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { } return false; }
        catch (IOException) { return true; }
        catch (UnauthorizedAccessException) { return true; }
    }

    static string FindEdge()
    {
        foreach (RegistryKey hive in new[] { Registry.CurrentUser, Registry.LocalMachine }) {
            using (RegistryKey k = hive.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe")) {
                string v = k == null ? null : k.GetValue("") as string;
                if (!string.IsNullOrEmpty(v) && File.Exists(v)) return v;
            }
        }
        foreach (string pf in new[] { Environment.GetEnvironmentVariable("ProgramFiles(x86)"), Environment.GetEnvironmentVariable("ProgramFiles"), Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData) }) {
            if (string.IsNullOrEmpty(pf)) continue;
            string c = Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(c)) return c;
        }
        return null;
    }

    static bool IsOurs(int port)
    {
        try {
            var rq = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + Hello);
            rq.Timeout = 800; rq.Proxy = null;
            using (var rs = (HttpWebResponse)rq.GetResponse())
            using (var rd = new StreamReader(rs.GetResponseStream())) return rd.ReadToEnd() == "LoopLab";
        } catch (Exception) { return false; }
    }

    static void Serve(TcpListener l)
    {
        while (true) {
            TcpClient c;
            try { c = l.AcceptTcpClient(); } catch (Exception) { return; }   // listener stopped
            ThreadPool.QueueUserWorkItem(_ => Handle(c));
        }
    }

    static void Handle(TcpClient c)
    {
        using (c) {
            try {
                c.ReceiveTimeout = 5000;
                NetworkStream ns = c.GetStream();
                string line = ReadHead(ns);
                if (line == null) return;
                string[] parts = line.Split(' ');
                if (parts.Length < 2 || (parts[0] != "GET" && parts[0] != "HEAD")) { Send(ns, 405, "text/plain", Encoding.UTF8.GetBytes("Method not allowed"), false); return; }
                bool head = parts[0] == "HEAD";
                string path = Uri.UnescapeDataString(parts[1].Split('?', '#')[0]);
                if (path == Hello) { Send(ns, 200, "text/plain", Encoding.UTF8.GetBytes("LoopLab"), head); return; }
                if (path == Hello + "/ready") { ready.Set(); Send(ns, 200, "text/plain", Encoding.UTF8.GetBytes("ok"), head); return; }
                if (path.EndsWith("/")) path += "index.html";
                byte[] body;
                if (!files.TryGetValue(path, out body)) { Send(ns, 404, "text/plain", Encoding.UTF8.GetBytes("Not found"), head); return; }
                string type; if (!Mime.TryGetValue(Path.GetExtension(path), out type)) type = "application/octet-stream";
                Send(ns, 200, type, body, head);
            } catch (Exception) { /* client went away */ }
        }
    }

    // Reads the request head; returns the request line.
    static string ReadHead(Stream s)
    {
        var sb = new StringBuilder(); int b, n = 0;
        while ((b = s.ReadByte()) != -1) {
            sb.Append((char)b);
            if (sb.Length >= 4 && sb[sb.Length - 1] == '\n' && sb[sb.Length - 2] == '\r' && sb[sb.Length - 3] == '\n' && sb[sb.Length - 4] == '\r') break;
            if (++n > 16384) return null;
        }
        string t = sb.ToString(); int i = t.IndexOf("\r\n");
        return i > 0 ? t.Substring(0, i) : null;
    }

    static void Send(Stream s, int code, string type, byte[] body, bool head)
    {
        string status = code == 200 ? "OK" : code == 404 ? "Not Found" : "Method Not Allowed";
        string h = "HTTP/1.1 " + code + " " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.Length +
                   "\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n";
        byte[] hb = Encoding.ASCII.GetBytes(h);
        s.Write(hb, 0, hb.Length);
        if (!head) s.Write(body, 0, body.Length);
        s.Flush();
    }

    static void Fail(string msg) { MessageBox.Show(msg, "LoopLab", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
}

// The start-up window: the LoopLab wordmark (brand/looplab-logo-on-dark.svg, drawn from the same circles and lines) on the
// dark icon tile colour; a dot runs round the first o, along the dashed signal line, round the second o and back, like a
// signal going round a control loop. The copyright notice sits faintly at the bottom left.
sealed class Splash : Form
{
    static readonly Color Tile = Color.FromArgb(20, 25, 32), Ink = Color.FromArgb(228, 234, 241), Blue = Color.FromArgb(76, 158, 255);
    const float LogoW = 454f, LogoY0 = 16f, LogoH = 112f;          // logo viewBox: 0 16 454 112
    const double Cycle = 2.4;                                       // seconds per round
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly string notice = LoopLab.Notice();
    readonly float k;                                               // pixels per 96-dpi pixel
    double fadeFrom = -1;

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    public Splash()
    {
        using (Graphics g = CreateGraphics()) k = g.DpiX / 96f;
        Text = "LoopLab"; FormBorderStyle = FormBorderStyle.None; StartPosition = FormStartPosition.CenterScreen; ShowInTaskbar = true;
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { }
        BackColor = Tile; ClientSize = new Size((int)(600 * k), (int)(320 * k)); TopMost = true; Opacity = 0;
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
        timer.Interval = 15; timer.Tick += (s, e) => Step(); timer.Start();
    }

    protected override bool ShowWithoutActivation { get { return true; } }   // the Edge window keeps the focus
    protected override CreateParams CreateParams { get { CreateParams p = base.CreateParams; p.ClassStyle |= 0x20000; return p; } }   // CS_DROPSHADOW

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        try { int round = 2; DwmSetWindowAttribute(Handle, 33, ref round, 4); } catch (Exception) { }   // rounded corners on Windows 11; ignored on 10
    }

    /// Fades the window out, then closes it.
    public void FadeOut() { if (fadeFrom < 0) fadeFrom = clock.Elapsed.TotalSeconds; }

    void Step()
    {
        double t = clock.Elapsed.TotalSeconds;
        if (fadeFrom >= 0) { double o = 1 - (t - fadeFrom) / 0.25; if (o <= 0) { timer.Stop(); Close(); return; } Opacity = Math.Min(Opacity, o); }
        else if (Opacity < 1) Opacity = Math.Min(1, t / 0.2);
        Invalidate();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
        float w = ClientSize.Width, h = ClientSize.Height, s = 320 * k / LogoW, x0 = (w - LogoW * s) / 2, y0 = h * 0.43f - LogoH * s / 2 - LogoY0 * s;
        Func<float, float> X = v => x0 + v * s; Func<float, float> Y = v => y0 + v * s;
        using (var ink = new Pen(Ink, 10 * s)) using (var blue = new Pen(Blue, 10 * s)) using (var dash = new Pen(Blue, 5 * s)) {
            dash.DashPattern = new[] { 6f / 5f, 4f / 5f };
            Action<Pen, float, float> ring = (p, cx, cy) => g.DrawEllipse(p, X(cx - 23), Y(cy - 23), 46 * s, 46 * s);
            g.DrawLines(ink, new[] { new PointF(X(5), Y(16)), new PointF(X(5), Y(95)), new PointF(X(45), Y(95)) });      // L
            ring(ink, 85, 72); ring(blue, 165, 72); g.DrawLine(dash, X(117), Y(72), X(133), Y(72));                    // o, o, signal line
            ring(ink, 233, 72); g.DrawLine(ink, X(210), Y(44), X(210), Y(128));                                         // p
            g.DrawLines(ink, new[] { new PointF(X(278), Y(16)), new PointF(X(278), Y(95)), new PointF(X(318), Y(95)) });// L
            ring(ink, 358, 72); g.DrawLine(ink, X(381), Y(44), X(381), Y(100));                                         // a
            g.DrawLine(ink, X(403), Y(16), X(403), Y(100)); ring(ink, 426, 72);                                         // b
        }
        // the dot and a short fading trail behind it
        double u = clock.Elapsed.TotalSeconds / Cycle;
        for (int i = 12; i >= 0; i--) {
            PointF p = OnLoop(u - i * 0.0055); float r = (i == 0 ? 6.5f : 5.5f - i * 0.3f) * s, a = i == 0 ? 1f : 0.55f * (1 - i / 13f);
            Color c = p.X < 108.5f ? Blue : Color.White;                                    // blue on the white o, white on the blue o and the line
            if (i == 0) using (var glow = new SolidBrush(Color.FromArgb(80, Blue))) g.FillEllipse(glow, X(p.X) - 2 * r, Y(p.Y) - 2 * r, 4 * r, 4 * r);
            using (var b = new SolidBrush(Color.FromArgb((int)(255 * a), c))) g.FillEllipse(b, X(p.X) - r, Y(p.Y) - r, 2 * r, 2 * r);
        }
        using (var f = new Font("Segoe UI", 9f, FontStyle.Regular, GraphicsUnit.Point)) using (var b = new SolidBrush(Color.FromArgb(118, Ink)))
            g.DrawString(notice, f, b, 18 * k, h - 18 * k - f.GetHeight(g));
    }

    // A point on the loop through the two o's, in logo units; u counts rounds (any real number).
    static PointF OnLoop(double u)
    {
        const double R = 23, L = 34, C = 2 * Math.PI * R, T = 2 * C + 2 * L;
        double d = (u - Math.Floor(u)) * T;
        if (d < C) { double a = -d / R; return new PointF((float)(85 + R * Math.Cos(a)), (float)(72 + R * Math.Sin(a))); }          // round the first o, up first
        d -= C; if (d < L) return new PointF((float)(108 + d), 72f);                                                                  // along the signal line
        d -= L; if (d < C) { double a = Math.PI + d / R; return new PointF((float)(165 + R * Math.Cos(a)), (float)(72 + R * Math.Sin(a))); } // round the second o
        d -= C; return new PointF((float)(142 - d), 72f);                                                                             // and back
    }
}

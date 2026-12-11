// Copyright (c) 2026 Nour Mustafa. All rights reserved.
// LoopLab — Process Control Training & Simulation.
//
// Installer and uninstaller. build.ps1 compiles this file twice:
// - Uninstall.exe, with no files inside: it only removes LoopLab;
// - LoopLab-Setup-<version>.exe, with LoopLab.exe, the readme, the font licence, the manuals and Uninstall.exe inside.
// LoopLab is installed for the current Windows user only, so no administrator rights are needed:
//   program   %LOCALAPPDATA%\Programs\LoopLab
//   shortcut  Start menu (and the desktop, if chosen)
//   entry     Settings > Apps (HKCU\...\Uninstall\LoopLab)
// The user's saved work is not in the program folder (it is in %LOCALAPPDATA%\LoopLab\EdgeProfile), so installing,
// updating and uninstalling never touch it.
// Built with the C# compiler that ships with Windows (.NET Framework 4, C# 5); see build.ps1.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("LoopLab Setup")]
[assembly: AssemblyProduct("LoopLab — Process Control Training & Simulation")]
[assembly: AssemblyCopyright("© 2026 Nour Mustafa. All rights reserved.")]
[assembly: AssemblyCompany("Nour Mustafa")]
[assembly: AssemblyVersion("2.0.0.0")]

static class Setup
{
    const string Name = "LoopLab", Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\LoopLab";
    internal static string Dir { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Name); } }
    internal static string Data { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Name); } }
    static string StartLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Name + ".lnk"); } }
    static string DeskLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Name + ".lnk"); } }

    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread]
    static int Main(string[] args)
    {
        try { SetProcessDPIAware(); } catch (Exception) { }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        if (Notice() == "" || FileVersionInfo.GetVersionInfo(Assembly.GetExecutingAssembly().Location).LegalCopyright != Notice()) {
            MessageBox.Show("This copy of the LoopLab installer is damaged or was changed.", "LoopLab", MessageBoxButtons.OK, MessageBoxIcon.Warning); return 1;
        }
        bool uninstall = Payload().Count == 0 || Array.Exists(args, a => a.Equals("/uninstall", StringComparison.OrdinalIgnoreCase));
        bool quiet = Array.Exists(args, a => a.Equals("/quiet", StringComparison.OrdinalIgnoreCase));   // no questions or messages; exit code 0 = removed
        if (uninstall) {
            // Windows cannot delete a running program, so the uninstaller runs from a copy in the temp folder.
            string me = Assembly.GetExecutingAssembly().Location, temp = Path.GetTempPath();
            if (!me.StartsWith(temp, StringComparison.OrdinalIgnoreCase)) {
                string copy = Path.Combine(temp, "LoopLab-uninstall-" + Guid.NewGuid().ToString("N").Substring(0, 8) + ".exe");
                try {
                    File.Copy(me, copy);
                    Process p = Process.Start(copy, quiet ? "/uninstall /quiet" : "/uninstall");
                    if (!quiet) return 0;
                    p.WaitForExit(); return p.ExitCode;
                } catch (Exception) { /* run from here; only this file stays behind */ }
            }
            bool ok = Uninstall(quiet);
            Later(Assembly.GetExecutingAssembly().Location.StartsWith(temp, StringComparison.OrdinalIgnoreCase) ? Assembly.GetExecutingAssembly().Location : null);
            return ok ? 0 : 1;
        }
        if (quiet) {                                                    // install without the window: /quiet [/desktop]
            if (Running()) return 2;
            try { Install(Array.Exists(args, a => a.Equals("/desktop", StringComparison.OrdinalIgnoreCase)), p => { }); return 0; }
            catch (Exception) { return 1; }
        }
        Application.Run(new Installer());
        return 0;
    }

    internal static string Notice()
    {
        var a = (AssemblyCopyrightAttribute)Attribute.GetCustomAttribute(Assembly.GetExecutingAssembly(), typeof(AssemblyCopyrightAttribute));
        return a == null ? "" : a.Copyright;
    }

    internal static string Version()
    {
        var a = (AssemblyInformationalVersionAttribute)Attribute.GetCustomAttribute(Assembly.GetExecutingAssembly(), typeof(AssemblyInformationalVersionAttribute));
        return a == null ? "" : a.InformationalVersion;
    }

    /// The files inside this installer: resource "f:<name>" is installed as <name>.
    internal static List<string> Payload()
    {
        var l = new List<string>();
        foreach (string r in Assembly.GetExecutingAssembly().GetManifestResourceNames()) if (r.StartsWith("f:")) l.Add(r.Substring(2));
        return l;
    }

    /// The installed LoopLab is running when its exe cannot be opened for writing.
    internal static bool Running()
    {
        string f = Path.Combine(Dir, "LoopLab.exe");
        if (!File.Exists(f)) return false;
        try { using (File.Open(f, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { } return false; }
        catch (IOException) { return true; }
        catch (UnauthorizedAccessException) { return true; }
    }

    /// Installs or updates. Runs on a worker thread; throws with a readable message on failure.
    internal static void Install(bool desktop, Action<int> progress)
    {
        List<string> files = Payload();
        Directory.CreateDirectory(Dir);
        // files of an earlier version that this one no longer has
        using (RegistryKey k = Registry.CurrentUser.OpenSubKey(Key)) {
            string[] old = k == null ? null : k.GetValue("Files") as string[];
            if (old != null) foreach (string f in old)
                if (!files.Contains(f) && f.IndexOfAny(new[] { '\\', '/', ':' }) < 0) try { File.Delete(Path.Combine(Dir, f)); } catch (Exception) { }
        }
        // every file is written next to its place first and then swapped in, so a failure never leaves half a file
        long total = 0;
        int i = 0;
        foreach (string f in files) {
            string target = Path.Combine(Dir, f), part = target + ".new";
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("f:" + f))
            using (FileStream o = File.Create(part)) { s.CopyTo(o); total += o.Length; }
            if (File.Exists(target)) File.Delete(target);
            File.Move(part, target);
            progress(++i * 90 / files.Count);
        }
        string exe = Path.Combine(Dir, "LoopLab.exe");
        Shortcut(StartLink, exe);
        if (desktop) Shortcut(DeskLink, exe); else if (File.Exists(DeskLink) && IsOurs(DeskLink)) File.Delete(DeskLink);
        using (RegistryKey k = Registry.CurrentUser.CreateSubKey(Key)) {
            k.SetValue("DisplayName", "LoopLab");
            k.SetValue("DisplayVersion", Version());
            k.SetValue("Publisher", "Nour Mustafa");
            k.SetValue("DisplayIcon", exe + ",0");
            k.SetValue("InstallLocation", Dir);
            k.SetValue("UninstallString", "\"" + Path.Combine(Dir, "Uninstall.exe") + "\"");
            k.SetValue("QuietUninstallString", "\"" + Path.Combine(Dir, "Uninstall.exe") + "\" /uninstall /quiet");
            k.SetValue("EstimatedSize", (int)(total / 1024), RegistryValueKind.DWord);
            k.SetValue("InstallDate", DateTime.Now.ToString("yyyyMMdd"));
            k.SetValue("NoModify", 1, RegistryValueKind.DWord);
            k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            k.SetValue("Files", files.ToArray(), RegistryValueKind.MultiString);   // what the uninstaller removes
        }
        progress(100);
    }

    static void Shortcut(string link, string exe)
    {
        Type t = Type.GetTypeFromProgID("WScript.Shell");
        object sh = Activator.CreateInstance(t);
        try {
            object l = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, sh, new object[] { link });
            Type lt = l.GetType();
            lt.InvokeMember("TargetPath", BindingFlags.SetProperty, null, l, new object[] { exe });
            lt.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, l, new object[] { Path.GetDirectoryName(exe) });
            lt.InvokeMember("IconLocation", BindingFlags.SetProperty, null, l, new object[] { exe + ",0" });
            lt.InvokeMember("Description", BindingFlags.SetProperty, null, l, new object[] { "LoopLab — Process Control Training & Simulation" });
            lt.InvokeMember("Save", BindingFlags.InvokeMethod, null, l, null);
            Marshal.FinalReleaseComObject(l);
        } finally { Marshal.FinalReleaseComObject(sh); }
    }

    /// True when the shortcut points into the LoopLab program folder (a shortcut the user made to something else is left alone).
    static bool IsOurs(string link)
    {
        try {
            Type t = Type.GetTypeFromProgID("WScript.Shell");
            object sh = Activator.CreateInstance(t);
            object l = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, sh, new object[] { link });
            string target = (string)l.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty, null, l, null);
            Marshal.FinalReleaseComObject(l); Marshal.FinalReleaseComObject(sh);
            return target != null && target.StartsWith(Dir, StringComparison.OrdinalIgnoreCase);
        } catch (Exception) { return false; }
    }

    static readonly List<string> later = new List<string>();      // files still in use: deleted a moment after this program exits

    /// Deletes the files in `later`, then this temp copy of the uninstaller (me), then the program folder if it is empty.
    static void Later(string me)
    {
        if (me != null) later.Add(me);
        if (later.Count == 0) return;
        var c = new System.Text.StringBuilder("/c ping -n 3 127.0.0.1 >nul");
        foreach (string f in later) c.Append(" & del /q \"" + f + "\"");
        c.Append(" & rmdir \"" + Dir + "\"");                       // rmdir without /s removes the folder only when it is empty
        try { Process.Start(new ProcessStartInfo("cmd.exe", c.ToString() + " 2>nul") { CreateNoWindow = true, UseShellExecute = false, WorkingDirectory = Path.GetTempPath() }); } catch (Exception) { }
    }

    /// Removes the program files, shortcuts and the Apps entry. Saved work is kept.
    static bool Uninstall(bool quiet)
    {
        string[] files = null;
        using (RegistryKey k = Registry.CurrentUser.OpenSubKey(Key)) if (k != null) files = k.GetValue("Files") as string[];
        if (files == null && !File.Exists(Path.Combine(Dir, "LoopLab.exe"))) {
            if (quiet) return true;
            MessageBox.Show("LoopLab is not installed for this Windows user.", "LoopLab", MessageBoxButtons.OK, MessageBoxIcon.Information); return true;
        }
        if (!quiet && MessageBox.Show("Remove LoopLab from this computer?\n\nYour saved sheets, exams, results and settings are kept in\n" + Path.Combine(Data, "EdgeProfile") +
                            "\nDelete that folder yourself if you want them gone too.", "Uninstall LoopLab", MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return false;
        while (Running())
            if (quiet || MessageBox.Show("LoopLab is open. Close it, then press Retry.", "Uninstall LoopLab", MessageBoxButtons.RetryCancel, MessageBoxIcon.Warning) != DialogResult.Retry) return false;
        var left = new List<string>();
        if (files == null) files = new[] { "LoopLab.exe", "Uninstall.exe", "README.txt", "FONT-LICENCE.txt", "LoopLab_Manual_EN.pdf", "LoopLab_Manual_AR.pdf" };
        foreach (string f in files) {
            if (f.IndexOfAny(new[] { '\\', '/', ':' }) >= 0) continue;            // names only, never a path out of the folder
            string p = Path.Combine(Dir, f);
            try { if (File.Exists(p)) File.Delete(p); }
            catch (Exception) { if (f == "Uninstall.exe") later.Add(p); else left.Add(p); }   // the uninstaller started from Apps may still be closing
        }
        foreach (string l in new[] { StartLink, DeskLink }) try { if (File.Exists(l) && IsOurs(l)) File.Delete(l); } catch (Exception) { left.Add(l); }
        try { if (Directory.Exists(Dir) && Directory.GetFileSystemEntries(Dir).Length == 0) Directory.Delete(Dir); } catch (Exception) { }
        if (left.Count == 0) try { Registry.CurrentUser.DeleteSubKeyTree(Key, false); } catch (Exception) { }
        if (left.Count > 0) {
            if (!quiet) MessageBox.Show("LoopLab was removed, except for these files, which Windows did not let go:\n\n" + string.Join("\n", left) + "\n\nDelete them by hand or run the uninstaller again.", "Uninstall LoopLab", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return false;
        }
        if (!quiet) MessageBox.Show("LoopLab was removed.", "Uninstall LoopLab", MessageBoxButtons.OK, MessageBoxIcon.Information);
        return true;
    }
}

// The installer window: the wordmark on the dark tile colour, the version, where LoopLab goes, a desktop shortcut choice,
// Install. While it installs, the dot of the loading screen runs round the "oo".
sealed class Installer : Form
{
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly float k;
    readonly Label info = new Label(), status = new Label();
    readonly CheckBox desk = new CheckBox();
    readonly Button go = new Button(), cancel = new Button();
    enum Stage { Ready, Busy, Done, Failed }
    Stage stage = Stage.Ready;
    int pct;

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    public Installer()
    {
        using (Graphics g = CreateGraphics()) k = g.DpiX / 96f;
        Text = "LoopLab Setup"; FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen;
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { }
        BackColor = Brand.Tile; ForeColor = Brand.Ink; Font = new Font("Segoe UI", 9.5f);
        ClientSize = new Size(P(560), P(360));
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint, true);

        bool update = File.Exists(Path.Combine(Setup.Dir, "LoopLab.exe"));
        info.Text = (update ? "Updates LoopLab to version " : "Installs LoopLab ") + Setup.Version() + " for this Windows user.\nNo administrator rights needed.\n\n" +
                    "Folder:  " + Setup.Dir + "\nYour saved work stays where it is.";
        info.SetBounds(P(36), P(150), P(488), P(84)); info.ForeColor = Color.FromArgb(200, 210, 220); info.BackColor = Color.Transparent;
        desk.Text = "Add a desktop shortcut"; desk.Checked = true; desk.SetBounds(P(36), P(240), P(300), P(26)); desk.ForeColor = Brand.Ink; desk.BackColor = Color.Transparent;
        status.SetBounds(P(36), P(240), P(488), P(26)); status.Visible = false; status.BackColor = Color.Transparent;
        Style(go, update ? "Update" : "Install", true); go.SetBounds(P(316), P(296), P(100), P(32));
        Style(cancel, "Cancel", false); cancel.SetBounds(P(424), P(296), P(100), P(32));
        go.Click += (s, e) => Go(); cancel.Click += (s, e) => Close();
        Controls.AddRange(new Control[] { info, desk, status, go, cancel });
        AcceptButton = go; CancelButton = cancel;
        timer.Interval = 15; timer.Tick += (s, e) => { if (stage == Stage.Busy) Invalidate(new Rectangle(0, 0, ClientSize.Width, P(140))); }; timer.Start();
    }

    int P(float v) { return (int)Math.Round(v * k); }

    static void Style(Button b, string text, bool main)
    {
        b.Text = text; b.FlatStyle = FlatStyle.Flat; b.UseVisualStyleBackColor = false; b.Cursor = Cursors.Hand;
        b.BackColor = main ? Color.FromArgb(10, 100, 194) : Color.FromArgb(38, 46, 58);
        b.ForeColor = Color.White; b.FlatAppearance.BorderSize = 0;
        b.FlatAppearance.MouseOverBackColor = main ? Color.FromArgb(30, 120, 214) : Color.FromArgb(52, 62, 76);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        try { int on = 1; DwmSetWindowAttribute(Handle, 20, ref on, 4); } catch (Exception) { }   // dark title bar (Windows 10 2004+ and 11)
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (stage == Stage.Busy) e.Cancel = true;                       // never stop half way
        base.OnFormClosing(e);
    }

    void Go()
    {
        if (stage == Stage.Done) { Open(); Close(); return; }
        if (Setup.Running()) { MessageBox.Show(this, "LoopLab is open. Close it, then press " + go.Text + " again.", Text, MessageBoxButtons.OK, MessageBoxIcon.Warning); return; }
        stage = Stage.Busy; go.Enabled = cancel.Enabled = desk.Enabled = false; desk.Visible = false; status.Visible = true;
        status.ForeColor = Brand.Ink; status.Text = go.Text == "Update" ? "Updating…" : "Installing…";
        bool d = desk.Checked;
        var t = new Thread(() => {
            string err = null;
            try { Setup.Install(d, p => { pct = p; }); } catch (Exception ex) { err = ex.Message; }
            Thread.Sleep(600);                                          // the dot is seen at least once
            BeginInvoke((MethodInvoker)delegate { Finish(err); });
        });
        t.IsBackground = false; t.Start();
    }

    void Finish(string err)
    {
        cancel.Enabled = true;
        if (err != null) {
            stage = Stage.Failed; go.Enabled = true; go.Text = "Try again"; cancel.Text = "Close";
            status.ForeColor = Color.FromArgb(255, 140, 120); status.Text = "Not installed: " + err;
        } else {
            stage = Stage.Done; go.Enabled = true; go.Text = "Open LoopLab"; cancel.Text = "Close";
            status.ForeColor = Color.FromArgb(120, 220, 150);
            status.Text = "LoopLab is installed. Find it in the Start menu" + (desk.Checked ? " and on the desktop." : ".");
        }
        Invalidate();
    }

    void Open()
    {
        try { Process.Start(new ProcessStartInfo(Path.Combine(Setup.Dir, "LoopLab.exe")) { WorkingDirectory = Setup.Dir }); }
        catch (Exception e) { MessageBox.Show(this, "Could not start LoopLab:\n" + e.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Warning); }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
        float s = 240 * k / Brand.W, x0 = P(36), y0 = P(40);
        Brand.Wordmark(g, x0, y0, s);
        if (stage == Stage.Busy) Brand.Dot(g, x0, y0, s, clock.Elapsed.TotalSeconds, 2.4);
        using (var f = new Font("Segoe UI", 10f)) using (var b = new SolidBrush(Color.FromArgb(160, Brand.Ink)))
            g.DrawString("Setup · version " + Setup.Version(), f, b, x0 + 260 * k, y0 + 30 * k);
        if (stage == Stage.Busy || stage == Stage.Done) {                // a thin progress line under the wordmark
            float w = 488 * k, y = P(126);
            using (var bg = new SolidBrush(Color.FromArgb(38, 46, 58))) g.FillRectangle(bg, x0, y, w, 3 * k);
            using (var fg = new SolidBrush(Brand.Blue)) g.FillRectangle(fg, x0, y, w * (stage == Stage.Done ? 1 : pct / 100f), 3 * k);
        }
        using (var f = new Font("Segoe UI", 8.5f)) using (var b = new SolidBrush(Color.FromArgb(118, Brand.Ink)))
            g.DrawString(Setup.Notice(), f, b, P(18), ClientSize.Height - P(14) - f.GetHeight(g));
    }
}

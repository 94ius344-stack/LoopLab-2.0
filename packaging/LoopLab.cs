// Copyright (c) 2026 Nour Mustafa. All rights reserved.
// LoopLab — Process Control Training & Simulation.
//
// Desktop launcher. The web app is inside this .exe as one encrypted archive, so there are no loose files to edit. It is
// unpacked in memory only, served on a local-only port (127.0.0.1) and opened
// in a Microsoft Edge app window (no address bar or tabs) with its own profile, so saved sheets, exams and
// settings persist between runs. The server stops when the LoopLab window is closed.
// The archive's key is derived from the copyright notice below, and its checksum is compiled in. Changing the notice or the
// archive therefore stops the program from starting. This deters casual editing; it is not cryptographic protection, because
// everything needed to open the archive is necessarily in this file.
// Built with the C# compiler that ships with Windows (.NET Framework 4); see build.ps1.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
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

    static readonly Dictionary<string, string> Mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".mjs", "text/javascript; charset=utf-8" },
        { ".css", "text/css; charset=utf-8" }, { ".json", "application/json; charset=utf-8" }, { ".svg", "image/svg+xml" },
        { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".ico", "image/x-icon" }, { ".txt", "text/plain; charset=utf-8" },
        { ".woff2", "font/woff2" }, { ".woff", "font/woff" }, { ".ttf", "font/ttf" }
    };

    [STAThread]
    static int Main()
    {
        if (!Unpack()) { Fail("This copy of LoopLab is damaged or was changed, so it cannot start.\n\nGet an original copy from the person who gave it to you."); return 1; }
        string edge = FindEdge();
        if (edge == null) { Fail("Microsoft Edge was not found. LoopLab opens in an Edge app window.\n\nInstall Microsoft Edge and try again."); return 1; }

        TcpListener listener = null; int port = 0;
        foreach (int p in Ports) {
            if (IsOurs(p)) { Open(edge, p); return 0; }            // LoopLab already running: just open another window
            try { listener = new TcpListener(IPAddress.Loopback, p); listener.Start(); port = p; break; }
            catch (SocketException) { listener = null; }
        }
        if (listener == null) { Fail("Could not open a local port for LoopLab (47815–47819 are all in use)."); return 1; }

        var server = new Thread(() => Serve(listener)); server.IsBackground = true; server.Start();
        Process win = Open(edge, port);
        if (win != null) { try { win.WaitForExit(); } catch (Exception) { } }
        // Edge can hand the window to an already-running instance of the same profile; keep serving while one is open.
        while (ProfileInUse()) Thread.Sleep(2000);
        listener.Stop();
        return 0;
    }

    // Reads the app into memory. False when the notice, the file properties or the archive are not the original ones.
    static bool Unpack()
    {
        try {
            Assembly me = Assembly.GetExecutingAssembly();
            string notice = ((AssemblyCopyrightAttribute)Attribute.GetCustomAttribute(me, typeof(AssemblyCopyrightAttribute))).Copyright;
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

    static string Profile() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LoopLab", "EdgeProfile"); }

    static Process Open(string edge, int port)
    {
        string args = "--app=http://127.0.0.1:" + port + "/ --user-data-dir=\"" + Profile() + "\" --no-first-run --no-default-browser-check --window-size=1440,900";
        try { return Process.Start(new ProcessStartInfo(edge, args) { UseShellExecute = false }); }
        catch (Exception e) { Fail("Could not start Microsoft Edge:\n" + e.Message); return null; }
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

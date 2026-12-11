// Copyright (c) 2026 Nour Mustafa. All rights reserved.
// LoopLab — Process Control Training & Simulation.
//
// The LoopLab wordmark for the launcher's loading screen and the installer, drawn from the same circles and lines as
// brand/looplab-logo-on-dark.svg and src/ui/logo.js (viewBox 0 16 454 112, stroke 10). Colours of the dark theme.
using System;
using System.Drawing;
using System.Drawing.Drawing2D;

static class Brand
{
    public static readonly Color Tile = Color.FromArgb(20, 25, 32), Ink = Color.FromArgb(228, 234, 241), Blue = Color.FromArgb(76, 158, 255);
    public const float W = 454f, Y0 = 16f, H = 112f;

    /// Draws the wordmark with its top-left corner (of the viewBox) at (x0, y0), scale s pixels per logo unit.
    public static void Wordmark(Graphics g, float x0, float y0, float s)
    {
        Func<float, float> X = v => x0 + v * s; Func<float, float> Y = v => y0 + (v - Y0) * s;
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
    }

    /// A point on the loop through the two o's, in logo units; u counts rounds (any real number). Round the first o (up
    /// first), along the signal line, round the second o (up first), and back: a figure eight.
    public static PointF OnLoop(double u)
    {
        const double R = 23, L = 34, C = 2 * Math.PI * R, T = 2 * C + 2 * L;
        double d = (u - Math.Floor(u)) * T;
        if (d < C) { double a = -d / R; return new PointF((float)(85 + R * Math.Cos(a)), (float)(72 + R * Math.Sin(a))); }
        d -= C; if (d < L) return new PointF((float)(108 + d), 72f);
        d -= L; if (d < C) { double a = Math.PI + d / R; return new PointF((float)(165 + R * Math.Cos(a)), (float)(72 + R * Math.Sin(a))); }
        d -= C; return new PointF((float)(142 - d), 72f);
    }

    /// The running dot with a short fading trail, at time t seconds (one round in cycle seconds).
    public static void Dot(Graphics g, float x0, float y0, float s, double t, double cycle)
    {
        double u = t / cycle;
        for (int i = 12; i >= 0; i--) {
            PointF p = OnLoop(u - i * 0.0055); float r = (i == 0 ? 6.5f : 5.5f - i * 0.3f) * s, a = i == 0 ? 1f : 0.55f * (1 - i / 13f);
            Color c = p.X < 108.5f ? Blue : Color.White;                                    // blue on the white o, white on the blue o and the line
            float px = x0 + p.X * s, py = y0 + (p.Y - Y0) * s;
            if (i == 0) using (var glow = new SolidBrush(Color.FromArgb(80, Blue))) g.FillEllipse(glow, px - 2 * r, py - 2 * r, 4 * r, 4 * r);
            using (var b = new SolidBrush(Color.FromArgb((int)(255 * a), c))) g.FillEllipse(b, px - r, py - r, 2 * r, 2 * r);
        }
    }
}

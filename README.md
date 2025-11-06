# Interactive Bézier Curve Physics (Improved)

This project contains a vanilla JavaScript + HTML Canvas implementation of an interactive cubic Bézier curve
that behaves like a springy rope. Improvements implemented:

- Frame-rate independent physics using `dt` from `performance.now()`
- Physics uses acceleration = -k*(x-target) - c*v (spring + viscous damping)
- Velocity clamping to avoid blowups on strong inputs
- Responsive canvas sizing and devicePixelRatio handling
- Solid iOS permission flow for Device Orientation / Motion
- Toggleable UI for tangents/control points/control lines and physics params
- Mouse fallback when gyroscope is not available / permission denied

## How to run locally

1. Unzip the project and serve it via a local server. For example:
   ```bash
   python3 -m http.server 8000
   ```
2. Open `http://<your-computer-ip>:8000` on your iPhone (same network) or `http://localhost:8000` on your desktop.
3. On iOS Safari, enable **Settings → Safari → Motion & Orientation Access** and press **Enable Gyro** to allow access.

## Files
- `index.html` — UI and layout
- `style.css` — basic styling
- `app.js` — main app logic (math, physics, input, render)

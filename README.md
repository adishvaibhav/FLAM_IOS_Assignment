# Interactive Bézier Curve (Assignment Submission)

This project implements a springy, rope-like cubic Bézier curve that reacts to device gyroscope (iOS) or mouse input.  
All math and physics are coded manually without animation/Bezier libraries.

---

## Math

Cubic Bézier with control points P₀,P₁,P₂,P₃:

B(t) = (1−t)³ P₀ + 3(1−t)² t P₁ + 3(1−t) t² P₂ + t³ P₃

The curve is rendered by sampling `t ∈ [0,1]` at small increments.

**Tangent (derivative):**

B'(t) = 3(1−t)²(P₁−P₀) + 6(1−t)t(P₂−P₁) + 3t²(P₃−P₂)

Tangents are normalized and drawn as short line segments at intervals along the curve.

---

## Physics Model

Two inner control points (**P₁, P₂**) are simulated with a simple **spring–damper** system toward targets:

a = −k (x − target) − c v

Discretization per frame `dt`:

- `v += a * dt`
- clamp `|v|` to a maximum for stability
- `x += v * dt`

This produces smooth, natural motion resembling a rope.

---

## Input Mapping

- **Gyroscope (iOS / Safari):** On tap of **Enable Gyro**, permission is requested.  
  Beta (pitch) and Gamma (roll) are normalized to [−1,1] and mapped to target offsets.  
  P₁ and P₂ receive opposing vertical signs and a slight lag on P₂ so the rope bends instead of translating in parallel.

- **Mouse (Web):** Cursor position maps to the targets. We apply opposing vertical offsets to P₁/P₂ (±60 px) to maintain curvature.

If gyro permission is unavailable/denied, the system automatically uses mouse input.

---

## Design Choices

- Manual math for Bézier sampling and derivatives.
- Frame-rate–independent integration (`dt`-based) with velocity clamp to avoid numerical blowups.
- Clean, high-contrast canvas with a subtle grid and visible control polygon/points.
- 60 FPS target.
- `vercel.json` includes a Permissions-Policy header to allow motion sensors when deployed over HTTPS.

---

## How to Run

Local:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

It is also hosted on vercel so you can access it here: [Bézier Curve Demo](https://flam-ios-assignment.vercel.app/)

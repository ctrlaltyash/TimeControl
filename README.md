# TimeControl

TimeControl is a cinematic countdown for dates worth waiting for. Set an event, choose its local date and exact time, and let the countdown run. Its animated mathematical background is inspired by the attached advection-diffusion research paper.

## Requirements

- Node.js 20.19+ or 22.12
- npm
- A browser with WebGL 2 for the procedural background

## Get started

Install dependencies and start the Vite development server:

```sh
npm install
npm run dev
```

Vite prints the local development URL after startup.

Create and preview a production build:

```sh
npm run build
npm run preview
```

## Features

- Event name, date, and local time selection to the second
- Live countdown calculated from the target timestamp, so refreshes do not accumulate timer drift
- Event persistence in browser local storage, with one-time migration of events saved by the previous app brand
- Responsive setup, countdown, and Field Notes views
- Animated completion state when the target time arrives
- Fullscreen, light/dark appearance, and optional synthesized ticking and arrival sounds
- Keyboard shortcuts and a Field Notes page explaining the visualization
- WebGL2 mathematical background with pointer interaction

## Controls

| Key | Action |
| --- | --- |
| `F` | Toggle fullscreen |
| `E` | Edit the current moment |
| `M` | Toggle ambient ticking |
| `S` | Toggle color mode |
| `?` | Open keyboard shortcuts |
| `Escape` | Close the shortcuts panel |

The header also provides buttons for fullscreen, color mode, sound, and Field Notes. Use **Edit Moment** during a countdown to change the event.

## Mathematical background

The background draws inspiration from [Kalepu, Y. (2026), *A Nonlinear Degenerate Advection-Diffusion Model for Crowd Instability and Stampede Risk Prediction*](https://doi.org/10.5281/zenodo.20362060). A low-resolution GPU density field evolves under a normalized form of the paper's conservative advection-diffusion-pressure equation. The field uses a harmonic potential for directional flow, density-dependent mobility, weak diffusion, and a smoothly activated nonlinear pressure term. Contours and streamlines are rendered from the evolving field.

Pointer movement adds a smoothed, localized perturbation to the potential, bending nearby flow and density. This cursor force is an interactive visual extension; it is not a term in the research paper. The display is a qualitative, dimensionless visualization and is not calibrated for real-world crowd or safety predictions.

Open **Field Notes** in the app for a short explanation of the equations and cursor interaction.

## Project structure

```text
src/
	App.tsx       Countdown workflow, controls, and Field Notes view
	MathField.tsx WebGL2 density simulation and procedural rendering
	index.css     Visual system, responsive layout, and animations
	main.tsx      React entry point
```

The project uses React and TypeScript with Vite, Tailwind CSS, Framer Motion, and Lucide icons. There is no backend; the active event is stored locally in the browser.
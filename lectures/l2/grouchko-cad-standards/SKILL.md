---
name: grouchko-cad-standards
description: Office drawing standard for Grouchko Structural Engineers. Use whenever you draw, edit, clean up or check anything in AutoCAD (through the AutoCAD tools) or write a DXF file for Grouchko - structural grids, columns, beams, slabs, dimensions, layers.
---

# Grouchko drawing standard (AutoCAD)

EXAMPLE STANDARD for the course - replace the layer list with the office's real one.

## Before drawing
- Units are millimetres. If the user gives a size without units, ask - never guess.
- Never work on an issued drawing. If the open drawing looks like an issued sheet (title block filled in, revision letter), stop and ask the user to open a copy.
- Never save over an existing file. Save as `<name>_claude.dwg`.
- If the request is unclear (number of bays, spacing, sizes), ask up to 3 short questions first.

## Layers
| Layer | Color | Use |
|---|---|---|
| S-AXIS | 1 (red), linetype CENTER | Grid axes and axis bubbles |
| S-COLUMN | 4 (cyan) | Columns |
| S-BEAM | 3 (green) | Beams |
| S-SLAB | 8 (gray) | Slab edges and openings |
| S-DIM | 2 (yellow) | Dimensions |
| S-TEXT | 7 (white) | Notes and labels |

Create a missing layer with these settings. Never put objects on layer 0.

## While drawing
- Axes: letters (A, B, C...) in one direction, numbers (1, 2, 3...) in the other.
- Dimension every bay between axes, plus one overall dimension per direction.
- Text height 2.5 mm at plot scale.

## After drawing - always
1. Look at the result (take a picture of the view if the tools allow it).
2. Count what you drew and compare with the request (e.g. "16 columns expected, 16 drawn").
3. Report in a short table: object type - count - layer - key sizes.
4. List anything you were unsure about or could not do.
5. Never write "checked" or "verified": the engineer checks the drawing.

---
*Drawn with Claude - checked by the engineer before use.*

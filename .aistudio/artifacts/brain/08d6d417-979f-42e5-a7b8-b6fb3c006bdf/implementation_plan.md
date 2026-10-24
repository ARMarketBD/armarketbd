# Profile Picture Dynamic Square Crop & Zoom Modal Implementation Plan

## Objective
Update the image upload cropper in `src/pages/CustomerDashboardPage.tsx` to provide a dynamic 1:1 square crop modal for any uploaded image shape (square, landscape, or portrait). Users can drag, drop, and zoom (0.5x to 3.0x scale) to position their picture inside the square frame with zero background borders or artificial side gaps. The cropped square result exports directly as a high-quality 400x400 Base64 image and syncs to the user profile database.

## User Review & Confirmed Strategy
- **Confirmed Requirement 1**: Opening an interactive Crop Modal with a fixed 1:1 square frame immediately upon selecting an image file.
- **Confirmed Requirement 2**: Full drag-and-drop panning and zoom scale controls (including zooming out down to 0.5x so the entire image fits within the square frame).
- **Confirmed Requirement 3**: Zero extra background borders or blur padding; the resulting cropped square image fits 100% seamlessly inside the avatar container.
- **Confirmed Requirement 4**: 100% preservation of platform Teal theme (`#008080`) and complete database persistence (`PUT /api/user/profile`).

## Component Architecture & Dynamic Crop Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                 DYNAMIC SQUARE CROP & ZOOM MODAL (z-[999999])               │
│                                                                             │
│  Header: "Adjust & Square Crop Profile Picture"                             │
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ FIXED SQUARE CROP FRAME (280px × 280px, 1:1 Aspect Ratio)             │  │
│  │ ┌───────────────────────────────────────────────────────────────────┐ │  │
│  │ │ [Interactive Image: Drag & Drop Position + Zoom Scale 0.5x-3.0x] │ │  │
│  │ └───────────────────────────────────────────────────────────────────┘ │  │
│  │ 3x3 Composition Grid Overlay                                          │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│  Zoom Level: [-] ───────○─────────────────────── [+]  (Scale: 0.5x - 3.0x)  │
│  [Reset Frame & Zoom]                                                       │
│                                                                             │
│  [Cancel]                                    [Apply & Save Square Crop]     │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Detailed Implementation Steps

### 1. Cropper Zoom Range Expansion (`src/pages/CustomerDashboardPage.tsx`)
- Expand `cropZoom` slider range from `0.5` to `3.0` (min: `0.5`, max: `3.0`, step: `0.05`).
- Allowing scale `< 1.0` enables users with large or wide non-square images to zoom out so the full original picture fits entirely inside the square frame.

### 2. Canvas Calculation & Zero-Background Export (`src/pages/CustomerDashboardPage.tsx`)
- In `handleApplyCrop`:
  - When cropping profile picture (`cropType === 'profile'`):
    - Target canvas size: `400 x 400 px`.
    - Fill background with white/transparent base, then draw scaled image using `cropZoom` and `cropPan` offset coordinates.
    - Export clean Base64 JPEG data URL (`canvas.toDataURL('image/jpeg', 0.95)`).
- Update `profilePhoto` state and submit `PUT /api/user/profile` with `{ avatar: croppedBase64 }`.
- Call `refreshUser()` to immediately update all avatar instances across the platform.

### 3. UI Touch & Mouse Panning Controls (`src/pages/CustomerDashboardPage.tsx`)
- Support smooth mouse dragging (`onMouseDown`, `onMouseMove`, `onMouseUp`) and mobile touch gestures (`onTouchStart`, `onTouchMove`, `onTouchEnd`).
- Ensure cursor states (`cursor-grab` / `cursor-grabbing`) provide clear visual feedback during dragging.

## Verification Checklist
- [ ] Selecting a non-square image immediately opens the 1:1 Square Crop Modal.
- [ ] Users can drag, drop, and zoom (0.5x to 3x) to align their photo inside the square frame.
- [ ] Zooming out allows fitting the entire non-square image inside the square frame without cutting edges.
- [ ] Clicking "Save & Apply" outputs a clean square Base64 image with zero unwanted background borders.
- [ ] Saved avatar persists across page refreshes and updates the customer profile database.
- [ ] Zero build or lint errors (`compile_applet`, `lint_applet`).

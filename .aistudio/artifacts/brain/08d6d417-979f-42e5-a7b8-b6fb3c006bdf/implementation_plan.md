# Implementation Plan - Enhanced Group Profile & Access Control

## Overview
This plan enhances the Community Groups Hub in the Customer Dashboard by adding custom group profile picture uploads and enabling read-only access for non-members. Users can now browse public group discussions before joining, but must join to participate.

## User Review & Critical Decisions
> [!IMPORTANT]
> - **Custom Group Avatars**: Users can upload a profile picture/logo when creating a group. This image will be displayed on group cards and in the group profile header.
> - **Read-Only Browsing**: Non-members can enter public groups and view all posts. Interaction (posting) is locked until they join.
> - **Join CTA**: A prominent "Join Group" button will be visible in the header for non-members, along with a notice in the composer area.

---

## 1. Backend Updates (`server/routes/userRoutes.ts`)
- Update `POST /api/user/groups` to accept and store `image_url` (Base64 encoded string from the frontend).
- Ensure the `newGroup` object persists the uploaded image.

## 2. Component Updates (`CustomerGroupsView.tsx`)

### A. Group Creation Modal
- Add a "Group Profile Picture / Banner" file upload field.
- Implement a FileReader to convert the selected image to a Base64 string for storage.
- If no image is uploaded, use the existing fallback (Generated initials with colored background).

### B. Group Card Enhancements
- Update both "Discover Public Groups" and "My Groups" card layouts to include the group profile picture/avatar (Facebook style).
- Ensure the card is clickable for non-members in the "Discover" tab to allow read-only access.

### C. Immersive Group Profile (Facebook Style)
- **Header**: Display the custom group image prominently.
- **Membership logic**:
  - Determine if the current user is a member of the `activeGroup`.
  - If NOT a member:
    - Hide/Lock the post composer box.
    - Show a soft notice: "Join this group to participate and share posts."
    - Show a prominent "Join Group" button in the top header banner.
  - If a member:
    - Show the full post composer and existing interaction UI.

### D. Default Data Enrichment
- Update `SUGGESTED_GROUPS` with high-quality placeholder images (Unsplash) to showcase the new card layout immediately.

## 3. Complete UI & Theme Protection
- Maintain exact primary Teal color token (`#008080`) across all new elements.
- Ensure the layout remains consistent with the existing dashboard design.

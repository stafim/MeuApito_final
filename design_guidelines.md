# Replay Arena - Design Guidelines

## Design Approach
**Reference-Based Design**: Drawing inspiration from Instagram's media-centric approach, Linear's minimalist interface, and Spotify's content organization. The design prioritizes fluid mobile interactions with clean visual hierarchy and modern sports aesthetics.

**Design Principles**:
- Mobile-first with seamless responsive scaling
- Content-first: replays and courts are the hero
- Gestural navigation patterns
- Minimal cognitive load with clear visual cues

## Typography
**Font Families**: 
- Primary: Inter (via Google Fonts CDN) - clean, modern, excellent readability
- Weights: 400 (Regular), 500 (Medium), 600 (Semi-Bold), 700 (Bold)

**Hierarchy**:
- Page Titles: text-2xl md:text-3xl font-bold
- Section Headers: text-xl font-semibold
- Card Titles: text-base font-medium
- Body Text: text-sm font-normal
- Metadata/Labels: text-xs font-medium uppercase tracking-wide
- Buttons: text-sm font-medium

## Layout & Spacing System
**Tailwind Units**: Use spacing primitives of 2, 4, 6, 8, 12, 16, 20, 24 for consistency
- Component padding: p-4 to p-6
- Section spacing: space-y-6 to space-y-8
- Card margins: gap-4 to gap-6 in grids
- Page padding: px-4 md:px-6 lg:px-8

**Container Strategy**:
- Mobile: Full-width with px-4 edge padding
- Desktop: max-w-7xl mx-auto with px-6

## Color Palette
**Base Colors**:
- Background: White/Light gray (#FAFAFA)
- Surface: White with subtle shadows
- Text Primary: Near-black (#1A1A1A)
- Text Secondary: Medium gray (#6B7280)

**Accent Colors**:
- Primary: Blue (#3B82F6) or Purple (#8B5CF6) - choose one consistently
- Hover States: Darker shade of primary
- Success: Green (#10B981)
- Destructive: Red (#EF4444)

## Component Library

### Authentication Screens
- Centered card layout with max-w-md
- Logo at top with mb-8
- Input fields with rounded-xl borders
- Primary button full-width with rounded-xl
- Social login buttons with provider icons
- "Create account" / "Sign in" link at bottom

### Court Cards (Home Screen)
- Grid: grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4
- Card structure: rounded-2xl overflow-hidden shadow-md
- Thumbnail: aspect-video object-cover
- Overlay gradient on thumbnail for text readability
- Court name: text-lg font-semibold overlaid on image (bottom-left with p-4)
- Location badge: text-xs with semi-transparent background

### Replay Cards
- Horizontal card on mobile: flex items-center gap-4
- Thumbnail: w-32 h-20 rounded-lg
- Content area: flex-1 with title, time range, date
- "Watch" button: icon + text, primary color
- Time display: text-xs text-gray-600 (e.g., "14:00 - 16:00")
- Date badge: absolute top-2 right-2 on thumbnail

### Filter Tabs
- Horizontal scroll on mobile: flex overflow-x-auto scrollbar-hide
- Tab buttons: px-4 py-2 rounded-full
- Active state: bg-primary text-white
- Inactive: bg-gray-100 text-gray-600
- Gap between tabs: gap-2

### Video Player
- Full-width aspect-video container
- Custom controls bar at bottom with rounded corners
- Play/pause, progress bar, time display, fullscreen icons
- Controls appear on tap/hover, auto-hide after 3s
- Metadata below player: court name, date, time range
- Action buttons row: "Save" (bookmark icon) + "Share" (share icon)

### Profile Screen
- Header with user avatar (rounded-full w-24 h-24), name, email
- Saved replays section with same card design as court replays
- Empty state: centered icon + "No saved replays yet" message

### Bottom Navigation Bar
- Fixed bottom with safe-area-inset-bottom
- 3 items: Home (grid icon), Courts (location icon), Profile (user icon)
- Active state: primary color + font-medium
- Inactive: gray-400
- Height: h-16 with centered icons and labels below

## Icons
**Library**: Heroicons (via CDN) - outline style for navigation, solid for active states
- Navigation: HomeIcon, MapPinIcon, UserIcon
- Actions: PlayIcon, BookmarkIcon, ShareIcon, FilterIcon
- UI: ChevronRightIcon, CalendarIcon, ClockIcon

## Images
**Court Thumbnails**: Landscape (16:9) photos of sports courts/facilities - vibrant, well-lit action shots
**Replay Thumbnails**: Frame captures from actual game footage - mid-action moments
**Profile Avatar**: User photos or default avatar icon
**Empty States**: Subtle illustration icons for "no replays" states

**Hero Image**: Not applicable - this is a utility-focused app prioritizing content over marketing heroes

## Responsive Behavior
- Mobile (< 768px): Single column, bottom nav, horizontal filters
- Tablet (768-1024px): 2-column grids, bottom nav persists
- Desktop (> 1024px): 3-column grids, consider sidebar nav option

## Interaction Patterns
- Pull-to-refresh on courts and replays lists
- Tap cards to navigate (entire card is clickable)
- Swipe gestures for filter navigation
- Loading states: skeleton screens with shimmer effect
- Toast notifications for save/share actions
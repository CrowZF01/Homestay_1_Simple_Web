<div align="center">

# 🏡 Acrolia Homestay — Web Application

  <p align="center">
    <strong>Modern, High-Performance Landing Page & Booking Showcase for Acrolia Homestay Malioboro, Jogjakarta</strong>
  </p>

  <p align="center">
    <a href="#key-features">Key Features</a> •
    <a href="#tech-stack">Tech Stack</a> •
    <a href="#getting-started">Getting Started</a> •
    <a href="#database-schema">Database Schema</a> •
    <a href="#project-structure">Project Structure</a>
  </p>

  <p align="center">
    <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5" />
    <img src="https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white" alt="CSS3" />
    <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript" />
    <img src="https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Responsive-Yes-brightgreen?style=for-the-badge" alt="Responsive" />
    <img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License" />
  </p>
</div>

---

## 📌 Overview

**Acrolia Homestay Web Application** is a premium, lightweight, and modern website crafted for **Acrolia Homestay**, located just a **1-minute walk from Malioboro & Beringharjo Market**, Yogyakarta.

Designed with elegant typography (*Cormorant Garamond* & *Plus Jakarta Sans*), rich micro-interactions, and a custom Supabase integration, this web application delivers an immersive showcase for potential guests seeking comfortable accommodations for families and groups (6–8 guests).

---

## ✨ Key Features

### 🌟 1. Dynamic Review System & Resilient Fallback
- **Supabase Integration**: Synchronizes verified guest reviews directly from a cloud PostgreSQL database (covering Google Reviews, Booking.com, and Airbnb).
- **Fault-Tolerant Architecture**: Automatically fallback to a curated local dataset (`FALLBACK_REVIEWS`) if Supabase is blocked by client-side adblockers or privacy shields (e.g., Brave Shields).

### 🎠 2. Hero Photo Slideshow
- Cross-fading slideshow with caption and photo counter.
- Auto-advances every 4s and pauses while hovered.

### 🖼️ 3. Interactive Space Switcher
- Numbered room list (Living room, Bedroom, Kitchen & dining, Garden, Mini gym) that swaps the large photo beside it.

### 📸 4. Category-Scoped Lightbox Gallery
- Photo grids per category (Bedrooms, Living room, Kitchen & dining, Bathrooms, Outdoor & gym) with jump links.
- Fullscreen lightbox with caption, counter, keyboard and swipe navigation, scoped to the category.

### 📱 5. Mobile-Native & Touch Optimized
- Fully responsive across desktop, tablet, and mobile breakpoints.
- Custom touch-swipe gesture support (`touchstart` / `touchend`) on review and image sliders.
- Animated mobile navigation drawer with custom toggle buttons.

### 📅 6. Live Availability Calendar
- Read-only: shows which nights are taken, merged from Booking.com, Airbnb and the owner's records. Nothing is booked or paid on the website.
- If a calendar can't be read, the page says so instead of showing booked dates as free.

### 📒 7. Owner's Guest Book (`/admin`)
- Mobile-first page in Indonesian, behind a login, with two views.
- **Calendar**: fills in automatically from Booking.com and Airbnb, view only. Dates are closed or changed in their apps.
- **Finances**: price, down payment and paid status per stay, entered by the owner. Stays from the calendar without a price are listed first. Month view with filters, year view, and a list of everything still missing a price or payment.
- Warns when a recorded stay can still be booked on both platforms, or when its dates differ from Airbnb.

### ⚡ 8. High Performance (60 FPS Native)
- Zero framework bloat (Vanilla JS & Modern CSS3).
- **Intersection Observer API** for scroll-triggered fade-in animations.

---

## 🛠️ Tech Stack

| Component | Technology | Description |
|---|---|---|
| **Frontend Core** | HTML5 / Vanilla CSS3 / ES6+ JavaScript | Lightweight, zero-dependency foundation |
| **Database** | [Supabase](https://supabase.com/) | Real-time PostgreSQL BaaS for dynamic guest reviews |
| **Typography** | [Google Fonts](https://fonts.google.com/) | *Cormorant Garamond* (Serif display) & *Plus Jakarta Sans* (Body) |
| **Icons & UI** | Custom SVG & CSS Utilities | Optimized vectors & glassmorphism aesthetic |

---

## 📁 Project Structure

```text
Homestay_1_Simple_Web/
├── admin/
│   └── index.html           # Owner's guest book
├── api/                     # Vercel Functions
│   ├── availability.js      # GET /api/availability: taken dates for guests
│   ├── owner-calendar.js    # GET /api/owner-calendar: dates per platform, owner only
│   ├── _sources.js          # Reads Booking.com, Airbnb and Supabase
│   └── _ical.js             # iCal parser and date merging
├── assets/                  # High-resolution media & image assets
├── connection/
│   └── supabase.js          # Supabase client setup & safe initialization
├── css/
│   ├── base.css             # Shared tokens, header, footer, buttons (all pages)
│   ├── main.css             # Home page (hero, amenities, rooms, location, reviews, booking)
│   ├── availability.css     # Availability calendar
│   ├── admin.css            # Owner's guest book
│   ├── gallery.css          # Gallery grids & lightbox
│   └── about.css            # About story, contact & map
├── js/
│   ├── main.js              # Home page carousel, review renderer, scroll observer
│   ├── availability.js      # Read-only calendar
│   ├── admin.js             # Owner's guest book
│   ├── gallery.js           # Category carousels & Lightbox modal controller
│   ├── about.js             # About page interactions
│   └── tilt.js              # 3D tilt for framed photos (mouse devices only)
├── pages/
│   ├── gallery.html         # Photo gallery page
│   ├── about.html           # Property info, amenities, and location guide
│   └── review.html          # Detailed review page
├── supabase/
│   └── owner.sql            # Tables and access rules for the guest book
├── tests/
│   ├── preview.js           # Local preview with sample dates
│   └── availability.test.js # node --test tests/availability.test.js
├── index.html               # Main landing page
└── README.md                # Project documentation
```

---

## 🗄️ Database Schema (Supabase)

The review showcase connects to a Supabase table named `reviews`. Below is the schema structure used by the app:

```sql
CREATE TABLE reviews (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  guest_name TEXT NOT NULL,
  guest_subtitle TEXT,
  platform TEXT CHECK (platform IN ('google', 'booking', 'airbnb')),
  platform_label TEXT NOT NULL,
  avatar_initial VARCHAR(5),
  review_short TEXT NOT NULL,
  review_full TEXT NOT NULL,
  display_order INT DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);
```

### Sample Data Insertion
```sql
INSERT INTO reviews (guest_name, guest_subtitle, platform, platform_label, avatar_initial, review_short, review_full, display_order)
VALUES 
  ('Felix', '4 reviews • 2 photos', 'google', 'Google 5.0 ★', 'F', 'This place is very affordable and cozy near Malioboro...', 'This place is very affordable and cozy near Malioboro...', 1),
  ('Hani', 'Airbnb Guest', 'airbnb', 'Airbnb 5.0 ★', 'H', 'The place is very strategic, very close to Malioboro...', 'The place is very strategic, very close to Malioboro...', 2);
```

---

## 🚀 Getting Started

Since this project uses pure HTML5/CSS3/JS, no build step or `npm install` is required!

### Option 1: Live Server (Recommended)
1. Clone the repository:
   ```bash
   git clone https://github.com/your-username/Homestay_1_Simple_Web.git
   cd Homestay_1_Simple_Web
   ```
2. Open with VS Code and start the **Live Server** extension on `index.html`.

### Option 2: Python Local HTTP Server
```bash
# Python 3
python -m http.server 8000
```
Then open your browser at `http://localhost:8000`.

---

## 🔒 Privacy Shield & Adblock Compatibility

Some browsers (like **Brave** or extensions like **uBlock Origin**) may restrict third-party API calls to Supabase. To maintain an uncompromised user experience, `js/main.js` incorporates a fail-safe fallback logic:

```javascript
try {
  const { data, error } = await supabaseClient.from('reviews').select('*');
  if (!error && data.length > 0) {
    reviews = data;
  }
} catch (err) {
  console.warn('Supabase fetch blocked/failed, switching to fallback reviews');
  reviews = FALLBACK_REVIEWS;
}
```

---

## ⚡ Keep Supabase Alive Automation

To prevent Supabase Free Tier projects from automatically pausing after 7 days of inactivity, a GitHub Actions workflow is configured at [.github/workflows/keep-alive.yml](file:///c:/Users/felix/OneDrive/Documents/GitHub/Homestay_1_Simple_Web/.github/workflows/keep-alive.yml).

- **Schedule**: Triggers automatically every 3 days (`cron: '0 0 */3 * *'`).
- **Manual Trigger**: Can be run manually from the GitHub Actions tab (`workflow_dispatch`).
- **Action**: Sends a lightweight GET request (`/rest/v1/reviews?select=id&limit=1`) to keep the Supabase database active.

---

## 📅 Availability Calendar Setup

The calendar links are private: anyone who has one can see the bookings. Keep them in Vercel, never in this repository.

| Environment variable | Where to get the link | Required |
|---|---|---|
| `ICAL_BOOKING` | Booking.com extranet > Calendar > Sync calendars > export link (choose booked **and closed** dates) | Yes |
| `ICAL_AIRBNB` | Airbnb > Calendar > Availability > Connect calendars > Connect to another website | Yes |

Add them in **Vercel > Project > Settings > Environment Variables**, then redeploy.

**Also connect Booking.com and Airbnb to each other.** The website only shows dates; that connection is what blocks them on the platforms. For offline guests the owner closes the dates in the Booking.com or Airbnb app, and they appear here automatically.

The merged result is cached for about 15 minutes. Each platform refreshes on its own schedule, so a new booking can take a few hours to appear.
`/api` runs on Vercel, not in Live Server. To see the calendar locally with made-up dates, run `node tests/preview.js` and open `http://localhost:4173`.

---

## 📒 Owner's Guest Book Setup

1. Supabase > **Authentication > Users > Add user > Create new user**: the owner's email and a strong password, with *Auto Confirm User* on.
2. Supabase > **SQL Editor**: paste [`supabase/owner.sql`](supabase/owner.sql), change the email near the bottom to the owner's, and run it. After later changes to that file, run it again; the email step is skipped once an owner exists.
3. Open `/admin` on the live site and log in.

Only accounts listed in the `owners` table can read or change anything; the website itself only receives the taken dates. To reset a password, use Supabase > Authentication > Users.

---

## 📍 Location & Contact

- **Property**: Acrolia Homestay Jogja
- **Location**: Near Malioboro Street & Beringharjo Market, Yogyakarta, Indonesia
- **Capacity**: 6–8 Guests (Family & Group Friendly)

---

## 📝 License

This project is licensed under the MIT License - feel free to use and adapt for your web projects.

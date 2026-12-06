# Application Architecture

```mermaid
flowchart LR
    subgraph External["External sources"]
        SSP["Karnataka State Scholarship Portal"]
        NSP["National Scholarship Portal"]
    end

    subgraph Refresh["Data refresh pipeline"]
        Update["scripts/update_official_listings.py"]
        Official["data/official-listings.json"]
    end

    subgraph Browser["Browser application"]
        UI["index.html\nDashboard, forms, results, modal"]
        App["app.js\nUI state and event handling"]
        Matcher["matcher.js\nEligibility matching"]
        Helpers["dashboard-helpers.js\nDeadlines, discovery, recommendations"]
        Curated["data/schemes.json\nCurated scheme catalogue"]
        Locale["locales/kn.json\nKannada translations"]
        BrowserState["In-memory browser state\nProfile, bookmarks, history, tracker"]
    end

    subgraph PWA["Offline support"]
        SW["sw.js\nService worker"]
        Cache["Browser Cache Storage\nApp shell and JSON data"]
    end

    SSP --> Update
    NSP --> Update
    Update -->|"Fetched, parsed, validated, and atomically replaced"| Official

    UI --> App
    App -->|"User profile"| Matcher
    Curated --> Matcher
    Matcher -->|"Possible scheme matches"| App

    Curated --> Helpers
    Official --> Helpers
    Helpers -->|"Recommendations, deadlines, discovery"| App

    Official -->|"Fetch with offline fallback"| App
    Curated -->|"Fetch on startup"| App
    Locale -->|"Fetch when Kannada is selected"| App

    App -->|"Render and update"| UI
    App -->|"Session-only application state"| BrowserState
    BrowserState -->|"Personalized dashboard state"| App

    SW -->|"Precache app shell"| Cache
    SW <-->|"Network-first fetch / cached fallback"| Cache
    SW -.->|"Controls page requests"| Browser
```

## Key Architectural Characteristics

- The application is a static, client-side PWA; there is no application backend or database.
- `index.html`, `style.css`, `app.js`, `matcher.js`, and `dashboard-helpers.js` form the browser UI and domain logic.
- The eligibility engine compares a student profile with curated records in `data/schemes.json`.
- Official listing refreshes run through `scripts/update_official_listings.py`, which scrapes the Karnataka SSP and National Scholarship Portal, validates minimum result counts, and updates `data/official-listings.json`.
- Official listings provide additional deadlines and announcements; they do not replace the curated eligibility data.
- Profile details, bookmarks, search history, document checklist state, and tracker entries remain in browser memory/session use and are not sent to a server.
- The service worker provides an app-shell cache, network-first fetching, and cached fallback behavior.

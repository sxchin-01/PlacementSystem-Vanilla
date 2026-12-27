# PlaceHub — Campus Placement Management System

A framework-free implementation of the existing [PlacementSystem](https://github.com/sanikapatil22/PlacementSystem) project. The original Next.js/React implementation is not modified.

## Technology

- **HTML5** for the document and native forms
- **CSS3** for the responsive interface
- **Vanilla JavaScript** for navigation, filtering, dialogs, charts and API requests
- **PHP 8.1+** for authentication, validation and database operations
- **SQLite through PHP PDO** for the existing DBMS requirements (a local database file; no standalone database server)

There is no Node.js, npm, React, Next.js, TypeScript, Tailwind, Composer, Laravel or external frontend package. There is no external database connection or API key.

## Run locally

On macOS, install PHP if it is not already available:

```bash
brew install php
php -v
php -m | grep -i sqlite
```

Start the project from its root folder:

```bash
php -S localhost:8000 -t public
```

Open [http://localhost:8000](http://localhost:8000). PHP automatically initializes the SQLite database and seeds it on the first request. Ensure the PDO SQLite extension is enabled and the `data/` directory is writable. The PHP development server is for local use.

On Windows with XAMPP, make the project accessible through your PHP installation and use PHP's built-in server from its root (or configure Apache's document root to the `public/` directory). Never serve the entire project root: the database and application code belong outside the public document root.

### Demo accounts

For local academic demonstrations only. All demo accounts use the password `PlaceHubDemo@123`.

| Role | Email |
|---|---|
| Admin | admin@placehub.edu |
| Student (Aarav) | student@placehub.edu |
| Student (Diya) | diya.patel@placehub.edu |
| Student (Rohan) | rohan.kulkarni@placehub.edu |

Quick-login buttons appear on the login screen. The initial dataset originates from the original project's committed demo seed; drive deadlines are calculated relative to the first installation date so the application flow remains demonstrable. No production Neon database contents or credentials were copied.

## Features

**Public website:** landing page, recruitment directory and filters, aggregate placement statistics, recruitment pipeline overview and project details.

**Student portal:** registration and login, dashboard, student profile, drive eligibility (CGPA, backlogs, branch, batch, deadline and duplicate check), application submission, application history and withdrawal of newly submitted applications, and personal analytics.

**Placement office:** dashboard, manage company drives including custom recruitment stages, student academic profile editing, individual/bulk application status updates, pipeline board, account activation, live analytics, and homepage headline settings.

**DBMS explorer:** run read-only SQLite SELECT queries on a snapshot of academic records; preset joins, grouping and aggregate queries; query result table and execution history. The snapshot does not include authentication credentials. The explorer is restricted to signed-in administrators.

## Project structure

```text
public/
  index.html            HTML entry point
  assets/style.css      Responsive styles, cards, navigation and charts
  assets/app.js         Vanilla JavaScript interface
  assets/logo.svg       Original project's logo
  api.php               JSON API and access control
app/
  database.php          PHP PDO connection, seed and data mappings
dbms/
  schema.sql            SQLite relational tables, views, constraints, indexes, triggers
  sample_queries.sql    Read-only academic queries
data/
  seed.json             Original demonstration dataset
  placehub.sqlite       Created on first run (Git ignored)
tests/
  smoke.php             PHP HTTP integration smoke test (optional)
```

## Database relationships

- A student account maps to exactly one student profile; an administrator account has no student profile.
- Students and company drives have a many-to-many relationship through applications, with a unique student–drive pair.
- Eligible departments and stage definitions reference company drives.
- Application stages and history track recruitment progression.
- SQL views provide student offer summaries, branch placement reports and joined application details.
- Database triggers enforce eligibility and update placement status when application stages change.

## Tests

Launch a fresh local PHP server in a disposable copy of this project. In another terminal, run:

```bash
php tests/smoke.php http://localhost:8000
```

The smoke test creates and removes a temporary drive, tests login/authorization, eligibility, duplicate application rejection, application history and analytics, and checks the read-only DBMS explorer. It uses the demo accounts. Do not run it against a production or real student database.

## Implementation notes

This is a feature-oriented vanilla rewrite, not a pixel-for-pixel copy of every React component. It keeps the core placement workflows, but simplifies animations and dashboards, uses CSS-native charts, and replaces the PostgreSQL-specific SQL, benchmarks and stored procedure implementation with local SQLite views and triggers. The original source remains the reference for the previous implementation.

For a real deployment, remove the public demo accounts, add institutional identity and academic verification, rate limiting, password recovery, administrative provisioning, HTTPS and production hosting. The local PHP server and demonstration accounts are not production infrastructure.

# Pennywise Expense Tracker

A responsive personal finance dashboard built with HTML, CSS, and vanilla JavaScript. Transactions, budgets, and preferences are stored locally in the browser; this project has no application backend.

## Run locally

Open `index.html` in a modern browser. Chart.js and Lucide icons are loaded from their public CDNs, so an internet connection is needed for charts and icons. Transaction entry, calculations, and browser storage work locally.

## Features

- Dashboard with lifetime totals, monthly cash flow, spending categories, recent activity, and a monthly budget preview.
- Transaction create, edit, delete, search, type/category/date filters, sorting by date, and pagination.
- Month-specific total budgets and category spending limits with 80% and 100% warnings.
- Category analytics, six-month trends, and data-based financial insights.
- CSV transaction export, monthly and yearly CSV reports, and validated JSON backup/restore.
- Light/dark theme and INR (default) plus additional currency formatting options.
- Responsive navigation and transaction cards on narrow screens.

## Privacy and storage

The app stores transactions, budgets, currency, and theme in `localStorage` on the current browser and device. Clearing browser site data removes the saved information. Use the JSON backup option before moving to another browser or device.

On the first launch, Pennywise adds clearly marked sample transactions to demonstrate the dashboard. Remove them at any time from **Settings > Remove demo data**.

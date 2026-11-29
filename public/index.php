<?php
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
?><!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="<?= e(csrf_token()) ?>">
  <title>Club Gear Room - Equipment Lending</title>
  <meta name="description" content="Student club equipment lending: inventory, reservations, approvals and returns.">
  <script>
    /* Apply the saved theme before first paint (non-sensitive preference only). */
    try { var t = localStorage.getItem("clubGear.theme"); if (t === "dark" || t === "light") document.documentElement.dataset.theme = t; } catch (e) {}
  </script>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>

  <header class="site-header">
    <div class="topline">
      <h1>Club Gear Room</h1>
      <div class="userbar">
        <span id="user-label" class="user-label" hidden></span>
        <button type="button" id="logout-btn" class="ghost" hidden>Log out</button>
        <button type="button" id="theme-toggle" class="ghost" aria-pressed="false">Dark mode</button>
      </div>
    </div>
    <p>Lend, track and check back in the equipment your student club shares.</p>
    <nav aria-label="Sections">
      <ul>
        <li><a href="#inventory">Inventory</a></li>
        <li data-auth="guest"><a href="#login">Log in</a></li>
        <li data-auth="user" hidden><a href="#reserve">Reserve</a></li>
        <li data-auth="user" hidden><a href="#requests">Reservations</a></li>
        <li data-auth="manager" hidden><a href="#return">Return</a></li>
      </ul>
    </nav>
  </header>

  <main id="main">
    <noscript><p class="empty">This app needs JavaScript to load data from the server.</p></noscript>

    <!-- Login (guests only) -->
    <section id="login" data-auth="guest" aria-labelledby="h-login">
      <h2 id="h-login">Log in</h2>
      <p class="muted">Log in to reserve equipment. Managers can also approve requests and check items back in.</p>
      <form id="login-form">
        <div class="field">
          <label for="l-email">Email</label>
          <input type="email" id="l-email" name="email" placeholder="manager@club.test" autocomplete="username" required aria-describedby="l-email-err">
          <p class="field-error" id="l-email-err"></p>
        </div>
        <div class="field">
          <label for="l-password">Password</label>
          <input type="password" id="l-password" name="password" placeholder="clubgear" autocomplete="current-password" required aria-describedby="l-password-err">
          <p class="field-error" id="l-password-err"></p>
        </div>
        <button type="submit">Log in</button>
        <p id="login-msg" class="msg" role="status" aria-live="polite"></p>
      </form>
    </section>

    <!-- 1. Inventory: browse + filter (loaded with Fetch) -->
    <section id="inventory" aria-labelledby="h-inventory">
      <h2 id="h-inventory">Inventory</h2>
      <form id="filter-form" class="row" role="search" aria-label="Filter inventory">
        <div class="field">
          <label for="search">Search by name or category</label>
          <input type="search" id="search" maxlength="60" placeholder="e.g. camera">
        </div>
        <div class="field">
          <label for="f-condition">Condition</label>
          <select id="f-condition">
            <option value="">All</option>
            <option>Good</option>
            <option>Fair</option>
            <option>Needs repair</option>
          </select>
        </div>
        <div class="field">
          <label for="f-status">Status</label>
          <select id="f-status">
            <option value="">All</option>
            <option>Available</option>
            <option>Reserved</option>
            <option>In use</option>
            <option>Under repair</option>
          </select>
        </div>
      </form>
      <p id="inventory-count" class="muted" aria-live="polite"></p>
      <div id="inventory-state" class="state" role="status" aria-live="polite" hidden></div>
      <ul id="inventory-list" class="cards"></ul>
    </section>

    <!-- 2. Reserve: create / edit (logged in) -->
    <section id="reserve" data-auth="user" aria-labelledby="h-reserve" hidden>
      <h2 id="h-reserve">Reserve equipment</h2>
      <form id="reserve-form">
        <p id="edit-banner" class="edit-banner" hidden>Editing your reservation. Save your changes or cancel the edit.</p>
        <div class="field">
          <label for="r-item">Item</label>
          <select id="r-item" name="item" required aria-describedby="r-item-err"></select>
          <p class="field-error" id="r-item-err"></p>
        </div>
        <div class="row">
          <div class="field">
            <label for="r-start">From</label>
            <input type="date" id="r-start" name="start" required aria-describedby="r-start-err">
            <p class="field-error" id="r-start-err"></p>
          </div>
          <div class="field">
            <label for="r-end">To</label>
            <input type="date" id="r-end" name="end" required aria-describedby="r-end-err">
            <p class="field-error" id="r-end-err"></p>
          </div>
        </div>
        <div class="field">
          <label for="r-purpose">Purpose</label>
          <textarea id="r-purpose" name="purpose" rows="2" required minlength="5" maxlength="200" aria-describedby="r-purpose-err"></textarea>
          <p class="field-error" id="r-purpose-err"></p>
        </div>
        <div class="actions">
          <button type="submit" id="reserve-submit">Request reservation</button>
          <button type="button" id="edit-cancel" class="ghost" hidden>Cancel edit</button>
        </div>
        <p id="reserve-msg" class="msg" role="status" aria-live="polite"></p>
      </form>
    </section>

    <!-- 3. Reservations: list, edit, cancel, approve / reject -->
    <section id="requests" data-auth="user" aria-labelledby="h-requests" hidden>
      <h2 id="h-requests">Reservations</h2>
      <p id="requests-intro" class="muted"></p>
      <p id="request-msg" class="msg" role="status" aria-live="polite"></p>
      <div id="requests-state" class="state" role="status" aria-live="polite" hidden></div>
      <ul id="request-list" class="requests"></ul>
    </section>

    <!-- 4. Return: managers only -->
    <section id="return" data-auth="manager" aria-labelledby="h-return" hidden>
      <h2 id="h-return">Return equipment</h2>
      <form id="return-form">
        <div class="field">
          <label for="ret-res">Approved booking</label>
          <select id="ret-res" required aria-describedby="ret-res-err"></select>
          <p class="field-error" id="ret-res-err"></p>
        </div>
        <fieldset>
          <legend>Return checklist</legend>
          <label class="check"><input type="checkbox" name="check"> All parts and cables are present</label>
          <label class="check"><input type="checkbox" name="check"> Item is clean</label>
          <label class="check"><input type="checkbox" name="check"> Item powers on and works</label>
          <label class="check"><input type="checkbox" name="check"> No visible damage</label>
        </fieldset>
        <div class="field">
          <label for="ret-cond">Condition after return</label>
          <select id="ret-cond" required aria-describedby="ret-cond-err">
            <option value="">Choose a condition</option>
            <option>Good</option>
            <option>Fair</option>
            <option>Needs repair</option>
          </select>
          <p class="field-error" id="ret-cond-err"></p>
        </div>
        <button type="submit">Check item in</button>
        <p id="return-msg" class="msg" role="status" aria-live="polite"></p>
      </form>
    </section>
  </main>

  <footer>
    <p>Idea #22, Student Club Equipment Lending. PHP + SQLite on the server; the browser talks to it with Fetch.</p>
  </footer>

  <script src="app.js"></script>
</body>
</html>

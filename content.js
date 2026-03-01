// Codeforces Rating Delta Extension
// Adds a "Δ Rating" column to Codeforces contest standings pages.
(function () {
  'use strict';

  var MARKER_CLASS = 'cf-delta-injected';
  var CACHE_PREFIX = 'cf_rating_delta_';
  var LOG_PREFIX = '[CF Rating Delta]';

  // ─── Extract contest ID from the current URL ───
  function getContestId() {
    var m = window.location.pathname.match(/\/(contest|gym)\/(\d+)/);
    return m ? m[2] : null;
  }

  // ─── Fetch rating changes from the CF API, with sessionStorage caching ───
  async function fetchRatingChanges(contestId) {
    var cacheKey = CACHE_PREFIX + contestId;

    // Try cache first
    try {
      var cached = sessionStorage.getItem(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch (_) {
      sessionStorage.removeItem(cacheKey);
    }

    try {
      var res = await fetch(
        'https://codeforces.com/api/contest.ratingChanges?contestId=' + contestId
      );

      if (!res.ok) {
        console.warn(LOG_PREFIX, 'HTTP error', res.status);
        return null;
      }

      var json = await res.json();

      if (json.status !== 'OK') {
        // Contest is unrated, hasn't ended, or another API error
        console.warn(LOG_PREFIX, json.comment || 'API returned non-OK status');
        return null;
      }

      // Build a case-insensitive lookup map: handle -> { delta, oldRating, newRating }
      var map = {};
      for (var i = 0; i < json.result.length; i++) {
        var entry = json.result[i];
        map[entry.handle.toLowerCase()] = {
          delta: entry.newRating - entry.oldRating,
          oldRating: entry.oldRating,
          newRating: entry.newRating
        };
      }

      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(map));
      } catch (_) {
        // sessionStorage full - proceed without caching
      }

      return map;
    } catch (err) {
      console.error(LOG_PREFIX, 'Fetch failed:', err);
      return null;
    }
  }

  // ─── Find the column index at which to insert (after Penalty / Time) ───
  function findInsertIndex(headerRow) {
    var ths = headerRow.querySelectorAll('th');
    for (var i = 0; i < ths.length; i++) {
      var text = ths[i].textContent.trim().toLowerCase();
      // Codeforces uses "Penalty" (ICPC-style) or "Time" (time-based scoring)
      if (text === 'penalty' || text === 'time') {
        return i + 1; // insert AFTER this column
      }
    }
    // Fallback: position 4 (after # | Who | = | Penalty)
    return Math.min(4, ths.length);
  }

  // ─── Extract a user handle from a standings row ───
  // Works for rated users (a.rated-user), unrated users, and plain profile links.
  function extractHandle(row) {
    var link = row.querySelector('td a[href*="/profile/"]');
    if (!link) return null;

    // Parse handle from the href (more reliable than text content)
    var m = link.getAttribute('href').match(/\/profile\/([^/?#]+)/);
    if (m) return decodeURIComponent(m[1]);

    return link.textContent.trim() || null;
  }

  // ─── Insert a cell element into a row at a given child index ───
  function insertCellAt(row, index, cell) {
    if (index < row.children.length) {
      row.insertBefore(cell, row.children[index]);
    } else {
      row.appendChild(cell);
    }
  }

  // ─── Build a <td> populated with the rating delta for a handle ───
  function buildDeltaCell(handle, ratingMap) {
    var td = document.createElement('td');
    td.className = 'cf-delta-cell';

    var data = handle && ratingMap ? ratingMap[handle.toLowerCase()] : null;

    if (!data) {
      td.textContent = '\u2014'; // em dash
      td.classList.add('cf-delta-neutral');
      return td;
    }

    // Tooltip showing old -> new rating
    td.title = data.oldRating + ' \u2192 ' + data.newRating;

    if (data.delta > 0) {
      td.textContent = '+' + data.delta;
      td.classList.add('cf-delta-positive');
    } else if (data.delta < 0) {
      td.textContent = String(data.delta);
      td.classList.add('cf-delta-negative');
    } else {
      td.textContent = '0';
      td.classList.add('cf-delta-neutral');
    }

    return td;
  }

  // ─── Main injection: add the Delta Rating column to the standings table ───
  function injectColumn(ratingMap) {
    var table = document.querySelector('table.standings');
    if (!table || table.classList.contains(MARKER_CLASS)) return;

    var rows = table.querySelectorAll('tr');
    if (rows.length < 2) return;

    // Locate the header row (first row containing <th> elements)
    var headerRow = null;
    var headerIdx = -1;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].querySelector('th')) {
        headerRow = rows[i];
        headerIdx = i;
        break;
      }
    }
    if (!headerRow) return;

    var insertIdx = findInsertIndex(headerRow);

    // Mark the table to prevent duplicate injection on re-observation
    table.classList.add(MARKER_CLASS);

    // -- Insert header cell --
    var th = document.createElement('th');
    th.className = 'top cf-delta-header';
    th.textContent = '\u0394 Rating';
    insertCellAt(headerRow, insertIdx, th);

    // -- Process every other row --
    for (var r = 0; r < rows.length; r++) {
      if (r === headerIdx) continue;

      var row = rows[r];
      var handle = extractHandle(row);

      if (handle !== null) {
        // User row - show the rating delta
        insertCellAt(row, insertIdx, buildDeltaCell(handle, ratingMap));
      } else if (row.querySelector('td')) {
        // Non-user row (footer, pagination, separators)
        // Expand any colspan cell instead of adding a new cell
        var cells = row.querySelectorAll('td');
        var adjusted = false;
        for (var c = 0; c < cells.length; c++) {
          if (cells[c].colSpan > 1) {
            cells[c].colSpan += 1;
            adjusted = true;
            break;
          }
        }
        if (!adjusted) {
          // No colspan - add an empty cell to preserve alignment
          insertCellAt(row, insertIdx, document.createElement('td'));
        }
      }
      // Rows with only <th> (secondary header rows) are skipped naturally
    }

    console.log(LOG_PREFIX, 'Column injected');
  }

  // ─── Simple debounce helper ───
  function debounce(fn, ms) {
    var timer;
    return function () {
      clearTimeout(timer);
      timer = setTimeout(fn, ms);
    };
  }

  // ─── Entry point ───
  async function main() {
    var contestId = getContestId();
    if (!contestId) return;

    console.log(LOG_PREFIX, 'Detected contest', contestId);

    var ratingMap = await fetchRatingChanges(contestId);

    if (!ratingMap) {
      console.log(LOG_PREFIX, 'No rating data (contest may be unrated or still running)');
    }

    // Initial injection (ratingMap may be null - column shows em-dash for every user)
    injectColumn(ratingMap);

    // Observe the standings container for AJAX-driven page changes (pagination, filters)
    var container =
      document.querySelector('.datatable') ||
      document.querySelector('.standings');

    if (container) {
      var debouncedInject = debounce(function () {
        var tbl = document.querySelector('table.standings');
        if (tbl && !tbl.classList.contains(MARKER_CLASS)) {
          injectColumn(ratingMap);
        }
      }, 300);

      new MutationObserver(debouncedInject).observe(container, {
        childList: true,
        subtree: true
      });
    }
  }

  main();
})();

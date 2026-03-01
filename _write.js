const fs = require('fs');

const content = `// Codeforces Rating Delta Extension
// Removes the * column and replaces it with a rich Delta Rating column
// showing: +18 (1274 \\u2192 1292) with CF-tier-colored ratings.
(function () {
  'use strict';

  var MARKER = 'cf-delta-injected';
  var CACHE_PREFIX = 'cf_rating_delta_';
  var LOG = '[CF Rating Delta]';

  // Rating color tiers (official Codeforces colors)
  function getRatingColor(rating) {
    if (rating >= 2400) return '#ff0000';
    if (rating >= 2100) return '#ff8c00';
    if (rating >= 1900) return '#aa00aa';
    if (rating >= 1600) return '#0000ff';
    if (rating >= 1400) return '#03a89e';
    if (rating >= 1200) return '#008000';
    return '#808080';
  }

  function getContestId() {
    var m = window.location.pathname.match(/\\/(contest|gym)\\/(\\d+)/);
    return m ? m[2] : null;
  }

  async function fetchRatingChanges(contestId) {
    var cacheKey = CACHE_PREFIX + contestId;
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
        console.warn(LOG, 'HTTP error', res.status);
        return null;
      }
      var json = await res.json();
      if (json.status !== 'OK') {
        console.warn(LOG, json.comment || 'API returned non-OK status');
        return null;
      }
      var map = {};
      for (var i = 0; i < json.result.length; i++) {
        var e = json.result[i];
        map[e.handle.toLowerCase()] = {
          delta: e.newRating - e.oldRating,
          oldRating: e.oldRating,
          newRating: e.newRating
        };
      }
      try { sessionStorage.setItem(cacheKey, JSON.stringify(map)); } catch (_) {}
      return map;
    } catch (err) {
      console.error(LOG, 'Fetch failed:', err);
      return null;
    }
  }

  function findColumnByText(headerRow, text) {
    for (var i = 0; i < headerRow.children.length; i++) {
      if (headerRow.children[i].textContent.trim() === text) return i;
    }
    return -1;
  }

  function extractHandle(row) {
    var link = row.querySelector('td a[href*="/profile/"]');
    if (!link) return null;
    var m = link.getAttribute('href').match(/\\/profile\\/([^/?#]+)/);
    if (m) return decodeURIComponent(m[1]);
    return link.textContent.trim() || null;
  }

  function insertCellAt(row, index, cell) {
    if (index < row.children.length) {
      row.insertBefore(cell, row.children[index]);
    } else {
      row.appendChild(cell);
    }
  }

  function buildDeltaCell(handle, ratingMap) {
    var td = document.createElement('td');
    td.className = 'cf-delta-cell';
    var data = handle && ratingMap ? ratingMap[handle.toLowerCase()] : null;

    if (!data) {
      td.textContent = '\\u2014';
      td.classList.add('cf-delta-unavailable');
      return td;
    }

    td.title = data.oldRating + ' \\u2192 ' + data.newRating;

    // Delta value span: +18 or -14
    var deltaSpan = document.createElement('span');
    deltaSpan.className = 'cf-delta-value';
    if (data.delta > 0) {
      deltaSpan.textContent = '+' + data.delta;
      deltaSpan.classList.add('cf-delta-positive');
    } else if (data.delta < 0) {
      deltaSpan.textContent = String(data.delta);
      deltaSpan.classList.add('cf-delta-negative');
    } else {
      deltaSpan.textContent = '0';
      deltaSpan.classList.add('cf-delta-zero');
    }
    td.appendChild(deltaSpan);

    // Ratings span: (1274 -> 1292) with colored values
    var wrap = document.createElement('span');
    wrap.className = 'cf-delta-ratings';
    wrap.appendChild(document.createTextNode(' ('));

    var oldSpan = document.createElement('span');
    oldSpan.className = 'cf-delta-old';
    oldSpan.textContent = String(data.oldRating);
    oldSpan.style.color = getRatingColor(data.oldRating);
    oldSpan.style.fontWeight = 'bold';
    wrap.appendChild(oldSpan);

    wrap.appendChild(document.createTextNode(' \\u2192 '));

    var newSpan = document.createElement('span');
    newSpan.className = 'cf-delta-new';
    newSpan.textContent = String(data.newRating);
    newSpan.style.color = getRatingColor(data.newRating);
    newSpan.style.fontWeight = 'bold';
    wrap.appendChild(newSpan);

    wrap.appendChild(document.createTextNode(')'));
    td.appendChild(wrap);

    return td;
  }

  function modifyTable(ratingMap) {
    var table = document.querySelector('table.standings');
    if (!table || table.classList.contains(MARKER)) return;

    var rows = table.querySelectorAll('tr');
    if (rows.length < 2) return;

    // Find header row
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

    // Locate the * column and the = column
    var starIdx = findColumnByText(headerRow, '*');
    var eqIdx = findColumnByText(headerRow, '=');
    var removingStar = starIdx !== -1;

    // Determine insertion position
    var insertIdx;
    if (removingStar) {
      insertIdx = starIdx; // replace * at its position
    } else if (eqIdx !== -1) {
      insertIdx = eqIdx + 1; // after = column
    } else {
      insertIdx = Math.min(3, headerRow.children.length);
    }

    // Prevent duplicate injection
    table.classList.add(MARKER);

    // Header: remove * and insert Delta Rating
    if (removingStar) {
      headerRow.removeChild(headerRow.children[starIdx]);
    }
    var th = document.createElement('th');
    th.className = 'top cf-delta-header';
    th.textContent = '\\u0394 Rating';
    insertCellAt(headerRow, insertIdx, th);

    // Process all other rows
    for (var r = 0; r < rows.length; r++) {
      if (r === headerIdx) continue;
      var row = rows[r];
      var handle = extractHandle(row);

      if (handle !== null) {
        // User row: remove * cell, insert delta cell
        if (removingStar && starIdx < row.children.length) {
          row.removeChild(row.children[starIdx]);
        }
        insertCellAt(row, insertIdx, buildDeltaCell(handle, ratingMap));

      } else if (row.querySelector('td')) {
        // Non-user row (footer, pagination, separator)
        if (removingStar) {
          // Removing 1 + adding 1 = net zero for colspan rows.
          // For rows with individual cells, swap the old cell for an empty one.
          if (starIdx < row.children.length && row.children[starIdx].colSpan <= 1) {
            row.removeChild(row.children[starIdx]);
            insertCellAt(row, insertIdx, document.createElement('td'));
          }
        } else {
          // Pure column addition: expand a colspan or add an empty cell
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
            insertCellAt(row, insertIdx, document.createElement('td'));
          }
        }
      }
    }

    console.log(LOG, 'Table modified');
  }

  function debounce(fn, ms) {
    var timer;
    return function () {
      clearTimeout(timer);
      timer = setTimeout(fn, ms);
    };
  }

  async function main() {
    var contestId = getContestId();
    if (!contestId) return;

    console.log(LOG, 'Detected contest', contestId);

    var ratingMap = await fetchRatingChanges(contestId);
    if (!ratingMap) {
      console.log(LOG, 'No rating data (contest may be unrated or still running)');
    }

    // Initial table modification
    modifyTable(ratingMap);

    // Observe for AJAX page changes (pagination, filters)
    var container =
      document.querySelector('.datatable') ||
      document.querySelector('.standings');

    if (container) {
      var recheck = debounce(function () {
        var tbl = document.querySelector('table.standings');
        if (tbl && !tbl.classList.contains(MARKER)) {
          modifyTable(ratingMap);
        }
      }, 300);

      new MutationObserver(recheck).observe(container, {
        childList: true,
        subtree: true
      });
    }
  }

  main();
})();
`;

fs.writeFileSync('c:/Users/HPW/Desktop/codeforces-rating-delta/content.js', content);
console.log('content.js written successfully');

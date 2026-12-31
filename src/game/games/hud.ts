import { formatScore, scoreUnitLabel, type Sport } from './events';
import type { LeaderboardEntry } from '../net';
import './games.css';

export const sports: Sport[] = ['Bowling', 'Archery', 'Skiing'];

export function icon(id: string) {
  return '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
}

const symbols = `<svg width="0" height="0" aria-hidden="true"><defs>
<symbol id="Archery" viewBox="0 0 24 24"><circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="M11 13 21 3m-4 4V3l3-2v3h3l-2 3z"/></symbol>
<symbol id="Bowling" viewBox="0 0 24 24"><path d="M6 21c-4-6 2-10 1-14C5 1 12 1 10 7q-.7 2 .5 4M7 9h3"/><circle cx="16" cy="16" r="6"/><path d="M14 14h.1M17 13h.1M16 16h.1"/></symbol>
<symbol id="Skiing" viewBox="0 0 24 24"><circle cx="16" cy="4" r="2"/><path d="M2 14l17 8 3-1M8 16l6-3-6-3 4-4 5 4 4-1M3 7l14 3"/></symbol>
<symbol id="doorIcon" viewBox="0 0 24 24"><path d="M5 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M13 12h.01"/></symbol>
<symbol id="windIcon" viewBox="0 0 24 24"><path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5"/></symbol>
<symbol id="boardIcon" viewBox="0 0 24 24"><path d="M6 3h12v5c0 4-2.5 7-6 7S6 12 6 8zM6 5H2c0 5 2 6 5 6m11-6h4c0 5-2 6-5 6m-5 4v5m-4 1h8"/></symbol>
</defs></svg>`;

export function createVenueHud() {
  const ui = document.createElement('section');
  ui.id = 'venueHud';
  ui.hidden = true;
  ui.setAttribute('aria-label', 'Village activity controls');
  ui.innerHTML =
    symbols +
    `
  <div id="vField"></div>
  <nav id="vStations" aria-label="Travel to a sport">
    ${(['Bowling', 'Skiing', 'Archery'] as const).map((s) => '<button data-sport="' + s + '" aria-label="' + s + '">' + icon(s) + '<span>' + s + '</span></button>').join('')}
    <button id="vCup" aria-label="Northstar Cup">${icon('boardIcon')}<span>Cup</span></button>
  </nav>
  <div id="vSocial" hidden>
    <button id="vTalk" aria-label="Chat" title="Chat (Enter)"><svg viewBox="0 0 24 24"><path d="M5 17a8 8 0 0 1-2-6C3 6 7 3 12 3s9 3 9 8-4 8-9 8H9l-5 3zM8 9h8M8 13h5"/></svg></button>
    <button id="vWave" aria-label="Wave" title="Wave (E)">${icon('hand')}</button>
    <div id="vPairActions" hidden><span id="vNear"></span>
      <button id="vfive" title="High five (H)" aria-label="High five">${icon('fiveIcon')}</button>
      <button id="vhug" title="Hug (G)" aria-label="Hug">${icon('hugIcon')}</button>
      <button id="vdance" title="Dance (J)" aria-label="Dance">${icon('danceIcon')}</button>
      <button id="vtwirl" title="Twirl (K)" aria-label="Twirl">${icon('twirlIcon')}</button>
    </div>
  </div>
  <form id="vChat" hidden><input id="vMessage" aria-label="Park message" maxlength="90" placeholder="Say something…" autocomplete="off"><button class="vPrimary">Send</button><button id="vCancelChat" type="button" aria-label="Cancel">${icon('close')}</button></form>
  <div id="vInvite" hidden><span id="vInvitation"></span><button id="vAccept" class="vPrimary">Accept</button><button id="vDecline" aria-label="Decline">${icon('close')}</button></div>
  <div class="vTop">
    <div class="vTopLeft">
      <button id="vStepBack" hidden aria-label="Step back" title="Step back to walk around (Esc)">${icon('doorIcon')}<span>Step back</span></button>
      <button id="vVillage" aria-label="Return to village" title="Village (Esc)">${icon('doorIcon')}</button><div id="vPlace" class="vPill"></div>
    </div>
    <div id="vScorePill" class="vPill" hidden>
      <span id="vProgress"></span>
      <strong id="vPrimary"></strong>
      <small id="vSecondary" hidden></small>
    </div>
    <div class="vTopRight">
      <div id="vWind" class="vPill" hidden>
        <span id="vWindArrow">→</span>
        <span id="vWindText">Calm</span>
      </div>
      <button id="vBoardBtn" class="vIconBtn" title="Village Leaderboard" aria-label="Leaderboard">${icon('boardIcon')}</button>
      <button id="vSound" class="vIconBtn" title="Sound (M)" aria-label="Sound"></button>
    </div>
  </div>

  <button id="vTogether" hidden title="Play together (P)">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1M16 5a3.5 3.5 0 0 1 0 6.6m2 3a5 5 0 0 1 4 5"/></svg>
    <span id="vTogetherLabel">Play together</span>
  </button>
  <aside id="vStandings" hidden aria-label="Live standings"><strong id="vTurn"></strong><div id="vLiveRows" class="vRows"></div></aside>
  <div id="vCount" hidden role="status"></div>
  <div id="vTable" hidden>
    <article role="dialog" aria-modal="true" aria-labelledby="vTableTitle">
      <div class="vEmblem">✦ &nbsp; Northstar Games &nbsp; ✦</div>
      <h2 id="vTableTitle"></h2>
      <p id="vRules"></p>
      <div id="vRoster" class="vRows" aria-live="polite"></div>
      <p id="vWaiting" role="status"></p>
      <div id="vMatchChoices" hidden class="vModalActions"></div>
      <div class="vModalActions">
        <button id="vLeaveMatch" class="vSecondary">Leave</button>
        <button id="vMatchSwitch" hidden>Switch sport</button>
        <button id="vStartMatch" class="vPrimary">Start match</button>
      </div>
    </article>
  </div>
  <div id="vNote" role="status" hidden></div>

  <div id="vTouchStick" hidden><i></i></div>
  <button id="vJumpBtn" hidden aria-label="Jump">${icon('jumpIcon')}</button>

  <button id="vPrompt" hidden></button>

  <button id="vBoost" hidden>Boost</button>
  <div id="vRack" hidden><div id="vPins" aria-label="Pin deck"></div><i></i><b></b></div>
  <div id="vBalls" hidden><button title="Ember Fastball" aria-label="Ember Fastball">1</button><button title="Frost Spinner" aria-label="Frost Spinner">2</button><button title="Ironwood Crusher" aria-label="Ironwood Crusher">3</button></div>
  <div id="vHelp" hidden>
    <div id="vTactics" hidden></div>
    <div id="vPower" hidden><i></i></div>
    <span id="vHintText"></span>
  </div>

  <div id="vModal" hidden>
    <article role="dialog" aria-modal="true" aria-labelledby="vModalTitle">
      <div class="vModalIcon" id="vModalIcon"></div>
      <h2 id="vModalTitle"></h2>
      <p id="vModalSub" class="vModalSub"></p>
      <div class="vNameRow">
        <label for="vNameInput">Your name on the board</label>
        <input id="vNameInput" type="text" maxlength="22" autocomplete="off" placeholder="Your name" />
      </div>
      <div id="vChoices" hidden class="vModalActions"></div>
      <div id="vLeaderboard"  class="vLeaderboard"></div>
      <div class="vModalActions">
        <button id="vWalkDoor" class="vSecondary">Back to Door</button>
        <button id="vExitVillage" class="vSecondary">${icon('doorIcon')} Exit to Village</button>
        <button id="vSwitch" class="vSecondary">Switch sport</button>
        <button id="vPlayAgain"  class="vPrimary">Play Again</button>
      </div>
    </article>
  </div>
  `;
  document.body.append(ui);
  return ui;
}

export function renderLeaderboardRows(
  container: HTMLElement,
  sport: Sport,
  entries: LeaderboardEntry[],
  selfName: string,
) {
  const subtitle = scoreUnitLabel(sport);
  if (!entries.length) {
    container.innerHTML = `<div class="vBoardHead"><span>${sport} Board</span><small>${subtitle}</small></div><p class="vEmpty">No scores on the chalkboard yet. Set the first village record!</p>`;
    return;
  }
  const rows = entries
    .slice(0, 8)
    .map((e, i) => {
      const rank = i === 0 ? '1st' : i === 1 ? '2nd' : i === 2 ? '3rd' : `${i + 1}th`;
      const isSelf = e.name === selfName;
      const safeName = e.name.replace(/[<>&"]/g, '');
      return `<div class="vBoardRow${isSelf ? ' self' : ''}${i === 0 ? ' leader' : ''}">
        <span class="vRank">${rank}</span>
        <span class="vPlayer">${safeName}</span>
        <strong>${formatScore(sport, e.score)}</strong>
      </div>`;
    })
    .join('');
  container.innerHTML = `<div class="vBoardHead"><span>${sport} Board</span><small>${subtitle}</small></div>${rows}`;
}

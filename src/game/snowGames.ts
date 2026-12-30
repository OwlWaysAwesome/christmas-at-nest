import * as T from 'three';
import type { Actor } from './cast';
import type { createNestNetwork, SocialMessage } from './net';
import type { AudioModule } from '../world/types';
import { timing, type SnowRound, type SnowGameKind } from '../../server/snowGames.mjs';
import { element as el } from './controls';
import { rangeTime } from './range/climate';
import { arena, piggyback, ropeTemplate, landingSnow } from './snowGamePoses';
import './snowGames.css';

type Hooks = {
  local: () => Actor;
  peer: (id: string) => Actor | undefined;
  ready: () => boolean;
  offer: (kind: SnowGameKind) => void;
  viewAngle: () => number;
  start: (r: SnowRound, joining: boolean) => boolean;
  stop: () => void;
  toast: (text: string) => void;
};
type Match = {
  state: SnowRound;
  rope?: T.Group;
  snow?: T.InstancedMesh;
  score: number;
  landed: boolean;
};
const teams = ['Red', 'Blue'];
const button = (id: string) => el<HTMLButtonElement>(id);
function label(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

export function snowGames(
  parent: T.Group,
  net: ReturnType<typeof createNestNetwork>,
  audio: AudioModule,
  h: Hooks,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const rounds = new Map<number, Match>();
  let mine: SnowRound | undefined;
  let template: T.Group | undefined;
  let effort = -1,
    joinToken = 0,
    pendingJoin = 0,
    localTeam = 0;
  let confirmed = '';
  const actor = (id: string) => (id === net.selfId ? h.local() : h.peer(id));
  const hud = el('hud'),
    choices = el('snowChoices'),
    play = button('playTogether');
  const panel = el('snowMatch'),
    leave = button('leaveSnow'),
    act = button('snowEffort'),
    join = button('joinTug');
  const meter = el('snowTiming'),
    needle = el('snowNeedle'),
    flag = el('snowBalance'),
    score = el('snowScore');
  const status = el('snowStatus');
  function menu(show: boolean) {
    choices.hidden = !show;
    play.setAttribute('aria-expanded', String(show));
  }
  play.onclick = () => menu(choices.hidden);
  function shortcut() {
    if (joinToken) return join.click();
    if (play.hidden || el('npcActions').hidden) return;
    menu(choices.hidden);
    if (!choices.hidden) button('piggyback').focus();
  }
  choices.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) return;
    e.preventDefault();
    e.stopPropagation();
    const buttons = Array.from(choices.querySelectorAll('button'));
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const direction = e.code === 'ArrowLeft' || e.shiftKey ? -1 : 1;
    buttons[(index + direction + buttons.length) % buttons.length].focus();
  };
  for (const kind of ['piggyback', 'wrestle', 'tug'] as const)
    button(kind).onclick = () => {
      menu(false);
      h.offer(kind);
    };
  document.addEventListener('pointerdown', (e) => {
    if (
      !choices.hidden &&
      e.target instanceof Element &&
      !e.target.closest('#snowChoices,#playTogether')
    )
      menu(false);
  });
  join.onclick = () => {
    if (joinToken && h.ready()) {
      pendingJoin = joinToken;
      net.sendSocial({ phase: 'joinTug', token: joinToken });
    }
    join.blur();
  };
  function press() {
    if (!mine || mine.finished || !mine.beats) return;
    const { beat } = timing(rangeTime(), mine.starts);
    if (beat < 0 || beat >= mine.beats || effort === beat) return;
    effort = beat;
    confirmed = '…';
    net.sendSocial({ phase: 'effort', token: mine.token, beat });
    act.blur();
  }
  act.onclick = press;
  function remove(token: number, reason: string) {
    const r = rounds.get(token);
    if (!r) return;
    r.rope?.removeFromParent();
    r.snow?.removeFromParent();
    r.snow?.dispose();
    rounds.delete(token);
    if (mine?.token !== token) return;
    const a = h.local(),
      p = a.root.position;
    // Return each contestant to their own starting patch. A rider stays by the carrier.
    const origin = mine.members.find((m) => m.id === net.selfId)!.origin;
    const mount = mine.kind === 'piggyback';
    a.step(0, mount ? p.x : origin.x, mount ? p.z : origin.z, a.root.rotation.y, 0, true);
    a.shade.visible = a.penumbra.visible = true;
    mine = undefined;
    panel.hidden = true;
    delete hud.dataset.snowGame;
    delete hud.dataset.carrier;
    h.stop();
    if (reason !== 'done') h.toast(mount ? 'Back on foot' : 'Match ended');
  }
  function cancel() {
    if (!mine) return;
    net.sendSocial({ phase: 'cancel', token: mine.token });
    remove(mine.token, 'cancel');
  }
  leave.onclick = cancel;
  function receive(msg: Extract<SocialMessage, { phase: 'round' | 'effort' | 'roundEnd' }>) {
    if (msg.phase === 'roundEnd') return remove(msg.token, msg.reason);
    if (msg.phase === 'effort') {
      if (mine?.token === msg.token && effort === msg.beat) {
        confirmed = msg.power === 3 ? 'Perfect!' : 'Good';
        audio.cue(msg.power === 3 ? 'bell' : 'snowLand');
      }
      return;
    }
    const member = msg.members.find((m) => m.id === net.selfId);
    if (member && mine?.token !== msg.token) {
      const joining = msg.token === pendingJoin;
      pendingJoin = 0;
      if (!h.start(msg, joining)) {
        net.sendSocial({ phase: 'cancel', token: msg.token });
        return;
      }
      effort = -1;
      localTeam = member.team;
      el('snowTeam').dataset.team = teams[localTeam];
      hud.dataset.snowGame = msg.kind;
      panel.hidden = false;
      const ride = msg.kind === 'piggyback';
      if (ride && !member.team) hud.dataset.carrier = '';
      leave.textContent = ride ? (member.team ? 'Hop off' : 'Set down') : 'Leave';
      const action = msg.kind === 'tug' ? 'Pull' : 'Push';
      act.textContent = matchMedia('(pointer: fine)').matches ? action + ' (Space)' : action;
      score.hidden = ride;
      menu(false);
      audio.cue(ride ? 'jump' : 'wave');
    }
    let match = rounds.get(msg.token);
    if (!match) {
      match = { state: msg, landed: false, score: msg.score };
      rounds.set(msg.token, match);
    }
    match.state = msg;
    if (member) {
      mine = msg;
      if (msg.finished && msg.kind === 'piggyback') {
        delete hud.dataset.carrier;
        leave.textContent = 'Get up';
      }
      if (msg.finished) audio.cue(msg.score * (localTeam ? -1 : 1) > 0 ? 'win' : 'rush');
    }
  }
  function readout(r: SnowRound, now: number) {
    const ride = r.kind === 'piggyback',
      tug = r.kind === 'tug';
    const { beat, phase, power } = timing(now, r.starts);
    const live = !ride && !r.finished && beat >= 0 && beat < r.beats;
    if (meter.hidden === live) meter.hidden = act.hidden = !live;
    if (ride) {
      label(
        status,
        r.finished
          ? 'Whoops!'
          : r.warning
            ? localTeam
              ? 'Hold on!'
              : 'Slow down!'
            : localTeam
              ? 'Piggyback ride'
              : 'Carrying a friend',
      );
      return;
    }
    const red = r.members.filter((m) => m.team === 0).length;
    const team = teams[localTeam];
    const reversed = Math.sin(r.yaw - h.viewAngle()) < 0;
    const teamSize = localTeam ? r.members.length - red : red;
    label(
      el('snowTeam'),
      tug
        ? team + ' team · ' + teamSize + ' vs ' + (r.members.length - teamSize)
        : 'Snow wrestling · ' + team,
    );
    flag.parentElement!.style.transform = reversed ? 'scaleX(-1)' : '';

    flag.style.transform =
      'translateX(' + -T.MathUtils.clamp(r.score / (tug ? 110 : 90), -1, 1) * 72 + 'px)';
    if (r.finished) {
      const winner = r.score > 0 ? 0 : 1;
      label(
        status,
        !r.score
          ? 'A draw!'
          : tug
            ? teams[winner] + ' wins!'
            : winner === localTeam
              ? 'You win!'
              : 'Into the snow!',
      );
    } else if (beat < 0) {
      label(status, 'Aim for gold · ' + Math.ceil((r.starts - now) / 1000));
    } else if (live) {
      needle.style.transform = 'translateX(' + (phase - 0.5) * 148 + 'px)';
      act.classList.toggle('gold', power === 3 && effort !== beat);
      act.disabled = effort === beat;
      label(
        status,
        (effort === beat ? confirmed : 'Aim for gold') + ' · ' + (beat + 1) + '/' + r.beats,
      );
    } else label(status, 'Last push!');
  }
  function landing(m: Match, now: number, d: number) {
    const r = m.state;
    if (r.finished && now - r.finished > 910) {
      if (!m.landed && d < 14) audio.cue('snowLand');
      m.landed = true;
      if (!reduced.matches) m.snow = landingSnow(parent, m.snow, r, actor, now);
    }
  }
  function update(dt: number) {
    const now = rangeTime(),
      p = h.local().root.position;
    if (!choices.hidden && (el('npcActions').hidden || play.hidden)) menu(false);
    joinToken = 0;
    for (const m of rounds.values()) {
      const r = m.state;
      if (r.kind === 'piggyback') {
        const carrier = actor(r.members[0].id),
          rider = actor(r.members[1].id);
        if (carrier?.root.visible && rider?.root.visible)
          piggyback(carrier, rider, r, now, reduced.matches);
        if (carrier?.root.visible) landing(m, now, p.distanceTo(carrier.root.position));
        continue;
      }
      const d = Math.hypot(r.center.x - p.x, r.center.z - p.z);
      if (
        !mine &&
        r.kind === 'tug' &&
        d <= 6.8 &&
        now < r.starts &&
        r.members.length < 6 &&
        h.ready()
      )
        joinToken = r.token;
      const visible = d < 44 && r.members.some((member) => actor(member.id)?.root.visible);
      if (!visible) {
        if (m.rope) m.rope.visible = false;
        if (m.snow) m.snow.visible = false;
        continue;
      }
      if (r.kind === 'tug' && !m.rope) {
        template ??= ropeTemplate();
        m.rope = template.clone();
        parent.add(m.rope);
      }
      const { beat, phase } = timing(now, r.starts);
      const pulse = beat < 0 || reduced.matches ? 0 : Math.sin(phase * Math.PI) ** 4;
      m.score = T.MathUtils.damp(m.score, r.score, 8, dt);
      arena(r, actor, m.rope, now, pulse, m.score, reduced.matches);
      landing(m, now, d);
    }
    if (join.hidden === Boolean(joinToken)) join.hidden = !joinToken;
    if (joinToken)
      label(
        join,
        'Join tug · ' + Math.ceil((rounds.get(joinToken)!.state.starts - now) / 1000) + 's',
      );
    if (mine) readout(mine, now);
  }
  return {
    receive,
    update,
    cancel,
    press,
    menu,
    shortcut,
    get active() {
      return mine;
    },
    get carrier() {
      return mine?.kind === 'piggyback' && !mine.finished && localTeam === 0;
    },
    get menuOpen() {
      return !choices.hidden;
    },
    participating(id: string) {
      return mine?.members.some((m) => m.id === id);
    },
    reset() {
      pendingJoin = 0;
      for (const key of rounds.keys()) remove(key, 'left');
    },
  };
}

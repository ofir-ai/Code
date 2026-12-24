import type { CreateScreens } from '../shared/ui';

/** Placeholder menus; replaced by the campaign workstream. */
export const createScreens: CreateScreens = (host, missions, _progress, handlers) => {
  const show = (html: string) => { host.innerHTML = `<div style="padding:40px">${html}</div>`; };
  const on = (sel: string, fn: () => void) => host.querySelector(sel)?.addEventListener('click', fn);
  return {
    get visible() { return host.childElementCount > 0; },
    showMainMenu() { show('<h1>Backyard Front</h1><button id="go">Play</button>'); on('#go', () => handlers.openMission(1)); },
    showMissionSelect() { this.showMainMenu(); },
    showBriefing(m) { show(`<h1>${m.title}</h1><button id="go">Start</button>`); on('#go', () => handlers.startMission(m.id)); },
    showPause() { show('<h1>Paused</h1><button id="go">Resume</button>'); on('#go', () => handlers.resume()); },
    showResult(r) { show(`<h1>${r.outcome}</h1>`); },
    showCampaignComplete() { show(`<h1>${missions.length} missions done</h1>`); },
    hide() { host.innerHTML = ''; },
  };
};

import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/900.css';
import '@fontsource/barlow-condensed/900-italic.css';
import '@fontsource/barlow-condensed/800-italic.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/permanent-marker/400.css';
import './ui/styles.css';
import { App } from './game/App';
import { nav } from './ui/common';
import { quickPlay } from './ui/screens';
import { mainMenu } from './ui/hub';
import { settingsScreen } from './ui/settings';
import { statsScreen } from './ui/stats';
import { maybeShowWhatsNew } from './ui/whatsNew';
import { syncNativeSave } from './core/native';
import { customiseScreen } from './ui/customise';
import { storeScreen } from './ui/shop';
import { moreScreen } from './ui/more';
import { trainingScreen } from './modes/Training';
import { tournamentSetup } from './modes/Tournament';
import { careerHub } from './modes/Career';
import { freeKicksScreen } from './modes/FreeKicks';
import { missionsScreen } from './ui/missions';
import { runTutorial } from './modes/Tutorial';
import { Missions } from './modes/Missions';
import { Season } from './modes/Season';
import { seasonScreen } from './ui/season';
import { nationScreen } from './ui/nation';
import { localSetup } from './modes/Local';

import { isTouchDevice, applyOrientation } from './core/device';
import { Store } from './core/Store';
import { profileScreen } from './ui/profile';
import { Monetization } from './monetization/Monetization';
import { CharacterAsset } from './player/CharacterAsset';
import { Boot } from './core/boot';
import footballerUrl from './assets/footballer.glb?url';

Boot.begin();
if (Monetization.available) document.documentElement.classList.add('native-app');
if (isTouchDevice()) document.documentElement.classList.add('touch');
window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') document.documentElement.classList.add('touch'); }, { capture: true });
void applyOrientation(Store.settings.orientation);

// Home-screen app: cache the game so it opens and plays offline (only on a real website, not file:// or the native app).
// This runs before the first await: the page's load event fires while start-up is still awaiting (top-level await
// doesn't hold it back), so a listener added after the awaits missed it and the worker was never registered.
if ('serviceWorker' in navigator && location.protocol === 'https:' && !Monetization.available) {
  const registerWorker = () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); };
  if (document.readyState === 'complete') registerWorker();
  else window.addEventListener('load', registerWorker, { once: true });
}
// no pinch-zoom / double-tap zoom on iOS (which ignores user-scalable=no)
document.addEventListener('gesturestart', (e) => e.preventDefault());

// let the start-up screen paint before the heavy work, so its spinner is already turning
await new Promise<void>((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 120); });
// iPhone app: restore the save from the app's own storage if iOS cleared the web storage
const restored = await syncNativeSave();
// the last start never reached the menu (on phones: out of memory): start lighter this time
Boot.lightenIfLastFailed();
// the detailed player model (rigged glTF): every player is made from it, so it loads before the game starts.
// If it cannot load, the game keeps its classic players.
CharacterAsset.enabled = Store.settings.players !== 'classic';
if (CharacterAsset.enabled) {
  Boot.step('Loading players', 0.12);
  await CharacterAsset.load(footballerUrl);
}
Boot.step('Setting up graphics', 0.45);
let app: App;
try { app = new App(); } catch (e) { Boot.fail(e); throw e; }
nav.menu = () => mainMenu(app);
nav.quick = () => quickPlay(app);
nav.tournament = () => tournamentSetup(app);
nav.career = () => careerHub(app);
nav.training = () => trainingScreen(app);
nav.customise = (back, tab, start) => customiseScreen(app, back, tab, start);
nav.settings = () => settingsScreen(app);
nav.freeKicks = () => freeKicksScreen(app);
nav.missions = () => missionsScreen(app);
nav.tutorial = () => void runTutorial(app);
nav.season = () => seasonScreen(app);
nav.nation = (back, first) => nationScreen(app, back ?? (() => nav.menu()), first);
nav.local = () => localSetup(app);
nav.stats = (back, tab) => statsScreen(app, back ?? (() => nav.menu()), tab);
nav.store = (focus) => storeScreen(app, focus);
nav.more = () => moreScreen(app);
nav.profile = () => profileScreen(app);
Missions.onComplete((m) => app.toast(`Mission complete: ${m.title} · collect it in Missions`));
Season.setPremiumSource((season) => Monetization.passFor(season), () => Monetization.storeKnown);
Season.init();
Season.onNotice((n) => {
  if (n.type === 'tier') app.toast(`Season Pass: tier ${n.tier} reached! Collect your reward`);
  else if (n.type === 'challenge') app.toast(`${n.weekly ? 'Weekly' : 'Daily'} challenge complete: ${n.text} · +${n.sp} Season XP`);
  else if (n.type === 'carry') app.toast(`Premium Pass: ${n.claimed} premium rewards from ${n.name} were collected for you`);
  else app.toast(`${n.name} has started!${n.claimed ? ` ${n.claimed} rewards from last season were collected for you.` : ''}`);
});
Monetization.onChange(() => Season.sync());

app.boot((text, p) => Boot.step(text, p)).then(() => {
  nav.menu();
  Boot.done();
  void Monetization.init();
  if (Store.recovered || restored) app.toast('Your save was recovered');
  if (Boot.notice) app.toast(Boot.notice, 10000);
  setTimeout(maybeShowWhatsNew, 600);
}).catch((e) => {
  console.error(e);
  Boot.fail(e);
});
(window as any).__app = app;
(window as any).__chars = CharacterAsset;


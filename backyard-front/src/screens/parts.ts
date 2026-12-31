import { campaignOf, missionNumber } from '../shared/campaign';
import { h, svg } from './dom';

/**
 * The kit parts, one per mission, drawn in a 100 x 80 box: the ant campaign
 * here, the one against the Tan army in FRONT below. Classes:
 * a/b/c are surfaces, l is a raised line. On the sprue they are all one colour
 * of plastic; a finished part is painted.
 */
const PARTS: string[] = [
  // 1 sandbox bucket
  `<path class="l" d="M27 25C29 4 71 4 73 25" fill="none"/><path class="a" d="M29 28h42l-6 45H35z"/><rect class="b" x="24" y="21" width="52" height="10" rx="3"/><path class="l" d="M41 40l2 24M59 40l-2 24" fill="none"/>`,
  // 2 flowerpot
  `<path class="c" d="M50 32C48 18 34 12 27 13c0 11 10 18 23 19zM50 32c0-16 14-26 25-25 1 14-9 24-25 25z"/><path class="l" d="M50 40V22" fill="none"/><path class="a" d="M32 44h36l-5 30H37z"/><rect class="b" x="27" y="34" width="46" height="12" rx="2"/>`,
  // 3 stepping stones
  `<path class="a" d="M4 62c0-9 9-13 19-12 10 0 16 5 15 12-1 8-9 11-18 11S4 69 4 62z"/><path class="b" d="M31 41c0-8 9-12 20-11 11 0 17 5 16 12-1 8-10 11-19 10-9 0-17-4-17-11z"/><path class="a" d="M62 20c0-8 8-12 17-11 10 0 16 5 15 11-1 8-9 10-17 10S62 27 62 20z"/><path class="l" d="M13 61l9-4 8 4M42 41l8-5 8 4M72 19l8-3 6 4" fill="none"/>`,
  // 4 garden hose
  `<path class="a" d="M46 12a30 30 0 100 60 30 30 0 000-60zm0 14a16 16 0 110 32 16 16 0 010-32z" fill-rule="evenodd"/><path class="l" d="M46 19a23 23 0 100 46 23 23 0 000-46z" fill="none"/><path class="a" d="M46 60h34v12H46z"/><path class="b" d="M78 57h8l10-3v24l-10-3h-8z"/>`,
  // 5 toy blocks
  `<rect class="a" x="16" y="44" width="30" height="30" rx="2"/><rect class="b" x="54" y="44" width="30" height="30" rx="2"/><rect class="c" x="35" y="12" width="30" height="30" rx="2"/><path class="l" d="M23 51h16v16H23zM61 51l16 16M77 51L61 67M50 19l9 16H41z" fill="none"/>`,
  // 6 garden bench
  `<rect class="a" x="8" y="10" width="84" height="9" rx="2"/><rect class="a" x="8" y="23" width="84" height="9" rx="2"/><rect class="b" x="4" y="42" width="92" height="9" rx="2"/><path class="c" d="M14 8h7v66h-7zM79 8h7v66h-7z"/><path class="l" d="M21 60h58" fill="none"/>`,
  // 7 tall grass
  `<path class="a" d="M46 76C44 48 46 26 56 4c2 24-1 48 0 72z"/><path class="b" d="M34 76C33 54 26 36 12 24c4 20 10 34 12 52zM66 76c0-22 8-38 24-50-6 18-12 32-13 50z"/><path class="c" d="M22 76C20 64 14 56 4 52c4 10 7 16 8 24zM78 76c2-10 8-18 18-22-4 10-6 16-7 22zM38 76c-1-16-1-28-6-40 10 10 15 24 15 40z"/>`,
  // 8 sprinkler
  `<path class="a" d="M43 40h14v24H43z"/><path class="b" d="M26 64h48l6 10H20z"/><path class="a" d="M24 30h52v8H24z"/><circle class="b" cx="50" cy="34" r="8"/><path class="l" d="M22 26C16 14 10 12 4 16M78 26c6-12 12-14 18-10M34 22C32 10 26 5 20 4M66 22c2-12 8-17 14-18" fill="none"/>`,
  // 9 compost: apple core
  `<path class="b" d="M30 14c12-6 28-6 40 0-3 12-12 16-12 26s9 15 12 26c-12 7-28 7-40 0 3-11 12-16 12-26s-9-14-12-26z"/><path class="a" d="M26 12c14-9 34-9 48 0-1 5-3 8-6 11-10-5-26-5-36 0-3-3-5-6-6-11zM26 68c1-4 3-8 6-11 10 5 26 5 36 0 3 3 5 7 6 11-14 9-34 9-48 0z"/><path class="c" d="M50 32c4 4 4 10 0 15-4-5-4-11 0-15z"/><path class="l" d="M50 8c0-4 2-6 5-7" fill="none"/>`,
  // 10 stranded soldier, waving
  `<ellipse class="b" cx="50" cy="72" rx="26" ry="6"/><path class="a" d="M40 70l4-24-2-16 6-4h8l5 5 9-19 6 3-9 24-7 4-2 9 8 18h-8l-8-15-3 15z"/><circle class="a" cx="51" cy="19" r="7"/><path class="b" d="M41 18a10 10 0 0120 0h3v3H38v-3z"/><path class="c" d="M28 32l16-2v5l-16 3z"/>`,
  // 11 planter box
  `<path class="c" d="M16 40c-6-14 6-22 12-14 2-14 18-14 18-1 8-9 20-2 16 8 8-8 24-2 18 8z"/><rect class="a" x="8" y="40" width="84" height="26" rx="2"/><path class="b" d="M4 38h92v8H4zM14 66h10v8H14zM76 66h10v8H76z"/><path class="l" d="M8 56h84" fill="none"/>`,
  // 12 light post
  `<path class="c" d="M36 30L12 74h76L64 30z"/><path class="a" d="M46 28h8v46h-8z"/><path class="b" d="M34 12h32l-5 18H39z"/><path class="a" d="M38 6h24v6H38zM36 72h28v5H36z"/><path class="l" d="M44 16v10M56 16v10" fill="none"/>`,
  // 13 anthill
  `<path class="a" d="M4 74c12-6 20-20 28-38 3-7 10-9 18-9s15 2 18 9c8 18 16 32 28 38z"/><ellipse class="c" cx="50" cy="34" rx="13" ry="6"/><path class="b" d="M34 58a5 5 0 0110-2 6 5 0 0112 0 5 5 0 0110 2 5 5 0 01-10 2 6 5 0 01-12 0 5 5 0 01-10-2z"/><path class="l" d="M42 62l-4 7M50 63v7M58 62l4 7M36 54l-6-5M64 54l6-5" fill="none"/>`,
  // 14 outpost under siege
  `<path class="b" d="M52 8l28 9-28 9z"/><path class="c" d="M48 6h5v38h-5z"/><path class="a" d="M8 60h26v14H8zM37 60h26v14H37zM66 60h26v14H66zM22 44h26v14H22zM52 44h26v14H52z"/><path class="l" d="M14 67h12M44 67h12M73 67h12M29 51h12M59 51h12" fill="none"/>`,
  // 15 nest gate
  `<path class="a" d="M6 76V46C6 20 26 4 50 4s44 16 44 42v30H74V48c0-14-10-24-24-24S26 34 26 48v28z"/><path class="b" d="M38 48c0-9 5-14 12-14s12 5 12 14-5 14-12 14-12-5-12-14z"/><path class="c" d="M42 58c-8 3-9 11-2 17l4-3c-3-4-2-7 3-10zM58 58c8 3 9 11 2 17l-4-3c3-4 2-7-3-10z"/><path class="l" d="M44 36l-6-8M56 36l6-8M16 44c1-14 10-24 20-28" fill="none"/>`,
  // 16 bench lamp over a sleeping ant
  `<path class="b" d="M22 70h30v6H22z"/><path class="c" d="M34 70h6V38l22-20 5 5-21 19v28z"/><path class="a" d="M56 14l18-8 20 26-30 14z"/><path class="c" d="M70 40l12-6c3 5 1 10-3 12s-8-1-9-6z"/><path class="l" d="M76 54l4 18M88 48l10 16M66 56l-6 14" fill="none"/>`,
  // 17 lawn mower
  `<path class="c" d="M4 10l5-4 28 38-5 4z"/><path class="a" d="M24 44c2-10 8-14 20-14h30c12 0 18 8 18 22v8H24z"/><path class="b" d="M46 14h26v16H46zM52 8h14v6H52z"/><circle class="c" cx="36" cy="62" r="13"/><circle class="c" cx="82" cy="64" r="11"/><circle class="b" cx="36" cy="62" r="5"/><circle class="b" cx="82" cy="64" r="4"/><path class="l" d="M50 19h18M50 24h18" fill="none"/>`,
  // 18 lantern going down on a rope
  `<path class="b" d="M8 4h84v8H8z"/><path class="l" d="M50 12v14" fill="none"/><path class="b" d="M38 30c0-6 24-6 24 0l6 8H32zM32 68h36v8H32z"/><path class="c" d="M36 38h28v30H36z"/><path class="a" d="M50 42c6 8 8 11 8 16a8 8 0 01-16 0c0-5 2-8 8-16z"/><path class="l" d="M36 38v30M64 38v30M10 14c4 10 2 18 6 28M90 14c-4 12 0 20-5 30" fill="none"/>`,
  // 19 spore cap
  `<path class="b" d="M42 46h16l5 30H37z"/><path class="a" d="M8 46C8 20 26 6 50 6s42 14 42 40c0 5-14 8-42 8S8 51 8 46z"/><circle class="c" cx="34" cy="24" r="6"/><circle class="c" cx="60" cy="18" r="5"/><circle class="c" cx="74" cy="34" r="7"/><circle class="c" cx="48" cy="38" r="6"/><circle class="c" cx="21" cy="40" r="4"/><path class="l" d="M20 64l-6-4M80 62l7-5M26 74l-9 1M75 73l9 1" fill="none"/>`,
  // 20 sunrise over the hedge
  `<path class="c" d="M50 14a28 28 0 0128 28v6H22v-6a28 28 0 0128-28z"/><path class="l" d="M50 8V1M27 17l-6-6M73 17l6-6M15 38H6M85 38h9" fill="none"/><path class="a" d="M4 76V54c0-8 10-12 15-6 3-9 16-9 19 0 4-8 18-8 22 0 4-9 17-9 20 0 6-5 16-1 16 7v21z"/><path class="b" d="M4 66h92v10H4z"/>`,
  // 21 two helmets, one mould
  `<path class="a" d="M4 40C4 20 14 10 27 10s22 9 23 26l4 6H4z"/><path class="b" d="M96 66c0-20-10-30-23-30S51 45 50 62l-4 6h50z"/><path class="c" d="M12 42h26l-3 12H15zM62 68h26l-3 9H65z"/><path class="l" d="M8 34h38M54 60h38M27 10v-5M73 36v-5M14 20c3-3 6-5 10-5M60 46c3-3 6-5 10-5" fill="none"/>`,
  // 22 a slipper above a snap-cap mine
  `<path class="a" d="M8 30c0-10 8-14 20-12l26 4c16 2 36 4 38 14 1 7-6 10-14 10H20C12 46 8 40 8 30z"/><path class="b" d="M10 42h80c3 0 4 8-1 8H14c-5 0-7-8-4-8z"/><path class="c" d="M46 22c14 1 32 4 38 9-10 6-30 5-40 1-3-3-2-8 2-10z"/><path class="b" d="M34 74l4-9h24l4 9z"/><circle class="c" cx="50" cy="63" r="4"/><path class="l" d="M30 60l-7-4M70 60l7-4M28 74h44M16 28c4 3 14 5 24 4" fill="none"/>`,
  // 23 cereal bowl with a spoon
  `<path class="b" d="M66 32L88 4l7 5-22 28z"/><path class="a" d="M6 36h88c0 20-14 32-28 36H34C20 68 6 56 6 36z"/><ellipse class="c" cx="50" cy="36" rx="44" ry="9"/><path class="b" d="M34 72h32v5H34z"/><circle class="b" cx="30" cy="35" r="4.5"/><circle class="b" cx="46" cy="39" r="4.5"/><circle class="b" cx="58" cy="33" r="4.5"/><circle class="b" cx="42" cy="31" r="3.5"/><path class="l" d="M18 52c4 8 9 12 16 15" fill="none"/>`,
  // 24 robot vacuum in the dark
  `<ellipse class="b" cx="50" cy="56" rx="44" ry="19"/><ellipse class="a" cx="50" cy="46" rx="44" ry="19"/><ellipse class="b" cx="50" cy="42" rx="20" ry="8"/><circle class="c" cx="50" cy="41" r="5"/><path class="c" d="M12 58l-9 8 12-2zM88 58l9 8-12-2zM36 65h28v6H36z"/><path class="l" d="M12 47c6 8 20 13 38 13s32-5 38-13M50 18V8M34 21l-5-9M66 21l5-9" fill="none"/>`,
  // 25 the toy box, open
  `<path class="b" d="M10 34L20 6h70l-10 28z"/><path class="a" d="M8 36h76v38H8z"/><path class="b" d="M84 36l10-8v36l-10 10z"/><path class="c" d="M50 47l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z"/><path class="c" d="M24 36c0-9 4-13 9-13s9 4 9 13zM54 36c0-8 4-11 8-11s8 3 8 11z"/><path class="l" d="M26 13h54M14 42h64" fill="none"/>`,
];

const FRONT: string[] = [
  // 1 toy box, one half empty
  `<path class="b" d="M12 34L24 8h64l-8 26z"/><path class="a" d="M10 34h80v38H10z"/><path class="c" d="M14 38h34v14H14z"/><path class="a" d="M56 38v-8a5 5 0 1110 0v8zM72 38v-6a5 5 0 1110 0v6z"/><path class="l" d="M50 34v38M18 62h20M62 62h20" fill="none"/>`,
  // 2 clothesline
  `<path class="c" d="M8 10h7v64H8zM85 10h7v64h-7z"/><path class="l" d="M12 16c22 8 54 8 76 0" fill="none"/><path class="a" d="M22 19l24 3-1 34-24-2z"/><path class="b" d="M53 22l24-3 1 27-24 3z"/><path class="l" d="M22 44l23 2M54 40l23-3M27 15v8M42 17v8M58 17v8M73 15v8" fill="none"/>`,
  // 3 marble run
  `<path class="b" d="M12 8h8v66h-8zM80 8h8v66h-8z"/><path class="a" d="M14 12l64 12v8L14 20zM86 32L22 44v8l64-12zM14 54l64 12v8L14 62z"/><circle class="c" cx="38" cy="10" r="7"/><circle class="c" cx="58" cy="30" r="7"/><circle class="c" cx="36" cy="52" r="7"/>`,
  // 4 porch lantern and a moth
  `<path class="c" d="M8 6h30v7H8z"/><path class="l" d="M32 13v9" fill="none"/><path class="a" d="M16 22h32l5 8H11z"/><path class="b" d="M14 30h36l-5 34H19z"/><path class="a" d="M15 64h34v7H15z"/><path class="l" d="M26 32l2 30M38 32l-2 30" fill="none"/><path class="c" d="M74 34c-12-14-20-6-16 4 2 6 8 8 14 6-4 6-2 12 3 13 5-1 7-7 3-13 6 2 12 0 14-6 4-10-4-18-18-4z"/><path class="l" d="M73 30l-4-8M77 30l4-8" fill="none"/>`,
  // 5 shoebox with air holes
  `<path class="b" d="M8 26L22 10h70L80 26z"/><path class="a" d="M12 30h68v42H12z"/><path class="a" d="M80 30l12-16v42L80 72z"/><path class="c" d="M8 26h74v9H8z"/><path class="l" d="M24 48h.1M36 48h.1M48 48h.1M60 48h.1M30 58h.1M42 58h.1M54 58h.1M66 58h.1" fill="none"/>`,
  // 6 windup tank from behind the brick
  `<path class="b" d="M8 52h76c8 0 8 20 0 20H14c-10 0-12-20-6-20z"/><path class="a" d="M14 36h62l8 16H8z"/><path class="a" d="M30 20h28l6 16H26z"/><path class="c" d="M60 24h34v7H62z"/><path class="c" d="M16 30c-12-2-12-16 0-14 2 0 4 3 4 7s-2 7-4 7zM12 30v8h5v-8z"/><path class="l" d="M22 62h.1M38 62h.1M54 62h.1M70 62h.1" fill="none"/>`,
  // 7 paddling pool with an island
  `<ellipse class="a" cx="50" cy="50" rx="46" ry="24"/><ellipse class="b" cx="50" cy="45" rx="37" ry="16"/><path class="c" d="M34 46c4-8 28-8 32 0 0 6-32 6-32 0z"/><path class="c" d="M48 42V16h4v26z"/><path class="a" d="M52 14l20 7-20 8z"/><path class="l" d="M14 60c14 12 58 12 72 0M20 44c4 3 8 3 11 0M69 44c4 3 8 3 11 0" fill="none"/>`,
  // 8 alarm clock
  `<path class="b" d="M18 24c-6-10 8-20 18-12zM82 24c6-10-8-20-18-12z"/><path class="b" d="M28 62l-8 12h8l6-8zM72 62l8 12h-8l-6-8z"/><circle class="a" cx="50" cy="42" r="28"/><circle class="c" cx="50" cy="42" r="20"/><path class="l" d="M50 42V28M50 42l-9 6M50 12V6M43 6h14" fill="none"/>`,
  // 9 ants on their road
  `<path class="c" d="M2 58c20-18 34 4 52-14 14-14 28-10 44-24v22C82 56 70 50 58 62 40 78 22 62 2 78z"/><path class="a" d="M12 56a6 5 0 0111-3 5 4 0 019-1 7 5 0 0113 0 7 5 0 01-13 2 5 4 0 01-9 1 6 5 0 01-11 1zM54 36a6 5 0 0111-4 5 4 0 018-3 7 5 0 0113-3 7 5 0 01-12 5 5 4 0 01-9 4 6 5 0 01-11 1z"/><path class="l" d="M22 50l-4-9M28 50v-9M33 49l5-8M63 30l-5-8M70 28l-1-9M76 25l4-8" fill="none"/><path class="b" d="M8 44l8-6 5 7-7 5zM48 26l8-6 5 7-7 5z"/>`,
  // 10 sandcastle
  `<path class="a" d="M8 74V38h6v-6h6v6h6v-6h6v6h36v-6h6v6h6v-6h6v6h6v36z"/><path class="a" d="M36 38V22h5v-6h6v6h6v-6h6v6h5v16z"/><path class="c" d="M42 74V60c0-10 16-10 16 0v14z"/><path class="b" d="M50 16V3l16 5-13 5v3z"/><path class="l" d="M16 48h10M74 48h10M18 60h10M72 60h10M44 30h12" fill="none"/>`,
  // 11 loaded truck
  `<path class="b" d="M66 28h16l12 16v18H66z"/><path class="a" d="M6 34h58v28H6z"/><path class="c" d="M12 34V20h16v14zM30 34V12h18v22zM50 34V24h10v10z"/><path class="c" d="M72 33h8l7 11H72z"/><circle class="b" cx="22" cy="64" r="10"/><circle class="b" cx="48" cy="64" r="10"/><circle class="b" cx="80" cy="64" r="10"/><path class="l" d="M22 64h.1M48 64h.1M80 64h.1M39 14v18" fill="none"/>`,
  // 12 tree stump with both flags
  `<path class="a" d="M22 36h56l4 24 14 12H4l14-12z"/><ellipse class="b" cx="50" cy="36" rx="28" ry="9"/><path class="l" d="M50 32c-10 0-14 6 0 7 12 0 14-5 6-6M34 50l-3 14M66 50l3 14M50 50v16" fill="none"/><path class="c" d="M38 34V6l-22 7 19 6v15zM62 34V6l22 7-19 6v15z"/>`,
];

/** Paint for finished parts: surfaces a, b, c. */
const PAINT: [string, string, string][] = [
  ['#c4372c', '#e8641b', '#f2b92e'],
  ['#b8623a', '#8f4526', '#668a3d'],
  ['#9a9a8e', '#b6b5a6', '#7d7d72'],
  ['#4f8a3a', '#f2b92e', '#3f8fc4'],
  ['#c4372c', '#3f8fc4', '#f2b92e'],
  ['#a5733f', '#8a5a2c', '#55583f'],
  ['#668a3d', '#4f6b2f', '#8fb052'],
  ['#8f9aa0', '#55606a', '#3f8fc4'],
  ['#c4372c', '#ead9a4', '#5a3a1f'],
  ['#668a3d', '#4f6b2f', '#3a3f2c'],
  ['#a5733f', '#8a5a2c', '#668a3d'],
  ['#55606a', '#f2b92e', '#f8e3a0'],
  ['#8a5a36', '#2a211c', '#4a3020'],
  ['#c2a878', '#e8641b', '#55583f'],
  ['#7a5a42', '#2a211c', '#c4372c'],
  ['#4f7a55', '#55606a', '#8f9aa0'],
  ['#c4372c', '#55606a', '#2a2c26'],
  ['#f2b92e', '#3a2c22', '#ead9a4'],
  ['#4a3352', '#b9ad92', '#6fbf4a'],
  ['#4f7a35', '#7a5a34', '#f2a02e'],
  ['#668a3d', '#c2a878', '#ead9a4'],
  ['#b04a3c', '#3a2c22', '#f2b92e'],
  ['#3f8fc4', '#f2b92e', '#f4efe0'],
  ['#3c424c', '#22262d', '#7de05a'],
  ['#c4372c', '#8f2a22', '#f2b92e'],
];
const FRONT_PAINT: [string, string, string][] = [
  ['#c4372c', '#8f2a22', '#3a2c22'],
  ['#c4372c', '#3f8fc4', '#a5733f'],
  ['#f2b92e', '#a5733f', '#3f8fc4'],
  ['#55606a', '#f8e3a0', '#c2a878'],
  ['#c2a878', '#a5733f', '#e8641b'],
  ['#c2a878', '#55583f', '#8f9aa0'],
  ['#e8641b', '#3f8fc4', '#ead9a4'],
  ['#c4372c', '#f2b92e', '#f4efe0'],
  ['#2a211c', '#ead9a4', '#8fb052'],
  ['#dcc07e', '#c4372c', '#8a5a36'],
  ['#c2a878', '#8a7440', '#668a3d'],
  ['#8a5a36', '#c2a878', '#668a3d'],
];

/** `paint` shows the finished look; otherwise the part keeps the sprue's plastic. */
export function partArt(mission: number, paint: boolean): SVGSVGElement {
  const [parts, colours] = campaignOf(mission)?.id === 'tan' ? [FRONT, FRONT_PAINT] : [PARTS, PAINT];
  const k = missionNumber(mission) - 1;
  const el = svg('0 0 100 80', parts[k], `part-art${paint ? ' painted' : ''}`);
  if (paint) colours[k].forEach((c, i) => el.style.setProperty(`--part-${'abc'[i]}`, c));
  return el;
}

/** Two flags on one stand: the badge of a battle outside the campaign. */
export function battleArt(won: boolean): SVGSVGElement {
  const el = svg('0 0 100 80', `<path class="c" d="M24 72L62 8l5 3-36 61zM76 72L38 8l-5 3 36 61z"/><path class="a" d="M62 8c10-6 18 4 32-2l-14 26c-12 5-20-4-30 0z"/><path class="b" d="M38 8C28 2 20 12 6 6l14 26c12 5 20-4 30 0z"/><ellipse class="b" cx="50" cy="73" rx="34" ry="5"/><path class="l" d="M66 14c7-2 12 2 18 0M34 14c-7-2-12 2-18 0" fill="none"/>`, `part-art${won ? ' painted' : ''}`);
  if (won) (['#668a3d', '#c2a878', '#55583f'] as const).forEach((c, i) => el.style.setProperty(`--part-${'abc'[i]}`, c));
  return el;
}

/** Four flags on one stand, ours the tallest: the badge of the Million Battle. */
export function millionArt(won: boolean): SVGSVGElement {
  const flag = (tilt: number, pole: number, wide: number, colour: string) => {
    const y = 73 - pole;
    return `<g transform="rotate(${tilt} 50 73)"><path class="c" d="M48 73V${y - 3}h4v${pole + 3}z"/><path class="a"${won ? ` style="fill:${colour}"` : ''} d="M${wide < 0 ? 48 : 52} ${y}c${wide * 0.35}-5 ${wide * 0.65} 4 ${wide}-1v21c${-wide * 0.35} 5 ${-wide * 0.65}-4 ${-wide} 1z"/><path class="l" d="M${50 + wide * 0.35} ${y + 9}q${wide * 0.25} 3 ${wide * 0.5} 0" fill="none"/></g>`;
  };
  const el = svg('0 0 100 80', `${flag(-50, 46, -24, '#c2a878')}${flag(50, 46, 24, '#cc3340')}${flag(-20, 58, -24, '#3f7fd6')}${flag(16, 66, 28, '#668a3d')}<ellipse class="b" cx="50" cy="73" rx="30" ry="5"/>`, `part-art${won ? ' painted' : ''}`);
  if (won) (['#668a3d', '#c2a878', '#55583f'] as const).forEach((c, i) => el.style.setProperty(`--part-${'abc'[i]}`, c));
  return el;
}

/** Row of three round medals; `earned` of them filled. */
export function medalPips(earned: number): HTMLElement {
  return h('span.pips', { role: 'img', 'aria-label': `${earned} of 3 medals` }, [0, 1, 2].map((i) => h('span', { class: i < earned ? 'pip on' : 'pip' })));
}

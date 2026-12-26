import { device } from './device';

/**
 * The game is written for mouse and keyboard. Every sentence that names a click
 * or a key has its counterpart for fingers here; a test finds any that is missing.
 */
export const TOUCH_TEXT: Readonly<Record<string, string>> = {
  // Mission 1
  'Right-click does the sensible thing: walk, gather or attack.': 'With units selected, a tap does the sensible thing: walk, gather or attack.',
  'Drag a box around the soldiers, then right-click the marked circle.': 'Hold a finger down and drag a box around the soldiers, then tap the marked circle.',
  'Select the Haulers and right-click the broken toy truck.': 'Select the Haulers and tap the broken toy truck.',
  'Look around: move the camera with the W A S D keys or the arrow keys.': 'Look around: drag the ground with one finger.',
  'Zoom in and out with the mouse wheel.': 'Pinch with two fingers to zoom in and out.',
  'Hold the left button and drag a box around the six Troopers.': 'Hold a finger on the ground until a square appears, then drag it over the six Troopers. The Box button does the same without the wait.',
  'Right-click the lookout circle near the red bucket to send them there.': 'Tap the lookout circle near the red bucket to send them there.',
  'Now the Haulers: select both and right-click the broken toy truck.': 'Now the Haulers: select both with a box, then tap the broken toy truck.',
  'Click the Command Post and press Q to train another Hauler. More hands, more plastic.': 'Tap the Command Post, then the Hauler button, to train another one. More hands, more plastic.',
  'Select a Hauler and press B to open the build menu.': 'Tap a Hauler, then the Build button, to open the build menu.',
  'Press E for the Depot, then left-click a free spot next to the truck.': 'Choose the Depot, drag it to a free spot next to the truck and tap Place.',
  'Before the raid: select the Troopers and press Shift + 1. From now on, 1 selects them.': 'Before the raid: select the Troopers and tap Group (on a phone it is under More). From now on, the button with the 1 selects them.',
  'Press F and left-click the ground to advance and fight anything on the way.': 'Tap Attack-move, then the ground, to advance and fight anything on the way.',
  // Mission 2
  'Set a rally point: select the Barracks and right-click where recruits should gather.': 'Set a rally point: select the Barracks, tap Rally (on a phone it is under More), then tap where recruits should gather.',
  'Select a Hauler, press B, then B again. Anywhere inside the ring of pots will do.': 'Select a Hauler, tap Build, then Barracks. Anywhere inside the ring of pots will do.',
  'Select the Barracks and press Q. Orders can be queued.': 'Select the Barracks and tap Trooper. Orders can be queued.',
  'Select a Hauler and press B for the build menu, then B again for the Barracks.': 'Select a Hauler, tap Build, then the Barracks. Drag it into place and tap Place.',
  'Select the Barracks and press Q to train a Trooper. Press it a few times to fill the queue.': 'Select the Barracks and tap Trooper to train one. Tap it a few times to fill the queue.',
  'With the Barracks selected, right-click between the pots. New Troopers will walk there on their own.': 'With the Barracks selected, tap Rally (on a phone it is under More), then a spot between the pots. New Troopers will walk there on their own.',
  'Press Space to jump to the last alert, and Home to return to the Command Post.': 'Tap an alert, or a red arrow at the edge of the screen, to jump there. Tap the minimap to come back.',
  // Mission 3
  'Cross with the whole squad. Press F and click the far side to fight your way over.': 'Cross with the whole squad. Tap Attack-move, then the far side, to fight your way over.',
  'A Cap Gun Nest needs a Barracks first. Press B, then G, and place it between the Depot and the ants.': 'A Cap Gun Nest needs a Barracks first. Find it under Build and place it between the Depot and the ants.',
  'A Lookout Tower (press B, then T) spots raids long before they arrive. Place it between the castle and the north-east corner.': 'A Lookout Tower spots raids long before they arrive. Place it between the castle and the north-east corner.',
  'Press Tab to find Haulers with nothing to do.': 'The yellow button at the top finds Haulers with nothing to do.',
  'Hold Shift while right-clicking to queue orders, for example a safe path over the southern plank.': 'With Add switched on (on a phone it is under More), orders line up one after the other, for example a safe path over the southern plank.',
  // Mission 4
  'Right-click a truck with soldiers selected to make them follow and guard it.': 'Tap a truck with soldiers selected to make them follow and guard it.',
  // Mission 5
  'Press B, then G, and place a Cap Gun Nest just inside a gate.': 'Select a Hauler, tap Build, and place a Cap Gun Nest just inside a gate.',
  'Barricades: press B, then R, and drag out a line. A Lookout Tower (B, then T) fits right into it.': 'Barricades: drag the first piece sideways to make a whole line, then tap Place. A Lookout Tower fits right into it.',
  'Lobbers need a Specialist Locker: select the Barracks and press U.': 'Lobbers need a Specialist Locker: select the Barracks to fit it with one.',
  'Right-click a damaged building with Haulers selected to repair it.': 'With Haulers selected, hold a finger on a damaged building to repair it.',
  // Mission 6
  'Select the Workshop and press Q.': 'Select the Workshop and tap Windup Tank.',
  'Select a tank or a Toy Dozer and right-click a mound. There are ants waiting behind it.': 'Select a tank or a Toy Dozer and tap a mound. There are ants waiting behind it.',
  'Now that is a sight I like. Take it to the gap. Nobody shoots at dirt unless told to, so right-click a mound.': 'Now that is a sight I like. Take it to the gap. Nobody shoots at dirt unless told to, so point at a mound.',
  'Blue is power. Right-click the battery pack with a Hauler to bring charge home.': 'Blue is power. Send a Hauler to the battery pack to bring charge home.',
  'Select the Command Post and press R for a Toy Dozer. It builds fast and clears dirt.': 'The Command Post assembles a Toy Dozer. It builds fast and clears dirt.',
  'Mounds are only attacked on your order: select the tank or a Toy Dozer and right-click the Dirt Mound.': 'Mounds are only attacked on your order: select the tank or a Toy Dozer and tap the Dirt Mound.',
  'Haulers repair tanks too: right-click a damaged one.': 'Haulers repair tanks too: hold a finger on a damaged one.',
  // Mission 7
  'Select the Barracks and press E.': 'Select the Barracks and tap Skater.',
  'Skaters see furthest of all. Train them with E at the Barracks.': 'Skaters see furthest of all. Train them at the Barracks.',
  'The Command Post now assembles Scrap Haulers: select it and press E.': 'The Command Post now assembles Scrap Haulers.',
  'Right-click the minimap to send units to a far place directly.': 'Tap Move, then the minimap, to send units to a far place directly.',
  'Press H to hold position in the grass. Hidden soldiers fire first.': 'Tap Hold ground while they stand in the grass. Hidden soldiers fire first.',
  // Mission 8
  'Select the new Command Post and press U. It opens the heavier construction plans.': 'Select the new Command Post and tap the upgrade. It opens the heavier construction plans.',
  'Press Ctrl + A to select every soldier at once, then right-click the ridge on the minimap.': 'Tap Army to select every soldier at once, then rest a finger on the ridge on the minimap.',
  'Select the Command Post and press U to add the Toolbox Annex. Work goes on while it is fitted.': 'Select the Command Post to add the Toolbox Annex. Work goes on while it is fitted.',
  'With Haulers on the ridge, press B and then H to place the new Command Post.': 'With Haulers on the ridge, tap Build and place the new Command Post.',
  // Missions 9 to 14
  'Build a Battery Station and fit the Barracks with a Specialist Locker (U). Then train Sprayers with F.': 'Build a Battery Station and fit the Barracks with a Specialist Locker. Then train Sprayers.',
  'At the Workshop, press E for a Patch-Up Buggy and R for a Spring Half-Track.': 'The Workshop makes the Patch-Up Buggy and the Spring Half-Track.',
  'A Zapper (B, then Z) hits whole groups. Build it beside a crossing once you hold it.': 'A Zapper hits whole groups. Build it beside a crossing once you hold it.',
  'Set patrols between the posts: select a squad, press P and click the far end.': 'Set patrols between the posts: select a squad, tap Patrol, then the far end.',
  'Select the Command Post and press U. It costs power, so keep the Battery Station safe.': 'Select the Command Post and tap the upgrade. It costs power, so keep the Battery Station safe.',
  'Build a Zapper beside the Haulers, select it and press Y. The refit is final.': 'Build a Zapper beside the Haulers, select it and tap Sky Zapper. The refit is final.',
  'Press B, then L, for a Light Post. Each costs a little power.': 'The Light Post is under Build. Each costs a little power.',
  'With a Signal Mast, select the Command Post and press F, then click the dark spot you want to see.': 'With a Signal Mast, select the Command Post, tap Flare Kite, then the dark spot you want to see.',
  'Select a squad, press P and click a second light: they walk back and forth and engage on sight.': 'Select a squad, tap Patrol, then a second light: they walk back and forth and engage on sight.',
  'Build a Workshop, select it and press U. It unlocks the Windup Helicopter and the Foam Mortar Cart.': 'Build a Workshop, select it and tap the upgrade. It unlocks the Windup Helicopter and the Foam Mortar Cart.',
  'Right-click an entrance to make the whole squad fire at it.': 'Tap an entrance to make the whole squad fire at it.',
  'Select the Barracks and right-click the outpost on the minimap: recruits will march there on their own.': 'Select the Barracks, tap Rally (on a phone it is under More), then the outpost on the minimap: recruits will march there on their own.',
  'Select the Sticker-Layer at the outpost, press T and click the road: ants get stuck there, right in front of your guns.': 'Select the Sticker-Layer at the outpost, tap Sticker pad, then the road: ants get stuck there, right in front of your guns.',
  'Space jumps to the last alert, Home returns to the Command Post.': 'A tap on an alert takes you there, a tap on the minimap brings you back.',
  // Missions 16 to 24
  'Right-click to walk. Queue several points with Shift + right-click to lead the squad around a pile.': 'Tap to walk. Switch on Add (on a phone it is under More) and tap several points to lead the squad around a pile.',
  'Select the Toy Dozer and right-click the Dirt Mound east of the hatch.': 'Select the Toy Dozer and tap the Dirt Mound east of the hatch.',
  'A Sweeper takes a mine apart when it is close, or when you right-click it. Mines do not mind who steps on them, unless it is a Sweeper.': 'A Sweeper takes a mine apart when it is close, or when you tap it. Mines do not mind who steps on them, unless it is a Sweeper.',
  'Select the two Sweepers and right-click a mine you can see, or simply walk them ahead: they clear what they find.': 'Select the two Sweepers and tap a mine you can see, or simply walk them ahead: they clear what they find.',
  // The Tan Front
  'Select a Hauler, press B, then B again. Any free slab will do.': 'Select a Hauler, tap Build, then Barracks. Any free slab will do.',
  'Right-click the circle in the gap to send them there.': 'Tap the circle in the gap to send them there.',
  'Before the attack: select the Troopers and press Shift + 1. From now on, 1 selects them.': 'Before the attack: select the Troopers and tap Group (on a phone it is under More). From now on, the button with the 1 selects them.',
  'Select a Hauler, press B, then B again.': 'Select a Hauler, tap Build, then Barracks.',
  'Queue them all at once and set a rally point with a right-click.': 'Queue them all at once and set a rally point for them.',
  'With the Barracks selected, right-click the ground. New soldiers will walk there on their own.': 'With the Barracks selected, tap Rally (on a phone it is under More), then the ground. New soldiers will walk there on their own.',
  'Press F and left-click near the Tan camp. The squad stops to fight whatever it meets.': 'Tap Attack-move, then a spot near the Tan camp. The squad stops to fight whatever it meets.',
  'Press H to make a squad hold its position. It will not chase anybody out of the ring.': 'Tap Hold ground to make a squad stay where it is. It will not chase anybody out of the ring.',
  'Light Posts are in the build menu under L. They need a Battery Station.': 'Light Posts are in the build menu. They need a Battery Station.',
  'Right-click to walk. Queue several points with Shift + right-click to lead the squad around a rug.': 'Tap to walk. Switch on Add (on a phone it is under More) and tap several points to lead the squad around a rug.',
  'Sweepers lay mines with Z. A column drives over them exactly once.': 'Sweepers lay mines. A column drives over them exactly once.',
  'Select the Sweepers, press Z and click on the path. Nobody on the other side sees a buried mine.': 'Select the Sweepers, tap the mine, then a spot on the path. Nobody on the other side sees a buried mine.',
  // How to play
  'Select a Hauler, press B, pick a structure and place it. A Barracks trains infantry; a Battery Station makes power for the heavier kit.': 'Select a Hauler, tap Build, pick a structure, drag it into place and tap Place. A Barracks trains infantry; a Battery Station makes power for the heavier kit.',
  'Select a finished building and press U. The Command Post, Barracks, Workshop and Zapper can all be improved, and keep working meanwhile.': 'Select a finished building and tap its upgrade. The Command Post, Barracks, Workshop and Zapper can all be improved, and keep working meanwhile.',
  'Advance with F, not with a plain move. Soldiers beside blocks and stones take less damage from acid.': 'Advance with Attack-move, not with a plain move. Soldiers beside blocks and stones take less damage from acid.',
  'Big waves are announced up to half a minute ahead. Space takes you to the last alert.': 'Big waves are announced up to half a minute ahead. Tap the announcement to look at where they come from.',
  'Esc opens the pause menu, where any mission or battle can be saved and picked up later. The game also saves by itself every two minutes.': 'The menu button at the top pauses the game. Any mission or battle can be saved there and picked up later. The game also saves by itself every two minutes, and when you switch to another app.',
  'Gather the squad before you fight and advance with F. Soldiers who arrive one at a time are lost one at a time.': 'Gather the squad before you fight and use Attack-move. Soldiers who arrive one at a time are lost one at a time.',
  // Buttons and panels
  'Go to a spot without stopping to fight. Right-clicking the ground does the same.': 'Go to a spot without stopping to fight. A tap on the ground does the same; with this button the minimap works too.',
  'Bulldoze a Dirt Mound or a Tunnel Exit. Right-clicking it does the same.': 'Bulldoze a Dirt Mound or a Tunnel Exit. Tapping it does the same.',
  'Click a Dirt Mound or a Tunnel Exit.': 'Tap a Dirt Mound or a Tunnel Exit.',
  'Press again to dismantle this building.': 'Tap again to dismantle this building.',
  'Click a soldier, or drag a box around several.': 'Tap a soldier, or hold and drag a box around several.',
  'Right-click it with a Hauler or a Toy Dozer to continue.': 'Tap it with a Hauler or a Toy Dozer selected to continue.',
  'Ready. Right-click the ground to set a rally point.': 'Ready. Tap Rally to set a rally point.',
  'Space: go there': 'Tap: go there',
};

/** The sentence as it should read for whatever the player holds. */
export const say = (text: string): string => (device.touch ? (TOUCH_TEXT[text] ?? text) : text);

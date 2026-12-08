/**
 * The composition root: builds the world, the characters and the UI, wires them together and
 * runs the frame loop. Each part does one job; this file only connects them.
 */
import { type Object3D, Timer, Vector3 } from 'three';
import { type Body, MovementRules } from '../actors/movementRules';
import { NpcCrowd } from '../actors/npc';
import { Player, type PlayerSurroundings } from '../actors/player';
import { CameraRig } from '../camera/cameraRig';
import { readNpcDefinitions } from '../content/npcContent';
import { Keyboard } from '../input/keyboard';
import { CameraDrag } from '../input/cameraDrag';
import { Pointer } from '../input/pointer';
import { DEG, latLon, sph } from '../math/sphere';
import type { DebugParams } from '../platform/environment';
import type { KeyValueStore } from '../platform/storage';
import { outlineWorld } from '../render/outlineWorld';
import { ResolutionGovernor } from '../render/resolution';
import { batchStatic } from '../render/staticBatch';
import type { Stage } from '../render/stage';
import { DayNight } from '../sky/dayNight';
import { SkyScenery } from '../sky/skyScenery';
import { finishBoot, isTextMode } from '../ui/boot';
import { DialogueView } from '../ui/dialogueView';
import { showGoldCount } from '../ui/goldCounter';
import { Hint } from '../ui/hint';
import { QuestLogView } from '../ui/questLogView';
import { SpotCards } from '../ui/spotCards';
import { Toast } from '../ui/toast';
import { buildWorld, type World } from '../world/buildWorld';
import { ClickMarker } from '../world/clickMarker';
import type { Interaction, LandmarkKey } from '../world/interactions';
import { Birds } from '../world/birds';
import { Petals } from '../world/petals';
import { outlinePlanet } from '../world/planet';
import { WindmillSails } from '../world/windmill';
import { Patatbak } from '../vehicle/patatbak';
import { TyreSmoke } from '../vehicle/tyreSmoke';
import { CarButton } from '../ui/carButton';
import { setupDrivePad } from '../ui/drivePad';
import { Conversation } from './conversation';
import { FryBurst } from './fryBurst';
import { GoldenFries } from './goldenFries';
import { QuestBook, type QuestEvent } from './questBook';
import { createQuests } from './questData';
import { Proximity } from './proximity';
import { SauceBottle } from './sauceBottle';

export interface GameOptions {
  stage: Stage;
  canvas: HTMLCanvasElement;
  store: KeyValueStore;
  debug: DebugParams;
  reduceMotion: boolean;
}

const PETAL_COUNT = 70;

export class Game {
  readonly world: World;
  readonly player: Player;
  readonly crowd: NpcCrowd;
  readonly cameraRig: CameraRig;
  readonly quests: QuestBook;
  readonly gold: GoldenFries;
  private readonly sky: SkyScenery;
  private readonly dayNight: DayNight;
  private readonly petals: Petals | null;
  private readonly windmill: WindmillSails;
  private readonly burst: FryBurst;
  private readonly bottle: SauceBottle;
  private readonly marker: ClickMarker;
  private readonly car: Patatbak;
  private readonly birds: Birds;
  private readonly resolution: ResolutionGovernor;
  /** Who you can bump into: the locals and the animals, plus the Patatbak when it's parked. */
  private bodies: readonly Body[] = [];
  private bodiesWithCar: readonly Body[] = [];
  private readonly smoke: TyreSmoke;
  private readonly carButton: CarButton;
  private readonly chat: Conversation;
  private readonly proximity: Proximity;
  private readonly keyboard: Keyboard;
  private readonly cards = new SpotCards();
  private readonly toast = new Toast();
  private readonly hint = new Hint();
  private readonly questLog: QuestLogView;
  private readonly dialogue: DialogueView;
  /** Errands that are only remembered for this visit. */
  private readonly flags = { koi: false, wind: false };
  private readonly timer = new Timer();
  private readonly touchScreen = window.matchMedia('(pointer: coarse)').matches;
  private booted = false;
  private wasWalking = false;
  private readonly here = new Vector3();
  private readonly partnerAt = new Vector3();

  constructor(private readonly options: GameOptions) {
    const { stage, store, debug, reduceMotion } = options;
    const { scene } = stage;

    // the planet and everything on it
    this.world = buildWorld(scene);
    const { ctx, nav } = this.world;
    this.sky = new SkyScenery(scene, ctx.rand);

    // the player and the locals (who need each other to keep their distance)
    // (a parked Patatbak is in the way too)
    // (as are the sheep and cows, and a parked Patatbak)
    const rules = new MovementRules(ctx.map, ctx.ground, () =>
      this.car?.unlocked && !this.car.driving ? this.bodiesWithCar : this.bodies,
    );
    this.player = new Player(nav, rules, ctx.ground);
    scene.add(this.player.pivot);
    ctx.map.addClickable(this.player.avatar);
    this.crowd = new NpcCrowd(scene, ctx.map, readNpcDefinitions(document), ctx.rand, ctx.ground, rules, reduceMotion);
    this.bodies = [...this.crowd.npcs, ...this.world.herd.animals];

    // the things to find and do
    this.quests = new QuestBook(
      createQuests({
        bottleFound: () => this.quests.bottleFound,
        koiSplashed: () => this.flags.koi,
        windmillPushed: () => this.flags.wind,
        goldenFries: () => ({ found: this.gold.found, total: this.gold.total }),
      }),
      store,
    );
    this.gold = new GoldenFries(ctx, this.world.jumpSpots, store);
    this.bottle = new SauceBottle(ctx, nav, this.world.paths);
    this.burst = new FryBurst(this.world.snackStand.group, ctx.rand);
    this.windmill = new WindmillSails(this.world.sails, reduceMotion);

    outlineWorld(scene, [this.world.planet, this.sky.dome]);
    outlinePlanet(this.world.planet);
    batchStatic(scene);
    this.resolution = new ResolutionGovernor(stage.renderer, this.touchScreen, debug.shot === null && !debug.cam);
    this.birds = new Birds(scene);

    // camera, light, time of day
    this.cameraRig = new CameraRig(scene, debug, reduceMotion);
    this.dayNight = new DayNight(
      this.sky.dome,
      this.cameraRig.lightSpace,
      ctx.rand,
      { sun: this.cameraRig.sun, ambient: stage.ambient },
      debug.hour,
    );
    this.dayNight.start();
    this.petals = reduceMotion
      ? null
      : new Petals(scene, this.world.trees.petalSources, ctx.ground, PETAL_COUNT, ctx.rand);
    this.world.trees.onShakePetals = (source) => this.petals?.flurry(source);

    // the reward for finding every golden fry
    this.smoke = new TyreSmoke(scene);
    this.car = new Patatbak(scene, ctx.map, rules, ctx.ground, this.smoke);
    this.bodiesWithCar = [...this.bodies, this.car];
    this.carButton = new CarButton(() => this.toggleCar());
    if (this.gold.allFound) this.unlockCar();

    // the UI
    this.questLog = new QuestLogView(this.quests);
    this.dialogue = new DialogueView(
      () => this.chat.next(),
      () => {
        this.chat.end();
        options.canvas.focus?.();
      },
    );
    this.chat = new Conversation(this.quests, this.dialogue);
    this.chat.onOpenChange = (open) => {
      if (open) this.player.target = null;
      this.cards.show(open ? 'talk' : null);
    };
    this.chat.onQuestEvent = (event, npc) => this.onQuestEvent(event, npc.pivot);
    this.proximity = new Proximity(this.player, this.crowd, ctx.map, this.chat, this.cards, () => !this.car.driving);
    this.marker = new ClickMarker(scene, ctx.placer);
    showGoldCount(this.gold.found, this.gold.total);

    this.wireEvents();
    this.keyboard = new Keyboard({
      isDisabled: isTextMode,
      isChatting: () => this.chat.partner !== null,
      nextLine: () => this.chat.next(),
      jump: () => (this.car.driving ? this.car.hop(this.player) : this.player.jump()),
      walked: () => this.hint.hide(),
      toggleVehicle: () => this.toggleCar(),
    });
    setupDrivePad(this.keyboard.virtual, (key) => {
      if (key === 'handbrake') this.car.hop(this.player);
    });
    const drag = new CameraDrag(
      options.canvas,
      (radians) => {
        this.player.yawCamera(radians);
        this.hint.hide();
      },
      () => !this.car.driving,
    );
    new Pointer(options.canvas, this.cameraRig.camera, () => [this.world.planet, ...ctx.map.clickables], {
      ignoreClick: () => drag.takeSwallowedClick(),
      // on a touch screen the first tap shows you've got it: the hint can go
      clicked: () => this.hint.hide(this.touchScreen),
      interact: (interaction) => this.interact(interaction),
      walkTo: (dir) => {
        if (this.car.driving) return;
        this.player.walkTo(dir);
        this.marker.showAt(dir);
      },
    });
    document.querySelectorAll<HTMLElement>('[data-go]').forEach((button) =>
      button.addEventListener('click', () => {
        this.hint.hide();
        this.goTo(button.dataset.go as LandmarkKey);
      }),
    );

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.timer.connect(document);
    if (debug.at) this.player.placeAt(...debug.at);
    this.cameraRig.snapTo(this.player.pivot.quaternion);
  }

  /** Start on the welcome card and run. */
  start(): void {
    this.cards.show('welcome');
    requestAnimationFrame(this.frame);
  }

  goTo(key: LandmarkKey): void {
    if (this.car.driving) this.exitCar();
    const landmark = this.world.ctx.map.landmarks.find((l) => l.key === key);
    if (landmark) this.player.walkTo(landmark.dir, landmark.stop ?? landmark.radius + 0.08);
  }

  private wireEvents(): void {
    const { pond } = this.world;
    pond.onSplash = () => {
      if (!this.quests.isActive('koi')) return;
      this.flags.koi = true;
      this.questLog.render();
    };
    this.player.onSplash = () => {
      this.cameraRig.snapTo(this.player.safeOrientation);
      if (this.car.driving) {
        this.car.stop();
        this.toast.show("<b>Plons!</b>The Patatbak doesn't float. Take a run-up and hop over, or use a bridge.");
      } else {
        this.toast.show("<b>Plons!</b>Fries don't swim. Jump from stone to stone.");
      }
    };
    this.gold.onFound = (found, total) => {
      showGoldCount(found, total);
      if (found < total) {
        this.toast.show(`<b>Golden fry found!</b> ${found} of ${total}`);
        return;
      }
      this.unlockCar();
      this.toast.show(
        "<b>All golden fries found!</b>Your reward: the Patatbak, a fry tray on wheels. It's parked by the torii gate. Tap it or press F to drive.",
        7,
      );
    };
  }

  private interact(interaction: Interaction): void {
    switch (interaction.kind) {
      case 'player':
        this.player.jump();
        return;
      case 'tree':
        this.world.trees.shake(interaction.index);
        return;
      case 'pond':
        this.world.pond.splash();
        return;
      case 'landmark':
        if (interaction.key === 'studio') {
          this.windmill.push();
          if (this.quests.isActive('wind')) {
            this.flags.wind = true;
            this.questLog.render();
          }
        }
        if (interaction.key === 'game') this.burst.fromStand();
        this.goTo(interaction.key);
        return;
      case 'npc': {
        if (this.car.driving) return;
        const npc = this.crowd.npcs[interaction.index];
        if (!npc) return;
        npc.cooldown = false;
        this.player.walkToNpc(interaction.index, npc.position());
        return;
      }
      case 'vehicle':
        this.toggleCar();
        return;
    }
  }

  private unlockCar(): void {
    this.car.unlock();
    this.carButton.show();
  }

  /** Get in (walking over first if needed) or out of the Patatbak. */
  private toggleCar(): void {
    if (!this.car.unlocked || isTextMode()) return;
    if (this.car.driving) {
      this.exitCar();
      return;
    }
    if (this.chat.partner) this.chat.end();
    if (!this.car.isWithinReach(this.player)) {
      this.car.walkOver(this.player);
      return;
    }
    this.car.enter(this.player);
    this.onEnteredCar();
  }

  private onEnteredCar(): void {
    this.carButton.setDriving(true);
    this.toast.show(
      this.touchScreen
        ? '<b>Vroem!</b>Tap Drift to hop. Hold it and steer to slide round corners (it keeps the gas on), let go for a boost.'
        : '<b>Vroem!</b>W gas, S brake, A/D steer. Space hops, hold it to drift, let go for a boost. F to get out.',
      5,
    );
  }

  private exitCar(): void {
    this.car.exit(this.player);
    this.carButton.setDriving(false);
  }

  private onQuestEvent(event: QuestEvent, speaker: Object3D): void {
    switch (event.type) {
      case 'started':
        this.questLog.render();
        this.toast.showSoon(`<b>New quest: ${event.quest.title}</b>${event.quest.goal}`, 3.5);
        break;
      case 'completed':
        this.questLog.render();
        this.burst.around(speaker);
        this.toast.showSoon(
          `<b>Quest complete: ${event.quest.title}</b>${event.doneCount} of ${event.total} done`,
          3.5,
        );
        break;
      case 'finale':
        this.burst.around(speaker);
        break;
    }
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.options.stage.renderer.setSize(w, h, false);
    this.cameraRig.resize(w, h);
  }

  private readonly surroundings: PlayerSurroundings = {
    npcPosition: (index, out) => this.crowd.npcs[index]?.position(out) ?? out,
    chatPartner: null,
  };

  private readonly frame = (): void => {
    requestAnimationFrame(this.frame);
    this.timer.update();
    this.resolution.update(this.timer.getDelta());
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const time = this.timer.getElapsed();
    this.update(dt, time);
    this.options.stage.renderer.render(this.options.stage.scene, this.cameraRig.camera);
    if (!this.booted) {
      this.booted = true;
      finishBoot();
    }
  };

  private update(dt: number, time: number): void {
    const { player, crowd, cameraRig, chat, world } = this;
    const reduceMotion = this.options.reduceMotion;

    // move everyone, then the camera
    cameraRig.updateIntro(dt);
    this.surroundings.chatPartner = chat.partner ? chat.partner.position(this.partnerAt) : null;
    if (this.car.driving) {
      this.car.drive(dt, this.keyboard.drive(), player);
    } else {
      player.move(dt, this.keyboard.intent(), this.surroundings);
      const wasDriving = this.car.driving;
      this.car.updateBoarding(player);
      if (!wasDriving && this.car.driving) this.onEnteredCar();
    }
    crowd.update(dt, time, {
      player: player.position(this.here),
      camera: cameraRig.camera,
      talking: chat.partner,
      markFor: (npc) => this.quests.markFor(npc.name),
    });
    cameraRig.follow(
      dt,
      player.pivot.quaternion,
      chat.partner !== null,
      player.cameraYaw,
      this.car.driving ? this.car.slide : null,
    );
    this.sky.follow(cameraRig.camera);
    this.proximity.update();
    player.updatePhysics(dt);
    // set off walking (or driving): fold the info card down so it doesn't hide the world
    if (player.walking && !this.wasWalking) this.cards.collapse();
    this.wasWalking = player.walking;
    this.car.follow(player);
    cameraRig.setSpeedFeel(this.car.driving ? this.car.pace : 0, dt);
    this.hint.update(dt, player.walking);

    // the world's little animations and things to pick up
    world.trees.update(dt, time);
    this.windmill.update(dt);
    world.pond.update(dt);
    this.burst.update(dt);
    this.smoke.update(dt);
    this.gold.update(dt, time);
    const here = player.position(this.here);
    this.gold.collectAt(here, player.height);
    const bottleOut = this.quests.isActive('sauce') && !this.quests.bottleFound;
    if (this.bottle.update(bottleOut, here)) {
      this.quests.rememberBottle();
      this.questLog.render();
      this.toast.show('<b>Sauce bottle found!</b>Bring it back to Saté.');
    }
    if (this.quests.isActive('gold')) this.questLog.renderEvery(dt);

    // UI that follows the world
    if (chat.partner) {
      this.dialogue.placeAbove(
        chat.partner.pivot,
        chat.partner.groundHeight,
        cameraRig.camera,
        this.hint.hidden ? 100 : 180,
      );
    }
    this.toast.update(dt);
    player.animate(time);
    if (!reduceMotion) {
      this.sky.animate(dt);
      world.snackStand.noren.forEach((panel, i) => {
        panel.rotation.x = Math.sin(time * 1.4 + i) * 0.05;
      });
      this.petals?.update(dt, time);
      world.herd.update(dt, here);
      this.birds.update(dt, time);
    }
    this.marker.update(dt);
  }

  /** Hooks for the browser console and automated checks. */
  debugApi(): Record<string, unknown> {
    return {
      camera: this.cameraRig.camera,
      pivot: this.player.pivot,
      goTo: (key: LandmarkKey) => this.goTo(key),
      walkTo: (dir: Vector3) => this.player.walkTo(dir),
      route: (from: Vector3, to: Vector3) => this.world.nav.findRoute(from, to).map((p) => p.dir),
      walkToNpc: (i: number) => this.interact({ kind: 'npc', index: i }),
      jump: () => this.player.jump(),
      state: () => ({ ph: this.player.height, grounded: this.player.grounded, face: this.player.face }),
      sph,
      bridges: this.world.ctx.terrain.bridges,
      landmarks: this.world.ctx.map.landmarks,
      npcs: this.crowd.npcs.map((n) => n.name),
      goldFries: () => this.gold.positions,
      quests: () => this.quests.entries(),
      car: () => ({
        unlocked: this.car.unlocked,
        driving: this.car.driving,
        pace: this.car.pace,
        at: this.car.position(),
      }),
      toggleCar: () => this.toggleCar(),
      renderInfo: () => ({ ...this.options.stage.renderer.info.render }),
      /** Everything solid, as [lat, lon, radius] in degrees, for drawing a map of the planet. */
      mapDump: () => {
        const deg = (d: Vector3, r: number) => [...latLon(d).map((a) => a / DEG), r / DEG];
        const { map, ground } = this.world.ctx;
        return {
          obstacles: map.obstacles.map((o) => deg(o.dir, o.radius)),
          platforms: ground.platforms.map((p) => deg(p.dir, p.radius)),
          paths: this.world.paths.map((d) => deg(d, 0)),
          npcs: this.crowd.npcs.map((n) => deg(n.position(new Vector3()), 0)),
        };
      },
      driveFrom: (lat: number, lon: number, heading: number) => {
        if (!this.car.unlocked) this.unlockCar();
        this.player.placeAt(lat, lon, heading);
        this.cameraRig.snapTo(this.player.pivot.quaternion);
        this.car.pivot.quaternion.copy(this.player.pivot.quaternion);
        this.car.enter(this.player);
        this.onEnteredCar();
      },
    };
  }
}

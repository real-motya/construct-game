export async function start(runtime) {
    // ==========================================
    // МАКЕТ УРОВНЯ
    // ==========================================

    // === Роутер ввода ===
    // Общий для всех макетов, запускается один раз и передает ввод в текущий макет
    if (typeof globalThis.gameEngineInitialized === "undefined") {
        globalThis.gameEngineInitialized = true;
        globalThis.gameInventory = [];
        globalThis.gameKeys = new Set();
        globalThis.gameFoundNotes = globalThis.gameFoundNotes || new Set();

        runtime.addEventListener("keydown", e => {
            if (!e.repeat) globalThis.gameKeys.add(e.code);
            if (globalThis.currentLayoutKeyDown) globalThis.currentLayoutKeyDown(e);
        });
        runtime.addEventListener("keyup", e => globalThis.gameKeys.delete(e.code));
        runtime.addEventListener("pointerdown", e => {
            if (globalThis.currentLayoutPointerDown) globalThis.currentLayoutPointerDown(e);
        });
        runtime.addEventListener("tick", () => {
            if (globalThis.currentLayoutTick) globalThis.currentLayoutTick();
        });
    }

    // Состояние уровней, сохраняется при переходах между макетами:
    // removed: ключи убранных объектов (побежденные враги, подобранные предметы, открытые двери)
    // returnPos: клетка, где стоял игрок перед началом боя
    globalThis.levelState = globalThis.levelState || {};

    // Подписка на tick2 (срабатывает после TileMovement, прямо перед отрисовкой кадра)
    if (typeof globalThis.gameTick2Initialized === "undefined") {
        globalThis.gameTick2Initialized = true;
        runtime.addEventListener("tick2", () => {
            if (globalThis.currentLayoutTick2) globalThis.currentLayoutTick2();
        });
    }

    // Сбрасываем обработчики прошлого макета и зажатые клавиши
    globalThis.currentLayoutTick = null;
    globalThis.currentLayoutTick2 = null;
    globalThis.currentLayoutKeyDown = null;
    globalThis.currentLayoutPointerDown = null;
    globalThis.gameKeys.clear();

    // ==========================================
    // НАСТРОЙКИ
    // ==========================================
    const INTERACT_CODE = "KeyE";      // клавиша взаимодействия
    const INTERACT_LABEL = "E";        // текст подсказки над объектом
    const BATTLE_LAYOUT = "Battle";    // имя макета боя
    const HINT_LAYER = "GUI";          // слой интерфейса и подсказок (поверх уровня)
    const HINT_FONT_PT = 4;            // размер шрифта подсказки (null оставляет размер из объекта HintText)
    const TILE = 8;                    // размер одной клетки сетки в пикселях
    const DEBUG = false;               // если true, пишет служебные сообщения в консоль
    const INV_KEY = "KeyI";            // клавиша открытия и закрытия инвентаря

    // === Настройки окна инвентаря ===
    const INV_UI = {
        x: 4, y: 8, w: 152, h: 96,  // максимально широкое окно под экран 160x144
        fontPt: 6,
        hintFontPt: 3,                 // размер шрифта нижней подсказки
        textPad: 4,                    // запас по высоте, чтобы буквы не обрезались снизу
        lineHeight: 11,
        maxVisible: 6,                 // сколько строк помещается в окне одновременно
        colors: {
            border: [1, 1, 1],
            bg:     [0.04, 0.05, 0.04],
            title:  [1, 0.85, 0.2],
            text:   [1, 1, 1],
            select: [1, 0.85, 0.2],
            hint:   [0.6, 0.6, 0.6]
        }
    };

    const INV_HUD = {
        y: INV_UI.y + INV_UI.h + 3, h: 34,                                 // сразу под окном, без щели
        leftX: INV_UI.x,                       leftW: (INV_UI.w - 4) / 2,  // действия / предмет
        rightX: INV_UI.x + (INV_UI.w - 4) / 2 + 4, rightW: (INV_UI.w - 4) / 2, // партия HP/SP / цели
        fontPt: 4
    };

    // === Настройки сетки иконок инвентаря (вкладки Лечение/Карточки/Ключи) ===
    const INV_GRID = {
        cols: 4, rows: 2,              // 4 колонки, 2 видимых ряда — как на макете ГД
        iconSize: 16,                  // размер самой иконки в px
        cellW: (INV_UI.w - 4) / 4,     // базовая ширина ячейки (точные границы считаются в redrawInventory)
        cellH: 32,
        startX: INV_UI.x + 2,          // левый край сетки — с отступом 1 px от рамки
        startY: INV_UI.y + 18          // startY - 2 === INV_UI.y + 16 (вровень с линией под вкладками)
    };

    const DEFAULT_FONT_FACE = "deltarune-8-bit-font-cyrillic"; // запасное имя шрифта

    // === Настройки окна диалога ===
    const DIALOG_UI = {
        x: 4, y: 80, w: 152, h: 60,    // окно диалога внизу экрана (под экран 160x144)
        fontPt: 6,
        textPad: 4,
        maxLines: 3,                   // сколько строк помещается в окно за один раз
        colors: {
            border: [1, 1, 1],
            bg:     [0.04, 0.05, 0.04],
            name:   [1, 0.85, 0.2],
            text:   [1, 1, 1],
            select: [1, 0.85, 0.2]
        }
    };

    // === Настройки полноэкранного окна документа ===
    const DOC_UI = {
        x: 10, y: 10, w: 140, h: 124,  // отступ 10 пикселей от краев экрана 160x144
        padX: 7,                       // внутренний отступ текста слева и справа
        fontPt: 6,
        hintFontPt: 3,                 // размер шрифта нижней подсказки
        textPad: 4,
        maxLines: 8,                   // сколько строк помещается на одной странице
        backdropOpacity: 0.6,          // прозрачность темного задника под окном
        fadeDuration: 0.3,             // длительность затемнения в секундах
        colors: {
            border:   [1, 1, 1],
            bg:       [0.04, 0.05, 0.04],
            title:    [1, 0.85, 0.2],
            text:     [1, 1, 1],
            hint:     [0.6, 0.6, 0.6],
            backdrop: [0, 0, 0]
        }
    };

    // Объекты, которые прячутся при старте макета
    const HIDDEN_ON_START = [
        "abyss",
        "DeathPanel", "DeathTitleText", "RespawnButton", "ExitButton", "RespawnText", "ExitText", "DeathCursor"
    ];

    // Стартовые координаты игрока для каждого уровня
    const LEVEL_STARTS = {
        "Level_0": { x: 16, y: 32 },
        "Level_1": { x: 16, y: 64 },
        "Level_2": { x: 16, y: 54 },
        "Level_3": { x: 48, y: 88 }
    };

    // Порядок уровней
    const LEVEL_ORDER = ["Level_0", "Level_1", "Level_2", "Level_3"];

    // === Шкафчики и Relayer ===
    // Игрок входит в радиус и запускается таймер:
    // успел открыть шкафчик по E, значит враг оглушен; не успел, значит засада и враг ходит первым
    const RELAYER_ENABLED = false; // при false шкафчики с Relayer открываются как пустые, без боя
    const RELAYER_AMBUSH_RADIUS = TILE * 3;
    const RELAYER_AMBUSH_DELAY = 1.5; // задержка до засады в секундах

    // === Призраки и контакт с врагами ===
    const GHOST_RANDOM_BATTLES = false;             // если false, призраки просто ходят как декорация без боев
    const GHOST_ATTACK_DELAY = 0.6;                 // сколько секунд призрак стоит вплотную перед атакой
    const GHOST_CHASE = true;                       // преследовать игрока, когда он близко
    const GHOST_SIGHT_TILES = 4;                    // дальность обзора призрака в клетках
    const AMBUSH_GRACE = 1.5;                       // пауза после возврата из боя, когда засады и автобой не срабатывают
    const ENEMY_CONTACT_DISTANCE = TILE * 0.5;      // дистанция до врага для начала боя (половина клетки)

    // Отдаленная камера для Level_0:
    // двигается плавно при выходе за края экрана, а с координаты abyssTriggerX сильно сдвигается вправо к пропасти
    const LEVEL_0_CAMERA = {
        x: 100,
        y: 92,
        scale: 0.85,
        margin: TILE,
        smooth: 6,
        abyssTriggerX: 160,
        abyssOffsetX: 72
    };

    // Все типы объектов, с которыми можно взаимодействовать по клавише E
    const INTERACTABLE_TYPES = ["Inspectable", "Document", "NPC", "Door", "Enemy", "Elevator", "Locker", "Ghost"];

    // Вывод отладочных сообщений, работает только при DEBUG = true
    const log = (...args) => { if (DEBUG) console.log(...args); };

    // Запускаем логику уровня, только если на макете есть объект Player
    const player = runtime.objects.Player ? runtime.objects.Player.getFirstInstance() : null;
    if (!player) {
        console.warn("Объект Player не найден: поставьте спрайт Player на этот макет.");
    } else {
        initLevel(player);
    }

    function initLevel(player) {
        const layoutName = runtime.layout.name;
        // Создаем стартовую партию, если ее еще нет
        if (globalThis.initPartyIfNeeded) globalThis.initPartyIfNeeded();
        const inventory = globalThis.gameInventory;
        const keys = globalThis.gameKeys;
        const tm = player.behaviors.TileMovement;

        // ==========================================
        // Сохранение состояния объектов уровня
        // ==========================================
        if (!globalThis.levelState[layoutName]) {
            globalThis.levelState[layoutName] = { removed: new Set(), returnPos: null, flags: new Set() };
        }
        const state = globalThis.levelState[layoutName];
        if (!state.flags) state.flags = new Set();   // flags хранит активированные лифты, открытые шкафчики и т.п.

        // Считает уникальный ключ объекта один раз при загрузке макета,
        // чтобы двигающиеся объекты (например призраки) не теряли свой ключ
        const keyCache = new Map();
        const entityKey = inst => {
            if (!keyCache.has(inst)) {
                const id = inst.instVars?.Id;
                keyCache.set(inst, id ? `${inst.objectType.name}#${id}` : `${inst.objectType.name}@${Math.round(inst.x)},${Math.round(inst.y)}`);
            }
            return keyCache.get(inst);
        };
        const markRemoved = inst => state.removed.add(entityKey(inst));

        // Возвращает все живые экземпляры типа на уровне и сразу удаляет те, что уже помечены убранными
        const liveCache = {};
        function getLive(typeName) {
            if (liveCache[typeName]) return liveCache[typeName];
            const type = runtime.objects[typeName];
            const alive = [];
            if (type) {
                for (const inst of type.getAllInstances()) {
                    if (state.removed.has(entityKey(inst))) inst.destroy();
                    else alive.push(inst);
                }
            }
            return (liveCache[typeName] = alive);
        }

        // ==========================================
        // Объекты уровня и подсказка взаимодействия
        // ==========================================
        const items = getLive("Item");
        const interactables = INTERACTABLE_TYPES.flatMap(getLive);
        const lockers = getLive("Locker");
        const ghosts = getLive("Ghost");
        const enemies = getLive("Enemy"); // список живых врагов на уровне
        const abysses = runtime.objects.abyss ? runtime.objects.abyss.getAllInstances() : [];

        const first = name => runtime.objects[name] ? runtime.objects[name].getFirstInstance() : null;

        // Прячем служебные объекты на старте макета
        for (const name of HIDDEN_ON_START) {
            const type = runtime.objects[name];
            if (type) for (const inst of type.getAllInstances()) inst.isVisible = false;
        }

        // Предупреждение в консоль, если интерактивные объекты или предметы лежат не на слое игрока
        const wrongLayer = new Set();
        for (const obj of [...interactables, ...items]) {
            if (obj.layer.name !== player.layer.name) wrongLayer.add(`${obj.objectType.name} (слой ${obj.layer.name})`);
        }
        if (wrongLayer.size) {
            console.warn(`Объекты стоят не на слое игрока "${player.layer.name}": ${[...wrongLayer].join(", ")}. ` +
                "Перенеси их на этот слой!");
        }

        // Создаем подсказку "E" и темную подложку под ней на слое GUI
        let hint = null;
        let hintBg = null;
        if (runtime.objects.HintText) {
            const hintType = runtime.objects.HintText;
            for (const inst of hintType.getAllInstances()) inst.destroy();
            const hintLayer = runtime.layout.getLayer(HINT_LAYER) || player.layer;

            if (runtime.objects.DialogPanel) {
                hintBg = runtime.objects.DialogPanel.createInstance(hintLayer.name, 0, 0);
                hintBg.colorRgb = DIALOG_UI.colors.bg;
                hintBg.width = TILE;
                hintBg.height = TILE;
                hintBg.isVisible = false;
                hintBg.moveToTop();
            }

            hint = hintType.createInstance(hintLayer.name, 0, 0);
            hint.text = INTERACT_LABEL;
            hint.horizontalAlign = "center";
            hint.verticalAlign = "center";
            hint.width = TILE;
            hint.height = TILE;
            if (HINT_FONT_PT) hint.sizePt = HINT_FONT_PT;
            hint.isVisible = false;
            hint.moveToTop();
        } else {
            console.warn("Объект HintText не найден!");
        }

        // Ставит игрока ровно в клетку сетки, сбрасывает угол и синхронизирует TileMovement
        function placePlayerOnGrid(targetX, targetY) {
            const snapX = Math.round(targetX / TILE) * TILE;
            const snapY = Math.round(targetY / TILE) * TILE;
            if (tm) tm.isEnabled = false;
            player.angle = 0;
            player.setPosition(snapX, snapY);
            player.moveToTop();
            if (tm) {
                tm.isEnabled = true;
                // Привязываем сетку к новой клетке, чтобы игрок не ехал дальше
                if (typeof tm.setGridPosition === "function") {
                    const gw = Number.isFinite(tm.gridWidth) && tm.gridWidth > 0 ? tm.gridWidth : TILE;
                    const gh = Number.isFinite(tm.gridHeight) && tm.gridHeight > 0 ? tm.gridHeight : TILE;
                    tm.setGridPosition(Math.round(snapX / gw), Math.round(snapY / gh));
                }
            }
            // Возвращаем точные координаты клетки после привязки
            player.setPosition(snapX, snapY);
        }

        // === Стартовая позиция и спутники ===
        const spawn = state.returnPos || LEVEL_STARTS[layoutName];
        const savedFacing = state.returnFacing || null;
        state.returnPos = null;
        state.returnFacing = null;
        if (spawn) {
            // Возвращаем игрока ровно в клетку сетки, откуда начался бой или старт уровня
            placePlayerOnGrid(spawn.x, spawn.y);
        }

        // Выставляем камеру на старте макета
        if (layoutName === "Level_0") {
            runtime.layout.scrollTo(LEVEL_0_CAMERA.x, LEVEL_0_CAMERA.y);
            player.layer.scale = LEVEL_0_CAMERA.scale;
        } else {
            const startCam = clampCameraPos(player.x, player.y);
            runtime.layout.scrollTo(startCam.x, startCam.y);
        }

        // Ставит спутников на уровне
        const levelStart = LEVEL_STARTS[layoutName];
        if (levelStart && runtime.objects.NPC) {
            const companionOffsets = {
                he:  { dx: 0, dy: -TILE },
                she: { dx: 0,  dy: TILE }
            };
            const existingNpcs = getLive("NPC");

            for (const [compId, offset] of Object.entries(companionOffsets)) {
                let npc = existingNpcs.find(n => n.instVars?.dialogId === compId);
                if (!npc) {
                    npc = runtime.objects.NPC.createInstance(player.layer.name, levelStart.x + offset.dx, levelStart.y + offset.dy);
                    if (npc.instVars) npc.instVars.dialogId = compId;
                    try { npc.setAnimation(compId); } catch (_) {}
                    interactables.push(npc);
                } else {
                    npc.setPosition(levelStart.x + offset.dx, levelStart.y + offset.dy);
                }
                // Поворот спутников вправо на всех уровнях (кадр 0 влево, кадр 1 вправо)
                npc.animationFrame = 1;
            }
        }

        // ==========================================
        // Состояние уровня и затемнение экрана
        // ==========================================
        let isDialogOpen = false;
        let dialogChoices = null;
        let speaker = "";
        let selected = 0;
        let nearAbyss = false;
        let leaving = false;

        // Создаем объект плавного затемнения экрана на слое GUI
        let fade = null;
        if (runtime.objects.FadeOverlay) {
            const fadeType = runtime.objects.FadeOverlay;
            for (const inst of fadeType.getAllInstances()) inst.destroy();
            const fadeLayer = runtime.layout.getLayer(HINT_LAYER) || player.layer;
            fade = fadeType.createInstance(fadeLayer.name, 0, 0);
            fade.opacity = 0;
            fade.moveToTop();
        }

        let fadeActive = false;
        let fadeFrom = 0, fadeTarget = 0, fadeDuration = 1, fadeElapsed = 0, fadeCallback = null;

        // Растягивает FadeOverlay ровно на текущий видимый экран
        function setFadeSize() {
            if (!fade) return;
            const vp = fade.layer.getViewport();
            fade.x = (vp.left + vp.right) / 2;
            fade.y = (vp.top + vp.bottom) / 2;
            fade.width = vp.right - vp.left;
            fade.height = vp.bottom - vp.top;
        }

        // Плавно меняет прозрачность FadeOverlay до target за duration секунд, затем вызывает callback
        function fadeTo(target, duration, callback) {
            if (!fade) { if (callback) callback(); return; }
            keys.clear();
            setFadeSize();
            fade.moveToTop();
            fadeFrom = fade.opacity;
            fadeTarget = target;
            fadeDuration = Math.max(0.0001, duration);
            fadeElapsed = 0;
            fadeCallback = callback || null;
            fadeActive = true;
        }

        // Обновляет анимацию затемнения каждый кадр
        function updateFade(dt) {
            if (!fadeActive) return;
            setFadeSize();
            fadeElapsed += dt;
            const t = Math.min(1, fadeElapsed / fadeDuration);
            fade.opacity = fadeFrom + (fadeTarget - fadeFrom) * t;
            if (t >= 1) {
                fadeActive = false;
                const cb = fadeCallback;
                fadeCallback = null;
                if (cb) cb();
            }
        }

        // Направление взгляда игрока и поворот спрайта (кадр 0 вправо, кадр 1 влево)
        let facingX = savedFacing ? savedFacing.x : 0;
        let facingY = savedFacing ? savedFacing.y : 1;
        function updatePlayerFlip(fx) {
            if (fx < 0) player.animationFrame = 1;
            else if (fx > 0) player.animationFrame = 0;
        }
        updatePlayerFlip(facingX);

        let inputCooldown = 0.3;          // короткая пауза ввода после открытия окон и переходов
        let lastHintObj = null;           // последний объект под подсказкой (для отладки)
        let ambushGrace = AMBUSH_GRACE;   // таймер защиты от мгновенного повторного боя

        // Короткие проверки клавиш навигации и подтверждения
        const isUp = code => code === "ArrowUp" || code === "KeyW";
        const isDown = code => code === "ArrowDown" || code === "KeyS";
        const isConfirm = e => !e.repeat && (e.code === "Enter" || e.code === "Space" || e.code === INTERACT_CODE);

        // ==========================================
        // Диалоги
        // ==========================================
        // База текстов диалогов; ключ соответствует переменной dialogId у объекта на уровне
        const DIALOG_DATABASE = {
            "samopicec_1": { name: "...", text: "..." },
            "broken_satellite": { name: "...", text: "..." },
            "npc_1": {
                name: "НЕКТО",
                text: "Привет. Ты в норме?",
                choices: [
                    {
                        label: "Да.",
                        action: () => openDialog("Понятно.", [
                            { label: "Хорошо. Хорошо.", action: () => openDialog("Ну-ну.") },
                            { label: "Чего?", action: () => openDialog("...") }
                        ])
                    },
                    { label: "Нет.", action: () => openDialog("Ага, по тебе видно.") }
                ]
            },
            "he": { name: "ОН", text: "..." },
            "she": { name: "ОНА", text: "..." },
            "ghost_default": { name: "ПРИЗРАК", text: "..." }
        };

        // Ставит объект левым верхним углом в (x, y), независимо от его точки привязки
        function placeTopLeft(inst, x, y) {
            inst.setPosition(x, y);
            const bb = inst.getBoundingBox();
            inst.x += x - bb.left;
            inst.y += y - bb.top;
        }

        let dialogPages = [];
        let dialogPageIndex = 0;
        const dialogDynamic = [];
        let dialogChoiceBoxes = [];

        const _measureCanvas = document.createElement("canvas");
        const _measureCtx = _measureCanvas.getContext("2d");
        let cachedDialogFont = null;

        // Читает актуальный шрифт из объекта DialogText (подхватит новый шрифт автоматически при смене)
        function getDialogFontFace() {
            if (cachedDialogFont) return cachedDialogFont;
            const textType = runtime.objects.DialogText;
            if (textType) {
                const existing = textType.getFirstInstance();
                if (existing?.fontFace) {
                    cachedDialogFont = existing.fontFace;
                    return cachedDialogFont;
                }
                const tmp = textType.createInstance(player.layer.name, -9999, -9999);
                const face = tmp.fontFace;
                tmp.destroy();
                if (face) {
                    cachedDialogFont = face;
                    return cachedDialogFont;
                }
            }
            return DEFAULT_FONT_FACE;
        }

        // Разбивает текст на страницы по реальной ширине строки в пикселях (общая для диалогов и документов)
        function paginateText(rawText, maxWidthPx, linesPerPage, fontPt) {
            const cleanFont = String(getDialogFontFace()).replace(/^["']|["']$/g, "");
            _measureCtx.font = `${fontPt}pt "${cleanFont}"`;

            const safeWidth = Math.max(10, maxWidthPx - 4);
            const measure = str => _measureCtx.measureText(str).width;
            const lines = [];

            for (const paragraph of String(rawText).split("\n")) {
                if (paragraph === "") {
                    lines.push("");
                    continue;
                }

                const words = paragraph.split(" ");
                let currentLine = "";

                for (const word of words) {
                    if (measure(word) > safeWidth) {
                        if (currentLine) {
                            lines.push(currentLine);
                            currentLine = "";
                        }
                        let chunk = "";
                        for (const ch of word) {
                            if (chunk && measure(chunk + ch) > safeWidth) {
                                lines.push(chunk);
                                chunk = ch;
                            } else {
                                chunk += ch;
                            }
                        }
                        currentLine = chunk;
                        continue;
                    }

                    const candidate = currentLine ? `${currentLine} ${word}` : word;
                    if (!currentLine || measure(candidate) <= safeWidth) {
                        currentLine = candidate;
                    } else {
                        lines.push(currentLine);
                        currentLine = word;
                    }
                }
                if (currentLine) lines.push(currentLine);
            }

            const pages = [];
            for (let i = 0; i < lines.length; i += linesPerPage) {
                pages.push(lines.slice(i, i + linesPerPage).join("\n"));
            }
            return pages.length ? pages : [""];
        }

        // Разбивает текст диалога (когда есть варианты выбора, оставляет до 2 строк на страницу)
        function paginateDialogText(rawText, hasChoices = false) {
            const { w, fontPt, maxLines } = DIALOG_UI;
            const linesPerPage = hasChoices ? Math.min(2, maxLines) : maxLines;
            return paginateText(rawText, w - 10, linesPerPage, fontPt);
        }

        // Создает прямоугольник окна диалога из DialogPanel
        function makeDialogRect(layerName, x, y, w, h, rgb) {
            const r = runtime.objects.DialogPanel.createInstance(layerName, 0, 0);
            r.width = w;
            r.height = h;
            r.colorRgb = rgb;
            placeTopLeft(r, x, y);
            dialogDynamic.push(r);
        }

        // Создает текстовый блок диалога из DialogText
        function makeDialogText(layerName, x, y, w, h, str, rgb, pt = DIALOG_UI.fontPt) {
            const t = runtime.objects.DialogText.createInstance(layerName, 0, 0);
            t.width = w;
            t.height = h + DIALOG_UI.textPad;
            if (pt) t.sizePt = pt;
            t.text = str;
            t.fontColor = rgb;
            placeTopLeft(t, x, y);
            dialogDynamic.push(t);
            return t;
        }

        // Удаляет все созданные элементы текущего окна диалога
        function clearDialogUi() {
            for (const inst of dialogDynamic) inst.destroy();
            dialogDynamic.length = 0;
            dialogChoiceBoxes = [];
        }

        // Перерисовывает окно диалога, текущую страницу и варианты выбора
        function redrawDialog() {
            clearDialogUi();
            if (!isDialogOpen) return;
            if (!runtime.objects.DialogPanel || !runtime.objects.DialogText) {
                console.warn("Диалог: не найдены объекты DialogPanel или DialogText.");
                return;
            }

            const layerName = (runtime.layout.getLayer(HINT_LAYER) || player.layer).name;
            const { x, y, w, h, colors } = DIALOG_UI;
            const c = dialogChoices || [];

            makeDialogRect(layerName, x, y, w, h, colors.border);
            makeDialogRect(layerName, x + 1, y + 1, w - 2, h - 2, colors.bg);

            let textY = y + 4;
            if (speaker) {
                makeDialogText(layerName, x + 5, textY, w - 10, 10, speaker, colors.name);
                textY += 10;
            }

            const isLastPage = dialogPageIndex >= dialogPages.length - 1;
            const currentText = dialogPages[dialogPageIndex] || "";
            const showChoices = isLastPage && c.length > 0;

            const textH = showChoices ? (h - (textY - y) - 21) : (h - (textY - y) - 4);
            makeDialogText(layerName, x + 5, textY, w - 10, Math.max(10, textH), currentText, colors.text);

            // Если впереди еще есть страницы, показываем троеточие в правом нижнем углу
            if (!isLastPage) {
                makeDialogText(layerName, x + w - 12, y + h - 11, 8, 10, "...", colors.select);
            }

            // Варианты ответа показываются только на последней странице
            if (showChoices) {
                c.slice(0, 2).forEach((choice, i) => {
                    const cy = y + h - 21 + i * 10;
                    const active = i === selected;
                    if (active) makeDialogText(layerName, x + 5, cy, 6, 10, ">", colors.select);
                    const labelInst = makeDialogText(
                        layerName, x + 12, cy, w - 17, 10,
                        choice.label ?? (i === 0 ? "Да" : "Нет"),
                        active ? colors.select : colors.text
                    );
                    dialogChoiceBoxes.push({ index: i, inst: labelInst });
                });
            }
        }

        // Открывает окно диалога с текстом и необязательными вариантами выбора
        function openDialog(text = "Null", choices = null) {
            clearDialogUi();
            isDialogOpen = true;
            dialogPages = paginateDialogText(text, Boolean(choices && choices.length > 0));
            dialogPageIndex = 0;
            dialogChoices = choices;
            selected = 0;
            keys.clear();
            inputCooldown = 0.2;
            if (hint) hint.isVisible = false;
            if (hintBg) hintBg.isVisible = false;
            redrawDialog();
        }

        // Закрывает окно диалога и возвращает управление
        function closeDialog() {
            if (!isDialogOpen) return;
            isDialogOpen = false;
            dialogChoices = null;
            keys.clear();
            inputCooldown = 0.2;
            clearDialogUi();
        }

        // ==========================================
        // Полноэкранные документы и тексты
        // ==========================================
        // База документов; ключ соответствует переменной docId у объекта Document
        const DOCUMENT_DATABASE = {
            "newspaper_1": {
                title: "ГАЗЕТА",
                text: "Здесь будет текст газетной вырезки. Длинный текст автоматически разобьется на несколько страниц. Здесь будет текст газетной вырезки. Длинный текст автоматически разобьется на несколько страниц. Здесь будет текст газетной вырезки. Длинный текст автоматически разобьется на несколько страниц. Здесь будет текст газетной вырезки. Длинный текст автоматически разобьется на несколько страниц. Здесь будет текст газетной вырезки. Длинный текст автоматически разобьется на несколько страниц. Здесь будет текст газетной вырезки. Длинный текст автоматически разобьется на несколько страниц. Здесь будет текст газетной вырезки. Длинный текст автоматически разобьется на несколько страниц."
            },
            
            // === Начальные обучающие подсказки ===
            "hint_controls": {
                title: "УПРАВЛЕНИЕ",
                text: "Перемещение: WASD или стрелки.\nВзаимодействие: E.\nПодтвердить: Enter, закрыть окно: Esc.\n\nОсматривай окружение и ищи путь вниз. Чтобы перейти на следующий уровень шахты, нужно найти и запустить лифт."
            },
            "hint_inventory": {
                title: "ИНВЕНТАРЬ",
                text: "Нажми I, чтобы открыть инвентарь. Вкладки переключаются клавишами A и D.\nВ \"Леч.\" лежат расходники, в \"Ключи\" попадают предметы для запертых дверей, а в \"Зап.\" сохраняются все найденные тексты, чтобы их можно было перечитать.\nРядом находится первая запись. Возьми её."
            },
            "hint_party": {
                title: "ОТРЯД",
                text: "С тобой двое спутников: Он и Она. На локации они ждут у входа, но в бою ты управляешь всеми тремя.\nТы универсальный боец. Он силён в физическом и огнестрельном уроне, Она в магии и лечении. Береги себя: если погибнет главный герой, игра закончится."
            },
            "hint_battle": {
                title: "ОСНОВЫ БОЯ",
                text: "Бой пошаговый. Иконки под отрядом показывают, сколько действий осталось на этот ход.\nИщи слабости врагов: попадание по уязвимости или крит тратит лишь пол-иконки и даёт лишнее действие. Промах или удар по сопротивлению сжигают дополнительную иконку."
            },
            "hint_actions": {
                title: "ДЕЙСТВИЯ В БОЮ",
                text: "Удар оружием бесплатен. Физические навыки тратят здоровье, а магия и лечение тратят SP.\nВ бою также доступны \"Анализ\" (показывает слабости врага), \"Предмет\" и \"Защита\" (снижает урон вдвое на ход и не даёт врагу бонус за слабость). Эти действия тратят одну иконку."
            },
            "hint_cards": {
                title: "КАРТОЧКИ УМЕНИЙ",
                text: "В игре нет уровней и обычной прокачки. Новые навыки выпадают в виде карточек после побед над врагами.\nОткрой инвентарь (I, вкладка \"Карт.\"), чтобы обучить навыку себя или спутников. Если все слоты заняты, старое умение можно заменить на новое."
            },
            "hint_near_door": {
                title: "ДВЕРЬ",
                text: "Эту дверь тебе предстоит открыть. Найди ключ."
            },

            "phone_note_1": {
                title: "ЗАПИСЬ 1",
                text: "Прошлой ночью я уснул в своей кровати. Сегодня я просыпаюсь на земляном полу. Я могу ошибаться, но комната кажется очень просторной и практически пустой. В углу сидел человек, поедающий пневматическую дрель.\nЗвук миллиона одновременно скрежещущих зубов оказался очень эротичным ощущением. Бурление масла щекотало барабанные перепонки.\nЯ не был привязан или закован в кандалы. Я просто сидел там, на земле, погружённый в транс. Я ощутил странное желание доказать что-то <неразборчиво>. Невероятно."
            },
            "phone_note_2": {
                title: "ЗАПИСЬ 2",
                text: "Его глаза сравнялись с моими. Хотелось отпрянуть, но я сидел, нервно улыбался и ждал. Я знал, что он может выплюнуть в меня лезвие.\nОн и в самом деле начал в меня плеваться. Но то, что он выплюнул, не было похоже на лезвие. Это было что-то вроде жижи, но не совсем.\nОн издал странный звук и начал облизывать моё лицо. Собрал комнату в кучу. Дух захватывает. Продолжение следует."
            },
            "phone_note_3": {
                title: "ЗАПИСЬ 3",
                text: "Хрусть-хрусть. Его шея произнесла эти слова в таком порядке. Он был полон ложных мечтаний и аморальной ауры. И парши. Я мог это унюхать. Он сорвал с себя пожелтевшую майку. Под ней была белая майка. Он надел шляпу неизвестного происхождения. Хрюкая, он выплюнул что-то, напоминающее остатки легкого. Это был <неразборчиво>? Отвратительное шипение восхитительно действовало на мои чувства.\n\n- Это прорыв, - сказал я. Ошибка.\n\nОн повернулся, указал на меня костлявым пальцем и сказал:\n\n- Молчи, пока к тебе не обратятся!\n\nМое возбуждение было мгновенно подавлено."
            },
            "phone_note_4": {
                title: "ЗАПИСЬ 4",
                text: "Я увидел, как поднимается чёрная занавесь. Не совсем. Хрусть-хрусть. Таково было моё настроение. Ничто превратилось в большее ничто. Неужели меня проглатывает что-то неописуемое? Типа.\n\nОн потел так сильно, что превращался в <неразборчиво>. Углы комнаты уже приближались к центру, настолько сильно эти рабы мешали своё тесто ненависти. Как часы. Ничто не могло бы разорвать эту удушающую хватку. Я проглотил свои мысли и убедился, что смотрю на Него. Он превратил месиво в кашу. А затем... Случилось это."
            },
            "phone_note_5": {
                title: "ЗАПИСЬ 5",
                text: "Он повернул голову так быстро что разнёс всю комнату на части. Ржавчина превращалась в грязь.\n\n- Ты так кого-нибудь убьешь, - сказал Он, хлеща языком.\n\nЖестокость и насилие. Ну и напев. Пошлый и наглый. Я поднялся с пола и кивнул. Каждая капля крови текла именно так, как нужно. Он чувствовал такие вещи"
            },
            "phone_note_6": {
                title: "ЗАПИСЬ 6",
                text: "Когда я заглянул в бездну, я увидел отсутствие ничего. Волну ничего, если хотите.\n\nОн сорвал с себя пожелтевшую майку. Под ней был унылый коричневый костюм. Он надел грязные кожаные ботинки на мою шею и толкнул меня в дыру.\n\nОн и остальные участники сборища последовали за мной.\n\nНе знаю есть ли у них имена."
            },
            "phone_note_7": {
                title: "ЗАПИСЬ 7",
                text: "маленький барабанщик играл парам пам пам а большой барабанщик стонал в этом я был уверен\n\nон топнул ногой и шепнул тишиной превратившейся в оглушающий шум он вдавил что то в землю\n\nубийство казалось вечным в конце маленький проход или большой проем"
            },
            "phone_note_8": {
                title: "ЗАПИСЬ 8",
                text: "чух чух чух с таким звуком он уходил\n\nдумаю это и есть другое измерение\n\nя уже начал было шевелить губами собираясь заговорить как он вдруг закрыл мне рот ладонью его пальцы сжимали мой рот я снова повернулся увидел тающие воспоминания и яркие отрывки смутных идей\n\nконец или начало был близок я закрыл глаза в ожидании"
            },
            "phone_note_9": {
                title: "ЗАПИСЬ 9",
                text: "мы кружились вокруг отверстия разума охваченные неуверенностью регрессируя в бессмыслицу выход из всего что было и будет и было бы был окончен теперь что есть я до мозга костей напуган он режет себя садовым инструментом просто потому что мы подходим к вагону и он запрыгивает и зовет меня внутрь путешествие продолжается и черные птицы кружат в театре наших мозгов"
            },
            "phone_note_10": {
                title: "ЗАПИСЬ 10",
                text: "В прошлом я был абсолютным ничтожеством. Я был никем, бесцельно блуждающим по шатким границам своей хрупкой ментальной клетки. Мне необходимо было спасение. Он и стал моим спасителем.\n\nМне не нужны любовь или желание. Мне нужно рациональное понимание. Мне нужна живописная реальность. Мне нужна цельная картина настоящей жизни.\n\nМне нужна грязь."
            }
        };

        let isDocumentOpen = false;
        let docTitle = "";
        let docPages = [];
        let docPageIndex = 0;
        const docDynamic = [];

        // Создает прямоугольник окна документа (задник, рамка или фон)
        function makeDocRect(layerName, x, y, w, h, rgb, opacity = 1) {
            const r = runtime.objects.DialogPanel.createInstance(layerName, 0, 0);
            r.width = w;
            r.height = h;
            r.colorRgb = rgb;
            r.opacity = opacity;
            placeTopLeft(r, x, y);
            docDynamic.push(r);
            return r;
        }

        // Создает текстовый блок внутри окна документа
        function makeDocText(layerName, x, y, w, h, str, rgb, pt = DOC_UI.fontPt, align = "left") {
            const t = runtime.objects.DialogText.createInstance(layerName, 0, 0);
            t.width = w;
            t.height = h + DOC_UI.textPad;
            if (pt) t.sizePt = pt;
            t.horizontalAlign = align;
            t.verticalAlign = "top";
            t.text = str;
            t.fontColor = rgb;
            placeTopLeft(t, x, y);
            docDynamic.push(t);
            return t;
        }

        // Удаляет все элементы текущего окна документа
        function clearDocumentUi() {
            for (const inst of docDynamic) inst.destroy();
            docDynamic.length = 0;
        }

        // Перерисовывает полноэкранное окно документа и текущую страницу
        function redrawDocument() {
            clearDocumentUi();
            if (!isDocumentOpen) return;
            if (!runtime.objects.DialogPanel || !runtime.objects.DialogText) {
                console.warn("Документ: не найдены объекты DialogPanel или DialogText.");
                return;
            }

            const layerName = (runtime.layout.getLayer(HINT_LAYER) || player.layer).name;
            const { x, y, w, h, padX, colors } = DOC_UI;

            // Полупрозрачный темный задник поверх игры
            makeDocRect(layerName, 0, 0, 160, 144, colors.backdrop, DOC_UI.backdropOpacity);

            // Рамка и фон панели документа
            makeDocRect(layerName, x, y, w, h, colors.border);
            makeDocRect(layerName, x + 1, y + 1, w - 2, h - 2, colors.bg);

            // Желтый заголовок по центру
            let textY = y + 5;
            if (docTitle) {
                makeDocText(layerName, x + padX, textY, w - padX * 2, 10, docTitle, colors.title, DOC_UI.fontPt, "center");
                textY += 12;
            }

            // Белый текст текущей страницы
            const currentText = docPages[docPageIndex] || "";
            const textH = h - (textY - y) - 13;
            makeDocText(layerName, x + padX, textY, w - padX * 2, Math.max(10, textH), currentText, colors.text);

            // Маленькая подсказка управления внизу окна
            const footer = docPages.length > 1
                ? `${docPageIndex + 1}/${docPages.length}  A/D: лист.  Esc: закр.`
                : "E/Esc: закрыть";
            makeDocText(layerName, x + padX, y + h - 10, w - padX * 2, 8, footer, colors.hint, DOC_UI.hintFontPt, "center");
        }

        // Открывает полноэкранный документ и разбивает его на страницы
        function openDocument(title = "", text = "") {
            clearDocumentUi();
            isDocumentOpen = true;
            docTitle = title;
            docPages = paginateText(text, DOC_UI.w - DOC_UI.padX * 2, DOC_UI.maxLines, DOC_UI.fontPt);
            docPageIndex = 0;
            keys.clear();
            inputCooldown = 0.2;
            if (hint) hint.isVisible = false;
            if (hintBg) hintBg.isVisible = false;
            redrawDocument();
        }

        // Закрывает документ через плавное затемнение
        function closeDocument() {
            if (!isDocumentOpen) return;
            fadeTo(1, DOC_UI.fadeDuration, () => {
                isDocumentOpen = false;
                docTitle = "";
                docPages = [];
                docPageIndex = 0;
                clearDocumentUi();
                keys.clear();
                inputCooldown = 0.2;
                fadeTo(0, DOC_UI.fadeDuration);
            });
        }

        // ==========================================
        // Меню инвентаря (отрисовка и управление)
        // ==========================================
        let isInventoryOpen = false;

        // Режимы окна: supplies, cards, keys, notes, equip, select_member, select_heal_target, replace, equip_member, member_slots

        const MAIN_TABS = ["supplies", "cards", "keys", "notes", "equip"];
        const MAIN_TAB_LABELS = { supplies: "Леч.", cards: "Карт.", keys: "Ключи", notes: "Зап.", equip: "Экип." };
        let invMode = "supplies";
        let invSelected = 0;
        let notesScroll = 0;
        let invEntries = [];
        let pendingCardId = null;      // полная строка предмета вида "card:dia"
        let pendingSkillId = null;     // ID умения вида "dia"
        let pendingMember = null;      // выбранный член партии
        let pendingHealItemId = null;  // ID лечащего предмета для выбора цели
        let pendingEquipId = null;     // строка предмета вида "weapon:..." или "equip:..."
        let combineQueue = [];         // очередь объединяемых ключевых предметов (сбрасывается при закрытии/Esc)
        let keyActionMenu = false;     // открыт ли выбор действия в нижнем меню для ключа
        let keyActionIndex = 0;        // выбранный пункт в нижнем меню (0 Использовать, 1 Объединить)
        const invDynamic = [];

        // Создает прямоугольник окна инвентаря из InvPanel
        function makeInvRect(layerName, x, y, w, h, rgb) {
            const r = runtime.objects.InvPanel.createInstance(layerName, 0, 0);
            r.width = w;
            r.height = h;
            r.colorRgb = rgb;
            placeTopLeft(r, x, y);
            invDynamic.push(r);
        }

        // Создает текстовый блок окна инвентаря из InvText
        function makeInvText(layerName, x, y, w, h, str, rgb, pt = INV_UI.fontPt, align = "left") {
            const t = runtime.objects.InvText.createInstance(layerName, 0, 0);
            t.width = w;
            t.height = h + INV_UI.textPad;
            if (pt) t.sizePt = pt;
            t.horizontalAlign = align;
            t.verticalAlign = "top";
            t.text = str;
            t.fontColor = rgb;
            placeTopLeft(t, x, y);
            invDynamic.push(t);
        }

        // Создает иконку предмета окна инвентаря из InvIcon; active рисует кружок-выделение поверх
        function makeInvIcon(layerName, x, y, iconName, active = false) {
            if (!runtime.objects.InvIcon) return;
            const ic = runtime.objects.InvIcon.createInstance(layerName, 0, 0);
            ic.width = INV_GRID.iconSize;
            ic.height = INV_GRID.iconSize;
            try { ic.setAnimation(iconName); } catch (e) {
                try { ic.setAnimation("default"); } catch (e2) { /* нет такого кадра — оставляем как есть */ }
            }
            placeTopLeft(ic, x, y);
            invDynamic.push(ic);

            if (active && runtime.objects.InvSelect) {
                const sel = runtime.objects.InvSelect.createInstance(layerName, 0, 0);
                const pad = 3;
                sel.width = INV_GRID.iconSize + pad * 2;
                sel.height = INV_GRID.iconSize + pad * 2;
                placeTopLeft(sel, x - pad, y - pad);
                invDynamic.push(sel);
            }
        }

        // Удаляет все созданные элементы окна инвентаря
        function clearInventoryUi() {
            for (const inst of invDynamic) inst.destroy();
            invDynamic.length = 0;
        }

        // Разбирает строку снаряжения ("weapon:..." или "equip:...") и берет данные из базы DB
        function parseEquipItem(id) {
            if (id.startsWith("weapon:")) {
                const key = id.slice(7);
                const data = globalThis.DB?.WEAPONS?.[key];
                return data ? { slot: "weapon", key, prefix: "weapon:", data } : null;
            }
            if (id.startsWith("equip:")) {
                const key = id.slice(6);
                const data = globalThis.DB?.EQUIPMENT?.[key];
                return data ? { slot: data.slot || "armor", key, prefix: "equip:", data } : null;
            }
            return null;
        }

        // Считает суммарный бонус защиты персонажа от брони и аксессуара в процентах
        function getMemberDefPct(member) {
            let def = 0;
            if (member.armor) def += globalThis.DB?.EQUIPMENT?.[member.armor]?.def || 0;
            if (member.accessory) def += globalThis.DB?.EQUIPMENT?.[member.accessory]?.def || 0;
            return def;
        }

        // Превращает внутренний ID предмета в понятную подпись для списка
        function formatItemName(id) {
            if (id.startsWith("card:")) {
                const skillId = id.slice(5);
                const skillName = globalThis.DB?.SKILLS?.[skillId]?.name || skillId;
                return `Карта: ${skillName}`;
            }
            const eq = parseEquipItem(id);
            if (eq) {
                const tag = eq.slot === "weapon" ? "Ор" : (eq.slot === "armor" ? "Бр" : "Ак");
                return `${tag}: ${eq.data.name}`;
            }
            return id;
        }

        // Таблица соответствия id предмета из DB.ITEMS и имени анимации в InvIcon
        const ITEM_ICON_NAMES = {
            "Аптечка":    "medkit",
            "Ампула":     "ampule",
            "Белый елей": "white_oil",
            "Аглаофотис": "aglaophotis",
            "Спрей":      "spray",
            "Гемостатик": "hemostatic"
        };

        // Возвращает имя кадра анимации InvIcon для предмета
        function getItemIcon(id) {
            if (id.startsWith("card:")) return "card";
            const eq = parseEquipItem(id);
            if (eq) return eq.slot; // "weapon" | "armor" | "accessory"
            if (ITEM_ICON_NAMES[id]) return ITEM_ICON_NAMES[id];
            return id;
        }

        // Обрезает текст под ширину ячейки сетки
        function truncateLabel(str, cellW) {
            const maxChars = Math.max(3, Math.floor(cellW / 9));
            if (str.length <= maxChars) return str;
            return str.slice(0, maxChars - 1) + "…";
        }

        // === Форматирование названия предмета в нижнем окне ===
        let cachedInvFont = null;

        // Читает актуальный шрифт из объекта InvText
        function getInvFontFace() {
            if (cachedInvFont) return cachedInvFont;
            const textType = runtime.objects.InvText;
            if (textType) {
                const existing = textType.getFirstInstance();
                if (existing?.fontFace) {
                    cachedInvFont = existing.fontFace;
                    return cachedInvFont;
                }
                const tmp = textType.createInstance(player.layer.name, -9999, -9999);
                const face = tmp.fontFace;
                tmp.destroy();
                if (face) {
                    cachedInvFont = face;
                    return cachedInvFont;
                }
            }
            return getDialogFontFace();
        }

        // Обрезает длинное название в нижнем окне до первого слова с тремя точками
        function fitHudLabel(str, maxWidthPx, fontPt) {
            const text = String(str || "").trim();
            if (!text) return "";

            const cleanFont = String(getInvFontFace()).replace(/^["']|["']$/g, "");
            _measureCtx.font = `${fontPt}pt "${cleanFont}"`;
            const safeWidth = Math.max(10, maxWidthPx - 3);
            const measure = s => _measureCtx.measureText(s).width;

            if (measure(text) <= safeWidth) return text;

            const firstWord = text.split(/\s+/)[0];
            if (measure(`${firstWord}...`) <= safeWidth) return `${firstWord}...`;

            let cut = firstWord;
            while (cut.length > 1 && measure(`${cut}...`) > safeWidth) {
                cut = cut.slice(0, -1);
            }
            return `${cut}...`;
        }

        // Подбирает максимальный кегль (не крупнее startPt), при котором текст целиком влезает в maxWidthPx.
        // Ничего не обрезает — если даже minPt не влезает, возвращает minPt как есть (текст может вылезти за край).
        function fitFontSizeNoTruncate(str, maxWidthPx, startPt, minPt = 2) {
            const text = String(str || "");
            if (!text) return startPt;

            const cleanFont = String(getInvFontFace()).replace(/^["']|["']$/g, "");
            const safeWidth = Math.max(10, maxWidthPx - 3);
            const measure = s => _measureCtx.measureText(s).width;

            for (let pt = startPt; pt >= minPt; pt -= 0.5) {
                _measureCtx.font = `${pt}pt "${cleanFont}"`;
                if (measure(text) <= safeWidth) return pt;
            }
            return minPt;
        }

        // === Разбор и приведение имен предметов ===
        // Поиск расходника в DB.ITEMS по русскому названию или английскому имени иконки
        function resolveSupplyKey(rawId) {
            const clean = String(rawId || "").trim();
            if (!clean) return null;

            const stripped = clean.replace(/^(supply|item|heal):/i, "").trim();
            const lower = stripped.toLowerCase();
            const dbItems = globalThis.DB?.ITEMS || {};

            if (dbItems[stripped]) return stripped;

            // Поиск без учета регистра по ключам и названиям в DB.ITEMS
            for (const [key, data] of Object.entries(dbItems)) {
                if (key.toLowerCase() === lower) return key;
                if (data?.name && data.name.toLowerCase() === lower) return key;
            }

            // Поиск по английским именам иконок (medkit, ampule, white_oil, aglaophotis, spray)
            for (const [ruKey, iconName] of Object.entries(ITEM_ICON_NAMES)) {
                if (iconName.toLowerCase() === lower || ruKey.toLowerCase() === lower) {
                    if (dbItems[ruKey]) return ruKey;
                    if (dbItems[iconName]) return iconName;
                    return ruKey;
                }
            }

            return null;
        }

        // Поиск умения в DB.SKILLS по ключу или названию без учета регистра
        function resolveSkillKey(rawSkill) {
            const clean = String(rawSkill || "").trim();
            if (!clean) return null;

            const lower = clean.toLowerCase();
            const skills = globalThis.DB?.SKILLS || {};
            if (skills[clean]) return clean;

            for (const [key, data] of Object.entries(skills)) {
                if (key.toLowerCase() === lower) return key;
                if (data?.name && data.name.toLowerCase() === lower) return key;
            }

            return null;
        }

        // Приводит строку ItemType к единому формату для вкладок инвентаря и боя
        function normalizeItemId(rawId) {
            const clean = String(rawId ?? "").trim();
            if (!clean) return "";

            // Карточка умения с префиксом card: в любом регистре
            if (/^card:/i.test(clean)) {
                const rawSkill = clean.slice(5).trim();
                const skillKey = resolveSkillKey(rawSkill);
                return `card:${skillKey || rawSkill.toLowerCase()}`;
            }

            // Снаряжение с префиксом weapon: или equip: в любом регистре
            if (/^weapon:/i.test(clean)) {
                const rawKey = clean.slice(7).trim();
                const weapons = globalThis.DB?.WEAPONS || {};
                const match = Object.keys(weapons).find(k => k.toLowerCase() === rawKey.toLowerCase());
                return `weapon:${match || rawKey}`;
            }
            if (/^equip:/i.test(clean)) {
                const rawKey = clean.slice(6).trim();
                const equips = globalThis.DB?.EQUIPMENT || {};
                const match = Object.keys(equips).find(k => k.toLowerCase() === rawKey.toLowerCase());
                return `equip:${match || rawKey}`;
            }

            // Расходники для вкладки Леч.
            const supplyKey = resolveSupplyKey(clean);
            if (supplyKey) return supplyKey;

            // Умение без префикса card: (например, dia или Cleave)
            const bareSkill = resolveSkillKey(clean);
            if (bareSkill) return `card:${bareSkill}`;

            // Оружие или броня без префикса
            const lower = clean.toLowerCase();
            for (const [key, data] of Object.entries(globalThis.DB?.WEAPONS || {})) {
                if (key.toLowerCase() === lower || data?.name?.toLowerCase() === lower) {
                    return `weapon:${key}`;
                }
            }
            for (const [key, data] of Object.entries(globalThis.DB?.EQUIPMENT || {})) {
                if (key.toLowerCase() === lower || data?.name?.toLowerCase() === lower) {
                    return `equip:${key}`;
                }
            }

            return clean;
        }

        // Определяет, к какой вкладке инвентаря относится предмет
        function matchesCategory(id, category) {
            const norm = normalizeItemId(id);
            const isCard = norm.startsWith("card:");
            const isSupply = Boolean(globalThis.DB?.ITEMS?.[norm]) || Boolean(ITEM_ICON_NAMES[norm]);
            if (category === "cards") return isCard;
            if (category === "supplies") return isSupply;
            // Снаряжение и квестовые предметы попадают во вкладку Ключи
            if (category === "keys") return !isCard && !isSupply;
            return true;
        }

        // Группирует одинаковые предметы в сумке (по вкладке) и подписывает количество
        function buildInventoryEntries(category) {
            const counts = {};
            for (const id of inventory) {
                if (!matchesCategory(id, category)) continue;
                counts[id] = (counts[id] || 0) + 1;
            }
            return Object.entries(counts).map(([id, count]) => {
                const baseName = formatItemName(id);
                return {
                    id,
                    count,
                    icon: getItemIcon(id),
                    label: count > 1 ? `${baseName} x${count}` : baseName
                };
            });
        }

        // Перерисовывает окно инвентаря с учетом текущей вкладки или подменю
        function redrawInventory() {
            clearInventoryUi();
            if (!isInventoryOpen) return;
            if (!runtime.objects.InvPanel || !runtime.objects.InvText) {
                console.warn("Инвентарь: не найдены объекты InvPanel или InvText.");
                return;
            }

            const layerName = (runtime.layout.getLayer(HINT_LAYER) || player.layer).name;
            const { x, y, w, h, lineHeight, maxVisible, colors } = INV_UI;

            makeInvRect(layerName, x, y, w, h, colors.border);
            makeInvRect(layerName, x + 1, y + 1, w - 2, h - 2, colors.bg);

            let title = "ИНВЕНТАРЬ";
            let footer = "A/D: вкладка  E: исп.  Esc: закр.";

            if (invMode === "supplies") {
                invEntries = buildInventoryEntries("supplies");
            } else if (invMode === "cards") {
                invEntries = buildInventoryEntries("cards");
            } else if (invMode === "keys") {
                invEntries = buildInventoryEntries("keys");
            } else if (invMode === "notes") {
                invEntries = [...(globalThis.gameFoundNotes || [])].map(docId => ({
                    docId,
                    label: DOCUMENT_DATABASE[docId]?.title || docId
                }));
            } else if (invMode === "select_member") {
                title = "КТО ИЗУЧИТ?";
                footer = "E/Enter: выбр.  Esc: назад";
                invEntries = (globalThis.gameParty || []).map((m, idx) => ({
                    memberIndex: idx,
                    label: `${m.name} (${m.skills.length}/${m.maxSkills})`
                }));
            } else if (invMode === "select_heal_target") {
                const pendingData = globalThis.DB?.ITEMS?.[pendingHealItemId];
                title = pendingData?.revivePct
                    ? "КОГО ВОЗРОДИТЬ?"
                    : (pendingData?.restoreSp ? "КОМУ ВОССТАНОВИТЬ SP?" : "КОГО ЛЕЧИТЬ?");
                footer = "E/Enter: выбр.  Esc: назад";
                invEntries = (globalThis.gameParty || []).map((m, idx) => ({
                    memberIndex: idx,
                    label: pendingData?.restoreSp
                        ? `${m.name} (${m.sp}/${m.maxSp})`
                        : `${m.name} (${m.hp}/${m.maxHp})`
                }));
            } else if (invMode === "replace") {
                title = "ЗАМЕНИТЬ УМЕНИЕ";
                footer = "E/Enter: зам.  Esc: отмена";
                invEntries = (pendingMember?.skills || []).map((sId, idx) => ({
                    slotIndex: idx,
                    label: globalThis.DB?.SKILLS?.[sId]?.name || sId
                }));
            } else if (invMode === "equip_member") {
                const eq = parseEquipItem(pendingEquipId || "");
                title = eq ? `НАДЕТЬ: ${eq.data.name}` : "КОМУ НАДЕТЬ?";
                footer = "E/Enter: над.  Esc: назад";
                invEntries = (globalThis.gameParty || []).map((m, idx) => {
                    const curKey = eq ? m[eq.slot] : null;
                    const curName = eq?.slot === "weapon"
                        ? (globalThis.DB?.WEAPONS?.[curKey]?.name || "-")
                        : (globalThis.DB?.EQUIPMENT?.[curKey]?.name || "-");
                    return { memberIndex: idx, label: `${m.name}: ${curName}` };
                });
            } else if (invMode === "equip") {
                footer = "A/D: сумка  E: откр.  Esc: закр.";
                invEntries = (globalThis.gameParty || []).map((m, idx) => ({
                    memberIndex: idx,
                    label: `${m.name} (Защ +${getMemberDefPct(m)}%)`
                }));
            } else if (invMode === "member_slots") {
                const m = pendingMember;
                title = m ? `${m.name} (Защ +${getMemberDefPct(m)}%)` : "СЛОТЫ";
                footer = "E/Enter: снять  Esc: назад";
                const wName = m?.weapon ? (globalThis.DB?.WEAPONS?.[m.weapon]?.name || m.weapon) : "-";
                const aName = m?.armor ? (globalThis.DB?.EQUIPMENT?.[m.armor]?.name || m.armor) : "-";
                const cName = m?.accessory ? (globalThis.DB?.EQUIPMENT?.[m.accessory]?.name || m.accessory) : "-";
                invEntries = [
                    { slot: "weapon",    prefix: "weapon:", label: `Ор: ${wName}` },
                    { slot: "armor",     prefix: "equip:",  label: `Бр: ${aName}` },
                    { slot: "accessory", prefix: "equip:",  label: `Ак: ${cName}` }
                ];
            }

            const iconTabs = ["supplies", "cards", "keys"];
            const hasIcons = iconTabs.includes(invMode);

            let tabsLeft = x + 2;
            let tabsRight = x + w - 2;

            // Верхняя строка
            if (MAIN_TABS.includes(invMode)) {
                const tabGap = 2;
                const tabW = Math.floor((w - 4 - tabGap * (MAIN_TABS.length - 1)) / MAIN_TABS.length);
                MAIN_TABS.forEach((t, ti) => {
                    const tx = x + 2 + ti * (tabW + tabGap);
                    const ty = y + 3;
                    const tw = tabW;
                    const th = 11;
                    if (ti === 0) tabsLeft = tx;
                    if (ti === MAIN_TABS.length - 1) tabsRight = tx + tw;
                    const active = invMode === t;
                    makeInvRect(layerName, tx, ty, tw, th, active ? colors.select : colors.hint);
                    makeInvRect(layerName, tx + 1, ty + 1, tw - 2, th - 2, colors.bg);
                    makeInvText(layerName, tx + 1, ty + 3, tw - 2, th - 2,
                        MAIN_TAB_LABELS[t], active ? colors.select : colors.text, 4, "center");
                });
                if (!hasIcons) {
                    makeInvRect(layerName, tabsLeft, y + 16, tabsRight - tabsLeft, 1, colors.hint);
                }
            } else {
                makeInvText(layerName, x + 5, y + 4, w - 10, 10, title, colors.title);
            }

            // Список пунктов: иконки-сеткой для Лечения/Карточек/Ключей,
            // одна колонка текстом для Записок и подменю выбора
            if (hasIcons) {
                const { cols, rows, cellH, startY, iconSize } = INV_GRID;
                invSelected = Math.max(0, Math.min(invSelected, Math.max(0, invEntries.length - 1)));
                const totalRows = Math.ceil(invEntries.length / cols) || 1;
                const startRow = Math.min(
                    Math.max(0, Math.floor(invSelected / cols) - (rows - 1)),
                    Math.max(0, totalRows - rows)
                );

                const gridLeft = tabsLeft;               // 6
                const gridRight = tabsRight;             // 154
                const gridTop = startY - 2;              // 24
                const gridTotalW = gridRight - gridLeft; // 148
                const gridSpan = gridTotalW - 1;         // 147
                const gridTotalH = rows * cellH + 1;     // 65

                const colX = Array.from({ length: cols + 1 }, (_, c) =>
                    gridLeft + Math.round((c * gridSpan) / cols)
                );

                makeInvRect(layerName, gridLeft, gridTop, gridTotalW, gridTotalH, colors.hint);
                makeInvRect(layerName, gridLeft + 1, gridTop + 1, gridTotalW - 2, gridTotalH - 2, colors.bg);

                for (let c = 1; c < cols; c++) {
                    makeInvRect(layerName, colX[c], gridTop + 1, 1, gridTotalH - 2, colors.hint);
                }
                const innerW = Math.max(0, gridTotalW - 2);
                for (let r = 1; r < rows; r++) {
                    makeInvRect(layerName, gridLeft + 1, gridTop + r * cellH, innerW, 1, colors.hint);
                }

                for (let k = 0; k < invEntries.length; k++) {
                    const row = Math.floor(k / cols) - startRow;
                    if (row < 0 || row >= rows) continue;
                    const col = k % cols;
                    const cellInnerX = colX[col] + 1;
                    const cellInnerW = colX[col + 1] - cellInnerX;
                    const cellInnerY = gridTop + row * cellH + 1;
                    const cellInnerH = cellH - 1;
                    const ix = cellInnerX + Math.floor((cellInnerW - iconSize) / 2);
                    const iy = cellInnerY + Math.floor((cellInnerH - iconSize) / 2);
                    makeInvIcon(layerName, ix, iy, invEntries[k].icon, k === invSelected);
                }

                // Подсказка управления под сеткой для вкладок Леч., Карт. и Ключи
                let gridHint = "A/D: вкладка  Esc: закрыть";
                if (invMode === "keys") {
                    if (keyActionMenu) {
                        gridHint = "W/S: выбор  E/Enter: ок  Esc: назад";
                    } else if (invEntries.length > 0) {
                        gridHint = combineQueue.length > 0
                            ? "E/Enter: исп./объед.  Esc: сброс"
                            : "E/Enter: исп./объед.  Esc: закр.";
                    }
                } else if (invMode === "supplies" && invEntries.length > 0) {
                    gridHint = "W/S: выбор  E/Enter: исп.  Esc: закр.";
                } else if (invMode === "cards" && invEntries.length > 0) {
                    gridHint = "W/S: выбор  E/Enter: изуч.  Esc: закр.";
                }

                makeInvText(
                    layerName, x + 5, y + h - 10, w - 10, 8,
                    gridHint, colors.hint, INV_UI.hintFontPt, "center"
                );
            } else if (invEntries.length === 0) {
                makeInvText(layerName, x + 5, y + 18, w - 10, 12, "Пусто", colors.hint);
            } else if (invMode === "notes") {
                invSelected = Math.max(0, Math.min(invSelected, invEntries.length - 1));
                const maxScroll = Math.max(0, invEntries.length - maxVisible);
                if (invSelected < notesScroll) notesScroll = invSelected;
                if (invSelected >= notesScroll + maxVisible) notesScroll = invSelected - maxVisible + 1;
                notesScroll = Math.max(0, Math.min(notesScroll, maxScroll));

                for (let k = 0; k < maxVisible && notesScroll + k < invEntries.length; k++) {
                    const idx = notesScroll + k;
                    const rowY = y + 19 + k * lineHeight;
                    const active = idx === invSelected;
                    if (active) makeInvText(layerName, x + 5, rowY, 6, 10, ">", colors.select);
                    makeInvText(
                        layerName, x + 12, rowY, w - 17, 10,
                        invEntries[idx].label,
                        active ? colors.select : colors.text
                    );
                }

                // Счётчик текущей записки и подсказка управления внизу окна
                const noteFooter = `${invSelected + 1}/${invEntries.length}  W/S: выбор  E/Enter: чит.`;
                makeInvText(layerName, x + 5, y + h - 9, w - 10, 8, noteFooter, colors.hint, INV_UI.hintFontPt, "center");
            } else {
                invSelected = Math.max(0, Math.min(invSelected, invEntries.length - 1));
                const start = Math.min(
                    Math.max(0, invSelected - (maxVisible - 1)),
                    Math.max(0, invEntries.length - maxVisible)
                );
                for (let k = 0; k < maxVisible && start + k < invEntries.length; k++) {
                    const idx = start + k;
                    const rowY = y + 19 + k * lineHeight;
                    const active = idx === invSelected;
                    if (active) makeInvText(layerName, x + 5, rowY, 6, 10, ">", colors.select);
                    makeInvText(layerName, x + 12, rowY, w - 17, 10, invEntries[idx].label, active ? colors.select : colors.text);
                }
            }

            // Нижние два окна
            if (hasIcons) {
                const sel = invEntries[invSelected] || null;
                const selTitle = sel ? sel.label : "";
                const selTitlePt = sel ? fitFontSizeNoTruncate(selTitle, INV_HUD.leftW - 8, INV_HUD.fontPt + 1) : INV_HUD.fontPt + 1;

                makeInvRect(layerName, INV_HUD.leftX, INV_HUD.y, INV_HUD.leftW, INV_HUD.h, colors.border);
                makeInvRect(layerName, INV_HUD.leftX + 1, INV_HUD.y + 1, INV_HUD.leftW - 2, INV_HUD.h - 2, colors.bg);
                makeInvRect(layerName, INV_HUD.rightX, INV_HUD.y, INV_HUD.rightW, INV_HUD.h, colors.border);
                makeInvRect(layerName, INV_HUD.rightX + 1, INV_HUD.y + 1, INV_HUD.rightW - 2, INV_HUD.h - 2, colors.bg);

                makeInvText(layerName, INV_HUD.leftX + 4, INV_HUD.y + 6, INV_HUD.leftW - 8, 10,
                    selTitle, colors.title, selTitlePt);

                if (invMode === "keys") {
                    const useActive = keyActionMenu && keyActionIndex === 0;
                    const combineActive = keyActionMenu && keyActionIndex === 1;
                    makeInvText(
                        layerName, INV_HUD.leftX + 4, INV_HUD.y + 16, INV_HUD.leftW - 8, 9,
                        useActive ? "> Использовать" : "- Использовать",
                        useActive ? colors.select : colors.text,
                        INV_HUD.fontPt - 1
                    );
                    makeInvText(
                        layerName, INV_HUD.leftX + 4, INV_HUD.y + 25, INV_HUD.leftW - 8, 9,
                        combineActive ? "> Объединить" : "- Объединить",
                        combineActive ? colors.select : colors.text,
                        INV_HUD.fontPt - 1
                    );

                    const queueLabel = combineQueue.length > 0
                        ? combineQueue.map(id => formatItemName(id)).join(", ")
                        : "";
                    makeInvText(layerName, INV_HUD.rightX + 4, INV_HUD.y + 4, INV_HUD.rightW - 8, INV_HUD.h - 8, queueLabel, colors.text, INV_HUD.fontPt);
                } else {
                    {
                        const hintPt = fitFontSizeNoTruncate("- Использовать на...", INV_HUD.leftW - 8, INV_HUD.fontPt - 1);
                        makeInvText(layerName, INV_HUD.leftX + 4, INV_HUD.y + 16, INV_HUD.leftW - 8, 9,
                            "- Использовать на...", colors.text, hintPt);
                    }

                    const party = globalThis.gameParty || [];
                    party.forEach((m, i) => {
                        makeInvText(layerName, INV_HUD.rightX + 4, INV_HUD.y + 4 + i * 9, INV_HUD.rightW - 8, 9, `- ${m.name}`, colors.text, INV_HUD.fontPt);
                    });
                }
            } else if (invMode === "notes") {
            } else if (MAIN_TABS.includes(invMode)) {
                makeInvRect(layerName, INV_HUD.leftX, INV_HUD.y, INV_HUD.leftW, INV_HUD.h, colors.border);
                makeInvRect(layerName, INV_HUD.leftX + 1, INV_HUD.y + 1, INV_HUD.leftW - 2, INV_HUD.h - 2, colors.bg);
                makeInvRect(layerName, INV_HUD.rightX, INV_HUD.y, INV_HUD.rightW, INV_HUD.h, colors.border);
                makeInvRect(layerName, INV_HUD.rightX + 1, INV_HUD.y + 1, INV_HUD.rightW - 2, INV_HUD.h - 2, colors.bg);

                makeInvText(layerName, INV_HUD.leftX + 4, INV_HUD.y + 4,  INV_HUD.leftW - 8, 9, "A/D: вкладка",       colors.hint, INV_HUD.fontPt);
                makeInvText(layerName, INV_HUD.leftX + 4, INV_HUD.y + 13, INV_HUD.leftW - 8, 9, "E: исп. Esc: закр.", colors.hint, INV_HUD.fontPt);

                const party = globalThis.gameParty || [];
                party.forEach((m, i) => {
                    makeInvText(layerName, INV_HUD.rightX + 4, INV_HUD.y + 4 + i * 9, INV_HUD.rightW - 8, 9,
                        `${m.name} ${m.hp}/${m.maxHp} ${m.sp}/${m.maxSp}`, colors.text, INV_HUD.fontPt);
                });
            }
        }

        // Открывает окно инвентаря на вкладке Леч.
        function openInventory() {
            if (isInventoryOpen || isDialogOpen || isDocumentOpen) return;
            for (let i = 0; i < inventory.length; i++) {
                inventory[i] = normalizeItemId(inventory[i]);
            }
            isInventoryOpen = true;
            invMode = "supplies";
            invSelected = 0;
            notesScroll = 0;
            pendingCardId = null;
            pendingSkillId = null;
            pendingMember = null;
            pendingEquipId = null;
            keys.clear();
            inputCooldown = 0.2;
            if (hint) hint.isVisible = false;
            if (hintBg) hintBg.isVisible = false;
            redrawInventory();
        }

        // Закрывает окно инвентаря
        function closeInventory() {
            if (!isInventoryOpen) return;
            isInventoryOpen = false;
            invMode = "supplies";
            notesScroll = 0;
            combineQueue = [];
            keys.clear();
            inputCooldown = 0.2;
            clearInventoryUi();
        }

        // Пытается изучить карточку умения выбранным героем или открывает замену слота
        function tryLearnSkillForMember(member) {
            const skillName = globalThis.DB?.SKILLS?.[pendingSkillId]?.name || pendingSkillId;

            if (member.skills.includes(pendingSkillId)) {
                closeInventory();
                speaker = "КАРТОЧКА";
                openDialog(`${member.name}: умение «${skillName}» уже изучено.`);
                return;
            }

            if (member.skills.length < member.maxSkills) {
                member.skills.push(pendingSkillId);
                const cardIdx = inventory.indexOf(pendingCardId);
                if (cardIdx !== -1) inventory.splice(cardIdx, 1);
                closeInventory();
                speaker = "КАРТОЧКА";
                openDialog(`${member.name} изучает умение:\n${skillName}`);
                return;
            }

            pendingMember = member;
            invMode = "replace";
            invSelected = 0;
            redrawInventory();
        }

        // Обрабатывает нажатие E или Enter на выбранной строке в любом режиме инвентаря
        function useSelectedInventoryItem() {
            if (invEntries.length === 0) return;

            if (invMode === "notes") {
                const entry = invEntries[invSelected];
                const docData = DOCUMENT_DATABASE[entry.docId];
                closeInventory();
                fadeTo(1, DOC_UI.fadeDuration, () => {
                    if (!docData) openDocument("ОШИБКА", "Запись повреждена.");
                    else if (typeof docData === "string") openDocument("", docData);
                    else openDocument(docData.title || docData.name || "", docData.text || "");
                    fadeTo(0, DOC_UI.fadeDuration);
                });
                return;
            }

            // Переход в нижнее меню и выполнение Использовать или Объединить во вкладке Ключей
            if (invMode === "keys") {
                const entry = invEntries[invSelected];
                if (parseEquipItem(entry.id)) {
                    pendingEquipId = entry.id;
                    invMode = "equip_member";
                    invSelected = 0;
                    redrawInventory();
                    return;
                }

                if (!keyActionMenu) {
                    keyActionMenu = true;
                    keyActionIndex = 0;
                    redrawInventory();
                    return;
                }

                // Пункт Использовать
                if (keyActionIndex === 0) {
                    keyActionMenu = false;
                    keyActionIndex = 0;
                    const target = findInteractionTarget();
                    if (target && target.kind === "object" && target.obj.instVars?.requiredItem !== undefined) {
                        const required = target.obj.instVars.requiredItem;
                        const matchesKey = String(required).trim().toLowerCase() === String(entry.id).trim().toLowerCase();
                        closeInventory();
                        speaker = "ДЕЙСТВИЕ";
                        if (matchesKey) {
                            openDialog(`Доступ разрешен.\nИспользован: ${required}`);
                            removeObject(target.obj, interactables);
                        } else {
                            openDialog(`${entry.label}: не подходит сюда.`);
                        }
                        return;
                    }
                    closeInventory();
                    speaker = "ПРЕДМЕТ";
                    openDialog(`${entry.label}: нельзя использовать здесь.`);
                    return;
                }

                // Пункт Объединить
                const qIdx = combineQueue.indexOf(entry.id);
                if (qIdx !== -1) combineQueue.splice(qIdx, 1);
                else combineQueue.push(entry.id);
                keyActionMenu = false;
                keyActionIndex = 0;
                redrawInventory();
                return;
            }

            // Выбор персонажа на вкладке экипировки
            if (invMode === "equip") {
                pendingMember = globalThis.gameParty[invEntries[invSelected].memberIndex];
                if (pendingMember) {
                    invMode = "member_slots";
                    invSelected = 0;
                    redrawInventory();
                }
                return;
            }

            // Снятие снаряжения со слота персонажа обратно в сумку
            if (invMode === "member_slots") {
                const slotInfo = invEntries[invSelected];
                if (pendingMember && slotInfo && pendingMember[slotInfo.slot]) {
                    inventory.push(slotInfo.prefix + pendingMember[slotInfo.slot]);
                    pendingMember[slotInfo.slot] = null;
                    redrawInventory();
                }
                return;
            }

            // Надевание выбранного предмета на персонажа (старый предмет возвращается в сумку)
            if (invMode === "equip_member") {
                const member = globalThis.gameParty[invEntries[invSelected].memberIndex];
                const eq = parseEquipItem(pendingEquipId || "");
                if (member && eq) {
                    const idx = inventory.indexOf(pendingEquipId);
                    if (idx !== -1) inventory.splice(idx, 1);
                    if (member[eq.slot]) {
                        inventory.push(eq.prefix + member[eq.slot]);
                    }
                    member[eq.slot] = eq.key;
                }
                pendingEquipId = null;
                invMode = "supplies";
                invSelected = 0;
                redrawInventory();
                return;
            }

            // Выбор персонажа для изучения карточки умения
            if (invMode === "select_member") {
                const member = globalThis.gameParty[invEntries[invSelected].memberIndex];
                if (member) tryLearnSkillForMember(member);
                return;
            }

            // Замена одного из текущих умений, если все слоты заняты
            if (invMode === "replace") {
                const slotIdx = invEntries[invSelected].slotIndex;
                const oldId = pendingMember.skills[slotIdx];
                const oldName = globalThis.DB?.SKILLS?.[oldId]?.name || oldId;
                const newName = globalThis.DB?.SKILLS?.[pendingSkillId]?.name || pendingSkillId;

                pendingMember.skills[slotIdx] = pendingSkillId;
                const cardIdx = inventory.indexOf(pendingCardId);
                if (cardIdx !== -1) inventory.splice(cardIdx, 1);

                closeInventory();
                speaker = "КАРТОЧКА";
                openDialog(`${pendingMember.name}: «${oldName}» заменено на «${newName}».`);
                return;
            }

            // Обычный список предметов в сумке
            const entry = invEntries[invSelected];

            // Оружие, броня или аксессуар
            if (parseEquipItem(entry.id)) {
                pendingEquipId = entry.id;
                invMode = "equip_member";
                invSelected = 0;
                redrawInventory();
                return;
            }

            // Карточка умения
            if (entry.id.startsWith("card:")) {
                const skillId = entry.id.slice(5);
                if (!globalThis.DB?.SKILLS?.[skillId]) {
                    closeInventory();
                    speaker = "ОШИБКА";
                    openDialog("Повреждённая карточка умения.");
                    return;
                }
                pendingCardId = entry.id;
                pendingSkillId = skillId;

                const party = globalThis.gameParty || [];
                if (party.length <= 1) {
                    tryLearnSkillForMember(party[0]);
                } else {
                    invMode = "select_member";
                    invSelected = 0;
                    redrawInventory();
                }
                return;
            }

            // Применяет расходник к выбранному члену партии вне боя
            const applyMapSupply = (itemId, target) => {
                const itemData = globalThis.DB?.ITEMS?.[itemId];
                if (!target || !itemData) return;

                if (itemData.heal) {
                    if (target.hp <= 0) {
                        closeInventory();
                        speaker = "ИНВЕНТАРЬ";
                        openDialog(`${target.name}: персонаж пал. Нужен Белый елей.`);
                        return;
                    }
                    if (target.hp >= target.maxHp) {
                        closeInventory();
                        speaker = "ИНВЕНТАРЬ";
                        openDialog(`${target.name}: здоровье уже полное.`);
                        return;
                    }
                    const idx = inventory.indexOf(itemId);
                    if (idx !== -1) inventory.splice(idx, 1);
                    target.hp = Math.min(target.maxHp, target.hp + itemData.heal);
                    target.statuses = [];
                } else if (itemData.restoreSp) {
                    if (target.sp >= target.maxSp) {
                        closeInventory();
                        speaker = "ИНВЕНТАРЬ";
                        openDialog(`${target.name}: SP уже полные.`);
                        return;
                    }
                    const idx = inventory.indexOf(itemId);
                    if (idx !== -1) inventory.splice(idx, 1);
                    target.sp = Math.min(target.maxSp, target.sp + itemData.restoreSp);
                } else if (itemData.revivePct) {
                    if (target.hp > 0) {
                        closeInventory();
                        speaker = "ИНВЕНТАРЬ";
                        openDialog(`${target.name}: персонаж уже в строю.`);
                        return;
                    }
                    const idx = inventory.indexOf(itemId);
                    if (idx !== -1) inventory.splice(idx, 1);
                    target.hp = Math.max(1, Math.round(target.maxHp * itemData.revivePct));
                    target.statuses = [];
                }

                pendingHealItemId = null;
                invMode = "supplies";
                redrawInventory();
            };

            // Режим выбора цели для расходника
            if (invMode === "select_heal_target") {
                const target = globalThis.gameParty[invEntries[invSelected].memberIndex];
                if (!target || !pendingHealItemId) {
                    pendingHealItemId = null;
                    invMode = "supplies";
                    redrawInventory();
                    return;
                }
                applyMapSupply(pendingHealItemId, target);
                return;
            }

            // Расходные предметы из базы данных
            const itemData = globalThis.DB?.ITEMS?.[entry.id];
            if (itemData) {
                if (itemData.cureStatus) {
                    closeInventory();
                    speaker = "ИНВЕНТАРЬ";
                    openDialog(`${entry.id}: используется только в бою.`);
                    return;
                }
                if (itemData.heal || itemData.restoreSp || itemData.revivePct) {
                    const party = globalThis.gameParty || [];
                    if (party.length > 1) {
                        pendingHealItemId = entry.id;
                        invMode = "select_heal_target";
                        invSelected = 0;
                        redrawInventory();
                        return;
                    }
                    applyMapSupply(entry.id, party[0]);
                    return;
                }
            }

            // Ключи и прочие квестовые предметы
            closeInventory();
            speaker = "ПРЕДМЕТ";
            openDialog(`${entry.id}: нельзя использовать здесь.`);
        }

        // Выполняет действие выбранного варианта ответа в диалоге
        function pickChoice(index) {
            const action = dialogChoices?.[index]?.action;
            closeDialog();
            if (action) action();
        }

        // ==========================================
        // Взаимодействие с объектами и запуск боя
        // ==========================================

        // Ищет ближайший интерактивный объект перед игроком или рядом с ним, затем предмет
        function findInteractionTarget() {
            const checkX = player.x + facingX * TILE;
            const checkY = player.y + facingY * TILE;

            let best = null;
            let bestDist = Infinity;
            for (const obj of interactables) {
                const dFront = Math.hypot(checkX - obj.x, checkY - obj.y);
                const dNear = Math.hypot(player.x - obj.x, player.y - obj.y);
                const d = Math.min(dFront, dNear);
                if (d <= TILE * 1.5 && d < bestDist) { best = obj; bestDist = d; }
            }
            if (best) return { kind: "object", obj: best };

            bestDist = Infinity;
            for (const item of items) {
                const d = Math.hypot(player.x - item.x, player.y - item.y);
                if (d <= TILE * 1.2 && d < bestDist) { best = item; bestDist = d; }
            }
            return best ? { kind: "item", obj: best } : null;
        }

        // Собирает список врагов для боя из переменных объекта Enemy (EnemyType и CountOfEnemies)
        function collectEnemyGroup(leadEnemy) {
            const rawTypes = String(leadEnemy.instVars?.EnemyType || "default")
                .split(",")
                .map(t => t.trim())
                .filter(Boolean);

            // Если в EnemyType перечислены разные враги через запятую, берем этот список
            if (rawTypes.length > 1) {
                return { enemyTypes: rawTypes.slice(0, 4), groupKeys: [entityKey(leadEnemy)] };
            }

            const baseType = rawTypes[0] || "default";
            const count = Math.max(1, Math.min(4, Math.floor(Number(leadEnemy.instVars?.CountOfEnemies) || 1)));
            const enemyTypes = Array.from({ length: count }, () => baseType);

            return {
                enemyTypes,
                groupKeys: [entityKey(leadEnemy)]
            };
        }

        // Сохраняет позицию игрока, собирает battleContext и переходит в макет боя
        // Параметры opts:
        // enemyTypes: массив ключей DB.ENEMIES (по умолчанию из EnemyType)
        // firstTurn: "player" или "enemy" (засада)
        // stunEnemies: если true, враги оглушены на старте боя
        // keepSource: если true, объект на карте не удаляется после победы (шкафчик)
        // winFlag: строка, которая запишется в state.flags после победы
        // intro: свое первое сообщение в бою
        function startBattle(source, opts = {}) {
            state.returnPos = { x: player.x, y: player.y };
            state.returnFacing = { x: facingX, y: facingY };
            const types = opts.enemyTypes || String(source.instVars?.EnemyType || "default").split(",").map(t => t.trim()).filter(Boolean);
            const enemyKeys = opts.enemyKeys || (opts.keepSource ? [] : [entityKey(source)]);
            globalThis.battleContext = {
                enemyKey: enemyKeys[0] || null,
                enemyKeys,
                enemyTypes: types,
                enemyType: types[0],
                sourcePos: source ? { x: source.x, y: source.y } : null,
                returnLayout: layoutName,
                background: layoutName,
                firstTurn: opts.firstTurn || "player",
                stunEnemies: !!opts.stunEnemies,
                winFlag: opts.winFlag || null,
                intro: opts.intro || null
            };
            const isBossFight = types.some(t => globalThis.DB?.ENEMIES?.[t]?.isBoss);
            keys.clear();
            if (tm) tm.isEnabled = false;
            if (isBossFight) {
                fadeTo(1, 1, () => {
                    leaving = true;
                    runtime.goToLayout(BATTLE_LAYOUT);
                });
            } else {
                leaving = true;
                runtime.goToLayout(BATTLE_LAYOUT);
            }
        }

        // Законсервированный выбор случайного состава боя для призрака из DB.ENCOUNTERS
        function pickEncounter(ghost) {
            const pool = ghost.instVars?.Pool || `ghost_${layoutName}`;
            const list = globalThis.DB?.ENCOUNTERS?.[pool];
            if (!list || !list.length) {
                console.warn(`Нет пула боёв "${pool}" в DB.ENCOUNTERS - берётся default.`);
                return ["default"];
            }
            return list[Math.floor(Math.random() * list.length)];
        }

        // Помечает объект убранным в состоянии уровня, уничтожает спрайт и удаляет его из списка
        function removeObject(obj, list) {
            markRemoved(obj);
            obj.destroy();
            const i = list.indexOf(obj);
            if (i !== -1) list.splice(i, 1);
        }

        // Обрабатывает взаимодействие по клавише E со всеми типами объектов и предметов
        function interact({ kind, obj }) {
            if (kind === "item") {
                // При подборе приводим имя предмета к единому формату
                const rawType = obj.instVars?.ItemType ?? obj.instVars?.itemType ?? "";
                const itemId = normalizeItemId(rawType);
                if (!itemId) {
                    console.warn("У объекта Item не заполнена переменная ItemType.");
                } else {
                    inventory.push(itemId);
                }
                removeObject(obj, items);
                return;
            }

            if (obj.objectType.name === "Enemy") {
                const pack = collectEnemyGroup(obj);
                const promptText = pack.enemyTypes.length > 1
                    ? `Начать бой (${pack.enemyTypes.length} врага)?`
                    : "Начать бой?";
                speaker = "ДЕЙСТВИЕ";
                openDialog(promptText, [
                    {
                        label: "Да",
                        action: () => startBattle(obj, {
                            enemyTypes: pack.enemyTypes,
                            enemyKeys: pack.groupKeys
                        })
                    },
                    { label: "Нет", action: () => {} }
                ]);
                return;
            }

            const typeName = obj.objectType.name;
            if (typeName === "Elevator") return useElevator(obj);
            if (typeName === "Locker") return useLocker(obj);
            if (typeName === "Ghost") {
                if (GHOST_RANDOM_BATTLES) {
                    // Законсервированный старт случайного боя при атаке призрака первым
                    return startBattle(obj, { enemyTypes: pickEncounter(obj), firstTurn: "player" });
                }
                const rawGhostDialog = DIALOG_DATABASE[obj.instVars?.dialogId || "ghost_default"];
                const ghostData = typeof rawGhostDialog === "function" ? rawGhostDialog() : rawGhostDialog;
                if (!ghostData) {
                    speaker = "ПРИЗРАК";
                    openDialog("...");
                } else if (typeof ghostData === "string") {
                    speaker = "ПРИЗРАК";
                    openDialog(ghostData);
                } else {
                    speaker = ghostData.name || "";
                    openDialog(ghostData.text);
                }
                return;
            }

            // Объект с замком
            if (obj.instVars && obj.instVars.requiredItem !== undefined) {
                const required = obj.instVars.requiredItem;
                speaker = "ДЕЙСТВИЕ";
                if (inventory.includes(required) || combineQueue.includes(required)) {
                    openDialog(`Доступ разрешен.\nИспользован: ${required}`);
                    removeObject(obj, interactables);
                } else {
                    openDialog(`Заперто.\nНеобходим предмет: ${required}`);
                }
                return;
            }

            // Документы: сохраняем в инвентарь, убираем с уровня под затемнением и открываем текст
            if (typeName === "Document") {
                const docId = obj.instVars?.docId || "default";
                globalThis.gameFoundNotes.add(docId);
                const rawDoc = DOCUMENT_DATABASE[docId];
                const docData = typeof rawDoc === "function" ? rawDoc() : rawDoc;
                const isFull = Boolean(obj.instVars?.fullscreen);

                fadeTo(1, DOC_UI.fadeDuration, () => {
                    // Убираем документ со сцены и сохраняем это в состоянии уровня
                    if (!obj.isDestroyed) removeObject(obj, interactables);

                    if (isFull) {
                        if (!docData) openDocument("ОШИБКА", "Запись повреждена.");
                        else if (typeof docData === "string") openDocument("", docData);
                        else openDocument(docData.title || docData.name || "", docData.text || "");
                    } else {
                        if (!docData) { speaker = "ОШИБКА"; openDialog("Запись повреждена."); }
                        else if (typeof docData === "string") { speaker = ""; openDialog(docData); }
                        else { speaker = docData.title || docData.name || ""; openDialog(docData.text || ""); }
                    }
                    fadeTo(0, DOC_UI.fadeDuration);
                });
                return;
            }

            // Осматриваемые объекты с затемнением
            const NOTE_TYPES = ["Inspectable"];
            const rawData = DIALOG_DATABASE[obj.instVars?.dialogId || "default"];
            const data = typeof rawData === "function" ? rawData() : rawData;

            if (NOTE_TYPES.includes(typeName)) {
                fadeTo(1, 1, () => {
                    if (!data) { speaker = "ОШИБКА"; openDialog("Запись повреждена."); }
                    else if (typeof data === "string") { speaker = "НЕИЗВЕСТНО"; openDialog(data); }
                    else { speaker = data.name || ""; openDialog(data.text, data.choices); }
                    fadeTo(0, 1);
                });
                return;
            }

            // обычные диалоги без затемнения
            if (!data) { speaker = "ОШИБКА"; openDialog("Запись повреждена."); return; }
            if (typeof data === "string") { speaker = "НЕИЗВЕСТНО"; openDialog(data); return; }
            speaker = data.name || "";
            openDialog(data.text, data.choices);
        }

        // подсказка "E" над ближайшим объектом взаимодействия
        function updateHint() {
            if (!hint) return;

            const target = (!isDialogOpen && !isInventoryOpen && !isDocumentOpen) ? findInteractionTarget() : null;
            if (!target) {
                hint.isVisible = false;
                if (hintBg) hintBg.isVisible = false;
                lastHintObj = null;
                return;
            }
            const obj = target.obj;
            if (DEBUG && obj !== lastHintObj) log("Подсказка:", obj.objectType.name, "слой", obj.layer.name);
            lastHintObj = obj;

            const bb = obj.getBoundingBox();
            const cx = (bb.left + bb.right) / 2;
            const toHintLayer = wy => hint.layer.cssPxToLayer(...obj.layer.layerToCssPx(cx, wy));
            const [hx, hyTop] = toHintLayer(bb.top);

            hint.setPosition(hx, hyTop);
            let hb = hint.getBoundingBox();
            hint.x += hx - (hb.left + hb.right) / 2;
            hint.y += (hyTop - 1) - hb.bottom;

            // Если вдрууг подсказка уходит за верхний край экрана, переносит ее под объект
            hb = hint.getBoundingBox();
            if (hb.top < hint.layer.getViewport().top) {
                const [, hyBottom] = toHintLayer(bb.bottom);
                hint.y += (hyBottom + 1) - hb.top;
            }
            hint.isVisible = true;

            if (hintBg) {
                const pad = 0;
                hb = hint.getBoundingBox();
                const ccx = (hb.left + hb.right) / 2;
                const ccy = (hb.top + hb.bottom) / 2;
                hintBg.width = (hb.right - hb.left) + pad * 2;
                hintBg.height = (hb.bottom - hb.top) + pad * 2;
                hintBg.setPosition(ccx, ccy);
                const bgbb = hintBg.getBoundingBox();
                hintBg.x += ccx - (bgbb.left + bgbb.right) / 2;
                hintBg.y += ccy - (bgbb.top + bgbb.bottom) / 2;
                hintBg.isVisible = true;
            }
        }

        // ==========================================
        // Лифты
        // ==========================================

        // Условие активации лифта (ключ, босс или головоломка); null означает, что ограничений нет
        function elevatorRequirement(elevator) {
            return null;
        }

        // Определяет, на какой макет ведет лифт
        function elevatorTarget(elevator) {
            const explicit = elevator.instVars?.TargetLayout;
            if (explicit) return explicit;
            const i = LEVEL_ORDER.indexOf(layoutName);
            return i >= 0 ? (LEVEL_ORDER[i + 1] || null) : null;
        }

        // Взаимодействие с лифтом: активация или спуск на следующий уровень
        function useElevator(elevator) {
            const flag = `elevator:${entityKey(elevator)}`;
            const target = elevatorTarget(elevator);
            speaker = "ЛИФТ";
            if (!target) { openDialog("Лифт никуда не ведёт."); return; }

            const isActive = Boolean(elevator.instVars?.Active) || state.flags.has(flag);
            if (!isActive) {
                const blocked = elevatorRequirement(elevator);
                if (blocked) { openDialog(blocked); return; }
                openDialog("Лифт не работает. Активировать?", [
                    { label: "Да", action: () => { state.flags.add(flag); speaker = "ЛИФТ"; openDialog("Лифт запущен."); } },
                    { label: "Нет", action: () => {} }
                ]);
                return;
            }
            openDialog("Спуститься?", [
                { label: "Да", action: () => { leaving = true; keys.clear(); runtime.goToLayout(target); } },
                { label: "Нет", action: () => {} }
            ]);
        }

        // ==========================================
        // Шкафчики и Relayer
        // ==========================================
        const lockerKey = locker => entityKey(locker);
        const relayerHidden = locker => Boolean(locker.instVars?.Contains) && !state.flags.has(`locker:${lockerKey(locker)}`);

        // Открытие шкафчика по E: если внутри Relayer, бой начинается с его оглушения
        function useLocker(locker) {
            if (!RELAYER_ENABLED || !relayerHidden(locker)) {
                speaker = "ДЕЙСТВИЕ";
                openDialog("Пусто.");
                return;
            }
            startBattle(locker, {
                enemyTypes: [locker.instVars.Contains],
                firstTurn: "player",
                stunEnemies: true,
                keepSource: true,
                winFlag: `locker:${lockerKey(locker)}`,
                intro: "Шкафчик открыт!"
            });
        }

        // Отслеживает таймер засады, когда игрок стоит рядом со шкафчиком с Relayer
        const lockerTimers = new Map();
        function updateLockers(dt) {
            if (!RELAYER_ENABLED) return;
            if (ambushGrace > 0) return;
            if (ambushGrace > 0) return;
            for (const locker of lockers) {
                if (!relayerHidden(locker)) continue;
                const near = Math.hypot(player.x - locker.x, player.y - locker.y) <= RELAYER_AMBUSH_RADIUS;
                if (!near) { lockerTimers.set(locker, 0); continue; }
                const t = (lockerTimers.get(locker) || 0) + dt;
                lockerTimers.set(locker, t);
                if (t >= RELAYER_AMBUSH_DELAY) {
                    startBattle(locker, {
                        enemyTypes: [locker.instVars.Contains],
                        firstTurn: "enemy",
                        keepSource: true,
                        winFlag: `locker:${lockerKey(locker)}`,
                        intro: "Из шкафчика выпрыгивает враг!"
                    });
                    return;
                }
            }
        }

        // ==========================================
        // Призраки
        // ==========================================
        const GHOST_DIRS = [
            { dir: "up", fx: 0, fy: -1 }, { dir: "down", fx: 0, fy: 1 },
            { dir: "left", fx: -1, fy: 0 }, { dir: "right", fx: 1, fy: 0 }
        ];
        const ghostState = new Map();

        // Проверяет, свободна ли соседняя клетка для шага призрака (границы уровня и объекты Solid)
        function isGhostTileBlocked(ghost, nx, ny) {
            if (nx < 0 || ny < 0 || nx > runtime.layout.width || ny > runtime.layout.height) {
                return true;
            }
            const oldX = ghost.x;
            const oldY = ghost.y;
            ghost.setPosition(nx, ny);

            let blocked = false;
            for (const type of Object.values(runtime.objects)) {
                if (!type || typeof type.getAllInstances !== "function") continue;
                for (const inst of type.getAllInstances()) {
                    if (inst === ghost || inst === player) continue;
                    if (inst.behaviors?.Solid?.isEnabled && ghost.testOverlap(inst)) {
                        blocked = true;
                        break;
                    }
                }
                if (blocked) break;
            }

            ghost.setPosition(oldX, oldY);
            return blocked;
        }

        // Обновляет поклеточное блуждание призраков (и засады, если включен GHOST_RANDOM_BATTLES)
        function updateGhosts(dt) {
            const GHOST_SPEED = 24;

            for (const ghost of ghosts) {
                if (!ghost || ghost.isDestroyed) continue;
                // Отключаем встроенный TileMovement, так как призрак двигается своим кодом
                if (ghost.behaviors?.TileMovement?.isEnabled) {
                    ghost.behaviors.TileMovement.isEnabled = false;
                }

                let ai = ghostState.get(ghost);
                if (!ai) {
                    ai = {
                        targetX: ghost.x,
                        targetY: ghost.y,
                        moving: false,
                        stepsLeft: 0,
                        waitTimer: 0,
                        attack: 0,
                        dirIndex: Math.floor(Math.random() * GHOST_DIRS.length)
                    };
                    ghostState.set(ghost, ai);
                }

                const dx = player.x - ghost.x;
                const dy = player.y - ghost.y;
                const dist = Math.hypot(dx, dy);

                // Законсервированная проверка засады призрака при сближении с игроком
                if (GHOST_RANDOM_BATTLES) {
                    if (dist <= TILE * 1.2) {
                        if (ambushGrace > 0) {
                            ai.attack = 0;
                            continue;
                        }
                        ai.attack += dt;
                        if (ai.attack >= GHOST_ATTACK_DELAY) {
                            startBattle(ghost, { enemyTypes: pickEncounter(ghost), firstTurn: "enemy" });
                            return;
                        }
                        continue;
                    }
                    ai.attack = 0;
                }

                // Плавное движение к следующей клетке
                if (ai.moving) {
                    const remX = ai.targetX - ghost.x;
                    const remY = ai.targetY - ghost.y;
                    const remDist = Math.hypot(remX, remY);
                    const step = GHOST_SPEED * dt;

                    if (remDist <= step) {
                        ghost.setPosition(ai.targetX, ai.targetY);
                        ai.moving = false;
                        ai.stepsLeft -= 1;
                    } else {
                        ghost.setPosition(
                            ghost.x + (remX / remDist) * step,
                            ghost.y + (remY / remDist) * step
                        );
                    }
                    continue;
                }

                if (ai.waitTimer > 0) {
                    ai.waitTimer -= dt;
                    continue;
                }

                // Ищет все свободные соседние клетки
                const validDirs = GHOST_DIRS
                    .map((d, idx) => ({ d, idx }))
                    .filter(({ d }) => !isGhostTileBlocked(ghost, ghost.x + d.fx * TILE, ghost.y + d.fy * TILE));

                if (validDirs.length === 0) {
                    ai.waitTimer = 0.25;
                    continue;
                }

                const currentValid = validDirs.some(v => v.idx === ai.dirIndex);
                const shouldChase = GHOST_RANDOM_BATTLES && GHOST_CHASE && dist <= TILE * GHOST_SIGHT_TILES && Math.random() < 0.75;

                if (shouldChase) {
                    validDirs.sort((a, b) => {
                        const distA = Math.hypot(player.x - (ghost.x + a.d.fx * TILE), player.y - (ghost.y + a.d.fy * TILE));
                        const distB = Math.hypot(player.x - (ghost.x + b.d.fx * TILE), player.y - (ghost.y + b.d.fy * TILE));
                        return distA - distB;
                    });
                    ai.dirIndex = validDirs[0].idx;
                    ai.stepsLeft = 1;
                } else if (!currentValid || ai.stepsLeft <= 0) {
                    // Не разворачиваться назад без необходимости
                    const opposite = ai.dirIndex ^ 1;
                    const forwardOptions = validDirs.filter(v => v.idx !== opposite);
                    const pool = forwardOptions.length ? forwardOptions : validDirs;
                    ai.dirIndex = pool[Math.floor(Math.random() * pool.length)].idx;
                    ai.stepsLeft = 2 + Math.floor(Math.random() * 4);
                }

                const chosen = GHOST_DIRS[ai.dirIndex];
                ai.targetX = ghost.x + chosen.fx * TILE;
                ai.targetY = ghost.y + chosen.fy * TILE;
                ai.moving = true;
            }
        }

        // ==========================================
        // Отход при побеге
        // ==========================================
        const ESCAPE_KNOCKBACK_TILES = 5;        // максимум клеток при побеге
        const ESCAPE_KNOCKBACK_TILE_TIME = 0.08; // время на одну клетку, чтобы скорость была одинаковой
        let knockback = null;

        // Проверяет, свободна ли клетка для игрока (границы уровня и твердые объекты solid)
        function isPlayerTileBlocked(nx, ny) {
            const oldX = player.x;
            const oldY = player.y;
            player.setPosition(nx, ny);

            // Проверяем границы уровня по реальному прямоугольнику спрайта
            const bb = player.getBoundingBox();
            if (bb.left < 0 || bb.top < 0 || bb.right > runtime.layout.width || bb.bottom > runtime.layout.height) {
                player.setPosition(oldX, oldY);
                return true;
            }

            let blocked = false;
            for (const type of Object.values(runtime.objects)) {
                if (!type || typeof type.getAllInstances !== "function") continue;
                for (const inst of type.getAllInstances()) {
                    if (inst === player) continue;
                    if (inst.behaviors?.Solid?.isEnabled && player.testOverlap(inst)) {
                        blocked = true;
                        break;
                    }
                }
                if (blocked) break;
            }

            player.setPosition(oldX, oldY);
            return blocked;
        }

        // Вычисляет конечную клетку отхода при побеге в сторону от врага с остановкой перед стеной
        function computeKnockbackPos(startX, startY, enemyPos) {
            const dx = enemyPos ? (startX - enemyPos.x) : 0;
            const dy = enemyPos ? (startY - enemyPos.y) : 0;

            // Сначала пробуем бежать в сторону от врага, потом в остальные стороны
            const dirs = [];
            if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) {
                dirs.push({ fx: Math.sign(dx), fy: 0 });
                if (dy !== 0) dirs.push({ fx: 0, fy: Math.sign(dy) });
            } else if (dy !== 0) {
                dirs.push({ fx: 0, fy: Math.sign(dy) });
                if (dx !== 0) dirs.push({ fx: Math.sign(dx), fy: 0 });
            } else {
                dirs.push({ fx: -facingX, fy: -facingY });
            }

            // Запасные направления, если основной путь сразу перекрыт стеной
            for (const d of [{ fx: 1, fy: 0 }, { fx: -1, fy: 0 }, { fx: 0, fy: 1 }, { fx: 0, fy: -1 }]) {
                if (!dirs.some(p => p.fx === d.fx && p.fy === d.fy)) dirs.push(d);
            }

            for (const d of dirs) {
                // Пропускает нулевое направление, если оно попалось
                if (d.fx === 0 && d.fy === 0) continue;

                let bestX = startX;
                let bestY = startY;
                let moved = 0;

                // Идет по одной клетке вперед до лимита или до первой стены
                for (let step = 1; step <= ESCAPE_KNOCKBACK_TILES; step++) {
                    const nx = startX + d.fx * TILE * step;
                    const ny = startY + d.fy * TILE * step;
                    if (isPlayerTileBlocked(nx, ny)) break;
                    bestX = nx;
                    bestY = ny;
                    moved = step;
                }

                if (moved > 0) {
                    return { x: bestX, y: bestY, steps: moved, fx: d.fx, fy: d.fy };
                }
            }
            return { x: startX, y: startY, steps: 0, fx: 0, fy: 0 };
        }

        // Запускает отход игрока, если он только что вернулся на уровень после побега из боя
        function initEscapeKnockback() {
            const enemyPos = state.escapedFrom;
            state.escapedFrom = null;
            if (!enemyPos) return;

            // Берется текущая позиция игрока, чтобы не сдвинуть его в стену
            const startX = player.x;
            const startY = player.y;
            const target = computeKnockbackPos(startX, startY, enemyPos);

            if (target.steps <= 0) {
                if (tm) tm.isEnabled = true;
                knockback = null;
                return;
            }

            // Поворачивает спрайт в сторону отхода
            facingX = target.fx;
            facingY = target.fy;
            updatePlayerFlip(facingX);

            // Отключает управление по сетке только на время отхода
            keys.clear();
            if (tm) tm.isEnabled = false;
            player.setPosition(startX, startY);

            knockback = {
                fromX: startX,
                fromY: startY,
                toX: target.x,
                toY: target.y,
                t: 0,
                duration: Math.max(0.05, target.steps * ESCAPE_KNOCKBACK_TILE_TIME)
            };
        }

        // Обновляет анимацию отхода каждый кадр; возвращает true, пока игрок еще отходит
        function updateKnockback(dt) {
            if (!knockback) return false;
            const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
            knockback.t = Math.min(1, knockback.t + safeDt / knockback.duration);
            // Двигает игрока с ровной скоростью до конечной клетки
            const progress = knockback.t;
            player.setPosition(
                knockback.fromX + (knockback.toX - knockback.fromX) * progress,
                knockback.fromY + (knockback.toY - knockback.fromY) * progress
            );

            if (knockback.t >= 1) {
                const finalX = knockback.toX;
                const finalY = knockback.toY;
                knockback = null;

                // Ставит игрока в конечную клетку и привязывает сетку TileMovement
                placePlayerOnGrid(finalX, finalY);

                // Сбрасывает клавиши и дает короткую паузу перед возвратом управления
                keys.clear();
                inputCooldown = 0.15;
            }
            return true;
        }

        initEscapeKnockback();

        // ==========================================
        // Вступление в бой с врагами при сближении
        // ==========================================

        // Считает минимальное расстояние между краями двух прямоугольников
        // Если прямоугольники перекрываются, возвращает 0
        function boxDistance(a, b) {
            const dx = Math.max(0, a.left - b.right, b.left - a.right);
            const dy = Math.max(0, a.top - b.bottom, b.top - a.bottom);
            return Math.hypot(dx, dy);
        }

        // Проверяет, есть ли твердый объект (стена или закрытая дверь) между игроком и врагом
        function hasWallBetween(enemy) {
            const pbb = player.getBoundingBox();
            const ebb = enemy.getBoundingBox();
            const pcx = (pbb.left + pbb.right) / 2;
            const pcy = (pbb.top + pbb.bottom) / 2;
            const ecx = (ebb.left + ebb.right) / 2;
            const ecy = (ebb.top + ebb.bottom) / 2;
            const dx = ecx - pcx;
            const dy = ecy - pcy;
            const dist = Math.hypot(dx, dy);
            if (dist < 1) return false;

            // Собираем все твердые объекты на уровне, кроме игрока и этого врага
            const solids = [];
            for (const type of Object.values(runtime.objects)) {
                if (!type || typeof type.getAllInstances !== "function") continue;
                for (const inst of type.getAllInstances()) {
                    if (inst === player || inst === enemy) continue;
                    if (inst.behaviors?.Solid?.isEnabled) solids.push(inst);
                }
            }
            if (solids.length === 0) return false;

            // Двигаем игрока шагами по 1 пикселю к врагу и проверяем столкновение
            // Используем testOverlap, чтобы корректно работали стены на Tilemap
            const oldX = player.x;
            const oldY = player.y;
            const steps = Math.max(1, Math.ceil(dist));
            let blocked = false;

            for (let s = 1; s < steps; s++) {
                const t = s / steps;
                player.setPosition(oldX + dx * t, oldY + dy * t);
                for (const solid of solids) {
                    if (player.testOverlap(solid)) {
                        blocked = true;
                        break;
                    }
                }
                if (blocked) break;
            }

            player.setPosition(oldX, oldY);
            return blocked;
        }

        // Проверяет контакт или сближение с врагом; возвращает true, если бой начался
        function checkEnemyContact() {
            // Не начинает бой повторно сразу после побега или старта уровня
            if (ambushGrace > 0) return false;

            const pbb = player.getBoundingBox();
            for (const enemy of enemies) {
                if (!enemy || enemy.isDestroyed) continue;

                // Сначала проверяет, достает ли игрок до врага
                const touching = player.testOverlap(enemy);
                const ebb = enemy.getBoundingBox();
                const edgeDist = boxDistance(pbb, ebb);
                if (!touching && edgeDist >= ENEMY_CONTACT_DISTANCE) continue;

                // Если между игроком и врагом есть стена, бой не начинается
                if (hasWallBetween(enemy)) continue;

                if (hint) hint.isVisible = false;
                if (hintBg) hintBg.isVisible = false;

                const pack = collectEnemyGroup(enemy);
                startBattle(enemy, {
                    enemyTypes: pack.enemyTypes,
                    enemyKeys: pack.groupKeys,
                    firstTurn: "player"
                });
                return true;
            }
            return false;
        }

        // ==========================================
        // Пропасть, движение игрока и камера
        // ==========================================

        // Проверяет подход к пропасти на Level_0 и предлагает прыгнуть на Level_1
        function checkAbyss() {
            let near = false;
            for (const abyss of abysses) {
                const bb = abyss.getBoundingBox();
                const nx = Math.max(bb.left, Math.min(player.x, bb.right));
                const ny = Math.max(bb.top, Math.min(player.y, bb.bottom));
                if (Math.hypot(player.x - nx, player.y - ny) <= TILE * 1.2) { near = true; break; }
            }
            if (near && !nearAbyss) {
                speaker = "ДЕЙСТВИЕ";
                openDialog("Прыгнуть?", [
                    { label: "Да", action: () => runtime.goToLayout("Level_1") },
                    { label: "Нет", action: () => {} }
                ]);
            }
            nearAbyss = near;
        }

        const MOVES = [
            { codes: ["ArrowLeft", "KeyA"],  dir: "left",  fx: -1, fy: 0 },
            { codes: ["ArrowRight", "KeyD"], dir: "right", fx: 1,  fy: 0 },
            { codes: ["ArrowUp", "KeyW"],    dir: "up",    fx: 0,  fy: -1 },
            { codes: ["ArrowDown", "KeyS"],  dir: "down",  fx: 0,  fy: 1 }
        ];

        // Считывает зажатые клавиши движения и передает направление в TileMovement
        function handleMovement() {
            if (inputCooldown > 0) return;
            const move = MOVES.find(m => m.codes.some(code => keys.has(code)));
            if (!move) return;
            facingX = move.fx;
            facingY = move.fy;
            updatePlayerFlip(facingX);
            tm.simulateControl(move.dir);
        }

        // Ограничивает позицию камеры границами текущего макета
        function clampCameraPos(targetX, targetY) {
            const vp = player.layer.getViewport();
            const halfW = (vp.right - vp.left) / 2;
            const halfH = (vp.bottom - vp.top) / 2;
            const lw = runtime.layout.width;
            const lh = runtime.layout.height;

            const minX = lw <= halfW * 2 ? lw / 2 : halfW;
            const maxX = lw <= halfW * 2 ? lw / 2 : lw - halfW;
            const minY = lh <= halfH * 2 ? lh / 2 : halfH;
            const maxY = lh <= halfH * 2 ? lh / 2 : lh - halfH;

            return {
                x: Math.max(minX, Math.min(maxX, targetX)),
                y: Math.max(minY, Math.min(maxY, targetY))
            };
        }

        // Текущая и целевая позиция отдаленной камеры на Level_0
        let level0Cam = null;

        // Держит камеру на игроке: на обычных уровнях по центру,
        // на Level_0 ведет синхронно по границам окна и плавно сдвигает вправо у пропасти
        function followCamera(dt = 0) {
            if (layoutName === "Level_0") {
                const vp = player.layer.getViewport();
                const halfW = Math.floor((vp.right - vp.left) / 2);
                const halfH = Math.floor((vp.bottom - vp.top) / 2);

                if (!level0Cam) {
                    const startX = (vp.left + vp.right) / 2;
                    const startY = (vp.top + vp.bottom) / 2;
                    level0Cam = { baseX: startX, baseY: startY, abyssBlend: 0 };
                }

                const pbb = player.getBoundingBox();
                const margin = LEVEL_0_CAMERA.margin ?? 0;

                // Базовая позиция камеры сдвигается синхронно с игроком без отставания
                const leftEdge = level0Cam.baseX - halfW + margin;
                const rightEdge = level0Cam.baseX + halfW - margin;
                const topEdge = level0Cam.baseY - halfH + margin;
                const bottomEdge = level0Cam.baseY + halfH - margin;

                if (pbb.left < leftEdge) {
                    level0Cam.baseX -= leftEdge - pbb.left;
                } else if (pbb.right > rightEdge) {
                    level0Cam.baseX += pbb.right - rightEdge;
                }

                if (pbb.top < topEdge) {
                    level0Cam.baseY -= topEdge - pbb.top;
                } else if (pbb.bottom > bottomEdge) {
                    level0Cam.baseY += pbb.bottom - bottomEdge;
                }

                const baseClamped = clampCameraPos(level0Cam.baseX, level0Cam.baseY);
                level0Cam.baseX = baseClamped.x;
                level0Cam.baseY = baseClamped.y;

                // Плавный переход только для сдвига камеры к пропасти и обратно
                const targetBlend = player.x >= LEVEL_0_CAMERA.abyssTriggerX ? 1 : 0;
                const smooth = LEVEL_0_CAMERA.smooth ?? 6;
                const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
                const factor = smooth > 0 ? 1 - Math.exp(-smooth * safeDt) : 1;

                level0Cam.abyssBlend += (targetBlend - level0Cam.abyssBlend) * factor;
                if (Math.abs(targetBlend - level0Cam.abyssBlend) < 0.005) {
                    level0Cam.abyssBlend = targetBlend;
                }

                const abyssClamped = clampCameraPos(player.x + LEVEL_0_CAMERA.abyssOffsetX, level0Cam.baseY);
                const camX = level0Cam.baseX + (abyssClamped.x - level0Cam.baseX) * level0Cam.abyssBlend;

                runtime.layout.scrollTo(camX, level0Cam.baseY);
                return;
            }

            const next = clampCameraPos(player.x, player.y);
            runtime.layout.scrollTo(next.x, next.y);
        }

        // ==========================================
        // Обработчики кадра, клавиатуры и мыши
        // ==========================================

        // Главный цикл уровня: затемнение, отход при побеге, движение, враги, призраки и подсказка
        globalThis.currentLayoutTick = () => {
            const dt = runtime.dt;
            updateFade(dt);
            if (leaving || fadeActive) return;
            inputCooldown = Math.max(0, inputCooldown - dt);
            if (isDialogOpen || isInventoryOpen || isDocumentOpen) return;
            if (updateKnockback(dt)) return;
            ambushGrace = Math.max(0, ambushGrace - dt);
            checkAbyss();
            handleMovement();
            updateLockers(dt);
            if (leaving || fadeActive) return;
            if (checkEnemyContact()) return;
            if (!leaving && !fadeActive) updateGhosts(dt);
            updateHint();
        };

        // Обновление камеры в tick2 сразу после того, как TileMovement сдвинул игрока
        globalThis.currentLayoutTick2 = () => {
            if (leaving || fadeActive || player.isDestroyed) return;
            if (isDialogOpen || isInventoryOpen || isDocumentOpen) return;
            followCamera(runtime.dt);
        };

        // Нажатия клавиш: управление диалогом, документом, инвентарем и взаимодействием на карте
        globalThis.currentLayoutKeyDown = e => {
            // Отключает клавиши во время перехода, затемнения, отхода или паузы ввода
            if (leaving || fadeActive || knockback || inputCooldown > 0) return;

            if (isDialogOpen) {
                const isLastPage = dialogPageIndex >= dialogPages.length - 1;

                if (e.code === "Escape") {
                    closeDialog();
                } else if (!isLastPage) {
                    if (isConfirm(e)) {
                        dialogPageIndex++;
                        redrawDialog();
                    }
                } else if (dialogChoices && dialogChoices.length > 0) {
                    if (isUp(e.code) || e.code === "ArrowLeft" || e.code === "KeyA") {
                        selected = 0;
                        redrawDialog();
                    } else if ((isDown(e.code) || e.code === "ArrowRight" || e.code === "KeyD") && dialogChoices.length > 1) {
                        selected = 1;
                        redrawDialog();
                    } else if (isConfirm(e)) {
                        pickChoice(selected);
                    }
                } else if (isConfirm(e)) {
                    closeDialog();
                }
                return;
            }

            if (isDocumentOpen) {
                const isLastPage = docPageIndex >= docPages.length - 1;
                const prevPage = (e.code === "ArrowLeft" || e.code === "KeyA" || isUp(e.code)) && !e.repeat;
                const nextPage = (e.code === "ArrowRight" || e.code === "KeyD" || isDown(e.code)) && !e.repeat;

                if (e.code === "Escape") {
                    closeDocument();
                } else if (prevPage && docPageIndex > 0) {
                    docPageIndex--;
                    redrawDocument();
                } else if (nextPage && !isLastPage) {
                    docPageIndex++;
                    redrawDocument();
                } else if (isConfirm(e)) {
                    if (!isLastPage) {
                        docPageIndex++;
                        redrawDocument();
                    } else {
                        closeDocument();
                    }
                }
                return;
            }

            if (isInventoryOpen) {
                const isTabSwitch = (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "ArrowRight" || e.code === "KeyD") && !e.repeat;
                if (e.code === INV_KEY && !e.repeat) {
                    closeInventory();
                } else if (keyActionMenu) {
                    if (e.code === "Escape") {
                        keyActionMenu = false;
                        keyActionIndex = 0;
                        redrawInventory();
                    } else if ((isUp(e.code) || isDown(e.code)) && !e.repeat) {
                        keyActionIndex = keyActionIndex === 0 ? 1 : 0;
                        redrawInventory();
                    } else if (isConfirm(e)) {
                        useSelectedInventoryItem();
                    }
                } else if (isTabSwitch && MAIN_TABS.includes(invMode)) {
                    const dir = (e.code === "ArrowRight" || e.code === "KeyD") ? 1 : -1;
                    const i = MAIN_TABS.indexOf(invMode);
                    invMode = MAIN_TABS[(i + dir + MAIN_TABS.length) % MAIN_TABS.length];
                    invSelected = 0;
                    notesScroll = 0;
                    redrawInventory();
                } else if (e.code === "Escape") {
                    if (invMode === "keys" && combineQueue.length > 0) {
                        combineQueue = [];
                        redrawInventory();
                    } else if (invMode === "member_slots") {
                        invMode = "equip";
                        invSelected = 0;
                        redrawInventory();
                    } else if (!MAIN_TABS.includes(invMode)) {
                        pendingHealItemId = null;
                        pendingEquipId = null;
                        invMode = "supplies";
                        invSelected = 0;
                        redrawInventory();
                    } else {
                        closeInventory();
                    }
                } else if (isUp(e.code) && invEntries.length > 0) {
                    invSelected = (invSelected - 1 + invEntries.length) % invEntries.length;
                    redrawInventory();
                } else if (isDown(e.code) && invEntries.length > 0) {
                    invSelected = (invSelected + 1) % invEntries.length;
                    redrawInventory();
                } else if (isConfirm(e)) {
                    useSelectedInventoryItem();
                }
                return;
            }

            if (e.code === INV_KEY && !e.repeat) {
                openInventory();
                return;
            }

            if (e.code === INTERACT_CODE && !e.repeat) {
                const target = findInteractionTarget();
                if (target) interact(target);
            }
        };

        globalThis.currentLayoutPointerDown = e => {
            if (e.button !== 0 || leaving || fadeActive || knockback || inputCooldown > 0) return;

            if (isDocumentOpen) {
                if (docPageIndex < docPages.length - 1) {
                    docPageIndex++;
                    redrawDocument();
                } else {
                    closeDocument();
                }
                return;
            }

            if (!isDialogOpen) return;
            if (dialogPageIndex < dialogPages.length - 1) {
                dialogPageIndex++;
                redrawDialog();
                return;
            }
            if (!dialogChoices || dialogChoices.length === 0) return closeDialog();

            for (const item of dialogChoiceBoxes) {
                if (!isDialogOpen) return;
                const [x, y] = item.inst.layer.cssPxToLayer(e.clientX, e.clientY);
                if (item.inst.containsPoint(x, y)) {
                    pickChoice(item.index);
                    return;
                }
            }
        };

        log("Макет запущен:", layoutName);
    }
}

export async function start(runtime) {
    // ==========================================
    // МАКЕТ БОЯ
    // ==========================================

    // === Роутер ввода ===
    // Передает нажатия клавиш, клики и кадры в текущий макет
    if (typeof globalThis.gameEngineInitialized === "undefined") {
        globalThis.gameEngineInitialized = true;
        globalThis.gameInventory = [];
        globalThis.gameKeys = new Set();

        runtime.addEventListener("keydown", e => {
            globalThis.gameKeys.add(e.code);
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
    // Общее состояние уровней, сохраняется при переходах между макетами
    globalThis.levelState = globalThis.levelState || {};

    // Сброс старых обработчиков с прошлого макета и зажатые клавиши
    globalThis.currentLayoutTick = null;
    globalThis.currentLayoutKeyDown = null;
    globalThis.currentLayoutPointerDown = null;
    globalThis.gameKeys.clear();

    // ==========================================
    // ДАННЫЕ И НАСТРОЙКИ БОЯ
    // ==========================================

    // Цвет фона боя для каждого уровня (позже можно заменить спрайтом)
    const BACKGROUNDS = {
        "Level_0": [0.10, 0.10, 0.12],
        "Level_1": [0.07, 0.16, 0.08],
        "Level_2": [0.05, 0.05, 0.05],
        "Level_3": [0.16, 0.07, 0.07],
        "default": [0.08, 0.08, 0.10]
    };

    // Имя макета экрана поражения
    const DEATH_LAYOUT = "DeathScreen";
    // Пауза перед ударом или навыком в секундах
    const ACTION_DELAY = 2.0;
    // Длительность выхода из затемнения при старте боя с боссом в секундах
    const BOSS_FADE_DURATION = 1.0;

    // Настройки шрифта интерфейса
    const FONT_PT = 6;       // основной шрифт меню и статов
    const MSG_FONT_PT = 4;   // шрифт панели сообщений и подписей HP
    const TEXT_PAD = 4;      // запас по высоте, чтобы буквы не обрезались снизу

    // Цена действий в половинках иконки Press Turn (целая иконка равна 2)
    const COST_NORMAL = 2;   // обычное действие
    const COST_HALF = 1;     // слабость или крит
    const COST_FAIL = 4;     // промах, блок или сопротивление (две целые иконки)

    // Размеры и рамка сообщений на экране 160x144
    const MAX_ENEMIES = 4;
    const UNIT_SIZE = 16;
    const MSG_BOX = { x: 20, y: 4, w: 120, h: 20 };

    // Позиции союзников слева: гг впереди по центру, ОН сзади сверху, ОНА сзади снизу
    const PARTY_SLOTS = [
        { x: 34, y: 44 },
        { x: 12, y: 28 },
        { x: 12, y: 60 }
    ];

    // Позиции врагов справа для 1, 2, 3 или 4 противников
    const ENEMY_SLOTS = {
        1: [{ x: 114, y: 42 }],
        2: [{ x: 108, y: 30 }, { x: 132, y: 52 }],
        3: [{ x: 106, y: 42 }, { x: 132, y: 28 }, { x: 132, y: 56 }],
        4: [{ x: 106, y: 26 }, { x: 132, y: 32 }, { x: 106, y: 54 }, { x: 132, y: 58 }]
    };

    // Настройки сдвига вперед при атаке и дрожания при получении урона
    const MOVE_OFFSET = 6;      // на сколько пикселей юнит выходит вперед
    const MOVE_SPEED = 48;      // скорость движения в пикселях в секунду
    const SHAKE_DURATION = 1.0; // длительность дрожания в секундах
    const SHAKE_AMP = 2;        // сила дрожания влево и вправо в пикселях
    const SHAKE_FREQ = 45;      // скорость дрожания

    // Тратят ли враги HP на навыки со стоимостью hp_pct
    const ENEMIES_PAY_HP = true;

    // Простая физическая атака, если у персонажа нет оружия
    const BASIC_STRIKE = { name: "Удар", type: "blunt", target: "single_enemy", power: 100, accuracy: 0.95 };

    // Названия типов урона для текста анализа
    const DAMAGE_TYPE_NAMES = {cut: "Рубящий", gun: "Огнестрел", blunt: "Дробящий", holy: "Святой", occult: "Оккультный"};

    // Пункты главного меню боя
    const MENU = ["Атака", "Предмет", "Анализ", "Защита", "Побег"];

    // Цвета интерфейса в формате RGB
    const COLORS = {
        white: [1, 1, 1], gray: [0.5, 0.5, 0.5], dim: [0.2, 0.2, 0.2], red: [0.95, 0.25, 0.25],
        blue: [0.35, 0.6, 1], yellow: [1, 0.85, 0.2], panel: [0.04, 0.05, 0.04]
    };

    // Если true, пишет служебные сообщения в консоль браузера
    const DEBUG_BATTLE = true;

    // Объекты, которые надо спрятать при старте боя
    const KNOWN_OBJECTS = [
        "abyss", "AbyssText", "BattlePanel", "BattleText", "Blocker", "CollisionMap", "DeathCursor", "DeathPanel",
        "DeathTitleText", "DialogPanel", "DialogText", "Door", "Enemy", "ExitButton", "ExitText", "HintText",
        "InvPanel", "InvText", "Item", "NPC", "Player", "RespawnButton", "RespawnText", "Samopicec", "Sputnik",
        "TiledBackground", "TiledBackground2", "TilemapLevel_0", "TilemapLevel_1", "Wall", "Elevator", "Locker", "Ghost"
    ];
    const enumerated = Object.keys(runtime.objects);
    const allNames = [...new Set([...enumerated, ...KNOWN_OBJECTS])];
    if (DEBUG_BATTLE) console.log(`[Battle] скрипт боя запущен (v4), макет "${runtime.layout?.name}", типов найдено перечислением: ${enumerated.length}`);

    // Прячем все объекты на сцене перед началом отрисовки боя
    for (const name of allNames) {
        const type = runtime.objects[name];
        if (!type) continue;
        try {
            const list = type.getAllInstances();
            if (DEBUG_BATTLE && list.length) {
                console.log(`[Battle] на старте боя есть "${name}": ${list.length} шт., слой "${list[0].layer?.name}", виден: ${list[0].isVisible}`);
            }
            for (const inst of list) inst.isVisible = false;
        } catch (err) {
            if (DEBUG_BATTLE) console.log(`[Battle] не удалось обработать "${name}":`, err);
        }
    }

    // Запускаем бой только если в проекте созданы BattleText и BattlePanel
    if (!runtime.objects.BattleText || !runtime.objects.BattlePanel) {
        console.warn("Battle: создайте объекты BattleText (Text) и BattlePanel (Sprite).");
    } else {
        initBattle();
    }

    function initBattle() {
        const LAYER = 0;
        const DB = globalThis.DB;
        const inventory = globalThis.gameInventory;

        // Параметры боя передает макет уровня через globalThis.battleContext:
        // enemyTypes: массив ключей DB.ENEMIES (до 4 врагов)
        // firstTurn: "player" или "enemy" (кто ходит первым)
        // stunEnemies: если true, враги начинают бой оглушенными (например из шкафчика)
        // intro: свой текст первого сообщения боя
        // enemyKey и enemyKeys: ключи объектов на карте, которые надо убрать после победы
        // winFlag: строка, которая запишется в флаги уровня после победы
        // Если макет боя запущен прямо из редактора, берем тестовый контекст
        const ctx = globalThis.battleContext || {
            enemyTypes: ["default"], returnLayout: "Level_0", background: "Level_0", firstTurn: "player"
        };

        // Создаем стартовую партию, если ее еще нет
        if (globalThis.initPartyIfNeeded) globalThis.initPartyIfNeeded();
        const party = globalThis.gameParty;

        // Собираем рабочих врагов для текущего боя из базы DB.ENEMIES
        const typeList = (ctx.enemyTypes && ctx.enemyTypes.length ? ctx.enemyTypes : [ctx.enemyType || "default"]).slice(0, MAX_ENEMIES);
        const multi = typeList.length > 1;
        const enemies = typeList.map((type, i) => {
            const t = DB.ENEMIES[type] || DB.ENEMIES.default;
            const letter = String.fromCharCode(65 + i); // буквы A, B, C, D для группы врагов
            return {
                ...t,
                typeKey: type,                          // ключ типа, он же имя анимации спрайта Enemy
                isEnemy: true,
                slot: i,
                letter,
                name: multi ? `${t.name} ${letter}` : t.name,
                maxHp: t.hp,
                hp: t.hp,
                sp: t.sp,                               // если undefined, то SP бесконечные
                affinities: { ...(t.affinities || {}) },
                skills: [...(t.skills || [])],
                drops: [...(t.drops || [])],
                buffs: [],
                statuses: []
            };
        });

        // ==========================================
        // Рисование интерфейса и спрайтов
        // ==========================================
        // Все объекты из этого списка удаляются и создаются заново при каждом redraw()
        const dynamic = [];

        // Ставит объект левым верхним углом в (x, y), независимо от его точки привязки
        function place(inst, x, y) {
            inst.setPosition(x, y);
            const bb = inst.getBoundingBox();
            inst.x += x - bb.left;
            inst.y += y - bb.top;
        }
        // Создает цветной прямоугольник из BattlePanel
        function makeRect(x, y, w, h, rgb) {
            const r = runtime.objects.BattlePanel.createInstance(LAYER, 0, 0);
            r.width = w;
            r.height = h;
            r.colorRgb = rgb;
            place(r, x, y);
            return r;
        }
        // Создает текстовый объект из BattleText
        function makeText(x, y, w, h, str, rgb, pt = FONT_PT) {
            const t = runtime.objects.BattleText.createInstance(LAYER, 0, 0);
            t.width = w;
            t.height = h + TEXT_PAD;
            if (pt) t.sizePt = pt;
            t.text = str;
            t.fontColor = rgb;
            place(t, x, y);
            return t;
        }
        // Рисует окно с белой рамкой и темным фоном внутри
        function box(x, y, w, h) {
            makeRect(x, y, w, h, COLORS.white);
            makeRect(x + 1, y + 1, w - 2, h - 2, COLORS.panel);
        }
        // Создает спрайт юнита (Player, NPC или Enemy); если объекта нет, рисует цветной квадрат
        function drawUnitSprite(objectName, x, y, animName, frame, dead, fallbackColor) {
            const type = runtime.objects[objectName];
            if (type) {
                const spr = type.createInstance(LAYER, 0, 0);
                // Отключаем движение по сетке на экране боя
                if (spr.behaviors?.TileMovement) spr.behaviors.TileMovement.isEnabled = false;
                // Ставим нужную анимацию; если ее еще нет в проекте, просто останется обычная
                if (animName && typeof spr.setAnimation === "function") {
                    try { spr.setAnimation(animName); } catch (_) {}
                }
                if (typeof frame === "number") spr.animationFrame = frame;
                spr.width = UNIT_SIZE;
                spr.height = UNIT_SIZE;
                // Поверженных юнитов делаем полупрозрачными
                spr.opacity = dead ? 0.3 : 1;
                spr.isVisible = true;
                place(spr, x, y);
                dynamic.push(spr);
                return spr;
            }
            const rect = makeRect(x, y, UNIT_SIZE, UNIT_SIZE, dead ? COLORS.dim : fallbackColor);
            dynamic.push(rect);
            return rect;
        }
        const drawText = (...args) => dynamic.push(makeText(...args));
        const drawRect = (...args) => dynamic.push(makeRect(...args));

        // Статичный фон и рамки, рисуются один раз за бой
        makeRect(0, 0, 160, 144, BACKGROUNDS[ctx.background] || BACKGROUNDS.default);
        box(MSG_BOX.x, MSG_BOX.y, MSG_BOX.w, MSG_BOX.h);   // рамка сообщений сверху по центру
        box(1, 95, 78, 48);                                // статы партии
        box(80, 95, 79, 48);                               // меню действий

        // ==========================================
        // Состояние боя
        // ==========================================
        let mode = "msg";          // текущий режим: "msg", "menu" или "sub"
        let side = "player";       // чья сторона сейчас ходит: "player" или "enemy"
        let messageText = "";      // текст в верхней рамке
        let turnText = "";         // строка "Ход: <имя>", возвращается при выходе из подменю
        let onMsgDone = null;      // что выполнить после закрытия сообщения
        let units = 0;             // оставшиеся половинки иконок игрока
        let enemyUnits = 0;        // оставшиеся половинки иконок врагов
        let activeIdx = 0;         // индекс текущего героя в party
        let enemyActIdx = -1;      // индекс последнего ходившего врага
        let menuIndex = 0;         // выбранный пункт главного меню
        let subIndex = 0;          // выбранный пункт подменю
        let subKind = "attack";    // вид подменю: attack, item, item_target, ally_target, enemy_target, analyze_target
        let subItems = [];         // список пунктов текущего подменю
        let ended = false;         // флаг окончания боя
        let inputCooldown = 0.3;   // защита от случайного двойного нажатия
        let actionDelayTimer = 0;  // таймер паузы перед ударом
        let onActionDelayDone = null;
        let bossPhase2 = false;    // активна ли вторая фаза финального босса
        let phase2PlayerTurns = 0; // сколько ходов партии прошло во второй фазе
        let battleFadeRect = null; // черный прямоугольник для выхода из затемнения
        let battleFadeTimer = 0;   // оставшееся время выхода из затемнения

        // Хранение смещений и визуальных элементов юнитов для анимации
        const unitOffsets = new Map();
        const unitVisuals = new Map();

        // Лечение и баффы не выдвигают юнита вперед, остальные навыки считаются атакой
        const isAttackSkill = skill => Boolean(skill && skill.type !== "heal" && skill.type !== "buff");
        // Союзники идут вперед вправо (+1), враги идут вперед влево (минус 1)
        const forwardDir = unit => (unit.isEnemy ? -1 : 1);

        // Берет текущее состояние сдвига и дрожания юнита (если его нет, создает новое)
        function getUnitOffset(unit) {
            let st = unitOffsets.get(unit);
            if (!st) {
                st = { current: 0, target: 0, shakeTimer: 0 };
                unitOffsets.set(unit, st);
            }
            return st;
        }

        // Выдвигает юнита вперед на MOVE_OFFSET
        function moveUnitForward(unit) {
            if (!unit) return;
            const st = getUnitOffset(unit);
            st.target = forwardDir(unit) * MOVE_OFFSET;
            if (MOVE_SPEED <= 0) st.current = st.target;
        }

        // Запускает дрожание при получении урона (оставил старое имя функции)
        function moveUnitBackward(unit) {
            if (!unit) return;
            getUnitOffset(unit).shakeTimer = SHAKE_DURATION;
        }

        // Возвращает всех юнитов на исходные позиции
        function resetUnitOffsets() {
            for (const st of unitOffsets.values()) {
                st.target = 0;
                if (MOVE_SPEED <= 0) st.current = 0;
            }
        }

        // Привязывает спрайт, рамку или текст HP к юниту, чтобы они двигались вместе
        function trackUnitInst(unit, inst) {
            if (!inst) return;
            const st = getUnitOffset(unit);
            let list = unitVisuals.get(unit);
            if (!list) {
                list = [];
                unitVisuals.set(unit, list);
            }
            list.push({ inst, baseX: inst.x - st.current });
        }

        // Обновляет плавное движение и дрожание юнитов каждый кадр
        function updateUnitMotion(dt) {
            for (const [unit, st] of unitOffsets.entries()) {
                const diff = st.target - st.current;
                const wasShaking = st.shakeTimer > 0;
                if (diff === 0 && !wasShaking) continue;

                if (diff !== 0) {
                    const step = MOVE_SPEED > 0 ? MOVE_SPEED * dt : Math.abs(diff);
                    st.current = Math.abs(diff) <= step ? st.target : st.current + Math.sign(diff) * step;
                }
                if (wasShaking) {
                    st.shakeTimer = Math.max(0, st.shakeTimer - dt);
                }

                // Колебание влево и вправо во время дрожания
                const shake = st.shakeTimer > 0
                    ? Math.round(Math.sin(st.shakeTimer * SHAKE_FREQ) * SHAKE_AMP)
                    : 0;
                const totalOffset = st.current + shake;

                const list = unitVisuals.get(unit);
                if (!list) continue;
                for (const item of list) {
                    if (!item.inst.isDestroyed) item.inst.x = item.baseX + totalOffset;
                }
            }
        }

        // Короткие помощники для списков и случайных чисел
        const alive = () => party.filter(m => m.hp > 0);
        const isHeroDead = () => {
            const hero = party.find(m => m.id === "me") || party[0];
            return !hero || hero.hp <= 0;
        };
        const aliveEnemies = () => enemies.filter(e => e.hp > 0);
        const active = () => party[activeIdx];
        const pick = arr => arr[Math.floor(Math.random() * arr.length)];
        const variance = () => 0.95 + Math.random() * 0.10; // разброс урона и лечения от 0.95 до 1.05

        // Ищет индекс следующего живого союзника по кругу
        function nextAliveIdx(from) {
            for (let k = 1; k <= party.length; k++) {
                const idx = (from + k) % party.length;
                if (party[idx].hp > 0) return idx;
            }
            return from;
        }
        // Ищет индекс следующего живого врага по кругу
        function nextAliveEnemyIdx(from) {
            for (let k = 1; k <= enemies.length; k++) {
                const idx = (from + k + enemies.length) % enemies.length;
                if (enemies[idx].hp > 0) return idx;
            }
            return from;
        }

        // Перерисовывает все меняющиеся элементы экрана боя
        function redraw() {
            for (const inst of dynamic) inst.destroy();
            dynamic.length = 0;
            unitVisuals.clear();

            // Текст в верхней панели сообщений
            drawText(MSG_BOX.x + 3, MSG_BOX.y + 2, MSG_BOX.w - 6, MSG_BOX.h - 4, messageText, COLORS.white, MSG_FONT_PT);

            // Определяем, кто сейчас выделен в подменю выбора цели
            const targetedEnemy = (mode === "sub" && (subKind === "enemy_target" || subKind === "analyze_target"))
                ? subItems[subIndex]?.target : null;
            const targetedAlly = (mode === "sub" && (subKind === "ally_target" || subKind === "item_target"))
                ? subItems[subIndex]?.target : null;

            // Рисуем союзников слева в шахматном порядке
            party.forEach((m, i) => {
                const pos = PARTY_SLOTS[i] || { x: 18, y: 32 + i * 12 };
                const drawX = pos.x + getUnitOffset(m).current;
                const dead = m.hp <= 0;
                // Рамка вокруг активного героя или выбранного союзника
                if (m === targetedAlly || (side === "player" && i === activeIdx && !dead)) {
                    const frameColor = m === targetedAlly ? COLORS.yellow : COLORS.white;
                    const frame = makeRect(drawX - 1, pos.y - 1, UNIT_SIZE + 2, UNIT_SIZE + 2, frameColor);
                    dynamic.push(frame);
                    trackUnitInst(m, frame);
                }
                const spr = m.id === "me"
                    ? drawUnitSprite("Player", drawX, pos.y, null, 0, dead, COLORS.blue)
                    : drawUnitSprite("NPC", drawX, pos.y, m.id, 1, dead, COLORS.blue);
                trackUnitInst(m, spr);
            });

            // Рисуем врагов справа в шахматном порядке
            const enemyPositions = ENEMY_SLOTS[enemies.length] || ENEMY_SLOTS[4];
            for (const en of enemies) {
                const pos = enemyPositions[en.slot] || { x: 120, y: 44 };
                const drawX = pos.x + getUnitOffset(en).current;
                const dead = en.hp <= 0;
                // Белая рамка вокруг выбранной цели
                if (en === targetedEnemy) {
                    const frame = makeRect(drawX - 1, pos.y - 1, UNIT_SIZE + 2, UNIT_SIZE + 2, COLORS.white);
                    dynamic.push(frame);
                    trackUnitInst(en, frame);
                }
                const spr = drawUnitSprite("Enemy", drawX, pos.y, en.typeKey, null, dead, COLORS.red);
                trackUnitInst(en, spr);

                // Подпись HP под врагом (у выбранной цели текст желтый)
                const label = `${multi ? en.letter + " " : ""}${en.hp}`;
                const hpText = makeText(drawX - 12, pos.y + UNIT_SIZE + 1, UNIT_SIZE + 24, 8, label,
                    dead ? COLORS.gray : (en === targetedEnemy ? COLORS.yellow : COLORS.red), MSG_FONT_PT);
                hpText.horizontalAlign = "center";
                dynamic.push(hpText);
                trackUnitInst(en, hpText);
            }

            // Желтые квадратики ходов Press Turn (под союзниками в ход игрока, под врагами в ход врага)
            const curUnits = Math.max(0, side === "player" ? units : enemyUnits);
            const fullIcons = Math.floor(curUnits / 2);
            const hasHalf = curUnits % 2 === 1;
            let iconX = side === "player" ? 12 : 104;
            const iconY = 84;
            for (let i = 0; i < fullIcons; i++) {
                drawRect(iconX, iconY, 6, 7, COLORS.yellow);
                iconX += 8;
            }
            if (hasHalf) {
                drawRect(iconX, iconY, 3, 7, COLORS.yellow);
            }

            // Нижняя левая панель: имя, HP (красным) и SP (синим) каждого героя
            party.forEach((m, i) => {
                const y = 98 + i * 13;
                const isAlive = m.hp > 0;
                if (side === "player" && i === activeIdx && isAlive) drawText(3, y, 6, 10, ">", COLORS.yellow);
                drawText(8, y, 22, 10, m.name, isAlive ? COLORS.white : COLORS.gray);
                drawText(31, y, 20, 10, String(m.hp), isAlive ? COLORS.red : COLORS.gray);
                drawText(52, y, 6, 10, "\\", COLORS.white);
                drawText(56, y, 20, 10, String(m.sp), COLORS.blue);
            });

            // Нижняя правая панель: главное меню или подменю
            if (mode !== "msg") {
                const list = mode === "menu" ? MENU : subItems.map(s => s.label);
                const sel = mode === "menu" ? menuIndex : subIndex;
                const start = Math.min(Math.max(0, sel - 3), Math.max(0, list.length - 4));
                for (let k = 0; k < 4 && start + k < list.length; k++) {
                    const y = 98 + k * 11;
                    const selected = start + k === sel;
                    if (selected) drawText(83, y, 6, 10, ">", COLORS.yellow);
                    drawText(90, y, 66, 10, list[start + k], selected ? COLORS.yellow : COLORS.white);
                }
            }

            // Черный экран затемнения поверх всех элементов интерфейса
            if (battleFadeRect && !battleFadeRect.isDestroyed) {
                battleFadeRect.moveToTop();
            }
        }

        // ==========================================
        // Сообщения
        // ==========================================
        // Показывает сообщение и ждет нажатия игрока, потом вызывает next
        function say(text, next) {
            messageText = text;
            mode = "msg";
            onMsgDone = next || null;
            redraw();
        }
        // Показывает список сообщений по очереди, в конце вызывает done
        function sayChain(list, done) {
            if (!list.length) { if (done) done(); return; }
            say(list[0], () => sayChain(list.slice(1), done));
        }
        // Переход дальше при нажатии кнопки или клике во время сообщения
        function advance() {
            const callback = onMsgDone;
            onMsgDone = null;
            inputCooldown = 0.1;
            if (callback) callback();
        }
        // Показывает сообщение и ждет delay секунд (пропустить кнопкой нельзя)
        function waitBeforeAction(text, delay, next) {
            messageText = text;
            mode = "msg";
            onMsgDone = null;
            actionDelayTimer = delay;
            onActionDelayDone = next;
            redraw();
        }

        // ==========================================
        // Конец боя
        // ==========================================
        // Возвращает на уровень; при побеге сохраняет позицию врага, чтобы оттолкнуть игрока
        function leave(escaped = false) {
            ended = true;
            const ls = globalThis.levelState[ctx.returnLayout];
            if (ls) {
                // при побеге запоминаем позицию врага, при победе очищаем ее
                ls.escapedFrom = escaped ? (ctx.sourcePos || { x: 0, y: 0 }) : null;
            }
            globalThis.currentLayoutKeyDown = null;
            globalThis.currentLayoutPointerDown = null;
            globalThis.currentLayoutTick = null;
            globalThis.gameKeys.clear();
            runtime.goToLayout(ctx.returnLayout);
        }
        // Победа: проверяем выпадение карточек или предметов, помечаем врагов убранными и пишем winFlag
        function victory() {
            const messages = [multi ? "Враги повержены." : `${enemies[0].name} повержен.`];

            // Единый бросок награды на весь бой (п. 4.15 ГДД)
            const rewardRoll = Math.random();
            if (rewardRoll < 0.4) {
                // Выпал расходник
                const itemRoll = Math.random();
                let itemId;
                if (itemRoll < 0.55) {
                    itemId = "Аптечка";
                } else if (itemRoll < 0.85) {
                    itemId = pick(["Аглаофотис", "Спрей", "Гемостатик"]);
                } else {
                    itemId = "Белый елей";
                }
                if (DB.ITEMS[itemId]) {
                    inventory.push(itemId);
                    messages.push(`Получен предмет:\n${DB.ITEMS[itemId].name}`);
                }
            } else if (rewardRoll < 0.8) {
                // Выпала карточка умения одного из врагов боя
                const pool = [...new Set(enemies.flatMap(en => en.skills || []))].filter(id => DB.SKILLS[id]);
                if (pool.length) {
                    const skillId = pick(pool);
                    inventory.push(`card:${skillId}`);
                    messages.push(`Получена карточка:\n${DB.SKILLS[skillId].name}`);
                }
            }
            // rewardRoll >= 0.8: ничего не выпадает

            sayChain(messages, () => {
                const ls = globalThis.levelState[ctx.returnLayout];
                if (ls) {
                    const keysToRemove = Array.isArray(ctx.enemyKeys) && ctx.enemyKeys.length
                        ? ctx.enemyKeys
                        : (ctx.enemyKey ? [ctx.enemyKey] : []);
                    for (const k of keysToRemove) ls.removed.add(k);
                    if (ctx.winFlag) {
                        if (!ls.flags) ls.flags = new Set();
                        ls.flags.add(ctx.winFlag);
                    }
                }
                leave();
            });
        }
        // Поражение и переход на экран смерти
        function defeat() {
            say("Партия пала...", () => {
                ended = true;
                globalThis.currentLayoutKeyDown = null;
                globalThis.currentLayoutPointerDown = null;
                globalThis.currentLayoutTick = null;
                globalThis.gameKeys.clear();
                runtime.goToLayout(DEATH_LAYOUT);
            });
        }

        // Запуск второй фазы финального босса (полное лечение партии, 9999 HP и неуязвимость босса)
        function startBossPhase2() {
            bossPhase2 = true;
            phase2PlayerTurns = 0;
            resetUnitOffsets();

            for (const m of party) {
                m.hp = m.maxHp;
                m.statuses = [];
                m.buffs = [];
                m.guarding = false;
            }

            const phase2Data = DB.ENEMIES.suicide_machine_phase2;
            const boss = enemies.find(e => e.hasPhase2);
            if (boss && phase2Data) {
                boss.name = phase2Data.name;
                boss.maxHp = phase2Data.hp;
                boss.hp = phase2Data.hp;
                boss.affinities = { ...(phase2Data.affinities || {}) };
                boss.skills = [...(phase2Data.skills || [])];
                boss.pressTurns = phase2Data.pressTurns || 2;
                boss.isBoss = true;
                boss.buffs = [];
                boss.statuses = [];
            }

            sayChain(
                ["Suicide Machine перестраивается!", "Здоровье отряда полностью восстановлено."],
                startPlayerTurn
            );
        }

        // Скриптовое завершение второй фазы после двух ходов партии игрока
        function finishBossPhase2() {
            say("Suicide Machine останавливается.", () => {
                const ls = globalThis.levelState[ctx.returnLayout];
                if (ls) {
                    const keysToRemove = Array.isArray(ctx.enemyKeys) && ctx.enemyKeys.length
                        ? ctx.enemyKeys
                        : (ctx.enemyKey ? [ctx.enemyKey] : []);
                    for (const k of keysToRemove) ls.removed.add(k);
                    if (ctx.winFlag) {
                        if (!ls.flags) ls.flags = new Set();
                        ls.flags.add(ctx.winFlag);
                    }
                }
                leave();
            });
        }

        // ==========================================
        // Статусы и баффы
        // ==========================================
        const STATUS_NAMES = {bleed: "Кровотечение", stun: "Оглушение", brainwash: "Промывка"};

        // Следит, чтобы у любого юнита были списки buffs и statuses
        function ensureCombatantState(unit) {
            if (!unit.buffs) unit.buffs = [];         // элементы вида { atk, def, turns }
            if (!unit.statuses) unit.statuses = [];   // элементы вида { type, turns }
        }

        // Считает общий множитель от всех баффов и дебаффов для atk или def
        function getStatMult(unit, statKey) {
            ensureCombatantState(unit);
            let mult = 1;
            for (const b of unit.buffs) {
                if (b.stat === statKey) mult *= b.mult;
            }
            return mult;
        }

        // Добавляет бафф или дебафф на 2 хода (эффекты одного типа не складываются)
        // fresh защищает бафф на себя от мгновенного списания в конце того же действия
        function applyBuff(target, buffObj, turns = 2, fresh = false) {
            ensureCombatantState(target);
            const parts = [];
            if (buffObj.atk && buffObj.atk !== 1) {
                parts.push({ kind: buffObj.atk > 1 ? "atk_up" : "atk_down", stat: "atk", mult: buffObj.atk });
            }
            if (buffObj.def && buffObj.def !== 1) {
                parts.push({ kind: buffObj.def > 1 ? "def_up" : "def_down", stat: "def", mult: buffObj.def });
            }
            for (const p of parts) {
                const existing = target.buffs.find(b => b.kind === p.kind);
                if (existing) {
                    existing.mult = p.mult > 1 ? Math.max(existing.mult, p.mult) : Math.min(existing.mult, p.mult);
                    existing.turns = Math.max(existing.turns, turns);
                    if (fresh) existing.fresh = true;
                } else {
                    target.buffs.push({ ...p, turns, fresh });
                }
            }
        }

        // Накладывает статус на 2 хода (боссы невосприимчивы, повторное наложение обновляет длительность)
        function applyStatus(target, statusType, turns = 2, fresh = false) {
            if (target.isBoss) return;
            ensureCombatantState(target);
            const existing = target.statuses.find(s => s.type === statusType);
            if (existing) {
                existing.turns = Math.max(existing.turns, turns);
                if (fresh) existing.fresh = true;
            } else {
                target.statuses.push({ type: statusType, turns, fresh });
            }
        }

        // Проверяет, действует ли сейчас указанный статус на юнита
        function hasStatus(unit, statusType) {
            ensureCombatantState(unit);
            return unit.statuses.some(s => s.type === statusType && s.turns > 0);
        }

        // Вызывается в конце действия юнита (в afterPlayerAction и afterEnemyAction):
        // наносит урон от кровотечения и уменьшает длительность баффов и статусов
        function tickUnitEffects(unit) {
            ensureCombatantState(unit);
            const logs = [];

            // Кровотечение снимает 10% от maxHp, минимум 1 HP
            const bleed = unit.statuses.find(s => s.type === "bleed");
            if (bleed && unit.hp > 0) {
                const dmg = Math.max(1, Math.round((unit.maxHp || 100) * 0.10));
                unit.hp = Math.max(0, unit.hp - dmg);
                moveUnitBackward(unit);
                logs.push(`${unit.name}: кровотечение -${dmg} HP`);
            }

            // Уменьшаем счетчик ходов у статусов и удаляем закончившиеся
            for (let i = unit.statuses.length - 1; i >= 0; i--) {
                if (unit.statuses[i].fresh) {
                    unit.statuses[i].fresh = false;
                    continue;
                }
                unit.statuses[i].turns -= 1;
                if (unit.statuses[i].turns <= 0) {
                    logs.push(`${unit.name}: ${STATUS_NAMES[unit.statuses[i].type] || unit.statuses[i].type} снят`);
                    unit.statuses.splice(i, 1);
                }
            }
            // Уменьшаем счетчик ходов у баффов и удаляем закончившиеся
            for (let i = unit.buffs.length - 1; i >= 0; i--) {
                if (unit.buffs[i].fresh) {
                    unit.buffs[i].fresh = false;
                    continue;
                }
                unit.buffs[i].turns -= 1;
                if (unit.buffs[i].turns <= 0) {
                    unit.buffs.splice(i, 1);
                }
            }
            return logs;
        }

        // Множитель урона от специализации героя (физика или магия)
        function getSpecMultiplier(attacker, skillType) {
            const spec = attacker?.spec || {};
            if (skillType === "cut" || skillType === "gun" || skillType === "blunt") {
                return spec.phys ?? 1;
            }
            if (skillType === "holy" || skillType === "occult") {
                return spec.mag ?? 1;
            }
            return 1;
        }

        // ==========================================
        // Стоимость навыков (общая для игрока и врагов)
        // ==========================================
        const spCostOf = skill => skill.costType === "sp" ? (skill.cost || 0) : (skill.sp || 0);
        const hpCostOf = (user, skill) => Math.max(1, Math.floor(user.maxHp * (skill.cost || 0) / 100));

        // Проверяет, хватает ли ресурсов на навык
        function canAfford(user, skill) {
            if (user.isBoss) return true;
            if (skill.costType === "hp_pct") {
                if (user.isEnemy && !ENEMIES_PAY_HP) return true;
                return user.hp > hpCostOf(user, skill);
            }
            if (typeof user.sp !== "number") return true; // если SP не задан, он бесконечный
            return user.sp >= spCostOf(skill);
        }
        // Списывает стоимость навыка в HP или SP (у боссов ресурсы не тратятся)
        function payCost(user, skill) {
            if (user.isBoss) return;
            if (skill.costType === "hp_pct") {
                if (user.isEnemy && !ENEMIES_PAY_HP) return;
                user.hp -= hpCostOf(user, skill);
                return;
            }
            if (typeof user.sp === "number") user.sp -= spCostOf(skill);
        }

        // ==========================================
        // Применение навыков (общее для игрока и врагов)
        // ==========================================
        // Определяет тип цели по умолчанию, если поле target не указано у навыка
        function skillTarget(skill) {
            if (skill.target) return skill.target;
            return (skill.type === "heal" || skill.type === "buff") ? "single_ally" : "single_enemy";
        }

        // Лечит цель и снимает все статусы
        function applyHeal(user, target, baseHeal) {
            const specHeal = user.spec?.heal ?? 1;
            const amount = Math.max(1, Math.round(baseHeal * specHeal * variance()));
            target.hp = Math.min(target.maxHp, target.hp + amount);
            target.statuses = [];
            return amount;
        }

        // Возвращает надетую броню и аксессуар юнита из базы
        function getUnitEquipment(unit) {
            const list = [];
            if (unit.armor && DB.EQUIPMENT?.[unit.armor]) list.push(DB.EQUIPMENT[unit.armor]);
            if (unit.accessory && DB.EQUIPMENT?.[unit.accessory]) list.push(DB.EQUIPMENT[unit.accessory]);
            return list;
        }

        // Считает множитель защиты от снаряжения
        function getEquipDefenseMult(unit) {
            let defPct = 0;
            for (const eq of getUnitEquipment(unit)) {
                if (eq.def) defPct += eq.def;
            }
            return 1 + defPct / 100;
        }

        // Считает множитель атаки от снаряжения
        function getEquipAtkMult(unit) {
            let mult = 1;
            for (const eq of getUnitEquipment(unit)) {
                if (eq.atkMult) mult *= eq.atkMult;
            }
            return mult;
        }

        // Выбирает лучшую защиту от типа урона среди базовой и бонусов от вещей
        function getEffectiveAffinity(target, skillType) {
            const rank = { vuln: 0, normal: 1, resist: 2, null: 3, repel: 4 };
            let best = target.affinities?.[skillType] || "normal";
            for (const eq of getUnitEquipment(target)) {
                const eqAff = eq.affinities?.[skillType];
                if (eqAff && (rank[eqAff] ?? 1) > (rank[best] ?? 1)) {
                    best = eqAff;
                }
            }
            return best;
        }

        // Считает один удар по одной цели, возвращает { text, cost }
        function hitOne(user, skill, target) {
            const k = DB.BALANCE?.K ?? 10;
            const power = skill.power || 10;
            const affinity = getEffectiveAffinity(target, skill.type);

            if (Math.random() > (skill.accuracy ?? 1)) {
                return { text: "Промах!", cost: COST_FAIL };
            }
            if (affinity === "null") {
                return { text: "Не действует!", cost: COST_FAIL };
            }
            // Отражение наносит урон самому атакующему и запускает его дрожание
            if (affinity === "repel") {
                const back = Math.max(1, Math.round(k * Math.sqrt(power) * variance()));
                user.hp = Math.max(0, user.hp - back);
                moveUnitBackward(user);
                return { text: `Отражено! ${user.name}: -${back}`, cost: COST_FAIL };
            }

            const r = affinity === "vuln" ? 1.5 : (affinity === "resist" ? 0.5 : 1.0);
            const bIn = (target.buffIn ?? 1.0) * getStatMult(target, "def") * getEquipDefenseMult(target);
            const bOut = (user.buffOut ?? 1.0) * getStatMult(user, "atk") * getEquipAtkMult(user);
            const s = getSpecMultiplier(user, skill.type);

            let damage = k * Math.sqrt(power) * r * bOut * variance() * s / bIn;
            if (target.guarding) {
                damage *= 0.5;
            }
            let cost = COST_NORMAL;
            const tags = [];

            if (affinity === "vuln") {
                if (!target.guarding) cost = COST_HALF;
                tags.push(target.guarding ? "ЗАЩ." : "УЯЗВ.");
            } else if (affinity === "resist") {
                cost = COST_FAIL;
                tags.push("СОПР.");
            } else if (target.guarding) {
                tags.push("ЗАЩ.");
            }

            // Проверка критического удара (при resist штраф к очкам хода сохраняется)
            if (Math.random() < (DB.BALANCE?.CRIT_CHANCE ?? 0.1)) {
                damage *= (DB.BALANCE?.CRIT_MULT ?? 1.4);
                if (cost !== COST_FAIL) cost = COST_HALF;
                tags.push("КРИТ");
            }

            damage = Math.max(1, Math.round(damage));
            target.hp = Math.max(0, target.hp - damage);
            moveUnitBackward(target); // цель дрожит при попадании
            if (target.hp <= 0) tags.push("(пал)");
            let text = `Урон ${damage} ${tags.join(" ")}`.trim();

            // Попытка наложить статус на живую цель (боссы невосприимчивы)
            if (!target.isBoss && target.hp > 0) {
                if (skill.status && Math.random() < (skill.statusChance ?? 0.35)) {
                    applyStatus(target, skill.status, skill.statusTurns ?? 2, target === user);
                    text += `\n${STATUS_NAMES[skill.status] || skill.status}`;
                } else if (skill.type === "cut" && Math.random() < 0.20) {
                    applyStatus(target, "bleed", 2, target === user);
                    text += `\n${STATUS_NAMES.bleed}`;
                } else if (skill.type === "blunt" && Math.random() < 0.20) {
                    applyStatus(target, "stun", 2, target === user);
                    text += `\n${STATUS_NAMES.stun}`;
                }
            }
            return { text, cost };
        }

        // Применяет навык к списку целей (стоимость HP или SP списывается раньше)
        // Возвращает { messages, cost }, где cost это цена в половинках иконки
        // Для массовых атак берется самый плохой результат по всем целям
        function useSkill(user, skill, targets) {
            const header = `${user.name}: ${skill.name}`;
            const rows = [];
            let cost = COST_NORMAL;

            if (skill.type === "heal") {
                for (const t of targets) {
                    rows.push({ target: t, text: `+${applyHeal(user, t, skill.power || 100)} HP` });
                }
            } else if (skill.type === "buff" || skill.type === "debuff") {
                const turns = skill.turns ?? 2;
                if (skill.type === "debuff" && skill.accuracy !== undefined) {
                    // Дебафф с проверкой точности может промахнуться
                    for (const t of targets) {
                        if (Math.random() > skill.accuracy) {
                            rows.push({ target: t, text: "Промах!" });
                            cost = COST_FAIL;
                        } else {
                            applyBuff(t, skill.buff || { atk: 0.625, def: 0.625 }, turns, t === user);
                            rows.push({ target: t, text: `ослаблен (${turns}х)` });
                        }
                    }
                } else {
                    for (const t of targets) {
                        applyBuff(t, skill.buff || { atk: 1.3 }, turns, t === user);
                        rows.push({ target: t, text: skill.type === "buff" ? `усилен (${turns}х)` : `ослаблен (${turns}х)` });
                    }
                }
            } else if (skill.type === "status") {
                // Чистые статусные умения по типу Brainwasher и Telepathy
                const turns = skill.statusTurns ?? 2;
                for (const t of targets) {
                    if (t.isBoss) {
                        rows.push({ target: t, text: "Невосприимчив!" });
                    } else if (Math.random() > (skill.accuracy ?? 0.85)) {
                        rows.push({ target: t, text: "Промах!" });
                        cost = COST_FAIL;
                    } else {
                        applyStatus(t, skill.status, turns, t === user);
                        rows.push({ target: t, text: STATUS_NAMES[skill.status] || skill.status });
                    }
                }
            } else {
                cost = COST_HALF;
                for (const t of targets) {
                    const res = hitOne(user, skill, t);
                    rows.push({ target: t, text: res.text });
                    cost = Math.max(cost, res.cost);
                }
            }

            let messages;
            if (rows.length === 0) messages = [`${header}\n...`];
            else if (rows.length === 1) messages = [`${header}\n${rows[0].text}`];
            else messages = [header, ...rows.map(r => `${r.target.name}\n${r.text}`)];
            return { messages, cost };
        }

        // Выполняет случайное действие юнита под промывкой мозгов
        function executeBrainwashAction(unit, ownParty, opposingParty, onDone) {
            // Если юнит знает Dia или Media и хватает ресурсов, он может вылечить противоположную сторону
            const healSkills = (unit.skills || [])
                .filter(id => id === "dia" || id === "media")
                .map(id => DB.SKILLS[id])
                .filter(s => s && canAfford(unit, s));

            if (healSkills.length > 0 && opposingParty.length > 0 && Math.random() < 0.5) {
                const healSkill = pick(healSkills);
                const targets = skillTarget(healSkill) === "all_allies"
                    ? opposingParty
                    : [pick(opposingParty)];
                payCost(unit, healSkill);
                const res = useSkill(unit, healSkill, targets);
                const msgs = [...res.messages];
                msgs[0] = `${unit.name} под промывкой!\n` + msgs[0];
                return sayChain(msgs, onDone);
            }

            // Иначе юнит бьет случайного члена своей партии (если он один, то бьет себя)
            const others = ownParty.filter(u => u !== unit);
            const target = others.length ? pick(others) : unit;
            let skill;
            let targets = [target];

            if (unit.isEnemy) {
                const attackSkills = (unit.skills || [])
                    .map(id => DB.SKILLS[id])
                    .filter(s => s && canAfford(unit, s) && ["cut", "blunt", "gun", "holy", "occult"].includes(s.type));
                if (attackSkills.length > 0) {
                    skill = pick(attackSkills);
                    payCost(unit, skill);
                    if (skillTarget(skill) === "all_enemies") {
                        targets = others.length ? others : [unit];
                    }
                } else {
                    skill = BASIC_STRIKE;
                }
            } else {
                skill = getBasicAttack(unit);
            }

            moveUnitForward(unit);
            const res = useSkill(unit, skill, targets);
            const msgs = [...res.messages];
            msgs[0] = `${unit.name} под промывкой!\n` + msgs[0];
            return sayChain(msgs, onDone);
        }

        // ==========================================
        // Ход игрока
        // ==========================================
        // Начало хода партии: возвращаем всех на стартовые места и выдаем по 2 половинки на живого героя
        function startPlayerTurn() {
            resetUnitOffsets();
            for (const m of party) m.guarding = false;
            side = "player";
            units = alive().length * COST_NORMAL;
            activeIdx = party.findIndex(m => m.hp > 0);
            showMenu(true);
        }

        // Начало действия героя
        function showMenu(resetIndex) {
            if (isHeroDead() || alive().length === 0) return defeat();
            const cur = active();
            if (cur.hp <= 0) {
                activeIdx = nextAliveIdx(activeIdx);
                return showMenu(true);
            }
            cur.guarding = false;
            if (hasStatus(cur, "stun")) {
                return say(`${cur.name} оглушён и пропускает ход.`, () => afterPlayerAction(COST_NORMAL));
            }
            if (hasStatus(cur, "brainwash")) {
                return executeBrainwashAction(cur, alive(), aliveEnemies(), () => afterPlayerAction(COST_NORMAL));
            }
            turnText = `Ход: ${cur.name}`;
            messageText = turnText;
            mode = "menu";
            if (resetIndex) menuIndex = 0;
            redraw();
        }
        // Возврат в главное меню из подменю
        function backToMenu() {
            messageText = turnText;
            mode = "menu";
            redraw();
        }
        // Завершение действия героя
        function afterPlayerAction(cost) {
            const cur = active();
            const logs = cur && cur.hp > 0 ? tickUnitEffects(cur) : [];
            if (cur && cur.hp <= 0 && logs.length) {
                logs.push(`${cur.name} пал.`);
            }

            const finishStep = () => {
                if (isHeroDead() || alive().length === 0) return defeat();
                if (aliveEnemies().length === 0) {
                    if (!bossPhase2 && enemies.some(e => e.hasPhase2)) return startBossPhase2();
                    return victory();
                }
                units -= cost;
                units = Math.min(units, alive().length * COST_NORMAL);
                if (units <= 0) {
                    if (bossPhase2) {
                        phase2PlayerTurns += 1;
                        if (phase2PlayerTurns >= 2) return finishBossPhase2();
                    }
                    return startEnemyTurn();
                }
                activeIdx = nextAliveIdx(activeIdx);
                showMenu(true);
            };

            if (logs.length) say(logs.join("\n"), finishStep);
            else finishStep();
        }

        // Проверка ресурсов, списание цены, выход вперед и пауза перед применением навыка
        function playerUse(member, skill, targets) {
            if (!canAfford(member, skill)) {
                return say(skill.costType === "hp_pct" ? "Недостаточно HP." : "Недостаточно SP.", backToMenu);
            }
            payCost(member, skill);
            moveUnitForward(member);
            waitBeforeAction(`${member.name}: ${skill.name}...`, ACTION_DELAY, () => {
                const res = useSkill(member, skill, targets);
                sayChain(res.messages, () => afterPlayerAction(res.cost));
            });
        }

        // Определяет, применять навык сразу или открыть выбор цели
        function dispatchSkill(member, skill) {
            switch (skillTarget(skill)) {
                case "all_enemies":
                    return playerUse(member, skill, aliveEnemies());
                case "all_allies":
                    return playerUse(member, skill, alive());
                case "single_ally": {
                    const allies = alive();
                    if (allies.length === 1) return playerUse(member, skill, allies);
                    return openSubMenu("ally_target",
                        allies.map(a => ({ label: `${a.name} (${a.hp}/${a.maxHp})`, target: a, skill })));
                }
                default: {   // одиночный враг (single_enemy)
                    const foes = aliveEnemies();
                    if (foes.length === 1) return playerUse(member, skill, foes);
                    return openSubMenu("enemy_target",
                        foes.map(e => ({ label: `${e.letter} ${e.name.replace(/ [A-D]$/, "")} ${e.hp}`, target: e, skill })));
                }
            }
        }

        // Показывает уязвимости, сопротивления, нули и отражения врага
        function analyze(en) {
            moveUnitForward(active());
            const groups = { vuln: [], resist: [], null: [], repel: [] };
            for (const [type, affinity] of Object.entries(en.affinities)) {
                if (groups[affinity]) groups[affinity].push(DAMAGE_TYPE_NAMES[type] || type);
            }
            const join = list => list.length ? list.join(",") : "-";
            let text = `${en.name}\nУязв: ${join(groups.vuln)} Сопр: ${join(groups.resist)}`;
            if (groups.null.length || groups.repel.length) {
                text += `\nНуль: ${join(groups.null)} Отр: ${join(groups.repel)}`;
            }
            say(text, () => afterPlayerAction(COST_NORMAL));
        }

        // Попытка побега (если среди живых врагов есть босс или запрещен побег, уйти нельзя)
        function tryEscape() {
            if (aliveEnemies().some(e => e.canEscape === false)) {
                return say("Сбежать невозможно!", backToMenu);
            }
            if (Math.random() < DB.BALANCE.ESCAPE_CHANCE) say("Вы сбежали.", () => leave(true));
            else say("Не удалось сбежать.", () => afterPlayerAction(COST_NORMAL));
        }

        // Открывает подменю с переданным списком пунктов
        function openSubMenu(kind, entries) {
            subKind = kind;
            subItems = entries;
            subIndex = 0;
            mode = "sub";
            redraw();
        }

        // Возвращает базовую атаку от надетого оружия (если оружия нет, обычный удар)
        function getBasicAttack(member) {
            const w = member?.weapon ? (DB.WEAPONS?.[member.weapon] || member.weapon) : null;
            if (w && typeof w === "object") {
                return {
                    name: w.name || BASIC_STRIKE.name,
                    type: w.type || BASIC_STRIKE.type,
                    target: w.target || "single_enemy",
                    power: w.power ?? BASIC_STRIKE.power,
                    accuracy: w.accuracy ?? BASIC_STRIKE.accuracy
                };
            }
            return BASIC_STRIKE;
        }

        // Обрабатывает выбор пункта в главном меню боя
        function chooseMain(index) {
            if (index === 0) {
                // Атака
                const member = active();
                const basic = getBasicAttack(member);
                const skillEntries = member.skills
                    .map(id => DB.SKILLS[id])
                    .filter(Boolean)
                    .map(s => {
                        const costLabel = s.costType === "hp_pct" ? `${s.cost}%HP` : (s.cost ? `${s.cost}SP` : "");
                        return { label: costLabel ? `${s.name} ${costLabel}` : s.name, skill: s };
                    });
                openSubMenu("attack", [{ label: basic.name, skill: basic }, ...skillEntries]);
            } else if (index === 1) {
                // Предмет
                const counts = {};
                for (const name of inventory) if (DB.ITEMS[name]?.battleUsable) counts[name] = (counts[name] || 0) + 1;
                const names = Object.keys(counts);
                if (names.length === 0) return say("Нет предметов.", backToMenu);
                openSubMenu("item", names.map(n => ({ label: counts[n] > 1 ? `${n} x${counts[n]}` : n, item: n })));
            } else if (index === 2) {
                // Анализ
                const foes = aliveEnemies();
                if (foes.length === 1) return analyze(foes[0]);
                openSubMenu("analyze_target", foes.map(e => ({ label: `${e.letter} ${e.name.replace(/ [A-D]$/, "")}`, target: e })));
            } else if (index === 3) {
                // Защита на 1 ход (снижает входящий урон вдвое и убирает бонус хода за уязвимость)
                const cur = active();
                cur.guarding = true;
                moveUnitForward(cur);
                say(`${cur.name} встаёт в защиту.`, () => afterPlayerAction(COST_NORMAL));
            } else {
                // Побег
                tryEscape();
            }
        }

        // Обрабатывает выбор в любом подменю
        function chooseSub() {
            const member = active();
            const entry = subItems[subIndex];
            if (!entry) return;

            if (subKind === "attack") return dispatchSkill(member, entry.skill);
            if (subKind === "ally_target" || subKind === "enemy_target") return playerUse(member, entry.skill, [entry.target]);
            if (subKind === "analyze_target") return analyze(entry.target);

            // Применяет выбранный расходник к цели в бою и тратит иконку хода
            const applyBattleItem = (itemName, target) => {
                const itemData = DB.ITEMS[itemName];
                if (!itemData || !target) return backToMenu();

                moveUnitForward(member);

                const idx = inventory.indexOf(itemName);
                if (idx !== -1) inventory.splice(idx, 1);

                if (itemData.heal) {
                    target.hp = Math.min(target.maxHp, target.hp + itemData.heal);
                    target.statuses = [];
                    return say(`${target.name}: ${itemName}\n+${itemData.heal} HP`, () => afterPlayerAction(COST_NORMAL));
                }

                if (itemData.restoreSp) {
                    target.sp = Math.min(target.maxSp, target.sp + itemData.restoreSp);
                    return say(`${target.name}: ${itemName}\n+${itemData.restoreSp} SP`, () => afterPlayerAction(COST_NORMAL));
                }

                if (itemData.revivePct) {
                    const revivedHp = Math.max(1, Math.round(target.maxHp * itemData.revivePct));
                    target.hp = revivedHp;
                    target.statuses = [];
                    target.buffs = [];
                    return say(`${target.name} возрождён!\nHP: ${revivedHp}`, () => afterPlayerAction(COST_NORMAL));
                }

                if (itemData.cureStatus) {
                    ensureCombatantState(target);
                    target.statuses = target.statuses.filter(s => s.type !== itemData.cureStatus);
                    const statusLabel = STATUS_NAMES[itemData.cureStatus] || itemData.cureStatus;
                    return say(`${target.name}: ${itemName}\nСнят эффект: ${statusLabel}`, () => afterPlayerAction(COST_NORMAL));
                }

                return say(`${target.name}: ${itemName}`, () => afterPlayerAction(COST_NORMAL));
            };

            if (subKind === "item") {
                const itemData = DB.ITEMS[entry.item];
                if (!itemData) return backToMenu();

                if (itemData.revivePct) {
                    const deadAllies = party.filter(m => m.hp <= 0);
                    if (deadAllies.length === 0) return say("Нет павших союзников.", backToMenu);
                    if (deadAllies.length === 1) return applyBattleItem(entry.item, deadAllies[0]);
                    return openSubMenu(
                        "item_target",
                        deadAllies.map(a => ({ label: `${a.name} (пал)`, target: a, itemName: entry.item }))
                    );
                }

                const livingAllies = alive();
                if (livingAllies.length > 1) {
                    return openSubMenu(
                        "item_target",
                        livingAllies.map(a => ({
                            label: itemData.restoreSp
                                ? `${a.name} (${a.sp}/${a.maxSp})`
                                : `${a.name} (${a.hp}/${a.maxHp})`,
                            target: a,
                            itemName: entry.item
                        }))
                    );
                }
                return applyBattleItem(entry.item, livingAllies[0] || member);
            }

            if (subKind === "item_target") {
                return applyBattleItem(entry.itemName, entry.target);
            }
        }

        // ==========================================
        // Ход противников
        // ==========================================
        // Считает общее число половинок иконок у живых врагов (боссы получают по 2 целые иконки)
        function getEnemyTurnUnits() {
            let total = 0;
            for (const en of aliveEnemies()) {
                total += (en.pressTurns || 1) * COST_NORMAL;
            }
            return total;
        }

        // Начало хода врагов: возвращаем всех на стартовые места и выдаем очки ходов врагам
        function startEnemyTurn() {
            resetUnitOffsets();
            side = "enemy";
            enemyUnits = getEnemyTurnUnits();
            enemyActIdx = -1;
            enemyAct();
        }

        // Выбирает случайный подходящий навык и цели для врага
        function pickEnemyAction(en) {
            const foes = alive();
            const friends = aliveEnemies();
            const options = [];

            for (const id of en.skills) {
                const skill = DB.SKILLS[id];
                if (!skill || !canAfford(en, skill)) continue;
                const tgt = skillTarget(skill);

                if (skill.type === "heal") {
                    // Враг лечит только если у союзника меньше 60% HP
                    const hurt = friends.filter(f => f.hp < f.maxHp * 0.6);
                    if (!hurt.length) continue;
                    hurt.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
                    options.push({ skill, targets: tgt === "all_allies" ? friends : [hurt[0]] });
                } else if (skill.type === "buff") {
                    // Враг баффает тех, на ком еще нет баффов
                    const bare = friends.filter(f => !(f.buffs || []).length);
                    if (!bare.length) continue;
                    options.push({ skill, targets: tgt === "all_allies" ? bare : [pick(bare)] });
                } else if (tgt === "all_enemies") {
                    options.push({ skill, targets: foes });
                } else {
                    options.push({ skill, targets: [pick(foes)] });
                }
            }
            // Если подходящих навыков нет, враг бьет обычным ударом
            if (!options.length) return { skill: BASIC_STRIKE, targets: [pick(foes)] };
            return pick(options);
        }

        // После действия врага считаем эффекты, списываем очки ходов и идем дальше
        function afterEnemyAction(cost) {
            const en = enemies[enemyActIdx];
            const logs = en && en.hp > 0 ? tickUnitEffects(en) : [];
            if (en && en.hp <= 0 && logs.length) {
                logs.push(`${en.name} пал.`);
            }

           const finishStep = () => {
                if (isHeroDead() || alive().length === 0) return defeat();
                if (aliveEnemies().length === 0) {
                    if (!bossPhase2 && enemies.some(e => e.hasPhase2)) return startBossPhase2();
                    return victory();
                }
                enemyUnits -= cost;
                enemyUnits = Math.min(enemyUnits, getEnemyTurnUnits());
                enemyAct();
            };

            if (logs.length) say(logs.join("\n"), finishStep);
            else finishStep();
        }

        // Выполняет ход следующего живого врага
        function enemyAct() {
            if (aliveEnemies().length === 0) {
                if (!bossPhase2 && enemies.some(e => e.hasPhase2)) return startBossPhase2();
                return victory();
            }
            if (enemyUnits <= 0) return startPlayerTurn();

            enemyActIdx = nextAliveEnemyIdx(enemyActIdx);
            const en = enemies[enemyActIdx];

            if (hasStatus(en, "stun")) {
                return say(`${en.name} оглушён.`, () => afterEnemyAction(COST_NORMAL));
            }
            if (hasStatus(en, "brainwash")) {
                return executeBrainwashAction(en, aliveEnemies(), alive(), () => afterEnemyAction(COST_NORMAL));
            }

            const { skill, targets } = pickEnemyAction(en);
            payCost(en, skill);
            moveUnitForward(en);

            waitBeforeAction(`${en.name}: ${skill.name}...`, ACTION_DELAY, () => {
                const res = useSkill(en, skill, targets);
                sayChain(res.messages, () => afterEnemyAction(res.cost));
            });
        }

        // ==========================================
        // Ввод и обновление каждый кадр
        // ==========================================
        // Нажатия клавиш: стрелки и WASD выбирают пункт, Enter/Space/E подтверждают, Esc возвращает назад
        globalThis.currentLayoutKeyDown = e => {
            if (ended || inputCooldown > 0 || battleFadeTimer > 0) return;

            const confirm = (e.code === "Enter" || e.code === "Space" || e.code === "KeyE") && !e.repeat;
            const prev = e.code === "ArrowUp" || e.code === "KeyW" || e.code === "ArrowLeft" || e.code === "KeyA";
            const next = e.code === "ArrowDown" || e.code === "KeyS" || e.code === "ArrowRight" || e.code === "KeyD";

            if (mode === "msg") {
                if (confirm) advance();
                return;
            }

            if (prev || next) {
                const length = mode === "menu" ? MENU.length : subItems.length;
                const step = prev ? -1 : 1;
                if (length === 0) return;
                if (mode === "menu") menuIndex = (menuIndex + step + length) % length;
                else subIndex = (subIndex + step + length) % length;
                redraw();
            } else if (confirm) {
                if (mode === "menu") chooseMain(menuIndex);
                else chooseSub();
            } else if (e.code === "Escape" && mode === "sub") {
                backToMenu();
            }
        };

        // Левый клик мыши листает сообщения
        globalThis.currentLayoutPointerDown = e => {
            if (!ended && e.button === 0 && inputCooldown <= 0 && battleFadeTimer <= 0 && mode === "msg") advance();
        };

        // Цикл каждый кадр: пауза ввода, таймер перед ударом и анимации юнитов
        globalThis.currentLayoutTick = () => {
            const dt = runtime.dt;
            inputCooldown = Math.max(0, inputCooldown - dt);

            if (battleFadeTimer > 0) {
                battleFadeTimer = Math.max(0, battleFadeTimer - dt);
                if (battleFadeRect && !battleFadeRect.isDestroyed) {
                    battleFadeRect.opacity = battleFadeTimer / BOSS_FADE_DURATION;
                    if (battleFadeTimer <= 0) {
                        battleFadeRect.destroy();
                        battleFadeRect = null;
                    }
                }
            }

            if (actionDelayTimer > 0) {
                actionDelayTimer -= dt;
                if (actionDelayTimer <= 0) {
                    actionDelayTimer = 0;
                    const cb = onActionDelayDone;
                    onActionDelayDone = null;
                    if (cb) cb();
                }
            }
            updateUnitMotion(dt);
        };

        // ==========================================
        // Старт боя
        // ==========================================
        const hasBoss = enemies.some(e => e.isBoss);
        if (hasBoss) {
            battleFadeRect = makeRect(0, 0, 160, 144, [0, 0, 0]);
            battleFadeRect.opacity = 1;
            battleFadeTimer = BOSS_FADE_DURATION;
        }

        const intro = [ctx.intro || (!hasBoss && ctx.firstTurn === "enemy"
            ? "Засада!"
            : (multi ? "Враги преграждают путь!" : `${enemies[0].name} преграждает путь!`))];
        if (ctx.stunEnemies && !hasBoss) {
            for (const en of enemies) applyStatus(en, "stun", 1);
            intro.push(multi ? "Враги оглушены!" : `${enemies[0].name} оглушён!`);
        }
        const enemyFirst = hasBoss || ctx.firstTurn === "enemy";
        sayChain(intro, enemyFirst ? startEnemyTurn : startPlayerTurn);
    }
}

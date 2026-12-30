// ==========================================
// ОБЩАЯ БАЗА ДАННЫХ ИГРЫ (доступна во всех макетах)
// ==========================================

globalThis.DB = {
    // === Баланс из ГДД ===
    BALANCE: {
        K: 8,               // общий коэффициент баланса в формуле урона
        CRIT_CHANCE: 0.1,   // базовый шанс критического удара (10%)
        CRIT_MULT: 1.4,     // множитель урона при критическом ударе
        ESCAPE_CHANCE: 0.6  // базовый шанс побега
    },

    // === Шаблоны партии ===
    PARTY_TEMPLATES: {
        me:  { name: "Я",   hp: 420, maxHp: 420, sp: 160, maxSp: 160, maxSkills: 8, skills: ["bash", "eiga", "media"], weapon: "knife",    armor: null, accessory: null, spec: { phys: 1.0, mag: 1.0, heal: 1.0 } },
        he:  { name: "ОН",  hp: 520, maxHp: 520, sp: 90,  maxSp: 90,  maxSkills: 4, skills: ["cleave", "sonic_punch", "single_shot"], weapon: "axe", armor: null, accessory: null, spec: { phys: 1.4, mag: 0.7, heal: 0.8 } },
        she: { name: "ОНА", hp: 360, maxHp: 360, sp: 180, maxSp: 180, maxSkills: 4, skills: ["dia", "kouha", "eiga"], weapon: "revolver", armor: null, accessory: null, spec: { phys: 0.7, mag: 1.3, heal: 1.4 } }
    },

    // === Справочник умений ===
    // type: cut, gun, blunt, holy, occult, heal, buff, debuff, status
    // costType: "hp_pct" (% от maxHp) или "sp"
    SKILLS: {
        // === Cut ===
        cleave:      { name: "Cleave",      type: "cut",    target: "single_enemy", costType: "hp_pct", cost: 4,  power: 100, accuracy: 0.95 },
        gale_slash:  { name: "Gale Slash",  type: "cut",    target: "single_enemy", costType: "hp_pct", cost: 6,  power: 196, accuracy: 0.95 },
        debaser:     { name: "Debaser",     type: "cut",    target: "all_enemies",  costType: "hp_pct", cost: 10, power: 80,  accuracy: 0.90 },

        // === Blunt ===
        bash:        { name: "Bash",        type: "blunt",  target: "single_enemy", costType: "hp_pct", cost: 4,  power: 100, accuracy: 0.95 },
        sonic_punch: { name: "Sonic Punch", type: "blunt",  target: "single_enemy", costType: "hp_pct", cost: 6,  power: 144, accuracy: 0.95 },
        bloodhail:   { name: "Bloodhail",   type: "blunt",  target: "all_enemies",  costType: "hp_pct", cost: 12, power: 300, accuracy: 0.85 },

        // === Gun ===
        single_shot: { name: "Single Shot", type: "gun",    target: "single_enemy", costType: "hp_pct", cost: 4,  power: 144, accuracy: 0.90 },
        bullet_hell: { name: "Bullet Hell", type: "gun",    target: "all_enemies",  costType: "hp_pct", cost: 10, power: 80,  accuracy: 0.85 },
        atomizer:    { name: "Atomizer",    type: "gun",    target: "single_enemy", costType: "hp_pct", cost: 10, power: 300, accuracy: 0.85 },

        // === Holy ===
        kouha:       { name: "Kouha",       type: "holy",   target: "single_enemy", costType: "sp",     cost: 4,  power: 144, accuracy: 0.95 },
        makouha:     { name: "Makouha",     type: "holy",   target: "all_enemies",  costType: "sp",     cost: 8,  power: 80,  accuracy: 0.95 },
        kougaon:     { name: "Kougaon",     type: "holy",   target: "single_enemy", costType: "sp",     cost: 10, power: 300, accuracy: 0.95 },

        // === Occult ===
        eiga:        { name: "Eiga",        type: "occult", target: "single_enemy", costType: "sp",     cost: 4,  power: 144, accuracy: 0.95 },
        maeiga:      { name: "Maeiga",      type: "occult", target: "all_enemies",  costType: "sp",     cost: 8,  power: 80,  accuracy: 0.95 },
        eigaon:      { name: "Eigaon",      type: "occult", target: "single_enemy", costType: "sp",     cost: 10, power: 300, accuracy: 0.95 },

        // === Лечение ===
        dia:         { name: "Dia",         type: "heal",   target: "single_ally",  costType: "sp",     cost: 4,  power: 160 },
        media:       { name: "Media",       type: "heal",   target: "all_allies",   costType: "sp",     cost: 8,  power: 90 },

        // === Наложение эффектов (длительность 2 хода) ===
        brainwasher: { name: "Brainwasher", type: "status", target: "single_enemy", costType: "sp",     cost: 8,  status: "brainwash", statusTurns: 2, accuracy: 0.85 },
        telepathy:   { name: "Telepathy",   type: "status", target: "single_enemy", costType: "sp",     cost: 8,  status: "stun",      statusTurns: 2, accuracy: 0.85 },

        // === Баффы (длительность 2 хода, одного типа не складываются) ===
        fermata:     { name: "Fermata",     type: "buff",   target: "single_ally",  costType: "sp",     cost: 12, turns: 2, buff: { atk: 1.3 } },
        staccato:    { name: "Staccato",    type: "buff",   target: "single_ally",  costType: "sp",     cost: 12, turns: 2, buff: { def: 1.3 } },
        heat_riser:  { name: "Heat Riser",  type: "buff",   target: "single_ally",  costType: "sp",     cost: 24, turns: 2, buff: { atk: 1.6, def: 1.6 } },

        // === Дебаффы (длительность 2 хода) ===
        debilitate:  { name: "Debilitate",  type: "debuff", target: "single_enemy", costType: "sp",     cost: 24, turns: 2, accuracy: 0.95, buff: { atk: 0.625, def: 0.625 } },

        // === Навык второй фазы финального босса ===
        gigantomachia: { name: "Gigantomachia", type: "blunt", target: "all_enemies", costType: "sp", cost: 0, power: 400, accuracy: 0.95 }
    },

    // === Расходуемые предметы ===
    ITEMS: {
        "Аптечка":     { name: "Аптечка",     heal: 160,               battleUsable: true },
        "Ампула":      { name: "Ампула",      restoreSp: 75,           battleUsable: true },
        "Белый елей":  { name: "Белый елей",  revivePct: 0.5,          battleUsable: true },
        "Аглаофотис":  { name: "Аглаофотис",  cureStatus: "brainwash", battleUsable: true },
        "Спрей":       { name: "Спрей",       cureStatus: "stun",      battleUsable: true },
        "Гемостатик":  { name: "Гемостатик",  cureStatus: "bleed",     battleUsable: true }
    },

    // === Оружие (бесплатная базовая атака в бою, предмет в сумке: "weapon:<id>") ===
    WEAPONS: {
        knife:    { name: "Нож",            type: "cut",   power: 100, accuracy: 0.95 },
        axe:      { name: "Пожарный топор", type: "blunt", power: 100, accuracy: 0.95 },
        revolver: { name: "Револьвер",      type: "gun",   power: 100, accuracy: 0.95 }
    },

    // === Броня и аксессуары (предмет в сумке: "equip:<id>") ===
    // def задает бонус защиты в процентах, affinities и atkMult задают пассивные свойства
    EQUIPMENT: {
        scrap_vest:  { name: "Бронежилет", slot: "armor",     def: 15 },
        heavy_plate: { name: "Пластины",   slot: "armor",     def: 30 },
        lead_charm:  { name: "Оберег",     slot: "accessory", def: 10, affinities: { occult: "resist" } },
        scope:       { name: "Прицел",     slot: "accessory", def: 0,  atkMult: 1.15 }
    },

    // === Противники (ключ соответствует переменной EnemyType у объекта Enemy) ===
    ENEMIES: {
        "default": {
            name: "Helpless Child",
            hp: 140,
            sp: 60,
            canEscape: true,
            levels: [1],
            affinities: { gun: "vuln", cut: "resist", holy: "null", occult: "null" },
            skills: ["cleave", "dia"],
            drops: [
                { skillId: "cleave", chance: 0.30 },
                { skillId: "dia",    chance: 0.30 },
                { itemId: "Аптечка", chance: 0.20 }
            ]
        },
        "helpless_child": {
            name: "Helpless Child",
            hp: 140,
            sp: 60,
            canEscape: true,
            levels: [1],
            affinities: { gun: "vuln", cut: "resist", holy: "null", occult: "null" },
            skills: ["cleave", "dia"],
            drops: [
                { skillId: "cleave", chance: 0.30 },
                { skillId: "dia",    chance: 0.30 },
                { itemId: "Аптечка", chance: 0.20 }
            ]
        },
        "weakling": {
            name: "Weakling",
            hp: 180,
            sp: 40,
            canEscape: true,
            levels: [1],
            affinities: { occult: "vuln", holy: "null" },
            skills: ["bash", "kouha"],
            drops: [
                { skillId: "bash",   chance: 0.30 },
                { skillId: "kouha",  chance: 0.30 },
                { itemId: "Аптечка", chance: 0.20 }
            ]
        },
        "bodysnatcher": {
            name: "Bodysnatcher",
            hp: 230,
            sp: 80,
            canEscape: true,
            levels: [1, 2],
            affinities: { holy: "vuln", occult: "resist" },
            skills: ["bash", "eiga", "brainwasher"],
            drops: [
                { skillId: "bash",        chance: 0.21 },
                { skillId: "eiga",        chance: 0.21 },
                { skillId: "brainwasher", chance: 0.21 },
                { itemId: "Аптечка",      chance: 0.20 }
            ]
        },
        "young_god": {
            name: "Young God",
            hp: 280,
            sp: 120,
            canEscape: true,
            levels: [2],
            affinities: { holy: "resist", gun: "null" },
            skills: ["kouha", "makouha", "staccato"],
            drops: [
                { skillId: "kouha",    chance: 0.21 },
                { skillId: "makouha",  chance: 0.21 },
                { skillId: "staccato", chance: 0.21 },
                { itemId: "Аптечка",   chance: 0.20 }
            ]
        },

        // === Боссы ===
        "pulse_demon": {
            name: "Pulse Demon",
            hp: 480,
            canEscape: false,
            isBoss: true,
            pressTurns: 2,
            levels: [1],
            affinities: { cut: "resist", occult: "null" },
            skills: ["debaser", "fermata", "maeiga", "makouha"],
            drops: [
                { skillId: "debaser", chance: 0.50 },
                { itemId: "Аптечка",  chance: 0.20 }
            ]
        },
        "suicide_machine": {
            name: "Suicide Machine",
            hp: 580,
            canEscape: false,
            isBoss: true,
            pressTurns: 2,
            hasPhase2: true,
            levels: [2, 3],
            affinities: { gun: "resist", blunt: "resist", holy: "null", occult: "null" },
            skills: ["atomizer", "bullet_hell", "maeiga", "debilitate"],
            drops: []
        },
        "suicide_machine_phase2": {
            name: "Suicide Machine",
            hp: 9999,
            canEscape: false,
            isBoss: true,
            pressTurns: 2,
            levels: [2, 3],
            affinities: { cut: "null", blunt: "null", gun: "null", holy: "null", occult: "null" },
            skills: ["fermata", "gigantomachia"],
            drops: []
        },

        // === Запасной враг для шкафчиков (законсервировано) ===
        "relayer": {
            name: "Relayer",
            hp: 220,
            sp: 60,
            canEscape: false,
            levels: [1, 2],
            affinities: {},
            skills: ["heat_riser", "gigantomachia"],
            drops: []
        }
    },

    // === Составы боев (ключ "ghost_<имя макета>") ===
    ENCOUNTERS: {
        "ghost_Level_1": [
            ["helpless_child"],
            ["weakling"],
            ["bodysnatcher"],
            ["helpless_child", "helpless_child"],
            ["weakling", "helpless_child"],
            ["weakling", "bodysnatcher"]
        ],
        "ghost_Level_2": [
            ["young_god"],
            ["bodysnatcher"],
            ["young_god", "bodysnatcher"],
            ["bodysnatcher", "bodysnatcher"],
            ["young_god", "young_god"]
        ]
    }
};

// Инициализация полной стартовой партии при первом запуске
globalThis.initPartyIfNeeded = () => {
    if (!globalThis.gameParty || typeof globalThis.gameParty[0]?.sp !== "number") {
        globalThis.gameParty = ["me", "he", "she"].map(id => {
            const t = globalThis.DB.PARTY_TEMPLATES[id];
            return { id, ...t, skills: [...t.skills] };
        });
    }
};
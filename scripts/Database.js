// ==========================================
// ОБЩАЯ БАЗА ДАННЫХ ИГРЫ (доступна во всех макетах)
// ==========================================

globalThis.DB = {
    // Баланс из ГДД
    BALANCE: {
        K: 10,              // общий коэффициент баланса в формуле урона
        CRIT_CHANCE: 0.1,   // базовый шанс крита
        ESCAPE_CHANCE: 0.6  // базовый шанс побега
    },

    // Шаблоны партии
    PARTY_TEMPLATES: {
        me:  { name: "Я",   hp: 500, maxHp: 500, sp: 220, maxSp: 220, maxSkills: 8, skills: ["bash", "eiga", "media"], weapon: null,     armor: null, accessory: null, spec: { phys: 1.0, mag: 1.0, heal: 1.0 } },
        he:  { name: "ОН",  hp: 600, maxHp: 600, sp: 100, maxSp: 100, maxSkills: 4, skills: ["cleave", "sonic_punch", "single_shot"], weapon: "pistol", armor: null, accessory: null, spec: { phys: 1.4, mag: 0.7, heal: 0.8 } },
        she: { name: "ОНА", hp: 450, maxHp: 450, sp: 310, maxSp: 310, maxSkills: 4, skills: ["dia", "kouha", "eiga"], weapon: null,     armor: null, accessory: null, spec: { phys: 0.7, mag: 1.3, heal: 1.4 } }
    },

    // Справочник умений (type: cut / gun / blunt / holy / occult / heal / buff)
    // costType: "hp_pct" (% от maxHp) или "sp"
    SKILLS: {
        // Cut
        cleave:      { name: "Cleave",      type: "cut",    target: "single_enemy", costType: "hp_pct", cost: 4,  power: 100, accuracy: 0.95 },
        gale_slash:  { name: "Gale Slash",  type: "cut",    target: "single_enemy", costType: "hp_pct", cost: 6,  power: 196, accuracy: 0.95 },
        debaser:     { name: "Debaser",     type: "cut",    target: "all_enemies",  costType: "hp_pct", cost: 10, power: 100, accuracy: 0.90 },

        // Gun
        single_shot: { name: "Single Shot", type: "gun",    target: "single_enemy", costType: "hp_pct", cost: 4,  power: 144, accuracy: 0.90 },
        bullet_hell: { name: "Bullet Hell", type: "gun",    target: "all_enemies",  costType: "hp_pct", cost: 10, power: 64,  accuracy: 0.85 },
        atomizer:    { name: "Atomizer",    type: "gun",    target: "single_enemy", costType: "hp_pct", cost: 10, power: 324, accuracy: 0.85 },

        // Blunt
        bash:        { name: "Bash",        type: "blunt",  target: "single_enemy", costType: "hp_pct", cost: 4,  power: 100, accuracy: 0.95 },
        sonic_punch: { name: "Sonic Punch", type: "blunt",  target: "single_enemy", costType: "hp_pct", cost: 6,  power: 144, accuracy: 0.95 },
        bloodhail:   { name: "Bloodhail",   type: "blunt",  target: "single_enemy", costType: "hp_pct", cost: 12, power: 400, accuracy: 0.85 },

        // Holy
        kouha:       { name: "Kouha",       type: "holy",   target: "single_enemy", costType: "sp",     cost: 4,  power: 100, accuracy: 0.95 },
        makouha:     { name: "Makouha",     type: "holy",   target: "all_enemies",  costType: "sp",     cost: 8,  power: 64,  accuracy: 0.95 },
        kougaon:     { name: "Kougaon",     type: "holy",   target: "single_enemy", costType: "sp",     cost: 10, power: 324, accuracy: 0.95 },
        makougaon:   { name: "Makougaon",   type: "holy",   target: "all_enemies",  costType: "sp",     cost: 16, power: 196, accuracy: 0.95 },

        // Occult
        eiga:        { name: "Eiga",        type: "occult", target: "single_enemy", costType: "sp",     cost: 4,  power: 100, accuracy: 0.95 },
        maeiga:      { name: "Maeiga",      type: "occult", target: "all_enemies",  costType: "sp",     cost: 8,  power: 64,  accuracy: 0.95 },
        eigaon:      { name: "Eigaon",      type: "occult", target: "single_enemy", costType: "sp",     cost: 10, power: 324, accuracy: 0.95 },
        maeigaon:    { name: "Maeigaon",    type: "occult", target: "all_enemies",  costType: "sp",     cost: 16, power: 196, accuracy: 0.95 },

        // Лечение
        dia:         { name: "Dia",         type: "heal",   target: "single_ally",  costType: "sp",     cost: 6,  power: 200 },
        media:       { name: "Media",       type: "heal",   target: "all_allies",   costType: "sp",     cost: 12, power: 125 },

        // Баффы (длительность 3 хода)
        fermata:     { name: "Fermata",     type: "buff",   target: "single_ally",  costType: "sp",     cost: 12, buff: { atk: 1.3 } },
        staccato:    { name: "Staccato",    type: "buff",   target: "single_ally",  costType: "sp",     cost: 12, buff: { def: 1.3 } },
        heat_riser:  { name: "Heat Riser",  type: "buff",   target: "single_ally",  costType: "sp",     cost: 24, buff: { atk: 1.6, def: 1.6 } },

        // Дебаффы 
        debilitate:  { name: "Debilitate",  type: "debuff", target: "single_enemy", costType: "sp", cost: 24, accuracy: 0.95, buff: { atk: 0.625, def: 0.625 } },

        // Навыки врагов (в списке умений ГДД их нет, значения временные)
        punch:         { name: "Punch",         type: "blunt", target: "single_enemy", power: 100, accuracy: 0.95 },        // бесплатная физ. атака
        gigantomachia: { name: "Gigantomachia", type: "blunt", target: "all_enemies",  costType: "sp", cost: 12, power: 256, accuracy: 0.85 }
    },

    // Предметы
    ITEMS: {
        "Аптечка": { name: "Аптечка", heal: 40, battleUsable: true }
    },

    // Оружие (используется как бесплатная базовая атака в бою; предмет в инвентаре: "weapon:<id>")
    WEAPONS: {
        pipe:   { name: "Труба",    type: "blunt", power: 110, accuracy: 0.95 },
        knife:  { name: "Нож",      type: "cut",   power: 115, accuracy: 0.95 },
        pistol: { name: "Пистолет", type: "gun",   power: 125, accuracy: 0.92 },
        rifle:  { name: "Винтовка", type: "gun",   power: 160, accuracy: 0.88 }
    },

    // Броня и аксессуары (предмет в инвентаре: "equip:<id>")
    // def - бонус к защите в % (например, 20 -> множитель защиты 1.20 в знаменателе урона)
    // affinities / atkMult - пассивные свойства
    EQUIPMENT: {
        scrap_vest:  { name: "Бронежилет", slot: "armor",     def: 15 },
        heavy_plate: { name: "Пластины",   slot: "armor",     def: 30 },
        lead_charm:  { name: "Оберег",     slot: "accessory", def: 10, affinities: { occult: "resist" } },
        scope:       { name: "Прицел",     slot: "accessory", def: 0,  atkMult: 1.15 }
    },

    // Противники (ключ = instance variable EnemyType у объекта Enemy)
    ENEMIES: {
        "default": {
            name: "Helpless Child",
            hp: 170,
            canEscape: true,
            affinities: { blunt: "vuln", holy: "resist" },
            skills: ["cleave", "dia"],
            drops: [
                { skillId: "cleave", chance: 0.12 },
                { skillId: "dia",    chance: 0.08 },
                { itemId: "Аптечка", chance: 0.15 }
            ]
        },
        "helpless_child": {
            name: "Helpless Child",
            hp: 160,
            sp: 30,
            canEscape: true,
            levels: [1],
            affinities: {},
            skills: ["cleave", "dia"],
            drops: [
                { skillId: "cleave", chance: 0.15 },
                { skillId: "dia",    chance: 0.10 },
                { itemId: "Аптечка", chance: 0.15 }
            ]
        },
        "weakling": {
            name: "Weakling",
            hp: 180,
            sp: 20,
            canEscape: true,
            levels: [1],
            affinities: { occult: "vuln", holy: "null" },
            skills: ["punch", "kouha"],
            drops: [
                { skillId: "punch", chance: 0.15 },
                { skillId: "kouha", chance: 0.10 },
                { itemId: "Аптечка", chance: 0.15 }
            ]
        },

        "relayer": {
            name: "Relayer",
            hp: 220,
            sp: 60,
            canEscape: false,
            levels: [1, 2],
            affinities: {},
            skills: ["heat_riser", "gigantomachia"],
            drops: []
        },

        // ---- Враги ниже в ГДД описаны только названием. ВСЕ ЦИФРЫ ВРЕМЕННЫЕ (placeholder)
        "bone_machine": {
            name: "Bone Machine", hp: 240, sp: 20, canEscape: true, levels: [1], placeholder: true,
            affinities: { holy: "vuln", cut: "resist", gun: "resist" },
            skills: ["bash", "cleave"],
            drops: [{ skillId: "bash", chance: 0.10 },
                    { itemId: "Аптечка", chance: 0.15 }]
        },
        "reckoner": {
            name: "Reckoner", hp: 260, sp: 24, canEscape: true, levels: [1], placeholder: true,
            affinities: { occult: "vuln", gun: "resist" },
            skills: ["gale_slash", "single_shot"],
            drops: [{ skillId: "single_shot", chance: 0.10 },
                    { itemId: "Аптечка", chance: 0.15 }]
        },
        "young_god": {
            name: "Young God", hp: 420, sp: 60, canEscape: true, levels: [2], placeholder: true,
            affinities: { holy: "vuln", occult: "null" },
            skills: ["eiga", "maeiga", "dia"],
            drops: [{ skillId: "maeiga", chance: 0.08 },
                    { itemId: "Аптечка", chance: 0.15 }]
        },
          "suicide_machine": {
            name: "Suicide Machine", hp: 600, canEscape: false, levels: [2], placeholder: true, isBoss: true,
            affinities: { blunt: "vuln", gun: "resist" },
            skills: ["single_shot", "bullet_hell"],
            drops: [{ skillId: "bullet_hell", chance: 0.08 }]
        },
          "pulse_demon": {
            name: "Pulse Demon", hp: 650, canEscape: false, levels: [1], placeholder: true, isBoss: true,
            affinities: { cut: "vuln", occult: "resist" },
            skills: ["eiga", "maeiga", "debilitate"],
            drops: [{ skillId: "eiga", chance: 0.10 }]
        },
        "bodysnatcher": {
            name: "Bodysnatcher", hp: 380, sp: 40, canEscape: true, levels: [2], placeholder: true,
            affinities: { holy: "vuln", cut: "resist" },
            skills: ["debilitate", "cleave", "gale_slash"],
            drops: [{ skillId: "gale_slash", chance: 0.08 },
                    { itemId: "Аптечка", chance: 0.15 }]
        },
        "death": {
            name: "Смерть", hp: 700, canEscape: false, levels: [], placeholder: true, isBoss: true,
            affinities: {},
            skills: [],
            drops: []
        },
        "devil": {
            name: "Дьявол", hp: 900, canEscape: false, levels: [], placeholder: true, isBoss: true,
            affinities: {},
            skills: [],
            drops: []
        }
    },

    // Составы боёв. Ключ "ghost_<имя макета>" - пул призрака (instance variable Pool у Ghost, по умолчанию берётся по макету).
    // Каждая строка = один возможный состав (до 4 врагов). Relayer сюда не входит
    ENCOUNTERS: {
        "ghost_Level_1": [
            ["helpless_child"],
            ["weakling"],
            ["helpless_child", "helpless_child"],
            ["weakling", "helpless_child"],
            ["bone_machine"],
            ["reckoner"],
            ["weakling", "bone_machine"],
            ["weakling", "helpless_child", "helpless_child"]
        ],
        "ghost_Level_2": [
            ["young_god"],
            ["suicide_machine"],
            ["bodysnatcher"],
            ["pulse_demon", "bodysnatcher"],
            ["suicide_machine", "pulse_demon"],
            ["young_god", "bodysnatcher"]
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
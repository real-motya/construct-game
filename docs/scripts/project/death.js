export async function start(runtime) {
    console.log("DeathScreen стартовал! Макет:", runtime.layout.name);

    globalThis.currentLayoutKeyDown = e => {
        console.log("Нажата клавиша на DeathScreen:", e.code);
        if (e.code === "Enter" || e.code === "Space") {
            if (Array.isArray(globalThis.gameParty)) {
            for (const m of globalThis.gameParty) {
                if (!m) continue;
                if (typeof m.maxHp === "number") m.hp = m.maxHp;
                if (typeof m.maxSp === "number") m.sp = m.maxSp;
                m.buffs = [];
                m.statuses = [];
            }
        }
        globalThis.levelState = {};
        globalThis.battleContext = null;
        runtime.goToLayout("Level_0");
        }
    };
}
